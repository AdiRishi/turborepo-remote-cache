import type { PointerEvent } from 'react';

import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/react/slider';
import { cn } from 'cn';

import { formatBucket, formatDuration } from '@/lib/format';

import type { Series } from './series';

const DAY = 86_400_000;

/** Buckets between date labels, counted back from the newest: six hours, a week, or two weeks. */
const labelEvery = (count: number) => {
  if (count <= 7) {
    return 1;
  }
  if (count <= 24) {
    return 6;
  }
  return count <= 31 ? 7 : 14;
};

/** Centres a label over its bucket, without running past either end of the chart. */
const over = (index: number, count: number) => ({
  left: `clamp(1.75rem, ${((index + 0.5) / count) * 100}%, 100% - 1.75rem)`,
});

function Stack<Point>({
  point,
  series,
  max,
  direction,
}: {
  point: Point;
  series: readonly Series<Point>[];
  max: number;
  direction: 'up' | 'down';
}) {
  return (
    <div
      className={cn(
        'flex h-full w-[76%] max-w-6 gap-0.5',
        direction === 'up' ? 'origin-bottom flex-col-reverse' : 'origin-top flex-col',
        'motion-safe:animate-[time-bars-grow_600ms_cubic-bezier(0.2,0.8,0.2,1)_both]',
      )}
    >
      {series.map(({ label, color, value }) => {
        const amount = value(point);
        return amount > 0 ? (
          <div
            key={label}
            className={cn(
              'first:min-h-0.5 transition-[height] duration-700 ease-out motion-reduce:transition-none',
              direction === 'up' ? 'last:rounded-t-[3px]' : 'last:rounded-b-[3px]',
            )}
            style={{ height: `${(amount / max) * 100}%`, background: color }}
          />
        ) : null;
      })}
    </div>
  );
}

/**
 * Time per bucket on one linear scale: `above` stacks up from the centre line and `below` hangs from it.
 * The chart is a slider over its buckets, and pointing at one picks it too. It draws no value axis and no
 * tooltip, so its owner shows the active bucket's values.
 */
export function TimeBars<Point extends { start: number }>({
  points,
  bucketMs,
  above,
  below = [],
  active,
  onActiveChange,
  label,
  describe,
  className,
}: {
  points: readonly Point[];
  bucketMs: number;
  above: readonly Series<Point>[];
  below?: readonly Series<Point>[];
  active: number | null;
  onActiveChange: (index: number | null) => void;
  label: string;
  /** The active bucket's values in words, for assistive technology. */
  describe: (point: Point) => string;
  className?: string;
}) {
  const count = points.length;
  const last = count - 1;
  const totalOf = (series: readonly Series<Point>[]) => (point: Point) =>
    series.reduce((sum, { value }) => sum + value(point), 0);
  const heights = points.map(totalOf(above));
  const depths = points.map(totalOf(below));
  const maxAbove = Math.max(...heights);
  const maxBelow = Math.max(...depths);
  const peak = heights.indexOf(maxAbove);
  const activePoint = active === null ? undefined : points[active];

  const hover = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * count);
    onActiveChange(Math.min(last, Math.max(0, index)));
  };

  const every = labelEvery(count);
  return (
    <div className="@container text-xs text-muted-foreground tabular-nums select-none">
      <div className="relative h-6" aria-hidden>
        {maxAbove > 0 ? (
          <span
            className={cn(
              'absolute bottom-1 -translate-x-1/2 whitespace-nowrap transition-opacity',
              activePoint && 'opacity-0',
            )}
            style={over(peak, count)}
          >
            {formatDuration(maxAbove)}
          </span>
        ) : null}
      </div>
      <Slider
        value={Math.min(active ?? last, last)}
        min={0}
        max={last}
        // With a thumb as wide as a bucket, each step puts it exactly over one.
        thumbAlignment="edge"
        format={() =>
          activePoint
            ? `${formatBucket(activePoint.start, bucketMs, { long: true })}: ${describe(activePoint)}`
            : `All ${count} ${bucketMs < DAY ? 'hours' : 'days'}`
        }
        onValueChange={onActiveChange}
        // A slider always has a value, so the chart picks its newest bucket when keyboard focus arrives and
        // drops back to the whole range on Escape and when focus leaves.
        onFocus={(event) => {
          if (active === null && event.target.matches(':focus-visible')) {
            onActiveChange(last);
          }
        }}
        onBlur={() => {
          onActiveChange(null);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && active !== null) {
            // Keeps a dialog around the chart open.
            event.preventDefault();
            onActiveChange(null);
          }
        }}
      >
        <SliderControl
          onPointerMove={hover}
          onPointerLeave={() => {
            onActiveChange(null);
          }}
          className={cn(
            // The page still scrolls when a swipe up or down starts on the chart.
            'relative flex cursor-crosshair touch-pan-y! rounded-sm outline-offset-8 outline-transparent has-focus-visible:outline-2 has-focus-visible:outline-ring/60',
            className,
          )}
        >
          {points.map((bucket, index) => {
            const quiet = heights[index] === 0 && depths[index] === 0;
            return (
              <div
                key={bucket.start}
                className={cn(
                  'relative flex min-w-0 flex-1 flex-col items-center transition-opacity duration-150',
                  activePoint && index !== active && 'opacity-30',
                )}
              >
                <div
                  className="relative flex min-h-0 w-full basis-0 justify-center"
                  style={{ flexGrow: maxAbove + maxBelow === 0 ? 1 : maxAbove }}
                >
                  <Stack point={bucket} series={above} max={maxAbove} direction="up" />
                </div>
                <span
                  className={cn(
                    'relative my-[3px] h-[2px] w-[76%] max-w-6 shrink-0 rounded-full transition-colors',
                    index === active ? 'bg-foreground' : quiet ? 'bg-border' : 'bg-transparent',
                  )}
                />
                <div
                  className="relative flex min-h-0 w-full basis-0 justify-center"
                  style={{ flexGrow: maxBelow }}
                >
                  <Stack point={bucket} series={below} max={maxBelow} direction="down" />
                </div>
              </div>
            );
          })}
          <div className="pointer-events-none absolute inset-0">
            <SliderTrack className="size-full">
              <SliderThumb aria-label={label} style={{ width: `${100 / count}%` }} />
            </SliderTrack>
          </div>
        </SliderControl>
      </Slider>
      <div className="relative mt-2 h-5" aria-hidden>
        {points.map((bucket, index) =>
          (last - index) % every === 0 ? (
            <span
              key={bucket.start}
              className={cn(
                'absolute -translate-x-1/2 whitespace-nowrap transition-opacity',
                activePoint && 'opacity-0',
                // Seven labels crowd a narrow chart, so it keeps every other one.
                (last - index) % (every * 2) !== 0 && '@max-lg:hidden',
              )}
              style={over(index, count)}
            >
              {formatBucket(bucket.start, bucketMs)}
            </span>
          ) : null,
        )}
        {activePoint && active !== null ? (
          <span
            className="absolute -translate-x-1/2 font-medium whitespace-nowrap text-foreground"
            style={over(active, count)}
          >
            {formatBucket(activePoint.start, bucketMs)}
          </span>
        ) : null}
      </div>
    </div>
  );
}
