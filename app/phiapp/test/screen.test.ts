// The kit's screens as data (phi-kit/src/screen.ts): where a go leads (a screen, back, a mode, a surface, a file to
// open), how a record's fields fill a list's words (a first letter, a size in words), and Phiogy's "Your files" screen,
// reached from the profile, whose list is the person's own files as Phiora gives them (screen-source.tsv).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filled, goOf, isScreen, partsOf, readScreens } from '../../phi-kit/src/screen';

const DATA = join(__dirname, '..', '..', 'phiogy', 'public', 'data');
const file = (name: string) => readFileSync(join(DATA, name), 'utf8');
const phiogy = readScreens(file('screen.tsv'), file('screen-record.tsv'), file('screen-deed.tsv'));

describe('screens', () => {
  it('reads a go as a screen, back, a mode, a surface or a file to open', () => {
    expect(goOf('files')).toEqual({ to: 'screen', value: 'files' });
    expect(goOf('back')).toEqual({ to: 'back' });
    expect(goOf('mode:desktop')).toEqual({ to: 'mode', value: 'desktop' });
    expect(goOf('link:/room/club/lobby/media/ab.pdf?download')).toEqual({ to: 'link', value: '/room/club/lobby/media/ab.pdf?download' });
    expect(goOf('link:https://phiogy.com/a:b')).toEqual({ to: 'link', value: 'https://phiogy.com/a:b' });
    // A link to nowhere leads nowhere.
    expect(goOf('link:')).toEqual({ to: 'none' });
    expect(goOf('-')).toEqual({ to: 'none' });
  });

  it('fills a record\'s words: a field, its first letter, a number of bytes as a size', () => {
    const row = { name: 'plan.pdf', kind: 'file', size: 2516582, where: 'lobby' };
    expect(filled('{name}', row)).toBe('plan.pdf');
    expect(filled('{kind:1}', row)).toBe('F');
    expect(filled('{size:size} - {where}', row)).toBe('2.4 MB - lobby');
    expect(filled('{size:size}', { size: 512 })).toBe('512 B');
    expect(filled('{gone:size}{gone}', row)).toBe('');
  });

  it('has a Your files screen, from the profile, listing the person\'s files, each opened from its row (a plain file as a download)', () => {
    expect(isScreen(phiogy, 'files')).toBe(true);
    expect(phiogy.records.find((r) => r.kind === 'setting' && r.name === 'Your files')?.go).toBe('files');
    expect(partsOf(phiogy, 'files').map((p) => p.part)).toEqual(['back', 'title', 'text', 'list:file']);
    expect(partsOf(phiogy, 'row:file').filter((p) => p.place === 'end').map((p) => [p.value, p.go])).toEqual([['Open', '{open}']]);
    // Its records are Phiora's, from the person's own drive.
    const source = file('screen-source.tsv').split('\n').map((l) => l.replace(/\r$/, '').split('\t')).find((l) => l[0] === 'file');
    expect(source?.slice(0, 2)).toEqual(['file', '/media/mine']);
    expect(source).toContain('open=link:{open}');
  });
});
