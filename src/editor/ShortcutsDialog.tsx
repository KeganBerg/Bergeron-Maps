import { useTr, msg } from '../i18n/appText';
import { Dialog } from '../ui/Dialog';
import { modLabel } from './useKeyboard';

/** Keys are written with {mod} for Ctrl+ (or ⌘ on a Mac), filled in when shown. */
const SECTIONS: { title: string; rows: [string, string][] }[] = [
  {
    title: msg('Edit'),
    rows: [
      [msg('Undo'), '{mod}Z'],
      [msg('Redo'), msg('{mod}Y or {mod}Shift+Z')],
      [msg('Cut, copy, paste'), '{mod}X, {mod}C, {mod}V'],
      [msg('Duplicate'), '{mod}D'],
      [msg('Duplicate while dragging'), msg('Hold Alt (Option on Mac) and drag')],
      [msg('Delete'), msg('Delete or Backspace')],
      [msg('Save and keep a version'), '{mod}S'],
    ],
  },
  {
    title: msg('Select and arrange'),
    rows: [
      [msg('Select all'), '{mod}A'],
      [msg('Add to or remove from the selection'), msg('Shift+click or {mod}click')],
      [msg('Select all of the same type'), msg('Right-click an object')],
      [msg('Find a space or object on the map'), '{mod}F'],
      [msg('Type on the map (number, label, name)'), msg('Double-click a selected object')],
      [msg('Deselect, or leave a row'), 'Esc'],
      [msg('Call off a drag or selection box'), msg('Esc while dragging')],
      [msg('Nudge 1 px, or 10 px'), msg('Arrow keys, Shift+arrow keys')],
      [msg('Bring forward, send backward'), '{mod}], {mod}['],
      [msg('Bring to front, send to back'), msg('{mod}Shift+], {mod}Shift+[')],
      [msg('Edit one space in a row'), msg('Double-click it')],
    ],
  },
  {
    title: msg('Without a mouse'),
    rows: [
      [msg('Add an object at the middle of the screen'), msg('Tab to it in the Add list, then Enter')],
      [msg('Add a row of spaces'), msg('Add row by number, then type the count and size')],
      [msg('Pick an object'), msg('{mod}F and type its number or name, or use the Layers list')],
      [msg('Move through the Layers list'), msg('Tab into it, then up and down arrows, Enter to select')],
      [msg('Size, turn and rename'), msg('The fields on the right, once something is selected')],
      [msg('Switch floors'), msg('Tab to the floor tabs at the bottom, then Enter')],
    ],
  },
  {
    title: msg('View'),
    rows: [
      [msg('Zoom in, zoom out'), msg('{mod}plus, {mod}minus, or scroll / pinch')],
      [msg('Zoom to 100%'), '{mod}0'],
      [msg('Fit the floor to the screen'), msg('Shift+1')],
      [msg('Zoom to the selection'), msg('Shift+2')],
      [msg('Pan'), msg('Hold Space and drag, or drag with the middle button')],
      [msg('This list'), '?'],
    ],
  },
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const t = useTr();
  return (
    <Dialog
      title={t('Keyboard shortcuts')}
      onClose={onClose}
      wide
      footer={
        <button className="btn primary" onClick={onClose}>
          {t('Done')}
        </button>
      }
    >
      <div className="shortcuts" data-testid="shortcuts">
        {SECTIONS.map((s) => (
          <section key={s.title}>
            <h3>{t(s.title)}</h3>
            <dl>
              {s.rows.map(([what, keys]) => (
                <div key={what}>
                  <dt>{t(what)}</dt>
                  <dd>
                    <kbd>{t(keys, { mod: modLabel })}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
