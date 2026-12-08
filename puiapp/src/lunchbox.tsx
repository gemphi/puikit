import React from 'react';
import { Box, Button } from '@pui/components';
import { ChevronDown } from 'lucide-react';
import { AppGlyph, NavIcon } from './icons';
import type { AppMeta, NavItem } from './data';
import s from './lunchbox.module.scss';
import words from './words.json';

/**
 * THE LUNCH BOX: the first thing anyone landing on an app's home sees, and the same object as the app itself.
 * Shut, it is a box centred in the window, its long side across a desk's window and upright on a phone, measured from
 * the user's own box (video of 4 December): long to short 1.48, a grid of 10 cells along the long side and 4 along the
 * short, and ONE measure for the rim, the divider and the gap. Inside it two compartments: the thin one (3 of the 10
 * cells, a third) holds the app's brand and menu, the double one (the other 7) its words and the way in.
 * Scrolled, swiped or pressed, it spreads to the sides: the thin compartment lands on the shell's sidebar (on a phone,
 * its header), the double one on the shell's content, the header opens above, and the real shell is there. Scrolling
 * up at the top of the home page shuts it again. Everything it shows is the app's data; nothing here is per-app.
 */
type R = { x: number; y: number; w: number; h: number; r: number };
const LONG = 1.48; const COLS = 10; const THIN = 3;
const mix = (a: R, b: R, t: number): R => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, r: a.r + (b.r - a.r) * t });
const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const say = (w: string, slots: Record<string, string>) => w.replace(/\{(\w+)\}/g, (_, k: string) => slots[k] ?? '');

/** The shut box in the window: outer rect, the two compartments, the one measure and the cell. */
const shut = (vw: number, vh: number) => {
  const across = vw > vh * 0.9;
  const long = across ? Math.min(vw * 0.86, vh * 0.78 * LONG, 1180) : Math.min(vh * 0.8, vw * 0.88 * LONG, 680);
  const short = long / LONG; const m = Math.round(short * 0.06); const c = (long - (COLS + 1) * m) / COLS;
  const w = across ? long : short; const h = across ? short : long; const x = (vw - w) / 2; const y = (vh - h) / 2;
  const thinLen = THIN * c + (THIN - 1) * m; const dblLen = (COLS - THIN) * c + (COLS - THIN - 1) * m;
  const thin: R = across ? { x: x + m, y: y + m, w: thinLen, h: h - 2 * m, r: m * 1.1 } : { x: x + m, y: y + m, w: w - 2 * m, h: thinLen, r: m * 1.1 };
  const dbl: R = across ? { x: x + 2 * m + thinLen, y: y + m, w: dblLen, h: h - 2 * m, r: m * 1.1 } : { x: x + m, y: y + 2 * m + thinLen, w: w - 2 * m, h: dblLen, r: m * 1.1 };
  return { across, m, c, box: { x, y, w, h, r: m * 2 } as R, thin, dbl };
};
/** The rim's ribs: pills that span the rim's whole thickness, standing at 90 degrees to their edge, each gap as wide
 *  as a pill, marching from one rounded corner to the next. Offsets along each side of the shut box, centred. */
const ribsOf = (vw: number, vh: number) => {
  const g = shut(vw, vh); const w = Math.max(4, g.m / 2); const clear = g.box.r;
  const line = (len: number) => { const n = Math.max(0, Math.floor((len - 2 * clear + w) / (2 * w))); const from = (len - (2 * n - 1) * w) / 2; return Array.from({ length: n }, (_, i) => from + i * 2 * w); };
  return { w, m: g.m, along: line(g.box.w), down: line(g.box.h) };
};
const rectOf = (el: Element | null | undefined): R | null => {
  if (!el) return null; const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) return null;
  return { x: b.left, y: b.top, w: b.width, h: b.height, r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
};

/** `on`: this is the home page; undefined while the app is still loading, when the box stands shut all the same. */
export const Lunchbox: React.FC<{ on: boolean | undefined; app: AppMeta; nav: NavItem[]; go: (id: string) => void; signIn?: () => void; children: React.ReactNode }> = ({ on, app, nav, go, signIn, children }) => {
  const kept = 'phi.lunch.' + app.key;
  const first = () => (on !== false && typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(kept) ? 0 : 1);
  const p = React.useRef(first()); const [open, setOpen] = React.useState(p.current >= 1);
  const under = React.useRef<HTMLDivElement>(null); const box = React.useRef<HTMLDivElement>(null);
  const thinEl = React.useRef<HTMLDivElement>(null); const dblEl = React.useRef<HTMLDivElement>(null); const veil = React.useRef<HTMLDivElement>(null);
  const tween = React.useRef(0);
  const [ribs, setRibs] = React.useState(() => ribsOf(window.innerWidth, window.innerHeight));
  React.useEffect(() => { const r = () => setRibs(ribsOf(window.innerWidth, window.innerHeight)); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);

  // Lay every part out for the progress p: the shut box at 0, the shell's own sidebar (or header) and content at 1.
  const draw = React.useCallback(() => {
    const t = ease(clamp(p.current)); const vw = window.innerWidth; const vh = window.innerHeight; const g = shut(vw, vh);
    const w = under.current; const main = w?.querySelector('main');
    const navEl = main?.parentElement?.querySelector(':scope > .phi-layers');
    const head = w?.querySelector('header');
    const toDbl = rectOf(main) ?? { x: 0, y: 0, w: vw, h: vh, r: 0 };
    const toThin = rectOf(navEl) ?? rectOf(head) ?? { ...toDbl, h: 0 };
    const all: R = { x: Math.min(toThin.x, toDbl.x), y: Math.min(toThin.y, toDbl.y), w: 0, h: 0, r: 0 };
    all.w = Math.max(toThin.x + toThin.w, toDbl.x + toDbl.w) - all.x; all.h = Math.max(toThin.y + toThin.h, toDbl.y + toDbl.h) - all.y;
    // The compartments are layers OF the box (each lit against it), so they stand in its own coordinates.
    const put = (el: HTMLElement | null, r: R, o = { x: 0, y: 0 }) => { if (!el) return; Object.assign(el.style, { left: r.x - o.x + 'px', top: r.y - o.y + 'px', width: r.w + 'px', height: r.h + 'px', borderRadius: r.r + 'px' }); };
    const outer = mix(g.box, all, t); put(box.current, outer); put(thinEl.current, mix(g.thin, toThin, t), outer); put(dblEl.current, mix(g.dbl, toDbl, t), outer);
    // The box's own words give way to the shell's as it lands; the rim and its ribs go first.
    const words = 1 - clamp((p.current - 0.5) / 0.35); const shell = clamp((p.current - 0.72) / 0.28);
    if (box.current) { box.current.style.setProperty('--lunch-rim', String(1 - clamp(p.current / 0.6))); box.current.style.setProperty('--lunch-words', String(words));
      box.current.style.setProperty('--lunch-m', g.m + 'px'); box.current.style.setProperty('--lunch-c', g.c + 'px'); box.current.dataset.across = g.across ? '1' : '0'; }
    if (veil.current) veil.current.style.opacity = String(1 - shell);
    if (w) w.style.opacity = String(shell);
  }, []);

  const set = React.useCallback((v: number) => {
    p.current = clamp(v); draw();
    const done = p.current >= 1; setOpen(done); if (done) try { sessionStorage.setItem(kept, '1'); } catch { /* private mode */ }
  }, [draw, kept]);
  const toward = React.useCallback((to: number) => {
    cancelAnimationFrame(tween.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { set(to); return; }
    const from = p.current; const t0 = performance.now(); const ms = 560 * Math.abs(to - from) + 120;
    const step = (now: number) => { const k = clamp((now - t0) / ms); set(from + (to - from) * ease(k)); if (k < 1) tween.current = requestAnimationFrame(step); };
    tween.current = requestAnimationFrame(step);
  }, [set]);

  // Leaving the home page leaves the box open; landing on it again keeps what the person last did.
  React.useEffect(() => { if (on === false && p.current < 1) set(1); }, [on, set]);
  React.useLayoutEffect(() => { draw(); const r = () => draw(); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, [draw, open]);

  // Scroll, swipe and keys move it. A gesture that went a sixth of the way finishes on its own; less goes back to the
  // nearer end. It never rests half open.
  React.useEffect(() => {
    if (on === false) return;
    let start = p.current; let idle = 0; let y0 = 0; let moving = false;
    const span = () => window.innerHeight * 0.9;
    const atTop = (e: Event) => { const sc = under.current?.querySelector('.pui-shell-content'); return !!sc && sc.contains(e.target as Node) && sc.scrollTop <= 0; };
    const settle = () => { moving = false; const d = p.current - start; toward(d > 0.16 ? 1 : d < -0.16 ? 0 : Math.round(p.current)); };
    const nudge = (d: number) => { if (!moving) { start = p.current; moving = true; } cancelAnimationFrame(tween.current); set(p.current + d / span()); clearTimeout(idle); idle = window.setTimeout(settle, 180); };
    const wheel = (e: WheelEvent) => {
      if (p.current < 1 || (e.deltaY < 0 && atTop(e))) { if (p.current >= 1 && e.deltaY > -4) return; e.preventDefault(); nudge(e.deltaY); }
    };
    const down = (e: TouchEvent) => { y0 = e.touches[0].clientY; };
    const move = (e: TouchEvent) => { const dy = y0 - e.touches[0].clientY; if (p.current < 1 || (dy < 0 && atTop(e))) { e.preventDefault(); nudge(dy * 1.6); y0 = e.touches[0].clientY; } };
    const key = (e: KeyboardEvent) => { if (p.current < 1 && ['ArrowDown', 'PageDown', ' ', 'End'].includes(e.key)) { e.preventDefault(); toward(1); } };
    window.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: false }); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('wheel', wheel); window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('keydown', key); clearTimeout(idle); };
  }, [on, set, toward]);

  const name = app.name;
  const into = (id: string) => { toward(1); go(id); };
  const menu = nav.filter((n) => !n.id.startsWith('_')).slice(0, 7);
  return (
    <>
      <div ref={under} className={s.under} inert={!open || undefined} aria-hidden={!open || undefined}>{children}</div>
      {open ? null : (
        <>
          <div ref={veil} className={s.veil} />
          <Box ref={box} surface="card" className={s.box} aria-label={name}>
            <span className={s.flutes} aria-hidden>
              {ribs.along.flatMap((x, i) => [<i key={'t' + i} className={s.upright} style={{ left: x, top: 0, width: ribs.w, height: ribs.m }} />, <i key={'f' + i} className={s.upright} style={{ left: x, bottom: 0, width: ribs.w, height: ribs.m }} />])}
              {ribs.down.flatMap((y, i) => [<i key={'s' + i} className={s.level} style={{ top: y, left: 0, width: ribs.m, height: ribs.w }} />, <i key={'e' + i} className={s.level} style={{ top: y, right: 0, width: ribs.m, height: ribs.w }} />])}
            </span>
          <Box ref={thinEl} surface="card" className={s.thin}>
            <span className={s.brand}><AppGlyph paths={app.icon} size={26} /><span className={s.name}>{name}</span></span>
            <nav className={s.menu}>{menu.map((n) => <button key={n.id} type="button" className={s.row} onClick={() => into(n.id)}><NavIcon name={n.icon} size={18} /><span>{n.label}</span></button>)}</nav>
          </Box>
          <Box ref={dblEl} surface="card" className={s.dbl}>
            <h1 className={s.title}>{app.tagline || name}</h1>
            {app.desc ? <p className={s.desc}>{app.desc}</p> : null}
            {/* One way in to the box: the opener at its foot (and any scroll or swipe). A visitor also has the sign-in. */}
            {signIn ? <span className={s.ways}><Button variant="glass" onClick={signIn}>{say(words.landing.signIn, { app: name })}</Button></span> : null}
            <button type="button" className={s.open} aria-label={say(words.landing.enter, { app: name })} onClick={() => toward(1)}><ChevronDown size={22} /></button>
          </Box>
          </Box>
        </>
      )}
    </>
  );
};
