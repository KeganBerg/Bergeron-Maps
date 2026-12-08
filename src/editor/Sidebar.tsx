import { useTr } from '../i18n/appText';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '../ui/icons';
import { AssetLibrary } from './AssetLibrary';
import { LayersPanel } from './LayersPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { useEditor } from './store';

export function Sidebar() {
  const t = useTr();
  const [tab, setTab] = useState<'add' | 'layers'>('add');
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 700px)').matches,
  );
  const tool = useEditor((s) => s.tool);
  const st = useEditor.getState;

  // A double tap on a label, or a new text label placed with a finger, goes to its field in
  // the side panel. On a phone the panel starts shut, so open it first (it did nothing before).
  useEffect(() => {
    if (!collapsed) return;
    const open = () => {
      flushSync(() => setCollapsed(false));
      requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('bm:edit-label')));
    };
    window.addEventListener('bm:edit-label', open);
    return () => window.removeEventListener('bm:edit-label', open);
  }, [collapsed]);

  if (collapsed)
    return (
      <aside className="sidebar collapsed">
        <button
          className="icon-btn"
          title={t('Show sidebar')}
          aria-label={t('Show sidebar')}
          onClick={() => setCollapsed(false)}
        >
          <Icon name="panel" />
        </button>
      </aside>
    );

  const addRowAtCenter = () => {
    const s = st();
    const v = s.viewport;
    s.openRowDialog({
      x: (s.viewSize.width / 2 - v.x) / v.scale - 200,
      y: (s.viewSize.height / 2 - v.y) / v.scale,
      rotation: 0,
    });
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-tabs">
        <div className="sidebar-tablist" role="tablist" aria-label={t('Sidebar')}>
          <button
            role="tab"
            aria-selected={tab === 'add'}
            className={tab === 'add' ? 'active' : ''}
            onClick={() => setTab('add')}
          >
            <Icon name="shapes" size={16} /> {t('Add')}
          </button>
          <button
            role="tab"
            aria-selected={tab === 'layers'}
            className={tab === 'layers' ? 'active' : ''}
            onClick={() => setTab('layers')}
            data-testid="tab-layers"
          >
            <Icon name="layers" size={16} /> {t('Layers')}
          </button>
        </div>
        <button
          className="icon-btn collapse"
          title={t('Hide sidebar')}
          aria-label={t('Hide sidebar')}
          onClick={() => setCollapsed(true)}
        >
          <Icon name="chevronLeft" />
        </button>
      </div>
      <div className="sidebar-body">
        {tab === 'add' ? (
          <>
            <section className="spaces-tools">
              <h4>{t('Rows of spaces')}</h4>
              <button
                className={`btn block primary-soft${tool.type === 'row' ? ' on' : ''}`}
                onClick={() => st().setTool(tool.type === 'row' ? { type: 'select' } : { type: 'row' })}
                data-testid="tool-row"
              >
                <Icon name="rows" size={16} /> {t('Draw a row of spaces')}
              </button>
              {tool.type === 'row' && (
                <p className="hint">{t('Drag across the map where the row goes, or click once to place it.')}</p>
              )}
              <button className="btn block" onClick={addRowAtCenter} data-testid="add-row">
                <Icon name="plus" size={16} /> {t('Add row by number')}
              </button>
            </section>
            <AssetLibrary />
          </>
        ) : (
          <LayersPanel />
        )}
      </div>
      <PropertiesPanel />
    </aside>
  );
}
