// Tours someone made for Help (RAD-211), almost always their Claude over MCP. Radi plays them.

import { api, unwrap } from './client';
import type { components } from './schema';

export type CustomTour = components['schemas']['CustomTourOut'];

export const tourKeys = { list: ['help', 'custom-tours'] as const };

export async function fetchCustomTours(): Promise<CustomTour[]> {
  return unwrap(await api.GET('/api/v1/assistant/tours')).items;
}

/** Everyone in this Radicle sees it, or only its owner. */
export async function shareCustomTour(id: string, shared: boolean): Promise<CustomTour> {
  const params = { path: { tour_id: id } };
  return unwrap(await api.PATCH('/api/v1/assistant/tours/{tour_id}', { params, body: { shared } }));
}

export async function deleteCustomTour(id: string): Promise<void> {
  const params = { path: { tour_id: id } };
  unwrap(await api.DELETE('/api/v1/assistant/tours/{tour_id}', { params }));
}
