import type { ReactNode } from 'react';

import { useId } from 'react';

/** A titled part of the page. `aside` sits opposite the title. */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="mb-5 flex min-h-8 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id={id} className="text-lg font-semibold tracking-[-0.015em]">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
