import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Camera,
  CheckCircle2,
  Eraser,
  Mic,
  PenTool,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';

export function speakTextTts(text, lang = 'en-US') {
  const clean = String(text || '').trim();
  if (!clean || typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang || 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {}
}

export function QuestionAudioAndTtsBar({ question }) {
  const audioUrl = question?.audioUrl || '';
  const isEnglish = question?.subject === 'Tiếng Anh' || String(question?.ttsLang || '').startsWith('en');
  const ttsTarget = question?.ttsText || question?.speakingTarget || (isEnglish ? question?.question : '');
  const lang = question?.ttsLang || (isEnglish ? 'en-US' : 'vi-VN');

  if (!audioUrl && !ttsTarget) return null;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 10,
        padding: '8px 12px',
        borderRadius: 10,
        background: '#eff6ff',
        border: '1px solid #bfdbfe',
        marginBottom: 10,
      }}
    >
      {audioUrl && (
        <audio
          controls
          preload="metadata"
          src={audioUrl}
          style={{ height: 34, maxWidth: 280 }}
        />
      )}
      {ttsTarget && (
        <>
          <button
            type="button"
            className="secondary-button"
            style={{ padding: '5px 11px', fontSize: '0.82rem' }}
            onClick={e => {
              e.stopPropagation();
              speakTextTts(ttsTarget, lang);
            }}
          >
            <Volume2 size={15} /> Nghe phát âm ({lang === 'en-GB' ? 'Anh-Anh' : lang.startsWith('en') ? 'Anh-Mỹ' : 'Tiếng Việt'})
          </button>
          {lang.startsWith('en') && (
            <button
              type="button"
              className="secondary-button"
              style={{ padding: '5px 11px', fontSize: '0.82rem' }}
              onClick={e => {
                e.stopPropagation();
                speakTextTts(ttsTarget, lang === 'en-GB' ? 'en-US' : 'en-GB');
              }}
            >
              <Volume2 size={15} /> Giọng {lang === 'en-GB' ? 'US' : 'UK'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export function StudentSpeakingRecorder({ question, value, onChange, apiClient, onError }) {
  const targetText = String(question?.speakingTarget || question?.question || '').trim();
  const currentObj = value && typeof value === 'object' ? value : { transcript: String(value || ''), audioData: '' };
  const [recording, setRecording] = useState(false);
  const [evalResult, setEvalResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const mediaRecorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const chunksRef = useRef([]);

  async function runPronunciationCheck(transcriptText, nextAudioData = currentObj.audioData) {
    const clean = String(transcriptText || '').trim();
    onChange({
      transcript: clean,
      text: clean,
      audioData: nextAudioData || '',
    });
    if (!clean || !apiClient) {
      setEvalResult(null);
      return;
    }
    setChecking(true);
    try {
      const res = await apiClient('/edtech/pronunciation-check', {
        method: 'POST',
        body: JSON.stringify({ targetText, transcript: clean }),
      });
      setEvalResult(res);
    } catch {
      // Keep local transcript even if preview check fails
    } finally {
      setChecking(false);
    }
  }

  async function startRecording() {
    let liveTranscript = currentObj.transcript || '';
    chunksRef.current = [];
    setRecording(true);

    // 1. Browser SpeechRecognition if supported
    const SpeechRec = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = question?.ttsLang || 'en-US';
        rec.interimResults = true;
        rec.continuous = false;
        rec.onresult = ev => {
          const text = Array.from(ev.results || []).map(r => r[0]?.transcript || '').join(' ').trim();
          if (text) {
            liveTranscript = text;
            onChange({ ...currentObj, transcript: text, text });
          }
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {}
    }

    // 2. MediaRecorder for voice audio playback by student & teacher
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder === 'function') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = new window.MediaRecorder(stream);
        mr.ondataavailable = ev => {
          if (ev.data?.size > 0) chunksRef.current.push(ev.data);
        };
        mr.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
          if (blob.size > 0 && blob.size <= 3 * 1024 * 1024) {
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = String(reader.result || '');
              runPronunciationCheck(liveTranscript, dataUrl);
            };
            reader.readAsDataURL(blob);
          } else {
            runPronunciationCheck(liveTranscript, currentObj.audioData);
          }
        };
        mr.start();
        mediaRecorderRef.current = mr;
      } catch (err) {
        onError?.('Trình duyệt chưa cấp quyền Micro. Em vẫn có thể nhập hoặc đọc bằng bàn phím giọng nói bên dưới.');
      }
    }
  }

  function stopRecording() {
    setRecording(false);
    try { recognitionRef.current?.stop(); } catch {}
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch {}
    } else {
      runPronunciationCheck(currentObj.transcript, currentObj.audioData);
    }
  }

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch {}
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {}
  }, []);

  return (
    <div
      style={{
        border: '1px solid #93c5fd',
        borderRadius: 14,
        padding: 14,
        background: '#f8fbff',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <span className="cw-badge blue">🎙 Bài tập Luyện nói & Phát âm (Speaking)</span>
          <div style={{ marginTop: 6, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
            Câu mẫu cần đọc: “{targetText}”
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="secondary-button"
            onClick={() => speakTextTts(targetText, question?.ttsLang || 'en-US')}
          >
            <Volume2 size={15} /> Nghe mẫu
          </button>
          {!recording ? (
            <button
              type="button"
              className="primary-button"
              onClick={startRecording}
            >
              <Mic size={16} /> Bắt đầu thu âm
            </button>
          ) : (
            <button
              type="button"
              className="primary-button"
              style={{ background: '#dc2626' }}
              onClick={stopRecording}
            >
              <Square size={15} /> Dừng & Chấm phát âm
            </button>
          )}
        </div>
      </div>

      {currentObj.audioData && (
        <div>
          <small style={{ color: '#475569', display: 'block', marginBottom: 4 }}>Bản ghi âm giọng đọc của em:</small>
          <audio controls src={currentObj.audioData} style={{ height: 34, width: '100%', maxWidth: 340 }} />
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input
          aria-label="Nội dung nhận diện phát âm"
          placeholder="Giọng đọc nhận diện được (hoặc nhập thử câu đọc để kiểm tra phát âm)..."
          value={currentObj.transcript || ''}
          onChange={e => onChange({ ...currentObj, transcript: e.target.value, text: e.target.value })}
          style={{ flex: 1, minWidth: 220, padding: '8px 12px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#ffffff' }}
        />
        <button
          type="button"
          className="secondary-button"
          disabled={checking || !String(currentObj.transcript || '').trim()}
          onClick={() => runPronunciationCheck(currentObj.transcript, currentObj.audioData)}
        >
          {checking ? 'Đang chấm...' : 'Kiểm tra độ khớp'}
        </button>
      </div>

      {evalResult && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: evalResult.passed ? '#f0fdf4' : '#fffbeb',
            border: `1px solid ${evalResult.passed ? '#86efac' : '#fde68a'}`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ color: evalResult.passed ? '#15803d' : '#b45309' }}>
              Độ khớp phát âm: {evalResult.scorePercent}% ({evalResult.passed ? '✓ Đạt chuẩn!' : 'Hãy đọc rõ từng từ hơn nhé'})
            </strong>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {(evalResult.wordBreakdown || []).map((w, idx) => (
              <span
                key={idx}
                className={`cw-badge ${w.matched ? 'green' : 'red'}`}
                title={`Độ khớp: ${w.similarity}%`}
              >
                {w.matched ? '✓' : '✗'} {w.word}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function StudentHandwritingUploader({ value, onChange, onError }) {
  const currentObj = value && typeof value === 'object' ? value : { text: String(value || ''), imageData: '' };

  function handleImageSelect(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      onError?.('Ảnh chụp bài làm tối đa 6MB.');
      ev.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      // Compress large photo gently on client if Image/Canvas available
      if (typeof Image === 'function' && typeof document !== 'undefined') {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1200;
          if (img.width <= maxDim && img.height <= maxDim) {
            onChange({ ...currentObj, imageData: rawDataUrl });
            return;
          }
          const ratio = Math.min(maxDim / img.width, maxDim / img.height);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * ratio);
          canvas.height = Math.round(img.height * ratio);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            onChange({ ...currentObj, imageData: canvas.toDataURL('image/jpeg', 0.82) });
          } else {
            onChange({ ...currentObj, imageData: rawDataUrl });
          }
        };
        img.onerror = () => onChange({ ...currentObj, imageData: rawDataUrl });
        img.src = rawDataUrl;
      } else {
        onChange({ ...currentObj, imageData: rawDataUrl });
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <div
      style={{
        border: '1px solid #cbd5e1',
        borderRadius: 14,
        padding: 14,
        background: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span className="cw-badge purple">✍️ Bài tự luận / Chụp ảnh vở viết (Azota-style)</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <label className="primary-button" style={{ cursor: 'pointer', margin: 0 }}>
            <Camera size={16} /> Chụp / Tải ảnh vở làm bài
            <input
              type="file"
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handleImageSelect}
            />
          </label>
          {currentObj.imageData && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => onChange({ ...currentObj, imageData: '' })}
            >
              Xóa ảnh
            </button>
          )}
        </div>
      </div>

      {currentObj.imageData && (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden', maxWidth: 520 }}>
          <img
            src={currentObj.imageData}
            alt="Ảnh bài làm vở viết của học sinh"
            style={{ width: '100%', maxHeight: 340, objectFit: 'contain', background: '#0f172a', display: 'block' }}
          />
        </div>
      )}

      <textarea
        rows={4}
        placeholder="Nhập lời giải / đoạn văn bài làm của em tại đây (hoặc đính kèm ảnh chụp vở viết ở trên)..."
        value={currentObj.text || ''}
        onChange={e => onChange({ ...currentObj, text: e.target.value })}
        style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid #cbd5e1', fontSize: '0.93rem' }}
      />
    </div>
  );
}

export function AnnotatedNotebookImage({ imageData, strokes = [], editable = false, onChangeStrokes }) {
  const containerRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState('#dc2626'); // red pen default

  if (!imageData) return null;

  function toNormCoords(ev) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return [0.5, 0.5];
    const clientX = ev.touches?.[0]?.clientX ?? ev.clientX;
    const clientY = ev.touches?.[0]?.clientY ?? ev.clientY;
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  }

  function handlePointerDown(ev) {
    if (!editable) return;
    ev.preventDefault();
    const pt = toNormCoords(ev);
    setDrawing(true);
    onChangeStrokes?.([...strokes, { color, width: 3, points: [pt] }]);
  }

  function handlePointerMove(ev) {
    if (!editable || !drawing || !strokes.length) return;
    ev.preventDefault();
    const pt = toNormCoords(ev);
    const next = [...strokes];
    const last = next[next.length - 1];
    next[next.length - 1] = { ...last, points: [...(last.points || []), pt] };
    onChangeStrokes?.(next);
  }

  function handlePointerUp() {
    setDrawing(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {editable && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#334155' }}>
            <PenTool size={14} /> Bút chấm bài trên ảnh:
          </span>
          {[
            ['#dc2626', 'Bút đỏ'],
            ['#16a34a', 'Bút xanh lá'],
            ['#2563eb', 'Bút xanh dương'],
          ].map(([hex, label]) => (
            <button
              key={hex}
              type="button"
              className="cw-level-chip"
              style={{
                borderColor: color === hex ? hex : '#cbd5e1',
                background: color === hex ? hex : '#ffffff',
                color: color === hex ? '#ffffff' : '#334155',
              }}
              onClick={() => setColor(hex)}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            className="cw-icon-btn"
            disabled={!strokes.length}
            onClick={() => onChangeStrokes?.(strokes.slice(0, -1))}
          >
            <RotateCcw size={14} /> Hoàn tác
          </button>
          <button
            type="button"
            className="cw-icon-btn danger"
            disabled={!strokes.length}
            onClick={() => onChangeStrokes?.([])}
          >
            <Eraser size={14} /> Xóa nét
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        onMouseDown={handlePointerDown}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onMouseLeave={handlePointerUp}
        onTouchStart={handlePointerDown}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
        style={{
          position: 'relative',
          maxWidth: 580,
          borderRadius: 12,
          overflow: 'hidden',
          border: '2px solid #cbd5e1',
          cursor: editable ? 'crosshair' : 'default',
          touchAction: editable ? 'none' : 'auto',
          background: '#0f172a',
        }}
      >
        <img
          src={imageData}
          alt="Bài làm vở viết của học sinh"
          style={{ width: '100%', display: 'block', userSelect: 'none', pointerEvents: 'none' }}
        />
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        >
          {strokes.map((st, idx) => {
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

export function TeacherMultimodalGraderPanel({
  assignmentId,
  attemptId,
  detail,
  apiClient,
  onGraded,
  onError,
}) {
  const [strokes, setStrokes] = useState(() => (Array.isArray(detail.annotationData) ? detail.annotationData : []));
  const [manualScore10, setManualScore10] = useState(
    detail.manualScore !== null && detail.manualScore !== undefined ? detail.manualScore : detail.isCorrect ? 10 : 0
  );
  const [teacherComment, setTeacherComment] = useState(detail.teacherComment || '');
  const [aiEval, setAiEval] = useState(detail.aiEvaluation || null);
  const [busy, setBusy] = useState(false);

  const hasMultimodalOrEssay =
    detail.type === 'essay' ||
    detail.submissionMode === 'speaking' ||
    detail.submissionMode === 'handwriting' ||
    Boolean(detail.audioData) ||
    Boolean(detail.imageData) ||
    Boolean(detail.submittedText);

  if (!hasMultimodalOrEssay || !attemptId) return null;

  async function handleRunAiRubric() {
    setBusy(true);
    try {
      const res = await apiClient(`/assignments/${assignmentId}/attempts/${attemptId}/ai-grade`, {
        method: 'POST',
        body: JSON.stringify({
          questionId: detail.questionId,
          studentText: detail.submittedText || detail.transcript || '',
        }),
      });
      if (res?.evaluation) {
        setAiEval(res.evaluation);
        setManualScore10(res.evaluation.overallScore10);
        if (!teacherComment.trim() && res.evaluation.summary) {
          setTeacherComment(res.evaluation.summary);
        }
        toast.success(`AI đã chấm nháp theo Rubric: ${res.evaluation.overallScore10}/10`);
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveGrade(isCorrectOverride) {
    setBusy(true);
    try {
      const res = await apiClient(`/assignments/${assignmentId}/attempts/${attemptId}/grade`, {
        method: 'POST',
        body: JSON.stringify({
          questionId: detail.questionId,
          isCorrect: isCorrectOverride,
          manualScore10: Number(manualScore10) || 0,
          annotationData: strokes,
          teacherComment,
        }),
      });
      toast.success(`Đã cập nhật chấm điểm câu ${detail.position}! Tổng điểm mới: ${res.newScore10}/10`);
      onGraded?.(res);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        marginTop: 8,
        padding: 12,
        borderRadius: 10,
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      {detail.audioData && (
        <div>
          <small style={{ fontWeight: 700, color: '#1d4ed8', display: 'block', marginBottom: 4 }}>
            🎙 Ghi âm Speaking của học sinh {detail.pronunciationScore !== null ? `(Độ khớp phát âm: ${detail.pronunciationScore}%)` : ''}:
          </small>
          <audio controls src={detail.audioData} style={{ height: 34, maxWidth: 320 }} />
        </div>
      )}

      {detail.imageData && (
        <AnnotatedNotebookImage
          imageData={detail.imageData}
          strokes={strokes}
          editable
          onChangeStrokes={setStrokes}
        />
      )}

      {(detail.submittedText || detail.transcript) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: '0.82rem', color: '#475569' }}>
            Bài viết/Transcript: <b>{detail.submittedText || detail.transcript}</b>
          </span>
          <button
            type="button"
            className="secondary-button"
            style={{ padding: '4px 10px', fontSize: '0.8rem' }}
            disabled={busy}
            onClick={handleRunAiRubric}
          >
            <Sparkles size={14} /> AI Chấm nháp theo Rubric
          </button>
        </div>
      )}

      {aiEval && (
        <div style={{ padding: 10, borderRadius: 10, background: '#f5f3ff', border: '1px solid #ddd6fe', fontSize: '0.83rem' }}>
          <strong style={{ color: '#5b21b6' }}>
            🤖 Gợi ý Rubric ({aiEval.overallScore10}/10): {aiEval.summary}
          </strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 6, marginTop: 6 }}>
            {(aiEval.rubric || []).map((r, i) => (
              <div key={i} style={{ background: '#ffffff', padding: '6px 8px', borderRadius: 8, border: '1px solid #ede9fe' }}>
                <b>{r.criterion}: {r.score10}/10</b>
                <div style={{ color: '#64748b', fontSize: '0.78rem' }}>{r.comment}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: 700 }}>
          Điểm câu (/10):
          <input
            type="number"
            min="0"
            max="10"
            step="0.5"
            value={manualScore10}
            onChange={e => setManualScore10(e.target.value)}
            style={{ width: 68, marginLeft: 6, padding: '5px 8px', borderRadius: 7, border: '1px solid #cbd5e1' }}
          />
        </label>
        <input
          placeholder="Lời phê của giáo viên cho câu này..."
          value={teacherComment}
          onChange={e => setTeacherComment(e.target.value)}
          style={{ flex: 1, minWidth: 180, padding: '6px 10px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
        />
        <button
          type="button"
          className="primary-button"
          style={{ background: '#16a34a', padding: '6px 12px', fontSize: '0.82rem' }}
          disabled={busy}
          onClick={() => handleSaveGrade(true)}
        >
          <CheckCircle2 size={14} /> Chấm Đạt / Lưu bút đỏ
        </button>
        <button
          type="button"
          className="secondary-button"
          style={{ padding: '6px 12px', fontSize: '0.82rem', color: '#dc2626' }}
          disabled={busy}
          onClick={() => handleSaveGrade(false)}
        >
          <XCircle size={14} /> Chưa đạt
        </button>
      </div>
    </div>
  );
}
