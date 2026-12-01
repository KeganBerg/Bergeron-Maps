import { useState } from 'react';
import { ASSET_BY_KEY, symbolSupport } from '../assets/library';
import { SymbolIcon, SymbolPicker } from './SymbolPicker';
import type { AssetObject, MapObject } from '../model/types';
import { CommitInput } from '../ui/fields';
import { hasInsideLabel, LabelAdjust } from './LabelAdjust';
import { Icon } from '../ui/icons';
import { useEditor } from './store';
import { floorGroup, interiorFloors } from '../model/interiors';
import { canHaveInterior } from '../assets/library';
import { useFocusOnEdit } from './useFocusOnEdit';

export function AssetFields({ a }: { a: AssetObject }) {
  const doc = useEditor((s) => s.doc)!;
  const floorId = useEditor((s) => s.floorId);
  const ref = useFocusOnEdit();
  const st = useEditor.getState;
  const def = ASSET_BY_KEY[a.assetKey];
  const here = doc.floors.find((f) => f.id === floorId) ?? doc.floors[0];
  const others = floorGroup(doc, here).filter((f) => f.id !== floorId);
  const inside = interiorFloors(doc, a.id);
  return (
    <div className="fields">
      <label>
        Name
        <CommitInput
          ref={ref}
          value={a.name ?? ''}
          maxLength={60}
          placeholder={def?.name}
          data-testid="asset-name"
          onCommit={(v) => st().updateObjects([a.id], { name: v.trim() || undefined })}
        />
      </label>
      <label>
        {def?.labelPos === 'inside' ? 'Text on it' : 'Label on map'}
        <CommitInput
          value={a.label ?? ''}
          maxLength={40}
          placeholder={def?.labelPos === 'inside' ? def.label : '(none)'}
          data-testid="asset-label"
          onCommit={(v) => st().updateObjects([a.id], { label: v.trim() || undefined })}
        />
      </label>
      {def && hasInsideLabel(def) && !a.imageSrc && (
        <label className="check name-toggle">
          <input
            type="checkbox"
            checked={!a.labelHidden}
            data-testid="label-toggle"
            onChange={(e) =>
              st().updateObjects([a.id], { labelHidden: e.target.checked ? undefined : true } as Partial<MapObject>)
            }
          />
          Show the name on the map
        </label>
      )}
      {def && symbolSupport(def).custom && !a.imageSrc && <SymbolField a={a} builtIn={symbolSupport(def).builtIn} />}
      {def && hasInsideLabel(def) && !a.imageSrc && <LabelAdjust a={a} def={def} />}
      {def?.note && def.creates !== 'image' && <p className="hint">{def.note}</p>}
      {def && canHaveInterior(def) && !here.interiorOf && (
        <div className="interior-field" data-testid="interior-field">
          <span className="field-label">Inside</span>
          <button className="btn" onClick={() => st().enterBuilding(a.id)} data-testid="enter-building">
            <Icon name="enter" size={16} /> {inside.length ? 'Open floor plan' : 'Build the inside'}
          </button>
          <p className="hint">
            {inside.length
              ? `${inside.length} floor${inside.length > 1 ? 's' : ''} inside. Double-click the ${def.name.toLowerCase()} to go in too.`
              : 'Lay out offices, cubicles, desks and more. People viewing the map can tap it to go inside.'}
          </p>
        </div>
      )}
      {def?.connector && (
        <fieldset className="connects">
          <legend>Connects to</legend>
          {others.length === 0 && (
            <p className="hint">Add another floor to link this {def.name.toLowerCase()} to it.</p>
          )}
          {others.map((f) => (
            <label key={f.id} className="check">
              <input
                type="checkbox"
                checked={a.connectsTo?.includes(f.id) ?? false}
                onChange={(e) => {
                  const cur = a.connectsTo ?? [];
                  st().updateObjects([a.id], {
                    connectsTo: e.target.checked ? [...cur, f.id] : cur.filter((x) => x !== f.id),
                  } as Partial<MapObject>);
                }}
              />
              {f.name}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

export function SymbolField({ a, builtIn }: { a: AssetObject; builtIn: boolean }) {
  const [open, setOpen] = useState(false);
  const st = useEditor.getState;
  const up = (patch: Partial<AssetObject>) => st().updateObjects([a.id], patch as Partial<MapObject>);
  const shown = !a.symbolHidden;
  return (
    <div className="symbol-block" data-testid="symbol-field">
      <span className="field-label">Symbol</span>
      <div className="symbol-field">
        <label className="check">
          <input
            type="checkbox"
            checked={shown}
            data-testid="symbol-toggle"
            onChange={(e) => up({ symbolHidden: e.target.checked ? undefined : true })}
          />
          Show a symbol
        </label>
        {shown && (
          <>
            <span className="symbol-now" data-testid="symbol-current">
              {a.symbol ? (
                <>
                  <SymbolIcon path={a.symbol.path} size={20} />
                  <span>{a.symbol.name.replace(/_/g, ' ')}</span>
                </>
              ) : (
                <span>{builtIn ? 'Built-in' : 'None chosen'}</span>
              )}
            </span>
            <button className="btn small" onClick={() => setOpen(true)} data-testid="symbol-choose">
              {a.symbol ? 'Change' : 'Choose'}
            </button>
            {a.symbol && (
              <button className="btn small" onClick={() => up({ symbol: undefined })}>
                {builtIn ? 'Use built-in' : 'Remove'}
              </button>
            )}
          </>
        )}
      </div>
      {open && (
        <SymbolPicker
          current={a.symbol?.name}
          onClose={() => setOpen(false)}
          onPick={(sym) => {
            up({ symbol: sym, symbolHidden: undefined });
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
