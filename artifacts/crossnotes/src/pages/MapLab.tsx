import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link } from 'wouter';
import AppHeader from '@/components/AppHeader';
import LoginPrompt from '@/components/LoginPrompt';
import MewMascot from '@/components/MewMascot';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { awardCapped } from '@/hooks/useGameXp';
import { sfx } from '@/lib/mapSfx';
import { ITEMS, PAGES, type Item, type LL } from '@/data/mapItems';
import '../crossnotes.css';
import './maplab.css';

type Geo = { w: number; h: number; x0: number; y1: number; cs: number; k: number; outline: string; states: { n: string; d: string }[] };
type Level = { id: string; title: string; items: Item[]; exam?: boolean };
type Run = { level: Level; queue: Item[]; good: number; bad: number; hearts: number; combo: number; tries: number; hint: boolean; answer: null | { ok: boolean }; over: boolean };
const PAPERS = [...new Set(ITEMS.flatMap((i) => i.papers ?? []))];
const LEVELS = (c: 'india' | 'brazil'): Level[] => {
  const all = ITEMS.filter((i) => i.c === c);
  return Array.from({ length: Math.ceil(all.length / 6) }, (_, n) => ({ id: c + n, title: `Level ${n + 1}`, items: all.slice(n * 6, n * 6 + 6) }));
};
const BOSS: Level[] = PAPERS.map((p) => ({ id: p, title: p, items: ITEMS.filter((i) => i.papers?.includes(p)), exam: true }));
const load = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem('maplab-stars') || '{}'); } catch { return {}; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* optional */ } };
const starsFor = (r: Run) => (r.level.exam ? Math.max(0, r.good - 1) : r.hearts === 0 ? 0 : Math.max(1, 3 - r.bad));

function near(p: number[], line: number[][]) {
  return Math.min(...line.slice(1).map((b, i) => {
    const a = line[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }));
}
function inside(p: number[], poly: number[][]) {
  return poly.reduce((hit, a, i) => {
    const b = poly[(i + 1) % poly.length];
    return (a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0] ? !hit : hit;
  }, false);
}

function MapLabGame() {
  const { isDark } = useTheme();
  const uid = useAuth().user?.uid;
  const [tab, setTab] = useState<'india' | 'brazil' | 'boss'>('india');
  const [run, setRun] = useState<Run | null>(null);
  const [page, setPage] = useState<number | null>(null);
  const [stars, setStars] = useState(load);
  const [geo, setGeo] = useState<Geo | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem('maplab-muted') === 'true'; } catch { return false; } });
  const svg = useRef<SVGSVGElement>(null);
  const target = run?.queue[0];
  const country = run?.level.items[0].c;

  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, []);
  useEffect(() => {
    setGeo(null); setFailed(false);
    if (!country) return;
    let live = true;
    fetch(`${import.meta.env.BASE_URL}data/map/${country}.json`)
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((g) => live && setGeo(g)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [country]);

  const xy = ([lon, lat]: LL) => [(lon - geo!.x0) * geo!.cs * geo!.k, (geo!.y1 - lat) * geo!.k];
  const start = (level: Level) => {
    sfx('tap', muted); setZoom(1);
    setRun({ level, queue: [...level.items], good: 0, bad: 0, hearts: 3, combo: 0, tries: 0, hint: false, answer: null, over: false });
  };

  function tap(e: MouseEvent<SVGSVGElement>) {
    if (!geo || !run || !target || run.answer) return;
    const m = svg.current?.getScreenCTM();
    if (!m) return;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const p = [q.x, q.y], tol = Math.max(14, 22 / m.a), state = (e.target as SVGElement).dataset.n;
    const ok = target.t === 's' ? !!state && target.states.includes(state)
      : target.t === 'p' ? Math.hypot(p[0] - xy(target.at)[0], p[1] - xy(target.at)[1]) <= tol
      : target.t === 'l' ? near(p, target.pts.map(xy)) <= tol
      : inside(p, target.poly.map(xy));
    sfx(ok ? 'ok' : 'bad', muted);
    const clean = ok && !run.hint;
    setRun({ ...run, answer: { ok }, tries: run.tries + 1, good: run.good + (ok ? 1 : 0),
      bad: run.bad + (clean ? 0 : 1), combo: clean ? run.combo + 1 : 0,
      hearts: ok || run.level.exam ? run.hearts : run.hearts - 1 });
    if (clean && uid) awardCapped(uid, 'mapXp', target.id, 2, 100).catch(() => {});
  }
  function proceed() {
    if (!run || !target) return;
    const rest = run.queue.slice(1);
    const queue = !run.answer?.ok && !run.level.exam ? [...rest, target] : rest;
    const over = run.level.exam ? run.tries >= 4 || !queue.length : run.hearts === 0 || !queue.length;
    if (over) {
      const s = starsFor(run);
      sfx(s ? 'win' : 'lose', muted);
      const next = { ...stars, [run.level.id]: Math.max(s, stars[run.level.id] ?? 0) };
      setStars(next); save('maplab-stars', next);
    } else sfx('tap', muted);
    setRun({ ...run, queue, over, answer: null, hint: false });
  }

  const draw = (i: Item, cls: string) => {
    if (i.t === 's') return geo!.states.filter((s) => i.states.includes(s.n)).map((s) => <path key={i.id + s.n} d={s.d} className={cls} />);
    if (i.t === 'p') { const [x, y] = xy(i.at); return <circle key={i.id} cx={x} cy={y} r={11} className={cls} />; }
    const d = 'M' + (i.t === 'l' ? i.pts : i.poly).map((v) => xy(v).join(',')).join('L');
    return <path key={i.id} d={i.t === 'r' ? d + 'Z' : d} className={i.t === 'l' ? cls + ' line' : cls} />;
  };
  const sound = () => { setMuted(!muted); save('maplab-muted', !muted); };
  const total = Object.values(stars).reduce((a, b) => a + b, 0);
  const list = tab === 'boss' ? BOSS : LEVELS(tab);
  const party = (n: number) => <div className="gm-confetti" aria-hidden="true">{Array.from({ length: n }, (_, i) => (
    <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.07}s`, background: `hsl(${(i * 47) % 360} 90% 55%)` }} />))}</div>;

  let view;
  if (page !== null) view = (<>
    <header><button onClick={() => setPage(null)} aria-label="Close book">X</button><b>Diagram {page + 1} of {PAGES.length}</b><span /></header>
    <div className="gm-book"><img src={`${import.meta.env.BASE_URL}data/map/pages/${PAGES[page]}.jpg?v=2`} alt={`Textbook PDF page ${PAGES[page]}`}
      onClick={(e) => e.currentTarget.classList.toggle('big')} /></div>
    <footer><button disabled={page === 0} onClick={() => setPage(page - 1)}>Back</button>
      <button className="gm-go" disabled={page === PAGES.length - 1} onClick={() => setPage(page + 1)}>Next</button></footer>
  </>);
  else if (!run) view = (<>
    <header><Link href="/" className="gm-x" aria-label="Exit game">X</Link><b className="gm-stars">{'\u2605'} {total}</b>
      <button onClick={sound} aria-pressed={!muted}>{muted ? 'Sound off' : 'Sound on'}</button></header>
    <div className="gm-hero"><MewMascot size="md" mood="cheery" /><p className="gm-bubble">Chalo champion! Ek level jeeto, stars le jao.</p></div>
    <nav>{(['india', 'brazil', 'boss'] as const).map((t) => (
      <button key={t} aria-pressed={tab === t} onClick={() => { sfx('tap', muted); setTab(t); }}>{t === 'boss' ? 'Board boss' : t === 'india' ? 'India' : 'Brazil'}</button>))}</nav>
    <div className="gm-levels">{list.map((l) => (
      <button key={l.id} className={stars[l.id] ? 'won' : ''} onClick={() => start(l)}>
        <b>{l.title}</b><span className="gm-stars">{[1, 2, 3].map((n) => <em key={n} className={n <= (stars[l.id] ?? 0) ? 'on' : ''}>{'\u2605'}</em>)}</span></button>))}</div>
    <footer><button className="gm-go" onClick={() => setPage(0)}>Diagram book</button></footer>
  </>);
  else if (run.over) {
    const s = starsFor(run);
    view = (<>
      {s > 0 && party(60)}
      <div className="gm-end">
        <MewMascot size="lg" mood={s ? 'cheery' : 'judgy'} />
        <h1>{run.level.exam ? `${run.good} / 4` : s ? 'Level clear!' : 'Out of hearts'}</h1>
        <div className="gm-big">{[1, 2, 3].map((n) => <em key={n} className={n <= s ? 'on' : ''}>{'\u2605'}</em>)}</div>
        <p>{s === 3 ? 'Kya baat hai! Full marks energy.' : s ? 'Accha kiya. Ab teen stars lao.' : 'Koi nahi yaar, phir se try karo.'}</p>
      </div>
      <footer><button onClick={() => setRun(null)}>Levels</button><button className="gm-go" onClick={() => start(run.level)}>Play again</button></footer>
    </>);
  } else view = (<>
    {run.answer?.ok && run.combo >= 3 && party(24)}
    <header><button onClick={() => setRun(null)} aria-label="Quit level">X</button>
      <div className="gm-bar"><i style={{ width: `${(100 * (run.level.exam ? run.tries : run.good)) / (run.level.exam ? 4 : run.level.items.length)}%` }} /></div>
      {!run.level.exam && <b className="gm-hearts" key={run.hearts}>{'\u2665'} {run.hearts}</b>}</header>
    <div className="gm-ask">
      <MewMascot size="sm" mood={run.answer && !run.answer.ok ? 'judgy' : 'cheery'} />
      <p className="gm-bubble" aria-live="polite"><small>{run.combo >= 2 ? `${run.combo} in a row!` : 'Tap on the map'}</small>{target?.n.replace(/ \(.*\)/, '')}</p>
    </div>
    <div className={`gm-map ${run.level.exam ? 'plain' : ''}`}>
      {failed && <p role="alert">Map did not load. Check your connection and retry.</p>}
      {geo && <div className="gm-pan"><svg ref={svg} viewBox={`-10 -10 ${geo.w + 20} ${geo.h + 20}`} style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }} onClick={tap} role="img" aria-label="Outline map">
        <path d={geo.outline} className="land" />
        {geo.states.map((s, n) => <path key={s.n} d={s.d} data-n={s.n} className={`state c${n % 5}`} />)}
        <g pointerEvents="none">{target && (run.answer || run.hint) && draw(target, run.answer ? 'mark' : 'mark hint')}</g>
      </svg></div>}
      <div className="gm-zoom"><button onClick={() => setZoom(Math.min(4, zoom + 0.75))} aria-label="Zoom in">+</button>
        <button onClick={() => setZoom(Math.max(1, zoom - 0.75))} aria-label="Zoom out">-</button></div>
    </div>
    {run.answer ? (
      <footer className={run.answer.ok ? 'good' : 'bad'}><p><b>{run.answer.ok ? 'Sahi jawab!' : 'Correct place is shown'}</b>{target?.n}</p>
        <button className="gm-go" onClick={proceed}>Continue</button></footer>
    ) : (
      <footer>{run.level.exam
        ? <button onClick={() => setRun({ ...run, queue: [...run.queue.slice(1), run.queue[0]] })}>Skip</button>
        : <button disabled={run.hint} onClick={() => setRun({ ...run, hint: true })}>Show me</button>}</footer>
    )}
  </>);

  return <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}><main className="gm">{view}</main></div>;
}

export default function MapLab() {
  const { user, loading } = useAuth();
  const { isDark } = useTheme();
  if (loading) return null;
  if (user) return <MapLabGame />;
  return (
    <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
      <AppHeader backHref="/" backLabel="Back" />
      <main className="immersive-content">
        <LoginPrompt title="Log in to play" message="The map game needs an account to work." />
      </main>
    </div>
  );
}
