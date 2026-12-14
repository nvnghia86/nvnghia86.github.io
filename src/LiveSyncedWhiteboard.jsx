import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Eraser, MonitorPlay, PenTool, RotateCcw } from 'lucide-react';

export default function LiveSyncedWhiteboard({
  sessionId,
  materials = [],
  role = 'student', // 'teacher' | 'student'
  liveSlideIndex = 0,
  liveWhiteboardData = {},
  api,
  onError,
}) {
  const isTeacher = role === 'teacher';
  const slides = useMemo(() => {
    const imageSlides = (Array.isArray(materials) ? materials : [])
      .filter(m => m && m.type === 'image' && m.url)
      .map((m, idx) => ({
        kind: 'image',
        title: m.title || `Slide ${idx + 1}`,
        url: m.url,
      }));
    return [
      ...imageSlides,
      { kind: 'blank', title: 'Bảng trắng viết tay (Whiteboard)', url: '' },
    ];
  }, [materials]);

  const [slideIdx, setSlideIdx] = useState(0);
  const [strokesBySlide, setStrokesBySlide] = useState({});
  const [penColor, setPenColor] = useState('#dc2626');
  const [drawing, setDrawing] = useState(false);
  const boardRef = useRef(null);

  useEffect(() => {
    const safeIdx = Math.min(slides.length - 1, Math.max(0, Number(liveSlideIndex) || 0));
    setSlideIdx(safeIdx);
  }, [liveSlideIndex, slides.length]);

  useEffect(() => {
    if (liveWhiteboardData && typeof liveWhiteboardData === 'object') {
      setStrokesBySlide(liveWhiteboardData.strokesBySlide || {});
    }
  }, [liveWhiteboardData]);

  const activeSlide = slides[Math.min(slides.length - 1, Math.max(0, slideIdx))] || slides[0];
  const currentStrokes = Array.isArray(strokesBySlide[String(slideIdx)]) ? strokesBySlide[String(slideIdx)] : [];

  async function syncToServer(nextIndex, nextStrokesForSlide) {
    if (!isTeacher || !sessionId) return;
    try {
      await api(`/class-sessions/${sessionId}/whiteboard`, {
        method: 'PATCH',
        body: JSON.stringify({
          liveSlideIndex: nextIndex,
          slideStrokes: nextStrokesForSlide,
        }),
      });
    } catch (err) {
      onError?.(err.message);
    }
  }

  function changeSlide(delta) {
    const nextIdx = Math.min(slides.length - 1, Math.max(0, slideIdx + delta));
    if (nextIdx === slideIdx) return;
    setSlideIdx(nextIdx);
    const nextStrokes = Array.isArray(strokesBySlide[String(nextIdx)]) ? strokesBySlide[String(nextIdx)] : [];
    syncToServer(nextIdx, nextStrokes);
  }

  function toNormCoords(ev) {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return [0.5, 0.5];
    const clientX = ev.touches?.[0]?.clientX ?? ev.clientX;
    const clientY = ev.touches?.[0]?.clientY ?? ev.clientY;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  }

  function handlePointerDown(ev) {
    if (!isTeacher) return;
    ev.preventDefault();
    const pt = toNormCoords(ev);
    setDrawing(true);
    const updated = [...currentStrokes, { color: penColor, width: 3, points: [pt] }];
    setStrokesBySlide(prev => ({ ...prev, [String(slideIdx)]: updated }));
  }

  function handlePointerMove(ev) {
    if (!isTeacher || !drawing) return;
    ev.preventDefault();
    const pt = toNormCoords(ev);
    setStrokesBySlide(prev => {
      const list = Array.isArray(prev[String(slideIdx)]) ? [...prev[String(slideIdx)]] : [];
      if (!list.length) return prev;
      const last = list[list.length - 1];
      list[list.length - 1] = { ...last, points: [...(last.points || []), pt] };
      return { ...prev, [String(slideIdx)]: list };
    });
  }

  function handlePointerUp() {
    if (!isTeacher || !drawing) return;
    setDrawing(false);
    const latest = Array.isArray(strokesBySlide[String(slideIdx)]) ? strokesBySlide[String(slideIdx)] : [];
    syncToServer(slideIdx, latest);
  }

  function handleUndo() {
    const updated = currentStrokes.slice(0, -1);
    setStrokesBySlide(prev => ({ ...prev, [String(slideIdx)]: updated }));
    syncToServer(slideIdx, updated);
  }

  function handleClearSlide() {
    setStrokesBySlide(prev => ({ ...prev, [String(slideIdx)]: [] }));
    syncToServer(slideIdx, []);
  }

  return (
    <div
      style={{
        border: '1px solid #cbd5e1',
        borderRadius: 14,
        padding: 14,
        background: '#ffffff',
        marginBottom: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="cw-badge purple">
            <MonitorPlay size={13} /> {isTeacher ? 'Điều khiển Slide & Bảng trắng đồng bộ' : 'Bảng giảng bài đồng bộ trực tiếp từ Giáo viên'}
          </span>
          <strong style={{ fontSize: '0.9rem' }}>
            Trang {slideIdx + 1}/{slides.length}: {activeSlide.title}
          </strong>
        </div>

        {isTeacher && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="secondary-button"
              style={{ padding: '5px 10px' }}
              disabled={slideIdx <= 0}
              onClick={() => changeSlide(-1)}
            >
              <ChevronLeft size={15} /> Trang trước
            </button>
            <button
              type="button"
              className="secondary-button"
              style={{ padding: '5px 10px' }}
              disabled={slideIdx >= slides.length - 1}
              onClick={() => changeSlide(1)}
            >
              Trang tiếp <ChevronRight size={15} />
            </button>

            {[
              ['#dc2626', 'Đỏ'],
              ['#2563eb', 'Xanh'],
              ['#16a34a', 'Lá'],
              ['#d97706', 'Cam'],
            ].map(([hex, label]) => (
              <button
                key={hex}
                type="button"
                className="cw-level-chip"
                style={{
                  background: penColor === hex ? hex : '#f8fafc',
                  color: penColor === hex ? '#ffffff' : '#334155',
                  borderColor: penColor === hex ? hex : '#cbd5e1',
                }}
                onClick={() => setPenColor(hex)}
              >
                <PenTool size={12} /> {label}
              </button>
            ))}

            <button
              type="button"
              className="cw-icon-btn"
              disabled={!currentStrokes.length}
              onClick={handleUndo}
              title="Hoàn tác nét vẽ"
            >
              <RotateCcw size={14} />
            </button>
            <button
              type="button"
              className="cw-icon-btn danger"
              disabled={!currentStrokes.length}
              onClick={handleClearSlide}
              title="Xóa nét trang này"
            >
              <Eraser size={14} /> Xóa bảng
            </button>
          </div>
        )}
      </div>

      <div
        ref={boardRef}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onMouseLeave={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          maxHeight: 420,
          borderRadius: 12,
          overflow: 'hidden',
          border: '2px solid #94a3b8',
          background: activeSlide.kind === 'blank' ? '#ffffff' : '#0f172a',
          backgroundImage:
            activeSlide.kind === 'blank'
              ? 'radial-gradient(#cbd5e1 1px, transparent 1px)'
              : 'none',
          backgroundSize: activeSlide.kind === 'blank' ? '20px 20px' : 'auto',
          cursor: isTeacher ? 'crosshair' : 'default',
          touchAction: isTeacher ? 'none' : 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {activeSlide.kind === 'image' && activeSlide.url && (
          <img
            src={activeSlide.url}
            alt={activeSlide.title}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'contain',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          />
        )}
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        >
          {currentStrokes.map((st, idx) => {
            const pts = (st.points || []).map(([x, y]) => `${x * 1000},${y * 1000}`).join(' ');
            if (!pts) return null;
            return (
              <polyline
                key={idx}
                fill="none"
                stroke={st.color || '#dc2626'}
                strokeWidth={(st.width || 3) * 2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={pts}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
