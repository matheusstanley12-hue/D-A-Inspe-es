import React, { useEffect, useRef, useState } from 'react';
import { Check, Edit3, RotateCcw, Trash2, X, Circle, ArrowUpRight } from 'react-feather';

type DrawTool = 'pen' | 'arrow' | 'circle';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  tool: DrawTool;
  color: string;
  width: number;
  points: Point[];
}

interface PhotoAnnotatorModalProps {
  isOpen: boolean;
  imageUrl: string;
  fileName: string;
  onCancel: () => void;
  onSave: (annotatedDataUrl: string) => void;
}

const COLORS = [
  { hex: '#ef4444', label: 'Vermelho' },
  { hex: '#facc15', label: 'Amarelo' },
  { hex: '#2563eb', label: 'Azul' },
  { hex: '#22c55e', label: 'Verde' },
  { hex: '#ffffff', label: 'Branco' },
];

const WIDTHS = [
  { val: 4, label: 'Fino' },
  { val: 7, label: 'Médio' },
  { val: 11, label: 'Grosso' },
];

function drawStrokeOnCanvas(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  if (!stroke.points.length) return;
  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.tool === 'pen') {
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    if (stroke.points.length === 1) {
      ctx.lineTo(stroke.points[0].x + 0.5, stroke.points[0].y + 0.5);
    } else {
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
    }
    ctx.stroke();
  } else if (stroke.tool === 'circle') {
    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];
    const cx = (start.x + end.x) / 2;
    const cy = (start.y + end.y) / 2;
    const rx = Math.max(4, Math.abs(end.x - start.x) / 2);
    const ry = Math.max(4, Math.abs(end.y - start.y) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (stroke.tool === 'arrow') {
    const start = stroke.points[0];
    const end = stroke.points[stroke.points.length - 1];
    const headLen = Math.max(14, stroke.width * 3);
    const angle = Math.atan2(end.y - start.y, end.x - start.x);

    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6),
      end.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6),
      end.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export const PhotoAnnotatorModal: React.FC<PhotoAnnotatorModalProps> = ({
  isOpen,
  imageUrl,
  fileName,
  onCancel,
  onSave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseImageRef = useRef<HTMLImageElement | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);

  const [tool, setTool] = useState<DrawTool>('pen');
  const [color, setColor] = useState<string>('#ef4444');
  const [strokeWidth, setStrokeWidth] = useState<number>(7);
  const [isImageReady, setIsImageReady] = useState(false);

  const toolRef = useRef(tool);
  const colorRef = useRef(color);
  const widthRef = useRef(strokeWidth);

  useEffect(() => { toolRef.current = tool; }, [tool]);
  useEffect(() => { colorRef.current = color; }, [color]);
  useEffect(() => { widthRef.current = strokeWidth; }, [strokeWidth]);

  const redrawCanvas = (list: Stroke[], draft?: Stroke | null) => {
    const canvas = canvasRef.current;
    const img = baseImageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    list.forEach(s => drawStrokeOnCanvas(ctx, s));
    if (draft) {
      drawStrokeOnCanvas(ctx, draft);
    }
  };

  useEffect(() => {
    if (!isOpen || !imageUrl) return;
    let active = true;
    strokesRef.current = [];
    activeStrokeRef.current = null;

    const img = new Image();
    img.onload = () => {
      if (!active) return;
      baseImageRef.current = img;
      const canvas = canvasRef.current;
      if (canvas) {
        const maxW = 850;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
      }
      setStrokes([]);
      setIsImageReady(true);
      redrawCanvas([]);
    };
    img.src = imageUrl;

    return () => {
      active = false;
    };
  }, [isOpen, imageUrl]);

  useEffect(() => {
    if (isImageReady) {
      redrawCanvas(strokes, activeStrokeRef.current);
    }
  }, [strokes, isImageReady]);

  // Listeners touch nativos com passive: false para evitar rolagem do Android WebView ao desenhar
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getPoint = (clientX: number, clientY: number): Point => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / Math.max(1, rect.width);
      const scaleY = canvas.height / Math.max(1, rect.height);
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    };

    const startDraw = (pt: Point) => {
      activeStrokeRef.current = {
        tool: toolRef.current,
        color: colorRef.current,
        width: widthRef.current,
        points: [pt],
      };
      redrawCanvas(strokesRef.current, activeStrokeRef.current);
    };

    const moveDraw = (pt: Point) => {
      if (!activeStrokeRef.current) return;
      if (activeStrokeRef.current.tool === 'pen') {
        activeStrokeRef.current.points.push(pt);
      } else {
        activeStrokeRef.current.points = [activeStrokeRef.current.points[0], pt];
      }
      redrawCanvas(strokesRef.current, activeStrokeRef.current);
    };

    const endDraw = () => {
      if (!activeStrokeRef.current) return;
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      const next = [...strokesRef.current, finished];
      strokesRef.current = next;
      setStrokes(next);
    };

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const t = e.touches[0] || e.changedTouches[0];
      if (t) startDraw(getPoint(t.clientX, t.clientY));
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const t = e.touches[0] || e.changedTouches[0];
      if (t) moveDraw(getPoint(t.clientX, t.clientY));
    };

    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      endDraw();
    };

    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    canvas.addEventListener('touchend', onTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', onTouchEnd, { passive: false });

    return () => {
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('touchend', onTouchEnd);
      canvas.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const getMousePoint = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getMousePoint(e);
    activeStrokeRef.current = {
      tool,
      color,
      width: strokeWidth,
      points: [pt],
    };
    redrawCanvas(strokesRef.current, activeStrokeRef.current);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    const pt = getMousePoint(e);
    if (activeStrokeRef.current.tool === 'pen') {
      activeStrokeRef.current.points.push(pt);
    } else {
      activeStrokeRef.current.points = [activeStrokeRef.current.points[0], pt];
    }
    redrawCanvas(strokesRef.current, activeStrokeRef.current);
  };

  const handleMouseUp = () => {
    if (!activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    const next = [...strokesRef.current, finished];
    strokesRef.current = next;
    setStrokes(next);
  };

  const handleUndo = () => {
    const next = strokesRef.current.slice(0, -1);
    strokesRef.current = next;
    setStrokes(next);
  };

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setStrokes([]);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      onCancel();
      return;
    }
    redrawCanvas(strokesRef.current);
    onSave(canvas.toDataURL('image/jpeg', 0.82));
  };

  return (
    <div
      data-testid="photo-annotator-modal"
      className="fixed inset-0 bg-slate-950/95 z-[90] flex flex-col animate-[fadeIn_0.18s_ease-out]"
    >
      {/* Topo */}
      <div className="bg-[#0a2e63] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0 border-b border-blue-900/50">
        <div className="min-w-0">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-blue-200 block">
            Marcação Técnica em Campo
          </span>
          <h3 className="text-sm font-black truncate">Desenhar na Foto • {fileName}</h3>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
          title="Fechar sem alterar"
        >
          <X size={16} />
        </button>
      </div>

      {/* Área do Canvas */}
      <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden bg-slate-900 select-none">
        <canvas
          ref={canvasRef}
          data-testid="photo-annotator-canvas"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{ touchAction: 'none' }}
          className="max-w-full max-h-full object-contain rounded-xl shadow-2xl border border-slate-700 cursor-crosshair bg-black"
        />
      </div>

      {/* Ferramentas de Desenho */}
      <div className="bg-slate-900 border-t border-slate-800 px-3 py-3 space-y-3 shrink-0 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        {/* Linha 1: Ferramenta + Espessura */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="annotator-tool-pen"
              onClick={() => setTool('pen')}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                tool === 'pen' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Edit3 size={12} /> Caneta
            </button>
            <button
              type="button"
              data-testid="annotator-tool-arrow"
              onClick={() => setTool('arrow')}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                tool === 'arrow' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <ArrowUpRight size={13} /> Seta
            </button>
            <button
              type="button"
              data-testid="annotator-tool-circle"
              onClick={() => setTool('circle')}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors ${
                tool === 'circle' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Circle size={12} /> Círculo
            </button>
          </div>

          <div className="flex items-center gap-1">
            {WIDTHS.map(w => (
              <button
                key={w.val}
                type="button"
                onClick={() => setStrokeWidth(w.val)}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                  strokeWidth === w.val ? 'bg-white text-slate-900' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        {/* Linha 2: Cores + Desfazer / Limpar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {COLORS.map(c => (
              <button
                key={c.hex}
                type="button"
                aria-label={c.label}
                onClick={() => setColor(c.hex)}
                className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                  color === c.hex ? 'border-white scale-115 shadow-md' : 'border-slate-600'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokes.length === 0}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} /> Desfazer
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-red-900/60 disabled:opacity-40 text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 size={12} /> Limpar
            </button>
          </div>
        </div>

        {/* Linha 3: Confirmar / Manter Original */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={onCancel}
            className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
          >
            Manter Foto Original
          </button>
          <button
            type="button"
            data-testid="btn-salvar-foto-anotada"
            onClick={handleConfirm}
            className="py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer"
          >
            <Check size={15} />
            <span>{strokes.length > 0 ? 'Salvar Desenho na Foto' : 'Confirmar Foto'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
