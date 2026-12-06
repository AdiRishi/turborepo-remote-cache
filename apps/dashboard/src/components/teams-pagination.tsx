import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from '@ui-sdk/react/pagination';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';

/** Teams per page. A server with more teams also gets a filter. */
export const TEAMS_PER_PAGE = 10;

export function TeamsPagination({
  page,
  total,
  onPageChange,
}: {
  page: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const step = buttonVariants({ variant: 'ghost', size: 'icon-sm' });
  return (
    <Pagination
      aria-label="Teams pages"
      page={page}
      total={total}
      pageSize={TEAMS_PER_PAGE}
      onPageChange={onPageChange}
      className="mt-4 flex justify-end"
    >
      <PaginationList className="flex items-center gap-1">
        {({ items }) => (
          <>
            <PaginationItem>
              <PaginationPrevious aria-label="Previous teams" className={step}>
                <ChevronLeft />
              </PaginationPrevious>
            </PaginationItem>
            {items.map((item) =>
              typeof item === 'number' ? (
                <PaginationItem key={item}>
                  <PaginationLink
                    page={item}
                    className={buttonVariants({
                      variant: 'ghost',
                      size: 'icon-sm',
                      className: 'tabular-nums data-current:bg-muted data-current:text-foreground',
                    })}
                  />
                </PaginationItem>
              ) : (
                <PaginationItem key={item}>
                  <PaginationEllipsis className="px-1 text-muted-foreground" />
                </PaginationItem>
              ),
            )}
            <PaginationItem>
              <PaginationNext aria-label="Next teams" className={step}>
                <ChevronRight />
              </PaginationNext>
            </PaginationItem>
          </>
        )}
      </PaginationList>
    </Pagination>
  );
}
