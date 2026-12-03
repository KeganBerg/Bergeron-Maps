import { LANGUAGES, type LanguageCode } from '../i18n/languages';
import type { Dispatch, RefCallback, SetStateAction } from 'react';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { ACCESS_LABEL, describe, type Access, type ManagerRequest, type Member, type Site } from './teamAccess';
import type { Role } from './session';

/** Pieces of the Sites and people page (TeamPage.tsx) that only show what they're given. */

/** People who joined a site with its code and asked to manage it. */
export function ManagerRequests({
  requests,
  sites,
  decide,
  listRef,
}: {
  requests: ManagerRequest[];
  sites: Site[];
  decide: (q: ManagerRequest, approve: boolean) => Promise<void>;
  listRef: RefCallback<HTMLElement>;
}) {
  return (
    <section className="panel-card requests" data-testid="manager-requests">
      <h3>Manager requests</h3>
      <p className="muted small">
        These people joined a site with its code and asked to manage it. Approve makes them site manager of that site
        only.
      </p>
      <ul className="people" ref={listRef}>
        {requests.map((q) => (
          <li key={q.id} data-testid={`request-${q.email}`}>
            <span>
              <strong>{q.email}</strong>
              <span className="muted small">
                {sites.find((x) => x.id === q.facility_id)?.name ?? 'A site'}, asked{' '}
                {new Date(q.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                {q.note ? `: “${q.note}”` : ''}
              </span>
            </span>
            <span className="site-actions">
              <button
                className="btn small primary"
                onClick={() => void decide(q, true)}
                data-testid={`approve-${q.email}`}
              >
                Approve
              </button>
              <button className="btn small" onClick={() => void decide(q, false)}>
                Deny
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Email, kind of access and site for a new person. */
export function GiveAccessForm({
  email,
  setEmail,
  emailLang,
  setEmailLang,
  access,
  setAccess,
  siteId,
  setSiteId,
  sites,
  full,
  onAdd,
  formRef,
}: {
  email: string;
  setEmail: (v: string) => void;
  /** The language of the email that tells them (src/i18n/emails.ts). */
  emailLang: LanguageCode;
  setEmailLang: (v: LanguageCode) => void;
  access: Access;
  setAccess: (v: Access) => void;
  siteId: string;
  setSiteId: (v: string) => void;
  sites: Site[];
  /** Account leads and regional managers can also give regional access. */
  full: boolean;
  onAdd: () => void;
  formRef: RefCallback<HTMLElement>;
}) {
  return (
    <section className="panel-card">
      <h3>Give someone access</h3>
      <form
        className="add-person"
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          onAdd();
        }}
      >
        <label className="stack">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            required
          />
        </label>
        <label className="stack">
          Access
          <select value={access} onChange={(e) => setAccess(e.target.value as Access)}>
            {(Object.keys(ACCESS_LABEL) as Access[])
              .filter((a) => full || a !== 'regional')
              .map((a) => (
                <option key={a} value={a}>
                  {ACCESS_LABEL[a]}
                </option>
              ))}
          </select>
        </label>
        {access !== 'regional' && (
          <label className="stack">
            Site
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="stack">
          Email language
          <select value={emailLang} onChange={(e) => setEmailLang(e.target.value as LanguageCode)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} lang={l.htmlLang}>
                {l.native === l.english ? l.native : `${l.english} (${l.native})`}
              </option>
            ))}
          </select>
        </label>
        <button className="btn primary" disabled={!email.trim() || (access !== 'regional' && !siteId)}>
          Give access
        </button>
      </form>
    </section>
  );
}

type Moving = { member: Member; from: string; to: string };

/** Moves someone from one site to another, keeping their role. */
export function MoveMemberDialog({
  moving,
  setMoving,
  sites,
  onMove,
}: {
  moving: Moving;
  setMoving: Dispatch<SetStateAction<Moving | null>>;
  sites: Site[];
  onMove: () => void;
}) {
  return (
    <Dialog
      title={`Move ${moving.member.email}`}
      onClose={() => setMoving(null)}
      footer={
        <>
          <button className="btn" onClick={() => setMoving(null)}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!moving.to || moving.to === moving.from}
            onClick={() => onMove()}
            data-testid="move-confirm"
          >
            Move
          </button>
        </>
      }
    >
      <p>They keep the same role. Maps stay with each site.</p>
      {moving.member.facility_ids!.length > 1 && (
        <label className="stack">
          From
          <select value={moving.from} onChange={(e) => setMoving({ ...moving, from: e.target.value })}>
            {moving.member.facility_ids!.map((id) => (
              <option key={id} value={id}>
                {sites.find((x) => x.id === id)?.name ?? 'A site'}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="stack">
        To
        <select value={moving.to} onChange={(e) => setMoving({ ...moving, to: e.target.value })} data-testid="move-to">
          {sites
            .filter((x) => !moving.member.facility_ids!.includes(x.id))
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
        </select>
      </label>
    </Dialog>
  );
}

/** Each person has one kind of access in a company, so a new grant can replace what they have. */
export function ReplaceAccessDialog({
  replacing,
  sites,
  onCancel,
  onConfirm,
}: {
  replacing: { member: Member; role: Role; ids: string[] | null };
  sites: Site[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Change ${replacing.member.email}’s access?`}
      confirmLabel="Change access"
      onCancel={onCancel}
      onConfirm={onConfirm}
      message={
        <>
          <p>
            They’re {describe(replacing.member, sites)} now. Each person has one kind of access in a company, so this
            replaces it with{' '}
            <strong>
              {describe({ ...replacing.member, role: replacing.role, facility_ids: replacing.ids }, sites)}
            </strong>
            .
          </p>
        </>
      }
    />
  );
}

/** Taking someone's access away. A site manager can only take away the sites they manage themselves. */
export function RemoveMemberDialog({
  member,
  losesOnly,
  onCancel,
  onConfirm,
}: {
  member: Member;
  /** Names of the sites they lose when only some are taken away; null when they lose all access. */
  losesOnly: string[] | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      title={`Remove ${member.email}?`}
      confirmLabel="Remove access"
      danger
      onCancel={onCancel}
      onConfirm={onConfirm}
      message={
        losesOnly ? (
          <p>They lose access to {losesOnly.join(', ')} right away. They keep their other sites.</p>
        ) : (
          <p>
            They lose access right away and are signed out on every device. Maps, site codes and links stay with the
            site.
          </p>
        )
      }
    />
  );
}
