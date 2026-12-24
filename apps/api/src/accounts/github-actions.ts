import { createRemoteJWKSet, jwtVerify } from 'jose';
import * as v from 'valibot';

const ISSUER = 'https://token.actions.githubusercontent.com';

const readGitHubKeys = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));

const Claims = v.pipe(
  v.object({
    repository: v.pipe(v.string(), v.toLowerCase()),
    repository_id: v.string(),
    repository_owner_id: v.string(),
    ref: v.string(),
    event_name: v.string(),
  }),
  v.transform(({ repository, repository_id, repository_owner_id, ref, event_name }) => ({
    repository,
    // A repository keeps its own ID when it moves to someone else, and an owner when they change their name.
    repositoryId: `${repository_owner_id}/${repository_id}`,
    ref,
    event: event_name,
  })),
);

/** What GitHub says about the workflow that is running. */
export type Workflow = v.InferOutput<typeof Claims>;

/**
 * Reads the statement that GitHub signs for a workflow. The audience is this server's address, so one that was
 * made for another service, which could pass it on, is refused.
 */
export const readWorkflow = async (token: string, audience: string): Promise<Workflow> => {
  const { payload } = await jwtVerify(token, readGitHubKeys, {
    issuer: ISSUER,
    audience,
    algorithms: ['RS256'],
  });
  return v.parse(Claims, payload);
};

/**
 * The events that run what is on a branch. Others name the default branch too, although someone outside the
 * repository started them: `pull_request_target`, `workflow_run` and `issue_comment`, for example.
 */
const BRANCH_EVENTS = new Set(['push', 'schedule', 'workflow_dispatch']);

/** Whether a rule for one branch, or for all of them, covers a workflow. */
export const isOnBranch = ({ ref, event }: Workflow, branch: string | null) =>
  branch === null || (ref === `refs/heads/${branch}` && BRANCH_EVENTS.has(event));
