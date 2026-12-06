import React from 'react';
import words from './words.json';
import { fill, goOf, rowsOf, stepAt, stepsOf, type Part, type Rec, type Screens } from './screen';

/**
 * The parts of a screen and its rows, drawn from the rows file alone (screen.ts): a part knows its words, its go and
 * the record it stands for, never which screen it is on. What a press does is the caller's (screen-box.tsx), handed
 * in as `press`; what a field holds is too (`held`, by screen).
 */
export type Hand = {
  s: Screens;
  /** The screen the parts are of, as the address names it (its mode version is drawn). */
  at: string;
  held: Record<string, string>;
  keep: (screen: string, value: string) => void;
  press: (go: string, from: string) => void;
  /** A fault to say under the screen's field, and whether an ask is on its way. */
  fault: string;
  busy: boolean;
  /** A screen drawn small inside this one (a shot): drawn by the caller, which knows the box. */
  small: (screen: string) => React.ReactNode;
};

const PRESSED = new Set(['button', 'quiet', 'small', 'back']);

/** The record picked in a kind's radios: the one pressed, else the kind's first. */
const picked = (h: Hand, kind: string) => {
  const mine = h.s.records.filter((r) => r.kind === kind);
  return mine.find((r) => r.name === h.held['pick:' + kind]) ?? mine[0];
};

/** One part. */
const Draw: React.FC<{ h: Hand; p: Part; rec?: Rec; screen: string }> = ({ h, p, rec, screen }) => {
  const value = fill(p.value, rec) === '-' ? '' : fill(p.value, rec);
  const go = fill(p.go, rec);
  const pressable = goOf(go).to !== 'none';
  const onPress = pressable ? () => h.press(go, screen) : undefined;
  const own = screen.split('@')[0];
  if (PRESSED.has(p.part)) return <button type="button" className={p.part} disabled={h.busy && p.part === 'button'} onClick={onPress}>{value}</button>;
  switch (p.part) {
    case 'field': {
      // A field valued `@<kind>` follows what is picked in that kind's radios: it shows the picked record's note.
      const words = value.startsWith('@') ? picked(h, value.slice(1))?.note ?? '' : value;
      return (
        <input value={h.held[own] ?? ''} placeholder={words} aria-label={words} autoCapitalize="none" disabled={h.busy}
          onChange={(e) => h.keep(own, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') h.press('enter', own); }} />);
    }
    case 'radio': {
      // One of a kind's records to pick; the first is picked until another is. Picking one empties the field that
      // follows the kind, which now asks for another thing.
      const group = rec ? rec.kind : own;
      const on = rec ? picked(h, rec.kind) === rec : false;
      const follows = h.s.parts.filter((x) => x.part === 'field' && x.value === '@' + group).map((x) => x.screen.split('@')[0]);
      return (
        <label className="radio"><input type="radio" name={group} checked={on} onChange={() => { h.keep('pick:' + group, value); follows.forEach((f) => h.keep(f, '')); }} />
          <span className="radiotext">{value}</span></label>);
    }
    case 'step': {
      const at = stepAt(h.s, value, screen);
      return <div className="step">{words.screen.step.replace('{n}', String(at + 1)).replace('{of}', String(stepsOf(h.s, value).length))}</div>;
    }
    case 'shot':
      return h.s.parts.some((x) => x.screen === value) ? <div className="shot">{h.small(value)}</div> : <img className="shot" alt="" src={value} />;
    default:
      return <div className={p.part} onClick={onPress} style={onPress ? { cursor: 'pointer' } : undefined}>{value}</div>;
  }
};

/** A screen's rows into a container: `skip` leaves rows out (the box splits a screen between its compartments). A row
 *  with a space part is the room left over; a list is rows of rows, one per record of its kind. */
export const Rows: React.FC<{ h: Hand; screen: string; rec?: Rec; skip?: (name: string, parts: Part[]) => boolean }> = ({ h, screen, rec, skip }) => (
  <>
    {rowsOf(h.s, screen).map(({ name, parts }) => {
      if (skip?.(name, parts)) return null;
      if (parts.some((p) => p.part === 'space')) return <div key={name} className="grow" />;
      const list = parts.find((p) => p.part.startsWith('list:'));
      if (list) {
        const kind = list.part.slice(5);
        return <React.Fragment key={name}>{h.s.records.filter((r) => r.kind === kind).map((r, i) => <Rows key={i} h={h} screen={'row:' + kind} rec={r} />)}</React.Fragment>;
      }
      const has = (place: string) => parts.some((p) => p.place === place);
      const wide = has('start') && has('middle') && !parts.some((p) => p.part === 'step' || p.part === 'title');
      const full = parts.every((p) => p.place === 'middle');
      const card = name.startsWith('card');
      const field = parts.some((p) => p.part === 'field');
      const cls = ['row', card ? 'card' : wide ? 'wide' : '', full ? 'full' : '', screen.startsWith('row:') ? 'item' : ''].filter(Boolean).join(' ');
      return (
        <React.Fragment key={name}>
          <div className={cls}>
            {['start', 'middle', 'end'].map((place) => (
              <div key={place} className={place}>{parts.filter((p) => p.place === place).map((p, i) => <Draw key={i} h={h} p={p} rec={rec} screen={screen} />)}</div>))}
          </div>
          {/* What a deed said, under the field it was about. */}
          {field && h.fault ? <div className="fault" role="alert">{h.fault}</div> : null}
        </React.Fragment>);
    })}
  </>
);

/** A flow's steps as a list: done, here, and the ones still to come shaded out. */
export const StepList: React.FC<{ s: Screens; flow: string; screen: string }> = ({ s, flow, screen }) => {
  const at = stepAt(s, flow, screen);
  return (
    <div className="steps">
      {stepsOf(s, flow).map((r, i) => (
        <div key={i} className={'stepitem ' + (i < at ? 'done' : i === at ? 'here' : 'later')}>
          <div className="dot">{i < at ? '✓' : String(i + 1)}</div><div className="name">{r.name}</div>
        </div>))}
    </div>);
};
