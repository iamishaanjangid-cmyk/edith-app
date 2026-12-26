import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw, X } from 'lucide-react';
import { captureScreenFrame } from '@/lib/screen';
import type { Attachment } from '@/lib/chat';

interface CircleToSearchProps {
  open: boolean;
  onClose: () => void;
  onSearch: (prompt: string, attachment: Attachment) => void;
}

export default function CircleToSearch({ open, onClose, onSearch }: CircleToSearchProps) {
  const [frameUrl, setFrameUrl] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retaking, setRetaking] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<ImageData | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const lastRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef<string | null>(null);

  const loadFrame = useCallback(async (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;
      const maxW = container.clientWidth;
      const maxH = container.clientHeight;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      baseRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
      setFrameUrl(url);
      setRetaking(false);
      setError(null);
    };
    img.onerror = () => setError('Could not load the captured image.');
    img.src = url;
  }, []);

  const startCapture = useCallback(async () => {
    setError(null);
    try {
      const file = await captureScreenFrame();
      await loadFrame(file);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        onClose();
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not capture the screen.');
    }
  }, [loadFrame, onClose]);

  useEffect(() => {
    if (open) startCapture();
  }, [open, startCapture]);

  useEffect(() => {
    if (!frameUrl) return;
    const prev = frameRef.current;
    frameRef.current = frameUrl;
    return () => {
      if (prev) URL.revokeObjectURL(prev);
    };
  }, [frameUrl]);

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      // Re-render the overlay cleanly if the window changes.
      if (baseRef.current && canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.putImageData(baseRef.current, 0, 0);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  if (!open) return null;

  function pointFromEvent(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function drawOverlay(from: { x: number; y: number }, to: { x: number; y: number }) {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !baseRef.current) return;
    ctx.putImageData(baseRef.current, 0, 0);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(52, 211, 153, 0.8)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.ellipse(
      (from.x + to.x) / 2,
      (from.y + to.y) / 2,
      Math.abs(to.x - from.x) / 2,
      Math.abs(to.y - from.y) / 2,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!baseRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrawing(true);
    const p = pointFromEvent(e);
    startRef.current = p;
    lastRef.current = p;
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing || !startRef.current) return;
    const p = pointFromEvent(e);
    lastRef.current = p;
    drawOverlay(startRef.current, p);
  }

  async function onPointerUp() {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    const s = startRef.current;
    const l = lastRef.current;
    if (!canvas || !s || !l) return;

    const pad = 24;
    const minX = Math.max(0, Math.floor(Math.min(s.x, l.x) - pad));
    const minY = Math.max(0, Math.floor(Math.min(s.y, l.y) - pad));
    const maxX = Math.min(canvas.width, Math.ceil(Math.max(s.x, l.x) + pad));
    const maxY = Math.min(canvas.height, Math.ceil(Math.max(s.y, l.y) + pad));
    const w = maxX - minX;
    const h = maxY - minY;

    if (w < 12 || h < 12) {
      setError('Draw a circle around something on the screenshot.');
      const ctx = canvas.getContext('2d');
      if (ctx && baseRef.current) ctx.putImageData(baseRef.current, 0, 0);
      return;
    }

    const crop = document.createElement('canvas');
    crop.width = w;
    crop.height = h;
    crop.getContext('2d')!.drawImage(canvas, minX, minY, w, h, 0, 0, w, h);
    const dataUrl = crop.toDataURL('image/png');

    onSearch(
      'This is a cropped part of my screen that I circled. Tell me what it is and anything useful about it.',
      { name: 'circle-selection.png', mime: 'image/png', data: dataUrl.slice(dataUrl.indexOf(',') + 1) }
    );
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#050807]/95 backdrop-blur">
      <div className="flex items-center gap-3 border-b border-emerald-900/60 px-4 py-3">
        <span className="text-sm font-medium tracking-wide text-emerald-100">
          Circle to search
        </span>
        <span className="hidden text-xs text-emerald-200/50 sm:inline">
          Draw around anything on your screen to ask E.D.I.T.H about it
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button
            aria-label="Retake screenshot"
            onClick={() => {
              setRetaking(true);
              setFrameUrl(null);
              startCapture();
            }}
            disabled={retaking}
            className="rounded-lg p-2 text-emerald-300 transition hover:bg-emerald-950/70 disabled:opacity-40"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
          <button
            aria-label="Close circle to search"
            onClick={onClose}
            className="rounded-lg p-2 text-emerald-300 transition hover:bg-emerald-950/70"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative flex flex-1 items-center justify-center overflow-hidden p-4"
      >
        {!frameUrl && !error && (
          <div className="flex flex-col items-center gap-3 text-emerald-200/60">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
            <p className="text-sm">Choose what to share in the screen picker...</p>
          </div>
        )}
        {error && (
          <div className="absolute bottom-6 z-10 max-w-md rounded-lg border border-amber-900/70 bg-amber-950/40 px-4 py-2.5 text-sm text-amber-300">
            {error}
          </div>
        )}
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className={`max-h-full max-w-full rounded-lg border border-emerald-900/60 ${
            frameUrl ? 'cursor-crosshair' : 'hidden'
          }`}
          style={{ touchAction: 'none' }}
        />
      </div>

      {frameUrl && (
        <p className="pb-4 text-center text-xs text-emerald-200/40">
          Draw an ellipse around the part you want to ask about
        </p>
      )}
    </div>
  );
}
