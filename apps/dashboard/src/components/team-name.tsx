const PREFIX = 'team_';

/** A team's name with the prefix that Turborepo's team IDs share set back, so the part that differs leads. */
export function TeamName({ team }: { team: string }) {
  return team.startsWith(PREFIX) && team !== PREFIX ? (
    <span className="truncate">
      <span className="text-muted-foreground">{PREFIX}</span>
      {team.slice(PREFIX.length)}
    </span>
  ) : (
    <span className="truncate">{team}</span>
  );
}
