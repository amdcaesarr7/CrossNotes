import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { toast } from 'sonner';
import AppHeader from '@/components/AppHeader';
import BottomNav from '@/components/BottomNav';
import MewMascot from '@/components/MewMascot';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { awardCapped } from '@/hooks/useGameXp';
import { ITEMS, PAGES, type Item, type LL } from '@/data/mapItems';
import '../crossnotes.css';
import './maplab.css';

type Geo = { w: number; h: number; x0: number; y1: number; cs: number; k: number; outline: string; states: { n: string; d: string }[] };
type Mode = 'learn' | 'practice' | 'exam' | 'diagrams';
const PAPERS = [...new Set(ITEMS.flatMap((i) => i.papers ?? []))];
const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);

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

export default function MapLab() {
  const { isDark } = useTheme();
  const uid = useAuth().user?.uid;
  const [mode, setMode] = useState<Mode>('practice');
  const [country, setCountry] = useState<'india' | 'brazil'>('india');
  const [geo, setGeo] = useState<Geo | null>(null);
  const [failed, setFailed] = useState(false);
  const [queue, setQueue] = useState<Item[]>([]);
  const [done, setDone] = useState<{ item: Item; ok: boolean }[]>([]);
  const [paper, setPaper] = useState(PAPERS[0]);
  const [zoom, setZoom] = useState(1);
  const [say, setSay] = useState('Chalo, map pe nishana lagao!');
  const svg = useRef<SVGSVGElement>(null);

  const start = () => {
    setDone([]);
    if (mode === 'exam') {
      const set = ITEMS.filter((i) => i.papers?.includes(paper));
      setCountry(set[0].c);
      setQueue(set);
    } else {
      const all = ITEMS.filter((i) => i.c === country);
      setQueue(mode === 'practice' ? shuffle(all) : all);
    }
  };
  useEffect(start, [mode, paper, mode === 'exam' ? '' : country]);
  useEffect(() => {
    setGeo(null); setFailed(false);
    let live = true;
    fetch(`${import.meta.env.BASE_URL}data/map/${country}.json`)
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((g) => live && setGeo(g)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [country]);

  const xy = ([lon, lat]: LL) => [(lon - geo!.x0) * geo!.cs * geo!.k, (geo!.y1 - lat) * geo!.k];
  const target = mode === 'exam' ? queue.find((i) => !done.some((d) => d.item.id === i.id)) : queue[0];
  const score = done.filter((d) => d.ok).length;
  const over = mode === 'exam' && (done.length >= 4 || !target);

  function next(item: Item, ok: boolean) {
    setDone((d) => [...d, { item, ok }]);
    if (mode === 'practice') setQueue((q) => (ok ? q.slice(1) : [...q.slice(1), item]));
  }
  function tap(e: MouseEvent<SVGSVGElement>) {
    if (!geo || !target || over || mode === 'learn') return;
    const m = svg.current?.getScreenCTM();
    if (!m) return;
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const p = [q.x, q.y];
    const tol = Math.max(14, 22 / m.a);
    const state = (e.target as SVGElement).dataset.n;
    const ok = target.t === 's' ? !!state && target.states.includes(state)
      : target.t === 'p' ? Math.hypot(p[0] - xy(target.at)[0], p[1] - xy(target.at)[1]) <= tol
      : target.t === 'l' ? near(p, target.pts.map(xy)) <= tol
      : inside(p, target.poly.map(xy));
    setSay(ok ? 'Waah! Ekdum sahi jagah.' : 'Arre nahi yaar, woh nahi hai. Dhyan se!');
    next(target, ok);
    if (ok && uid) awardCapped(uid, 'mapXp', target.id, 2, 100).then((n) => n && toast.success(`+${n} XP`))
      .catch(() => toast.error('XP could not be saved'));
  }

  const draw = (i: Item, cls: string) => {
    if (i.t === 's') return geo!.states.filter((s) => i.states.includes(s.n)).map((s) => <path key={i.id + s.n} d={s.d} className={cls} />);
    if (i.t === 'p') { const [x, y] = xy(i.at); return <circle key={i.id} cx={x} cy={y} r={9} className={cls} />; }
    const d = 'M' + (i.t === 'l' ? i.pts : i.poly).map((v) => xy(v).join(',')).join('L');
    return <path key={i.id} d={i.t === 'r' ? d + 'Z' : d} className={i.t === 'l' ? cls + ' line' : cls} />;
  };
  const shown = mode === 'learn' ? (target ? [target] : []) : (mode === 'practice' ? done.slice(-1) : done).map((d) => d.item);

  return (
    <div className={`cn-body ${isDark ? 'dark-mode' : ''}`}>
      <AppHeader />
      <main className="page-content maplab">
        <h1>Map Lab</h1>
        <div className="ml-row">
          {(['learn', 'practice', 'exam', 'diagrams'] as Mode[]).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m[0].toUpperCase() + m.slice(1)}</button>))}
        </div>
        {mode === 'diagrams' ? PAGES.map((p) => (
          <img key={p} loading="lazy" src={`${import.meta.env.BASE_URL}data/map/pages/${p}.jpg`} alt={`Geography textbook, PDF page ${p}`} />
        )) : (<>
          <div className="ml-row">
            {mode === 'exam' ? (
              <select value={paper} onChange={(e) => setPaper(e.target.value)} aria-label="Board paper">
                {PAPERS.map((p) => <option key={p}>{p}</option>)}</select>
            ) : (['india', 'brazil'] as const).map((c) => (
              <button key={c} aria-pressed={country === c} onClick={() => setCountry(c)}>{c === 'india' ? 'India' : 'Brazil'}</button>))}
            <button onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label="Zoom out">-</button>
            <button onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label="Zoom in">+</button>
            <button onClick={start}>Restart</button>
          </div>
          <div className="ml-mew"><MewMascot size="sm" mood={done.length && !done[done.length - 1].ok ? 'judgy' : 'cheery'} /><p>{say}</p></div>
          <p className="ml-ask" aria-live="polite">
            {over ? `Score: ${score} / 4` : mode === 'learn' ? 'Choose a name below' : target ? `Mark: ${target.n.replace(/ \(.*\)/, '')}` : `Finished. ${score} correct.`}
          </p>
          {mode === 'exam' && !over && target && <button onClick={() => setQueue((q) => [...q.filter((i) => i.id !== target.id), target])}>Skip this one</button>}
          {failed && <p role="alert">The map did not load. Check your connection and reopen this page.</p>}
          {geo && (
            <div className="ml-scroll">
              <svg ref={svg} viewBox={`-10 -10 ${geo.w + 20} ${geo.h + 20}`} style={{ width: `${zoom * 100}%`, height: `${zoom * 68}vh` }} onClick={tap} role="img" aria-label={`Outline map of ${country}`}>
                <path d={geo.outline} className="outline" />
                {geo.states.map((s) => <path key={s.n} d={s.d} data-n={s.n} className="state" />)}
                <g pointerEvents="none">{shown.map((i) => draw(i, 'mark'))}</g>
              </svg>
            </div>)}
          {mode === 'learn' ? (
            <div className="ml-row">{queue.map((i) => (
              <button key={i.id} aria-pressed={target?.id === i.id} onClick={() => setQueue((q) => [i, ...q.filter((x) => x.id !== i.id)])}>{i.n}</button>))}</div>
          ) : (
            <ol>{done.map((d, n) => <li key={n}>{d.item.n}: {d.ok ? 'correct' : 'wrong, correct place now shown'}</li>)}</ol>
          )}
        </>)}
      </main>
      <BottomNav />
    </div>
  );
}
