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
  const details = section instanceof HTMLDetailsElement ? section : section?.querySelector<HTMLDetailsElement>(':scope > details');
  for (let ancestor = section?.parentElement?.closest('details'); ancestor; ancestor = ancestor.parentElement?.closest('details')) {
    if (ancestor instanceof HTMLDetailsElement) ancestor.open = true;
  }
  if (details) details.open = true;
  (details?.querySelector('summary') ?? section)?.focus();
  section?.scrollIntoView({ block: 'start' });
}
