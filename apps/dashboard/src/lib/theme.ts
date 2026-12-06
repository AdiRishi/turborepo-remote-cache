import type { ColorSchemeValue } from '@ui-sdk/core';

import { createColorScheme, createLocalStorage } from '@ui-sdk/core';

/** The page's colour scheme. `Preferences` writes it to `data-color-scheme` on `<html>` before the first paint. */
export const colorScheme = createColorScheme({
  storage: createLocalStorage('theme'),
  global: true,
});

export const COLOR_SCHEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const satisfies readonly { value: ColorSchemeValue; label: string }[];

export const isColorScheme = (value: string): value is ColorSchemeValue =>
  COLOR_SCHEMES.some((scheme) => scheme.value === value);
