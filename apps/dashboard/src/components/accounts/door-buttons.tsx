import type { ComponentProps } from 'react';

import { cn } from 'cn';

import { Button } from '@/components/ui/button';

/** A choice on the sign-in and join pages. */
export function DoorButton({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button size="lg" className={cn('h-12 rounded-xl px-6 text-base', className)} {...props} />
  );
}

/** Leaves for a provider. A real form, so the browser follows the server's redirect. */
export function ProviderForm({
  action,
  label,
  ticket,
  next,
  variant,
  onLeave,
}: {
  action: string;
  label: string;
  ticket?: string;
  /** The page to come back to, when it isn't the dashboard. */
  next?: string;
  variant?: ComponentProps<typeof Button>['variant'];
  onLeave: () => void;
}) {
  return (
    <form method="post" action={action} onSubmit={onLeave}>
      {ticket === undefined ? null : <input type="hidden" name="ticket" value={ticket} />}
      {next === undefined ? null : <input type="hidden" name="next" value={next} />}
      <DoorButton type="submit" variant={variant}>
        {label}
      </DoorButton>
    </form>
  );
}
