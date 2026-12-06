import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { Toaster } from '../src/components/ui/toast';
import { useRefreshFailureToast } from '../src/hooks/use-refresh-failure-toast';

function Page({ failed, retry }: { failed: boolean; retry: () => Promise<unknown> }) {
  useRefreshFailureToast({ failed, failedAt: failed ? 1 : 0, retry });
  return null;
}

const retry = vi.fn<() => Promise<void>>(async () => {});

const app = (page: { failed: boolean } | null) => (
  <>
    <Toaster />
    {page ? <Page failed={page.failed} retry={retry} /> : null}
  </>
);

const findToast = () => screen.findByRole('listitem', { name: "The stats didn't refresh" });

test('a failed refresh shows a toast that tries again, and stays while refreshes fail', async () => {
  render(app({ failed: true }));
  const toast = await findToast();

  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(retry).toHaveBeenCalled();
  await vi.waitFor(() => {
    expect(
      Object.hasOwn(screen.getByRole('button', { name: 'Try again' }).dataset, 'pending'),
    ).toBe(false);
  });
  expect(toast.isConnected).toBe(true);
});

test('the toast goes away once a refresh succeeds', async () => {
  const { rerender } = render(app({ failed: true }));
  const toast = await findToast();

  rerender(app({ failed: false }));

  await vi.waitFor(() => {
    expect(toast.isConnected).toBe(false);
  });
});

test('the toast goes away with the page that showed it', async () => {
  const { rerender } = render(app({ failed: true }));
  const toast = await findToast();

  rerender(app(null));

  await vi.waitFor(() => {
    expect(toast.isConnected).toBe(false);
  });
});
