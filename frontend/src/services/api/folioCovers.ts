import type { components } from './schema';

type S = components['schemas'];
/** A space's or a page's cover (RAD-186, ADR 0060): a preset, an image or an Unsplash photo. */
export type FolioCover = S['CoverOut'];
