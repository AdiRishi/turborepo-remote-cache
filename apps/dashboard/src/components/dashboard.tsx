import { useState } from 'react';

import type { Stats, StatsRange } from '../../contract';

import { Clients } from './clients';
import { Hero } from './hero';
import { RangeControl } from './range-control';
import { Storage } from './storage';
import { Tasks } from './task-cascade';
import { TeamSheet } from './team-sheet';
import { TeamsTable } from './teams-table';

/** The whole dashboard for one range. `team` names the team whose details are open, if any. */
export function Dashboard({
  stats,
  onRangeChange,
  team,
  onTeamChange,
}: {
  stats: Stats;
  onRangeChange: (range: StatsRange) => void;
  team: string | null;
  onTeamChange: (team: string | null) => void;
}) {
  // The hour or day picked out on the timeline. Everything down to the tasks follows it.
  const [active, setActive] = useState<number | null>(null);
  const bucket = active === null ? undefined : stats.series[active];
  return (
    <div className="space-y-16 pt-6 sm:space-y-20 pb-28">
      <Hero
        stats={stats}
        control={<RangeControl range={stats.range.name} onChange={onRangeChange} />}
        active={active}
        onActiveChange={setActive}
      />
      <Tasks stats={stats} bucket={bucket} />
      {stats.teams.length > 1 ? <TeamsTable teams={stats.teams} onTeamOpen={onTeamChange} /> : null}
      <Clients stats={stats} />
      <Storage stats={stats} />
      <TeamSheet stats={stats} team={team} onTeamChange={onTeamChange} />
    </div>
  );
}
