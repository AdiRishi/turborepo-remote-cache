import type { ChartFocusState, ChartInteractionController } from '@tanstack/charts';
import type { PointerEvent } from 'react';

import { areaY, defineChart, dot, lineY } from '@tanstack/charts';
import { createChartCursor, cursorHost } from '@tanstack/charts/cursor';
import { focusGuideX } from '@tanstack/charts/focus/guide';
import { Chart } from '@tanstack/charts/react';
import { scaleLinear } from '@tanstack/charts/scales/linear';
import { SliderThumb, SliderTrack } from '@ui-sdk/react/slider';
import { useEffect, useMemo, useRef, useState } from 'react';

import { formatBucket } from '@/lib/format';

import { labelEvery } from './labels';
import { PointSlider } from './point-slider';

const DAY = 86_400_000;

/** Under this many pixels each, dots on neighbouring points would run together. */
const ROOM_PER_DOT = 8;

/** Matches the app's `text-xs`. */
const LABEL_SIZE = 13;

/** A measurement: when it was taken, in milliseconds since the epoch, and what it found. */
interface Point {
  at: number;
  value: number;
}

/**
 * Daily measurements over time, with a dot on each. An estimate of the value now follows the last one as a
 * dashed line to an open dot. Like the timeline, it is a slider over its points and pointing picks the
 * nearest, so its owner shows the active point's details.
 */
export function HistoryChart({
  points,
  estimated,
  color,
  active,
  onActiveChange,
  formatValue,
  height,
  label,
  valueText,
}: {
  points: readonly Point[];
  /** Whether the last point is an estimate of the value now, instead of a measurement. */
  estimated: boolean;
  color: string;
  active: number | null;
  onActiveChange: (index: number | null) => void;
  formatValue: (value: number) => string;
  height: number;
  label: string;
  /** The active point in words, or all of them while none is active. */
  valueText: string;
}) {
  const interaction = useRef<ChartInteractionController<Point, number, number>>(null);
  const [cursor] = useState(() => createChartCursor<number, number>());
  const activeAt = active === null ? undefined : points[active]?.at;
  useEffect(() => {
    cursor.setState(
      activeAt === undefined
        ? null
        : { anchor: 'value', value: { x: activeAt }, source: 'programmatic', pinned: false },
    );
  }, [cursor, activeAt]);

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const nearest = interaction.current?.resolvePointer(event.clientX, event.clientY)?.point;
    if (nearest) {
      // Each mark indexes its own points, so the index comes from the whole list.
      onActiveChange(points.indexOf(nearest.datum));
    }
  };

  const definition = useMemo(() => {
    const last = points.length - 1;
    const every = labelEvery(points.length);
    const labelled = points.filter((_, index) => (last - index) % every === 0).map(({ at }) => at);
    const measured = estimated ? points.slice(0, -1) : points;
    const estimate = estimated ? points.slice(-2) : [];
    const formatAt = (at: number) =>
      estimated && at === points[last]?.at ? 'Now' : formatBucket(at, DAY);
    return defineChart({
      focus: 'nearest-x',
      maxFocusDistance: Number.POSITIVE_INFINITY,
      focusRing: false,
      // The slider around the chart owns the keyboard, and `pick` the pointer, so a touch lets go on lift.
      keyboard: false,
      pointer: false,
      cursor: { use: cursorHost, controller: cursor, mode: 'focus', match: 'x' },
      chart: ({ width }) => ({
        marks: [
          areaY(measured, { x: 'at', y1: 0, y2: 'value', fill: color, fillOpacity: 0.12 }),
          areaY(estimate, { x: 'at', y1: 0, y2: 'value', fill: color, fillOpacity: 0.05 }),
          lineY(estimate, {
            x: 'at',
            y: 'value',
            stroke: color,
            strokeWidth: 2,
            strokeDasharray: '3 4',
          }),
          lineY(measured, {
            x: 'at',
            y: 'value',
            stroke: color,
            strokeWidth: 2,
            points: width / points.length >= ROOM_PER_DOT,
          }),
          dot(estimate.slice(-1), {
            x: 'at',
            y: 'value',
            r: 4,
            fill: 'var(--background)',
            stroke: color,
            strokeWidth: 2,
          }),
          focusGuideX(points, {
            x: 'at',
            y: 'value',
            xRule: { stroke: 'var(--foreground)', strokeOpacity: 0.25, strokeDasharray: 'none' },
            marker: { radius: 5, fill: color, stroke: 'var(--background)', strokeWidth: 2 },
            xLabel: {
              format: formatAt,
              background: 'transparent',
              color: 'var(--foreground)',
              fontSize: LABEL_SIZE,
              fontWeight: 500,
              offset: 9,
            },
          }),
        ],
        scales: {
          x: {
            scale: scaleLinear,
            axis: {
              line: false,
              ticks: { size: 0, values: labelled, format: formatAt },
              tickLabels: {
                fontSize: LABEL_SIZE,
                thin: { minGap: 24, priority: 'ends' },
                // The picked date takes their place.
                opacity: ({ focus }: { focus: ChartFocusState | null }) => (focus ? 0 : 1),
              },
            },
          },
          y: {
            scale: scaleLinear,
            nice: true,
            grid: { stroke: 'var(--grid)', strokeOpacity: 1 },
            axis: {
              line: false,
              ticks: { size: 0, padding: 12, count: 3, format: formatValue },
              tickLabels: { fontSize: LABEL_SIZE },
            },
          },
        },
      }),
    });
  }, [points, estimated, color, cursor, formatValue]);
  return (
    <PointSlider
      count={points.length}
      active={active}
      onActiveChange={onActiveChange}
      valueText={valueText}
      className="relative"
    >
      <div
        onPointerDown={pick}
        onPointerMove={pick}
        onPointerLeave={() => {
          onActiveChange(null);
        }}
        className="cursor-crosshair touch-pan-y select-none"
      >
        <Chart
          definition={definition}
          height={height}
          ariaLabel={label}
          onRender={(context) => {
            interaction.current = context.interaction;
          }}
          className="text-muted-foreground"
        />
      </div>
      <div className="sr-only">
        <SliderTrack>
          <SliderThumb aria-label={label} />
        </SliderTrack>
      </div>
    </PointSlider>
  );
}
