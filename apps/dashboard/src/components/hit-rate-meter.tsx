import { Meter, MeterIndicator, MeterTrack, MeterValue } from '@ui-sdk/react/meter';
import { cn } from 'cn';

import { formatPercent } from '@/lib/format';

/** A hit rate, from 0 to 1, as a short bar beside its percentage. */
export function HitRateMeter({
  rate,
  label,
  title,
  className,
}: {
  rate: number;
  label: string;
  title?: string;
  className?: string;
}) {
  return (
    <Meter
      value={rate}
      min={0}
      max={1}
      format={formatPercent}
      aria-label={label}
      title={title}
      className={cn('inline-flex items-center gap-2.5', className)}
    >
      <MeterTrack className="h-1.5 w-12 overflow-hidden rounded-full bg-grid max-sm:hidden">
        <MeterIndicator className="h-full rounded-full bg-foreground/55" />
      </MeterTrack>
      <MeterValue className="min-w-[3.25ch] text-right tabular-nums" />
    </Meter>
  );
}
