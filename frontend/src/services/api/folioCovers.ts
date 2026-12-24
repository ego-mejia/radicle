import { api, unwrap } from './client';
import type { FolioAsset } from './folio';
import type { components } from './schema';

type S = components['schemas'];
/** A space's or a page's cover (RAD-186, ADR 0060): a preset, an image or an Unsplash photo. */
export type FolioCover = S['CoverOut'];
export type FolioCoverIn = S['CoverIn'];
export type CoverOptions = S['CoverOptionsOut'];
export type CoverKind = S['CoverPresetOut']['kind'];
export type UnsplashPhoto = S['UnsplashPhotoOut'];
export type UnsplashSettings = S['UnsplashSettingsOut'];

export const coverKeys = {
  options: ['folio', 'covers'] as const,
  photos: (q: string) => ['folio', 'covers', 'unsplash', q] as const,
  settings: ['admin', 'unsplash'] as const,
};

export async function fetchCoverOptions(): Promise<CoverOptions> {
  return unwrap(await api.GET('/api/v1/folio/covers'));
}

export async function searchUnsplash(q: string): Promise<UnsplashPhoto[]> {
  return unwrap(await api.GET('/api/v1/folio/covers/unsplash', { params: { query: { q } } })).items;
}

/** Upload an image to the space itself, for its cover (space admins). */
export async function uploadSpaceAsset(key: string, file: File): Promise<FolioAsset> {
  const body = new FormData();
  body.append('file', file);
  return unwrap(
    await api.POST('/api/v1/folio/spaces/{key}/assets', {
      params: { path: { key } },
      // openapi-fetch sends FormData as is.
      body: body as never,
    }),
  );
}

export async function fetchUnsplashSettings(): Promise<UnsplashSettings> {
  return unwrap(await api.GET('/api/v1/admin/unsplash'));
}

export async function saveUnsplashSettings(body: S['UnsplashSettingsIn']) {
  return unwrap(await api.PUT('/api/v1/admin/unsplash', { body }));
}
