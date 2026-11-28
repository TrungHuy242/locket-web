// Freehand Doodle Brush overlay on Camera photo preview (multi-color, 3 sizes, neon glow, undo, bake to 1020x1020 canvas).
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../lib/icons.jsx';

const COLORS = [
  '#ffffff',
  '#ffc629',
  '#ff5ca8',
  '#ff453a',
  '#38bdf8',
  '#34d399',
  '#a78bfa',
  '#111113',
];

const SIZES = [
  { id: 'sm', label: 'Mảnh', r: 0.008 },
  { id: 'md', label: 'Vừa', r: 0.016 },
  { id: 'lg', label: 'Đậm', r: 0.03 },
];

export function drawStrokesOnCanvas(ctx, size, strokes) {
  if (!ctx || !strokes?.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const st of strokes) {
    if (!st.pts?.length) continue;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = Math.max(2, st.size * size);
    if (st.neon) {
      ctx.shadowColor = st.color;
      ctx.shadowBlur = Math.max(8, st.size * size * 1.8);
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.beginPath();
    const p0 = st.pts[0];
    ctx.moveTo(p0.x * size, p0.y * size);
    if (st.pts.length === 1) {
      ctx.lineTo(p0.x * size + 0.5, p0.y * size + 0.5);
    } else {
      for (let i = 1; i < st.pts.length; i += 1) {
        const prev = st.pts[i - 1];
        const cur = st.pts[i];
        const mx = ((prev.x + cur.x) / 2) * size;
        const my = ((prev.y + cur.y) / 2) * size;
        ctx.quadraticCurveTo(prev.x * size, prev.y * size, mx, my);
      }
      const last = st.pts[st.pts.length - 1];
      ctx.lineTo(last.x * size, last.y * size);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function DoodleOverlay({ active, onCancel, onApply }) {
  const canvasRef = useRef(null);
  const [strokes, setStrokes] = useState([]);
  const [color, setColor] = useState('#ffc629');
  const [size, setSize] = useState(SIZES[1].r);
  const [neon, setNeon] = useState(false);
  const drawingRef = useRef(null);

  useEffect(() => {
    if (!active) return;
    const cnv = canvasRef.current;
    if (!cnv) return;
    const rect = cnv.getBoundingClientRect();
    const side = Math.max(300, Math.round((rect.width || 360) * Math.min(2, window.devicePixelRatio || 1)));
    if (cnv.width !== side || cnv.height !== side) {
      cnv.width = side;
      cnv.height = side;
    }
    const ctx = cnv.getContext('2d');
    ctx.clearRect(0, 0, cnv.width, cnv.height);
    drawStrokesOnCanvas(ctx, cnv.width, strokes);
  }, [active, strokes]);

  if (!active) return null;

  const pointFrom = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = pointFrom(e);
    const stroke = { color, size, neon, pts: [pt] };
    drawingRef.current = stroke;
    setStrokes((prev) => [...prev, stroke]);
  };

  const onMove = (e) => {
    const cur = drawingRef.current;
    if (!cur) return;
    e.stopPropagation();
    const pt = pointFrom(e);
    const last = cur.pts[cur.pts.length - 1];
    if (Math.hypot(pt.x - last.x, pt.y - last.y) < 0.004) return;
    cur.pts = [...cur.pts, pt];
    setStrokes((prev) => [...prev.slice(0, -1), { ...cur }]);
  };

  const onUp = (e) => {
    if (!drawingRef.current) return;
    e.stopPropagation();
    drawingRef.current = null;
  };

  const undo = () => setStrokes((prev) => prev.slice(0, -1));
  const clearAll = () => setStrokes([]);

  return (
    <div className="doodle-layer" onPointerUp={(e) => e.stopPropagation()}>
      <canvas
        ref={canvasRef}
        className="doodle-canvas"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      />

      <div className="doodle-top">
        <button type="button" className="doodle-pill" onClick={onCancel}>Hủy</button>
        <div className="doodle-top-mid">
          <button type="button" className="doodle-ic" aria-label="Hoàn tác" disabled={!strokes.length} onClick={undo}>
            <Icon name="undo" />
          </button>
          <button type="button" className="doodle-ic" aria-label="Xóa hết" disabled={!strokes.length} onClick={clearAll}>
            <Icon name="trash" />
          </button>
          <button type="button" className={`doodle-pill sm ${neon ? 'on' : ''}`} onClick={() => setNeon((v) => !v)}>
            Neon
          </button>
        </div>
        <button type="button" className="doodle-pill done" onClick={() => onApply(strokes)}>
          Xong
        </button>
      </div>

      <div className="doodle-bar">
        <div className="doodle-colors" role="radiogroup" aria-label="Màu bút vẽ">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              className={`doodle-swatch ${color === c ? 'on' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        <div className="doodle-sizes" role="radiogroup" aria-label="Cỡ bút">
          {SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={size === s.r}
              className={`doodle-sz ${size === s.r ? 'on' : ''}`}
              onClick={() => setSize(s.r)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
