import { useState } from 'react';

import { SegmentedControl, SegmentedControlItem } from '@/components/ui/segmented-control';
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
    >
      {STATS_RANGES.map((option) => (
        <SegmentedControlItem
          key={option}
          value={option}
          aria-label={RANGE_LABELS[option]}
          className="tabular-nums"
        >
          {option}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
