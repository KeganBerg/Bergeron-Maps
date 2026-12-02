import { useSupportCounts } from '../cloud/supportInbox';
import { badgeCount } from '../model/supportTicket';
import type { Section, SectionKey } from '../model/workspace';
import { openHelp } from './Help';
import { Icon } from './icons';

/**
 * The side bar of the customer workspace (model/workspace.ts): the sections, then the foot of the
 * bar (Training, which is Bergeron Maps University, and Help and support). Rendered inside AppHeader's
 * nav, which lays it out as a side bar on wide screens and as tabs on phones.
 */
export function WorkspaceNav({
  sections,
  current,
  requests = 0,
  trainingLeft = 0,
}: {
  sections: Section[];
  current: SectionKey;
  requests?: number;
  /** Training videos this person has not finished yet. */
  trainingLeft?: number;
}) {
  // Red counts: replies from our team on Help and support; for our team, tickets waiting on Support tickets.
  const { replies, waiting } = useSupportCounts();
  const item = (s: Section) => (
    <a
      key={s.key}
      href={`#${s.to}`}
      className={`nav-tab${current === s.key ? ' on' : ''}`}
      aria-current={current === s.key ? 'page' : undefined}
      data-testid={`nav-${s.key}`}
    >
      <Icon name={s.icon} size={18} className="nav-icon" />
      {s.label}
      {s.key === 'team' && requests > 0 && (
        <span
          className="nav-count"
          aria-label={`${requests} manager ${requests === 1 ? 'request' : 'requests'} waiting`}
        >
          {requests}
        </span>
      )}
      {s.key === 'support' && waiting > 0 && (
        <span
          className="nav-count"
          aria-label={`${waiting} ${waiting === 1 ? 'ticket' : 'tickets'} waiting for a reply`}
        >
          {badgeCount(waiting)}
        </span>
      )}
      {s.key === 'training' && trainingLeft > 0 && (
        <span
          className="nav-count"
          aria-label={`${trainingLeft} training ${trainingLeft === 1 ? 'video' : 'videos'} left to watch`}
          data-testid="nav-training-left"
        >
          {trainingLeft}
        </span>
      )}
    </a>
  );
  return (
    <>
      {sections.filter((s) => !s.foot).map(item)}
      <span className="nav-spacer" aria-hidden="true" />
      {sections.filter((s) => s.foot).map(item)}
      <button type="button" className="nav-tab" onClick={() => openHelp()} data-testid="nav-help">
        <Icon name="help" size={18} className="nav-icon" />
        Help and support
        {replies > 0 && (
          <span
            className="nav-count"
            aria-label={`${replies} new ${replies === 1 ? 'reply' : 'replies'} on your support tickets`}
            data-testid="help-replies"
          >
            {badgeCount(replies)}
          </span>
        )}
      </button>
    </>
  );
}

/**
 * The same side bar, narrowed to icons, beside the map editor: the canvas keeps its room and the
 * rest of the workspace stays one click away. `onGo` saves the map before leaving it. Help is in the
 * editor's own top bar, which phones see too.
 */
export function WorkspaceRail({ sections, onGo }: { sections: Section[]; onGo: (to: string) => void }) {
  const item = (s: Section) => (
    <button
      key={s.key}
      type="button"
      className={`rail-item${s.key === 'maps' ? ' on' : ''}`}
      title={s.label}
      aria-current={s.key === 'maps' ? 'page' : undefined}
      onClick={() => onGo(s.to)}
      data-testid={`rail-${s.key}`}
    >
      <Icon name={s.icon} size={20} />
      <span>{s.short}</span>
    </button>
  );
  return (
    <nav className="workspace-rail" aria-label="Sections" data-testid="workspace-rail">
      {sections.filter((s) => !s.foot).map(item)}
      <span className="nav-spacer" aria-hidden="true" />
      {sections.filter((s) => s.foot).map(item)}
    </nav>
  );
}
