import { DEFAULT_ORGANIZATION } from '@turborepo-remote-cache/dashboard/contract';
import { HTTPError } from 'nitro';

/**
 * Artifacts and stats belong to a team, and teams to an organization. The first organization's teams keep the
 * names they had before accounts. Others are stored as `@<organization>/<team>`, and an organization's ID is a
 * UUID of 36 characters.
 */
const OTHER_ORGANIZATION = /^[/\\]*@.{36}[/\\]/su;

/** The name a team is stored under. */
export const teamIn = (organization: string | undefined, team: string) => {
  if (organization === undefined) {
    return team;
  }
  // The client picks the name, so it could spell a path into another organization. Some stores resolve `..`,
  // MinIO drops slashes from the start, and a Windows disk takes a backslash for a slash and drops its letter.
  const path = team.replace(/^[a-z]:/iu, '');
  const climbs = path.split(/[/\\]/u).some((part) => part === '.' || part === '..');
  if (climbs || OTHER_ORGANIZATION.test(`${path}/`)) {
    throw new HTTPError({ status: 400, message: 'This team identifier is not allowed' });
  }
  return organization === DEFAULT_ORGANIZATION ? team : `@${organization}/${team}`;
};

/** Which stored teams the stats of one organization count, as two SQL `LIKE` patterns. */
export interface TeamScope {
  like: string;
  notLike: string;
  /** What the stored names start with. */
  prefix: string;
}

export const teamsOf = (organization: string | undefined): TeamScope => {
  // No team has a control character in its name, so this leaves nothing out.
  const nothing = '\u0001';
  if (organization === undefined) {
    return { like: '%', notLike: nothing, prefix: '' };
  }
  return organization === DEFAULT_ORGANIZATION
    ? { like: '%', notLike: `@${'_'.repeat(36)}/%`, prefix: '' }
    : { like: `@${organization}/%`, notLike: nothing, prefix: `@${organization}/` };
};
