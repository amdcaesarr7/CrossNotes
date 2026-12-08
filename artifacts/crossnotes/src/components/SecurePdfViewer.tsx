import { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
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

const MAX_RENDER_WIDTH = 1400;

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

export default function SecurePdfViewer({ title, data, watermark, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState(false);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const taskRef = useRef<PDFDocumentLoadingTask | null>(null);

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

  // Render pages lazily as they approach the viewport.
  useEffect(() => {
    const root = containerRef.current;
    const doc = docRef.current;
    if (!root || !doc || pageCount === 0) return;

    const rendered = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const canvas = entry.target as HTMLCanvasElement;
          const pageNumber = Number(canvas.dataset.page);
          if (rendered.has(pageNumber)) continue;
          rendered.add(pageNumber);
          void (async () => {
            try {
              const page = await doc.getPage(pageNumber);
              const base = page.getViewport({ scale: 1 });
              const cssWidth = Math.min(root.clientWidth, MAX_RENDER_WIDTH);
              const ratio = Math.min(window.devicePixelRatio || 1, 2);
              const scale = (cssWidth / base.width) * ratio;
              const viewport = page.getViewport({ scale });
              canvas.width = Math.floor(viewport.width);
              canvas.height = Math.floor(viewport.height);
              canvas.style.width = `${Math.floor(viewport.width / ratio)}px`;
              canvas.style.height = `${Math.floor(viewport.height / ratio)}px`;
              canvas.style.aspectRatio = '';
              const ctx = canvas.getContext('2d');
              if (!ctx) return;
              await page.render({ canvas, canvasContext: ctx, viewport }).promise;
              drawWatermark(ctx, canvas.width, canvas.height, watermark);
            } catch {
              rendered.delete(pageNumber);
            }
          })();
        }
      },
      { root, rootMargin: '600px 0px' },
    );
    root.querySelectorAll('canvas').forEach((canvas) => observer.observe(canvas));
    return () => observer.disconnect();
  }, [pageCount, watermark]);

  // Leak deterrents while the viewer is open.
  useEffect(() => {
    const block = (event: Event) => event.preventDefault();
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        onClose();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && ['s', 'p', 'c', 'a', 'u'].includes(key)) event.preventDefault();
      if (key === 'printscreen') {
        event.preventDefault();
        void navigator.clipboard?.writeText('').catch(() => {});
      }
    };
    const onVisibility = () => setHidden(document.visibilityState !== 'visible');
    const onBlur = () => setHidden(true);
    const onFocus = () => setHidden(document.visibilityState !== 'visible');

    document.addEventListener('contextmenu', block);
    document.addEventListener('copy', block);
    document.addEventListener('cut', block);
    document.addEventListener('dragstart', block);
    document.addEventListener('keydown', onKey);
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
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.body.style.overflow = previousOverflow;
    };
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
          padding: '10px 14px',
          background: '#26262c',
          color: '#f2f2f4',
        }}
      >
        <ShieldCheck size={18} aria-hidden="true" />
        <span style={{ flex: 1, minWidth: 0, fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {title}
        </span>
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
          overflowY: 'auto',
          padding: '12px 0 40px',
          filter: hidden ? 'blur(26px)' : 'none',
          transition: 'filter 0.12s',
          pointerEvents: hidden ? 'none' : 'auto',
        }}
      >
        {error && <p style={{ color: '#f2f2f4', textAlign: 'center', padding: 24 }}>{error}</p>}
        {!error && pageCount === 0 && <p style={{ color: '#b8b8c0', textAlign: 'center', padding: 24 }}>Opening securely...</p>}
        {Array.from({ length: pageCount }, (_, index) => (
          <canvas
            key={index}
            data-page={index + 1}
            onContextMenu={(event) => event.preventDefault()}
            draggable={false}
            style={{ display: 'block', margin: '0 auto 12px', background: '#fff', width: '100%', maxWidth: MAX_RENDER_WIDTH, aspectRatio: '0.707' }}
          />
        ))}
      </div>
    </div>
  );
}
