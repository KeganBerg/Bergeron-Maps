-- A daily limit on emails from the website's public forms (the contact form, and later the quote form).
--
-- Anyone can post those forms without signing in, and each post sends an email through Resend, which
-- also sends the order, welcome and sign-in emails, about 100 a day on the free plan. A script posting
-- a form all day could use that up and stop the emails customers need. The Worker's per-minute rate
-- limits (wrangler.jsonc) slow a script down; this counter is the daily ceiling behind them. Only the
-- Worker calls it, with the service role key, before sending a form's email.

create table if not exists public.form_sends (
  day date not null,
  form text not null check (length(form) between 1 and 40),
  sent integer not null default 0,
  primary key (day, form)
);
alter table public.form_sends enable row level security;
revoke all on public.form_sends from anon, authenticated;

-- Counts one send of the form today (UTC) and answers whether it is still within the day's limit.
-- Counting refused sends too keeps the answer "no" for the rest of the day once the limit is reached.
-- Days older than a month are cleared so the table stays a few rows long.
create or replace function public.take_form_send(p_form text, p_daily_limit integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into public.form_sends (day, form, sent) values (current_date, p_form, 1)
  on conflict (day, form) do update set sent = public.form_sends.sent + 1
  returning sent into n;
  delete from public.form_sends where day < current_date - 31;
  return n <= p_daily_limit;
end $$;

revoke execute on function public.take_form_send(text, integer) from public, anon, authenticated;
grant execute on function public.take_form_send(text, integer) to service_role;
