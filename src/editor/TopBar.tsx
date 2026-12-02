import { BrandMark } from '../ui/Brand';
import type { SnapMode } from '../model/snapping';
import { CommitInput, toNumber } from '../ui/fields';
import { openHelp } from '../ui/Help';
import { Icon, type IconName } from '../ui/icons';
import { modLabel } from './useKeyboard';
import { DropdownSelect, type DropdownOption } from '../ui/DropdownSelect';
import { DownloadMenu } from './DownloadMenu';
import { useEditor, type SaveStatus } from './store';
import { fitFloor, zoomBy } from './view';

const SNAP_OPTIONS: DropdownOption<SnapMode>[] = [
  { value: 'smart', label: 'Smart' },
  { value: 'grid', label: 'Grid' },
  { value: 'free', label: 'Free' },
];

const STATUS: Record<SaveStatus, { text: string; tone: string }> = {
  saved: { text: 'Saved', tone: 'ok' },
  unsaved: { text: 'Unsaved changes', tone: 'pending' },
  saving: { text: 'Saving…', tone: 'pending' },
  failed: { text: 'Save failed, retrying', tone: 'error' },
  conflict: { text: 'Changed elsewhere', tone: 'error' },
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
  never: 'Not published yet: employees can’t see this map',
  changes: 'Employees see an older version until you publish',
  current: 'Employees see this version',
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
      ? { text: 'Offline, saves when back', tone: 'error' }
      : STATUS[status];
  return (
    <header className="topbar">
      <div className="group">
        <button className="icon-btn brand-home" title="All maps" aria-label="All maps" onClick={onHome}>
          <BrandMark size={28} title="All maps" />
        </button>
        <CommitInput
          className="map-name"
          value={doc.name}
          maxLength={80}
          aria-label="Map name"
          data-testid="map-name-input-top"
          onCommit={(v) => st().renameMap(v)}
        />
        <span
          className={`save-status ${info.tone}`}
          title={error ?? (status === 'saved' ? 'Saved in this browser on this device' : info.text)}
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
          title={`Save now and keep a version (${modLabel}S)`}
          data-testid="save"
        >
          <Icon name="save" size={14} /> Save
        </button>
      </div>

      <div className="group tools">
        <ToolButton
          icon="undo"
          label={`Undo (${modLabel}Z)`}
          onClick={() => st().undo()}
          disabled={!canUndo}
          testId="undo"
        />
        <ToolButton
          icon="redo"
          label={`Redo (${modLabel}Y)`}
          onClick={() => st().redo()}
          disabled={!canRedo}
          testId="redo"
        />
        <span className="sep" />
        <ToolButton icon="cut" label={`Cut (${modLabel}X)`} onClick={() => st().cut()} disabled={!hasSel} />
        <ToolButton
          icon="copy"
          label={`Copy (${modLabel}C)`}
          onClick={() => st().copy()}
          disabled={!hasSel}
          testId="copy"
        />
        <ToolButton
          icon="paste"
          label={`Paste (${modLabel}V)`}
          onClick={() => st().paste()}
          disabled={!hasClip}
          testId="paste"
        />
        <span className="sep" />
        <ToolButton
          icon="cursor"
          label="Select (Esc)"
          onClick={() => st().setTool({ type: 'select' })}
          active={tool.type === 'select'}
        />
        <ToolButton
          icon="hand"
          label="Pan (or hold Space and drag)"
          onClick={() => st().setTool({ type: 'hand' })}
          active={tool.type === 'hand'}
        />
        <ToolButton
          icon="text"
          label="Add a text label"
          onClick={() => st().setTool({ type: 'text' })}
          active={tool.type === 'text'}
          testId="tool-text"
        />
        <ToolButton
          icon="cutFree"
          label="Cut out a shape: draw freely over a zone, ground area, road or building"
          onClick={() => st().setTool({ type: 'cut', mode: 'free' })}
          active={tool.type === 'cut' && tool.mode === 'free'}
          testId="tool-cut-free"
        />
        <ToolButton
          icon="cutGrid"
          label="Cut out a rectangle that snaps to the grid, for precise cuts"
          onClick={() => st().setTool({ type: 'cut', mode: 'grid' })}
          active={tool.type === 'cut' && tool.mode === 'grid'}
          testId="tool-cut-grid"
        />
        <span className="sep" />
        {/* A span, not a label: a label around the list's button would click the button again on a pick. */}
        <span className="snap">
          <span className="muted" aria-hidden="true">
            Snap
          </span>
          <DropdownSelect
            value={snapMode}
            options={SNAP_OPTIONS}
            onChange={(v) => st().setSnapMode(v)}
            label="Snap"
            title="Smart: lines up with nearby objects. Grid: snaps to a grid. Free: no snapping."
            testId="snap-mode"
          />
        </span>
        {snapMode === 'grid' && (
          <label className="snap" title="Grid size">
            <CommitInput
              type="number"
              className="grid-size"
              value={doc.settings.gridSize}
              min={1}
              max={200}
              onCommit={(v) => st().setGridSize(toNumber(v, doc.settings.gridSize, 1, 200))}
              aria-label="Grid size"
            />
          </label>
        )}
        <span className="sep" />
        <ToolButton
          icon="zoomOut"
          label={`Zoom out (${modLabel}minus, scroll wheel or pinch)`}
          onClick={() => zoomBy(1 / 1.25)}
        />
        <button className="zoom-pct" onClick={() => zoomBy(1 / scale)} title={`Reset to 100% (${modLabel}0)`}>
          {Math.round(scale * 100)}%
        </button>
        <ToolButton
          icon="zoomIn"
          label={`Zoom in (${modLabel}plus, scroll wheel or pinch)`}
          onClick={() => zoomBy(1.25)}
        />
        <ToolButton icon="fit" label="Fit floor to screen (Shift+1)" onClick={fit} testId="fit" />
        <ToolButton
          icon="search"
          label={`Find a space or object on the map (${modLabel}F)`}
          onClick={() => window.dispatchEvent(new CustomEvent('bm:find'))}
          testId="find"
        />
      </div>

      <div className="group">
        <ToolButton
          icon="help"
          label="Help and support: videos for the editor, shortcuts, and how to reach us"
          onClick={() => openHelp('editor')}
          testId="help"
        />
        <ToolButton icon="history" label="Version history" onClick={onHistory} testId="history" />
        <DownloadMenu />
        <button className="btn" onClick={onPreview} data-testid="preview">
          <Icon name="play" size={14} /> Preview
        </button>
        <button
          className={`btn ${publishState === 'current' ? 'published' : 'primary'}`}
          onClick={onPublish}
          disabled={publishing}
          title={`${PUBLISH_TEXT[publishState]}${publishedAt ? ` (last published ${new Date(publishedAt).toLocaleString()})` : ''}`}
          data-testid="publish"
          data-state={publishState}
        >
          {publishing ? (
            'Publishing…'
          ) : publishState === 'current' ? (
            <>
              <Icon name="check" size={14} /> Published
            </>
          ) : publishState === 'changes' ? (
            'Publish changes'
          ) : (
            'Publish'
          )}
        </button>
      </div>
    </header>
  );
}
