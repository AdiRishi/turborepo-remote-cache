import { RouterProvider } from '@tanstack/react-router';
import { render } from '@testing-library/react';

import { getRouter } from '../../src/router';

/** Opens the whole app at `address`, in place of the test's document. */
export const openPage = (address: string) => {
  window.history.replaceState({}, '', address);
  render(<RouterProvider router={getRouter()} />, {
    container: document,
    baseElement: document.documentElement,
  });
};
