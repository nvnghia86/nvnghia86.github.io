import TableAction from './TableAction';
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LessonPicker from './LessonPicker';
import { DEFAULT_AI_PROVIDERS } from './MasterBulkAiQuiz';
import './quiz-set-management.css';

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

const ALL_GRADE_OPTIONS = ['Mầm non', ...Array.from({ length: 12 }, (_, index) => `Lớp ${index + 1}`)];
const emptyForm = {
  title: '',
  description: '',
  subject: '',
  grade: '',
  gameType: 'realtime',
  timeLimitSeconds: 30,
  isActive: true,
  questionIds: [],
};

const defaultAiPackForm = {
  title: '',
  description: '',
  subject: 'Tiếng Anh',
  grade: '4',
  questionType: 'multiple-choice',
  templateId: '',
  difficulty: 'Vừa',
  count: 10,
  timeLimitSeconds: 30,
  provider: 'openrouter',
  model: 'openai/gpt-4o-mini',
  apiKey: '',
};

export default function QuizSetManagement({ onError }) {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [filters, setFilters] = useState({ title: '', subject: '', grade: '', status: '' });
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  // AI Quiz Set Builder modal state
  const [aiOpen, setAiOpen] = useState(false);
  const [aiForm, setAiForm] = useState(defaultAiPackForm);
  const [aiLessons, setAiLessons] = useState([]);
  const [aiTemplates, setAiTemplates] = useState([]);
  const [aiSelectedLessons, setAiSelectedLessons] = useState([]);
  const [aiBusy, setAiBusy] = useState(false);

  async function load() {
    try {
      const [quizData, questionData] = await Promise.all([request('/quiz-sets'), request('/questions')]);
      setItems(quizData.items || []);
      setQuestions(questionData.items || []);
    } catch (error) {
      onError(error.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!aiOpen) return;
    request(`/curriculum?grade=${encodeURIComponent(aiForm.grade)}&subject=${encodeURIComponent(aiForm.subject)}`)
      .then(data => {
        setAiLessons(data.lessons || []);
        setAiSelectedLessons([]);
      })
      .catch(err => onError(err.message));
    request(`/worksheet/templates?grade=${encodeURIComponent(aiForm.grade)}&subject=${encodeURIComponent(aiForm.subject)}`)
      .then(data => {
        setAiTemplates(data.items || []);
      })
      .catch(() => setAiTemplates([]));
  }, [aiOpen, aiForm.grade, aiForm.subject]);

  const filtered = useMemo(
    () =>
      items.filter(item => {
        const status = item.isActive === false ? 'inactive' : 'active';
        return (
          (!filters.title || String(item.title || '').toLowerCase().includes(filters.title.toLowerCase())) &&
          (!filters.subject || String(item.subject || '').toLowerCase().includes(filters.subject.toLowerCase())) &&
          (!filters.grade || String(item.grade || '').toLowerCase().includes(filters.grade.toLowerCase())) &&
          (!filters.status || status === filters.status)
        );
      }),
    [items, filters]
  );

  function reset() {
    setOpen(false);
    setEditing(null);
    setForm(emptyForm);
  }

  async function openEdit(item) {
    try {
      const detail = await request(`/quiz-sets/${item.id}`);
      setEditing(item.id);
      setForm({
        title: detail.title || '',
        description: detail.description || '',
        subject: detail.subject || '',
        grade: detail.grade || '',
        gameType: detail.gameType || 'realtime',
        timeLimitSeconds: detail.timeLimitSeconds || 30,
        isActive: detail.isActive !== false,
        questionIds: (detail.questions || []).map(question => question.id),
      });
      setOpen(true);
    } catch (error) {
      onError(error.message);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (!form.questionIds.length) return onError(t('quizSets.selectQuestion'));
    setBusy(true);
    try {
      await request(editing ? `/quiz-sets/${editing}` : '/quiz-sets', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      });
      reset();
      await load();
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function generateAiQuizSet(event) {
    event.preventDefault();
    if (!aiSelectedLessons.length) {
      return onError('Hãy chọn ít nhất một Unit / bài học trong mục lục.');
    }
    setAiBusy(true);
    try {
      await request('/quiz-sets/generate-ai', {
        method: 'POST',
        body: JSON.stringify({
          ...aiForm,
          lessonIds: aiSelectedLessons,
        }),
      });
      setAiOpen(false);
      await load();
    } catch (error) {
      onError(error.message);
    } finally {
      setAiBusy(false);
    }
  }

  async function remove(item) {
    if (!window.confirm(t('quizSets.confirmDelete'))) return;
    try {
      await request(`/quiz-sets/${item.id}`, { method: 'DELETE' });
      await load();
    } catch (error) {
      onError(error.message);
    }
  }

  async function toggle(item) {
    try {
      await request(`/quiz-sets/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: item.isActive === false }),
      });
      await load();
    } catch (error) {
      onError(error.message);
    }
  }

  function updateQuestion(id, checked) {
    setForm(previous => ({
      ...previous,
      questionIds: checked ? [...previous.questionIds, id] : previous.questionIds.filter(item => item !== id),
    }));
  }

  const availableQuestions = questions.filter(question => {
    const typeOk = form.gameType === 'head-tilt' ? question.type === 'comparison' : question.type !== 'comparison';
    const subjectOk = !form.subject || question.subject === form.subject;
    const gradeOk = !form.grade || question.grade === form.grade;
    return typeOk && subjectOk && gradeOk;
  });

  const activeProviderMeta = DEFAULT_AI_PROVIDERS.find(p => p.id === aiForm.provider) || DEFAULT_AI_PROVIDERS[0];

  return (
    <section className="content-page quiz-set-page">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">{t('quizSets.eyebrow')}</p>
          <h1>{t('quizSets.title')}</h1>
          <p className="muted-copy">{t('quizSets.description')}</p>
        </div>
        <div className="actions">
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              setAiForm(defaultAiPackForm);
              setAiOpen(true);
            }}
          >
            ✨ Tạo bộ đề bằng AI
          </button>
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              setEditing(null);
              setForm(emptyForm);
              setOpen(true);
            }}
          >
            + {t('quizSets.create')}
          </button>
        </div>
      </div>

      {/* AI Quiz Set Generator Modal */}
      {aiOpen && (
        <div className="class-create-overlay" role="dialog" aria-modal="true" aria-label="Tạo bộ đề bằng AI">
          <form className="class-create-modal quiz-set-modal" onSubmit={generateAiQuizSet}>
            <div className="modal-heading">
              <div>
                <p className="eyebrow">AI QUIZ PACK · GLOBAL SUCCESS & PEARSON / OCEAN EDU</p>
                <h2>✨ Tạo bộ đề tự động bằng AI theo khung chương trình</h2>
              </div>
              <button className="modal-close" type="button" onClick={() => setAiOpen(false)} aria-label={t('common.close')}>
                ×
              </button>
            </div>
            <div className="form-grid">
              <label className="field wide">
                Tên bộ đề (tùy chọn — để trống sẽ đặt tự động theo Unit)
                <input
                  value={aiForm.title}
                  onChange={e => setAiForm({ ...aiForm, title: e.target.value })}
                  placeholder="VD: Bộ đề Tiếng Anh Lớp 6 - Unit 1 & Pearson English Code"
                />
              </label>
              <label className="field">
                Môn học
                <select
                  value={aiForm.subject}
                  onChange={e => {
                    const nextSubject = e.target.value;
                    const nextGrade =
                      nextSubject !== 'Tiếng Anh' && !['1', '2', '3', '4', '5'].includes(aiForm.grade) ? '4' : aiForm.grade;
                    setAiForm({ ...aiForm, subject: nextSubject, grade: nextGrade, templateId: '' });
                  }}
                >
                  <option>Tiếng Anh</option>
                  <option>Toán học</option>
                  <option>Tiếng Việt</option>
                </select>
              </label>
              <label className="field">
                Khối lớp
                <select value={aiForm.grade} onChange={e => setAiForm({ ...aiForm, grade: e.target.value, templateId: '' })}>
                  {aiForm.subject === 'Tiếng Anh' && <option value="0">Mầm non (3–6 tuổi)</option>}
                  {(aiForm.subject === 'Tiếng Anh'
                    ? ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
                    : ['1', '2', '3', '4', '5']
                  ).map(g => (
                    <option key={g} value={g}>
                      Lớp {g}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Hình thức câu hỏi
                <select value={aiForm.questionType} onChange={e => setAiForm({ ...aiForm, questionType: e.target.value, templateId: '' })}>
                  <option value="multiple-choice">Trắc nghiệm · 4 đáp án</option>
                  <option value="essay">Tự luận / Điền từ / Viết câu</option>
                </select>
              </label>
              <label className="field wide">
                Dạng bài tập chuyên sâu
                <select value={aiForm.templateId} onChange={e => setAiForm({ ...aiForm, templateId: e.target.value })}>
                  <option value="">🎲 Phối hợp đa dạng tất cả các dạng bài chuẩn của khối lớp</option>
                  {aiTemplates
                    .filter(tpl => tpl.questionType === aiForm.questionType && tpl.templateJson?.archetype !== 'mixed')
                    .map(tpl => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.title}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                Độ khó
                <select value={aiForm.difficulty} onChange={e => setAiForm({ ...aiForm, difficulty: e.target.value })}>
                  {['Dễ', 'Vừa', 'Khó', 'Nâng cao'].map(lvl => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Số lượng câu (1–30)
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={aiForm.count}
                  onChange={e => setAiForm({ ...aiForm, count: Number(e.target.value) || 10 })}
                />
              </label>
              <label className="field">
                Thời gian/câu (giây)
                <input
                  type="number"
                  min="10"
                  max="180"
                  value={aiForm.timeLimitSeconds}
                  onChange={e => setAiForm({ ...aiForm, timeLimitSeconds: Number(e.target.value) || 30 })}
                />
              </label>

              <label className="field">
                AI Provider
                <select
                  value={aiForm.provider}
                  onChange={e => {
                    const p = DEFAULT_AI_PROVIDERS.find(item => item.id === e.target.value) || DEFAULT_AI_PROVIDERS[0];
                    setAiForm({ ...aiForm, provider: p.id, model: p.defaultModel });
                  }}
                >
                  {DEFAULT_AI_PROVIDERS.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Model
                <select value={aiForm.model} onChange={e => setAiForm({ ...aiForm, model: e.target.value })}>
                  {activeProviderMeta.models.map(m => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field wide">
                API Key (để trống nếu máy chủ đã cấu hình sẵn)
                <input
                  type="password"
                  value={aiForm.apiKey}
                  onChange={e => setAiForm({ ...aiForm, apiKey: e.target.value })}
                  placeholder={activeProviderMeta.placeholderKey}
                />
              </label>

              <LessonPicker
                lessons={aiLessons}
                selected={aiSelectedLessons}
                onChange={setAiSelectedLessons}
                label="Chọn Unit / Bài học (Global Success & Pearson)"
              />
            </div>

            <div className="modal-actions">
              <button className="secondary-button" type="button" onClick={() => setAiOpen(false)}>
                {t('common.cancel')}
              </button>
              <button className="primary-button" type="submit" disabled={aiBusy}>
                {aiBusy ? 'Đang biên soạn bộ đề bằng AI...' : '✨ Khởi tạo bộ đề ngay'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Create / Edit Quiz Set Modal */}
      {open && (
        <div className="class-create-overlay" role="dialog" aria-modal="true">
          <form className="class-create-modal quiz-set-modal" onSubmit={save}>
            <div className="modal-heading">
              <div>
                <p className="eyebrow">{t('quizSets.eyebrow')}</p>
                <h2>{editing ? t('quizSets.editTitle') : t('quizSets.createTitle')}</h2>
              </div>
              <button className="modal-close" type="button" onClick={reset} aria-label={t('common.close')}>
                ×
              </button>
            </div>
            <div className="form-grid">
              <label className="field wide">
                {t('quizSets.name')}
                <input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} />
              </label>
              <label className="field wide">
                {t('quizSets.descriptionField')}
                <textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} />
              </label>
              <label className="field wide">
                Loại game
                <select
                  value={form.gameType}
                  onChange={event => setForm({ ...form, gameType: event.target.value, questionIds: [] })}
                >
                  <option value="realtime">Game quiz realtime / Bài tập về nhà · trắc nghiệm & tự luận</option>
                  <option value="head-tilt">Game lắc đầu · câu hỏi so sánh &lt;, &gt;, =</option>
                </select>
              </label>
              <label className="field">
                {t('quizSets.subject')}
                <select value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })}>
                  <option value="">{t('quizSets.allSubjects')}</option>
                  <option>Toán học</option>
                  <option>Tiếng Việt</option>
                  <option>Tiếng Anh</option>
                </select>
              </label>
              <label className="field">
                {t('quizSets.grade')}
                <select value={form.grade} onChange={event => setForm({ ...form, grade: event.target.value })}>
                  <option value="">{t('quizSets.allGrades')}</option>
                  {ALL_GRADE_OPTIONS.map(item => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t('quizSets.timeLimit')}
                <input
                  type="number"
                  min="10"
                  value={form.timeLimitSeconds}
                  onChange={event => setForm({ ...form, timeLimitSeconds: event.target.value })}
                />
              </label>
              <label className="field">
                {t('quizSets.status')}
                <select
                  value={form.isActive ? 'active' : 'inactive'}
                  onChange={event => setForm({ ...form, isActive: event.target.value === 'active' })}
                >
                  <option value="active">{t('quizSets.active')}</option>
                  <option value="inactive">{t('quizSets.inactive')}</option>
                </select>
              </label>
              <div className="question-picker wide">
                <strong>
                  {t('quizSets.chooseQuestions')} ({form.questionIds.length})
                </strong>
                {availableQuestions.map(question => (
                  <label className="check" key={question.id}>
                    <input
                      type="checkbox"
                      checked={form.questionIds.includes(question.id)}
                      onChange={event => updateQuestion(question.id, event.target.checked)}
                    />
                    {question.question}
                    <small>
                      {question.subject} · {question.grade} ·{' '}
                      {question.type === 'comparison' ? 'So sánh' : question.type === 'essay' ? 'Tự luận' : 'Trắc nghiệm'}
                    </small>
                  </label>
                ))}
              </div>
            </div>
            <div className="modal-actions">
              <button className="secondary-button" type="button" onClick={reset}>
                {t('common.cancel')}
              </button>
              <button className="primary-button" type="submit" disabled={busy}>
                {busy ? t('common.loading') : editing ? t('quizSets.save') : t('quizSets.create')}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="dashboard-panel quiz-table-panel">
        <div className="panel-heading">
          <div>
            <h2>{t('quizSets.list')}</h2>
            <small>{t('quizSets.filteredCount', { count: filtered.length })}</small>
          </div>
          <button
            className="secondary-button"
            type="button"
            onClick={() => setFilters({ title: '', subject: '', grade: '', status: '' })}
          >
            {t('quizSets.clearFilters')}
          </button>
        </div>
        <div className="filters">
          <input
            placeholder={t('quizSets.filterName')}
            value={filters.title}
            onChange={e => setFilters({ ...filters, title: e.target.value })}
          />
          <select value={filters.subject} onChange={e => setFilters({ ...filters, subject: e.target.value })}>
            <option value="">{t('quizSets.allSubjects')}</option>
            <option value="Tiếng Anh">Tiếng Anh</option>
            <option value="Toán học">Toán học</option>
            <option value="Tiếng Việt">Tiếng Việt</option>
          </select>
          <select value={filters.grade} onChange={e => setFilters({ ...filters, grade: e.target.value })}>
            <option value="">{t('quizSets.allGrades')}</option>
            {ALL_GRADE_OPTIONS.map(g => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="management-table-wrap">
          <table className="management-table quiz-table">
            <thead>
              <tr>
                <th>{t('quizSets.name')}</th>
                <th>{t('quizSets.subject')}</th>
                <th>Loại game</th>
                <th>{t('quizSets.grade')}</th>
                <th>{t('quizSets.questionCount')}</th>
                <th>{t('quizSets.status')}</th>
                <th>{t('quizSets.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.title}</strong>
                    <small>{item.description || '—'}</small>
                  </td>
                  <td>{item.subject || '—'}</td>
                  <td>{item.gameType === 'head-tilt' ? '↔ Lắc đầu' : '● Realtime'}</td>
                  <td>{item.grade || '—'}</td>
                  <td>{item.questionCount || 0}</td>
                  <td>
                    <span className={`status-badge ${item.isActive === false ? 'inactive' : 'active'}`}>
                      {item.isActive === false ? t('quizSets.inactive') : t('quizSets.active')}
                    </span>
                  </td>
                  <td className="quiz-actions table-actions">
                    <TableAction action="edit" label={t('quizSets.edit')} onClick={() => openEdit(item)} />
                    <TableAction
                      action={item.isActive === false ? 'activate' : 'deactivate'}
                      label={item.isActive === false ? t('quizSets.activate') : t('quizSets.deactivate')}
                      onClick={() => toggle(item)}
                    />
                    <TableAction action="delete" label={t('quizSets.delete')} danger onClick={() => remove(item)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty-state compact">
              <small>{t('quizSets.empty')}</small>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
