import * as PaginationPrimitive from '@ui-sdk/react/pagination';
import { cn } from 'cn';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import * as React from 'react';

import { buttonVariants } from '@/components/ui/button';

const step = buttonVariants({ variant: 'ghost', size: 'icon-sm' });

function Pagination({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.Pagination>) {
  return <PaginationPrimitive.Pagination className={cn('flex', className)} {...props} />;
}

function PaginationList({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationList>) {
  return (
    <PaginationPrimitive.PaginationList
      className={cn('flex items-center gap-1', className)}
      {...props}
    />
  );
}

function PaginationItem(props: React.ComponentProps<typeof PaginationPrimitive.PaginationItem>) {
  return <PaginationPrimitive.PaginationItem {...props} />;
}

function PaginationLink({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationLink>) {
  return (
    <PaginationPrimitive.PaginationLink
      className={cn(
        step,
        'tabular-nums data-current:bg-muted data-current:text-foreground',
        className,
      )}
      {...props}
    />
  );
}

function PaginationPrevious({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationPrimitive.PaginationPrevious>, 'children'>) {
  return (
    <PaginationPrimitive.PaginationPrevious className={cn(step, className)} {...props}>
      <ChevronLeftIcon />
    </PaginationPrimitive.PaginationPrevious>
  );
}

function PaginationNext({
  className,
  ...props
}: Omit<React.ComponentProps<typeof PaginationPrimitive.PaginationNext>, 'children'>) {
  return (
    <PaginationPrimitive.PaginationNext className={cn(step, className)} {...props}>
      <ChevronRightIcon />
    </PaginationPrimitive.PaginationNext>
  );
}

function PaginationEllipsis({
  className,
  ...props
}: React.ComponentProps<typeof PaginationPrimitive.PaginationEllipsis>) {
  return (
    <PaginationPrimitive.PaginationEllipsis
      className={cn('px-1 text-muted-foreground', className)}
      {...props}
    />
  );
}

export {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
};
