import { msg, tr } from '../i18n/appText';

/**
 * A layer's name to show. Every map starts with these five layers, named in
 * English (model/factory.ts); they are shown in the reader's language until
 * someone renames them. A name someone typed is shown as typed.
 */
const DEFAULT_LAYERS = [
  msg('Background image'),
  msg('Structure'),
  msg('Parking spaces'),
  msg('Landmarks'),
  msg('Labels & signs'),
];

export const layerName = (name: string) => (DEFAULT_LAYERS.includes(name) ? tr(name) : name);
