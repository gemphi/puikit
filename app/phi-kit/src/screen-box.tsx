import React from 'react';
import { useLayout, usePuiTheme } from '@pui/providers';
import { flowOf, goOf, isCover, MODES, rowsOf, screenNames, SURFACES, version, type Screens } from './screen';
import { Rows, StepList, type Hand } from './screen-draw';
import { runDeed } from './screen-deed';
import words from './words.json';
import css from './screen.module.scss';

/**
 * The one way an app's screens are drawn (screen.ts reads them): every screen is its own address, back is the
 * browser's back, and every screen is the lunch box. Shut (a cover, a screen with the brand on it) it is one raised
 * panel in a rim, its foot rows on the rim; open it is a rim and two compartments with a ridge between, the top row in
 * the thin one and the rest in the double. At a desk a step of a flow is the base laid on its side, the flow's steps in
 * the thin third. In a room (Spatial) the screen stands in front, the path walked to its left and the flow's steps to
 * its right. Mode and surface are the person's (You, Layout and Surface), light or dark the system's.
 */
type Props = { s: Screens; at: string; go: (to: string) => void; start: string; onIn: () => void };

/** The path walked: each screen shown goes on it, and coming back to the one before takes the last off. */
const walked: string[] = [];
const walk = (at: string) => {
  const back = walked.length > 1 && walked[walked.length - 2] === at;
  if (back) walked.pop(); else if (walked[walked.length - 1] !== at) walked.push(at);
  return back;
};

export const ScreenStage: React.FC<Props> = ({ s, at, go, start, onIn }) => {
  const [mode, setMode] = useLayout('screen-mode', MODES[0]);
  const [surface, setSurface] = useLayout('screen-surface', SURFACES[0]);
  const { isDark } = usePuiTheme();
  const [held, setHeld] = React.useState<Record<string, string>>({});
  const [fault, setFault] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const back = React.useMemo(() => walk(at), [at]);
  React.useEffect(() => setFault(''), [at]);

  const keep = (screen: string, value: string) => setHeld((h) => ({ ...h, [screen]: value }));
  const press = (to: string, from: string): void => {
    if (busy) return;
    // Enter in a field is the screen's own button.
    if (to === 'enter') { const b = s.parts.find((p) => p.screen === version(s, from, mode) && p.part === 'button'); if (b) press(b.go, from); return; }
    const g = goOf(to);
    if (g.to === 'back') { if (walked.length > 1) window.history.back(); else go(start); return; }
    if (g.to === 'mode') return setMode(g.value);
    if (g.to === 'surface') return setSurface(g.value);
    if (g.to !== 'screen') return;
    const deed = s.deeds.find((d) => d.screen === from.split('@')[0] && d.go === g.value);
    if (!deed) return go(g.value);
    setBusy(true); setFault('');
    void runDeed(deed.deed, held).then((a) => {
      setBusy(false);
      if (a.go === 'fault') return setFault(a.fault);
      if (a.fill) setHeld((h) => ({ ...h, ...a.fill }));
      if (a.go === 'in') return onIn();
      go(g.value);
    });
  };
  const hand: Hand = { s, at, held, keep, press, fault, busy, small: (screen) => <div className="mini"><Box h={{ ...hand, fault: '' }} screen={screen} /></div> };

  const drawn = version(s, at, mode);
  const flow = flowOf(s, drawn);
  const desk = mode === 'desktop' && !!flow;
  const wide = drawn.includes('@');
  const attrs = { 'data-mode': mode, 'data-surface': surface, 'data-dark': isDark ? '' : undefined, 'data-boxed': desk ? '' : undefined };

  if (at === 'board') return (
    <div className={css.screens} {...attrs} data-board="">
      <div className="board">{screenNames(s).map((n) => <div key={n} className="frame"><div className="screen"><Box h={{ ...hand, fault: '' }} screen={n} /></div><div className="name">/{n}</div></div>)}</div>
    </div>);

  return (
    <div className={css.screens} {...attrs}>
      {mode === 'spatial' ? <Room s={s} at={at} flow={flow} /> : null}
      <div key={at} className={'screen' + (wide ? ' wide-page' : '') + (back ? ' from-back' : ' from-next')}>
        {desk ? <OpenBox h={hand} screen={drawn} flow={flow!} /> : wide ? <Rows h={hand} screen={drawn} /> : <Box h={hand} screen={drawn} />}
      </div>
    </div>);
};

/** The lunch box, shut for a cover and open for any other screen. */
const Box: React.FC<{ h: Hand; screen: string }> = ({ h, screen }) => {
  if (isCover(h.s, screen)) return (
    <div className="tray shut">
      <div className="panel"><Rows h={h} screen={screen} skip={(n) => n.startsWith('foot')} /></div>
      <div className="tabs"><Rows h={h} screen={screen} skip={(n) => !n.startsWith('foot')} /></div>
    </div>);
  const top = rowsOf(h.s, screen).some((r) => r.name === 'top');
  return (
    <div className="tray open">
      {top ? <><div className="compartment thin"><Rows h={h} screen={screen} skip={(n) => n !== 'top'} /></div><div className="ridge" /></> : null}
      <div className="compartment double"><Rows h={h} screen={screen} skip={(n) => n === 'top'} /></div>
    </div>);
};

/** The brand and a flow's heading: the cover's logo, and the name of the `flow` record whose go is the flow's kind. */
const lidOf = (h: Hand, flow: string) => ({
  logo: h.s.parts.find((p) => p.part === 'logo')?.value ?? '',
  head: h.s.records.find((r) => r.kind === 'flow' && r.go === flow)?.name ?? '',
});

/** At a desk, a step of a flow: the base on its side, the steps in the thin third, this step in the double. */
const OpenBox: React.FC<{ h: Hand; screen: string; flow: string }> = ({ h, screen, flow }) => {
  const lid = lidOf(h, flow);
  return (
    <div className="tray open landscape">
      <div className="compartment thin"><div className="logo">{lid.logo}</div><div className="lidhead">{lid.head}</div><StepList s={h.s} flow={flow} screen={screen} /></div>
      <div className="ridge" />
      <div className="compartment double">
        <div className="basetop"><Rows h={h} screen={screen} skip={(n) => n !== 'top'} /></div>
        <div className="basemid"><Rows h={h} screen={screen} skip={(n, parts) => n === 'top' || n.startsWith('foot') || parts.some((p) => p.part === 'space')} /></div>
        <div className="basefoot"><Rows h={h} screen={screen} skip={(n) => !n.startsWith('foot')} /></div>
      </div>
    </div>);
};

/** In a room: the path walked to the left of the screen, and in a flow its steps to the right. Glass is for windows. */
const Room: React.FC<{ s: Screens; at: string; flow?: string }> = ({ s, at, flow }) => {
  const lid = flow ? lidOf({ s } as Hand, flow) : null;
  return (
    <>
      <div className="window trail"><div className="wintitle">{words.screen.path}</div>{walked.map((n, i) => <div key={i} className={'crumb' + (i === walked.length - 1 ? ' here' : '')}>{n}</div>)}</div>
      {flow ? <div className="window flow"><div className="wintitle">{lid?.head}</div><StepList s={s} flow={flow} screen={at} /></div> : null}
    </>);
};
