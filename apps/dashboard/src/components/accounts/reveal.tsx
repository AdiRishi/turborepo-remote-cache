import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sentence } from '@/components/ui/sentence';
import { toast } from '@/components/ui/toast';

/** Shows a secret the server just made, which nothing can show again. */
export function Reveal({
  label,
  title,
  secret,
  noun,
  note,
  onDone,
}: {
  label: string;
  title: ReactNode;
  secret: string;
  /** What it is, for the field and the copy button: "link" or "key". */
  noun: string;
  note: ReactNode;
  onDone: () => void;
}) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      toast.success(`Copied the ${noun}`);
    } catch {
      toast.error(`The ${noun} wasn't copied`, { description: 'Select it and copy it yourself.' });
    }
  };
  return (
    // Whoever has it gets in, so a browser agent doesn't get to read it.
    <section aria-label={label} className="pt-14 pb-2" data-agent-secret>
      <Sentence
        as="h2"
        className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.25] tracking-[-0.035em]"
      >
        {title}
      </Sentence>
      <div className="mt-6 flex max-w-2xl flex-wrap gap-2">
        <Input
          readOnly
          aria-label={`The ${noun}`}
          value={secret}
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          className="h-10 min-w-56 flex-1 rounded-[10px] px-3 font-mono text-sm"
        />
        <Button size="lg" className="h-10 rounded-[10px] px-4.5" onClick={() => void copy()}>
          Copy {noun}
        </Button>
        <Button
          variant="ghost"
          size="lg"
          className="h-10 rounded-[10px] px-4 text-muted-foreground"
          onClick={onDone}
        >
          Done
        </Button>
      </div>
      <p className="mt-4 max-w-[58ch] text-sm text-balance text-muted-foreground">{note}</p>
    </section>
  );
}
