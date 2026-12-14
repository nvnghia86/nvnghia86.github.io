import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Film,
  GraduationCap,
  Headphones,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Video,
} from 'lucide-react';
import {
  CoursewareMediaGallery,
  attendanceBadgeClass,
  attendanceLabel,
} from './CoursewareMediaViewer';
import LiveSessionInteractionPanel from './LiveSessionInteractionPanel';
import ClassFeedPanel from './ClassFeedPanel';
import StudentHomework from './StudentHomework';
import { SessionFlashcardWidget } from './StudentLearningHub';
import './courseware.css';

const API = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function defaultPortalRequest(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(payload.error?.message || payload.error || 'Không thể hoàn tất yêu cầu.');
  }
  return payload.success === true && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

function formatDateTime(value) {
  if (!value) return 'Không giới hạn';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

function readInitialSessionQuery() {
  if (typeof window === 'undefined') return '';
  const hashIdx = (window.location.hash || '').indexOf('?');
  const raw = hashIdx >= 0 ? window.location.hash.slice(hashIdx + 1) : (window.location.search || '').replace(/^\?/, '');
  return (new URLSearchParams(raw).get('sessionId') || '').trim();
}

export default function StudentClassesPortal({ student, api = defaultPortalRequest, onError }) {
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [overview, setOverview] = useState({
    classes: [],
    summary: {
      joinedClassCount: 0,
      totalSessions: 0,
      learnedSessionsCount: 0,
      presentCount: 0,
      lateCount: 0,
      absentCount: 0,
      pendingHomeworkCount: 0,
      completedHomeworkCount: 0,
    },
    items: [],
  });
  const [loading, setLoading] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [portalTab, setPortalTab] = useState('sessions'); // 'sessions' | 'feed'
  const [feedClassId, setFeedClassId] = useState('');
  const [search, setSearch] = useState('');

  // Selected session detail & active homework player
  const [activeSession, setActiveSession] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [doingAssignmentId, setDoingAssignmentId] = useState('');

  async function loadStudentSessions() {
    if (!student?.id) return;
    setLoading(true);
    try {
      const qs = selectedClassId ? `?classId=${encodeURIComponent(selectedClassId)}` : '';
      const res = await api(`/student/sessions${qs}`);
      if (res) setOverview(res);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStudentSessions();
  }, [student?.id, selectedClassId]);

  useEffect(() => {
    if (!student?.id) return;
    const initSessionId = readInitialSessionQuery();
    if (initSessionId) {
      openSessionDetail(initSessionId);
    }
  }, [student?.id]);

  async function openSessionDetail(sessionId) {
    setLoadingDetail(true);
    try {
      const detail = await api(`/student/sessions/${sessionId}`);
      setActiveSession(detail);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleJoinClass(e) {
    e.preventDefault();
    if (!student) {
      onError?.('Hãy đăng nhập học sinh trước khi tham gia lớp.');
      return;
    }
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) return;
    setJoining(true);
    try {
      const res = await api('/classes/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: cleaned }),
      });
      setInviteCode('');
      toast.success(`Đã gửi yêu cầu tham gia lớp ${res?.class?.name || cleaned}. Chờ giáo viên duyệt nhé!`);
      await loadStudentSessions();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setJoining(false);
    }
  }

  const filteredSessions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (overview.items || []).filter(item => {
      if (!q) return true;
      return `${item.title} ${item.syllabusTitle || ''} ${item.className || ''}`.toLowerCase().includes(q);
    });
  }, [overview.items, search]);

  if (!student) {
    return (
      <section className="content-page">
        <p className="eyebrow">KHÔNG GIAN LỚP HỌC HỌC SINH</p>
        <h1>Lớp học & Các buổi đã học</h1>
        <p className="muted-copy">Hãy đăng nhập tài khoản học sinh để xem các lớp học, tài liệu buổi học và làm bài tập được giao.</p>
      </section>
    );
  }

  // Launch full-screen StudentHomework directly when student clicks to do/review session homework
  if (doingAssignmentId) {
    return (
      <StudentHomework
        student={student}
        apiClient={api}
        onError={onError}
        initialAssignmentId={doingAssignmentId}
        onBackToSession={() => {
          const currentSessionId = activeSession?.id;
          setDoingAssignmentId('');
          if (currentSessionId) openSessionDetail(currentSessionId);
          loadStudentSessions();
        }}
      />
    );
  }

  // =========================================================================
  // SESSION DETAIL VIEW (Lesson Info + Multimedia Materials + Assigned Homework)
  // =========================================================================
  if (activeSession) {
    const hw = activeSession.homework;
    return (
      <section className="content-page cw-page">
        <div>
          <button
            type="button"
            className="text-button"
            style={{ paddingLeft: 0, marginBottom: 8 }}
            onClick={() => setActiveSession(null)}
          >
            <ArrowLeft size={16} /> Quay lại danh sách các buổi đã học
          </button>

          <div className="cw-card">
            <div className="cw-card-head">
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                  <span className="cw-session-num">Buổi {activeSession.sessionNumber}</span>
                  <h1 style={{ margin: 0, fontSize: '1.45rem' }}>{activeSession.title}</h1>
                </div>
                <p className="muted-copy" style={{ margin: '6px 0 0' }}>
                  Lớp: <b>{activeSession.className}</b>
                  {activeSession.syllabusTitle ? ` · Giáo trình: ${activeSession.syllabusTitle}` : ''}
                  {activeSession.teacherName ? ` · Giáo viên: ${activeSession.teacherName}` : ''}
                  {' · '}Ngày học: {formatDateTime(activeSession.taughtAt)}
                </p>
              </div>
              <div className="cw-badge-row">
                <span className={`cw-badge ${attendanceBadgeClass(activeSession.myAttendanceStatus)}`}>
                  Điểm danh: {attendanceLabel(activeSession.myAttendanceStatus)}
                </span>
                <span className={`cw-badge ${activeSession.status === 'completed' ? 'green' : 'amber'}`}>
                  {activeSession.status === 'completed' ? 'Buổi học đã hoàn thành' : 'Buổi học đang diễn ra'}
                </span>
              </div>
            </div>

            {activeSession.myAttendanceNote && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: '#fefce8',
                  border: '1px solid #fde047',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  marginBottom: 12,
                }}
              >
                <MessageSquare size={18} style={{ color: '#ca8a04', marginTop: 2 }} />
                <div>
                  <strong style={{ color: '#854d0e', fontSize: '0.88rem' }}>Nhận xét của giáo viên dành cho em:</strong>
                  <p style={{ margin: '2px 0 0', color: '#713f12', fontSize: '0.9rem' }}>{activeSession.myAttendanceNote}</p>
                </div>
              </div>
            )}

            {(activeSession.objectives || activeSession.summary) ? (
              <div className="cw-kpi-grid">
                {activeSession.objectives && (
                  <div className="cw-kpi-card accent-blue">
                    <span>Mục tiêu cần nắm vững</span>
                    <p style={{ margin: 0, fontSize: '0.92rem', color: '#0f172a', whiteSpace: 'pre-line' }}>
                      {activeSession.objectives}
                    </p>
                  </div>
                )}
                {activeSession.summary && (
                  <div className="cw-kpi-card accent-green">
                    <span>Tóm tắt nội dung buổi học</span>
                    <p style={{ margin: 0, fontSize: '0.92rem', color: '#0f172a', whiteSpace: 'pre-line' }}>
                      {activeSession.summary}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="muted-copy" style={{ margin: 0 }}>
                Hãy xem lại các tài liệu bài giảng và hoàn thành bài tập của buổi học bên dưới nhé!
              </p>
            )}
          </div>
        </div>

        {/* LIVE ONLINE INTERACTION PANEL (Online Attendance Check-in, Video Room, Hand Raise, Quick Poll, Real-time Q&A) */}
        <LiveSessionInteractionPanel
          sessionId={activeSession.id}
          role="student"
          api={api}
          materials={activeSession.materials || []}
          onSessionStateChange={() => openSessionDetail(activeSession.id)}
          onError={onError}
        />

        {/* MULTIMEDIA MATERIALS */}
        <div className="cw-card">
          <div className="cw-card-head">
            <h2>Tài liệu buổi học ({activeSession.materials?.length || 0})</h2>
            <span className="cw-badge blue">Ảnh · Video · Audio</span>
          </div>
          <CoursewareMediaGallery materials={activeSession.materials || []} />
        </div>

        {/* SESSION VOCABULARY FLASHCARDS (SRS) */}
        <SessionFlashcardWidget flashcards={activeSession.flashcards || []} api={api} />

        {/* ASSIGNED HOMEWORK OF THIS SESSION */}
        <div className="cw-card">
          <div className="cw-card-head">
            <h2>Bài tập được giao của buổi học</h2>
          </div>

          {hw ? (
            <div className="cw-homework-callout">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="cw-badge-row">
                  {hw.submitted ? (
                    <span className="cw-badge green">
                      ✓ Đã hoàn thành · Điểm cao nhất: {hw.bestScore10}/10 ({hw.bestScore}/{hw.bestTotal} câu)
                    </span>
                  ) : hw.isOverdue ? (
                    <span className="cw-badge red">Đã quá hạn nộp</span>
                  ) : (
                    <span className="cw-badge amber">Cần làm bài tập</span>
                  )}
                  <span className="cw-badge blue">{hw.questionCount} câu hỏi</span>
                  {hw.durationMinutes && <span className="cw-badge purple"><Clock size={12} /> {hw.durationMinutes} phút</span>}
                </div>

                <h3 style={{ margin: '4px 0 0', fontSize: '1.15rem', color: '#0f172a' }}>{hw.title}</h3>
                {hw.description && <p className="muted-copy" style={{ margin: 0 }}>{hw.description}</p>}
                <small style={{ color: '#475569' }}>
                  Hạn nộp: <b>{formatDateTime(hw.dueAt)}</b>
                  {hw.attemptCount > 0 ? ` · Số lần đã làm: ${hw.attemptCount}/${hw.maxAttempts}` : ''}
                </small>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setDoingAssignmentId(hw.assignmentId)}
                >
                  <ClipboardList size={17} />
                  {!hw.submitted
                    ? 'Làm bài tập buổi học ngay →'
                    : hw.canAttempt
                    ? 'Xem kết quả / Làm lại bài →'
                    : 'Xem kết quả & Đáp án →'}
                </button>
              </div>
            </div>
          ) : (
            <p className="muted-copy" style={{ margin: 0 }}>
              {activeSession.status === 'in_progress'
                ? 'Buổi học đang diễn ra. Bài tập sẽ tự động được giao ngay sau khi giáo viên kết thúc buổi học.'
                : 'Buổi học này không có bài tập về nhà.'}
            </p>
          )}
        </div>
      </section>
    );
  }

  // =========================================================================
  // MAIN STUDENT CLASSES & LEARNED SESSIONS OVERVIEW
  // =========================================================================
  return (
    <section className="content-page cw-page">
      <div className="cw-header-bar">
        <div>
          <p className="eyebrow">LỚP HỌC & NHẬT KÝ HỌC TẬP</p>
          <h1>Các buổi đã học & Lớp của em</h1>
          <p className="muted-copy">
            Xem danh sách các buổi đã học, ôn tập lại tài liệu Ảnh / Video / Audio của từng buổi và hoàn thành bài tập được giao.
          </p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={loadStudentSessions}
          disabled={loading}
        >
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>

      {/* JOIN CLASS BY INVITE CODE + MY CLASSES BAR */}
      <div className="cw-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <form onSubmit={handleJoinClass} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', flex: 1 }}>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <GraduationCap size={19} /> Tham gia lớp mới:
            </strong>
            <input
              required
              placeholder="Nhập mã mời lớp (VD: AB12CD)"
              value={inviteCode}
              onChange={e => setInviteCode(e.target.value.toUpperCase())}
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1', minWidth: 200 }}
            />
            <button type="submit" className="primary-button" disabled={joining}>
              <Plus size={16} /> {joining ? 'Đang gửi...' : 'Gửi yêu cầu'}
            </button>
          </form>

          {(overview.classes || []).length > 0 && (
            <div className="cw-badge-row">
              {overview.classes.map(cls => (
                <span
                  key={cls.classId}
                  className={`cw-badge ${cls.status === 'accepted' ? 'green' : cls.status === 'pending' ? 'amber' : 'red'}`}
                >
                  {cls.name}: {cls.status === 'accepted' ? 'Đã vào lớp' : cls.status === 'pending' ? 'Chờ GV duyệt' : 'Từ chối'}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* STUDENT LEARNING KPIs */}
      <div className="cw-kpi-grid">
        <div className="cw-kpi-card accent-blue">
          <span>Lớp đang theo học</span>
          <strong>{overview.summary?.joinedClassCount || 0}</strong>
          <small>Tổng {overview.summary?.totalSessions || 0} buổi lớp đã mở</small>
        </div>
        <div className="cw-kpi-card accent-green">
          <span>Số buổi em đã học</span>
          <strong>{overview.summary?.learnedSessionsCount || 0}</strong>
          <small>
            {overview.summary?.presentCount || 0} có mặt · {overview.summary?.lateCount || 0} đi muộn
          </small>
        </div>
        <div className="cw-kpi-card accent-amber">
          <span>Bài tập buổi cần làm</span>
          <strong>{overview.summary?.pendingHomeworkCount || 0}</strong>
          <small>Tự động giao sau mỗi buổi học</small>
        </div>
        <div className="cw-kpi-card accent-purple">
          <span>Bài tập buổi đã nộp</span>
          <strong>{overview.summary?.completedHomeworkCount || 0}</strong>
          <small>Chấm điểm tự động thang 10</small>
        </div>
      </div>

      {/* LIVE NOW BANNER */}
      {(overview.items || []).filter(s => s.status === 'in_progress').map(liveSess => (
        <div
          key={`live-${liveSess.id}`}
          className="cw-homework-callout"
          style={{ border: '2px solid #16a34a', background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)' }}
        >
          <div>
            <span className="cw-badge green" style={{ marginBottom: 6 }}>
              <Radio size={13} /> ĐANG HỌC TRỰC TUYẾN NGAY LÚC NÀY
            </span>
            <h3 style={{ margin: '4px 0', color: '#14532d' }}>
              {liveSess.className} — Buổi {liveSess.sessionNumber}: {liveSess.title}
            </h3>
            <small style={{ color: '#166534' }}>
              Giáo viên: {liveSess.teacherName || 'Giáo viên lớp'} · Vào phòng để tự động điểm danh, xem tài liệu, giơ tay và hỏi bài trực tiếp!
            </small>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {liveSess.meetingUrl && (
              <a
                href={liveSess.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-button"
              >
                <Video size={16} /> Mở Video Lớp học
              </a>
            )}
            <button
              type="button"
              className="primary-button"
              style={{ background: '#16a34a' }}
              onClick={() => openSessionDetail(liveSess.id)}
            >
              🟢 Vào buổi học trực tuyến ngay →
            </button>
          </div>
        </div>
      ))}

      {/* PORTAL TABS: SESSIONS & SCHEDULE vs CLASS FEED & COMMUNITY */}
      <div className="class-tabs" role="tablist" aria-label="Không gian lớp học học sinh">
        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'sessions'}
          onClick={() => setPortalTab('sessions')}
        >
          <BookOpen size={17} /> Buổi học & Lịch học ({filteredSessions.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={portalTab === 'feed'}
          onClick={() => {
            setPortalTab('feed');
            if (!feedClassId) {
              const firstAccepted = (overview.classes || []).find(c => c.status === 'accepted');
              if (firstAccepted) setFeedClassId(firstAccepted.classId);
            }
          }}
        >
          <Megaphone size={17} /> Bảng tin & Trao đổi lớp học
        </button>
      </div>

      {/* UPCOMING SCHEDULED SESSIONS */}
      {portalTab === 'sessions' && (overview.upcomingSessions || []).length > 0 && (
        <div className="cw-card" style={{ borderColor: '#c4b5fd', background: '#faf5ff' }}>
          <div className="cw-card-head">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#4c1d95' }}>
              <Calendar size={19} /> Lịch buổi học sắp tới ({overview.upcomingSessions.length})
            </h2>
          </div>
          <div className="cw-student-session-grid">
            {overview.upcomingSessions.map(up => (
              <article key={up.id} className="cw-student-session-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="cw-session-num">Buổi {up.sessionNumber}</span>
                    <span className="cw-badge purple">Sắp diễn ra</span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>{up.title}</h3>
                  <small style={{ color: '#64748b' }}>
                    Lớp <b>{up.className}</b> {up.syllabusTitle ? `· ${up.syllabusTitle}` : ''}
                  </small>
                  <small style={{ color: '#6d28d9', fontWeight: 600 }}>
                    🕒 Thời gian: {formatDateTime(up.scheduledAt || up.taughtAt)}
                  </small>
                </div>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => openSessionDetail(up.id)}
                >
                  Xem trước tài liệu & Phòng chờ →
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {portalTab === 'feed' && (
        <div>
          {(overview.classes || []).filter(c => c.status === 'accepted').length === 0 ? (
            <div className="cw-card">
              <div className="empty">Em cần tham gia và được giáo viên duyệt vào ít nhất 1 lớp để xem bảng tin trao đổi lớp học.</div>
            </div>
          ) : (
            <>
              {(overview.classes || []).filter(c => c.status === 'accepted').length > 1 && (
                <div className="cw-card" style={{ marginBottom: 14, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <strong>Chọn lớp để xem bảng tin & trao đổi:</strong>
                  <select
                    value={feedClassId || (overview.classes || []).find(c => c.status === 'accepted')?.classId || ''}
                    onChange={e => setFeedClassId(e.target.value)}
                    style={{ padding: '7px 12px', borderRadius: 9, border: '1px solid #cbd5e1' }}
                  >
                    {(overview.classes || [])
                      .filter(c => c.status === 'accepted')
                      .map(c => (
                        <option key={c.classId} value={c.classId}>{c.name}</option>
                      ))}
                  </select>
                </div>
              )}
              <ClassFeedPanel
                classId={feedClassId || (overview.classes || []).find(c => c.status === 'accepted')?.classId || ''}
                className={
                  (overview.classes || []).find(
                    c => c.classId === (feedClassId || (overview.classes || []).find(x => x.status === 'accepted')?.classId)
                  )?.name || ''
                }
                role="student"
                api={api}
                onError={onError}
              />
            </>
          )}
        </div>
      )}

      {/* LEARNED SESSIONS LIST */}
      {portalTab === 'sessions' && <div className="cw-card">
        <div className="cw-card-head">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={19} /> Nhật ký các buổi đã học ({filteredSessions.length})
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <select
              aria-label="Lọc buổi học theo lớp"
              value={selectedClassId}
              onChange={e => setSelectedClassId(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid #cbd5e1' }}
            >
              <option value="">Tất cả lớp của em</option>
              {(overview.classes || [])
                .filter(c => c.status === 'accepted')
                .map(c => (
                  <option key={c.classId} value={c.classId}>{c.name}</option>
                ))}
            </select>
            <input
              type="search"
              placeholder="Tìm tên buổi học, giáo trình..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1', minWidth: 210 }}
            />
          </div>
        </div>

        {loading || loadingDetail ? (
          <p className="muted-copy">Đang tải thông tin buổi học...</p>
        ) : filteredSessions.length === 0 ? (
          <div className="empty">
            Chưa có buổi học nào được ghi nhận. Khi giáo viên giảng dạy trên lớp, thông tin buổi học, tài liệu và bài tập sẽ hiển thị tại đây.
          </div>
        ) : (
          <div className="cw-student-session-grid">
            {filteredSessions.map(sess => {
              const hw = sess.homework;
              return (
                <article key={sess.id} className="cw-student-session-card">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className="cw-session-num">Buổi {sess.sessionNumber}</span>
                      <span className={`cw-badge ${attendanceBadgeClass(sess.myAttendanceStatus)}`}>
                        {attendanceLabel(sess.myAttendanceStatus)}
                      </span>
                    </div>

                    <h3 style={{ margin: 0, fontSize: '1.08rem', color: '#0f172a' }}>{sess.title}</h3>
                    <small style={{ color: '#64748b' }}>
                      Lớp <b>{sess.className}</b>
                      {sess.syllabusTitle ? ` · ${sess.syllabusTitle}` : ''}
                    </small>
                    <small style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Calendar size={13} /> {formatDateTime(sess.taughtAt)}
                    </small>

                    {sess.summary && (
                      <p className="muted-copy" style={{ margin: 0, fontSize: '0.85rem' }}>
                        {sess.summary.length > 110 ? `${sess.summary.slice(0, 110)}…` : sess.summary}
                      </p>
                    )}

                    <div className="cw-badge-row" style={{ marginTop: 4 }}>
                      <span className="cw-badge blue">
                        {sess.materialCount || 0} tài liệu
                        {(sess.materialTypes || []).includes('image') && <ImageIcon size={12} />}
                        {(sess.materialTypes || []).includes('video') && <Film size={12} />}
                        {(sess.materialTypes || []).includes('audio') && <Headphones size={12} />}
                      </span>
                      {hw ? (
                        hw.submitted ? (
                          <span className="cw-badge green">
                            <CheckCircle2 size={12} /> Đã làm BTVN · {hw.bestScore10}/10
                          </span>
                        ) : (
                          <span className={`cw-badge ${hw.isOverdue ? 'red' : 'amber'}`}>
                            BTVN: {hw.questionCount} câu ({hw.isOverdue ? 'Quá hạn' : 'Chưa làm'})
                          </span>
                        )
                      ) : (
                        <span className="cw-badge">Không có BTVN</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="primary-button"
                      style={{ flex: 1, justifyContent: 'center' }}
                      onClick={() => openSessionDetail(sess.id)}
                    >
                      Xem buổi học {hw && !hw.submitted ? '& Làm bài' : ''} <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>}
    </section>
  );
}
