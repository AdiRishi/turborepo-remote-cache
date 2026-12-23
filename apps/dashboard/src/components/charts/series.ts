import type { Activity } from '../../../contract';

export interface Series<Point> {
  label: string;
  /** Resolves a CSS variable, so a theme change needs no new definition. */
  color: string;
  value: (point: Point) => number;
}

/** Where task time went. Blue is reserved for this server. */
export const TIME = {
  server: {
    label: 'This server',
    color: 'var(--remote)',
    value: (activity) => activity.remoteTimeSavedMs,
  },
  local: {
    label: 'Local caches',
    color: 'var(--local)',
    value: (activity) => activity.localTimeSavedMs,
  },
  ran: { label: 'Ran', color: 'var(--miss)', value: (activity) => activity.runTimeMs },
} as const satisfies Record<string, Series<Activity>>;
