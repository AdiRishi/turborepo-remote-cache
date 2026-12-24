import { defineMeta } from 'blume';

export default defineMeta({
  title: 'Operate',
  icon: 'activity',
  order: 5,
  pages: [
    'dashboard',
    'stats-database',
    'retention',
    'observability',
    'update',
    'upgrade-from-v4',
    'troubleshooting',
  ],
});
