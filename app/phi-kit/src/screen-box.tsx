import React from 'react';
import { useLayout, usePuiTheme } from '@pui/providers';
import { hrefOf } from './address';
import { useMe } from './auth';
import { flowHead, flowOf, goOf, isCover, markKey, markOf, MODES, partsOf, screenNames, SURFACES, version, type Marks, type Rec, type Screens } from './screen';
import { Rows, StepList, type Hand } from './screen-draw';
import { runDeed } from './screen-deed';
import words from './words.json';
import './screen-board.scss';
import './screen-bridge.scss';

/**
 * The one way an app's screens are drawn (screen.ts reads them), as the plain-blue board draws them: every screen is its
 * own address, back is the browser's back, and every screen is the lunch box. Shut (a cover, a screen with the brand on
 * it) it is a panel twice its foot, the foot holding the actions; open it is a rim and two compartments with a ridge
 * between, the top row in the thin one, the rest scrolling in the double and its foot staying. At a desk a step of a
 * flow is the base laid on its side, the flow's steps in the thin third. In a room (Spatial) the screen stands in front,
 * the path walked to its left and the flow's steps to its right. Mode and surface are the person's (You, Layout and
 * Surface); light or dark is the system's. The look is the board's stylesheet (screen-board.scss, generated from it).
 */
type Props = { s: Screens; at: string; go: (to: string) => void; start: string; onIn: () => void };

/** The path walked: each screen shown goes on it, and coming back to the one before takes the last off. */
const walked: string[] = [];
const walk = (at: string) => {
  const back = walked.length > 1 && walked[walked.length - 2] === at;
  if (back) walked.pop(); else if (walked[walked.length - 1] !== at) walked.push(at);
  return back;
};

/** LIGHT: every ground runs opposite to the ground it sits on. The screen is lit from the left; the lid's panel from
 *  below and its foot from above, which do not count in the side-to-side turns: a row on them is lit against the rim,
 *  as a compartment is in the open box. Under them each child turns the other way. The board's rule, by its walk. */
const OPPOSITE: Record<string, string> = { l: 'r', r: 'l', u: 'd', d: 'u' };
const GROUND = '.tray, .compartment, .group, .row, .back, .picture, .photo, .dot, .stepitem.here, .window, .navitem, .media, .reel, .small, .mark, input:not([type=radio])';
const light = (node: Element, side: string) => {
  for (const child of Array.from(node.children)) {
    let mine = side;
    if (child.matches('.panel')) mine = 'u';
    else if (child.matches('.tabs')) mine = 'd';
    // The open box's foot is lit from the top down, as the lid's is: what is pressed sits low in it, where the light is gone.
    else if (child.matches('.compartment > .row.foot')) mine = 'd';
    else if (child.matches(GROUND) && !child.matches('.group > .row:not(.item)')) mine = OPPOSITE[side];
    if (mine !== side) (child as HTMLElement).dataset.side = mine; else delete (child as HTMLElement).dataset.side;
    light(child, child.matches('.panel, .tabs') ? side : mine);
  }
};

export const ScreenStage: React.FC<Props> = ({ s, at, go, start, onIn }) => {
  const [mode, setMode] = useLayout('screen-mode', MODES[0]);
  const [surface, setSurface] = useLayout('screen-surface', SURFACES[0]);
  const { isDark } = usePuiTheme();
  const [held, setHeld] = React.useState<Record<string, string>>({});
  // The records the screens are about: each kind's one opened from a list, `me` the person signed in; with none open,
  // the kind's first record stands in, as on the board.
  const [open, setOpen] = React.useState<Record<string, Rec>>({});
  const me = useMe();
  const about = (kind: string): Rec | undefined => {
    if (kind === 'me' && me && !me.guest) return { kind, name: me.name, note: me.handle ? '@' + me.handle : '', go: '-', initial: me.name.slice(0, 1).toUpperCase() };
    return open[kind] ?? s.records.find((r) => r.kind === kind);
  };
  // What the person marked (a like, a follow), kept while the screens are open.
  const [marks, setMarks] = React.useState<Marks>({});
  const [fault, setFault] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const back = React.useMemo(() => walk(at), [at]);
  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => setFault(''), [at]);
  React.useLayoutEffect(() => { for (const id of ['screen', 'trail', 'flow']) { const e = root.current?.querySelector('#' + id); if (e) light(e, 'l'); } });

  const keep = (screen: string, value: string) => setHeld((h) => ({ ...h, [screen]: value }));
  const press = (to: string, from: string, rec?: Rec): void => {
    if (busy) return;
    // A list's item pressed opens its record: the screen it goes to is about it.
    if (rec && goOf(to).to === 'screen') setOpen((o) => ({ ...o, [rec.kind]: rec }));
    // Enter in a field is the screen's own button.
    if (to === 'enter') { const b = s.parts.find((p) => p.screen === version(s, from, mode) && p.part === 'button'); if (b) press(b.go, from); return; }
    const g = goOf(to);
    if (g.to === 'back') { if (walked.length > 1) window.history.back(); else go(start); return; }
    if (g.to === 'mode') return setMode(g.value);
    if (g.to === 'surface') return setSurface(g.value);
    // A mark is put on the record the press stands on, or the one the screen is about, and taken off by the next.
    if (g.to === 'mark') {
      const { kind, field } = markOf(g.value);
      const on = kind ? about(kind) : rec;
      if (on) setMarks((m) => ({ ...m, [markKey(on, field)]: !m[markKey(on, field)] }));
      return;
    }
    // A file opens at its path, beside the screens.
    if (g.to === 'link') { window.open(hrefOf(g.value), '_blank', 'noopener'); return; }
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
  const hand: Hand = { s, held, keep, press, about, marks, fault, busy, small: (screen) => <div className="mini"><Box h={{ ...hand, fault: '' }} screen={screen} /></div> };

  const drawn = version(s, at, mode);
  const flow = flowOf(s, drawn);
  const desk = mode === 'desktop' && !!flow;
  const board = at === 'board';
  const cls = ['phi-screens', isDark ? 'dark' : '', surface === 'filled' ? 'filled' : '', 'mode-' + mode, desk ? 'boxed' : '', board ? 'board' : ''].filter(Boolean).join(' ');
  return (
    <div ref={root} className={cls}>
      <div id="trail" className="window">{mode === 'spatial' && !board ? <><div className="wintitle">{words.screen.path}</div>{walked.map((n, i) => <div key={i} className={'crumb' + (i === walked.length - 1 ? ' here' : '')}>{n}</div>)}</> : null}</div>
      <div id="flow" className={'window' + (flow ? '' : ' empty')}>{flow && mode === 'spatial' && !board ? <><div className="wintitle">{flowHead(s, flow)}</div><StepList s={s} flow={flow} screen={at} /></> : null}</div>
      <div id="screen" key={board ? 'board' : at} className={'screen' + (drawn.includes('@') ? ' wide-page' : '') + (board ? '' : back ? ' from-back' : ' from-next')}>
        {board ? screenNames(s).map((n) => <div key={n} className="frame"><div className="screen"><Box h={{ ...hand, fault: '' }} screen={n} /></div><div className="name">/{n}</div></div>)
          : desk ? <OpenBox h={hand} screen={drawn} flow={flow!} /> : drawn.includes('@') ? <Rows h={hand} screen={drawn} /> : <Box h={hand} screen={drawn} />}
      </div>
    </div>);
};

/** The box's short walls are fluted, as the lunch box's are: a few thick, round ridges at each end, gone before they
 *  reach the compartments. How many is the look's (`--flutes`), read once the box is drawn. */
const Flutes: React.FC = () => {
  const at = React.useRef<HTMLDivElement>(null);
  const [count, setCount] = React.useState(6);
  React.useLayoutEffect(() => {
    const n = Number(getComputedStyle(at.current?.closest('.phi-screens') ?? document.documentElement).getPropertyValue('--flutes'));
    if (n > 0) setCount(n);
  }, []);
  const ridges = Array.from({ length: count }, (_, i) => <i key={i} />);
  return <><div ref={at} className="flutes a">{ridges}</div><div className="flutes b">{ridges}</div></>;
};

/** The lunch box, shut for a cover and open for any other screen; open, what is between its top and its foot scrolls. */
const Box: React.FC<{ h: Hand; screen: string }> = ({ h, screen }) => {
  if (isCover(h.s, screen)) return (
    <div className="tray shut">
      <div className="panel"><Rows h={h} screen={screen} skip={(n) => n.startsWith('foot')} /></div>
      <div className="tabs"><Rows h={h} screen={screen} skip={(n) => !n.startsWith('foot')} /></div>
      <Flutes />
    </div>);
  const top = partsOf(h.s, screen).some((p) => p.row === 'top');
  return (
    <div className="tray open">
      {top ? <><div className="compartment thin"><Rows h={h} screen={screen} skip={(n) => n !== 'top'} /></div><div className="ridge" /></> : null}
      <div className="compartment double">
        <div className="scroll"><Rows h={h} screen={screen} skip={(n) => n === 'top' || n.startsWith('foot')} /></div>
        <Rows h={h} screen={screen} skip={(n) => !n.startsWith('foot')} />
      </div>
      <Flutes />
    </div>);
};

/** At a desk, a step of a flow: the base on its side, the flow's heading and steps in the thin third, this step in the
 *  double - its label, field and help centred top to bottom and its button at the bottom. */
const OpenBox: React.FC<{ h: Hand; screen: string; flow: string }> = ({ h, screen, flow }) => (
  <div className="tray open landscape">
    <div className="compartment thin">
      <div className="row full lidrow"><div className="middle lidhead">{flowHead(h.s, flow)}</div></div>
      <StepList s={h.s} flow={flow} screen={screen} />
    </div>
    <div className="ridge" />
    <div className="compartment double">
      <div className="basetop"><Rows h={h} screen={screen} skip={(n) => n !== 'top'} /></div>
      <div className="basemid"><Rows h={h} screen={screen} skip={(n, parts) => n === 'top' || n.startsWith('foot') || parts.some((p) => p.part === 'space')} /></div>
      <div className="basefoot"><Rows h={h} screen={screen} skip={(n) => !n.startsWith('foot')} /></div>
    </div>
    <Flutes />
  </div>);
