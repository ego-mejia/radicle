import { useSyncExternalStore } from 'react';
import type { TourStep } from './tour';

/** Opens Radi's chat from anywhere (⌘K, for one). The shell's Assistant listens. */
export const OPEN_RADI = 'gf:open-radi';

export function openRadi() {
  window.dispatchEvent(new Event(OPEN_RADI));
}

/** The tour on screen. With a feature it came from Help, and finishing it marks the feature as
 * seen (RAD-184); without one, from an answer of Radi's. */
export type Tour = { steps: TourStep[]; index: number; feature?: string };

// It lives outside the page shell: the tours that go into Docs change shells halfway.
let playing: Tour | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setTour(tour: Tour | null) {
  playing = tour;
  listeners.forEach((listener) => listener());
}

export const playTour = (steps: TourStep[], feature?: string) =>
  setTour({ steps, index: 0, feature });

export const useTour = () => useSyncExternalStore(subscribe, () => playing);
