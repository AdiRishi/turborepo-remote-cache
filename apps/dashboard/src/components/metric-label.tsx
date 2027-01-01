import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const HELP = {
  'Task time saved':
    'The percentage of recorded task time saved by cache hits. Turborepo reports run time only for tasks that upload their outputs.',
  'Cache hit rate':
    'The percentage of all tasks that reused a result from the local or remote cache. Each task counts once, regardless of how long it took.',
  'Saved per run': 'Total task time saved by both caches divided by the number of Turborepo runs.',
  'Turborepo runs': 'Each turbo run command counts once, even when it starts several tasks.',
  'Local cache hits':
    'Turborepo found the result on the same machine and skipped the remote cache.',
  'Remote cache hits':
    "Turborepo found the result in the team's shared cache. The hit rate counts only tasks that missed the local cache.",
  'Tasks that ran': 'Neither cache had the result, so Turborepo ran the task.',
  'Remote cache transfers':
    'Developer machines and CI runners download task outputs from the remote cache and upload new outputs to it.',
  Stored: 'Estimated size of the outputs the remote cache currently holds for this team.',
};

export type Metric = keyof typeof HELP;

export function MetricLabel({ label }: { label: Metric }) {
  return (
    <Tooltip toggleable>
      <TooltipTrigger className="cursor-help rounded-sm text-left underline decoration-dotted decoration-current/40 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring/60">
        {label}
      </TooltipTrigger>
      <TooltipContent>{HELP[label]}</TooltipContent>
    </Tooltip>
  );
}
