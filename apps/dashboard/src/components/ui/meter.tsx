import * as MeterPrimitive from '@ui-sdk/react/meter';
import { cn } from 'cn';
import * as React from 'react';

function Meter({ className, ...props }: React.ComponentProps<typeof MeterPrimitive.Meter>) {
  return (
    <MeterPrimitive.Meter
      className={cn('inline-flex items-center gap-2.5', className)}
      {...props}
    />
  );
}

function MeterTrack({
  className,
  ...props
}: Omit<React.ComponentProps<typeof MeterPrimitive.MeterTrack>, 'children'>) {
  return (
    <MeterPrimitive.MeterTrack
      className={cn('h-1.5 w-12 overflow-hidden rounded-full bg-grid', className)}
      {...props}
    >
      <MeterPrimitive.MeterIndicator className="h-full rounded-full bg-foreground/55" />
    </MeterPrimitive.MeterTrack>
  );
}

function MeterValue({
  className,
  ...props
}: React.ComponentProps<typeof MeterPrimitive.MeterValue>) {
  return (
    <MeterPrimitive.MeterValue
      className={cn('min-w-[3.25ch] text-right tabular-nums', className)}
      {...props}
    />
  );
}

export { Meter, MeterTrack, MeterValue };
