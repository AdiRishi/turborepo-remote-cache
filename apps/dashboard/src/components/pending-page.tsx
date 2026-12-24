import { SiteHeader } from './site-header';
import { Loading } from './states';

/**
 * What every page shows until its data arrives. The server answers each address with the same prerendered
 * page, so they must all start from the same markup.
 */
export function PendingPage() {
  return (
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 sm:px-8">
        <Loading />
      </main>
    </div>
  );
}
