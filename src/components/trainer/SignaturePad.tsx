import { useRef, useEffect, useCallback } from 'react';

interface Props {
  canvasId: string;
  width?: number;
  height?: number;
  onSignatureChange?: (data: string) => void;
}

function paintPad(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

export default function SignaturePad({ canvasId, width = 600, height = 140, onSignatureChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasData = useRef(false);

  const getPos = useCallback((e: MouseEvent | TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const point = 'touches' in e ? e.touches[0] : e;
    return {
      x: (point.clientX - rect.left) * (canvas.width / rect.width),
      y: (point.clientY - rect.top) * (canvas.height / rect.height),
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    paintPad(ctx, canvas);

    const start = (e: MouseEvent | TouchEvent) => {
      e.preventDefault();
      drawing.current = true;
      hasData.current = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    };
    const move = (e: MouseEvent | TouchEvent) => {
      if (!drawing.current) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    };
    const end = () => {
      drawing.current = false;
      if (hasData.current) onSignatureChange?.(canvas.toDataURL('image/png'));
    };

    canvas.addEventListener('mousedown', start);
    canvas.addEventListener('mousemove', move);
    canvas.addEventListener('mouseup', end);
    canvas.addEventListener('mouseleave', end);
    canvas.addEventListener('touchstart', start, { passive: false });
    canvas.addEventListener('touchmove', move, { passive: false });
    canvas.addEventListener('touchend', end);

    return () => {
      canvas.removeEventListener('mousedown', start);
      canvas.removeEventListener('mousemove', move);
      canvas.removeEventListener('mouseup', end);
      canvas.removeEventListener('mouseleave', end);
      canvas.removeEventListener('touchstart', start);
      canvas.removeEventListener('touchmove', move);
      canvas.removeEventListener('touchend', end);
    };
  }, [getPos, onSignatureChange]);

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintPad(canvas.getContext('2d')!, canvas);
    hasData.current = false;
    onSignatureChange?.('');
  };

  return (
    <div>
      <canvas
        ref={canvasRef}
        id={canvasId}
        width={width}
        height={height}
        style={{
          width: '100%', height: `${height}px`,
          border: '1.5px dashed var(--border)', borderRadius: 8,
          background: '#000000', touchAction: 'none', cursor: 'crosshair',
        }}
      />
      <button type="button" onClick={clear} style={{
        marginTop: 4, fontSize: '0.72rem', color: '#f87171', background: 'none',
        border: 'none', cursor: 'pointer', fontFamily: 'inherit',
      }}>
        ✕ Clear
      </button>
    </div>
  );
}
