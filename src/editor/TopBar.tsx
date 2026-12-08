import { useTr, msg } from '../i18n/appText';
import { appDate } from '../i18n/dates';
import { BrandMark } from '../ui/Brand';
import type { SnapMode } from '../model/snapping';
import { CommitInput, toNumber } from '../ui/fields';
import { openHelp } from '../ui/Help';
import { Icon, type IconName } from '../ui/icons';
import { modLabel } from './useKeyboard';
import { DropdownSelect, type DropdownOption } from '../ui/DropdownSelect';
import { DownloadMenu } from './DownloadMenu';
import { LanguagePicker } from '../ui/LanguagePicker';
import { useEditor, type SaveStatus } from './store';
import { fitFloor, zoomBy } from './view';

const SNAP_OPTIONS: DropdownOption<SnapMode>[] = [
  { value: 'smart', label: msg('Smart') },
  { value: 'grid', label: msg('Grid') },
  { value: 'free', label: msg('Free') },
];

const STATUS: Record<SaveStatus, { text: string; tone: string }> = {
  saved: { text: msg('Saved'), tone: 'ok' },
  unsaved: { text: msg('Unsaved changes'), tone: 'pending' },
  saving: { text: msg('Saving…'), tone: 'pending' },
  failed: { text: msg('Save failed, retrying'), tone: 'error' },
  conflict: { text: msg('Changed elsewhere'), tone: 'error' },
};

function ToolButton({
  icon,
  label,
  onClick,
  disabled,
  active,
  testId,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  testId?: string;
}) {
  return (
    <button
      className={`icon-btn${active ? ' on' : ''}`}
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      data-testid={testId}
    >
      <Icon name={icon} />
    </button>
  );
}

export type PublishState = 'never' | 'changes' | 'current';

const PUBLISH_TEXT: Record<PublishState, string> = {
  never: msg('Not published yet: employees can’t see this map'),
  changes: msg('Employees see an older version until you publish'),
  current: msg('Employees see this version'),
};

export function TopBar({
  onSave,
  onHistory,
  onPreview,
  onHome,
  onPublish,
  publishing,
  publishState,
  publishedAt,
}: {
  onSave: () => void;
  onHistory: () => void;
  onPreview: () => void;
  onHome: () => void;
  onPublish: () => void;
  publishing: boolean;
  publishState: PublishState;
  publishedAt?: string;
}) {
  const t = useTr();
  const doc = useEditor((s) => s.doc)!;
  const status = useEditor((s) => s.saveStatus);
  const error = useEditor((s) => s.saveError);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const hasSel = useEditor((s) => s.selection.length > 0);
  const hasClip = useEditor((s) => !!s.clipboard);
  const tool = useEditor((s) => s.tool);
  const snapMode = useEditor((s) => s.snapMode);
  const scale = useEditor((s) => s.viewport.scale);
  const st = useEditor.getState;

  const fit = fitFloor;
  // Offline is said plainly (the reason is otherwise only in the tooltip, which phones never show).
  const info =
    status === 'failed' && /offline/i.test(error ?? '')
      ? { text: t('Offline, saves when back'), tone: 'error' }
      : { ...STATUS[status], text: t(STATUS[status].text) };
  return (
    <header className="topbar">
      <div className="group">
        <button className="icon-btn brand-home" title={t('All maps')} aria-label={t('All maps')} onClick={onHome}>
          <BrandMark size={28} title={t('All maps')} />
        </button>
        <CommitInput
          className="map-name"
          value={doc.name}
          maxLength={80}
          aria-label={t('Map name')}
          data-testid="map-name-input-top"
          onCommit={(v) => st().renameMap(v)}
        />
        <span
          className={`save-status ${info.tone}`}
          title={error ? t(error) : status === 'saved' ? t('Saved in this browser on this device') : info.text}
          data-testid="save-status"
          role="status"
        >
          {info.tone === 'ok' ? (
            <Icon name="check" size={14} />
          ) : info.tone === 'error' ? (
            <Icon name="alert" size={14} />
          ) : null}
          <span className="save-text">{info.text}</span>
        </span>
        <button
          className="btn small"
          onClick={onSave}
          title={t('Save now and keep a version ({mod}S)', { mod: modLabel })}
          data-testid="save"
        >
          <Icon name="save" size={14} /> {t('Save')}
        </button>
      </div>

      <div className="group tools">
        <ToolButton
          icon="undo"
          label={t('Undo ({mod}Z)', { mod: modLabel })}
          onClick={() => st().undo()}
          disabled={!canUndo}
          testId="undo"
        />
        <ToolButton
          icon="redo"
          label={t('Redo ({mod}Y)', { mod: modLabel })}
          onClick={() => st().redo()}
          disabled={!canRedo}
          testId="redo"
        />
        <span className="sep" />
        <ToolButton
          icon="cut"
          label={t('Cut ({mod}X)', { mod: modLabel })}
          onClick={() => st().cut()}
          disabled={!hasSel}
        />
        <ToolButton
          icon="copy"
          label={t('Copy ({mod}C)', { mod: modLabel })}
          onClick={() => st().copy()}
          disabled={!hasSel}
          testId="copy"
        />
        <ToolButton
          icon="paste"
          label={t('Paste ({mod}V)', { mod: modLabel })}
          onClick={() => st().paste()}
          disabled={!hasClip}
          testId="paste"
        />
        <span className="sep" />
        <ToolButton
          icon="cursor"
          label={t('Select (Esc)')}
          onClick={() => st().setTool({ type: 'select' })}
          active={tool.type === 'select'}
        />
        <ToolButton
          icon="hand"
          label={t('Pan (or hold Space and drag)')}
          onClick={() => st().setTool({ type: 'hand' })}
          active={tool.type === 'hand'}
        />
        <ToolButton
          icon="text"
          label={t('Add a text label')}
          onClick={() => st().setTool({ type: 'text' })}
          active={tool.type === 'text'}
          testId="tool-text"
        />
        <ToolButton
          icon="cutFree"
          label={t('Cut out a shape: draw freely over a zone, ground area, road or building')}
          onClick={() => st().setTool({ type: 'cut', mode: 'free' })}
          active={tool.type === 'cut' && tool.mode === 'free'}
          testId="tool-cut-free"
        />
        <ToolButton
          icon="cutGrid"
          label={t('Cut out a rectangle that snaps to the grid, for precise cuts')}
          onClick={() => st().setTool({ type: 'cut', mode: 'grid' })}
          active={tool.type === 'cut' && tool.mode === 'grid'}
          testId="tool-cut-grid"
        />
        <span className="sep" />
        {/* A span, not a label: a label around the list's button would click the button again on a pick. */}
        <span className="snap">
          <span className="muted" aria-hidden="true">
            {t('Snap')}
          </span>
          <DropdownSelect
            value={snapMode}
            options={SNAP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
            onChange={(v) => st().setSnapMode(v)}
            label={t('Snap')}
            title={t('Smart: lines up with nearby objects. Grid: snaps to a grid. Free: no snapping.')}
            testId="snap-mode"
          />
        </span>
        {snapMode === 'grid' && (
          <label className="snap" title={t('Grid size')}>
            <CommitInput
              type="number"
              className="grid-size"
              value={doc.settings.gridSize}
              min={1}
              max={200}
              onCommit={(v) => st().setGridSize(toNumber(v, doc.settings.gridSize, 1, 200))}
              aria-label={t('Grid size')}
            />
          </label>
        )}
        <span className="sep" />
        <ToolButton
          icon="zoomOut"
          label={t('Zoom out ({mod}minus, scroll wheel or pinch)', { mod: modLabel })}
          onClick={() => zoomBy(1 / 1.25)}
        />
        <button
          className="zoom-pct"
          onClick={() => zoomBy(1 / scale)}
          title={t('Reset to 100% ({mod}0)', { mod: modLabel })}
        >
          {Math.round(scale * 100)}%
        </button>
        <ToolButton
          icon="zoomIn"
          label={t('Zoom in ({mod}plus, scroll wheel or pinch)', { mod: modLabel })}
          onClick={() => zoomBy(1.25)}
        />
        <ToolButton icon="fit" label={t('Fit floor to screen (Shift+1)')} onClick={fit} testId="fit" />
        <ToolButton
          icon="search"
          label={t('Find a space or object on the map ({mod}F)', { mod: modLabel })}
          onClick={() => window.dispatchEvent(new CustomEvent('bm:find'))}
          testId="find"
        />
      </div>

      <div className="group">
        <LanguagePicker compact />
        <ToolButton
          icon="help"
          label={t('Help and support: videos for the editor, shortcuts, and how to reach us')}
          onClick={() => openHelp('editor')}
          testId="help"
        />
        <ToolButton icon="history" label={t('Version history')} onClick={onHistory} testId="history" />
        <DownloadMenu />
        <button className="btn" onClick={onPreview} data-testid="preview">
          <Icon name="play" size={14} /> {t('Preview')}
        </button>
        <button
          className={`btn ${publishState === 'current' ? 'published' : 'primary'}`}
          onClick={onPublish}
          disabled={publishing}
          title={
            publishedAt
              ? t('{state} (last published {when})', {
                  state: t(PUBLISH_TEXT[publishState]),
                  when: appDate(publishedAt, { dateStyle: 'medium', timeStyle: 'short' }),
                })
              : t(PUBLISH_TEXT[publishState])
          }
          data-testid="publish"
          data-state={publishState}
        >
          {publishing ? (
            t('Publishing…')
          ) : publishState === 'current' ? (
            <>
              <Icon name="check" size={14} /> {t('Published')}
            </>
          ) : publishState === 'changes' ? (
            t('Publish changes')
          ) : (
            t('Publish')
          )}
        </button>
      </div>
    </header>
  );
}
