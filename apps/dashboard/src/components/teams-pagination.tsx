import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';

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
  return (
    <Pagination
      aria-label="Teams pages"
      page={page}
      total={total}
      pageSize={TEAMS_PER_PAGE}
      onPageChange={onPageChange}
      className="mt-4 justify-end"
    >
      <PaginationList>
        {({ items }) => (
          <>
            <PaginationItem>
              <PaginationPrevious aria-label="Previous teams" />
            </PaginationItem>
            {items.map((item) => (
              <PaginationItem key={item}>
                {typeof item === 'number' ? <PaginationLink page={item} /> : <PaginationEllipsis />}
              </PaginationItem>
            ))}
            <PaginationItem>
              <PaginationNext aria-label="Next teams" />
            </PaginationItem>
          </>
        )}
      </PaginationList>
    </Pagination>
  );
}
