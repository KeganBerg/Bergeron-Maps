import { describe, expect, it } from 'vitest';
import { createFloor, createMap } from './factory';
import { buildRowSpaces, DEFAULT_ROW } from './rows';
import { searchMap } from './search';

function garage() {
  const doc = createMap('Garage');
  const f1 = doc.floors[0];
  const f2 = createFloor('Level 2');
  doc.floors.push(f2);
  const a = { ...DEFAULT_ROW, id: 'r1', prefix: 'B', count: 20 };
  f1.objects.push(...buildRowSpaces(a, { x: 0, y: 0, rotation: 0 }, f1.layers[2].id));
  const b = { ...DEFAULT_ROW, id: 'r2', prefix: 'C', count: 5 };
  f2.objects.push(...buildRowSpaces(b, { x: 0, y: 0, rotation: 0 }, f2.layers[2].id));
  f2.objects.push({
    id: 'st',
    kind: 'asset',
    assetKey: 'stairs',
    name: 'Stairway 17',
    layerId: f2.layers[3].id,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    rotation: 0,
  });
  return doc;
}

describe('map search', () => {
  it('finds a space by identifier and reports its floor', () => {
    const hits = searchMap(garage(), 'B16');
    expect(hits[0]).toMatchObject({ exact: true, floorName: 'Floor 1', title: 'Space B16' });
  });

  it('ignores case, spaces and dashes', () => {
    expect(searchMap(garage(), 'b-16')[0].title).toBe('Space B16');
    expect(searchMap(garage(), ' c 3 ')[0]).toMatchObject({ title: 'Space C3', floorName: 'Level 2' });
  });

  it('lists exact match first, then other spaces starting with the query', () => {
    const titles = searchMap(garage(), 'B1').map((h) => h.title);
    expect(titles[0]).toBe('Space B1');
    expect(titles).toContain('Space B10');
    expect(titles).toContain('Space B19');
    expect(titles).not.toContain('Space B2');
  });

  it('distinguishes the same identifier on different floors', () => {
    const doc = garage();
    const f2 = doc.floors[1];
    f2.objects.push(
      ...buildRowSpaces(
        { ...DEFAULT_ROW, id: 'r3', prefix: 'B', start: 16, count: 1 },
        { x: 0, y: 0, rotation: 0 },
        f2.layers[2].id,
      ),
    );
    const hits = searchMap(doc, 'B16');
    expect(
      hits
        .filter((h) => h.exact)
        .map((h) => h.floorName)
        .sort(),
    ).toEqual(['Floor 1', 'Level 2']);
  });

  it('finds spaces by their number alone, after any prefix', () => {
    const titles = searchMap(garage(), '3').map((h) => h.title);
    expect(titles).toEqual(['Space B3', 'Space C3']);
    expect(searchMap(garage(), '16').map((h) => h.title)).toEqual(['Space B16']);
    const doc = garage();
    doc.floors[1].objects.push(
      ...buildRowSpaces(
        { ...DEFAULT_ROW, id: 'r4', prefix: 'F2 ', start: 12, count: 1 },
        { x: 0, y: 0, rotation: 0 },
        doc.floors[1].layers[2].id,
      ),
    );
    expect(searchMap(doc, '12').map((h) => h.title)).toEqual(['Space B12', 'Space F2 12']);
  });

  it('returns nothing for unknown identifiers', () => {
    expect(searchMap(garage(), 'Z99')).toEqual([]);
  });

  it('finds landmarks by name', () => {
    expect(searchMap(garage(), 'stairway 17')[0]).toMatchObject({ title: 'Stairway 17', floorName: 'Level 2' });
  });

  it('skips hidden layers', () => {
    const doc = garage();
    doc.floors[0].layers[2].visible = false;
    expect(searchMap(doc, 'B16')).toEqual([]);
  });
});

describe('per-floor space numbers', () => {
  it('finds "F6 37" when the employee types just 37, one hit per floor', () => {
    const doc = createMap('Garage');
    const f6 = createFloor('F6');
    doc.floors.push(f6);
    const sp = (label: string, layerId: string) => ({
      id: label,
      kind: 'space' as const,
      label,
      layerId,
      x: 0,
      y: 0,
      width: 9,
      height: 18,
      rotation: 0,
      labelPlacement: 'center' as const,
      fill: '#fff',
    });
    doc.floors[0].objects.push(sp('F1 37', doc.floors[0].layers[2].id), sp('F1 370', doc.floors[0].layers[2].id));
    f6.objects.push(sp('F6 37', f6.layers[2].id));
    const hits = searchMap(doc, '37');
    expect(hits.map((h) => h.title)).toEqual(['Space F1 37', 'Space F6 37', 'Space F1 370']);
    expect(hits[0].exact && hits[1].exact && !hits[2].exact).toBe(true);
    expect(searchMap(doc, 'F6 37').map((h) => h.title)).toEqual(['Space F6 37']);
  });

  it('finds quick-lot space "1B1" when the employee types B1', () => {
    const doc = createMap('Lot');
    const l = doc.floors[0].layers[2].id;
    const sp = (label: string) => ({
      id: label,
      kind: 'space' as const,
      label,
      layerId: l,
      x: 0,
      y: 0,
      width: 9,
      height: 18,
      rotation: 0,
      labelPlacement: 'center' as const,
      fill: '#fff',
    });
    doc.floors[0].objects.push(sp('1B1'), sp('1B10'), sp('2B1'));
    expect(searchMap(doc, 'B1').map((h) => h.title)).toEqual(['Space 1B1', 'Space 2B1']);
    expect(searchMap(doc, '1').map((h) => h.title)[0]).toBe('Space 1B1');
  });
});

describe('searching in the reader’s language', () => {
  it('finds a place typed without accents, the way people type on a phone', async () => {
    const { vi } = await import('../i18n/vi');
    const { es } = await import('../i18n/es');
    expect(searchMap(garage(), 'cau thang', vi.words)[0]?.title).toBe('Stairway 17');
    expect(searchMap(garage(), 'escalera', es.words)[0]?.title).toBe('Stairway 17');
    expect(searchMap(garage(), 'ESCALÉRA', es.words)[0]?.title).toBe('Stairway 17');
  });

  it('finds a space when the word the card shows is typed in front of it', async () => {
    const { es } = await import('../i18n/es');
    const { zh } = await import('../i18n/zh');
    const { vi } = await import('../i18n/vi');
    expect(searchMap(garage(), 'Space B16')[0]?.title).toBe('Space B16');
    expect(searchMap(garage(), 'espacio b16', es.words)[0]?.title).toBe('Espacio B16');
    expect(searchMap(garage(), '车位B16', zh.words)[0]?.title).toBe('车位 B16');
    expect(searchMap(garage(), 'cho dau B16', vi.words)[0]?.title).toBe('Chỗ đậu B16');
  });
});

describe('searching the way people really type', () => {
  it('reads the wide letters a Chinese keyboard types', async () => {
    const { zh } = await import('../i18n/zh');
    expect(searchMap(garage(), 'Ｂ１６', zh.words)[0]?.title).toBe('车位 B16');
    expect(searchMap(garage(), '车位Ｂ１６', zh.words)[0]?.title).toBe('车位 B16');
  });

  it('finds a place by a plural or another common name for it', async () => {
    const { es } = await import('../i18n/es');
    expect(searchMap(garage(), 'stairs')[0]?.title).toBe('Stairway 17');
    expect(searchMap(garage(), 'escaleras', es.words)[0]?.title).toBe('Stairway 17');
    const doc = garage();
    doc.floors[0].objects.push({
      ...doc.floors[1].objects.find((o) => o.id === 'st')!,
      id: 'el',
      assetKey: 'elevator',
      name: '',
    } as never);
    expect(searchMap(doc, 'ascensor', es.words).map((h) => h.object.id)).toEqual(['el']);
  });

  it('lists the accessible spaces when someone asks for them, in any language', async () => {
    const { zh } = await import('../i18n/zh');
    const { vi } = await import('../i18n/vi');
    const { tl } = await import('../i18n/tl');
    const { pt } = await import('../i18n/pt');
    const { ht } = await import('../i18n/ht');
    const doc = garage();
    const space = doc.floors[0].objects.find((o) => o.kind === 'space' && o.label === 'B3')!;
    if (space.kind === 'space') space.accessible = true;
    for (const [q, w] of [
      ['accessible', undefined],
      ['ADA', undefined],
      ['无障碍', zh.words],
      ['khuyet tat', vi.words],
      ['PWD', tl.words],
      ['deficiente', pt.words],
      ['vaga PCD', pt.words],
      ['cadeira de rodas', pt.words],
      ['andikape', ht.words],
    ] as const)
      expect(
        searchMap(doc, q, w).map((h) => h.object.id),
        q,
      ).toEqual([space.id]);
  });

  it('does not mistake a word that only contains "ADA" for a request for accessible spaces', async () => {
    const { pt } = await import('../i18n/pt');
    const doc = garage();
    const space = doc.floors[0].objects.find((o) => o.kind === 'space' && o.label === 'B3')!;
    if (space.kind === 'space') space.accessible = true;
    expect(searchMap(doc, 'escada', pt.words).map((h) => h.object.id)).toEqual(['st']);
  });

  it('finds a place by its French name for a Haitian Creole reader', async () => {
    const { ht } = await import('../i18n/ht');
    expect(searchMap(garage(), 'escalier', ht.words).map((h) => h.object.id)).toEqual(['st']);
    expect(searchMap(garage(), 'eskalye', ht.words).map((h) => h.object.id)).toEqual(['st']);
  });

  it('ignores small words like "the", "la" or "yo", and finds a space by another word for it', async () => {
    const { es } = await import('../i18n/es');
    const { fr } = await import('../i18n/fr');
    const { pt } = await import('../i18n/pt');
    const { ht } = await import('../i18n/ht');
    const ids = (q: string, w?: typeof es.words) => searchMap(garage(), q, w).map((h) => h.object.id);
    expect(ids('the stairs')).toEqual(['st']);
    expect(ids('las escaleras', es.words)).toEqual(['st']);
    expect(ids('l’escalier', fr.words)).toEqual(['st']);
    expect(ids('eskalye yo', ht.words)).toEqual(['st']);
    expect(searchMap(garage(), 'cajón B16', es.words)[0]?.title).toBe('Espacio B16');
    expect(searchMap(garage(), 'a vaga B16', pt.words)[0]?.title).toBe('Vaga B16');
    expect(searchMap(garage(), 'spot B16')[0]?.title).toBe('Space B16');
  });

  it('matches the start of a word, so a few letters inside another word find nothing', () => {
    expect(searchMap(garage(), 'stair').map((h) => h.object.id)).toEqual(['st']);
    expect(searchMap(garage(), 'airway')).toEqual([]);
  });
});
