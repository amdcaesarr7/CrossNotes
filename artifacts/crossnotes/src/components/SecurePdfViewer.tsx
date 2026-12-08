import { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, ZoomIn, ZoomOut, Pencil, Highlighter, Undo2, Trash2, PenOff } from 'lucide-react';
import type { PDFDocumentProxy, PDFDocumentLoadingTask } from 'pdfjs-dist';

/**
 * Full-screen, canvas-only PDF viewer for protected vault files.
 *
 * Deterrents, not guarantees: a browser cannot stop a screenshot or a camera.
 * What this does instead:
 *  - no <embed>/<iframe>/file URL, no text layer, no download or print path
 *  - the viewer's name and time are drawn INTO the canvas pixels, so a
 *    screenshot carries them
 *  - the page blurs when the tab or window loses focus
 *  - copy, save, print, drag and context-menu are blocked while open
 */

interface Props {
  title: string;
  data: Uint8Array;
  watermark: string;
  onClose: () => void;
}

const BASE_WIDTH = 900;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const COLORS = ['#e11d48', '#2563eb', '#16a34a', '#111111'];

interface Stroke {
  t: 'pen' | 'hl';
  c: string;
  w: number;
  p: [number, number][];
}

function paintStrokes(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    if (stroke.p.length === 0) continue;
    ctx.globalAlpha = stroke.t === 'hl' ? 0.35 : 1;
    ctx.strokeStyle = stroke.c;
    ctx.lineWidth = stroke.w * canvas.width;
    ctx.beginPath();
    stroke.p.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * canvas.width, y * canvas.height) : ctx.lineTo(x * canvas.width, y * canvas.height)));
    if (stroke.p.length === 1) ctx.lineTo(stroke.p[0][0] * canvas.width + 0.01, stroke.p[0][1] * canvas.height);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawWatermark(ctx: CanvasRenderingContext2D, width: number, height: number, label: string) {
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#444';
  const size = Math.max(14, Math.round(width * 0.026));
  ctx.font = `600 ${size}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 6);
  const stepY = size * 5;
  const stepX = Math.max(ctx.measureText(label).width + size * 2, size * 12);
  const reach = Math.hypot(width, height);
  for (let y = -reach; y < reach; y += stepY) {
    const shift = (Math.round(y / stepY) % 2) * (stepX / 2);
    for (let x = -reach; x < reach; x += stepX) ctx.fillText(label, x + shift, y);
  }
  ctx.restore();
}

const btn: React.CSSProperties = { background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 6, borderRadius: 6, display: 'inline-flex', alignItems: 'center' };

export default function SecurePdfViewer({ title, data, watermark, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState(false);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const taskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const [zoom, setZoom] = useState(1);
  const [draw, setDraw] = useState(false);
  const [tool, setTool] = useState<'pen' | 'hl'>('pen');
  const [color, setColor] = useState(COLORS[0]);
  const [penSize, setPenSize] = useState(3);
  const [hlSize, setHlSize] = useState(5);
  const strokesRef = useRef<Record<number, Stroke[]>>({});
  const historyRef = useRef<number[]>([]);
  const liveRef = useRef<{ page: number; stroke: Stroke } | null>(null);
  const storeKey = `cn-annot:${title}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) strokesRef.current = JSON.parse(saved);
    } catch {
      /* annotations are optional */
    }
  }, [storeKey]);

  function persist() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(strokesRef.current));
    } catch {
      /* storage full or blocked */
    }
  }

  function overlayOf(page: number): HTMLCanvasElement | null {
    return containerRef.current?.querySelector<HTMLCanvasElement>(`canvas[data-overlay="${page}"]`) ?? null;
  }

  function repaint(page: number) {
    const overlay = overlayOf(page);
    if (overlay) paintStrokes(overlay, strokesRef.current[page] ?? []);
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
  }

  function onDown(event: React.PointerEvent<HTMLCanvasElement>, page: number) {
    if (!draw) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    liveRef.current = { page, stroke: { t: tool, c: color, w: tool === 'hl' ? hlSize * 0.0028 : penSize * 0.00087, p: [point(event)] } };
    strokesRef.current[page] = [...(strokesRef.current[page] ?? []), liveRef.current.stroke];
    repaint(page);
  }

  function onMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const live = liveRef.current;
    if (!live) return;
    live.stroke.p.push(point(event));
    repaint(live.page);
  }

  function onUp() {
    const live = liveRef.current;
    if (!live) return;
    historyRef.current.push(live.page);
    liveRef.current = null;
    persist();
  }

  function undo() {
    const page = historyRef.current.pop();
    if (page === undefined) return;
    strokesRef.current[page] = (strokesRef.current[page] ?? []).slice(0, -1);
    repaint(page);
    persist();
  }

  function clearAll() {
    const pages = Object.keys(strokesRef.current).map(Number);
    strokesRef.current = {};
    historyRef.current = [];
    pages.forEach(repaint);
    persist();
  }

  const changeZoom = (delta: number) =>
    setZoom((current) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((current + delta) * 100) / 100)));

  // Load the document from memory.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const task = pdfjs.getDocument({ data: data.slice() });
        taskRef.current = task;
        const doc = await task.promise;
        if (cancelled) {
          void task.destroy();
          return;
        }
        docRef.current = doc;
        setPageCount(doc.numPages);
      } catch {
        if (!cancelled) setError('This file could not be displayed.');
      }
    })();
    return () => {
      cancelled = true;
      void taskRef.current?.destroy();
      taskRef.current = null;
      docRef.current = null;
    };
  }, [data]);

  // Render pages lazily; re-runs when the zoom changes.
  useEffect(() => {
    const root = containerRef.current;
    const doc = docRef.current;
    if (!root || !doc || pageCount === 0) return;

    const baseWidth = Math.min(root.clientWidth - 16, BASE_WIDTH);
    const rendered = new Set<number>();
    const tasks = new Set<{ cancel: () => void }>();

    // Keep layout stable: resize every page box to the new zoom before drawing.
    root.querySelectorAll<HTMLElement>('[data-wrap]').forEach((box) => {
      const bw = Number(box.dataset.bw) || baseWidth;
      const bh = Number(box.dataset.bh) || baseWidth / 0.707;
      box.style.width = `${bw * zoom}px`;
      box.style.height = `${bh * zoom}px`;
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const box = entry.target as HTMLElement;
          const pageNumber = Number(box.dataset.wrap);
          if (rendered.has(pageNumber)) continue;
          rendered.add(pageNumber);
          void (async () => {
            try {
              const page = await doc.getPage(pageNumber);
              const base = page.getViewport({ scale: 1 });
              const cssWidth = baseWidth * zoom;
              const cssHeight = (cssWidth * base.height) / base.width;
              const ratio = Math.min(window.devicePixelRatio || 1, 2, 3000 / cssWidth);
              const viewport = page.getViewport({ scale: (cssWidth * ratio) / base.width });
              const canvas = box.querySelector<HTMLCanvasElement>('canvas[data-page]');
              const overlay = box.querySelector<HTMLCanvasElement>('canvas[data-overlay]');
              if (!canvas || !overlay) return;
              canvas.width = overlay.width = Math.floor(viewport.width);
              canvas.height = overlay.height = Math.floor(viewport.height);
              box.dataset.bw = String(baseWidth);
              box.dataset.bh = String((baseWidth * base.height) / base.width);
              box.style.width = `${cssWidth}px`;
              box.style.height = `${cssHeight}px`;
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              const task = page.render({ canvas, canvasContext: ctx, viewport });
              tasks.add(task);
              await task.promise;
              drawWatermark(ctx, canvas.width, canvas.height, watermark);
              paintStrokes(overlay, strokesRef.current[pageNumber] ?? []);
            } catch {
              rendered.delete(pageNumber);
            }
          })();
        }
      },
      { root, rootMargin: '600px 0px' },
    );
    root.querySelectorAll('[data-wrap]').forEach((box) => observer.observe(box));
    return () => {
      observer.disconnect();
      tasks.forEach((task) => task.cancel());
    };
  }, [pageCount, watermark, zoom]);

  // Leak deterrents while the viewer is open.
  useEffect(() => {
    const block = (event: Event) => event.preventDefault();
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        onClose();
        return;
      }
      if (!event.ctrlKey && !event.metaKey && (key === '+' || key === '=')) changeZoom(0.25);
      if (!event.ctrlKey && !event.metaKey && key === '-') changeZoom(-0.25);
      if ((event.ctrlKey || event.metaKey) && ['s', 'p', 'c', 'a', 'u'].includes(key)) event.preventDefault();
      if (key === 'printscreen') {
        event.preventDefault();
        void navigator.clipboard?.writeText('').catch(() => {});
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      changeZoom(event.deltaY < 0 ? 0.1 : -0.1);
    };
    const onVisibility = () => setHidden(document.visibilityState !== 'visible');
    const onBlur = () => setHidden(true);
    const onFocus = () => setHidden(document.visibilityState !== 'visible');

    document.addEventListener('contextmenu', block);
    document.addEventListener('copy', block);
    document.addEventListener('cut', block);
    document.addEventListener('dragstart', block);
    document.addEventListener('keydown', onKey);
    document.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('contextmenu', block);
      document.removeEventListener('copy', block);
      document.removeEventListener('cut', block);
      document.removeEventListener('dragstart', block);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.body.style.overflow = previousOverflow;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  return (
    <div
      className="secure-pdf-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        background: '#1b1b1f',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      <style>{'@media print { .secure-pdf-viewer { display: none !important; } }'}</style>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '8px 14px',
          background: '#26262c',
          color: '#f2f2f4',
        }}
      >
        <ShieldCheck size={18} aria-hidden="true" />
        <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </span>
        {pageCount > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
            <button type="button" style={btn} onClick={() => changeZoom(-0.25)} aria-label="Zoom out"><ZoomOut size={18} /></button>
            <button type="button" style={{ ...btn, fontSize: 12, minWidth: 44 }} onClick={() => setZoom(1)} aria-label="Reset zoom">{Math.round(zoom * 100)}%</button>
            <button type="button" style={btn} onClick={() => changeZoom(0.25)} aria-label="Zoom in"><ZoomIn size={18} /></button>
            <span style={{ width: 8 }} />
            <button type="button" style={{ ...btn, background: draw ? '#4f46e5' : 'transparent' }} onClick={() => setDraw((v) => !v)} aria-label={draw ? 'Stop drawing' : 'Draw'}>
              {draw ? <Pencil size={18} /> : <PenOff size={18} />}
            </button>
            {draw && (
              <>
                <button type="button" style={{ ...btn, background: tool === 'hl' ? '#4f46e5' : 'transparent' }} onClick={() => setTool(tool === 'pen' ? 'hl' : 'pen')} aria-label="Toggle highlighter"><Highlighter size={18} /></button>
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => setColor(c)} style={{ width: 20, height: 20, borderRadius: 10, background: c, border: color === c ? '2px solid #fff' : '2px solid transparent', cursor: 'pointer' }} />
                ))}
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={tool === 'hl' ? hlSize : penSize}
                  onChange={(event) => (tool === 'hl' ? setHlSize : setPenSize)(Number(event.target.value))}
                  aria-label={tool === 'hl' ? 'Highlighter size' : 'Pen size'}
                  style={{ width: 70 }}
                />
                <button type="button" style={btn} onClick={undo} aria-label="Undo"><Undo2 size={18} /></button>
                <button type="button" style={btn} onClick={clearAll} aria-label="Clear drawings"><Trash2 size={18} /></button>
              </>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close viewer"
          style={{ background: 'transparent', border: 0, color: 'inherit', cursor: 'pointer', padding: 6 }}
        >
          <X size={20} />
        </button>
      </header>

      <div
        ref={containerRef}
        style={{
          flex: 1,
          overflow: 'auto',
          padding: '12px 8px 40px',
          filter: hidden ? 'blur(26px)' : 'none',
          transition: 'filter 0.12s',
          pointerEvents: hidden ? 'none' : 'auto',
        }}
      >
        {error && <p style={{ color: '#f2f2f4', textAlign: 'center', padding: 24 }}>{error}</p>}
        {!error && pageCount === 0 && <p style={{ color: '#b8b8c0', textAlign: 'center', padding: 24 }}>Opening securely...</p>}
        <div style={{ width: 'fit-content', minWidth: '100%' }}>
          {Array.from({ length: pageCount }, (_, index) => (
            <div
              key={index}
              data-wrap={index + 1}
              style={{ position: 'relative', margin: '0 auto 12px', width: `${BASE_WIDTH * zoom}px`, height: `${(BASE_WIDTH / 0.707) * zoom}px`, background: '#fff' }}
            >
              <canvas data-page={index + 1} draggable={false} onContextMenu={(event) => event.preventDefault()} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
              <canvas
                data-overlay={index + 1}
                draggable={false}
                onPointerDown={(event) => onDown(event, index + 1)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: draw ? 'auto' : 'none', touchAction: draw ? 'none' : 'auto', cursor: draw ? 'crosshair' : 'default' }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
