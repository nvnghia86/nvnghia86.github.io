import TableAction from './TableAction';
import AssignmentDiscussionBox from './AssignmentDiscussionBox';
import { TeacherMultimodalGraderPanel } from './MultimodalHomeworkTools';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import './class-workspace-i18n';
import './homework-management.css';

const API = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function request(path, options = {}) {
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

const fillBlankTypes = new Set(['fill-in-blank', 'fill_in_blank', 'fill-blank', 'fill_blank', 'cloze']);

function promptOf(question) {
  return String(question?.question || question?.prompt || question?.text || '').trim();
}

function isFillBlank(question) {
  return fillBlankTypes.has(String(question?.type || '').toLowerCase())
    || (question?.type === 'essay' && (!Array.isArray(question?.options) || question.options.length === 0));
}

function answerOf(question) {
  if (question?.answerText !== undefined && question.answerText !== null) return String(question.answerText);
  if (question?.correctAnswer !== undefined && question.correctAnswer !== null) return String(question.correctAnswer);
  if (isFillBlank(question) && question?.explanation) return String(question.explanation);
  return question?.answer === undefined || question?.answer === null ? '' : String(question.answer);
}

function toLocalInputValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function presetDueValue(preset) {
  const now = new Date();
  if (preset === 'tonight') {
    const d = new Date(now);
    d.setHours(21, 0, 0, 0);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return toLocalInputValue(d.toISOString());
  }
  const days = preset === '1d' ? 1 : preset === '3d' ? 3 : preset === '7d' ? 7 : 0;
  if (!days) return '';
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  d.setHours(21, 0, 0, 0);
  return toLocalInputValue(d.toISOString());
}

function formatDateTime(isoString) {
  if (!isoString) return 'Không giới hạn';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  const sec = Math.max(0, Math.round(Number(seconds)));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}p ${String(s).padStart(2, '0')}s` : `${s}s`;
}

function deadlineMeta(dueAt, status) {
  if (status === 'closed') return { label: 'Đã đóng bài', tone: 'closed' };
  if (!dueAt) return { label: 'Không giới hạn hạn nộp', tone: 'open' };
  const diffMs = new Date(dueAt).getTime() - Date.now();
  if (diffMs < 0) return { label: `Quá hạn (${formatDateTime(dueAt)})`, tone: 'expired' };
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(hours / 24);
  if (days >= 1) return { label: `Còn ${days} ngày ${hours % 24} giờ · Hạn ${formatDateTime(dueAt)}`, tone: 'open' };
  const mins = Math.max(1, Math.floor((diffMs % 3600000) / 60000));
  return { label: `Sắp hết hạn (${hours > 0 ? `${hours}g ` : ''}${mins}p) · ${formatDateTime(dueAt)}`, tone: 'urgent' };
}

function normalizeSearch(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
}

function levelBadge(level) {
  if (level === 'excellent') return { text: 'Xuất sắc', cls: 'excellent' };
  if (level === 'good') return { text: 'Khá tốt', cls: 'good' };
  if (level === 'needs_attention') return { text: 'Cần nhắc nhở', cls: 'danger' };
  if (level === 'none') return { text: 'Chưa giao bài', cls: 'neutral' };
  return { text: 'Đúng tiến độ', cls: 'on-track' };
}

export default function HomeworkManagement({ onError }) {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClassId = searchParams.get('classId') || '';

  const [activeTab, setActiveTab] = useState('assignments');
  const [showCreateForm, setShowCreateForm] = useState(true);
  const [items, setItems] = useState([]);
  const [overview, setOverview] = useState({ summary: null, students: [] });
  const [quizzes, setQuizzes] = useState([]);
  const [classes, setClasses] = useState([]);

  const [multiClassMode, setMultiClassMode] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    quizId: '',
    classId: initialClassId,
    classIds: initialClassId ? [initialClassId] : [],
    dueAt: presetDueValue('3d'),
    durationMinutes: '',
    allowRetry: false,
    maxAttempts: 2,
    allowLate: false,
    showAnswers: true,
  });

  const [classFilter, setClassFilter] = useState(initialClassId);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [studentFilter, setStudentFilter] = useState('all');
  const [studentSearch, setStudentSearch] = useState('');

  const [tracking, setTracking] = useState(null);
  const [trackingTab, setTrackingTab] = useState('roster');
  const [rosterFilter, setRosterFilter] = useState('all');
  const [inspectStudent, setInspectStudent] = useState(null);
  const [studentDetailModal, setStudentDetailModal] = useState(null);
  const [editingAssignment, setEditingAssignment] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setClassFilter(initialClassId);
    setForm(previous => ({
      ...previous,
      classId: initialClassId,
      classIds: initialClassId ? [initialClassId] : previous.classIds,
    }));
  }, [initialClassId]);

  async function load(selectedClass = classFilter) {
    try {
      const query = selectedClass ? `?classId=${encodeURIComponent(selectedClass)}` : '';
      const [assignmentData, overviewData, quizData, classData] = await Promise.all([
        request(`/assignments${query}`),
        request(`/assignments/overview${query}`),
        request('/quiz-sets'),
        request('/classes'),
      ]);
      setItems(assignmentData.items || []);
      setOverview({
        summary: overviewData.summary || null,
        students: overviewData.students || [],
      });
      setQuizzes(quizData.items || []);
      setClasses(classData.items || []);
    } catch (error) {
      onError?.(error.message);
    }
  }

  useEffect(() => {
    load(classFilter);
  }, [classFilter]);

  function handleSelectQuiz(quizId) {
    const found = quizzes.find(q => q.id === quizId);
    setForm(prev => ({
      ...prev,
      quizId,
      title: prev.title.trim() ? prev.title : (found ? `Bài tập: ${found.title}` : ''),
    }));
  }

  function toggleClassChip(cid) {
    setForm(prev => {
      const exists = prev.classIds.includes(cid);
      const next = exists ? prev.classIds.filter(id => id !== cid) : [...prev.classIds, cid];
      return { ...prev, classIds: next, classId: next[0] || '' };
    });
  }

  async function save(event) {
    event.preventDefault();
    const targetClasses = multiClassMode ? form.classIds : (form.classId ? [form.classId] : []);
    if (!targetClasses.length) {
      onError?.('Hãy chọn ít nhất một lớp học để giao bài.');
      return;
    }
    setBusy(true);
    try {
      const created = await request('/assignments', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          quizId: form.quizId,
          classId: targetClasses[0],
          classIds: targetClasses,
          dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
          durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
          allowRetry: form.allowRetry,
          maxAttempts: form.allowRetry ? Number(form.maxAttempts || 0) : 1,
          allowLate: form.allowLate,
          showAnswers: form.showAnswers,
        }),
      });
      toast.success(`Đã giao bài tập cho ${created.count || targetClasses.length} lớp.`);
      setForm(previous => ({ ...previous, title: '', description: '' }));
      await load(classFilter);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function publish(id, status) {
    try {
      await request(`/assignments/${id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      toast.success(status === 'closed' ? 'Đã đóng nhận bài.' : 'Đã mở lại bài tập.');
      await load(classFilter);
      if (tracking?.assignment?.id === id) await showResults(id);
    } catch (error) {
      onError?.(error.message);
    }
  }

  async function removeAssignment(item) {
    if (!window.confirm(`Xóa bài tập "${item.title}" và toàn bộ bài nộp liên quan?`)) return;
    setBusy(true);
    try {
      await request(`/assignments/${item.id}`, { method: 'DELETE' });
      toast.success('Đã xóa bài tập.');
      if (tracking?.assignment?.id === item.id) setTracking(null);
      await load(classFilter);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function remindStudents(assignmentId, studentId = null) {
    setBusy(true);
    try {
      const res = await request(`/assignments/${assignmentId}/remind`, {
        method: 'POST',
        body: JSON.stringify(studentId ? { studentId } : {}),
      });
      toast.success(`Đã gửi nhắc nhở tới ${res.remindedCount || 0} học sinh.`);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function showResults(id) {
    setBusy(true);
    try {
      const data = await request(`/assignments/${id}/results`);
      setTracking(data);
      setTrackingTab('roster');
      setRosterFilter('all');
      setInspectStudent(null);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEditAssignment(event) {
    event.preventDefault();
    if (!editingAssignment) return;
    setBusy(true);
    try {
      await request(`/assignments/${editingAssignment.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editingAssignment.title,
          description: editingAssignment.description,
          dueAt: editingAssignment.dueAt ? new Date(editingAssignment.dueAt).toISOString() : null,
          durationMinutes: editingAssignment.durationMinutes ? Number(editingAssignment.durationMinutes) : null,
          allowRetry: editingAssignment.allowRetry,
          maxAttempts: editingAssignment.allowRetry ? Number(editingAssignment.maxAttempts || 0) : 1,
          allowLate: editingAssignment.allowLate,
          showAnswers: editingAssignment.showAnswers,
        }),
      });
      toast.success('Đã cập nhật cài đặt và hạn nộp bài tập.');
      const editedId = editingAssignment.id;
      setEditingAssignment(null);
      await load(classFilter);
      if (tracking?.assignment?.id === editedId) await showResults(editedId);
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function showQuestions(item) {
    setBusy(true);
    try {
      const detail = await request(`/quiz-sets/${item.quizId}`);
      setPreview({ title: item.title, questions: detail.questions || [] });
    } catch (error) {
      onError?.(error.message);
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!tracking?.roster?.length) return;
    const header = ['Học sinh', 'Tài khoản', 'Trạng thái', 'Điểm (Hệ 10)', 'Số câu đúng', 'Tổng câu', 'Tỷ lệ (%)', 'Số lần làm', 'Thời gian làm', 'Thời điểm nộp'];
    const rows = tracking.roster.map(r => [
      r.nickname,
      r.username || '',
      r.status === 'on_time' ? 'Đúng hạn' : r.status === 'late' ? 'Nộp muộn' : r.status === 'overdue' ? 'Quá hạn chưa nộp' : 'Chưa làm',
      r.score10 !== null ? r.score10 : '',
      r.score !== null ? r.score : '',
      r.total ?? '',
      r.percentage !== null ? `${r.percentage}%` : '',
      r.attemptCount || 0,
      formatDuration(r.durationSeconds),
      r.submittedAt ? formatDateTime(r.submittedAt) : '',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map(line => line.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ket-qua-${tracking.assignment?.title || 'bai-tap'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const filteredAssignments = useMemo(() => {
    const q = normalizeSearch(searchQuery);
    return items.filter(item => {
      if (statusFilter !== 'all' && item.computedStatus !== statusFilter) return false;
      if (q && !normalizeSearch(`${item.title} ${item.quizTitle} ${item.className} ${item.subject || ''}`).includes(q)) return false;
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  const filteredStudents = useMemo(() => {
    const q = normalizeSearch(studentSearch);
    return (overview.students || []).filter(student => {
      if (studentFilter === 'attention' && !student.needsAttention) return false;
      if (studentFilter === 'excellent' && student.level !== 'excellent') return false;
      if (studentFilter === 'incomplete' && student.pendingCount === 0 && student.overdueCount === 0) return false;
      if (q && !normalizeSearch(`${student.nickname} ${student.username} ${student.className}`).includes(q)) return false;
      return true;
    });
  }, [overview.students, studentFilter, studentSearch]);

  const filteredTrackingRoster = useMemo(() => {
    if (!tracking?.roster) return [];
    return tracking.roster.filter(row => {
      if (rosterFilter === 'submitted') return row.submitted;
      if (rosterFilter === 'pending') return !row.submitted;
      if (rosterFilter === 'late') return row.isLate;
      return true;
    });
  }, [tracking, rosterFilter]);

  const summary = overview.summary || {
    totalAssignments: items.length,
    activeAssignments: items.filter(i => i.computedStatus === 'published').length,
    expiredAssignments: items.filter(i => i.computedStatus === 'expired').length,
    totalStudents: 0,
    averageCompletionRate: 0,
    averageScore10: 0,
    averageAccuracy: 0,
    overdueCount: 0,
    needsAttentionCount: 0,
  };

  return (
    <section className="content-page homework-page">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">{t('homework.eyebrow')}</p>
          <h1>Quản lý bài tập về nhà & Tiến độ học sinh</h1>
          <p className="muted-copy">Giao bài tập có thời hạn, chấm điểm tự động thang 10 và theo dõi sát tiến độ từng học sinh.</p>
        </div>
        <div className="hw-heading-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => setShowCreateForm(v => !v)}
          >
            {showCreateForm ? 'Ẩn biểu mẫu giao bài' : '+ Giao bài tập mới'}
          </button>
          <button type="button" className="secondary-button" onClick={() => load(classFilter)}>
            ↻ Làm mới
          </button>
        </div>
      </div>

      {initialClassId && (
        <p className="class-homework-scope">
          {t('classWorkspace:scopeHomework', { name: classes.find(item => item.id === initialClassId)?.name || initialClassId })}{' '}
          <button
            type="button"
            className="text-button"
            onClick={() => { setSearchParams({}); setClassFilter(''); }}
          >
            {t('classWorkspace:clearClassFilter')}
          </button>
        </p>
      )}

      {/* KPI Overview Strip */}
      <div className="stat-grid hw-kpi-grid">
        <article className="stat-card violet">
          <span className="stat-icon">📋</span>
          <div>
            <small>Bài tập đã giao</small>
            <strong>{summary.totalAssignments}</strong>
            <span>{summary.activeAssignments} đang mở · {summary.expiredAssignments} hết hạn</span>
          </div>
        </article>
        <article className="stat-card green">
          <span className="stat-icon">✓</span>
          <div>
            <small>Tỷ lệ hoàn thành TB</small>
            <strong>{summary.averageCompletionRate}%</strong>
            <span>Trên tổng {summary.totalStudents} học sinh trong lớp</span>
          </div>
        </article>
        <article className="stat-card blue">
          <span className="stat-icon">★</span>
          <div>
            <small>Điểm TB tự động chấm</small>
            <strong>{summary.averageScore10} / 10</strong>
            <span>Độ chính xác trung bình {summary.averageAccuracy}%</span>
          </div>
        </article>
        <article className="stat-card orange">
          <span className="stat-icon">⏰</span>
          <div>
            <small>Cần theo dõi / Nhắc bài</small>
            <strong>{summary.needsAttentionCount}</strong>
            <span>{summary.overdueCount} lượt bài quá hạn chưa nộp</span>
          </div>
        </article>
      </div>

      {/* Create Homework Form */}
      {showCreateForm && (
        <form className="panel form-grid hw-create-form" onSubmit={save}>
          <div className="wide hw-form-header">
            <div>
              <h2>Giao bài tập về nhà mới</h2>
              <small className="muted-copy">Hệ thống tự động thông báo cho học sinh và tự động chấm điểm ngay khi nộp bài.</small>
            </div>
            <label className="check hw-multi-toggle">
              <input
                type="checkbox"
                checked={multiClassMode}
                onChange={e => setMultiClassMode(e.target.checked)}
              />
              Giao cho nhiều lớp cùng lúc
            </label>
          </div>

          <label className="field">
            {t('homework.quiz')}
            <select required value={form.quizId} onChange={event => handleSelectQuiz(event.target.value)}>
              <option value="">{t('homework.chooseQuiz')}</option>
              {quizzes.map(quiz => (
                <option key={quiz.id} value={quiz.id}>
                  {quiz.title} ({quiz.questionCount || 0} câu{quiz.subject ? ` · ${quiz.subject}` : ''})
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            {t('homework.assignmentTitle')}
            <input
              required
              placeholder="VD: Bài tập về nhà Tuần 12 - Phân số"
              value={form.title}
              onChange={event => setForm({ ...form, title: event.target.value })}
            />
          </label>

          {!multiClassMode ? (
            <label className="field">
              {t('homework.class')}
              <select
                required
                value={form.classId}
                onChange={event => setForm({ ...form, classId: event.target.value, classIds: event.target.value ? [event.target.value] : [] })}
              >
                <option value="">{t('homework.chooseClass')}</option>
                {classes.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.studentCount || 0} HS)
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="field wide">
              <span>Chọn các lớp nhận bài tập ({form.classIds.length} lớp đã chọn)</span>
              <div className="hw-class-chips">
                {classes.map(item => {
                  const selected = form.classIds.includes(item.id);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`bulk-chip ${selected ? 'active' : ''}`}
                      onClick={() => toggleClassChip(item.id)}
                    >
                      {selected ? '✓ ' : ''}{item.name} ({item.studentCount || 0} HS)
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="field">
            <span>{t('homework.dueAt')}</span>
            <input
              type="datetime-local"
              aria-label={t('homework.dueAt')}
              value={form.dueAt}
              onChange={event => setForm({ ...form, dueAt: event.target.value })}
            />
            <div className="hw-preset-row">
              <button type="button" className="hw-preset-btn" onClick={() => setForm({ ...form, dueAt: presetDueValue('tonight') })}>Tối nay 21:00</button>
              <button type="button" className="hw-preset-btn" onClick={() => setForm({ ...form, dueAt: presetDueValue('1d') })}>+1 ngày</button>
              <button type="button" className="hw-preset-btn" onClick={() => setForm({ ...form, dueAt: presetDueValue('3d') })}>+3 ngày</button>
              <button type="button" className="hw-preset-btn" onClick={() => setForm({ ...form, dueAt: presetDueValue('7d') })}>+7 ngày</button>
              {form.dueAt && <button type="button" className="hw-preset-btn clear" onClick={() => setForm({ ...form, dueAt: '' })}>Không giới hạn</button>}
            </div>
          </div>

          <label className="field">
            Giới hạn thời gian làm bài (phút, tùy chọn)
            <input
              type="number"
              min="1"
              max="300"
              placeholder="Để trống nếu không giới hạn phút"
              value={form.durationMinutes}
              onChange={event => setForm({ ...form, durationMinutes: event.target.value })}
            />
          </label>

          <label className="field wide">
            Lời dặn / Hướng dẫn làm bài (tùy chọn)
            <textarea
              rows={2}
              placeholder="VD: Các em đọc kỹ đề, hoàn thành trước 21h tối thứ Năm nhé!"
              value={form.description}
              onChange={event => setForm({ ...form, description: event.target.value })}
            />
          </label>

          <div className="wide hw-options-row">
            <label className="check">
              <input
                type="checkbox"
                checked={form.allowRetry}
                onChange={event => setForm({ ...form, allowRetry: event.target.checked })}
              />
              {t('quiz.allowRetry')}
            </label>
            {form.allowRetry && (
              <label className="hw-inline-number">
                Số lượt tối đa (0 = không giới hạn):
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={form.maxAttempts}
                  onChange={event => setForm({ ...form, maxAttempts: event.target.value })}
                />
              </label>
            )}
            <label className="check">
              <input
                type="checkbox"
                checked={form.allowLate}
                onChange={event => setForm({ ...form, allowLate: event.target.checked })}
              />
              Cho phép nộp muộn sau hạn (gắn nhãn Nộp muộn)
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={form.showAnswers}
                onChange={event => setForm({ ...form, showAnswers: event.target.checked })}
              />
              {t('quiz.showAnswers')}
            </label>
          </div>

          <div className="wide">
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? t('common.loading') : t('homework.create')}
            </button>
          </div>
        </form>
      )}

      {/* Main Navigation Tabs: Assignments vs Student Progress Overview */}
      <div className="hw-view-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'assignments'}
          className={`hw-tab-btn ${activeTab === 'assignments' ? 'active' : ''}`}
          onClick={() => setActiveTab('assignments')}
        >
          📚 Danh sách bài tập ({items.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'progress'}
          className={`hw-tab-btn ${activeTab === 'progress' ? 'active' : ''}`}
          onClick={() => setActiveTab('progress')}
        >
          📊 Overview tiến độ học sinh ({overview.students.length})
        </button>
      </div>

      {/* TAB 1: ASSIGNMENTS LIST & TRACKING */}
      {activeTab === 'assignments' && (
        <div className="dashboard-panel homework-list-panel">
          <div className="panel-heading">
            <div>
              <h2>{t('homework.list')}</h2>
              <small>{t('homework.count', { count: filteredAssignments.length })}</small>
            </div>
          </div>

          <div className="filters hw-filters">
            <input
              placeholder="Tìm theo tên bài tập, bộ đề, lớp..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
            <select value={classFilter} onChange={e => setClassFilter(e.target.value)}>
              <option value="">Tất cả lớp phụ trách</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">Mọi trạng thái</option>
              <option value="published">Đang mở nhận bài</option>
              <option value="expired">Đã quá hạn</option>
              <option value="closed">Đã đóng</option>
            </select>
          </div>

          <div className="homework-list">
            {filteredAssignments.map(item => {
              const dl = deadlineMeta(item.dueAt, item.status);
              const submittedStudents = item.submittedStudentCount ?? item.submissionCount ?? 0;
              const studentTotal = item.studentCount ?? 0;
              const rate = item.completionRate ?? 0;
              return (
                <article className="homework-card hw-rich-card" key={item.id}>
                  <div className="hw-card-main">
                    <div className="hw-card-title-row">
                      <strong>{item.title}</strong>
                      <span className={`hw-deadline-pill ${dl.tone}`}>{dl.label}</span>
                    </div>
                    <small className="hw-card-meta">
                      <span>🏫 {item.className}</span>
                      <span>📖 {item.quizTitle} ({item.questionCount || 0} câu)</span>
                      {item.durationMinutes ? <span>⏱ {item.durationMinutes} phút</span> : null}
                      {item.allowRetry ? <span>↻ Làm lại {item.maxAttempts > 0 ? `(tối đa ${item.maxAttempts} lần)` : '(không giới hạn)'}</span> : null}
                      {item.allowLate ? <span>⚡ Cho nộp muộn</span> : null}
                    </small>
                    {item.description && <p className="hw-card-desc">{item.description}</p>}

                    <div className="hw-progress-strip">
                      <div className="hw-progress-labels">
                        <span>
                          Đã nộp: <b>{submittedStudents}/{studentTotal}</b> học sinh ({rate}%)
                          {item.pendingCount > 0 ? ` · Chưa nộp: ${item.pendingCount}` : ''}
                          {item.lateCount > 0 ? ` · Muộn: ${item.lateCount}` : ''}
                        </span>
                        <span>Điểm TB: <b>{submittedStudents > 0 ? `${item.averageScore10} / 10` : '—'}</b></span>
                      </div>
                      <div className="hw-progress-bar">
                        <div className="hw-progress-fill" style={{ width: `${rate}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="homework-actions">
                    <TableAction action="results" label="Theo dõi & Điểm" onClick={() => showResults(item.id)} />
                    <TableAction action="view" label={t('homework.viewQuestions')} disabled={busy} onClick={() => showQuestions(item)} />
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setEditingAssignment({
                        id: item.id,
                        title: item.title,
                        description: item.description || '',
                        dueAt: toLocalInputValue(item.dueAt),
                        durationMinutes: item.durationMinutes || '',
                        allowRetry: Boolean(item.allowRetry),
                        maxAttempts: item.maxAttempts ?? 2,
                        allowLate: Boolean(item.allowLate),
                        showAnswers: item.showAnswers !== false,
                      })}
                    >
                      Sửa / Gia hạn
                    </button>
                    {item.status === 'published' && item.pendingCount > 0 && (
                      <button
                        type="button"
                        className="text-button"
                        disabled={busy}
                        onClick={() => remindStudents(item.id)}
                      >
                        🔔 Nhắc bài ({item.pendingCount})
                      </button>
                    )}
                    <TableAction
                      action={item.status === 'published' ? 'close' : 'publish'}
                      label={item.status === 'published' ? t('homework.close') : t('homework.publish')}
                      onClick={() => publish(item.id, item.status === 'published' ? 'closed' : 'published')}
                    />
                    <TableAction action="delete" danger label="Xóa" disabled={busy} onClick={() => removeAssignment(item)} />
                  </div>
                </article>
              );
            })}
            {!filteredAssignments.length && (
              <div className="empty-state compact">
                <small>{t('homework.empty')}</small>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: STUDENT PROGRESS OVERVIEW */}
      {activeTab === 'progress' && (
        <div className="dashboard-panel hw-overview-panel">
          <div className="panel-heading">
            <div>
              <h2>Tổng quan tiến độ học tập của học sinh</h2>
              <small>Theo dõi tỷ lệ hoàn thành bài tập về nhà, số bài nợ quá hạn và điểm trung bình tự động chấm của từng học sinh.</small>
            </div>
          </div>

          <div className="filters hw-filters">
            <input
              placeholder="Tìm học sinh theo họ tên, username, lớp..."
              value={studentSearch}
              onChange={e => setStudentSearch(e.target.value)}
            />
            <select value={classFilter} onChange={e => setClassFilter(e.target.value)}>
              <option value="">Tất cả lớp phụ trách</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={studentFilter} onChange={e => setStudentFilter(e.target.value)}>
              <option value="all">Tất cả học sinh ({overview.students.length})</option>
              <option value="attention">Cần nhắc nhở / Quá hạn ({overview.students.filter(s => s.needsAttention).length})</option>
              <option value="incomplete">Chưa làm đủ bài</option>
              <option value="excellent">Xuất sắc (≥ 8.0 điểm)</option>
            </select>
          </div>

          <div className="management-table-wrap">
            <table className="management-table hw-student-table">
              <thead>
                <tr>
                  <th>Học sinh</th>
                  <th>Lớp</th>
                  <th>Tiến độ hoàn thành</th>
                  <th>Điểm TB (Hệ 10)</th>
                  <th>Tình trạng nộp</th>
                  <th>Lần nộp gần nhất</th>
                  <th>Đánh giá</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map(st => {
                  const badge = levelBadge(st.level);
                  return (
                    <tr key={`${st.classId}:${st.studentId}`}>
                      <td>
                        <strong>{st.nickname}</strong>
                        {st.username && <small className="hw-subtext">@{st.username}</small>}
                      </td>
                      <td>{st.className}</td>
                      <td>
                        <div className="hw-cell-progress">
                          <span><b>{st.completedCount}/{st.assignedCount}</b> bài ({st.completionRate}%)</span>
                          <div className="hw-progress-bar compact">
                            <div className="hw-progress-fill" style={{ width: `${st.completionRate}%` }} />
                          </div>
                        </div>
                      </td>
                      <td>
                        {st.averageScore10 !== null ? (
                          <div>
                            <strong className="hw-score-strong">{st.averageScore10} / 10</strong>
                            <small className="hw-subtext">Đúng {st.averagePercentage}%</small>
                          </div>
                        ) : (
                          <span className="muted-copy">—</span>
                        )}
                      </td>
                      <td>
                        <div className="hw-status-tags">
                          {st.overdueCount > 0 && <span className="hw-mini-tag overdue">Quá hạn: {st.overdueCount}</span>}
                          {st.pendingCount > 0 && <span className="hw-mini-tag pending">Chờ làm: {st.pendingCount}</span>}
                          {st.lateCount > 0 && <span className="hw-mini-tag late">Nộp muộn: {st.lateCount}</span>}
                          {st.assignedCount > 0 && st.overdueCount === 0 && st.pendingCount === 0 && (
                            <span className="hw-mini-tag done">Đủ bài</span>
                          )}
                          {st.assignedCount === 0 && <span className="muted-copy">Chưa có bài</span>}
                        </div>
                      </td>
                      <td>{st.lastSubmittedAt ? formatDateTime(st.lastSubmittedAt) : 'Chưa nộp lần nào'}</td>
                      <td><span className={`hw-level-pill ${badge.cls}`}>{badge.text}</span></td>
                      <td>
                        <button
                          type="button"
                          className="secondary-button hw-small-btn"
                          onClick={() => setStudentDetailModal(st)}
                        >
                          Xem hồ sơ bài tập
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!filteredStudents.length && (
                  <tr>
                    <td colSpan={8} className="empty">Chưa có dữ liệu học sinh phù hợp bộ lọc.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAILED ASSIGNMENT TRACKING PANEL / MODAL */}
      {tracking && (
        <div className="auth-overlay" role="dialog" aria-modal="true" aria-label="Theo dõi kết quả bài tập">
          <div className="auth-card hw-tracking-modal">
            <button className="close-auth" type="button" onClick={() => setTracking(null)} aria-label={t('common.close')}>×</button>
            <p className="eyebrow">THEO DÕI BÀI TẬP · {tracking.assignment?.className}</p>
            <h2>{tracking.assignment?.title}</h2>
            <p className="muted-copy">
              Bộ đề: <b>{tracking.assignment?.quizTitle}</b> ({tracking.assignment?.questionCount || 0} câu) · Hạn nộp: <b>{formatDateTime(tracking.assignment?.dueAt)}</b>
            </p>

            <div className="hw-tracking-stats">
              <div>
                <small>Đã hoàn thành</small>
                <strong>{tracking.assignment?.submittedStudentCount}/{tracking.assignment?.studentCount}</strong>
                <span>{tracking.assignment?.completionRate}% cả lớp</span>
              </div>
              <div>
                <small>Chưa nộp / Nộp muộn</small>
                <strong>{tracking.assignment?.pendingCount} / {tracking.assignment?.lateCount}</strong>
                <span>Học sinh</span>
              </div>
              <div>
                <small>Điểm trung bình</small>
                <strong>{tracking.assignment?.averageScore10} / 10</strong>
                <span>Cao nhất: {tracking.assignment?.highestScore10 ?? '—'} · Thấp nhất: {tracking.assignment?.lowestScore10 ?? '—'}</span>
              </div>
              <div>
                <small>Phổ điểm (Hệ 10)</small>
                <span className="hw-dist-line">
                  Giỏi (≥8): <b>{tracking.assignment?.scoreDistribution?.excellent || 0}</b> · Khá: <b>{tracking.assignment?.scoreDistribution?.good || 0}</b> · Đạt: <b>{tracking.assignment?.scoreDistribution?.average || 0}</b> · &lt;5: <b>{tracking.assignment?.scoreDistribution?.belowAverage || 0}</b>
                </span>
              </div>
            </div>

            <div className="hw-tracking-toolbar">
              <div className="hw-view-tabs compact">
                <button
                  type="button"
                  className={`hw-tab-btn ${trackingTab === 'roster' ? 'active' : ''}`}
                  onClick={() => setTrackingTab('roster')}
                >
                  Học sinh trong lớp ({tracking.roster?.length || 0})
                </button>
                <button
                  type="button"
                  className={`hw-tab-btn ${trackingTab === 'questions' ? 'active' : ''}`}
                  onClick={() => setTrackingTab('questions')}
                >
                  Thống kê câu hỏi ({tracking.questionStats?.length || 0})
                </button>
              </div>
              <div className="hw-tracking-actions">
                {tracking.assignment?.pendingCount > 0 && tracking.assignment?.status === 'published' && (
                  <button
                    type="button"
                    className="secondary-button hw-small-btn"
                    disabled={busy}
                    onClick={() => remindStudents(tracking.assignment.id)}
                  >
                    🔔 Nhắc {tracking.assignment.pendingCount} HS chưa nộp
                  </button>
                )}
                <button type="button" className="secondary-button hw-small-btn" onClick={exportCsv}>
                  ⬇ Xuất điểm CSV
                </button>
              </div>
            </div>

            {trackingTab === 'roster' && (
              <>
                <div className="hw-filter-pills">
                  {[
                    ['all', `Tất cả (${tracking.roster?.length || 0})`],
                    ['submitted', `Đã nộp (${tracking.assignment?.submittedStudentCount || 0})`],
                    ['pending', `Chưa nộp (${tracking.assignment?.pendingCount || 0})`],
                    ['late', `Nộp muộn (${tracking.assignment?.lateCount || 0})`],
                  ].map(([key, label]) => (
                    <button
                      type="button"
                      key={key}
                      className={`bulk-chip ${rosterFilter === key ? 'active' : ''}`}
                      onClick={() => setRosterFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="hw-roster-scroll">
                  {filteredTrackingRoster.map(row => (
                    <div className="hw-roster-item" key={row.studentId}>
                      <div className="hw-roster-row">
                        <div>
                          <strong>{row.nickname}</strong>
                          {row.username && <small className="hw-subtext"> @{row.username}</small>}
                          <div className="hw-roster-sub">
                            {row.submitted ? (
                              <>
                                <span className={`hw-mini-tag ${row.isLate ? 'late' : 'done'}`}>
                                  {row.isLate ? 'Nộp muộn' : 'Đúng hạn'}
                                </span>
                                <span>Lần làm: {row.attemptCount}</span>
                                <span>Thời gian: {formatDuration(row.durationSeconds)}</span>
                                <span>Nộp lúc: {formatDateTime(row.submittedAt)}</span>
                              </>
                            ) : (
                              <span className={`hw-mini-tag ${row.status === 'overdue' ? 'overdue' : 'pending'}`}>
                                {row.status === 'overdue' ? 'Quá hạn chưa nộp' : 'Chưa làm bài'}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="hw-roster-right">
                          {row.submitted ? (
                            <>
                              <div className="hw-grade-box">
                                <strong>{row.score10} / 10</strong>
                                <small>{row.score}/{row.total} câu ({row.percentage}%)</small>
                              </div>
                              <button
                                type="button"
                                className="secondary-button hw-small-btn"
                                onClick={() => setInspectStudent(inspectStudent === row.studentId ? null : row.studentId)}
                              >
                                {inspectStudent === row.studentId ? 'Ẩn bài làm' : 'Xem bài làm'}
                              </button>
                            </>
                          ) : (
                            tracking.assignment?.status === 'published' && (
                              <button
                                type="button"
                                className="secondary-button hw-small-btn"
                                disabled={busy}
                                onClick={() => remindStudents(tracking.assignment.id, row.studentId)}
                              >
                                🔔 Nhắc bài
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            className="secondary-button hw-small-btn"
                            onClick={() => setInspectStudent(inspectStudent === row.studentId ? null : row.studentId)}
                          >
                            💬 {inspectStudent === row.studentId ? 'Ẩn trao đổi' : 'Nhận xét 1-1'}
                          </button>
                        </div>
                      </div>

                      {inspectStudent === row.studentId && (
                        <div className="hw-attempt-detail">
                          {(row.answerDetails || []).map(detail => {
                            const opts = Array.isArray(detail.options) ? detail.options : [];
                            const chosenLabel = detail.submittedText
                              ? detail.submittedText
                              : detail.submittedAnswer >= 0 && opts[detail.submittedAnswer] !== undefined
                                ? `${String.fromCharCode(65 + detail.submittedAnswer)}. ${opts[detail.submittedAnswer]}`
                                : 'Bỏ trống';
                            const correctLabel = opts.length > 0 && opts[detail.correctAnswer] !== undefined
                              ? `${String.fromCharCode(65 + detail.correctAnswer)}. ${opts[detail.correctAnswer]}`
                              : (detail.explanation || '—');
                            return (
                              <div key={detail.questionId} className={`hw-detail-q ${detail.isCorrect ? 'correct' : 'wrong'}`}>
                                <b>Câu {detail.position}: {detail.question}</b>
                                <small>
                                  Học sinh chọn: <strong>{chosenLabel}</strong> · {detail.isCorrect ? '✓ Chính xác' : `✗ Sai (Đáp án đúng: ${correctLabel})`}
                                </small>
                                <TeacherMultimodalGraderPanel
                                  assignmentId={tracking.assignment?.id}
                                  attemptId={row.latestAttemptId}
                                  detail={detail}
                                  apiClient={request}
                                  onGraded={() => openTracking(tracking.assignment)}
                                  onError={onError}
                                />
                              </div>
                            );
                          })}
                          <AssignmentDiscussionBox
                            assignmentId={tracking.assignment?.id}
                            studentId={row.studentId}
                            studentName={row.nickname}
                            role="teacher"
                            apiClient={request}
                            onError={onError}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                  {!filteredTrackingRoster.length && <p className="empty">Không có học sinh nào trong mục này.</p>}
                </div>
              </>
            )}

            {trackingTab === 'questions' && (
              <div className="hw-roster-scroll">
                {(tracking.questionStats || []).map(q => (
                  <div className="hw-qstat-card" key={q.questionId}>
                    <div className="hw-qstat-head">
                      <b>Câu {q.position}. {q.question}</b>
                      <span className={`hw-mini-tag ${q.accuracy >= 70 ? 'done' : q.accuracy >= 45 ? 'pending' : 'overdue'}`}>
                        Đúng {q.correctCount}/{q.attemptCount} HS ({q.accuracy}%)
                      </span>
                    </div>
                    <div className="hw-progress-bar compact">
                      <div
                        className={`hw-progress-fill ${q.accuracy < 50 ? 'low' : ''}`}
                        style={{ width: `${q.accuracy}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* INDIVIDUAL STUDENT HOMEWORK TIMELINE MODAL */}
      {studentDetailModal && (
        <div className="auth-overlay" role="dialog" aria-modal="true" aria-label="Chi tiết tiến độ học sinh">
          <div className="auth-card hw-tracking-modal">
            <button className="close-auth" type="button" onClick={() => setStudentDetailModal(null)} aria-label={t('common.close')}>×</button>
            <p className="eyebrow">HỒ SƠ BÀI TẬP VỀ NHÀ · {studentDetailModal.className}</p>
            <h2>{studentDetailModal.nickname}</h2>
            <div className="hw-tracking-stats">
              <div>
                <small>Tiến độ hoàn thành</small>
                <strong>{studentDetailModal.completedCount}/{studentDetailModal.assignedCount} bài</strong>
                <span>Đạt {studentDetailModal.completionRate}%</span>
              </div>
              <div>
                <small>Điểm TB tự động chấm</small>
                <strong>{studentDetailModal.averageScore10 !== null ? `${studentDetailModal.averageScore10} / 10` : '—'}</strong>
                <span>Độ chính xác {studentDetailModal.averagePercentage ?? 0}%</span>
              </div>
              <div>
                <small>Quá hạn / Nộp muộn</small>
                <strong>{studentDetailModal.overdueCount} / {studentDetailModal.lateCount}</strong>
                <span>Tổng {studentDetailModal.totalAttempts} lượt làm bài</span>
              </div>
            </div>

            <div className="hw-roster-scroll">
              {(studentDetailModal.assignments || []).map(a => (
                <div className="hw-roster-item" key={a.assignmentId}>
                  <div className="hw-roster-row">
                    <div>
                      <strong>{a.title}</strong>
                      <div className="hw-roster-sub">
                        <span>Đề: {a.quizTitle}</span>
                        <span>Hạn: {formatDateTime(a.dueAt)}</span>
                        {a.submittedAt && <span>Nộp lúc: {formatDateTime(a.submittedAt)}</span>}
                      </div>
                    </div>
                    <div className="hw-roster-right">
                      {a.score10 !== null ? (
                        <div className="hw-grade-box">
                          <strong>{a.score10} / 10</strong>
                          <small>{a.score}/{a.total} ({a.percentage}%) · {a.status === 'late' ? 'Nộp muộn' : 'Đúng hạn'}</small>
                        </div>
                      ) : (
                        <span className={`hw-mini-tag ${a.status === 'overdue' ? 'overdue' : 'pending'}`}>
                          {a.status === 'overdue' ? 'Quá hạn chưa nộp' : 'Đang chờ làm'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {!studentDetailModal.assignments?.length && <p className="empty">Lớp này chưa có bài tập về nhà nào.</p>}
            </div>
          </div>
        </div>
      )}

      {/* EDIT ASSIGNMENT / EXTEND DEADLINE MODAL */}
      {editingAssignment && (
        <div className="auth-overlay" role="dialog" aria-modal="true" aria-label="Chỉnh sửa bài tập">
          <form className="auth-card homework-preview-modal" onSubmit={saveEditAssignment}>
            <button className="close-auth" type="button" onClick={() => setEditingAssignment(null)} aria-label={t('common.close')}>×</button>
            <p className="eyebrow">CÀI ĐẶT & GIA HẠN BÀI TẬP</p>
            <h2>Chỉnh sửa bài tập về nhà</h2>
            <div className="form-grid">
              <label className="field wide">
                Tên bài giao
                <input
                  required
                  value={editingAssignment.title}
                  onChange={e => setEditingAssignment({ ...editingAssignment, title: e.target.value })}
                />
              </label>
              <div className="field">
                <span>Hạn nộp mới</span>
                <input
                  type="datetime-local"
                  value={editingAssignment.dueAt}
                  onChange={e => setEditingAssignment({ ...editingAssignment, dueAt: e.target.value })}
                />
                <div className="hw-preset-row">
                  <button type="button" className="hw-preset-btn" onClick={() => setEditingAssignment({ ...editingAssignment, dueAt: presetDueValue('1d') })}>+1 ngày</button>
                  <button type="button" className="hw-preset-btn" onClick={() => setEditingAssignment({ ...editingAssignment, dueAt: presetDueValue('3d') })}>+3 ngày</button>
                  <button type="button" className="hw-preset-btn" onClick={() => setEditingAssignment({ ...editingAssignment, dueAt: presetDueValue('7d') })}>+7 ngày</button>
                  <button type="button" className="hw-preset-btn clear" onClick={() => setEditingAssignment({ ...editingAssignment, dueAt: '' })}>Bỏ hạn</button>
                </div>
              </div>
              <label className="field">
                Giới hạn phút làm bài
                <input
                  type="number"
                  min="1"
                  max="300"
                  placeholder="Không giới hạn"
                  value={editingAssignment.durationMinutes}
                  onChange={e => setEditingAssignment({ ...editingAssignment, durationMinutes: e.target.value })}
                />
              </label>
              <label className="field wide">
                Lời dặn của giáo viên
                <textarea
                  rows={2}
                  value={editingAssignment.description}
                  onChange={e => setEditingAssignment({ ...editingAssignment, description: e.target.value })}
                />
              </label>
              <div className="wide hw-options-row">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={editingAssignment.allowRetry}
                    onChange={e => setEditingAssignment({ ...editingAssignment, allowRetry: e.target.checked })}
                  />
                  {t('quiz.allowRetry')}
                </label>
                {editingAssignment.allowRetry && (
                  <label className="hw-inline-number">
                    Số lượt tối đa:
                    <input
                      type="number"
                      min="0"
                      max="20"
                      value={editingAssignment.maxAttempts}
                      onChange={e => setEditingAssignment({ ...editingAssignment, maxAttempts: e.target.value })}
                    />
                  </label>
                )}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={editingAssignment.allowLate}
                    onChange={e => setEditingAssignment({ ...editingAssignment, allowLate: e.target.checked })}
                  />
                  Cho phép nộp muộn sau hạn
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={editingAssignment.showAnswers}
                    onChange={e => setEditingAssignment({ ...editingAssignment, showAnswers: e.target.checked })}
                  />
                  {t('quiz.showAnswers')}
                </label>
              </div>
              <div className="actions wide">
                <button className="primary-button" type="submit" disabled={busy}>Lưu thay đổi</button>
                <button className="secondary-button" type="button" onClick={() => setEditingAssignment(null)}>Hủy</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* QUESTION PREVIEW MODAL */}
      {preview && (
        <div className="auth-overlay" role="dialog" aria-modal="true">
          <div className="auth-card homework-preview-modal">
            <button className="close-auth" type="button" onClick={() => setPreview(null)} aria-label={t('common.close')}>×</button>
            <p className="eyebrow">{t('homework.previewEyebrow')}</p>
            <h2>{preview.title}</h2>
            <div className="homework-question-list">
              {preview.questions.map((question, index) => (
                <article className="homework-question" key={question.id || index}>
                  <b>{index + 1}. {promptOf(question) || t('homework.missingPrompt')}</b>
                  {question.geometry && <small>{t('homework.hasIllustration')}</small>}
                  {isFillBlank(question) ? (
                    <div className="homework-correct-answer">
                      <span>{t('homework.correctAnswer')}</span>
                      <strong>{answerOf(question) || '—'}</strong>
                    </div>
                  ) : (
                    <div className="homework-options">
                      {(Array.isArray(question.options) ? question.options : []).map((option, optionIndex) => (
                        <span
                          key={optionIndex}
                          className={Number(question.answer) === optionIndex ? 'is-correct-opt' : ''}
                        >
                          {String.fromCharCode(65 + optionIndex)}. {option}
                          {Number(question.answer) === optionIndex ? ' ✓' : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
