import React from 'react';
import { APPS, assetUrl } from './data';
import { fill, goOf, isPicture, markKey, markOf, partsOf, rowsOf, seen, stepAt, stepsOf, type Marks, type Part, type Rec, type Screens } from './screen';
import words from './words.json';

/**
 * The parts of a screen and its rows, drawn from the rows file alone (screen.ts), as the board's renderer draws them: a
 * part knows its words, its go and the record it stands for, never which screen it is on. What a press does is the
 * caller's (screen-box.tsx), handed in as `press`; what a field holds is too (`held`, by screen).
 */
export type Hand = {
  s: Screens;
  held: Record<string, string>;
  keep: (screen: string, value: string) => void;
  /** A press: where it goes, from which screen, and the record it stands for (a list's item, which it opens). */
  press: (go: string, from: string, rec?: Rec) => void;
  /** The record a screen is about, by kind: the one open, `me` the person signed in. */
  about: (kind: string) => Rec | undefined;
  /** What the person marked (a like, a follow): a marked record's numbers are one more, and its press is on. */
  marks: Marks;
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

/** A logo: the app's wordmark from the registry (drawn from the face by script, never by hand), else the name set in
 *  the face. */
const Logo: React.FC<{ name: string }> = ({ name }) => {
  const mark = APPS.find((a) => a.key === name)?.wordmark;
  if (!mark) return <div className="logo">{name}</div>;
  return (
    <div className="logo">
      <svg className="wordmark" viewBox={mark.viewBox} xmlns="http://www.w3.org/2000/svg" aria-label={name}>
        {mark.path.map((p, i) => <path key={i} fillRule="evenodd" fill={p.fill} d={p.d} />)}
      </svg>
    </div>);
};

/** One part. */
const Draw: React.FC<{ h: Hand; p: Part; rec?: Rec; screen: string }> = ({ h, p, rec, screen }) => {
  // The record as the person sees it: what they marked counts.
  const about = (kind: string) => { const r = h.about(kind); return r && seen(r, h.marks); };
  const said = fill(p.value, rec && seen(rec, h.marks), about);
  const value = said === '-' ? '' : said;
  const go = fill(p.go, rec, h.about);
  const own = screen.split('@')[0];
  const g = goOf(go);
  const onPress = g.to !== 'none' ? () => h.press(go, screen, rec) : undefined;
  // A press that marks is on while its record is marked: `mark:<field>` on a list's row, `mark:<kind>.<field>` elsewhere.
  const mark = g.to === 'mark' ? markOf(g.value) : undefined;
  const marked = mark && (mark.kind ? h.about(mark.kind) : rec);
  const on = !!mark && !!marked && !!h.marks[markKey(marked, mark.field)];
  if (PRESSED.has(p.part)) return <button type="button" className={p.part + (on ? ' on' : '')} aria-pressed={g.to === 'mark' ? on : undefined} disabled={h.busy && p.part === 'button'} onClick={onPress}>{value}</button>;
  if (p.part.startsWith('nav:')) return (
    // The app's main places, one row; the one you are in is filled.
    <div className="nav">
      {h.s.records.filter((r) => r.kind === p.part.slice(4)).map((r) => (
        <button key={r.name} type="button" className={'navitem' + (r.go === own ? ' here' : '')} onClick={() => h.press(r.go, screen)}>{r.name}</button>))}
    </div>);
  switch (p.part) {
    case 'field': {
      // A field valued `@<kind>` follows what is picked in that kind's radios: it shows the picked record's note.
      const shown = value.startsWith('@') ? picked(h, value.slice(1))?.note ?? '' : value;
      return (
        <input value={h.held[own] ?? ''} placeholder={shown} aria-label={shown} autoCapitalize="none" disabled={h.busy}
          onChange={(e) => h.keep(own, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') h.press('enter', own); }} />);
    }
    case 'radio': {
      // One of a kind's records to pick; the first is picked until another is. Picking one empties the field that
      // follows the kind, which now asks for another thing.
      const kind = rec ? rec.kind : own;
      const follows = h.s.parts.filter((x) => x.part === 'field' && x.value === '@' + kind).map((x) => x.screen.split('@')[0]);
      return (
        <label className="radio">
          <input type="radio" name={kind} checked={rec ? picked(h, kind) === rec : false} onChange={() => { h.keep('pick:' + kind, value); follows.forEach((f) => h.keep(f, '')); }} />
          <span className="radiotext">{value}</span>
        </label>);
    }
    case 'logo': return <Logo name={value} />;
    case 'step': return <div className="step">{words.screen.step.replace('{n}', String(stepAt(h.s, value, screen) + 1)).replace('{of}', String(stepsOf(h.s, value).length))}</div>;
    // A picture or a reel: the art its value names, else its words (a place kept for one).
    case 'media': case 'reel': return <div className={p.part} onClick={onPress} style={onPress ? { cursor: 'pointer' } : undefined}>{isPicture(value) ? <img alt="" src={assetUrl(value)} loading="lazy" /> : value}</div>;
    case 'shot': return h.s.parts.some((x) => x.screen === value) ? <div className="shot">{h.small(value)}</div> : <img className="shot" alt="" src={value} />;
    default: return <div className={p.part} onClick={onPress} style={onPress ? { cursor: 'pointer' } : undefined}>{value}</div>;
  }
};

/** A list's records, each its `row:<kind>` screen; a record drawn in several rows is one region. */
const Items: React.FC<{ h: Hand; kind: string }> = ({ h, kind }) => {
  const many = new Set(partsOf(h.s, 'row:' + kind).map((p) => p.row)).size > 1;
  return <>{h.s.records.filter((r) => r.kind === kind).map((r, i) => (many
    ? <div key={i} className="group record"><Rows h={h} screen={'row:' + kind} rec={r} /></div>
    : <Rows key={i} h={h} screen={'row:' + kind} rec={r} />))}</>;
};

/** One row: its three places. */
const Row: React.FC<{ h: Hand; screen: string; name: string; parts: Part[]; rec?: Rec }> = ({ h, screen, name, parts, rec }) => {
  const has = (place: string) => parts.some((p) => p.place === place);
  const wide = (has('start') && has('middle') && !parts.some((p) => p.part === 'step' || p.part === 'title')) || (parts.some((p) => p.part === 'field') && has('end'));
  const full = parts.every((p) => p.place === 'middle');
  const card = name.startsWith('card');
  // A foot row says so: it is the same on every screen (screen-bridge.scss), whatever it holds.
  const cls = ['row', card ? 'card' : wide ? 'wide' : '', full ? 'full' : '', screen.startsWith('row:') ? 'item' : '', name.startsWith('foot') ? 'foot' : ''].filter(Boolean).join(' ');
  return (
    <>
      <div className={cls}>
        {['start', 'middle', 'end'].map((place) => <div key={place} className={place}>{parts.filter((p) => p.place === place).map((p, i) => <Draw key={i} h={h} p={p} rec={rec} screen={screen} />)}</div>)}
      </div>
      {parts.some((p) => p.part === 'field') && h.fault ? <div className="fault" role="alert">{h.fault}</div> : null}
    </>);
};

/** A screen's rows into a container: `skip` leaves rows out (the box splits a screen between its compartments). Parts
 *  sharing a row name are one region: a space is the room left over, a list alone is rows of rows, and a list with
 *  other parts (a question and its options) is one group, the options inside it. */
export const Rows: React.FC<{ h: Hand; screen: string; rec?: Rec; skip?: (name: string, parts: Part[]) => boolean }> = ({ h, screen, rec, skip }) => (
  <>
    {rowsOf(partsOf(h.s, screen)).map(({ name, parts }) => {
      if (skip?.(name, parts)) return null;
      if (parts.some((p) => p.part === 'space')) return <div key={name} className="grow" />;
      const list = parts.find((p) => p.part.startsWith('list:'));
      if (list && parts.length === 1) return <Items key={name} h={h} kind={list.part.slice(5)} />;
      if (list) return (
        <div key={name} className="group">
          <Row h={h} screen={screen} name={name} parts={parts.filter((p) => p !== list)} rec={rec} />
          <Items h={h} kind={list.part.slice(5)} />
        </div>);
      return <Row key={name} h={h} screen={screen} name={name} parts={parts} rec={rec} />;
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
