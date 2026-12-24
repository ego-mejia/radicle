import { useSyncExternalStore } from 'react';
import type { TourStep } from './tour';

/** Opens Radi's chat from anywhere (⌘K, for one). The shell's Assistant listens. */
export const OPEN_RADI = 'gf:open-radi';

export function openRadi() {
  window.dispatchEvent(new Event(OPEN_RADI));
}

/** Where a tour was started: a feature in Help, which finishing it marks as seen (RAD-184), or
 * an answer of Radi's, whose chat opens again at the end. The ones people make are neither. */
type From = { feature?: string; chat?: boolean };

/** The tour on screen. */
export type Tour = From & { steps: TourStep[]; index: number };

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

export const playTour = (steps: TourStep[], from: From = {}) =>
  setTour({ ...from, steps, index: 0 });

export const useTour = () => useSyncExternalStore(subscribe, () => playing);
