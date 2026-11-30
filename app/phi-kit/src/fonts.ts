import { useState } from 'react';

/** The Light faces a person can read the apps in. `theme` keeps the look's own face. Condensed cuts are left out: they
 *  go against the wider letters this list is for. */
export type FontChoice = { id: string; label: string; family?: string };
export const FONTS: FontChoice[] = [
  { id: 'theme', label: 'Theme font' },
  { id: 'phifing', label: 'Phifing', family: 'Phifing' },
  { id: 'phifing-1', label: 'Phifing 1', family: 'Phifing 1' },
  { id: 'phifing-2', label: 'Phifing 2', family: 'Phifing 2' },
  { id: 'phifing-3', label: 'Phifing 3', family: 'Phifing 3' },
  { id: 'phifing-4', label: 'Phifing 4', family: 'Phifing 4' },
  { id: 'phifing-5', label: 'Phifing 5', family: 'Phifing 5' },
  { id: 'barlow', label: 'Barlow', family: 'Barlow' },
  { id: 'phiber', label: 'Phiber', family: 'Phiber' },
  { id: 'soft', label: 'Phi-Soft', family: 'Phi-Soft' },
  { id: 'walt', label: 'Phi-Walt', family: 'Phi-Walt' },
  { id: 'hard', label: 'Phi-Hard', family: 'Phi-Hard' },
  { id: 'pill', label: 'Phi-Pill', family: 'Phi-Pill' },
  { id: 'pill-open', label: 'Phi-Pill Open', family: 'Phi-Pill Open' },
  { id: 'sans', label: 'Phi-Sans', family: 'Phi-Sans' },
  { id: 'serif', label: 'Phi-Serif', family: 'Phi-Serif' },
  { id: 'chatty', label: 'Chatty Whims', family: 'Chatty Whims' },
  { id: 'spark', label: "Lora's Spark", family: "Lora's Spark" },
  // A world's own faces (world-fonts.css), for its site: Bold Land's two display faces.
  { id: 'boldland', label: 'Boldland', family: 'Boldland' },
  { id: 'graphigem', label: 'Graphigem', family: 'Graphigem' },
  // Bold Pups' and Epic Pods' faces from the Drive.
  { id: 'boldlook', label: 'BoldLook', family: 'BoldLook' },
  { id: 'boldcube', label: 'Bold Cube', family: 'Bold Cube' },
];

const KEY = 'phi-font';
const FALLBACK = '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif';

/** What an app reads in until a person picks: the look's own face, unless the app names one at mount. */
let fallbackId = 'theme';
/** A world's own display face for headings (the app's `heading`): it stays whichever reading face is picked, and the
 *  reading face covers any letter it lacks. */
let headingFamily: string | undefined;

const read = (): string => {
  try { return window.localStorage.getItem(KEY) ?? fallbackId; } catch { return fallbackId; }
};

/** Inline on the root, so it wins over any look; `theme` clears it and the look's own face returns. */
export function applyFont(id: string): void {
  const root = document.documentElement.style;
  const family = FONTS.find((f) => f.id === id)?.family;
  if (!family) {
    root.removeProperty('--phi-font-family');
    root.removeProperty('--phi-font-heading');
    light();
  } else {
    const stack = `"${family}", ${FALLBACK}`;
    root.setProperty('--phi-font-family', stack);
    root.setProperty('--phi-font-heading', stack);
    // No thick text: emphasis keeps the light weight in every face (the user, 2026-11-29: "avoid thick and high
    // weight text"); a heading or a name stands out by its size and place, never by a heavier cut.
    light();
  }
  if (headingFamily) root.setProperty('--phi-font-heading', `"${headingFamily}", var(--phi-font-family)`);
}

function light(): void {
  const root = document.documentElement.style;
  for (const w of ['--phi-font-weight-medium', '--phi-font-weight-semibold', '--phi-font-weight-bold']) root.setProperty(w, 'var(--phi-font-weight-normal)');
}

/** Put the saved choice back on boot; with nothing saved, the app's own default (`defaultId`), else the look's face. */
export const applySavedFont = (defaultId?: string, heading?: string, logo?: string): void => {
  fallbackId = FONTS.some((f) => f.id === defaultId) ? defaultId! : 'theme';
  headingFamily = heading;
  // The app's logo face (its `logo`): the brand's name alone wears it, whatever face is picked for reading.
  if (logo) document.documentElement.style.setProperty('--phi-font-logo', `"${logo}", var(--phi-font-heading)`);
  applyFont(read());
};

export function useFont(): [FontChoice, (id: string) => void] {
  const [id, setId] = useState(read);
  const set = (next: string) => {
    setId(next);
    applyFont(next);
    try { window.localStorage.setItem(KEY, next); } catch { /* storage blocked: it still applies for this visit */ }
  };
  return [FONTS.find((f) => f.id === id) ?? FONTS[0], set];
}
