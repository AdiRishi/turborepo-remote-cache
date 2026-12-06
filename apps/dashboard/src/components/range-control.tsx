import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { useState } from 'react';

import { RANGE_LABELS } from '@/lib/stats';

import type { StatsRange } from '../../contract';

import { STATS_RANGES } from '../../contract';

export const isRange = (value: string | null): value is StatsRange =>
  STATS_RANGES.some((range) => range === value);

/** A segmented control whose pill glides to the chosen range as soon as it is picked. */
export function RangeControl({
  range,
  onChange,
}: {
  range: StatsRange;
  onChange: (range: StatsRange) => void;
}) {
  const [picked, setPicked] = useState(range);
  const [confirmed, setConfirmed] = useState(range);
  if (range !== confirmed) {
    setConfirmed(range);
    setPicked(range);
  }

  return (
    <SegmentedControl
      aria-label="Time range"
      value={picked}
      onValueChange={(value) => {
        if (isRange(value)) {
          setPicked(value);
          onChange(value);
        }
      }}
      className="relative isolate flex rounded-full bg-muted p-0.5"
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full bg-background shadow-[0_1px_2px_rgb(0_0_0/0.12),0_0_0_1px_var(--border)] transition-[left,width] duration-300 ease-[cubic-bezier(0.3,1.3,0.5,1)] not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none" />
      {STATS_RANGES.map((option) => (
        <SegmentedControlItem
          key={option}
          value={option}
          aria-label={RANGE_LABELS[option]}
          className="relative h-7 rounded-full px-3 text-sm text-muted-foreground tabular-nums transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-checked:text-foreground"
        >
          {option}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
