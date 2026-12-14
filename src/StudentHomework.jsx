import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import QuestionMedia from './QuestionMedia';
import AssignmentDiscussionBox from './AssignmentDiscussionBox';
import {
  AnnotatedNotebookImage,
  QuestionAudioAndTtsBar,
  StudentHandwritingUploader,
  StudentSpeakingRecorder,
} from './MultimodalHomeworkTools';
import './student-homework.css';

const API = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function hwRequest(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(payload.error?.message || payload.error || 'Không thể hoàn tất yêu cầu.');
  }
  return payload.success === true && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

function decodeEntities(text) {
  if (typeof text !== 'string' || !text.includes('&')) return text ?? '';
  return text
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function formatDateTime(iso) {
  if (!iso) return 'Không giới hạn';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatDurationHuman(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(Number(seconds))) return '—';
  const total = Math.max(1, Math.round(Number(seconds)));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h} giờ ${m} phút ${s} giây`;
  if (m > 0) return s > 0 ? `${m} phút ${s} giây` : `${m} phút`;
  return `${s} giây`;
}

function deadlineBadge(item) {
  if (!item.dueAt) return { text: 'Không giới hạn ngày nộp', cls: 'open' };
  const diff = new Date(item.dueAt).getTime() - Date.now();
  if (diff < 0) {
    return item.submitted
      ? { text: `Đã qua hạn (${formatDateTime(item.dueAt)})`, cls: 'neutral' }
      : { text: `Quá hạn (${formatDateTime(item.dueAt)})`, cls: 'overdue' };
  }
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(hours / 24);
  if (days >= 1) return { text: `Còn ${days} ngày ${hours % 24}g · Hạn ${formatDateTime(item.dueAt)}`, cls: 'open' };
  const mins = Math.max(1, Math.floor((diff % 3600000) / 60000));
  return { text: `Sắp hết hạn (${hours > 0 ? `${hours}g ` : ''}${mins}p) · ${formatDateTime(item.dueAt)}`, cls: 'urgent' };
}

function isShortQuestion(q) {
  return (
    q?.submissionMode === 'speaking' ||
    q?.submissionMode === 'handwriting' ||
    q?.submissionMode === 'long-writing' ||
    q?.answerFormat === 'short-answer' ||
    q?.type === 'essay' ||
    !Array.isArray(q?.options) ||
    q.options.length === 0
  );
}

function isQuestionAnswered(q, val) {
  if (val && typeof val === 'object') {
    return Boolean(String(val.transcript || val.text || '').trim() || val.imageData || val.audioData);
  }
  return isShortQuestion(q) ? String(val ?? '').trim().length > 0 : val !== undefined && val !== null && val !== -1;
}

function readAssignmentQueryParams() {
  if (typeof window === 'undefined') return { assignmentId: '', fromSession: '' };
  const hashQueryIdx = (window.location.hash || '').indexOf('?');
  const rawSearch = hashQueryIdx >= 0
    ? window.location.hash.slice(hashQueryIdx + 1)
    : (window.location.search || '').replace(/^\?/, '');
  const sp = new URLSearchParams(rawSearch);
  return {
    assignmentId: (sp.get('assignmentId') || '').trim(),
    fromSession: (sp.get('fromSession') || '').trim(),
  };
}

export default function StudentHomework({ onError, student, apiClient = hwRequest, initialAssignmentId = '', onBackToSession }) {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('all');

  const [active, setActive] = useState(null);
  const [mode, setMode] = useState('taking'); // 'taking' | 'result'
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastDurationSeconds, setLastDurationSeconds] = useState(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  const startedAtRef = useRef(null);
  const autoSubmittedRef = useRef(false);
  const autoOpenedIdRef = useRef('');
  const mainScrollRef = useRef(null);
  const questionRefs = useRef({});
  const [returnSessionId, setReturnSessionId] = useState(() => readAssignmentQueryParams().fromSession);

  async function loadList() {
    if (!student) return;
    setLoading(true);
    try {
      const data = await apiClient('/assignments');
      setItems(data.items || []);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadList();
  }, [student?.id]);

  useEffect(() => {
    if (!student?.id) return;
    const { assignmentId: urlAssignmentId, fromSession } = readAssignmentQueryParams();
    const targetId = initialAssignmentId || urlAssignmentId;
    if (fromSession) setReturnSessionId(fromSession);
    if (targetId && autoOpenedIdRef.current !== targetId) {
      autoOpenedIdRef.current = targetId;
      openAssignment(targetId, false);
    }
  }, [student?.id, initialAssignmentId]);

  // Lock background document scroll when full-screen homework workspace is open
  useEffect(() => {
    if (!active) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [Boolean(active)]);

  function beginAttempt(detail) {
    setAnswers({});
    setCurrentQuestionIdx(0);
    setElapsedSeconds(0);
    setLastDurationSeconds(null);
    setMobilePaletteOpen(false);
    startedAtRef.current = Date.now();
    autoSubmittedRef.current = false;
    const mins = Number(detail.assignment?.durationMinutes || 0);
    setRemainingSeconds(mins > 0 ? mins * 60 : null);
    setMode('taking');
    if (mainScrollRef.current && typeof mainScrollRef.current.scrollTo === 'function') {
      mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  async function openAssignment(id, startRetake = false) {
    setLoading(true);
    try {
      const detail = await apiClient(`/assignments/${id}`);
      setActive(detail);
      setCurrentQuestionIdx(0);
      setMobilePaletteOpen(false);
      if (detail.submitted && !startRetake) {
        setMode('result');
        setRemainingSeconds(null);
        setLastDurationSeconds(detail.submitted.durationSeconds ?? null);
      } else {
        beginAttempt(detail);
      }
    } catch (error) {
      onError?.(error.message);
    } finally {
      setLoading(false);
    }
  }

  function closeWorkspace() {
    setActive(null);
    setRemainingSeconds(null);
    setElapsedSeconds(0);
    setMobilePaletteOpen(false);
    if (typeof onBackToSession === 'function') {
      onBackToSession();
      return;
    }
    if (returnSessionId && typeof window !== 'undefined') {
      window.location.hash = `#/student/classes?sessionId=${encodeURIComponent(returnSessionId)}`;
    }
  }

  function jumpToQuestion(index, qId) {
    setCurrentQuestionIdx(index);
    setMobilePaletteOpen(false);
    const node = questionRefs.current[qId] || document.getElementById(`shw-question-${index + 1}`);
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function doSubmit(forceAuto = false) {
    if (!active || submitting) return;
    const questions = active.questions || [];
    const answeredCount = questions.filter(q => isQuestionAnswered(q, answers[q.id])).length;
    const unanswered = questions.length - answeredCount;
    if (!forceAuto && unanswered > 0 && !window.confirm(t('quiz.unanswered', { count: unanswered }))) {
      return;
    }

    setSubmitting(true);
    try {
      const durationSeconds = startedAtRef.current
        ? Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
        : Math.max(1, elapsedSeconds);
      const response = await apiClient(`/assignments/${active.assignment.id}`, {
        method: 'POST',
        body: JSON.stringify({ answers, durationSeconds }),
      });
      const attemptWithDuration = {
        ...response.attempt,
        durationSeconds: response.attempt?.durationSeconds ?? durationSeconds,
      };
      setLastDurationSeconds(attemptWithDuration.durationSeconds);
      setActive(prev => ({
        ...prev,
        submitted: attemptWithDuration,
        attempts: [attemptWithDuration, ...(prev?.attempts || [])],
        assignment: {
          ...prev.assignment,
          canRetry: Boolean(response.attempt?.canRetry),
        },
      }));
      setRemainingSeconds(null);
      setMode('result');
      setCurrentQuestionIdx(0);
      if (mainScrollRef.current && typeof mainScrollRef.current.scrollTo === 'function') {
        mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
      await loadList();
    } catch (error) {
      onError?.(error.message);
    } finally {
      setSubmitting(false);
    }
  }

  // Live elapsed time + optional countdown timer while taking homework
  useEffect(() => {
    if (!active || mode !== 'taking') return undefined;
    const timer = window.setInterval(() => {
      if (startedAtRef.current) {
        setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)));
      } else {
        setElapsedSeconds(prev => prev + 1);
      }
      setRemainingSeconds(prev => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [Boolean(active), mode]);

  // Auto-submit when countdown reaches 0
  useEffect(() => {
    if (mode !== 'taking' || remainingSeconds === null) return;
    if (remainingSeconds <= 0 && !autoSubmittedRef.current) {
      autoSubmittedRef.current = true;
      doSubmit(true);
    }
  }, [mode, remainingSeconds]);

  const stats = useMemo(() => {
    const completed = items.filter(i => i.submitted);
    const todo = items.filter(i => !i.submitted && (!i.expired || i.allowLate));
    const overdue = items.filter(i => !i.submitted && i.expired && !i.allowLate);
    const avg10 = completed.length
      ? Math.round((completed.reduce((sum, i) => sum + Number(i.bestScore10 ?? ((i.bestPercentage || 0) / 10)), 0) / completed.length) * 10) / 10
      : null;
    return { completedCount: completed.length, todoCount: todo.length, overdueCount: overdue.length, avg10 };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter(item => {
      if (filter === 'todo') return !item.submitted && (!item.expired || item.allowLate);
      if (filter === 'done') return Boolean(item.submitted);
      if (filter === 'overdue') return !item.submitted && item.expired;
      return true;
    });
  }, [items, filter]);

  if (!student) {
    return (
      <section className="content-page shw-page">
        <h1>Bài tập của tôi</h1>
        <p className="muted-copy">Đăng nhập tài khoản học sinh để xem và làm bài tập về nhà được giao.</p>
      </section>
    );
  }

  // FULL-SCREEN HOMEWORK WORKSPACE (Taking OR Graded Result)
  if (active) {
    const questions = active.questions || [];
    const sub = active.submitted;
    const isResult = mode === 'result' && Boolean(sub);

    const detailMap = new Map((sub?.answerDetails || []).map(d => [d.id, d]));
    const reviewItems = questions.length > 0
      ? questions.map((q, idx) => {
          const detail = detailMap.get(q.id);
          return {
            ...q,
            ...(detail || {}),
            id: q.id,
            position: idx + 1,
            geometry: q.geometry || detail?.geometry || null,
            imageUrl: q.imageUrl || detail?.imageUrl || null,
          };
        })
      : (sub?.answerDetails || []).map((d, idx) => ({
          ...d,
          id: d.id || `q-${idx}`,
          position: d.position || idx + 1,
        }));

    const totalQuestions = isResult ? (reviewItems.length || sub?.total || 0) : questions.length;
    const answeredCount = questions.filter(q => isQuestionAnswered(q, answers[q.id])).length;
    const unansweredCount = Math.max(0, questions.length - answeredCount);

    const correctCount = isResult
      ? (sub?.answerDetails?.length
          ? sub.answerDetails.filter(d => d.isCorrect).length
          : Number(sub?.score || 0))
      : 0;
    const wrongCount = isResult ? Math.max(0, totalQuestions - correctCount) : 0;

    const score10 = sub
      ? (sub.score10 ?? (sub.total > 0 ? Math.round((sub.score / sub.total) * 100) / 10 : 0))
      : 0;
    const percentage = sub
      ? (sub.percentage ?? (sub.total > 0 ? Math.round((sub.score / sub.total) * 100) : 0))
      : 0;
    const completedDuration = sub?.durationSeconds ?? lastDurationSeconds;

    questionRefs.current = {};

    return (
      <section className="shw-fullscreen-workspace" aria-label={active.assignment.title}>
        {/* Fixed Top Header Bar */}
        <header className="shw-workspace-topbar">
          <div className="shw-topbar-left">
            <button type="button" className="secondary-button shw-back-btn" onClick={closeWorkspace}>
              {onBackToSession || returnSessionId ? '← Quay lại buổi học' : '← Danh sách bài tập'}
            </button>
            <div className="shw-topbar-title">
              <div className="shw-topbar-eyebrow">
                <span>{active.assignment.className}</span>
                <span>•</span>
                <span>{active.assignment.quizTitle}</span>
                <span>•</span>
                <span>Hạn nộp: {formatDateTime(active.assignment.dueAt)}</span>
              </div>
              <h2>{active.assignment.title}</h2>
            </div>
          </div>

          <div className="shw-topbar-right">
            {!isResult && (
              <>
                <span className="shw-elapsed-pill" title="Thời gian đang làm bài">
                  🕒 Đã làm: <b>{formatCountdown(elapsedSeconds)}</b>
                </span>
                {remainingSeconds !== null && (
                  <span className={`shw-timer-badge ${remainingSeconds <= 60 ? 'urgent' : ''}`}>
                    ⏱ Thời gian còn lại: {formatCountdown(remainingSeconds)}
                  </span>
                )}
              </>
            )}
            {isResult && (
              <>
                <span className="shw-elapsed-pill done">
                  ⏱ Thời gian làm bài: <b>{formatDurationHuman(completedDuration)}</b>
                </span>
                <span className="shw-score-pill">
                  🏆 {score10}/10 điểm ({sub.score}/{sub.total})
                </span>
              </>
            )}
            <button
              type="button"
              className="secondary-button shw-mobile-palette-toggle"
              onClick={() => setMobilePaletteOpen(v => !v)}
            >
              ☰ Câu hỏi ({isResult ? `${correctCount}/${totalQuestions} đúng` : `${answeredCount}/${totalQuestions}`})
            </button>
          </div>
        </header>

        {/* Main 2-Column Split: Scrollable Questions Left + Stationary Sidebar Right */}
        <div className="shw-workspace-body">
          <div className="shw-workspace-main" ref={mainScrollRef}>
            <div className="shw-questions-container">
              {active.assignment.description && (
                <div className="shw-teacher-note">
                  📌 <b>Lời dặn của giáo viên:</b> {active.assignment.description}
                </div>
              )}

              <AssignmentDiscussionBox
                assignmentId={active.assignment.id}
                role="student"
                apiClient={apiClient}
                onError={onError}
              />

              {isResult ? (
                <>
                  <div className="shw-score-banner">
                    <div className="shw-score-circle">
                      <strong>{score10}</strong>
                      <small>/ 10 điểm</small>
                    </div>
                    <div className="shw-score-meta">
                      <h3>Chấm điểm tự động hoàn tất!</h3>
                      <p>
                        Số câu đúng: <b>{sub.score}/{sub.total} câu ({percentage}%)</b>
                        {' · '}Đúng: <b className="shw-ok-inline">{correctCount}</b>
                        {' · '}Sai: <b className="shw-bad-inline">{wrongCount}</b>
                        {sub.isLate ? ' · Nộp muộn sau hạn' : ' · Nộp đúng hạn'}
                      </p>
                      <div className="shw-result-chips">
                        <span>⏱ Thời gian làm bài: <b>{formatDurationHuman(completedDuration)}</b></span>
                        {sub.submittedAt && <span>📅 Thời điểm nộp: <b>{formatDateTime(sub.submittedAt)}</b></span>}
                      </div>
                      {active.assignment.canRetry && (
                        <div className="shw-retry-row">
                          <button type="button" className="primary-button" onClick={() => beginAttempt(active)}>
                            ↻ Làm lại bài tập
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shw-question-stream">
                    {reviewItems.map((detail, idx) => {
                      const opts = Array.isArray(detail.options) ? detail.options : [];
                      const shortQ = isShortQuestion(detail);
                      const hasAnswerKey = detail.answer !== undefined && detail.answer !== null && detail.answer >= 0;
                      const chosenIdx = Number(detail.submittedAnswer);
                      const isCorrect = Boolean(detail.isCorrect);
                      const unanswered = shortQ
                        ? !String(detail.submittedText || '').trim()
                        : !(chosenIdx >= 0 && opts[chosenIdx] !== undefined);

                      return (
                        <article
                          key={detail.id || idx}
                          id={`shw-question-${idx + 1}`}
                          ref={el => { if (el) questionRefs.current[detail.id] = el; }}
                          className={`shw-q-card is-review ${isCorrect ? 'is-correct' : 'is-wrong'} ${currentQuestionIdx === idx ? 'is-focused' : ''}`}
                          onClick={() => setCurrentQuestionIdx(idx)}
                        >
                          <div className="shw-q-card-head">
                            <span className="shw-q-number">Câu {idx + 1}</span>
                            <span className={`shw-verdict ${isCorrect ? 'ok' : 'bad'}`}>
                              {isCorrect ? '✓ Đúng' : unanswered ? '✗ Chưa trả lời (Sai)' : '✗ Sai'}
                            </span>
                          </div>

                          <div className="shw-q-prompt">{decodeEntities(detail.question)}</div>
                          <QuestionAudioAndTtsBar question={detail} />
                          <QuestionMedia question={detail} />

                          {shortQ ? (
                            <div className="shw-short-review">
                              <div className={`shw-short-box ${isCorrect ? 'ok' : 'bad'}`}>
                                <small>Bài làm của em:</small>
                                <strong>
                                  {detail.submittedText
                                    ? decodeEntities(detail.submittedText)
                                    : detail.imageData
                                    ? 'Đã nộp ảnh chụp bài làm'
                                    : detail.audioData
                                    ? 'Đã nộp bản ghi âm giọng đọc'
                                    : 'Chưa trả lời'}
                                </strong>
                                {detail.pronunciationScore !== null && detail.pronunciationScore !== undefined && (
                                  <div style={{ marginTop: 4, fontSize: '0.84rem' }}>
                                    🎙 Độ khớp phát âm: <b>{detail.pronunciationScore}%</b>
                                  </div>
                                )}
                              </div>
                              {detail.audioData && (
                                <audio controls src={detail.audioData} style={{ height: 34, maxWidth: 320, marginTop: 6 }} />
                              )}
                              {detail.imageData && (
                                <div style={{ marginTop: 8 }}>
                                  <AnnotatedNotebookImage
                                    imageData={detail.imageData}
                                    strokes={detail.annotationData || []}
                                    editable={false}
                                  />
                                </div>
                              )}
                              {detail.teacherComment && (
                                <div className="shw-explanation" style={{ background: '#eff6ff', borderColor: '#bfdbfe' }}>
                                  ✍️ <b>Nhận xét của Giáo viên trên câu này:</b> {detail.teacherComment}
                                </div>
                              )}
                              {detail.aiEvaluation && (
                                <div className="shw-explanation" style={{ background: '#f5f3ff', borderColor: '#ddd6fe' }}>
                                  🤖 <b>Đánh giá Rubric ({detail.aiEvaluation.overallScore10}/10):</b> {detail.aiEvaluation.summary}
                                </div>
                              )}
                              {!isCorrect && detail.expectedText && (
                                <div className="shw-short-box expected">
                                  <small>Đáp án đúng / Mẫu:</small>
                                  <strong>{decodeEntities(detail.expectedText)}</strong>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="shw-options-list">
                              {opts.map((opt, optIdx) => {
                                const isChosen = chosenIdx === optIdx;
                                const isRightOpt = hasAnswerKey && Number(detail.answer) === optIdx;
                                let stateCls = '';
                                if (isChosen && isCorrect) stateCls = 'opt-correct-picked';
                                else if (isChosen && !isCorrect) stateCls = 'opt-wrong-picked';
                                else if (isRightOpt) stateCls = 'opt-right-key';

                                return (
                                  <div key={optIdx} className={`shw-option-row readonly ${stateCls}`}>
                                    <span className="shw-opt-letter" aria-hidden="true">{String.fromCharCode(65 + optIdx)}</span>
                                    <span className="shw-opt-text">{String.fromCharCode(65 + optIdx)}. {decodeEntities(opt)}</span>
                                    {isChosen && isCorrect && <em className="shw-opt-tag ok">✓ Em chọn · Đúng</em>}
                                    {isChosen && !isCorrect && <em className="shw-opt-tag bad">✗ Em chọn · Sai</em>}
                                    {!isChosen && isRightOpt && <em className="shw-opt-tag ok">✓ Đáp án đúng</em>}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {detail.explanation && (
                            <div className="shw-explanation">
                              💡 <b>Giải thích:</b> {decodeEntities(detail.explanation)}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </>
              ) : (
                <form
                  id="shw-taking-form"
                  className="shw-question-stream"
                  onSubmit={e => {
                    e.preventDefault();
                    doSubmit(false);
                  }}
                >
                  {questions.map((q, index) => {
                    const answered = isQuestionAnswered(q, answers[q.id]);
                    return (
                      <article
                        key={q.id}
                        id={`shw-question-${index + 1}`}
                        ref={el => { if (el) questionRefs.current[q.id] = el; }}
                        className={`quiz-question shw-q-card ${answered ? 'is-answered' : ''} ${currentQuestionIdx === index ? 'is-focused' : ''}`}
                        onClick={() => setCurrentQuestionIdx(index)}
                      >
                        <div className="shw-q-card-head">
                          <span className="shw-q-number">Câu {index + 1}</span>
                          <span className={`shw-ans-badge ${answered ? 'done' : 'todo'}`}>
                            {answered ? '✓ Đã làm' : 'Chưa làm'}
                          </span>
                        </div>

                        <div className="shw-q-prompt">{decodeEntities(q.question)}</div>
                        <QuestionAudioAndTtsBar question={q} />
                        <QuestionMedia question={q} />

                        {q.submissionMode === 'speaking' ? (
                          <StudentSpeakingRecorder
                            question={q}
                            value={answers[q.id]}
                            onChange={nextVal => {
                              setCurrentQuestionIdx(index);
                              setAnswers(prev => ({ ...prev, [q.id]: nextVal }));
                            }}
                            apiClient={apiClient}
                            onError={onError}
                          />
                        ) : q.submissionMode === 'handwriting' || q.submissionMode === 'long-writing' ? (
                          <StudentHandwritingUploader
                            value={answers[q.id]}
                            onChange={nextVal => {
                              setCurrentQuestionIdx(index);
                              setAnswers(prev => ({ ...prev, [q.id]: nextVal }));
                            }}
                            onError={onError}
                          />
                        ) : isShortQuestion(q) ? (
                          <label className="field shw-short-input">
                            Nhập đáp án của em:
                            <input
                              placeholder="Nhập câu trả lời..."
                              value={answers[q.id] || ''}
                              onFocus={() => setCurrentQuestionIdx(index)}
                              onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                            />
                          </label>
                        ) : (
                          <div className="shw-options-list">
                            {(q.options || []).map((opt, optIdx) => {
                              const checked = answers[q.id] === optIdx;
                              return (
                                <label className={`check shw-option-label ${checked ? 'is-checked' : ''}`} key={optIdx}>
                                  <input
                                    type="radio"
                                    name={q.id}
                                    checked={checked}
                                    onChange={() => {
                                      setCurrentQuestionIdx(index);
                                      setAnswers(prev => ({ ...prev, [q.id]: optIdx }));
                                    }}
                                  />
                                  <span className="shw-opt-letter" aria-hidden="true">{String.fromCharCode(65 + optIdx)}</span>
                                  <span className="shw-opt-text">
                                    {String.fromCharCode(65 + optIdx)}. {decodeEntities(opt)}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </form>
              )}
            </div>
          </div>

          {/* Stationary Right Sidebar — Never scrolls with the question stream */}
          <div
            className={`shw-workspace-sidebar ${mobilePaletteOpen ? 'is-open' : ''}`}
            role="complementary"
            aria-label="Bảng theo dõi và chuyển câu hỏi"
          >
            <div className="shw-sidebar-head">
              <div>
                <strong>Bảng câu hỏi</strong>
                <small>{isResult ? 'Kết quả đúng / sai từng câu' : 'Chọn số câu để chuyển nhanh'}</small>
              </div>
              <button
                type="button"
                className="shw-sidebar-close-mobile"
                onClick={() => setMobilePaletteOpen(false)}
                aria-label="Đóng bảng câu hỏi"
              >
                ×
              </button>
            </div>

            {/* Time & Progress Summary Card */}
            <div className="shw-sidebar-time-card">
              {isResult ? (
                <>
                  <div className="shw-time-row">
                    <span>⏱ Thời gian làm bài</span>
                    <strong>{formatDurationHuman(completedDuration)}</strong>
                  </div>
                  <div className="shw-time-row sub">
                    <span>Điểm đạt được</span>
                    <b>{score10}/10 điểm ({percentage}%)</b>
                  </div>
                </>
              ) : (
                <>
                  <div className="shw-time-row">
                    <span>🕒 Thời gian làm bài</span>
                    <strong>{formatCountdown(elapsedSeconds)}</strong>
                  </div>
                  {remainingSeconds !== null && (
                    <div className={`shw-time-row sub ${remainingSeconds <= 60 ? 'urgent' : ''}`}>
                      <span>⏳ Còn lại</span>
                      <b>{formatCountdown(remainingSeconds)}</b>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Question Count Statistics */}
            <div className="shw-sidebar-stats-grid">
              <div className="shw-mini-stat total">
                <small>Tổng số câu</small>
                <strong>{totalQuestions}</strong>
              </div>
              {isResult ? (
                <>
                  <div className="shw-mini-stat ok">
                    <small>Câu đúng</small>
                    <strong>{correctCount}</strong>
                  </div>
                  <div className="shw-mini-stat bad">
                    <small>Câu sai</small>
                    <strong>{wrongCount}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="shw-mini-stat ok">
                    <small>Đã làm</small>
                    <strong>{answeredCount}</strong>
                  </div>
                  <div className="shw-mini-stat pending">
                    <small>Chưa làm</small>
                    <strong>{unansweredCount}</strong>
                  </div>
                </>
              )}
            </div>

            <div className="shw-sidebar-progress">
              <div className="hw-progress-bar compact">
                <div
                  className="hw-progress-fill"
                  style={{
                    width: `${totalQuestions ? Math.round(((isResult ? correctCount : answeredCount) / totalQuestions) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>

            {/* Interactive Question Number Grid */}
            <div className="shw-sidebar-palette" role="navigation" aria-label="Danh sách số thứ tự câu hỏi">
              <div className="shw-palette-grid">
                {(isResult ? reviewItems : questions).map((item, idx) => {
                  let statusClass = 'is-unanswered';
                  let statusLabel = 'Chưa làm';
                  if (isResult) {
                    statusClass = item.isCorrect ? 'is-correct' : 'is-wrong';
                    statusLabel = item.isCorrect ? 'Đúng' : 'Sai';
                  } else if (isQuestionAnswered(item, answers[item.id])) {
                    statusClass = 'is-answered';
                    statusLabel = 'Đã làm';
                  }

                  return (
                    <button
                      key={item.id || idx}
                      type="button"
                      className={`shw-palette-btn ${statusClass} ${currentQuestionIdx === idx ? 'is-current' : ''}`}
                      onClick={() => jumpToQuestion(idx, item.id)}
                      title={`Câu ${idx + 1}: ${statusLabel}`}
                      aria-label={`Câu ${idx + 1}: ${statusLabel}`}
                    >
                      <span>{idx + 1}</span>
                      {isResult && <i aria-hidden="true">{item.isCorrect ? '✓' : '✗'}</i>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Legend */}
            <div className="shw-sidebar-legend">
              {isResult ? (
                <>
                  <span><i className="dot correct" /> Đúng ({correctCount})</span>
                  <span><i className="dot wrong" /> Sai ({wrongCount})</span>
                </>
              ) : (
                <>
                  <span><i className="dot answered" /> Đã làm ({answeredCount})</span>
                  <span><i className="dot unanswered" /> Chưa làm ({unansweredCount})</span>
                </>
              )}
            </div>

            {/* Sticky Footer Action */}
            <div className="shw-sidebar-footer">
              {isResult ? (
                <button type="button" className="secondary-button shw-submit-btn" onClick={closeWorkspace}>
                  ← Hoàn tất & Về danh sách
                </button>
              ) : (
                <button
                  className="primary-button shw-submit-btn"
                  type="button"
                  disabled={submitting}
                  onClick={() => doSubmit(false)}
                >
                  {submitting
                    ? 'Đang chấm điểm...'
                    : `${t('quiz.submit')} (${t('quiz.answered', { answered: answeredCount, total: questions.length })})`}
                </button>
              )}
            </div>
          </div>

          {mobilePaletteOpen && (
            <button
              type="button"
              className="shw-mobile-backdrop"
              aria-label="Đóng bảng điều hướng"
              onClick={() => setMobilePaletteOpen(false)}
            />
          )}
        </div>
      </section>
    );
  }

  // HOMEWORK LIST VIEW (Full-width inside student space)
  return (
    <section className="content-page shw-page">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">HỌC SINH · BÀI TẬP VỀ NHÀ</p>
          <h1>Bài tập của tôi</h1>
          <p className="muted-copy">Hoàn thành bài tập đúng hạn để nhận điểm tự động và xem lời giải chi tiết.</p>
        </div>
      </div>

      <div className="shw-summary-grid">
        <article className="shw-stat-card todo">
          <small>Cần hoàn thành</small>
          <strong>{stats.todoCount}</strong>
          <span>bài tập đang mở</span>
        </article>
        <article className="shw-stat-card done">
          <small>Đã hoàn thành</small>
          <strong>{stats.completedCount}</strong>
          <span>bài tập đã nộp</span>
        </article>
        <article className="shw-stat-card grade">
          <small>Điểm trung bình</small>
          <strong>{stats.avg10 !== null ? `${stats.avg10} / 10` : '—'}</strong>
          <span>{stats.overdueCount > 0 ? `${stats.overdueCount} bài quá hạn` : 'Đúng tiến độ'}</span>
        </article>
      </div>

      <div className="shw-filter-bar">
        {[
          ['all', `Tất cả (${items.length})`],
          ['todo', `Cần làm (${stats.todoCount})`],
          ['done', `Đã nộp (${stats.completedCount})`],
          ['overdue', `Quá hạn (${stats.overdueCount})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`bulk-chip ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="shw-card-list">
        {filteredItems.map(item => {
          const dl = deadlineBadge(item);
          const canOpenResult = Boolean(item.submitted);
          const canDo = item.canAttempt !== undefined ? item.canAttempt : (!item.submitted && !item.expired);
          return (
            <article className="shw-assignment-card" key={item.id}>
              <div className="shw-card-body">
                <div className="shw-card-top">
                  <strong>{item.title}</strong>
                  <span className={`shw-dl-pill ${dl.cls}`}>{dl.text}</span>
                </div>
                <small className="shw-meta-line">
                  <span>🏫 {item.className}</span>
                  <span>📖 {item.quizTitle}{item.questionCount ? ` (${item.questionCount} câu)` : ''}</span>
                  {item.durationMinutes ? <span>⏱ {item.durationMinutes} phút</span> : null}
                </small>
                {item.description && <p className="shw-desc">{item.description}</p>}
              </div>

              <div className="shw-card-side">
                {item.submitted && (
                  <div className="shw-best-score">
                    <strong>{item.bestScore10 ?? Math.round((item.bestPercentage || 0)) / 10} / 10</strong>
                    <small>{item.bestScore}/{item.bestTotal} câu ({item.bestPercentage}%)</small>
                  </div>
                )}
                <div className="shw-card-btns">
                  {canOpenResult && (
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={loading}
                      onClick={() => openAssignment(item.id, false)}
                    >
                      Xem điểm
                    </button>
                  )}
                  {canDo && (
                    <button
                      type="button"
                      className="primary-button"
                      disabled={loading}
                      onClick={() => openAssignment(item.id, Boolean(item.submitted))}
                    >
                      {item.submitted ? 'Làm lại' : 'Làm bài →'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        {!loading && !filteredItems.length && (
          <div className="panel empty-state">
            <b>Chưa có bài tập nào trong mục này.</b>
          </div>
        )}
      </div>
    </section>
  );
}
