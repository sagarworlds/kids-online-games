/**
 * Controls a finger cannot get to: off the screen with nothing that scrolls them into view. A control below the fold of a page that scrolls is fine;
 * the same control on a screen that hides its overflow can never be tapped.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<string[]>} One line for each such control, naming it and saying where it is.
 */
export const unreachableControls = (page) => page.evaluate(() => {
  const fingerCanScroll = (node) => {
    for (let parent = node.parentElement; parent && parent !== document.documentElement; parent = parent.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight + 1) return true;
    }
    const root = document.scrollingElement;
    return root.scrollHeight > innerHeight + 1 && ![root, document.body].some((element) => getComputedStyle(element).overflowY === 'hidden');
  };
  const controls = document.querySelectorAll('button, input:not([type="radio"]):not([type="checkbox"]), label[for], a[href], [role="button"], canvas:not([aria-hidden])');
  return [...controls].flatMap((node) => {
    if (node.closest('[hidden], .sr-only, dialog:not([open]), [inert]')) return [];
    const style = getComputedStyle(node);
    if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return [];
    const box = node.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return [];
    const off = box.bottom > innerHeight + 2 || box.top < -2 || box.right > innerWidth + 2 || box.left < -2;
    if (!off || fingerCanScroll(node)) return [];
    const name = (node.getAttribute('aria-label') || node.textContent || node.className).toString().trim().replace(/\s+/g, ' ').slice(0, 40);
    return [`"${name}" at ${Math.round(box.left)},${Math.round(box.top)} to ${Math.round(box.right)},${Math.round(box.bottom)}`];
  });
});

/**
 * @param {import('playwright').Page} page
 * @param {string} selector
 * @returns {Promise<{ width: number, height: number, onScreen: boolean }[]>} The size of each matching element, and whether all of it is on screen
 *   without scrolling.
 */
export const placesOnScreen = (page, selector) => page.locator(selector).evaluateAll((nodes) => nodes.map((node) => {
  const box = node.getBoundingClientRect();
  return { width: box.width, height: box.height, onScreen: box.top >= -2 && box.left >= -2 && box.bottom <= innerHeight + 2 && box.right <= innerWidth + 2 };
}));
