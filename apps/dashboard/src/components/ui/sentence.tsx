import type { ReactNode } from 'react';

import { Input } from '@ui-sdk/react/input';
import * as Select from '@ui-sdk/react/select';
import { cn } from 'cn';
import { Check, ChevronDown } from 'lucide-react';

/**
 * Words that grant access. The grammar is light and the values are ink, the way the dashboard sets a number
 * against its unit.
 */
export function Sentence({
  as: Tag = 'p',
  className,
  children,
}: {
  as?: 'p' | 'h1' | 'h2';
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={cn('font-light tracking-[-0.03em] text-pretty text-muted-foreground', className)}
    >
      {children}
    </Tag>
  );
}

export function Value({ children }: { children: ReactNode }) {
  return <span className="font-semibold text-foreground">{children}</span>;
}

export interface Option<T extends string> {
  value: T;
  label: string;
  description?: string;
}

/** A value in a sentence that is picked from a list. */
export function Pick<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <Select.Select
      items={options.map((option) => ({ value: option.value, label: option.label }))}
      value={value}
      onValueChange={(next) => {
        const picked = options.find((option) => option.value === next);
        if (picked) {
          onChange(picked.value);
        }
      }}
    >
      <Select.SelectTrigger
        aria-label={label}
        className={cn(
          'group/pick inline cursor-pointer rounded-[0.12em] text-left font-semibold whitespace-nowrap text-foreground underline decoration-foreground/45 decoration-[max(1px,0.05em)] underline-offset-[0.18em] transition-[text-decoration-color] duration-150 outline-none hover:decoration-foreground focus-visible:decoration-ring focus-visible:decoration-[max(2px,0.075em)] data-open:decoration-foreground',
          className,
        )}
      >
        <Select.SelectValue />
        <ChevronDown
          aria-hidden
          strokeWidth={2.5}
          className="ml-[0.14em] inline size-[max(0.42em,12px)] text-muted-foreground transition-transform duration-200 group-data-open/pick:rotate-180 motion-reduce:transition-none"
        />
      </Select.SelectTrigger>
      <Select.SelectContent
        align="start"
        sideOffset={10}
        alignItemWithTrigger={false}
        className="z-50 max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto rounded-xl bg-popover p-1.5 text-sm font-normal tracking-normal text-popover-foreground shadow-[0_18px_50px_-14px_rgb(0_0_0/0.3)] ring-1 ring-foreground/10 transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0 motion-reduce:transition-none"
      >
        {options.map((option) => (
          <Select.SelectItem
            key={option.value}
            value={option.value}
            label={option.label}
            className="relative block cursor-pointer rounded-lg py-1.5 pr-10 pl-2.5 outline-none select-none focus:bg-accent data-highlighted:bg-accent"
          >
            <span className="block font-medium first-letter:uppercase">{option.label}</span>
            {option.description ? (
              <span className="block text-xs text-muted-foreground">{option.description}</span>
            ) : null}
            <Select.SelectItemIndicator className="absolute top-2 right-2.5">
              <Check className="size-4" />
            </Select.SelectItemIndicator>
          </Select.SelectItem>
        ))}
      </Select.SelectContent>
    </Select.Select>
  );
}

/** A value in a sentence that is typed. The field is as wide as its text, so the sentence closes up around it. */
export function Blank({
  label,
  value,
  placeholder,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <span className="inline-grid max-w-full align-baseline font-semibold">
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 overflow-hidden pr-[0.04em] whitespace-pre"
      >
        {value || placeholder}
      </span>
      <Input
        aria-label={label}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        size={1}
        autoComplete="off"
        spellCheck={false}
        onValueChange={onChange}
        className="col-start-1 row-start-1 w-full min-w-0 bg-linear-to-r from-foreground/45 to-foreground/45 bg-size-[100%_max(1px,0.05em)] bg-position-[0_95%] bg-no-repeat [letter-spacing:inherit] text-foreground caret-remote outline-none placeholder:text-muted-foreground hover:from-foreground hover:to-foreground focus-visible:from-ring focus-visible:to-ring focus-visible:bg-size-[100%_max(2px,0.075em)]"
      />
    </span>
  );
}
