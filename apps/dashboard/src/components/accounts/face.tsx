import { cn } from 'cn';

const initials = (name: string) =>
  name
    .split(/\s+/u)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');

/** A person's initials. Their name always stands beside it, so it is decoration. */
export function Face({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[0.6875rem] font-medium tracking-wide text-foreground ring-1 ring-border ring-inset',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
