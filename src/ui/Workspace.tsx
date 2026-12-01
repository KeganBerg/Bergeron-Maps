import type { Section, SectionKey } from '../model/workspace';
import { UNIVERSITY_URL } from '../model/lessons';
import { openHelp } from './Help';
import { Icon } from './icons';

/**
 * The side bar of the customer workspace (model/workspace.ts): the sections, then Training
 * (Bergeron Maps University, in a new tab) and Help and support at the bottom. Rendered inside
 * AppHeader's nav, which lays it out as a side bar on wide screens and as tabs on phones.
 */
export function WorkspaceNav({
  sections,
  current,
  requests = 0,
}: {
  sections: Section[];
  current: SectionKey;
  requests?: number;
}) {
  return (
    <>
      {sections.map((s) => (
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
        </a>
      ))}
      <span className="nav-spacer" aria-hidden="true" />
      <a href={UNIVERSITY_URL} target="_blank" rel="noopener" className="nav-tab" data-testid="nav-training">
        <Icon name="book" size={18} className="nav-icon" />
        Training
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      <button type="button" className="nav-tab" onClick={() => openHelp()} data-testid="nav-help">
        <Icon name="help" size={18} className="nav-icon" />
        Help and support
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
  return (
    <nav className="workspace-rail" aria-label="Sections" data-testid="workspace-rail">
      {sections.map((s) => (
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
      ))}
      <span className="nav-spacer" aria-hidden="true" />
      <a
        className="rail-item"
        href={UNIVERSITY_URL}
        target="_blank"
        rel="noopener"
        title="Training (opens in a new tab)"
        data-testid="rail-training"
      >
        <Icon name="book" size={20} />
        <span>Training</span>
      </a>
    </nav>
  );
}
