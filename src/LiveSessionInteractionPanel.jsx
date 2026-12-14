import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  BarChart2,
  CheckCircle2,
  ExternalLink,
  Hand,
  HelpCircle,
  MessageCircle,
  Mic,
  MonitorPlay,
  Pin,
  Plus,
  Radio,
  Send,
  Sparkles,
  Trash2,
  Users,
  Video,
} from 'lucide-react';

import LiveSyncedWhiteboard from './LiveSyncedWhiteboard';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(d);
}

export default function LiveSessionInteractionPanel({
  sessionId,
  materials = [],
  role = 'student', // 'teacher' | 'student'
  api,
  onSessionStateChange,
  onError,
}) {
  const isTeacher = role === 'teacher';
  const [live, setLive] = useState({
    session: null,
    onlineCount: 0,
    onlineStudents: [],
    messages: [],
    hands: [],
    myHand: null,
    polls: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Teacher live room config
  const [meetingUrlDraft, setMeetingUrlDraft] = useState('');
  const [boardNoteDraft, setBoardNoteDraft] = useState('');
  const [configOpen, setConfigOpen] = useState(false);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);

  // Student hand raise
  const [handNote, setHandNote] = useState('');

  // Quick Poll creation (Teacher)
  const [pollFormOpen, setPollFormOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['Đã hiểu rõ bài', 'Cần thêm ví dụ', 'Chưa hiểu']);
  const [pollCorrect, setPollCorrect] = useState('');

  // Q&A / Chat composer
  const [msgContent, setMsgContent] = useState('');
  const [msgKind, setMsgKind] = useState('chat'); // 'chat' | 'question' | 'announcement'
  const [replyTo, setReplyTo] = useState(null);
  const [msgFilter, setMsgFilter] = useState('all'); // 'all' | 'questions' | 'pinned'

  async function loadLiveState(hydrateDrafts = false) {
    if (!sessionId) return;
    try {
      const data = await api(`/class-sessions/${sessionId}/live`);
      if (data) {
        setLive(data);
        if (hydrateDrafts && data.session) {
          setMeetingUrlDraft(data.session.meetingUrl || '');
          setBoardNoteDraft(data.session.liveBoardNote || '');
        }
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    loadLiveState(true);
  }, [sessionId]);

  // Real-time SSE connection for instant messages, hand raises, polls & online presence
  useEffect(() => {
    if (!sessionId || typeof window === 'undefined' || typeof window.EventSource !== 'function') return undefined;
    let es;
    try {
      es = new window.EventSource(`${API_BASE}/class-sessions/${sessionId}/stream`, { withCredentials: true });
      es.addEventListener('live_update', ev => {
        let payload = {};
        try { payload = JSON.parse(ev.data || '{}'); } catch {}
        loadLiveState(false);
        if (payload.reason === 'session_finished' || payload.reason === 'config_updated' || payload.reason === 'student_joined_live') {
          onSessionStateChange?.();
        }
      });
    } catch {}
    return () => {
      try { es?.close(); } catch {}
    };
  }, [sessionId]);

  async function handleSaveLiveConfig(extra = {}) {
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/live-config`, {
        method: 'PATCH',
        body: JSON.stringify({
          meetingUrl: meetingUrlDraft,
          liveBoardNote: boardNoteDraft,
          ...extra,
        }),
      });
      setLive(updated);
      if (updated?.session) {
        setMeetingUrlDraft(updated.session.meetingUrl || '');
        setBoardNoteDraft(updated.session.liveBoardNote || '');
      }
      toast.success(
        extra.status === 'in_progress'
          ? 'Đã bắt đầu phát trực tuyến buổi học và gửi thông báo cho học sinh!'
          : 'Đã cập nhật phòng học trực tuyến.'
      );
      setConfigOpen(false);
      onSessionStateChange?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentJoinOnline(openMeetingWindow = false) {
    setBusy(true);
    try {
      const updated = await api(`/student/sessions/${sessionId}/join-live`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setLive(updated);
      toast.success('Đã ghi nhận em tham gia trực tuyến và tự động điểm danh Có mặt!');
      onSessionStateChange?.();
      if (openMeetingWindow && updated?.session?.meetingUrl) {
        window.open(updated.session.meetingUrl, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentHandToggle() {
    const isRaised = live.myHand && live.myHand.status === 'raised';
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/hands`, {
        method: 'POST',
        body: JSON.stringify({
          action: isRaised ? 'lower' : 'raise',
          note: handNote,
        }),
      });
      setLive(updated);
      if (!isRaised) {
        toast.success('Đã gửi tín hiệu giơ tay tới giáo viên!');
        setHandNote('');
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTeacherManageHand(studentId, action) {
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/hands`, {
        method: 'POST',
        body: JSON.stringify({ action, studentId }),
      });
      setLive(updated);
      if (action === 'call') toast.success('Đã mời học sinh phát biểu!');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePoll(e) {
    e.preventDefault();
    const cleanedOpts = pollOptions.map(o => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanedOpts.length < 2) {
      onError?.('Hãy nhập câu hỏi khảo sát và ít nhất 2 phương án.');
      return;
    }
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/polls`, {
        method: 'POST',
        body: JSON.stringify({
          question: pollQuestion.trim(),
          options: cleanedOpts,
          correctOption: pollCorrect === '' ? null : Number(pollCorrect),
          showResults: true,
        }),
      });
      setLive(updated);
      setPollQuestion('');
      setPollCorrect('');
      setPollFormOpen(false);
      toast.success('Đã phát câu hỏi khảo sát trực tiếp tới cả lớp!');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePoll(poll) {
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/polls/${poll.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !poll.isActive, showResults: true }),
      });
      setLive(updated);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentVote(pollId, optionIndex) {
    setBusy(true);
    try {
      const updated = await api(`/class-sessions/${sessionId}/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionIndex }),
      });
      setLive(updated);
      toast.success('Đã gửi lựa chọn của em!');
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSendMessage(e) {
    e.preventDefault();
    if (!msgContent.trim()) return;
    setBusy(true);
    try {
      await api(`/class-sessions/${sessionId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: msgContent.trim(),
          kind: replyTo && isTeacher ? 'answer' : msgKind,
          parentId: replyTo?.id || null,
          isPinned: isTeacher && msgKind === 'announcement',
        }),
      });
      setMsgContent('');
      setReplyTo(null);
      if (msgKind === 'announcement') setMsgKind('chat');
      await loadLiveState(false);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePatchMessage(msgId, patch) {
    try {
      await api(`/class-sessions/${sessionId}/messages/${msgId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadLiveState(false);
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleDeleteMessage(msgId) {
    try {
      await api(`/class-sessions/${sessionId}/messages/${msgId}`, { method: 'DELETE' });
      await loadLiveState(false);
    } catch (err) {
      onError?.(err.message);
    }
  }

  const sess = live.session;
  const unresolvedQuestionsCount = (live.messages || []).filter(m => m.kind === 'question' && !m.isResolved).length;
  const raisedHandsCount = (live.hands || []).filter(h => h.status === 'raised').length;

  const displayedMessages = useMemo(() => {
    const all = live.messages || [];
    if (msgFilter === 'questions') return all.filter(m => m.kind === 'question' || m.kind === 'answer');
    if (msgFilter === 'pinned') return all.filter(m => m.isPinned);
    return all;
  }, [live.messages, msgFilter]);

  const messageById = useMemo(() => new Map((live.messages || []).map(m => [m.id, m])), [live.messages]);

  return (
    <div className="cw-card" style={{ border: '1px solid #93c5fd', background: 'linear-gradient(180deg, #f8fbff 0%, #ffffff 100%)' }}>
      {/* HEADER BAR: LIVE STATUS, VIDEO ROOM & ONLINE COUNT */}
      <div className="cw-card-head">
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <span className={`cw-badge ${sess?.status === 'in_progress' ? 'green' : sess?.status === 'scheduled' ? 'amber' : 'blue'}`}>
              <Radio size={13} />
              {sess?.status === 'in_progress'
                ? 'Phòng tương tác trực tuyến ĐANG MỞ'
                : sess?.status === 'scheduled'
                ? 'Buổi học đã lên lịch'
                : 'Lưu trữ thảo luận buổi học'}
            </span>
            <span className="cw-badge blue">
              <Users size={13} /> {live.onlineCount || 0} HS đã vào lớp online
            </span>
            {raisedHandsCount > 0 && (
              <span className="cw-badge amber">
                <Hand size={13} /> {raisedHandsCount} HS đang giơ tay
              </span>
            )}
            {unresolvedQuestionsCount > 0 && (
              <span className="cw-badge red">
                <HelpCircle size={13} /> {unresolvedQuestionsCount} câu hỏi chờ giải đáp
              </span>
            )}
          </div>
          <h3 style={{ marginTop: 8 }}>Không gian Tương tác Trực tuyến Giáo viên ↔ Học sinh</h3>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {isTeacher ? (
            <>
              {sess?.status === 'scheduled' && (
                <button
                  type="button"
                  className="primary-button"
                  style={{ background: '#16a34a' }}
                  disabled={busy}
                  onClick={() => handleSaveLiveConfig({ status: 'in_progress', notifyStudents: true })}
                >
                  <Radio size={16} /> Phát trực tuyến & Gọi HS vào lớp
                </button>
              )}
              <button
                type="button"
                className="secondary-button"
                onClick={() => setConfigOpen(v => !v)}
              >
                <Video size={16} /> {sess?.meetingUrl ? 'Đổi link Video / Bảng ghim' : 'Gắn link Video / Bảng ghim'}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setPollFormOpen(v => !v)}
              >
                <BarChart2 size={16} /> + Khảo sát / Hỏi nhanh
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setWhiteboardOpen(v => !v)}
              >
                <MonitorPlay size={16} /> {whiteboardOpen ? 'Ẩn Bảng trắng' : 'Slide & Bảng trắng'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setWhiteboardOpen(v => !v)}
              >
                <MonitorPlay size={16} /> {whiteboardOpen ? 'Ẩn Bảng trắng' : 'Xem Slide & Bảng trắng'}
              </button>
              <button
                type="button"
                className="primary-button"
                style={{ background: '#16a34a' }}
                disabled={busy}
                onClick={() => handleStudentJoinOnline(false)}
              >
                <CheckCircle2 size={16} /> Điểm danh vào buổi học online
              </button>
              {sess?.meetingUrl && (
                <button
                  type="button"
                  className="primary-button"
                  disabled={busy}
                  onClick={() => handleStudentJoinOnline(true)}
                >
                  <Video size={16} /> Vào phòng học Video <ExternalLink size={14} />
                </button>
              )}
            </>
          )}

          {isTeacher && sess?.meetingUrl && (
            <a
              href={sess.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="primary-button"
            >
              <Video size={16} /> Mở phòng Video <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>

      {/* TEACHER CONFIG DRAWER (Video Link + Auto Jitsi + Live Board Note) */}
      {isTeacher && configOpen && (
        <div className="cw-qpicker-box" style={{ background: '#ffffff', marginBottom: 14 }}>
          <strong>Cấu hình Phòng học Video (Zoom / Google Meet / Jitsi) & Bảng ghi chú trực tiếp</strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input
              style={{ flex: 1, minWidth: 240, padding: '8px 12px', borderRadius: 9, border: '1px solid #cbd5e1' }}
              placeholder="Dán link Zoom, Google Meet, Microsoft Teams..."
              value={meetingUrlDraft}
              onChange={e => setMeetingUrlDraft(e.target.value)}
            />
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => handleSaveLiveConfig({ autoGenerateJitsi: true, notifyStudents: true })}
            >
              <Sparkles size={15} /> Tạo phòng Jitsi Video miễn phí (1-click)
            </button>
          </div>
          <label className="field">
            Bảng ghi chú / Dặn dò hiển thị trực tiếp cho cả lớp
            <textarea
              rows={2}
              placeholder="VD: Các em mở SGK trang 24, nghe Audio 1 trước khi làm Poll nhé!"
              value={boardNoteDraft}
              onChange={e => setBoardNoteDraft(e.target.value)}
            />
          </label>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="secondary-button" onClick={() => setConfigOpen(false)}>Đóng</button>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={() => handleSaveLiveConfig({ notifyStudents: false })}
            >
              Lưu cấu hình
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={() => handleSaveLiveConfig({ notifyStudents: true })}
            >
              Lưu & Gửi thông báo cho cả lớp
            </button>
          </div>
        </div>
      )}

      {/* SYNCHRONIZED SLIDES & INTERACTIVE WHITEBOARD */}
      {(whiteboardOpen || (!isTeacher && ((sess?.liveSlideIndex || 0) > 0 || Object.keys(sess?.liveWhiteboardData?.strokesBySlide || {}).length > 0))) && (
        <LiveSyncedWhiteboard
          sessionId={sessionId}
          materials={materials}
          role={role}
          liveSlideIndex={sess?.liveSlideIndex || 0}
          liveWhiteboardData={sess?.liveWhiteboardData || {}}
          api={api}
          onError={onError}
        />
      )}

      {/* PINNED LIVE BOARD NOTE */}
      {sess?.liveBoardNote && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'flex-start',
            gap: 10,
          }}
        >
          <Pin size={18} style={{ color: '#1d4ed8', marginTop: 2, flexShrink: 0 }} />
          <div>
            <strong style={{ color: '#1e3a8a', fontSize: '0.86rem' }}>Bảng ghi chú trực tiếp của Giáo viên:</strong>
            <p style={{ margin: '4px 0 0', color: '#0f172a', whiteSpace: 'pre-line', fontSize: '0.93rem' }}>
              {sess.liveBoardNote}
            </p>
          </div>
        </div>
      )}

      {/* STUDENT HAND RAISE BAR OR TEACHER HAND RAISE QUEUE */}
      {!isTeacher && sess?.status !== 'completed' && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            padding: '10px 14px',
            borderRadius: 12,
            background: live.myHand?.status === 'called' ? '#dcfce7' : '#f8fafc',
            border: '1px solid #e2e8f0',
            marginBottom: 14,
          }}
        >
          {live.myHand?.status === 'called' ? (
            <strong style={{ color: '#15803d', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mic size={17} /> Giáo viên đang mời em phát biểu!
            </strong>
          ) : (
            <input
              style={{ flex: 1, minWidth: 200, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
              placeholder="Ghi chú ngắn khi giơ tay (VD: Em xin trả lời câu 2 ạ)..."
              value={handNote}
              onChange={e => setHandNote(e.target.value)}
            />
          )}
          <button
            type="button"
            className={live.myHand?.status === 'raised' ? 'secondary-button' : 'primary-button'}
            disabled={busy}
            onClick={handleStudentHandToggle}
          >
            <Hand size={16} />
            {live.myHand?.status === 'raised' ? 'Hạ tay xuống' : '✋ Giơ tay phát biểu'}
          </button>
        </div>
      )}

      {isTeacher && (live.hands || []).length > 0 && (
        <div className="cw-qpicker-box" style={{ background: '#fffbeb', borderColor: '#fde68a', marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ color: '#92400e', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Hand size={17} /> Danh sách học sinh giơ tay phát biểu ({live.hands.length})
            </strong>
            <button
              type="button"
              className="text-button"
              onClick={() => handleTeacherManageHand(null, 'clear_all')}
            >
              Hạ tất cả
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {live.hands.map(h => (
              <div
                key={h.studentId}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  background: '#ffffff',
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid #fde68a',
                }}
              >
                <div>
                  <strong>{h.nickname}</strong>{' '}
                  <span className={`cw-badge ${h.status === 'called' ? 'green' : 'amber'}`}>
                    {h.status === 'called' ? 'Đang phát biểu' : 'Đang giơ tay'}
                  </span>
                  {h.note && <div style={{ fontSize: '0.84rem', color: '#475569', marginTop: 2 }}>“{h.note}”</div>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {h.status !== 'called' && (
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => handleTeacherManageHand(h.studentId, 'call')}
                    >
                      <Mic size={14} /> Mời phát biểu
                    </button>
                  )}
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => handleTeacherManageHand(h.studentId, 'lower')}
                  >
                    Hạ tay
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TEACHER CREATE QUICK POLL FORM */}
      {isTeacher && pollFormOpen && (
        <form className="cw-qpicker-box" style={{ background: '#ffffff', marginBottom: 14 }} onSubmit={handleCreatePoll}>
          <strong>Tạo Khảo sát / Câu hỏi kiểm tra hiểu bài nhanh</strong>
          <input
            required
            placeholder="Nhập câu hỏi nhanh cho cả lớp (VD: Các em chọn đáp án nào cho câu 1?)"
            value={pollQuestion}
            onChange={e => setPollQuestion(e.target.value)}
            style={{ padding: '8px 12px', borderRadius: 9, border: '1px solid #cbd5e1' }}
          />
          <div className="cw-filter-bar">
            {pollOptions.map((opt, idx) => (
              <label key={idx}>
                Phương án {String.fromCharCode(65 + idx)}
                <input
                  value={opt}
                  onChange={e => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`Lựa chọn ${idx + 1}`}
                />
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {pollOptions.length < 5 && (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                >
                  <Plus size={14} /> Thêm phương án
                </button>
              )}
              <select
                aria-label="Đáp án đúng khảo sát"
                value={pollCorrect}
                onChange={e => setPollCorrect(e.target.value)}
                style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
              >
                <option value="">Khảo sát ý kiến (không có đáp án đúng/sai)</option>
                {pollOptions.map((opt, idx) =>
                  opt.trim() ? (
                    <option key={idx} value={idx}>
                      Đáp án đúng: {String.fromCharCode(65 + idx)}. {opt}
                    </option>
                  ) : null
                )}
              </select>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="secondary-button" onClick={() => setPollFormOpen(false)}>Hủy</button>
              <button type="submit" className="primary-button" disabled={busy}>Phát câu hỏi ngay</button>
            </div>
          </div>
        </form>
      )}

      {/* ACTIVE & RECENT QUICK POLLS */}
      {(live.polls || []).length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
          {live.polls.map(poll => (
            <div
              key={poll.id}
              style={{
                padding: 14,
                borderRadius: 14,
                border: poll.isActive ? '2px solid #2563eb' : '1px solid #e2e8f0',
                background: '#ffffff',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`cw-badge ${poll.isActive ? 'blue' : ''}`}>
                    {poll.isActive ? '● Đang mở bình chọn' : 'Đã chốt kết quả'}
                  </span>
                  <strong>{poll.question}</strong>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <small style={{ color: '#64748b' }}>{poll.totalVotes} lượt trả lời</small>
                  {isTeacher && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => handleTogglePoll(poll)}
                    >
                      {poll.isActive ? 'Chốt & Công bố đáp án' : 'Mở lại'}
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(poll.options || []).map((opt, idx) => {
                  const count = poll.voteCounts?.[idx] || 0;
                  const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                  const isMyVote = poll.myVote === idx;
                  const isCorrectOpt = poll.correctOption === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => !isTeacher && poll.isActive && handleStudentVote(poll.id, idx)}
                      role={!isTeacher && poll.isActive ? 'button' : undefined}
                      tabIndex={!isTeacher && poll.isActive ? 0 : undefined}
                      style={{
                        padding: '9px 12px',
                        borderRadius: 10,
                        border: isCorrectOpt
                          ? '2px solid #16a34a'
                          : isMyVote
                          ? '2px solid #2563eb'
                          : '1px solid #e2e8f0',
                        background: isCorrectOpt ? '#f0fdf4' : isMyVote ? '#eff6ff' : '#f8fafc',
                        cursor: !isTeacher && poll.isActive ? 'pointer' : 'default',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem' }}>
                        <span>
                          <b>{String.fromCharCode(65 + idx)}.</b> {opt}
                          {isMyVote && <span className="cw-badge blue" style={{ marginLeft: 8 }}>Em chọn</span>}
                          {isCorrectOpt && <span className="cw-badge green" style={{ marginLeft: 8 }}>✓ Đáp án đúng</span>}
                        </span>
                        <strong>{count} ({pct}%)</strong>
                      </div>
                      <div className="cw-progress-track" style={{ marginTop: 6, height: 6 }}>
                        <div className="cw-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LIVE Q&A & DISCUSSION FEED */}
      <div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MessageCircle size={17} /> Thảo luận & Hỏi đáp theo buổi học ({live.messages?.length || 0})
          </strong>
          <div style={{ display: 'flex', gap: 6 }}>
            {[
              ['all', `Tất cả (${live.messages?.length || 0})`],
              ['questions', `Hỏi đáp (${(live.messages || []).filter(m => m.kind === 'question' || m.kind === 'answer').length})`],
              ['pinned', `Đã ghim (${(live.messages || []).filter(m => m.isPinned).length})`],
            ].map(([key, lbl]) => (
              <button
                key={key}
                type="button"
                className={`cw-level-chip ${msgFilter === key ? 'active' : ''}`}
                onClick={() => setMsgFilter(key)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{
            maxHeight: 340,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            padding: 12,
            borderRadius: 12,
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            marginBottom: 12,
          }}
        >
          {loading ? (
            <p className="muted-copy" style={{ margin: 0 }}>Đang kết nối phòng thảo luận...</p>
          ) : displayedMessages.length === 0 ? (
            <p className="muted-copy" style={{ margin: 0 }}>
              Chưa có câu hỏi hoặc tin nhắn nào trong buổi học này. Học sinh có thể đặt câu hỏi trực tiếp bên dưới!
            </p>
          ) : (
            displayedMessages.map(msg => {
              const parent = msg.parentId ? messageById.get(msg.parentId) : null;
              return (
                <div
                  key={msg.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 11,
                    background: msg.isPinned
                      ? '#fefce8'
                      : msg.senderRole === 'teacher'
                      ? '#eff6ff'
                      : '#ffffff',
                    border: msg.kind === 'question' && !msg.isResolved
                      ? '1px solid #f59e0b'
                      : '1px solid #e2e8f0',
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.88rem' }}>{msg.senderName}</strong>
                      <span className={`cw-badge ${msg.senderRole === 'teacher' ? 'blue' : ''}`}>
                        {msg.senderRole === 'teacher' ? 'Giáo viên' : 'Học sinh'}
                      </span>
                      {msg.kind === 'question' && (
                        <span className={`cw-badge ${msg.isResolved ? 'green' : 'amber'}`}>
                          {msg.isResolved ? '✓ Đã giải đáp' : '❓ Câu hỏi cần giải đáp'}
                        </span>
                      )}
                      {msg.kind === 'answer' && <span className="cw-badge green">Giải đáp</span>}
                      {msg.isPinned && <span className="cw-badge purple">📌 Đã ghim</span>}
                      <small style={{ color: '#64748b' }}>{formatTime(msg.createdAt)}</small>
                    </div>

                    <div style={{ display: 'flex', gap: 4 }}>
                      {isTeacher && (
                        <>
                          <button
                            type="button"
                            className="cw-icon-btn"
                            onClick={() => setReplyTo(msg)}
                          >
                            Trả lời
                          </button>
                          {msg.kind === 'question' && (
                            <button
                              type="button"
                              className="cw-icon-btn"
                              onClick={() => handlePatchMessage(msg.id, { isResolved: !msg.isResolved })}
                            >
                              {msg.isResolved ? 'Mở lại' : '✓ Đã giải đáp'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="cw-icon-btn"
                            onClick={() => handlePatchMessage(msg.id, { isPinned: !msg.isPinned })}
                            title="Ghim tin nhắn"
                          >
                            <Pin size={13} />
                          </button>
                          <button
                            type="button"
                            className="cw-icon-btn danger"
                            onClick={() => handleDeleteMessage(msg.id)}
                            aria-label="Xóa tin nhắn"
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {parent && (
                    <div
                      style={{
                        marginTop: 6,
                        padding: '4px 8px',
                        borderLeft: '3px solid #93c5fd',
                        fontSize: '0.8rem',
                        color: '#475569',
                        background: 'rgba(255,255,255,0.65)',
                      }}
                    >
                      Trả lời <b>{parent.senderName}</b>: {parent.content.slice(0, 90)}
                    </div>
                  )}

                  <p style={{ margin: '6px 0 0', fontSize: '0.91rem', color: '#0f172a', whiteSpace: 'pre-line' }}>
                    {msg.content}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* MESSAGE COMPOSER */}
        <form onSubmit={handleSendMessage} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {replyTo && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', borderRadius: 8, background: '#dbeafe', fontSize: '0.82rem' }}>
              <span>Đang trả lời câu hỏi của <b>{replyTo.senderName}</b>: “{replyTo.content.slice(0, 70)}”</span>
              <button type="button" className="text-button" onClick={() => setReplyTo(null)}>Hủy trả lời</button>
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <select
              aria-label="Loại tin nhắn buổi học"
              value={msgKind}
              onChange={e => setMsgKind(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#ffffff' }}
            >
              <option value="chat">💬 Trao đổi chung</option>
              {!isTeacher && <option value="question">❓ Đặt câu hỏi cho Giáo viên</option>}
              {isTeacher && <option value="announcement">📌 Thông báo & Ghim</option>}
            </select>

            <input
              style={{ flex: 1, minWidth: 220, padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1' }}
              placeholder={
                !isTeacher && msgKind === 'question'
                  ? 'Nhập câu hỏi em chưa rõ để cô/thầy giải đáp...'
                  : 'Nhập nội dung trao đổi trực tuyến trong buổi học...'
              }
              value={msgContent}
              onChange={e => setMsgContent(e.target.value)}
            />

            <button type="submit" className="primary-button" disabled={busy || !msgContent.trim()}>
              <Send size={15} /> Gửi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
