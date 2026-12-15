import React, { useEffect, useRef } from 'react';

const CONFETTI_COLORS = [
  '#facc15',
  '#f97316',
  '#ef4444',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#a855f7',
  '#ec4899',
  '#ffffff',
];

/**
 * Pure HTML5 2D Canvas confetti, starburst & shockwave overlay.
 * Triggers a 60 FPS celebration burst whenever `burstTrigger` changes to a truthy value.
 */
export default function ConfettiFxCanvas({ burstTrigger, reducedMotion = false }) {
  const canvasRef = useRef(null);
  const particlesRef = useRef([]);
  const wavesRef = useRef([]);
  const rafRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect?.width || 640));
      const h = Math.max(1, Math.round(rect?.height || 440));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    };
    resize();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (canvas.parentElement) ro?.observe(canvas.parentElement);
    return () => ro?.disconnect();
  }, []);

  useEffect(() => {
    if (!burstTrigger || reducedMotion) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let ctx = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return undefined;
    }
    if (!ctx) return undefined;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    // Spawn burst from two cannons + central star explosion
    const origins = [
      { x: width * 0.5, y: height * 0.45, count: 55 },
      { x: width * 0.18, y: height * 0.78, count: 32 },
      { x: width * 0.82, y: height * 0.78, count: 32 },
    ];

    for (const origin of origins) {
      wavesRef.current.push({
        x: origin.x,
        y: origin.y,
        r: 8,
        maxR: Math.min(width, height) * 0.42,
        alpha: 0.75,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
      });
      for (let i = 0; i < origin.count; i++) {
        const angle = origin.y > height * 0.6
          ? -Math.PI / 2 + (Math.random() - 0.5) * 1.15
          : Math.random() * Math.PI * 2;
        const speed = 3.2 + Math.random() * 8.5;
        particlesRef.current.push({
          x: origin.x,
          y: origin.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          w: 6 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.28,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          shape: i % 5 === 0 ? 'star' : i % 3 === 0 ? 'circle' : 'ribbon',
          life: 1,
          decay: 0.008 + Math.random() * 0.008,
        });
      }
    }

    if (rafRef.current) return undefined;

    let last = performance.now();
    const tick = now => {
      const dtScale = Math.min(2.2, (now - last) / 16.67);
      last = now;

      const curDpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.width / curDpr;
      const ch = canvas.height / curDpr;

      ctx.save();
      ctx.setTransform(curDpr, 0, 0, curDpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      // Draw expanding shockwave rings
      wavesRef.current = wavesRef.current.filter(w => w.alpha > 0.02);
      for (const wave of wavesRef.current) {
        wave.r += (wave.maxR - wave.r) * 0.08 * dtScale;
        wave.alpha *= Math.pow(0.92, dtScale);
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.r, 0, Math.PI * 2);
        ctx.strokeStyle = wave.color;
        ctx.globalAlpha = wave.alpha;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Draw physics confetti particles
      particlesRef.current = particlesRef.current.filter(p => p.life > 0.02 && p.y < ch + 30);
      for (const p of particlesRef.current) {
        p.vx *= Math.pow(0.985, dtScale);
        p.vy = p.vy * Math.pow(0.985, dtScale) + 0.16 * dtScale;
        p.x += p.vx * dtScale;
        p.y += p.vy * dtScale;
        p.rot += p.vRot * dtScale;
        p.life -= p.decay * dtScale;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          ctx.beginPath();
          for (let s = 0; s < 5; s++) {
            const a1 = (s * 4 * Math.PI) / 5;
            const r = p.w * 0.6;
            if (s === 0) ctx.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
            else ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.scale(1, Math.cos(p.rot * 2) || 0.25);
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }

      ctx.restore();

      if (particlesRef.current.length > 0 || wavesRef.current.length > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [burstTrigger, reducedMotion]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    []
  );

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 12,
      }}
    />
  );
}
