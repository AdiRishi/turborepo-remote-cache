import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

Reflect.set(globalThis, '__UI_SDK_STRICT__', true);

// jsdom lacks the top layer, animations and layout that ui-sdk's popups read.
HTMLElement.prototype.showPopover = function () {};
HTMLElement.prototype.hidePopover = function () {};
Element.prototype.getAnimations = () => [];
Element.prototype.scrollIntoView = function () {};
Element.prototype.checkVisibility = () => true;
Element.prototype.getClientRects = () => Object.assign([], { item: () => null });
document.elementFromPoint = () => null;
document.elementsFromPoint = () => [];
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), {
    media: query,
    matches: query.includes('reduce'),
    onchange: null,
    addListener() {},
    removeListener() {},
  });
document.head.append(
  Object.assign(document.createElement('style'), {
    textContent: '[popover] { display: block !important }',
  }),
);

afterEach(cleanup);
