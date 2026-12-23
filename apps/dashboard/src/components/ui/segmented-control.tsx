import * as SegmentedControlPrimitive from '@ui-sdk/react/segmented-control';
import { cn } from 'cn';
import * as React from 'react';

function SegmentedControl({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SegmentedControlPrimitive.SegmentedControl>, 'children'> & {
  children?: React.ReactNode;
}) {
  return (
    <SegmentedControlPrimitive.SegmentedControl
      className={cn('relative isolate flex rounded-full bg-muted p-0.5', className)}
      {...props}
    >
      <SegmentedControlPrimitive.SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full bg-background shadow-[0_1px_2px_rgb(0_0_0/0.12),0_0_0_1px_var(--border)] transition-[left,width] duration-300 ease-[cubic-bezier(0.3,1.3,0.5,1)] not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none" />
      {children}
    </SegmentedControlPrimitive.SegmentedControl>
  );
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlPrimitive.SegmentedControlItem>) {
  return (
    <SegmentedControlPrimitive.SegmentedControlItem
      className={cn(
        'relative h-7 rounded-full px-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 data-checked:text-foreground',
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
