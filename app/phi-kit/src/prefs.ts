import PREF_DATA from './prefs.json';

/** A setting's picture: a small window drawn as the choice lays it (settings.tsx `Mini`). */
/** A line of a drawn screen with its real words: a face (a cell of the sheet), a name, its time, the line under it. */
export type MiniRow = { face?: number; name: string; at?: string; text?: string };
export type Mini = { tabs?: 'top' | 'side'; feed?: 'headings' | 'partial' | 'full' | 'chat' | 'people' | 'voice' | 'profile' | 'form'; swatch?: string[]; dark?: boolean; split?: boolean;
  /** An app's screen with its real words: its heading, the side's tabs, the field's words, its rows, the faces' sheet. */
  title?: string; side?: string[]; field?: string; rows?: MiniRow[]; sheet?: string; cols?: number; tags?: string[];
  /** Draw the screen abstract: the app's layout in shapes (strokes for words, rounds for faces), no real words or people. */
  abstract?: boolean;
  /** The app drawn (a registry key: its mark and name in the header), the second column's heading, the search's word,
   *  the person's own face, a profile's banner picture and its buttons. */
  app?: string; group?: string; search?: string; me?: number; banner?: string; actions?: string[] };
/** One option of a group: its value, its name, its picture, and for a feed the list layout it opens in. */
export type PrefOption = { value: string; label: string; mini?: Mini; mode?: string };
/** A group of Settings: what it sets (`kind`), its name, its options when they are data. */
export type PrefGroup = { id: string; kind: 'theme' | 'mode' | 'surface' | 'layout' | 'radius' | 'density'; label: string; fallback?: string; shared?: boolean; options?: PrefOption[];
  /** The rows of an app's own Appearance this shared group stands for (Phiegg's look, palette, gradient): left out there. */
  replaces?: string[] };

/** Settings as every app has it (prefs.json): its head and its groups in order. */
export const PREFS = PREF_DATA as unknown as { head: { title: string; sub: string }; groups: PrefGroup[] };

const group = (id: string) => PREFS.groups.find((g) => g.id === id) as PrefGroup & { options: PrefOption[] };

/** The feed layout: which list layout each choice opens a feed in (blocks/Grid.tsx reads it). */
export const FEED = { id: 'feed', fallback: group('feed').fallback ?? '', options: group('feed').options };
