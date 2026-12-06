import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { Toaster } from '../src/components/ui/toast';
import { useRefreshFailureToast } from '../src/hooks/use-refresh-failure-toast';

function Page({ failed, retry }: { failed: boolean; retry: () => Promise<unknown> }) {
  useRefreshFailureToast({ failed, failedAt: failed ? 1 : 0, retry });
  return <Toaster />;
}

test('a failed refresh shows a toast that tries again, and stays while refreshes fail', async () => {
  const retry = vi.fn<() => Promise<void>>(async () => {});
  render(<Page failed retry={retry} />);

  const toast = await screen.findByRole('listitem', { name: "The stats didn't refresh" });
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
  const retry = vi.fn<() => Promise<void>>(async () => {});
  const { rerender } = render(<Page failed retry={retry} />);
  const toast = await screen.findByRole('listitem', { name: "The stats didn't refresh" });

  rerender(<Page failed={false} retry={retry} />);

  await vi.waitFor(() => {
    expect(toast.isConnected).toBe(false);
  });
});
