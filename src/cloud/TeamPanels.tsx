import { T } from '../i18n/T';
import { appDate } from '../i18n/dates';
import { useTr } from '../i18n/appText';
import { LANGUAGES, type LanguageCode } from '../i18n/languages';
import type { Dispatch, RefCallback, SetStateAction } from 'react';
import { ConfirmDialog, Dialog } from '../ui/Dialog';
import { Icon } from '../ui/icons';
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
  const t = useTr();
  return (
    <section className="panel-card requests" data-testid="manager-requests">
      <h3>{t('Manager requests')}</h3>
      <p className="muted small">
        {t(
          'These people joined a site with its code and asked to manage it. Approve makes them site manager of that site only.',
        )}
      </p>
      <ul className="people" ref={listRef}>
        {requests.map((q) => (
          <li key={q.id} data-testid={`request-${q.email}`}>
            <span>
              <strong>{q.email}</strong>
              <span className="muted small">
                {t('{site}, asked {when}', {
                  site: sites.find((x) => x.id === q.facility_id)?.name ?? t('A site'),
                  when: appDate(q.created_at, { month: 'short', day: 'numeric' }),
                })}
                {q.note ? `: “${q.note}”` : ''}
              </span>
            </span>
            <span className="site-actions">
              <button
                className="btn small primary"
                onClick={() => void decide(q, true)}
                data-testid={`approve-${q.email}`}
              >
                {t('Approve')}
              </button>
              <button className="btn small" onClick={() => void decide(q, false)}>
                {t('Deny')}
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
  const t = useTr();
  return (
    <section className="panel-card">
      <h3>{t('Give someone access')}</h3>
      <form
        className="add-person"
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault();
          onAdd();
        }}
      >
        <label className="stack">
          {t('Email')}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            required
          />
        </label>
        <label className="stack">
          {t('Access')}
          <select value={access} onChange={(e) => setAccess(e.target.value as Access)}>
            {(Object.keys(ACCESS_LABEL) as Access[])
              .filter((a) => full || a !== 'regional')
              .map((a) => (
                <option key={a} value={a}>
                  {t(ACCESS_LABEL[a])}
                </option>
              ))}
          </select>
        </label>
        {access !== 'regional' && (
          <label className="stack">
            {t('Site')}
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
          {t('Email language')}
          <select value={emailLang} onChange={(e) => setEmailLang(e.target.value as LanguageCode)}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} lang={l.htmlLang}>
                {l.native === l.english ? l.native : `${l.english} (${l.native})`}
              </option>
            ))}
          </select>
        </label>
        <button className="btn primary" disabled={!email.trim() || (access !== 'regional' && !siteId)}>
          {t('Give access')}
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
  const t = useTr();
  return (
    <Dialog
      title={t('Move {email}', { email: moving.member.email })}
      onClose={() => setMoving(null)}
      footer={
        <>
          <button className="btn" onClick={() => setMoving(null)}>
            {t('Cancel')}
          </button>
          <button
            className="btn primary"
            disabled={!moving.to || moving.to === moving.from}
            onClick={() => onMove()}
            data-testid="move-confirm"
          >
            {t('Move')}
          </button>
        </>
      }
    >
      <p>{t('They keep the same role. Maps stay with each site.')}</p>
      {moving.member.facility_ids!.length > 1 && (
        <label className="stack">
          {t('From')}
          <select value={moving.from} onChange={(e) => setMoving({ ...moving, from: e.target.value })}>
            {moving.member.facility_ids!.map((id) => (
              <option key={id} value={id}>
                {sites.find((x) => x.id === id)?.name ?? t('A site')}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="stack">
        {t('To')}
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
  const t = useTr();
  return (
    <ConfirmDialog
      title={t('Change {email}’s access?', { email: replacing.member.email })}
      confirmLabel={t('Change access')}
      onCancel={onCancel}
      onConfirm={onConfirm}
      message={
        <>
          <p>
            <T
              text="They’re {now} now. Each person has one kind of access in a company, so this replaces it with {next}."
              now={describe(replacing.member, sites)}
              next={
                <strong>
                  {describe({ ...replacing.member, role: replacing.role, facility_ids: replacing.ids }, sites)}
                </strong>
              }
            />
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
  const t = useTr();
  return (
    <ConfirmDialog
      title={t('Remove {email}?', { email: member.email })}
      confirmLabel={t('Remove access')}
      danger
      onCancel={onCancel}
      onConfirm={onConfirm}
      message={
        losesOnly ? (
          <p>
            {t('They lose access to {join} right away. They keep their other sites.', { join: losesOnly.join(', ') })}
          </p>
        ) : (
          <p>
            {t(
              'They lose access right away and are signed out on every device. Maps, site codes and links stay with the site.',
            )}
          </p>
        )
      }
    />
  );
}

/** Renames a site's link in place (…/#/<name>), with the warning that printed signs stop working. */
export function LinkEditForm({
  value,
  onChange,
  onSave,
  onCancel,
}: {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const t = useTr();
  return (
    <form
      className="link-edit"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <span className="muted small">…/#/</span>
      <input
        autoFocus
        value={value}
        maxLength={50}
        aria-label={t('Link name')}
        data-testid="slug-input"
        onChange={(e) => onChange(e.target.value)}
      />
      <button className="btn small primary">{t('Save')}</button>
      <button type="button" className="btn small" onClick={onCancel}>
        {t('Cancel')}
      </button>
      <span className="muted small link-warning" data-testid="slug-warning">
        {t(
          'Printed QR signs and links already shared with the old name stop working. Print new signs after you change it.',
        )}
      </span>
    </form>
  );
}

/** The Add site row under the site list. */
export function AddSiteForm({
  value,
  onChange,
  onAdd,
}: {
  value: string;
  onChange: (value: string) => void;
  onAdd: () => void;
}) {
  const t = useTr();
  return (
    <form
      className="inline-form"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd();
      }}
    >
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('Site Name')} maxLength={120} />
      <button className="btn" disabled={!value.trim()}>
        <Icon name="plus" size={14} /> {t('Add site')}
      </button>
    </form>
  );
}
