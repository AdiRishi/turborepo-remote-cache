import { useTable } from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import type { TeamActivity } from '../../contract';

import { Section } from './section';
import { features, teamColumns } from './team-columns';
import { TEAMS_PER_PAGE, TeamsPagination } from './teams-pagination';

/**
 * The name and the activity strip read from the left, and the numbers line up on the right. Narrow screens
 * drop the runs and storage, and phones the strip too. The team's details have them all.
 */
const CELL =
  'px-0 py-2.5 [&:not(:first-child)]:pl-4 sm:[&:not(:first-child)]:pl-8 [&:nth-child(n+3)]:text-right max-sm:[&:nth-child(2)]:hidden max-lg:[&:nth-child(n+5)]:hidden';

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

export function TeamsTable({
  teams,
  onTeamOpen,
}: {
  teams: readonly TeamActivity[];
  onTeamOpen: (team: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const searchable = teams.length > TEAMS_PER_PAGE;
  const needle = searchable ? query.trim().toLowerCase() : '';
  const matching = useMemo(
    () => (needle ? teams.filter((team) => team.team.toLowerCase().includes(needle)) : teams),
    [teams, needle],
  );
  const columns = useMemo(
    () =>
      teamColumns(
        onTeamOpen,
        Math.max(0, ...teams.map((team) => Math.max(...team.timeSavedSeries))),
      ),
    [onTeamOpen, teams],
  );
  const table = useTable({
    features,
    columns,
    data: matching,
    initialState: { sorting: [{ id: 'timeSaved', desc: true }] },
  });
  const rows = table.getRowModel().rows;
  const pageCount = Math.max(1, Math.ceil(rows.length / TEAMS_PER_PAGE));
  const shownPage = Math.min(page, pageCount);
  const shown = rows.slice((shownPage - 1) * TEAMS_PER_PAGE, shownPage * TEAMS_PER_PAGE);

  return (
    <Section
      title="Teams"
      aside={
        searchable ? (
          <Input
            type="search"
            aria-label="Filter teams"
            placeholder="Filter teams"
            value={query}
            onValueChange={(next) => {
              setQuery(next);
              setPage(1);
            }}
            className="h-8 w-full sm:w-56"
          />
        ) : null
      }
    >
      <Table className="tabular-nums">
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <TableHead
                    key={header.id}
                    className={CELL}
                    aria-sort={
                      header.column.getCanSort() ? (sorted ? ARIA_SORT[sorted] : 'none') : undefined
                    }
                  >
                    {header.column.getCanSort() ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={header.column.getToggleSortingHandler()}
                        className="-mx-2 font-normal text-muted-foreground hover:text-foreground"
                      >
                        <table.FlexRender header={header} />
                        {sorted === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : null}
                        {sorted === 'desc' ? <ArrowDown className="size-3.5" aria-hidden /> : null}
                      </Button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <TableRow
              key={row.id}
              data-idle={row.original.runs === 0 || undefined}
              className="group relative hover:bg-transparent data-idle:text-muted-foreground"
              // Rows glide to their new order when the range changes.
              style={{ viewTransitionName: CSS.escape(`team-${row.original.team}`) }}
            >
              {row.getAllCells().map((cell) => (
                <TableCell key={cell.id} className={CELL}>
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">No teams match “{query.trim()}”.</p>
      ) : null}
      {rows.length > TEAMS_PER_PAGE ? (
        <TeamsPagination page={shownPage} total={rows.length} onPageChange={setPage} />
      ) : null}
    </Section>
  );
}
