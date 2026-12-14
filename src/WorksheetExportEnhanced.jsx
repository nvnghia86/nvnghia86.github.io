import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LessonPicker from './LessonPicker';

const API = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const grades = ['Mầm non', ...Array.from({ length: 12 }, (_, index) => `Lớp ${index + 1}`)];
const levels = ['Dễ', 'Vừa', 'Khó', 'Nâng cao'];

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) throw new Error(payload.error?.message || payload.error || 'Không thể hoàn tất yêu cầu.');
  return payload.success === true && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

export default function WorksheetExportEnhanced({ onError }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    title: 'Phiếu bài tập',
    subject: 'Toán học',
    grade: 'Lớp 4',
    levels: [],
    types: ['multiple-choice', 'essay'],
    lessonIds: [],
  });
  const [lessons, setLessons] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [selected, setSelected] = useState([]);
  const [mode, setMode] = useState(null);
  const [specs, setSpecs] = useState([{ type: 'multiple-choice', level: 'Dễ', count: 5, templateId: '' }]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const cleanG = form.grade === 'Mầm non' ? '0' : form.grade.replace('Lớp ', '');
    request(`/curriculum?grade=${encodeURIComponent(cleanG)}&subject=${encodeURIComponent(form.subject)}`)
      .then(data => setLessons(data.lessons || []))
      .catch(error => onError(error.message));
    request(`/worksheet/templates?grade=${encodeURIComponent(form.grade)}&subject=${encodeURIComponent(form.subject)}`)
      .then(data => setTemplates(data.items || []))
      .catch(() => setTemplates([]));
    setSpecs(prev => prev.map(row => ({ ...row, templateId: '' })));
  }, [form.grade, form.subject]);

  function toggle(key, value) {
    setForm(previous => ({
      ...previous,
      [key]: previous[key].includes(value) ? previous[key].filter(item => item !== value) : [...previous[key], value],
    }));
  }

  async function search() {
    setBusy(true);
    try {
      const data = await request('/worksheet/search', { method: 'POST', body: JSON.stringify(form) });
      setCandidates(data.items || []);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    setBusy(true);
    try {
      const data = await request(mode === 'auto' ? '/worksheet/auto-select' : '/worksheet/generate-ai', {
        method: 'POST',
        body: JSON.stringify({ ...form, specs }),
      });
      setCandidates(data.items || []);
      setSelected(data.items || []);
      setMode(null);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportDocx() {
    if (!selected.length) return;
    setBusy(true);
    try {
      const response = await fetch(`${API}/worksheet/export`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          subject: form.subject,
          grade: form.grade,
          questionIds: selected.map(item => item.id),
        }),
      });
      if (!response.ok) throw new Error('Không thể xuất phiếu Word.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${form.title || 'phieu-bai-tap'}.docx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      onError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function toggleQuestion(question) {
    setSelected(previous =>
      previous.some(item => item.id === question.id) ? previous.filter(item => item.id !== question.id) : [...previous, question]
    );
  }

  return (
    <section className="content-page worksheet-page">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">{t('worksheet.eyebrow')}</p>
          <h1>{t('worksheet.title')}</h1>
          <p className="muted-copy">{t('worksheet.description')}</p>
        </div>
      </div>

      <article className="dashboard-panel worksheet-filters">
        <div className="form-grid">
          <label className="field wide">
            {t('worksheet.titleLabel')}
            <input value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} />
          </label>
          <label className="field">
            {t('worksheet.subject')}
            <select
              value={form.subject}
              onChange={event => {
                const nextSub = event.target.value;
                const nextGrade =
                  nextSub !== 'Tiếng Anh' && !['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5'].includes(form.grade) ? 'Lớp 4' : form.grade;
                setForm({ ...form, subject: nextSub, grade: nextGrade, lessonIds: [] });
              }}
            >
              <option>Toán học</option>
              <option>Tiếng Việt</option>
              <option>Tiếng Anh</option>
            </select>
          </label>
          <label className="field">
            {t('worksheet.grade')}
            <select value={form.grade} onChange={event => setForm({ ...form, grade: event.target.value, lessonIds: [] })}>
              {(form.subject === 'Tiếng Anh' ? grades : ['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4', 'Lớp 5']).map(item => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <div className="wide filter-group">
            <b>{t('worksheet.levels')}</b>
            <div>
              {levels.map(level => (
                <label className="check inline-check" key={level}>
                  <input type="checkbox" checked={form.levels.includes(level)} onChange={() => toggle('levels', level)} />
                  {level}
                </label>
              ))}
            </div>
          </div>
          <div className="wide filter-group">
            <b>{t('worksheet.types')}</b>
            <div>
              <label className="check inline-check">
                <input
                  type="checkbox"
                  checked={form.types.includes('multiple-choice')}
                  onChange={() => toggle('types', 'multiple-choice')}
                />
                {t('worksheet.multipleChoice')}
              </label>
              <label className="check inline-check">
                <input type="checkbox" checked={form.types.includes('essay')} onChange={() => toggle('types', 'essay')} />
                {t('worksheet.essay')}
              </label>
            </div>
          </div>
          <LessonPicker
            lessons={lessons}
            selected={form.lessonIds}
            onChange={lessonIds => setForm(previous => ({ ...previous, lessonIds }))}
            label={t('worksheet.lessons')}
          />
        </div>
        <div className="worksheet-actions">
          <button className="secondary-button" type="button" disabled={busy} onClick={search}>
            {t('worksheet.search')}
          </button>
          <button className="secondary-button" type="button" disabled={busy} onClick={() => setMode('auto')}>
            {t('worksheet.autoSelect')}
          </button>
          <button className="primary-button" type="button" disabled={busy} onClick={() => setMode('ai')}>
            {t('worksheet.generateAi')}
          </button>
          <button className="primary-button" type="button" disabled={busy || !selected.length} onClick={exportDocx}>
            {t('worksheet.export')}
          </button>
        </div>
      </article>

      <article className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">{t('worksheet.candidates')}</p>
            <h2>{t('worksheet.selected', { count: selected.length })}</h2>
          </div>
          <span className="panel-kicker">{candidates.length}</span>
        </div>
        <div className="worksheet-question-list">
          {candidates.map(question => (
            <label
              key={question.id}
              className={`worksheet-question ${selected.some(item => item.id === question.id) ? 'selected' : ''}`}
            >
              <input
                type="checkbox"
                checked={selected.some(item => item.id === question.id)}
                onChange={() => toggleQuestion(question)}
              />
              <span>
                <b>{question.question}</b>
                <small>
                  {question.subject} · {question.grade} · {question.level} ·{' '}
                  {question.type === 'essay' ? t('worksheet.essay') : t('worksheet.multipleChoice')}
                </small>
              </span>
            </label>
          ))}
          {!candidates.length && (
            <div className="empty-state compact">
              <small>{t('worksheet.noQuestions')}</small>
            </div>
          )}
        </div>
      </article>

      {mode && (
        <div className="auth-overlay">
          <div className="auth-card worksheet-modal">
            <button className="close-auth" type="button" onClick={() => setMode(null)}>
              ×
            </button>
            <p className="eyebrow">{mode === 'ai' ? 'AI' : t('worksheet.candidates')}</p>
            <h2>{t('worksheet.configure')}</h2>
            <div className="worksheet-specs">
              {specs.map((spec, index) => (
                <div className="worksheet-spec-row" key={index}>
                  <label className="field">
                    {t('worksheet.types')}
                    <select
                      value={spec.type}
                      onChange={event =>
                        setSpecs(previous =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, type: event.target.value, templateId: '' } : item
                          )
                        )
                      }
                    >
                      <option value="multiple-choice">{t('worksheet.multipleChoice')}</option>
                      <option value="essay">{t('worksheet.essay')}</option>
                    </select>
                  </label>
                  <label className="field">
                    {t('worksheet.levels')}
                    <select
                      value={spec.level}
                      onChange={event =>
                        setSpecs(previous =>
                          previous.map((item, itemIndex) => (itemIndex === index ? { ...item, level: event.target.value } : item))
                        )
                      }
                    >
                      {levels.map(level => (
                        <option key={level}>{level}</option>
                      ))}
                    </select>
                  </label>
                  {mode === 'ai' && (
                    <label className="field">
                      {t('worksheet.template')}
                      <select
                        value={spec.templateId || ''}
                        onChange={event =>
                          setSpecs(previous =>
                            previous.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, templateId: event.target.value } : item
                            )
                          )
                        }
                      >
                        <option value="">Đa dạng các dạng bài</option>
                        {templates
                          .filter(tpl => tpl.questionType === spec.type && tpl.templateJson?.archetype !== 'mixed')
                          .map(tpl => (
                            <option key={tpl.id} value={tpl.id}>
                              {tpl.title}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <label className="field">
                    {t('worksheet.count')}
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={spec.count}
                      onChange={event =>
                        setSpecs(previous =>
                          previous.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, count: Number(event.target.value) } : item
                          )
                        )
                      }
                    />
                  </label>
                  {specs.length > 1 && (
                    <button
                      type="button"
                      className="text-button danger"
                      onClick={() => setSpecs(previous => previous.filter((_, i) => i !== index))}
                    >
                      Xóa
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setSpecs(previous => [...previous, { type: 'multiple-choice', level: 'Dễ', count: 2, templateId: '' }])}
              >
                {t('worksheet.addRow')}
              </button>
              <button className="primary-button" type="button" disabled={busy} onClick={generate}>
                {busy ? t('worksheet.generating') : t('worksheet.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
