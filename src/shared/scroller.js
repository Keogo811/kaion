/** L'élément qui défile autour de celui-ci. */
export function scroller(el) {
  for (let n = el?.parentElement; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
  return document.scrollingElement;
}
