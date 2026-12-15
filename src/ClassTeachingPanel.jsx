import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  BookMarked,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Film,
  Headphones,
  Image as ImageIcon,
  Play,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { CoursewareMediaGallery } from './CoursewareMediaViewer';
import LiveSessionInteractionPanel from './LiveSessionInteractionPanel';
import ClassStudentCaller from './ClassStudentCaller';
import { decodeQuestionText } from './QuestionFormComparison';
import './courseware.css';

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

const ATTENDANCE_OPTIONS = [
  { value: 'present', label: 'Có mặt' },
  { value: 'late', label: 'Đi muộn' },
  { value: 'excused', label: 'Vắng có phép' },
  { value: 'absent', label: 'Vắng không phép' },
];

export default function ClassTeachingPanel({ classId, classItem, api, disabled = false, onChanged, onError }) {
  const [classSyllabi, setClassSyllabi] = useState([]);
  const [allSyllabi, setAllSyllabi] = useState([]);
  const [sessionsHistory, setSessionsHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showInlineCaller, setShowInlineCaller] = useState(false);

  // Attach/Edit Class Syllabus modal state
  const [attachModal, setAttachModal] = useState(null); // null | { mode: 'create'|'edit', item? }
  const [attachForm, setAttachForm] = useState({
    syllabusId: '',
    startDate: '',
    endDate: '',
    scheduleNote: '',
    status: 'active',
  });
  const [savingAttach, setSavingAttach] = useState(false);

  // Active teaching session workspace
  const [activeSession, setActiveSession] = useState(null);
  const [attendanceDraft, setAttendanceDraft] = useState([]);
  const [teacherNotesDraft, setTeacherNotesDraft] = useState('');
  const [customDueDays, setCustomDueDays] = useState(3);
  const [busySession, setBusySession] = useState(false);

  // Schedule future session modal
  const [scheduleModal, setScheduleModal] = useState(null); // null | { classSyllabusId, syllabusSession }
  const [scheduleForm, setScheduleForm] = useState({
    scheduledAt: '',
    meetingUrl: '',
    autoGenerateJitsi: true,
  });

  async function loadTeachingData() {
    setLoading(true);
    try {
      const [csRes, sylRes, histRes] = await Promise.all([
        api(`/classes/${classId}/syllabi`),
        api('/syllabi'),
        api(`/classes/${classId}/sessions`),
      ]);
      setClassSyllabi(csRes?.items || []);
      setAllSyllabi(sylRes?.items || []);
      setSessionsHistory(histRes?.items || []);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTeachingData();
  }, [classId]);

  function hydrateActiveSession(detail) {
    setActiveSession(detail);
    setAttendanceDraft(
      (detail?.roster || []).map(r => ({
        studentId: r.studentId,
        nickname: r.nickname,
        username: r.username,
        status: r.status || 'present',
        note: r.note || '',
        onlineJoinedAt: r.onlineJoinedAt || null,
      }))
    );
    setTeacherNotesDraft(detail?.teacherNotes || '');
    setCustomDueDays(Number(detail?.homeworkDueDays) || 3);
  }

  function openAttachCreate() {
    setAttachForm({
      syllabusId: allSyllabi[0]?.id || '',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      scheduleNote: '',
      status: 'active',
    });
    setAttachModal({ mode: 'create' });
  }

  function openAttachEdit(cs) {
    setAttachForm({
      syllabusId: cs.syllabusId,
      startDate: cs.startDate || '',
      endDate: cs.endDate || '',
      scheduleNote: cs.scheduleNote || '',
      status: cs.status || 'active',
    });
    setAttachModal({ mode: 'edit', item: cs });
  }

  async function handleSaveAttach(e) {
    e.preventDefault();
    if (attachModal?.mode === 'create' && !attachForm.syllabusId) {
      onError?.('Hãy chọn giáo trình cần thêm vào lớp.');
      return;
    }
    setSavingAttach(true);
    try {
      if (attachModal.mode === 'edit') {
        await api(`/classes/${classId}/syllabi/${attachModal.item.id}`, {
          method: 'PUT',
          body: JSON.stringify(attachForm),
        });
        toast.success('Đã cập nhật thời gian dạy của giáo trình.');
      } else {
        await api(`/classes/${classId}/syllabi`, {
          method: 'POST',
          body: JSON.stringify(attachForm),
        });
        toast.success('Đã thêm giáo trình vào lớp học.');
      }
      setAttachModal(null);
      await loadTeachingData();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSavingAttach(false);
    }
  }

  async function handleRemoveClassSyllabus(cs) {
    if (!window.confirm(`Gỡ giáo trình "${cs.syllabusTitle}" khỏi lớp này? (Lịch sử các buổi đã dạy vẫn được giữ)`)) return;
    try {
      await api(`/classes/${classId}/syllabi/${cs.id}`, { method: 'DELETE' });
      toast.success('Đã gỡ giáo trình khỏi lớp.');
      await loadTeachingData();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleStartOrOpenLesson(classSyllabusId, syllabusSession) {
    setBusySession(true);
    try {
      const detail = await api(`/classes/${classId}/sessions`, {
        method: 'POST',
        body: JSON.stringify({
          classSyllabusId,
          syllabusSessionId: syllabusSession.id,
        }),
      });
      hydrateActiveSession(detail);
      await loadTeachingData();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusySession(false);
    }
  }

  async function handleScheduleLesson(e) {
    e.preventDefault();
    if (!scheduleModal) return;
    setBusySession(true);
    try {
      const detail = await api(`/classes/${classId}/sessions`, {
        method: 'POST',
        body: JSON.stringify({
          classSyllabusId: scheduleModal.classSyllabusId,
          syllabusSessionId: scheduleModal.syllabusSession.id,
          status: 'scheduled',
          scheduledAt: scheduleForm.scheduledAt ? new Date(scheduleForm.scheduledAt).toISOString() : null,
          meetingUrl: scheduleForm.meetingUrl,
          autoGenerateJitsi: scheduleForm.autoGenerateJitsi && !scheduleForm.meetingUrl.trim(),
          notifyStudents: true,
        }),
      });
      setScheduleModal(null);
      toast.success(`Đã lên lịch buổi học "${detail.title}" và gửi thông báo cho học sinh!`);
      await loadTeachingData();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusySession(false);
    }
  }

  async function handleOpenExistingSession(sessionId) {
    setBusySession(true);
    try {
      const detail = await api(`/class-sessions/${sessionId}`);
      hydrateActiveSession(detail);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusySession(false);
    }
  }

  function updateStudentAttendance(studentId, patch) {
    setAttendanceDraft(prev =>
      prev.map(row => (row.studentId === studentId ? { ...row, ...patch } : row))
    );
  }

  function markAllPresent() {
    setAttendanceDraft(prev => prev.map(row => ({ ...row, status: 'present' })));
  }

  async function handleSaveAttendance() {
    if (!activeSession) return;
    setBusySession(true);
    try {
      const updated = await api(`/class-sessions/${activeSession.id}/attendance`, {
        method: 'PUT',
        body: JSON.stringify({
          attendance: attendanceDraft,
          teacherNotes: teacherNotesDraft,
        }),
      });
      hydrateActiveSession(updated);
      toast.success('Đã lưu điểm danh và ghi chú buổi học.');
      await loadTeachingData();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusySession(false);
    }
  }

  async function handleFinishSession() {
    if (!activeSession) return;
    const qCount = activeSession.questions?.length || 0;
    const confirmMsg = qCount > 0 && !activeSession.homeworkAssignmentId
      ? `Kết thúc buổi học "${activeSession.title}"?\nHệ thống sẽ lưu điểm danh và TỰ ĐỘNG GIAO bài tập gồm ${qCount} câu hỏi cho toàn bộ học sinh của lớp.`
      : `Kết thúc buổi học "${activeSession.title}" và chốt điểm danh?`;
    if (!window.confirm(confirmMsg)) return;

    setBusySession(true);
    try {
      const finished = await api(`/class-sessions/${activeSession.id}/finish`, {
        method: 'POST',
        body: JSON.stringify({
          attendance: attendanceDraft,
          teacherNotes: teacherNotesDraft,
          homeworkDueDays: Math.max(1, Number(customDueDays) || 3),
        }),
      });
      hydrateActiveSession(finished);
      if (finished.autoAssignedHomework) {
        toast.success(`Đã kết thúc buổi học & tự động giao bài tập "${finished.homeworkAssignment?.title}" cho học sinh!`);
      } else {
        toast.success('Đã kết thúc buổi học và lưu điểm danh.');
      }
      await loadTeachingData();
      onChanged?.();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusySession(false);
    }
  }

  // =========================================================================
  // ACTIVE TEACHING & ATTENDANCE WORKSPACE VIEW
  // =========================================================================
  if (activeSession) {
    const presentCount = attendanceDraft.filter(r => r.status === 'present').length;
    const lateCount = attendanceDraft.filter(r => r.status === 'late').length;
    const excusedCount = attendanceDraft.filter(r => r.status === 'excused').length;
    const absentCount = attendanceDraft.filter(r => r.status === 'absent').length;
    const isCompleted = activeSession.status === 'completed';

    return (
      <div className="cw-page">
        <div className="cw-card">
          <div className="cw-card-head">
            <div>
              <button
                type="button"
                className="text-button"
                style={{ paddingLeft: 0, marginBottom: 6 }}
                onClick={() => setActiveSession(null)}
              >
                <ArrowLeft size={16} /> Quay lại danh sách giáo trình của lớp
              </button>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <span className="cw-session-num">Buổi {activeSession.sessionNumber}</span>
                <h2 style={{ margin: 0, fontSize: '1.3rem' }}>{activeSession.title}</h2>
                <span className={`cw-badge ${isCompleted ? 'green' : 'amber'}`}>
                  {isCompleted ? '✓ Đã hoàn thành buổi dạy' : '● Đang giảng dạy'}
                </span>
              </div>
              <p className="muted-copy" style={{ margin: '6px 0 0' }}>
                {activeSession.syllabusTitle ? `Giáo trình: ${activeSession.syllabusTitle} · ` : ''}
                Bắt đầu: {formatDateTime(activeSession.taughtAt)}
                {activeSession.endedAt ? ` · Kết thúc: ${formatDateTime(activeSession.endedAt)}` : ''}
              </p>
            </div>

            <div className="cw-header-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowInlineCaller(v => !v)}
              >
                🛸 {showInlineCaller ? 'Ẩn Game Gọi Tên' : 'Game Gọi Tên / UFO'}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={handleSaveAttendance}
                disabled={busySession || disabled}
              >
                <Save size={16} /> Lưu điểm danh
              </button>
              {!isCompleted && (
                <button
                  type="button"
                  className="primary-button"
                  style={{ background: '#16a34a' }}
                  onClick={handleFinishSession}
                  disabled={busySession || disabled}
                >
                  <CheckCircle2 size={17} /> Kết thúc buổi học & Giao bài tập tự động
                </button>
              )}
            </div>
          </div>

          {(activeSession.objectives || activeSession.summary || activeSession.syllabusTeachingNotes) && (
            <div className="cw-kpi-grid" style={{ marginTop: 12 }}>
              {activeSession.objectives && (
                <div className="cw-kpi-card accent-blue">
                  <span>Mục tiêu buổi học</span>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#0f172a' }}>{activeSession.objectives}</p>
                </div>
              )}
              {activeSession.summary && (
                <div className="cw-kpi-card accent-green">
                  <span>Tóm tắt nội dung bài dạy</span>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#0f172a' }}>{activeSession.summary}</p>
                </div>
              )}
              {activeSession.syllabusTeachingNotes && (
                <div className="cw-kpi-card accent-purple">
                  <span>Ghi chú sư phạm từ giáo trình</span>
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#0f172a' }}>{activeSession.syllabusTeachingNotes}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* LIVE ONLINE INTERACTION ROOM (Video Link, Hand Raise, Quick Polls, Real-time Q&A) */}
        <LiveSessionInteractionPanel
          sessionId={activeSession.id}
          materials={activeSession.materials || []}
          role="teacher"
          api={api}
          onSessionStateChange={() => handleOpenExistingSession(activeSession.id)}
          onError={onError}
        />

        {showInlineCaller && (
          <div className="cw-card">
            <ClassStudentCaller
              classId={classId}
              teacherId={classItem?.teacherId || 'teacher'}
              students={(activeSession.roster || []).map(st => ({
                studentId: st.studentId,
                nickname: st.nickname,
                username: st.username || '',
              }))}
              api={api}
              onError={onError}
            />
          </div>
        )}

        {/* 1. LESSON MULTIMEDIA MATERIALS FOR TEACHING */}
        <div className="cw-card">
          <div className="cw-card-head">
            <h3>1. Tài liệu giảng dạy của buổi học (Ảnh · Video · Audio)</h3>
            <span className="cw-badge blue">{activeSession.materials?.length || 0} tài liệu</span>
          </div>
          <CoursewareMediaGallery materials={activeSession.materials || []} />
        </div>

        {/* 2. CLASS SESSION ATTENDANCE */}
        <div className="cw-card">
          <div className="cw-card-head">
            <div>
              <h3>2. Điểm danh học sinh theo buổi học ({attendanceDraft.length} học sinh)</h3>
              <div className="cw-badge-row" style={{ marginTop: 6 }}>
                <span className="cw-badge green">Có mặt: {presentCount}</span>
                <span className="cw-badge amber">Đi muộn: {lateCount}</span>
                <span className="cw-badge blue">Vắng có phép: {excusedCount}</span>
                <span className="cw-badge red">Vắng không phép: {absentCount}</span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="secondary-button"
                onClick={markAllPresent}
                disabled={busySession || disabled}
              >
                <ClipboardCheck size={16} /> Đánh dấu tất cả Có mặt
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={handleSaveAttendance}
                disabled={busySession || disabled}
              >
                <Save size={16} /> Lưu điểm danh
              </button>
            </div>
          </div>

          <div className="table-scroll">
            <table className="class-roster-table">
              <thead>
                <tr>
                  <th>Học sinh</th>
                  <th>Trạng thái điểm danh</th>
                  <th>Nhận xét / Ghi chú buổi học cho học sinh</th>
                </tr>
              </thead>
              <tbody>
                {attendanceDraft.map(row => (
                  <tr key={row.studentId}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong>{row.nickname}</strong>
                        {row.onlineJoinedAt && (
                          <span className="cw-badge green" title={`Vào lớp lúc ${formatDateTime(row.onlineJoinedAt)}`}>
                            🟢 Online
                          </span>
                        )}
                        <button
                          type="button"
                          className="cw-level-chip"
                          style={{ padding: '2px 8px', fontSize: '0.74rem', background: '#fef3c7', borderColor: '#f59e0b', color: '#92400e' }}
                          disabled={busySession || disabled}
                          onClick={async () => {
                            try {
                              await api(`/classes/${classId}/points`, {
                                method: 'POST',
                                body: JSON.stringify({
                                  studentIds: [row.studentId],
                                  classSessionId: activeSession.id,
                                  points: 1,
                                  category: 'participation',
                                  reason: `Phát biểu tích cực trong "${activeSession.title}"`,
                                }),
                              });
                              toast.success(`Đã thưởng +1 🌟 Sao cho ${row.nickname}!`);
                            } catch (err) {
                              onError?.(err.message);
                            }
                          }}
                        >
                          🌟 +1 Sao
                        </button>
                      </div>
                      {row.username && <div style={{ fontSize: '0.78rem', color: '#64748b' }}>@{row.username}</div>}
                    </td>
                    <td>
                      <div className="cw-attendance-pills">
                        {ATTENDANCE_OPTIONS.map(opt => (
                          <button
                            key={opt.value}
                            type="button"
                            className={`cw-att-btn ${opt.value} ${row.status === opt.value ? 'active' : ''}`}
                            onClick={() => updateStudentAttendance(row.studentId, { status: opt.value })}
                            disabled={busySession || disabled}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td>
                      <input
                        placeholder="VD: Phát biểu tích cực / Cần ôn lại từ vựng..."
                        value={row.note}
                        onChange={e => updateStudentAttendance(row.studentId, { note: e.target.value })}
                        disabled={busySession || disabled}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                      />
                    </td>
                  </tr>
                ))}
                {attendanceDraft.length === 0 && (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', padding: 18, color: '#64748b' }}>
                      Lớp hiện chưa có học sinh chính thức (đã duyệt). Hãy thêm hoặc duyệt học sinh ở tab Học sinh.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <label className="field" style={{ marginTop: 14 }}>
            Nhật ký chung của giáo viên cho buổi dạy này
            <textarea
              rows={2}
              placeholder="Ghi chú tiến độ lớp, phần cần lưu ý cho buổi tiếp theo..."
              value={teacherNotesDraft}
              onChange={e => setTeacherNotesDraft(e.target.value)}
            />
          </label>
        </div>

        {/* 3. AUTO-HOMEWORK FROM SYLLABUS SESSION */}
        <div className="cw-card">
          <div className="cw-card-head">
            <h3>3. Bài tập về nhà theo buổi giáo trình</h3>
            <span className="cw-badge amber">{activeSession.questions?.length || 0} câu hỏi trong giáo trình</span>
          </div>

          {activeSession.homeworkAssignment ? (
            <div className="cw-homework-callout">
              <div>
                <span className="cw-badge green" style={{ marginBottom: 6 }}>✓ Đã tự động giao cho cả lớp</span>
                <h4 style={{ margin: '4px 0', fontSize: '1.05rem', color: '#0f172a' }}>
                  {activeSession.homeworkAssignment.title}
                </h4>
                <p className="muted-copy" style={{ margin: 0, fontSize: '0.86rem' }}>
                  {activeSession.homeworkAssignment.questionCount} câu hỏi · Hạn nộp:{' '}
                  {formatDateTime(activeSession.homeworkAssignment.dueAt)} · Đã có{' '}
                  <b>{activeSession.homeworkAssignment.submittedStudentsCount || 0}</b> học sinh nộp bài
                </p>
              </div>
              <Link
                className="primary-button"
                to={`/teacher/assignments?classId=${encodeURIComponent(classId)}`}
              >
                Xem tiến độ & bảng điểm BTVN →
              </Link>
            </div>
          ) : (activeSession.questions?.length || 0) > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="cw-homework-callout">
                <div>
                  <strong>Sẵn sàng tự động giao {activeSession.questions.length} câu hỏi khi kết thúc buổi học</strong>
                  <p className="muted-copy" style={{ margin: '4px 0 0', fontSize: '0.86rem' }}>
                    Ngay khi bạn bấm <b>Kết thúc buổi học & Giao bài tập tự động</b>, bài tập sẽ xuất hiện trong mục Buổi đã học và Bài tập của học sinh.
                  </p>
                </div>
                {!isCompleted && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      Hạn nộp (ngày):
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={customDueDays}
                        onChange={e => setCustomDueDays(e.target.value)}
                        style={{ width: 70, marginLeft: 8, padding: '6px 8px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                      />
                    </label>
                    <button
                      type="button"
                      className="primary-button"
                      style={{ background: '#16a34a' }}
                      onClick={handleFinishSession}
                      disabled={busySession || disabled}
                    >
                      <CheckCircle2 size={16} /> Kết thúc buổi & Giao bài
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeSession.questions.map((q, idx) => (
                  <div
                    key={q.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 9,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.86rem',
                    }}
                  >
                    <b>Câu {idx + 1}:</b> {decodeQuestionText(q.question)}{' '}
                    <span style={{ color: '#64748b' }}>({q.subject} · {q.grade} · {q.level})</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="muted-copy" style={{ margin: 0 }}>
              Buổi học này trong giáo trình chưa gắn câu hỏi bài tập. Khi kết thúc buổi sẽ chỉ lưu nhật ký buổi học và điểm danh.
            </p>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // DEFAULT OVERVIEW: ATTACHED CLASS SYLLABI + LESSON PICKER + SESSION HISTORY
  // =========================================================================
  return (
    <div className="cw-page">
      <div className="cw-card">
        <div className="cw-card-head">
          <div>
            <h2>Giáo trình giảng dạy của lớp ({classSyllabi.length})</h2>
            <p className="muted-copy" style={{ margin: '4px 0 0' }}>
              Một lớp có thể gắn nhiều giáo trình với thời gian và lịch dạy khác nhau. Chọn bài học bên dưới để bắt đầu giảng dạy và điểm danh.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="secondary-button" to="/teacher/syllabi">
              <BookMarked size={16} /> Soạn / Quản lý kho giáo trình
            </Link>
            {!disabled && (
              <button type="button" className="primary-button" onClick={openAttachCreate}>
                <Plus size={16} /> Thêm giáo trình vào lớp
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <p className="muted-copy">Đang tải giáo trình của lớp...</p>
        ) : classSyllabi.length === 0 ? (
          <div className="empty">
            Lớp <b>{classItem?.name}</b> chưa gắn giáo trình nào. Hãy bấm <b>+ Thêm giáo trình vào lớp</b> để lên lịch giảng dạy theo từng buổi.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {classSyllabi.map(cs => {
              const pct = cs.totalSessions > 0 ? Math.round((cs.completedSessionsCount / cs.totalSessions) * 100) : 0;
              return (
                <article
                  key={cs.id}
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: 16,
                    padding: 16,
                    background: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '1.1rem', color: '#0f172a' }}>{cs.syllabusTitle}</strong>
                        <span className="cw-badge blue">{cs.subject}</span>
                        {cs.grade && <span className="cw-badge">{cs.grade}</span>}
                        <span className={`cw-badge ${cs.status === 'completed' ? 'green' : cs.status === 'paused' ? 'amber' : 'blue'}`}>
                          {cs.status === 'completed' ? 'Đã hoàn thành' : cs.status === 'paused' ? 'Tạm dừng' : 'Đang giảng dạy'}
                        </span>
                      </div>

                      <div className="cw-badge-row" style={{ marginTop: 6 }}>
                        <span className="cw-badge purple">
                          <Calendar size={12} /> Thời gian dạy: {cs.startDate || 'Chưa đặt'} → {cs.endDate || 'Đang mở'}
                        </span>
                        {cs.scheduleNote && (
                          <span className="cw-badge amber">
                            <Clock size={12} /> Lịch học: {cs.scheduleNote}
                          </span>
                        )}
                        {(cs.levels || []).map(l => (
                          <span key={l.levelId} className="cw-badge">{l.pathLabel}</span>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => openAttachEdit(cs)}
                      >
                        <Edit3 size={14} /> Đổi lịch dạy
                      </button>
                      <button
                        type="button"
                        className="cw-icon-btn danger"
                        onClick={() => handleRemoveClassSyllabus(cs)}
                        aria-label={`Gỡ giáo trình ${cs.syllabusTitle}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 4 }}>
                      <span>Tiến độ hoàn thành giáo trình: <b>{cs.completedSessionsCount}/{cs.totalSessions} buổi</b></span>
                      <strong>{pct}%</strong>
                    </div>
                    <div className="cw-progress-track">
                      <div className="cw-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* Lessons inside this syllabus to pick & teach */}
                  <div className="cw-session-list">
                    {(cs.sessions || []).map(ss => {
                      const taught = ss.taughtSession;
                      return (
                        <div
                          key={ss.id}
                          className="cw-session-item"
                          style={{ padding: '11px 14px', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span className="cw-session-num">Buổi {ss.sessionNumber}</span>
                              <strong>{ss.title}</strong>
                              {taught?.status === 'completed' && (
                                <span className="cw-badge green">✓ Đã dạy ({taught.attendedCount} HS học)</span>
                              )}
                              {taught?.status === 'in_progress' && (
                                <span className="cw-badge amber">● Đang dạy trực tuyến</span>
                              )}
                              {taught?.status === 'scheduled' && (
                                <span className="cw-badge purple">
                                  📅 Đã lên lịch {taught.scheduledAt ? formatDateTime(taught.scheduledAt) : ''}
                                </span>
                              )}
                              {taught?.homeworkAssignmentId && (
                                <span className="cw-badge blue">Đã giao BTVN</span>
                              )}
                            </div>
                            <small style={{ color: '#64748b' }}>
                              {ss.materialCount || 0} tài liệu (Ảnh/Video/Audio) · {ss.questionCount || 0} câu bài tập cuối buổi
                            </small>
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {!taught && (
                              <button
                                type="button"
                                className="secondary-button"
                                disabled={busySession || disabled}
                                onClick={() => {
                                  const tmr = new Date(Date.now() + 86400000);
                                  tmr.setHours(19, 0, 0, 0);
                                  const pad = n => String(n).padStart(2, '0');
                                  setScheduleForm({
                                    scheduledAt: `${tmr.getFullYear()}-${pad(tmr.getMonth() + 1)}-${pad(tmr.getDate())}T19:00`,
                                    meetingUrl: '',
                                    autoGenerateJitsi: true,
                                  });
                                  setScheduleModal({ classSyllabusId: cs.id, syllabusSession: ss });
                                }}
                              >
                                <Calendar size={14} /> Lên lịch trước
                              </button>
                            )}
                            <button
                              type="button"
                              className={taught?.status === 'completed' ? 'secondary-button' : 'primary-button'}
                              disabled={busySession || disabled}
                              onClick={() => handleStartOrOpenLesson(cs.id, ss)}
                            >
                              <Play size={15} />
                              {!taught
                                ? 'Chọn bài để dạy & Điểm danh'
                                : taught.status === 'scheduled'
                                ? 'Mở phòng & Bắt đầu dạy'
                                : taught.status === 'in_progress'
                                ? 'Tiếp tục dạy & Điểm danh'
                                : 'Xem lại buổi dạy & Điểm danh'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {(cs.sessions || []).length === 0 && (
                      <p className="muted-copy" style={{ margin: 0 }}>
                        Giáo trình này chưa có buổi học nào. Hãy vào <Link to="/teacher/syllabi">Quản lý giáo trình</Link> để soạn buổi học.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* TAUGHT SESSIONS LOG */}
      <div className="cw-card">
        <div className="cw-card-head">
          <h3>Nhật ký các buổi đã dạy của lớp ({sessionsHistory.length})</h3>
        </div>
        <div className="table-scroll">
          <table className="class-roster-table">
            <thead>
              <tr>
                <th>Buổi học</th>
                <th>Giáo trình</th>
                <th>Thời gian dạy</th>
                <th>Điểm danh</th>
                <th>Trạng thái</th>
                <th>Bài tập tự động</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {sessionsHistory.map(sess => (
                <tr key={sess.id}>
                  <td>
                    <strong>Buổi {sess.sessionNumber}: {sess.title}</strong>
                  </td>
                  <td>{sess.syllabusTitle || '—'}</td>
                  <td>{formatDateTime(sess.taughtAt)}</td>
                  <td>
                    <span className="cw-badge green">Có mặt: {Number(sess.presentCount || 0) + Number(sess.lateCount || 0)}</span>{' '}
                    <span className="cw-badge red">Vắng: {Number(sess.absentCount || 0) + Number(sess.excusedCount || 0)}</span>
                  </td>
                  <td>
                    <span className={`cw-badge ${sess.status === 'completed' ? 'green' : 'amber'}`}>
                      {sess.status === 'completed' ? 'Đã kết thúc' : 'Đang dạy'}
                    </span>
                  </td>
                  <td>
                    {sess.homeworkAssignmentId ? (
                      <span className="cw-badge blue" title={sess.homeworkTitle}>✓ Đã tự động giao</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>Chưa giao</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => handleOpenExistingSession(sess.id)}
                      disabled={busySession}
                    >
                      Mở chi tiết
                    </button>
                  </td>
                </tr>
              ))}
              {sessionsHistory.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 18, color: '#64748b' }}>
                    Lớp chưa bắt đầu buổi dạy nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SCHEDULE FUTURE SESSION MODAL */}
      {scheduleModal && (
        <div className="cw-modal-backdrop" onClick={() => !busySession && setScheduleModal(null)}>
          <form className="cw-modal narrow" onClick={e => e.stopPropagation()} onSubmit={handleScheduleLesson}>
            <div className="cw-modal-header">
              <h2>Lên lịch buổi học trực tuyến: {scheduleModal.syllabusSession.title}</h2>
              <button type="button" className="secondary-button" onClick={() => setScheduleModal(null)}>Đóng</button>
            </div>
            <div className="cw-modal-body">
              <label className="field">
                Thời gian dự kiến diễn ra *
                <input
                  type="datetime-local"
                  required
                  value={scheduleForm.scheduledAt}
                  onChange={e => setScheduleForm({ ...scheduleForm, scheduledAt: e.target.value })}
                />
              </label>
              <label className="field">
                Link phòng học Video (Zoom / Google Meet / Teams — để trống nếu tự tạo Jitsi)
                <input
                  placeholder="https://meet.google.com/..."
                  value={scheduleForm.meetingUrl}
                  onChange={e => setScheduleForm({ ...scheduleForm, meetingUrl: e.target.value })}
                />
              </label>
              <label className="cw-check-label">
                <input
                  type="checkbox"
                  checked={scheduleForm.autoGenerateJitsi}
                  onChange={e => setScheduleForm({ ...scheduleForm, autoGenerateJitsi: e.target.checked })}
                />
                Tự động tạo link phòng Video Jitsi miễn phí nếu chưa dán link riêng
              </label>
            </div>
            <div className="cw-modal-footer">
              <button type="button" className="secondary-button" onClick={() => setScheduleModal(null)}>Hủy</button>
              <button type="submit" className="primary-button" disabled={busySession}>
                Lưu lịch & Thông báo học sinh
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ATTACH / EDIT CLASS SYLLABUS SCHEDULE MODAL */}
      {attachModal && (
        <div className="cw-modal-backdrop" onClick={() => !savingAttach && setAttachModal(null)}>
          <form className="cw-modal narrow" onClick={e => e.stopPropagation()} onSubmit={handleSaveAttach}>
            <div className="cw-modal-header">
              <h2>
                {attachModal.mode === 'edit'
                  ? `Cập nhật lịch dạy: ${attachModal.item?.syllabusTitle}`
                  : 'Thêm giáo trình cho lớp học'}
              </h2>
              <button type="button" className="secondary-button" onClick={() => setAttachModal(null)} disabled={savingAttach}>
                Đóng
              </button>
            </div>
            <div className="cw-modal-body">
              {attachModal.mode === 'create' && (
                <label className="field">
                  Chọn giáo trình *
                  <select
                    required
                    aria-label="Chọn giáo trình để thêm vào lớp"
                    value={attachForm.syllabusId}
                    onChange={e => setAttachForm({ ...attachForm, syllabusId: e.target.value })}
                  >
                    <option value="">-- Chọn giáo trình --</option>
                    {allSyllabi.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.subject} · {s.sessionCount || 0} buổi)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="cw-filter-bar">
                <label>
                  Ngày bắt đầu dạy
                  <input
                    type="date"
                    value={attachForm.startDate}
                    onChange={e => setAttachForm({ ...attachForm, startDate: e.target.value })}
                  />
                </label>
                <label>
                  Ngày kết thúc dự kiến
                  <input
                    type="date"
                    value={attachForm.endDate}
                    onChange={e => setAttachForm({ ...attachForm, endDate: e.target.value })}
                  />
                </label>
              </div>

              <label className="field">
                Khung thời gian / Ca dạy của giáo trình này
                <input
                  placeholder="VD: Thứ 3 & Thứ 5 (18:00 - 19:30) - Học kỳ 1"
                  value={attachForm.scheduleNote}
                  onChange={e => setAttachForm({ ...attachForm, scheduleNote: e.target.value })}
                />
              </label>

              <label className="field">
                Trạng thái triển khai
                <select
                  value={attachForm.status}
                  onChange={e => setAttachForm({ ...attachForm, status: e.target.value })}
                >
                  <option value="active">Đang giảng dạy</option>
                  <option value="paused">Tạm dừng</option>
                  <option value="completed">Đã hoàn thành</option>
                </select>
              </label>
            </div>
            <div className="cw-modal-footer">
              <button type="button" className="secondary-button" onClick={() => setAttachModal(null)} disabled={savingAttach}>
                Hủy
              </button>
              <button type="submit" className="primary-button" disabled={savingAttach}>
                {savingAttach ? 'Đang lưu...' : attachModal.mode === 'edit' ? 'Lưu lịch dạy' : 'Thêm giáo trình vào lớp'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
