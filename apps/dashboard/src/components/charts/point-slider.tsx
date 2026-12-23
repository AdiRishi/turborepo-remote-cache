import type { ReactNode } from 'react';

import { Slider } from '@ui-sdk/react/slider';
import { cn } from 'cn';

/**
 * Makes a chart a slider over its points, so keyboards, screen readers and agents can pick one. A slider always
 * has a value but a chart may have no point picked, so keyboard focus picks the newest, and Escape or leaving
 * drops it again.
 */
export function PointSlider({
  count,
  active,
  onActiveChange,
  valueText,
  className,
  children,
}: {
  count: number;
  active: number | null;
  onActiveChange: (index: number | null) => void;
  /** The active point in words, or all of them while none is active. */
  valueText: string;
  className?: string;
  children: ReactNode;
}) {
  const last = count - 1;
  return (
    <Slider
      value={Math.min(active ?? last, last)}
      min={0}
      max={last}
      // With a thumb as wide as a point's slot, each step puts it exactly over one.
      thumbAlignment="edge"
      format={() => valueText}
      onValueChange={onActiveChange}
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
      className={cn(
        'rounded-sm outline-offset-8 outline-transparent has-focus-visible:outline-2 has-focus-visible:outline-ring/60',
        className,
      )}
    >
      {children}
    </Slider>
  );
}
