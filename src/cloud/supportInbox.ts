import { useEffect, useState } from 'react';
import type { SupportMessage, SupportTicket } from '../model/supportTicket';
import { supabase } from './client';

/**
 * Support tickets in the database (migration 20261203000000): reading the threads, replying, and the
 * red counts. The database decides who sees what: a manager reads only the tickets they opened, and
 * Bergeron Maps admins read them all. After a new ticket or reply, the Worker is asked to send the
 * email for it (worker/support.js); a failed email never loses the message, which is already saved.
 */

const TICKET_COLUMNS =
  'id, number, company_id, site_id, email, topic, urgency, subject, status, created_at, last_message_at, customer_seen_at, support_seen_at';

export type TicketWithCompany = SupportTicket & { company_name: string; site_name: string | null };

/** The person's own tickets, newest activity first. */
export async function myTickets(): Promise<SupportTicket[]> {
  const { data: s } = await supabase!.auth.getSession();
  const me = s.session?.user.id;
  if (!me) return [];
  const { data, error } = await supabase!
    .from('support_tickets')
    .select(TICKET_COLUMNS)
    .eq('created_by', me)
    .order('last_message_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

/** Every ticket, for our team's Support tickets page, with the company and site names. */
export async function allTickets(): Promise<TicketWithCompany[]> {
  const { data, error } = await supabase!
    .from('support_tickets')
    .select(`${TICKET_COLUMNS}, companies(name), facilities(name)`)
    .order('last_message_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  type Row = SupportTicket & { companies: { name: string } | null; facilities: { name: string } | null };
  return ((data ?? []) as unknown as Row[]).map(({ companies, facilities, ...t }) => ({
    ...t,
    company_name: companies?.name ?? 'Deleted company',
    site_name: facilities?.name ?? null,
  }));
}

export async function ticketMessages(ticket: string): Promise<SupportMessage[]> {
  const { data, error } = await supabase!
    .from('support_messages')
    .select('id, ticket_id, from_support, body, created_at')
    .eq('ticket_id', ticket)
    .order('created_at');
  if (error) throw error;
  return (data ?? []) as SupportMessage[];
}

export async function openTicket(fields: {
  company: string;
  site: string | null;
  topic: string;
  urgency: string;
  subject: string;
  body: string;
  /** Files already uploaded (cloud/ticketFiles.ts). */
  files?: { path: string; name: string }[];
}): Promise<{ id: string; number: string }> {
  const { data, error } = await supabase!.rpc('open_support_ticket', {
    p_company: fields.company,
    p_site: fields.site,
    p_topic: fields.topic,
    p_urgency: fields.urgency,
    p_subject: fields.subject,
    p_body: fields.body,
    // Named only when there are files, so a ticket still sends before the step 34 SQL has run.
    ...(fields.files?.length ? { p_files: fields.files } : {}),
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; number: string };
  void emailAbout(row.id, 'new');
  refreshSupportCounts();
  return row;
}

export async function replyToTicket(
  ticket: string,
  body: string,
  files: { path: string; name: string }[] = [],
): Promise<void> {
  const { error } = await supabase!.rpc('reply_support_ticket', {
    p_ticket: ticket,
    p_body: body,
    ...(files.length ? { p_files: files } : {}),
  });
  if (error) throw error;
  void emailAbout(ticket, 'reply');
  refreshSupportCounts();
}

export async function markTicketSeen(ticket: string): Promise<void> {
  await supabase!.rpc('mark_support_ticket_seen', { p_ticket: ticket });
  refreshSupportCounts();
}

export async function closeTicket(ticket: string): Promise<void> {
  const { error } = await supabase!.rpc('close_support_ticket', { p_ticket: ticket });
  if (error) throw error;
}

/** Asks the Worker to email the other side about a new ticket or the latest reply. */
async function emailAbout(ticket: string, kind: 'new' | 'reply') {
  try {
    const { data } = await supabase!.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        kind,
        ticket,
        page: kind === 'new' ? window.location.hash || '#/' : '',
        browser: kind === 'new' ? navigator.userAgent : '',
      }),
    });
  } catch {
    // The message is saved and shows in the app; only its email notice is missing.
  }
}

/**
 * The red counts: replies from our team the person hasn't read, and (for Bergeron Maps admins)
 * tickets waiting on our team. Checked when a page opens, when the window comes back into view,
 * and every two minutes, so a reply shows up without reloading.
 */
export interface SupportCounts {
  replies: number;
  waiting: number;
}
let counts: SupportCounts = { replies: 0, waiting: 0 };
const listeners = new Set<(c: SupportCounts) => void>();

export function refreshSupportCounts() {
  if (!supabase) return;
  void supabase.rpc('support_unread').then(({ data }) => {
    const row = (Array.isArray(data) ? data[0] : data) as SupportCounts | null;
    if (!row) return;
    counts = { replies: row.replies ?? 0, waiting: row.waiting ?? 0 };
    listeners.forEach((l) => l(counts));
  });
}

export function useSupportCounts(): SupportCounts {
  const [c, setC] = useState(counts);
  useEffect(() => {
    listeners.add(setC);
    refreshSupportCounts();
    const onFocus = () => document.visibilityState === 'visible' && refreshSupportCounts();
    document.addEventListener('visibilitychange', onFocus);
    const timer = window.setInterval(refreshSupportCounts, 120_000);
    return () => {
      listeners.delete(setC);
      document.removeEventListener('visibilitychange', onFocus);
      window.clearInterval(timer);
    };
  }, []);
  return c;
}
