import { Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';

/** Titles a page with how many things it lists, set like the dashboard's headline. */
export function PageTitle({
  count,
  unit,
  description,
  action,
}: {
  count: number;
  unit: string;
  description: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="pt-14 sm:pt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-7">
        <h1 className="-ml-[0.03em] text-[clamp(4rem,10vw,7rem)] leading-[0.85] font-semibold tracking-[-0.055em] tabular-nums">
          {count}
          <span className="ml-[0.3em] text-[0.42em] font-light tracking-[-0.02em] text-muted-foreground">
            {unit}
          </span>
        </h1>
        {action ? (
          <Button size="lg" className="h-10 rounded-[10px] pr-4.5 pl-3.5" onClick={action.onClick}>
            <Plus aria-hidden />
            {action.label}
          </Button>
        ) : null}
      </div>
      <p className="mt-7 max-w-[58ch] text-balance text-muted-foreground">{description}</p>
    </div>
  );
}
