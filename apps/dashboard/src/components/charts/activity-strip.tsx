import { cn } from 'cn';

/**
 * When a team saved time: one bar per bucket, against a `max` shared by every strip it is compared with. A
 * bucket with any time saved keeps a visible bar however small it is.
 */
export function ActivityStrip({
  values,
  max,
  className,
}: {
  values: readonly number[];
  max: number;
  className?: string;
}) {
  return (
    <div className={cn('flex items-end gap-px', className)} aria-hidden>
      {values.map((value, index) => (
        <span
          key={index}
          className={cn(
            'min-h-0.5 min-w-0 flex-1 rounded-t-[1px]',
            value > 0
              ? 'min-h-1 bg-foreground/60 transition-colors group-hover:bg-foreground'
              : 'bg-grid',
          )}
          style={{ height: max > 0 ? `${(value / max) * 100}%` : undefined }}
        />
      ))}
    </div>
  );
}
