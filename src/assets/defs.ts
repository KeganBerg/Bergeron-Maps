import type { LayerRole, SpaceVariant } from '../model/types';
import type { DrawFn } from './style';
import type { OutlineKind } from '../model/shape';

export const ASSET_CATEGORIES = [
  'Parking spaces',
  'Valet operations',
  'Vehicles',
  'Structural objects',
  'Roads and traffic',
  'Directional arrows',
  'Pedestrian areas',
  'Garage access',
  'Buildings and departments',
  'Service and preparation',
  'Schools and campuses',
  'Offices and interiors',
  'Outdoor environment',
  'Signs and safety',
  'Zones and boundaries',
  'Text and labels',
  'Location markers',
  'Background and reference',
  'Drawing elements',
  'Custom and reusable',
] as const;

export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

/**
 * How the Add panel groups the categories: a few top-level groups, ordered by the jobs
 * people do most (lay out parking, then roads and walkways, then signs and labels).
 * Every category appears exactly once (checked in library.test.ts).
 */
export const ASSET_GROUPS: { name: string; categories: AssetCategory[] }[] = [
  { name: 'Parking', categories: ['Parking spaces', 'Valet operations', 'Vehicles', 'Garage access'] },
  { name: 'Roads and walkways', categories: ['Roads and traffic', 'Directional arrows', 'Pedestrian areas'] },
  {
    name: 'Signs and labels',
    categories: ['Signs and safety', 'Text and labels', 'Location markers', 'Zones and boundaries'],
  },
  {
    name: 'Buildings and grounds',
    categories: [
      'Structural objects',
      'Buildings and departments',
      'Service and preparation',
      'Offices and interiors',
      'Schools and campuses',
      'Outdoor environment',
    ],
  },
  { name: 'Drawing and imports', categories: ['Drawing elements', 'Background and reference', 'Custom and reusable'] },
];

export interface TextPreset {
  text: string;
  fontSize: number;
  color: string;
  fill?: string;
  fillOpacity?: number;
  stroke?: string;
  strokeWidth?: number;
}

export interface AssetDef {
  key: string;
  name: string;
  category: AssetCategory;
  /** Also listed under these categories (the spec names some items twice). */
  also?: AssetCategory[];
  keywords: string[];
  /** Default size in map pixels (5 px = 1 ft). */
  width: number;
  height: number;
  layer: LayerRole;
  /** Prefix for automatic names: placing three stairways yields "Staircase 1..3". */
  namePrefix: string;
  /** Ramps, stairs, elevators, walkways can record which floors they reach. */
  connector?: boolean;
  /**
   * How walking directions (src/model/route.ts) treat this symbol: 'walk' and
   * 'road' are ways to walk, 'land' is slow ground (grass, trees), 'block'
   * can't be crossed, 'opener' makes a way through a wall or fence (doors,
   * gates, crosswalks), 'ignore' is drawn but doesn't change the ground.
   * Missing: decided from the symbol's category and layer.
   */
  walk?: 'walk' | 'road' | 'land' | 'block' | 'opener' | 'ignore';
  /** A way into a building from outside (directions go in and out of floor plans here). */
  entersBuilding?: boolean;
  /**
   * A good place for a printed "You are here" QR sign, where visitors arrive on a floor:
   * 1 is the best (elevators), then stairs, then doors. The Maps page's QR signs pick the
   * best one on each floor (src/model/signSpots.ts). Missing = not picked on its own.
   */
  signSpot?: 1 | 2 | 3 | 4;
  /**
   * What clicking the tile creates. 'asset' (default) is a drawn object;
   * 'space' a numbered parking space; 'text' a text box; 'background' and
   * 'image' open a file picker; 'soon' is listed but not built yet.
   */
  creates?: 'asset' | 'space' | 'text' | 'row' | 'background' | 'image' | 'soon';
  draw?: DrawFn;
  /** Default paint. Users can change all of it per object. */
  fill: string;
  fillOpacity?: number;
  stroke: string;
  strokeWidth: number;
  /** false for line-only objects, which have a color and thickness but no fill. */
  fillable?: boolean;
  /** Label placed on new objects, e.g. the department name on a room. */
  label?: string;
  /** Where the on-map label sits. 'inside' = the drawing prints it itself. */
  labelPos?: 'below' | 'center' | 'badge' | 'inside';
  /** For a 'center' name: its middle, from the top, when the drawing leaves open floor off-centre (below elevator cars). */
  labelCenterY?: (w: number, h: number) => number;
  labelColor?: string;
  variant?: SpaceVariant;
  text?: TextPreset;
  /** Shown on 'soon' tiles and as extra help. */
  note?: string;
  /** Outline of curved pieces (circle, half circle, curved band...). Missing = a box. */
  outline?: OutlineKind;
  /** Default band thickness for 'arc' and 'L' outlines. */
  band?: number;
  /** Pieces with the same merge key flow together into one shape (e.g. 'grass'). */
  merge?: string;
  /** Default blend distance for merging (map px). Missing = DEFAULT_BLEND. */
  blend?: number;
  /** The border is dashed (zones). */
  dashed?: boolean;
  /** Buildings and rooms: can hold their own floor plan that people click into. */
  enterable?: boolean;
  /**
   * Rooms and outer walls whose drawing leaves a door gap in the bottom wall:
   * where that gap is for a given size and border (see doorway in draw.ts).
   * Walking directions go in and out there and treat the rest of the border
   * as a wall.
   */
  doorway?: (w: number, h: number, sw: number) => Doorway | null;
}

/** A door gap in the bottom wall of a drawing: from `x` along it, `width` wide (local map px). */
export interface Doorway {
  x: number;
  width: number;
}

type Opts = Omit<AssetDef, 'key' | 'name' | 'category' | 'keywords' | 'namePrefix'> & {
  keywords?: string[];
  namePrefix?: string;
};

/** Builds asset definitions for one category with consistent defaults. */
export function category(cat: AssetCategory) {
  return (key: string, name: string, o: Opts): AssetDef => ({
    key,
    name,
    category: cat,
    namePrefix: o.namePrefix ?? name.replace(/\s*\(.*\)$/, ''),
    ...o,
    keywords: [...(o.keywords ?? []), ...name.toLowerCase().split(/[\s\-/]+/)],
  });
}

/** A symbol made by a shared helper, plus how walking directions treat it (see AssetDef.walk). */
export function walking(def: AssetDef, how: Pick<AssetDef, 'walk' | 'entersBuilding'>): AssetDef {
  return { ...def, ...how };
}
