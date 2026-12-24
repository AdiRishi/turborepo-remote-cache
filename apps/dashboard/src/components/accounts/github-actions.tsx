import { useSuspenseQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';

import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { ciRulesQuery, organizationPath, useChange } from '@/lib/accounts';

import type { CiRule, Membership } from '../../../contract';

import { Confirm } from './confirm';
import { NewCiRule } from './new-ci-rule';

function CiRuleRow({ rule, organization }: { rule: CiRule; organization: Membership }) {
  const change = useChange();
  const { repository, branch, role } = rule;
  const scope = branch === null ? 'Every workflow' : `Branch ${branch}`;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-4 border-b py-3.5 last:border-b-0 md:grid-cols-[minmax(0,3fr)_minmax(0,4fr)_2rem]">
      <div className="min-w-0">
        <p className="truncate font-medium">{repository}</p>
        <p className="truncate text-sm text-muted-foreground">
          {role === 'writer' ? 'Reads and writes' : 'Only reads'}
          <span className="md:hidden">, {scope}</span>
        </p>
      </div>
      <p className="truncate text-sm max-md:hidden">{scope}</p>
      <Confirm
        trigger={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Stop ${repository}, ${scope}`}
            className="text-muted-foreground hover:text-foreground"
          >
            <X />
          </Button>
        }
        title={`Stop ${repository}?`}
        description="Jobs that got in through this rule lose the cache right away, and run without it."
        confirm="Stop it"
        consequence={`Stops workflows of ${repository} from using the cache of ${organization.name}`}
        onConfirm={() => {
          change.mutate({
            method: 'DELETE',
            path: `${organizationPath(organization.id)}/ci-rules/${encodeURIComponent(rule.id)}`,
            done: `${repository} stopped`,
          });
        }}
      />
    </li>
  );
}

/** The repositories whose workflows get a key for each job, so that nobody stores one. */
export function GitHubActions({ organization }: { organization: Membership }) {
  const { data: rules } = useSuspenseQuery(ciRulesQuery(organization.id));
  const [composing, setComposing] = useState(false);
  return (
    <div className="mt-20">
      <Section
        title="GitHub Actions"
        aside={
          <Button
            variant="outline"
            onClick={() => {
              setComposing(true);
            }}
          >
            Allow a repository
          </Button>
        }
      >
        <p className="max-w-[62ch] text-sm text-pretty text-muted-foreground">
          Workflows of these repositories need no stored key. GitHub tells this server which
          repository a job runs in, and the job gets a key that lasts six hours.
        </p>
        <NewCiRule
          organization={organization}
          open={composing}
          onClose={() => {
            setComposing(false);
          }}
        />
        {rules.length === 0 ? null : (
          <>
            <ul aria-label="Repositories" className="mt-8 border-t">
              {rules.map((rule) => (
                <CiRuleRow key={rule.id} rule={rule} organization={organization} />
              ))}
            </ul>
            <p className="mt-8 text-sm text-muted-foreground">
              Add this to the job, before the step that runs turbo:
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border bg-muted p-4 font-mono text-sm leading-relaxed">
              {`permissions:
  contents: read
  id-token: write

steps:
  - uses: AdiRishi/turborepo-remote-cache/github-action@action-v1
    with:
      url: ${window.location.origin}
      organization: ${organization.id}
      # team: my-team # if your turbo.json sets none`}
            </pre>
          </>
        )}
      </Section>
    </div>
  );
}
