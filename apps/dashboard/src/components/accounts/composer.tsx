import type { ReactNode } from 'react';

import { Collapsible, CollapsiblePanel } from '@ui-sdk/react/collapsible';

import { Button } from '@/components/ui/button';
import { Sentence } from '@/components/ui/sentence';

/** A sentence to fill in, which opens under a page's title. */
export function Composer({
  label,
  open,
  submit,
  consequence,
  ready,
  pending,
  onSubmit,
  onCancel,
  children,
}: {
  label: string;
  open: boolean;
  submit: string;
  /** What an agent tells the person it asks before it submits this. */
  consequence: string;
  ready: boolean;
  /** While the server answers, so that nobody closes this before they see what it says. */
  pending: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <Collapsible open={open} role="group" aria-label={label}>
      <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-400 ease-[cubic-bezier(0.2,0,0,1)] data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none">
        <form
          className="pt-14 pb-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready && !pending) {
              onSubmit();
            }
          }}
        >
          <Sentence
            as="h2"
            className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.25] tracking-[-0.035em]"
          >
            {children}
          </Sentence>
          <div className="mt-8 flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              size="lg"
              disabled={!ready || pending}
              data-agent-confirm={consequence}
              className="h-10 rounded-[10px] px-4.5"
            >
              {submit}
            </Button>
            <Button
              variant="ghost"
              disabled={pending}
              size="lg"
              className="h-10 rounded-[10px] px-4 text-muted-foreground"
              onClick={onCancel}
            >
              Cancel
            </Button>
          </div>
        </form>
      </CollapsiblePanel>
    </Collapsible>
  );
}
