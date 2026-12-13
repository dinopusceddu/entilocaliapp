import type { Current2027Component } from '../domain/current2027';

type Origin = { key: string; component?: Current2027Component; previous?: number; sourceId?: string };
let correction: Origin | undefined;
let returnTarget: Origin | undefined;

export function trackArt23Correction(origin: Origin) {
  correction = origin;
}

export function returnToArt23(key: string, sourceId?: string) {
  returnTarget = sourceId ? { key, sourceId } : correction?.key === key ? correction : { key };
  correction = undefined;
}

export function takeArt23Return(key: string) {
  const target = returnTarget;
  returnTarget = undefined;
  return target?.key === key ? target : undefined;
}

export function focusArt23Source(id: string) {
  const section = document.getElementById(id);
  if (!section) return;
  const details = section instanceof HTMLDetailsElement ? section : section?.querySelector<HTMLDetailsElement>(':scope > details');
  for (let ancestor = section?.parentElement?.closest('details'); ancestor; ancestor = ancestor.parentElement?.closest('details')) {
    if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
  }
  if (details) details.open = true;
  (details?.querySelector('summary') ?? section).focus({ preventScroll: true });
  const chrome = Array.from(document.querySelectorAll('[data-fund-sticky-chrome]'))
    .reduce((height, element) => height + element.getBoundingClientRect().height, 0);
  const previous = section.style.scrollMarginTop;
  const configured = parseFloat(getComputedStyle(section).scrollMarginTop) || 0;
  if (chrome > 0) section.style.scrollMarginTop = Math.max(configured, chrome + 12) + 'px';
  section.scrollIntoView({ block: 'start', behavior: 'instant' });
  section.style.scrollMarginTop = previous;
}
