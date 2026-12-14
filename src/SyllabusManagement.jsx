import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  CheckSquare,
  Edit3,
  Film,
  Filter,
  FolderTree,
  Headphones,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { CoursewareMaterialInput, CoursewareMediaGallery } from './CoursewareMediaViewer';
import { decodeQuestionText } from './QuestionFormComparison';
import './courseware.css';

const SUBJECT_OPTIONS = ['Tiếng Anh', 'Toán học', 'Tiếng Việt'];
const GRADE_OPTIONS = ['Mầm non', ...Array.from({ length: 12 }, (_, idx) => `Lớp ${idx + 1}`)];

function typeLabel(type) {
  if (type === 'essay') return 'Tự luận / Điền đáp án';
  if (type === 'comparison') return 'So sánh (<, =, >)';
  return 'Trắc nghiệm 4 lựa chọn';
}

function DependentQuestionPicker({ api, initialQuestions = [], selectedIds, onChangeSelectedIds, defaultSubject = '', defaultGrade = '' }) {
  const [filters, setFilters] = useState({
    subject: defaultSubject || '',
    grade: defaultGrade || '',
    lessonId: '',
    type: '',
    level: '',
    search: '',
  });
  const [bankItems, setBankItems] = useState([]);
  const [facets, setFacets] = useState({
    subjects: [],
    grades: [],
    lessons: [],
    types: [],
    levels: [],
  });
  const [loading, setLoading] = useState(false);
  const [selectedCache, setSelectedCache] = useState(() => {
    const map = new Map();
    for (const q of initialQuestions) {
      if (q?.id) map.set(q.id, q);
    }
    return map;
  });

  // Load any missing selected question objects by IDs
  useEffect(() => {
    const missing = selectedIds.filter(qId => !selectedCache.has(qId));
    if (!missing.length) return;
    let active = true;
    api(`/courseware/question-bank?ids=${encodeURIComponent(missing.join(','))}`)
      .then(res => {
        if (!active) return;
        setSelectedCache(prev => {
          const next = new Map(prev);
          for (const item of res.items || []) next.set(item.id, item);
          return next;
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, [api, selectedIds]);

  // Query bank & dependent facets whenever filters change
  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = Object.entries(filters)
      .filter(([, val]) => String(val || '').trim() !== '')
      .map(([k, val]) => `${encodeURIComponent(k)}=${encodeURIComponent(val)}`)
      .join('&');

    api(`/courseware/question-bank${qs ? `?${qs}` : ''}`)
      .then(res => {
        if (!active) return;
        const items = res.items || [];
        setBankItems(items);
        if (res.facets) setFacets(res.facets);
        setSelectedCache(prev => {
          const next = new Map(prev);
          for (const item of items) next.set(item.id, item);
          return next;
        });
      })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, filters.subject, filters.grade, filters.lessonId, filters.type, filters.level, filters.search]);

  function handleSubjectChange(nextSubject) {
    // Dependent reset: changing Subject resets Grade, Lesson, Type, Level
    setFilters(prev => ({
      ...prev,
      subject: nextSubject,
      grade: '',
      lessonId: '',
      type: '',
      level: '',
    }));
  }

  function handleGradeChange(nextGrade) {
    // Dependent reset: changing Grade resets Lesson, Type, Level
    setFilters(prev => ({
      ...prev,
      grade: nextGrade,
      lessonId: '',
      type: '',
      level: '',
    }));
  }

  function handleLessonChange(nextLessonId) {
    // Dependent reset: changing Lesson resets Type, Level
    setFilters(prev => ({
      ...prev,
      lessonId: nextLessonId,
      type: '',
      level: '',
    }));
  }

  function handleTypeChange(nextType) {
    // Dependent reset: changing Type resets Level
    setFilters(prev => ({
      ...prev,
      type: nextType,
      level: '',
    }));
  }

  function toggleQuestion(item) {
    setSelectedCache(prev => new Map(prev).set(item.id, item));
    if (selectedIds.includes(item.id)) {
      onChangeSelectedIds(selectedIds.filter(id => id !== item.id));
    } else {
      onChangeSelectedIds([...selectedIds, item.id]);
    }
  }

  function selectAllVisible() {
    const merged = [...selectedIds];
    const seen = new Set(merged);
    for (const item of bankItems) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item.id);
      }
    }
    onChangeSelectedIds(merged);
  }

  function moveQuestion(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) return;
    const copy = [...selectedIds];
    const [picked] = copy.splice(index, 1);
    copy.splice(target, 0, picked);
    onChangeSelectedIds(copy);
  }

  const selectedQuestions = selectedIds.map(qId => selectedCache.get(qId) || { id: qId, question: `Câu hỏi #${qId.slice(0, 8)}` });

  return (
    <div className="cw-qpicker-box">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Filter size={16} /> Kho câu hỏi bài tập theo buổi (Bộ lọc phụ thuộc: Môn → Lớp → Bài học → Hình thức → Độ khó)
        </strong>
        <div style={{ display: 'flex', gap: 8 }}>
          {bankItems.length > 0 && (
            <button type="button" className="secondary-button" onClick={selectAllVisible}>
              <CheckSquare size={15} /> Chọn tất cả ({bankItems.length})
            </button>
          )}
          {Object.values(filters).some(Boolean) && (
            <button
              type="button"
              className="text-button"
              onClick={() => setFilters({ subject: '', grade: '', lessonId: '', type: '', level: '', search: '' })}
            >
              Xóa bộ lọc
            </button>
          )}
        </div>
      </div>

      <div className="cw-filter-bar">
        <label>
          1. Môn học
          <select
            aria-label="Lọc môn học kho câu hỏi"
            value={filters.subject}
            onChange={e => handleSubjectChange(e.target.value)}
          >
            <option value="">Tất cả môn học</option>
            {(facets.subjects?.length ? facets.subjects : SUBJECT_OPTIONS.map(v => ({ value: v, count: 0 }))).map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.value} {opt.count !== undefined ? `(${opt.count})` : ''}
              </option>
            ))}
          </select>
        </label>

        <label>
          2. Khối lớp {filters.subject ? `(${filters.subject})` : ''}
          <select
            aria-label="Lọc khối lớp kho câu hỏi"
            value={filters.grade}
            onChange={e => handleGradeChange(e.target.value)}
          >
            <option value="">Tất cả khối lớp</option>
            {facets.grades.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>
        </label>

        <label>
          3. Bài học / Chủ đề phụ thuộc
          <select
            aria-label="Lọc bài học kho câu hỏi"
            value={filters.lessonId}
            onChange={e => handleLessonChange(e.target.value)}
            disabled={!facets.lessons.length}
          >
            <option value="">{facets.lessons.length ? 'Tất cả bài học' : 'Chọn Môn + Khối lớp trước'}</option>
            {facets.lessons.map(lesson => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.title} {lesson.count > 0 ? `(${lesson.count} câu)` : ''}
              </option>
            ))}
          </select>
        </label>

        <label>
          4. Hình thức bài
          <select
            aria-label="Lọc hình thức kho câu hỏi"
            value={filters.type}
            onChange={e => handleTypeChange(e.target.value)}
          >
            <option value="">Tất cả hình thức</option>
            {facets.types.map(opt => (
              <option key={opt.value} value={opt.value}>
                {typeLabel(opt.value)} ({opt.count})
              </option>
            ))}
          </select>
        </label>

        <label>
          5. Độ khó
          <select
            aria-label="Lọc độ khó kho câu hỏi"
            value={filters.level}
            onChange={e => setFilters(prev => ({ ...prev, level: e.target.value }))}
          >
            <option value="">Tất cả độ khó</option>
            {facets.levels.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>
        </label>

        <label>
          6. Từ khóa câu hỏi
          <input
            type="search"
            aria-label="Tìm từ khóa kho câu hỏi"
            placeholder="Nhập nội dung câu hỏi..."
            value={filters.search}
            onChange={e => setFilters(prev => ({ ...prev, search: e.target.value }))}
          />
        </label>
      </div>

      <div className="cw-qpicker-columns">
        <div>
          <div style={{ marginBottom: 8, fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
            Kết quả từ kho ({loading ? 'Đang tải...' : `${bankItems.length} câu hỏi`})
          </div>
          <div className="cw-qbank-scroll">
            {bankItems.map(q => {
              const checked = selectedIds.includes(q.id);
              return (
                <label key={q.id} className={`cw-qbank-row ${checked ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleQuestion(q)}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                    <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>
                      {decodeQuestionText(q.question)}
                    </strong>
                    <div className="cw-badge-row">
                      <span className="cw-badge blue">{q.subject}</span>
                      <span className="cw-badge">{q.grade}</span>
                      <span className="cw-badge amber">{q.level}</span>
                      <span className="cw-badge purple">{typeLabel(q.type)}</span>
                      {q.lessonTitle && <span className="cw-badge green">{q.lessonTitle}</span>}
                    </div>
                  </div>
                </label>
              );
            })}
            {!loading && bankItems.length === 0 && (
              <div className="empty" style={{ padding: 18 }}>
                Không có câu hỏi nào khớp với bộ lọc hiện tại.
              </div>
            )}
          </div>
        </div>

        <div>
          <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1d4ed8' }}>
              Đã chọn cho buổi học ({selectedQuestions.length} câu)
            </span>
            {selectedQuestions.length > 0 && (
              <button
                type="button"
                className="text-button danger"
                onClick={() => onChangeSelectedIds([])}
              >
                Bỏ chọn hết
              </button>
            )}
          </div>
          <div className="cw-qbank-scroll">
            {selectedQuestions.map((q, idx) => (
              <div key={q.id} className="cw-qbank-row" style={{ cursor: 'default', justifyContent: 'space-between' }}>
                <div style={{ flex: 1 }}>
                  <strong style={{ fontSize: '0.86rem', display: 'block' }}>
                    Câu {idx + 1}: {decodeQuestionText(q.question)}
                  </strong>
                  <small style={{ color: '#64748b' }}>
                    {[q.subject, q.grade, q.level].filter(Boolean).join(' · ')}
                  </small>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="cw-icon-btn"
                    disabled={idx === 0}
                    onClick={() => moveQuestion(idx, -1)}
                    aria-label="Chuyển câu lên"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="cw-icon-btn"
                    disabled={idx === selectedQuestions.length - 1}
                    onClick={() => moveQuestion(idx, 1)}
                    aria-label="Chuyển câu xuống"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    className="cw-icon-btn danger"
                    onClick={() => onChangeSelectedIds(selectedIds.filter(id => id !== q.id))}
                    aria-label="Xóa câu khỏi buổi học"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {selectedQuestions.length === 0 && (
              <div className="empty" style={{ padding: 18 }}>
                Chưa chọn câu hỏi nào. Khi có câu hỏi, hệ thống sẽ tự động giao bài tập cho học sinh ngay khi giáo viên ấn Kết thúc buổi học.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SessionEditorModal({ api, syllabus, initialSession, nextNumber, onClose, onSaved, onError }) {
  const isEdit = Boolean(initialSession?.id);
  const [form, setForm] = useState({
    sessionNumber: initialSession?.sessionNumber || nextNumber || 1,
    title: initialSession?.title || '',
    objectives: initialSession?.objectives || '',
    summary: initialSession?.summary || '',
    teachingNotes: initialSession?.teachingNotes || '',
    homeworkDueDays: initialSession?.homeworkDueDays || 3,
    homeworkDurationMinutes: initialSession?.homeworkDurationMinutes || '',
    homeworkAllowRetry: initialSession?.homeworkAllowRetry !== false,
    materials: Array.isArray(initialSession?.materials) ? initialSession.materials : [],
    flashcards: Array.isArray(initialSession?.flashcards) ? initialSession.flashcards : [],
    questionIds: Array.isArray(initialSession?.questionIds)
      ? initialSession.questionIds
      : (initialSession?.questions || []).map(q => q.id),
  });
  const [fcDraft, setFcDraft] = useState({ term: '', phonetic: '', meaning: '', example: '' });
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      onError?.('Hãy nhập tiêu đề buổi học.');
      return;
    }
    setSaving(true);
    try {
      const path = isEdit
        ? `/syllabi/${syllabus.id}/sessions/${initialSession.id}`
        : `/syllabi/${syllabus.id}/sessions`;
      const updatedSyllabus = await api(path, {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...form,
          sessionNumber: Number(form.sessionNumber) || 1,
          homeworkDueDays: Math.max(1, Number(form.homeworkDueDays) || 3),
          homeworkDurationMinutes: form.homeworkDurationMinutes ? Number(form.homeworkDurationMinutes) : null,
        }),
      });
      toast.success(isEdit ? 'Đã cập nhật buổi học trong giáo trình.' : 'Đã thêm buổi học mới vào giáo trình.');
      onSaved(updatedSyllabus);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="cw-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="cw-modal" onClick={e => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="cw-modal-header">
          <div>
            <p className="eyebrow" style={{ margin: 0 }}>{syllabus.title}</p>
            <h2>{isEdit ? `Chỉnh sửa Buổi ${form.sessionNumber}` : 'Soạn buổi học mới cho giáo trình'}</h2>
          </div>
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Đóng</button>
        </div>

        <div className="cw-modal-body">
          <div className="cw-filter-bar">
            <label>
              Buổi số
              <input
                type="number"
                min="1"
                value={form.sessionNumber}
                onChange={e => setForm({ ...form, sessionNumber: e.target.value })}
              />
            </label>
            <label style={{ gridColumn: 'span 3' }}>
              Tiêu đề buổi học *
              <input
                required
                placeholder="VD: Unit 1 - Animals & Phonics (Lesson 1)"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
              />
            </label>
          </div>

          <div className="cw-filter-bar" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <label>
              Mục tiêu buổi học (Học sinh xem được)
              <textarea
                rows={3}
                placeholder="VD: Nắm được 10 từ vựng động vật và mẫu câu hỏi đáp..."
                value={form.objectives}
                onChange={e => setForm({ ...form, objectives: e.target.value })}
              />
            </label>
            <label>
              Nội dung trọng tâm / Tóm tắt buổi học (Học sinh xem được)
              <textarea
                rows={3}
                placeholder="Tóm tắt kiến thức, ngữ pháp, dặn dò cho học sinh..."
                value={form.summary}
                onChange={e => setForm({ ...form, summary: e.target.value })}
              />
            </label>
            <label>
              Ghi chú sư phạm riêng cho Giáo viên
              <textarea
                rows={3}
                placeholder="Kịch bản hoạt động trên lớp, phân bổ thời gian..."
                value={form.teachingNotes}
                onChange={e => setForm({ ...form, teachingNotes: e.target.value })}
              />
            </label>
          </div>

          <div className="cw-card" style={{ background: '#f8fafc' }}>
            <div className="cw-card-head">
              <h3>1. Tài liệu buổi học (Ảnh, Video, Audio) — Đã đính kèm ({form.materials.length})</h3>
            </div>
            <CoursewareMaterialInput
              onAdd={mat => setForm(prev => ({ ...prev, materials: [...prev.materials, mat] }))}
              onError={onError}
            />
            <div style={{ marginTop: 14 }}>
              <CoursewareMediaGallery
                materials={form.materials}
                editable
                onRemove={idx =>
                  setForm(prev => ({
                    ...prev,
                    materials: prev.materials.filter((_, i) => i !== idx),
                  }))
                }
              />
            </div>
          </div>

          <div className="cw-card" style={{ background: '#f8fafc' }}>
            <div className="cw-card-head">
              <h3>2. Thẻ Từ vựng / Kiến thức Flashcards SRS theo buổi ({form.flashcards.length} thẻ)</h3>
            </div>
            <div className="cw-filter-bar" style={{ marginBottom: 10 }}>
              <label>
                Từ vựng / Thuật ngữ *
                <input
                  placeholder="VD: elephant"
                  value={fcDraft.term}
                  onChange={e => setFcDraft({ ...fcDraft, term: e.target.value })}
                />
              </label>
              <label>
                Phiên âm IPA (tuỳ chọn)
                <input
                  placeholder="VD: /ˈel.ɪ.fənt/"
                  value={fcDraft.phonetic}
                  onChange={e => setFcDraft({ ...fcDraft, phonetic: e.target.value })}
                />
              </label>
              <label>
                Nghĩa tiếng Việt / Giải nghĩa *
                <input
                  placeholder="VD: con voi"
                  value={fcDraft.meaning}
                  onChange={e => setFcDraft({ ...fcDraft, meaning: e.target.value })}
                />
              </label>
              <label>
                Câu ví dụ minh họa
                <input
                  placeholder="VD: An elephant has a long trunk."
                  value={fcDraft.example}
                  onChange={e => setFcDraft({ ...fcDraft, example: e.target.value })}
                />
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  if (!fcDraft.term.trim() || !fcDraft.meaning.trim()) {
                    onError?.('Hãy nhập Từ vựng và Nghĩa cho thẻ Flashcard.');
                    return;
                  }
                  setForm(prev => ({
                    ...prev,
                    flashcards: [
                      ...prev.flashcards,
                      {
                        term: fcDraft.term.trim(),
                        phonetic: fcDraft.phonetic.trim(),
                        meaning: fcDraft.meaning.trim(),
                        example: fcDraft.example.trim(),
                      },
                    ],
                  }));
                  setFcDraft({ term: '', phonetic: '', meaning: '', example: '' });
                }}
              >
                <Plus size={15} /> Thêm thẻ Flashcard vào buổi
              </button>
            </div>
            {form.flashcards.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
                {form.flashcards.map((fc, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 8,
                    }}
                  >
                    <div>
                      <strong>{fc.term}</strong>{' '}
                      {fc.phonetic && <small style={{ color: '#64748b' }}>{fc.phonetic}</small>}
                      <div style={{ fontSize: '0.84rem', color: '#1d4ed8' }}>{fc.meaning}</div>
                      {fc.example && <small style={{ color: '#475569' }}>“{fc.example}”</small>}
                    </div>
                    <button
                      type="button"
                      className="cw-icon-btn danger"
                      onClick={() =>
                        setForm(prev => ({
                          ...prev,
                          flashcards: prev.flashcards.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="cw-card" style={{ background: '#ffffff' }}>
            <div className="cw-card-head">
              <h3>3. Cấu hình & Chọn câu hỏi Bài tập tự động giao sau buổi học</h3>
            </div>
            <div className="cw-filter-bar" style={{ marginBottom: 12 }}>
              <label>
                Hạn làm bài tự động (ngày sau khi kết thúc buổi)
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={form.homeworkDueDays}
                  onChange={e => setForm({ ...form, homeworkDueDays: e.target.value })}
                />
              </label>
              <label>
                Thời lượng làm bài (phút, bỏ trống nếu không giới hạn)
                <input
                  type="number"
                  min="1"
                  max="180"
                  placeholder="Không giới hạn"
                  value={form.homeworkDurationMinutes}
                  onChange={e => setForm({ ...form, homeworkDurationMinutes: e.target.value })}
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <label className="cw-check-label" style={{ width: '100%' }}>
                  <input
                    type="checkbox"
                    checked={form.homeworkAllowRetry}
                    onChange={e => setForm({ ...form, homeworkAllowRetry: e.target.checked })}
                  />
                  Cho phép học sinh làm lại bài tập (tối đa 3 lần)
                </label>
              </div>
            </div>

            <DependentQuestionPicker
              api={api}
              initialQuestions={initialSession?.questions || []}
              selectedIds={form.questionIds}
              onChangeSelectedIds={nextIds => setForm(prev => ({ ...prev, questionIds: nextIds }))}
              defaultSubject={syllabus.subject}
              defaultGrade={syllabus.grade}
            />
          </div>
        </div>

        <div className="cw-modal-footer">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Hủy</button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu cập nhật buổi học' : 'Lưu buổi học vào giáo trình'}
          </button>
        </div>
      </form>
    </div>
  );
}

function SyllabusFormModal({ api, flatLevels, initialSyllabus, defaultLevelId, onClose, onSaved, onError }) {
  const isEdit = Boolean(initialSyllabus?.id);
  const [form, setForm] = useState({
    title: initialSyllabus?.title || '',
    subject: initialSyllabus?.subject || 'Tiếng Anh',
    grade: initialSyllabus?.grade || '',
    description: initialSyllabus?.description || '',
    isShared: initialSyllabus?.isShared !== false,
    levelIds: Array.isArray(initialSyllabus?.levelIds)
      ? initialSyllabus.levelIds
      : defaultLevelId
      ? [defaultLevelId]
      : [],
  });
  const [saving, setSaving] = useState(false);

  function toggleLevel(levelId) {
    setForm(prev => ({
      ...prev,
      levelIds: prev.levelIds.includes(levelId)
        ? prev.levelIds.filter(id => id !== levelId)
        : [...prev.levelIds, levelId],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) {
      onError?.('Tên giáo trình là bắt buộc.');
      return;
    }
    setSaving(true);
    try {
      const saved = await api(isEdit ? `/syllabi/${initialSyllabus.id}` : '/syllabi', {
        method: isEdit ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      });
      toast.success(isEdit ? 'Đã cập nhật thông tin giáo trình.' : 'Đã tạo giáo trình mới.');
      onSaved(saved);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="cw-modal-backdrop" onClick={() => !saving && onClose()}>
      <form className="cw-modal narrow" onClick={e => e.stopPropagation()} onSubmit={handleSubmit}>
        <div className="cw-modal-header">
          <h2>{isEdit ? 'Cập nhật giáo trình' : 'Tạo giáo trình mới'}</h2>
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Đóng</button>
        </div>
        <div className="cw-modal-body">
          <label className="field">
            Tên giáo trình *
            <input
              required
              placeholder="VD: Giáo trình Tiếng Anh Giao tiếp & Ngữ pháp Tiểu học"
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <div className="cw-filter-bar">
            <label>
              Môn học chính
              <select value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })}>
                {SUBJECT_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>
              Khối lớp tham chiếu
              <select value={form.grade} onChange={e => setForm({ ...form, grade: e.target.value })}>
                <option value="">Đa khối lớp / Linh hoạt</option>
                {GRADE_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
          </div>
          <label className="field">
            Mô tả giáo trình
            <textarea
              rows={3}
              placeholder="Mô tả lộ trình, đối tượng học sinh, đầu ra..."
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
            />
          </label>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <strong style={{ fontSize: '0.88rem' }}>
                Thuộc các Level (1 giáo trình có thể thuộc nhiều Level khác nhau) — Đã chọn: {form.levelIds.length}
              </strong>
            </div>
            {flatLevels.length > 0 ? (
              <div className="cw-level-selector-grid">
                {flatLevels.map(lvl => (
                  <label key={lvl.id} className="cw-check-label">
                    <input
                      type="checkbox"
                      checked={form.levelIds.includes(lvl.id)}
                      onChange={() => toggleLevel(lvl.id)}
                    />
                    <span>{lvl.pathLabel}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="muted-copy" style={{ margin: 0 }}>
                Chưa có Level nào. Bạn có thể tạo cây Chương trình học → Module → Level ở cột bên trái rồi gán cho giáo trình.
              </p>
            )}
          </div>

          <label className="cw-check-label">
            <input
              type="checkbox"
              checked={form.isShared}
              onChange={e => setForm({ ...form, isShared: e.target.checked })}
            />
            Chia sẻ giáo trình cho các giáo viên khác trong hệ thống cùng sử dụng
          </label>
        </div>
        <div className="cw-modal-footer">
          <button type="button" className="secondary-button" onClick={onClose} disabled={saving}>Hủy</button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? 'Đang lưu...' : isEdit ? 'Lưu thay đổi' : 'Tạo giáo trình'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function SyllabusManagement({ api, onError }) {
  const [tree, setTree] = useState({ programs: [], flatLevels: [] });
  const [syllabi, setSyllabi] = useState([]);
  const [selectedSyllabus, setSelectedSyllabus] = useState(null);
  const [loading, setLoading] = useState(true);

  // Tree filter state
  const [filterNode, setFilterNode] = useState({ type: 'all', id: '' });
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');

  // Quick hierarchy creation forms
  const [addingProgram, setAddingProgram] = useState(false);
  const [programName, setProgramName] = useState('');
  const [programCode, setProgramCode] = useState('');
  const [addingModuleForProgram, setAddingModuleForProgram] = useState(null);
  const [moduleName, setModuleName] = useState('');
  const [addingLevelForModule, setAddingLevelForModule] = useState(null);
  const [levelName, setLevelName] = useState('');

  // Modals
  const [syllabusModal, setSyllabusModal] = useState(null); // null | { mode: 'create'|'edit', syllabus? }
  const [sessionModal, setSessionModal] = useState(null); // null | { session? }
  const [expandedSessionId, setExpandedSessionId] = useState(null);

  async function reloadAll(keepSyllabusId = selectedSyllabus?.id) {
    setLoading(true);
    try {
      const [treeRes, sylRes] = await Promise.all([
        api('/courseware/tree'),
        api('/syllabi'),
      ]);
      setTree(treeRes || { programs: [], flatLevels: [] });
      const items = sylRes?.items || [];
      setSyllabi(items);
      if (keepSyllabusId) {
        const exists = items.some(s => s.id === keepSyllabusId);
        if (exists) {
          const full = await api(`/syllabi/${keepSyllabusId}`);
          setSelectedSyllabus(full);
        } else {
          setSelectedSyllabus(null);
        }
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reloadAll(null);
  }, []);

  async function openSyllabusDetail(syllabusId) {
    try {
      const full = await api(`/syllabi/${syllabusId}`);
      setSelectedSyllabus(full);
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleCreateProgram(e) {
    e.preventDefault();
    if (!programName.trim()) return;
    try {
      await api('/courseware/programs', {
        method: 'POST',
        body: JSON.stringify({ name: programName.trim(), code: programCode.trim() }),
      });
      setProgramName('');
      setProgramCode('');
      setAddingProgram(false);
      toast.success('Đã tạo Chương trình học.');
      reloadAll();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleCreateModule(e, programId) {
    e.preventDefault();
    if (!moduleName.trim()) return;
    try {
      await api('/courseware/modules', {
        method: 'POST',
        body: JSON.stringify({ programId, name: moduleName.trim() }),
      });
      setModuleName('');
      setAddingModuleForProgram(null);
      toast.success('Đã thêm Module.');
      reloadAll();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleCreateLevel(e, moduleId) {
    e.preventDefault();
    if (!levelName.trim()) return;
    try {
      await api('/courseware/levels', {
        method: 'POST',
        body: JSON.stringify({ moduleId, name: levelName.trim() }),
      });
      setLevelName('');
      setAddingLevelForModule(null);
      toast.success('Đã thêm Level.');
      reloadAll();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleDeleteNode(kind, nodeId, label) {
    if (!window.confirm(`Xóa ${label}?`)) return;
    try {
      await api(`/courseware/${kind}/${nodeId}`, { method: 'DELETE' });
      if (filterNode.id === nodeId) setFilterNode({ type: 'all', id: '' });
      reloadAll();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleDeleteSyllabus(syl) {
    if (!window.confirm(`Xóa giáo trình "${syl.title}"?`)) return;
    try {
      await api(`/syllabi/${syl.id}`, { method: 'DELETE' });
      toast.success('Đã xóa giáo trình.');
      reloadAll(selectedSyllabus?.id === syl.id ? null : selectedSyllabus?.id);
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleDeleteSession(sess) {
    if (!selectedSyllabus || !window.confirm(`Xóa buổi "${sess.title}" khỏi giáo trình?`)) return;
    try {
      const updated = await api(`/syllabi/${selectedSyllabus.id}/sessions/${sess.id}`, { method: 'DELETE' });
      setSelectedSyllabus(updated);
      reloadAll(selectedSyllabus.id);
    } catch (err) {
      onError?.(err.message);
    }
  }

  const filteredSyllabi = useMemo(() => {
    return syllabi.filter(item => {
      if (subjectFilter && item.subject !== subjectFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.title} ${item.description || ''} ${(item.levels || []).map(l => l.pathLabel).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterNode.type === 'program') {
        return (item.levels || []).some(l => l.programId === filterNode.id);
      }
      if (filterNode.type === 'module') {
        return (item.levels || []).some(l => l.moduleId === filterNode.id);
      }
      if (filterNode.type === 'level') {
        return (item.levels || []).some(l => l.levelId === filterNode.id);
      }
      return true;
    });
  }, [syllabi, subjectFilter, search, filterNode]);

  return (
    <section className="content-page cw-page">
      <div className="cw-header-bar">
        <div>
          <p className="eyebrow">CHƯƠNG TRÌNH & GIÁO TRÌNH GIẢNG DẠY</p>
          <h1>Quản lý Giáo trình & Buổi học</h1>
          <p className="muted-copy">
            Tổ chức Chương trình học → Module → Level → Giáo trình (đa Level), soạn trước buổi học, tài liệu Ảnh/Video/Audio và bài tập tự động giao.
          </p>
        </div>
        <div className="cw-header-actions">
          <button type="button" className="secondary-button" onClick={() => reloadAll()} disabled={loading}>
            <RefreshCw size={16} /> Làm mới
          </button>
          <button
            type="button"
            className="primary-button"
            onClick={() => setSyllabusModal({ mode: 'create' })}
          >
            <Plus size={17} /> Tạo giáo trình mới
          </button>
        </div>
      </div>

      <div className="cw-kpi-grid">
        <div className="cw-kpi-card accent-blue">
          <span>Chương trình học</span>
          <strong>{tree.programs.length}</strong>
          <small>{tree.flatLevels.length} Level đang hoạt động</small>
        </div>
        <div className="cw-kpi-card accent-purple">
          <span>Tổng số Giáo trình</span>
          <strong>{syllabi.length}</strong>
          <small>Hỗ trợ 1 giáo trình thuộc nhiều Level</small>
        </div>
        <div className="cw-kpi-card accent-green">
          <span>Tổng buổi đã soạn</span>
          <strong>{syllabi.reduce((sum, s) => sum + Number(s.sessionCount || 0), 0)}</strong>
          <small>{syllabi.reduce((sum, s) => sum + Number(s.materialCount || 0), 0)} tài liệu đa phương tiện</small>
        </div>
        <div className="cw-kpi-card accent-amber">
          <span>Câu hỏi bài tập gắn buổi</span>
          <strong>{syllabi.reduce((sum, s) => sum + Number(s.questionCount || 0), 0)}</strong>
          <small>Tự động giao khi kết thúc buổi dạy</small>
        </div>
      </div>

      <div className="cw-split-layout">
        {/* LEFT COLUMN: Program -> Module -> Level Tree */}
        <div className="cw-card">
          <div className="cw-card-head">
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FolderTree size={19} /> Cây Chương trình
            </h2>
            <button
              type="button"
              className="secondary-button"
              onClick={() => setAddingProgram(v => !v)}
            >
              <Plus size={15} /> Chương trình
            </button>
          </div>

          <button
            type="button"
            className={`cw-level-chip ${filterNode.type === 'all' ? 'active' : ''}`}
            style={{ width: '100%', justifyContent: 'center', padding: '8px 12px', marginBottom: 12 }}
            onClick={() => setFilterNode({ type: 'all', id: '' })}
          >
            Xem tất cả giáo trình ({syllabi.length})
          </button>

          {addingProgram && (
            <form className="cw-inline-add" onSubmit={handleCreateProgram} style={{ marginBottom: 12 }}>
              <input
                required
                placeholder="Tên chương trình học (VD: Tiếng Anh Cambridge)"
                value={programName}
                onChange={e => setProgramName(e.target.value)}
              />
              <input
                placeholder="Mã (VD: CAM)"
                value={programCode}
                onChange={e => setProgramCode(e.target.value)}
                style={{ maxWidth: 110 }}
              />
              <button type="submit" className="primary-button">Lưu</button>
            </form>
          )}

          <div className="cw-tree-list">
            {tree.programs.map(prog => (
              <div
                key={prog.id}
                className={`cw-program-box ${filterNode.type === 'program' && filterNode.id === prog.id ? 'active' : ''}`}
              >
                <div className="cw-tree-row">
                  <button
                    type="button"
                    className="cw-tree-title-btn"
                    onClick={() => setFilterNode({ type: 'program', id: prog.id })}
                  >
                    <Layers size={15} />
                    <span>{prog.name}</span>
                    {prog.code && <small style={{ color: '#64748b' }}>({prog.code})</small>}
                  </button>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button
                      type="button"
                      className="cw-icon-btn"
                      onClick={() => {
                        setAddingModuleForProgram(addingModuleForProgram === prog.id ? null : prog.id);
                        setModuleName('');
                      }}
                      title="Thêm Module"
                    >
                      <Plus size={14} /> Module
                    </button>
                    <button
                      type="button"
                      className="cw-icon-btn danger"
                      onClick={() => handleDeleteNode('programs', prog.id, `chương trình "${prog.name}"`)}
                      aria-label={`Xóa chương trình ${prog.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {addingModuleForProgram === prog.id && (
                  <form className="cw-inline-add" onSubmit={e => handleCreateModule(e, prog.id)}>
                    <input
                      required
                      placeholder="Tên Module (VD: Module 1 - Starters)"
                      value={moduleName}
                      onChange={e => setModuleName(e.target.value)}
                    />
                    <button type="submit" className="primary-button">Thêm</button>
                  </form>
                )}

                {prog.modules?.length > 0 && (
                  <div className="cw-module-list">
                    {prog.modules.map(mod => (
                      <div key={mod.id} className="cw-module-box">
                        <div className="cw-tree-row">
                          <button
                            type="button"
                            className="cw-tree-title-btn"
                            style={{ fontSize: '0.88rem' }}
                            onClick={() => setFilterNode({ type: 'module', id: mod.id })}
                          >
                            {mod.name}
                          </button>
                          <div style={{ display: 'flex', gap: 2 }}>
                            <button
                              type="button"
                              className="cw-icon-btn"
                              onClick={() => {
                                setAddingLevelForModule(addingLevelForModule === mod.id ? null : mod.id);
                                setLevelName('');
                              }}
                            >
                              <Plus size={13} /> Level
                            </button>
                            <button
                              type="button"
                              className="cw-icon-btn danger"
                              onClick={() => handleDeleteNode('modules', mod.id, `Module "${mod.name}"`)}
                              aria-label={`Xóa module ${mod.name}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        {addingLevelForModule === mod.id && (
                          <form className="cw-inline-add" onSubmit={e => handleCreateLevel(e, mod.id)}>
                            <input
                              required
                              placeholder="Tên Level (VD: Level A1.1)"
                              value={levelName}
                              onChange={e => setLevelName(e.target.value)}
                            />
                            <button type="submit" className="primary-button">Thêm</button>
                          </form>
                        )}

                        {mod.levels?.length > 0 && (
                          <div className="cw-level-chips">
                            {mod.levels.map(lvl => {
                              const isActive = filterNode.type === 'level' && filterNode.id === lvl.id;
                              return (
                                <span
                                  key={lvl.id}
                                  className={`cw-level-chip ${isActive ? 'active' : ''}`}
                                  onClick={() => setFilterNode({ type: 'level', id: lvl.id })}
                                >
                                  <span>{lvl.name} ({lvl.syllabusCount || 0})</span>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'inherit',
                                      padding: 0,
                                      cursor: 'pointer',
                                      fontWeight: 700,
                                    }}
                                    title={`Xóa ${lvl.name}`}
                                    onClick={ev => {
                                      ev.stopPropagation();
                                      handleDeleteNode('levels', lvl.id, `Level "${lvl.name}"`);
                                    }}
                                  >
                                    ×
                                  </button>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {!loading && tree.programs.length === 0 && (
              <p className="muted-copy" style={{ margin: 0 }}>
                Chưa có Chương trình học nào. Ấn <b>+ Chương trình</b> để khởi tạo cây Chương trình → Module → Level.
              </p>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Syllabi List + Selected Syllabus Sessions Authoring */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="cw-card">
            <div className="cw-card-head">
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <BookMarked size={19} /> Danh sách Giáo trình ({filteredSyllabi.length})
              </h2>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ position: 'relative' }}>
                  <input
                    type="search"
                    placeholder="Tìm giáo trình..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    style={{ padding: '7px 12px', borderRadius: 9, border: '1px solid #cbd5e1' }}
                  />
                </div>
                <select
                  value={subjectFilter}
                  onChange={e => setSubjectFilter(e.target.value)}
                  style={{ padding: '7px 10px', borderRadius: 9, border: '1px solid #cbd5e1' }}
                >
                  <option value="">Tất cả môn</option>
                  {SUBJECT_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="cw-syllabus-grid">
              {filteredSyllabi.map(syl => {
                const isSelected = selectedSyllabus?.id === syl.id;
                return (
                  <article
                    key={syl.id}
                    className={`cw-syllabus-card ${isSelected ? 'selected' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <strong style={{ fontSize: '1rem', color: '#0f172a' }}>{syl.title}</strong>
                      <span className="cw-badge blue">{syl.subject}</span>
                    </div>
                    {syl.description && (
                      <p className="muted-copy" style={{ margin: 0, fontSize: '0.84rem' }}>{syl.description}</p>
                    )}

                    <div className="cw-badge-row">
                      {syl.grade && <span className="cw-badge">{syl.grade}</span>}
                      <span className="cw-badge green">{syl.sessionCount || 0} buổi học</span>
                      <span className="cw-badge purple">{syl.materialCount || 0} tài liệu</span>
                      <span className="cw-badge amber">{syl.questionCount || 0} câu bài tập</span>
                    </div>

                    {(syl.levels || []).length > 0 && (
                      <div className="cw-badge-row">
                        {syl.levels.map(lvl => (
                          <span key={lvl.levelId} className="cw-badge" title={lvl.pathLabel}>
                            {lvl.pathLabel}
                          </span>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto', paddingTop: 6 }}>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => openSyllabusDetail(syl.id)}
                      >
                        Soạn buổi học ({syl.sessionCount || 0})
                      </button>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="cw-icon-btn"
                          onClick={() => setSyllabusModal({ mode: 'edit', syllabus: syl })}
                          aria-label={`Sửa giáo trình ${syl.title}`}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="cw-icon-btn danger"
                          onClick={() => handleDeleteSyllabus(syl)}
                          aria-label={`Xóa giáo trình ${syl.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
              {!loading && filteredSyllabi.length === 0 && (
                <div className="empty" style={{ gridColumn: '1 / -1' }}>
                  Chưa có giáo trình nào trong mục này. Hãy bấm <b>+ Tạo giáo trình mới</b>.
                </div>
              )}
            </div>
          </div>

          {/* SELECTED SYLLABUS DETAIL & SESSIONS */}
          {selectedSyllabus && (
            <div className="cw-card">
              <div className="cw-card-head">
                <div>
                  <p className="eyebrow" style={{ margin: 0 }}>CHI TIẾT GIÁO TRÌNH & CÁC BUỔI HỌC SOẠN TRƯỚC</p>
                  <h2 style={{ fontSize: '1.25rem', marginTop: 4 }}>{selectedSyllabus.title}</h2>
                  {(selectedSyllabus.levels || []).length > 0 && (
                    <div className="cw-badge-row" style={{ marginTop: 6 }}>
                      {selectedSyllabus.levels.map(lvl => (
                        <span key={lvl.levelId} className="cw-badge blue">{lvl.pathLabel}</span>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => setSyllabusModal({ mode: 'edit', syllabus: selectedSyllabus })}
                  >
                    <Edit3 size={15} /> Sửa thông tin & Level
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setSessionModal({ session: null })}
                  >
                    <Plus size={16} /> Soạn buổi học mới
                  </button>
                </div>
              </div>

              <div className="cw-session-list">
                {(selectedSyllabus.sessions || []).map(sess => {
                  const isExpanded = expandedSessionId === sess.id;
                  const imgCount = (sess.materials || []).filter(m => m.type === 'image').length;
                  const vidCount = (sess.materials || []).filter(m => m.type === 'video').length;
                  const audCount = (sess.materials || []).filter(m => m.type === 'audio').length;

                  return (
                    <article key={sess.id} className="cw-session-item">
                      <div className="cw-session-item-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                          <span className="cw-session-num">Buổi {sess.sessionNumber}</span>
                          <strong style={{ fontSize: '1rem', color: '#0f172a' }}>{sess.title}</strong>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          {imgCount > 0 && <span className="cw-badge blue"><ImageIcon size={12} /> {imgCount} ảnh</span>}
                          {vidCount > 0 && <span className="cw-badge purple"><Film size={12} /> {vidCount} video</span>}
                          {audCount > 0 && <span className="cw-badge amber"><Headphones size={12} /> {audCount} audio</span>}
                          <span className="cw-badge green">{sess.questionCount || 0} câu bài tập</span>
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setExpandedSessionId(isExpanded ? null : sess.id)}
                          >
                            {isExpanded ? 'Thu gọn' : 'Xem tài liệu & câu hỏi'}
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            onClick={() => setSessionModal({ session: sess })}
                          >
                            <Edit3 size={14} /> Sửa buổi
                          </button>
                          <button
                            type="button"
                            className="cw-icon-btn danger"
                            onClick={() => handleDeleteSession(sess)}
                            aria-label={`Xóa buổi ${sess.title}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>

                      {(sess.objectives || sess.summary) && (
                        <p className="muted-copy" style={{ margin: 0, fontSize: '0.86rem' }}>
                          {sess.objectives ? `Mục tiêu: ${sess.objectives}` : sess.summary}
                        </p>
                      )}

                      {isExpanded && (
                        <div style={{ marginTop: 8, paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 14 }}>
                          <div>
                            <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                              Tài liệu buổi học ({sess.materials?.length || 0})
                            </strong>
                            <CoursewareMediaGallery materials={sess.materials || []} />
                          </div>
                          <div>
                            <strong style={{ display: 'block', marginBottom: 8, fontSize: '0.88rem' }}>
                              Danh sách câu hỏi bài tập sẽ tự động giao khi kết thúc buổi ({sess.questions?.length || 0} câu · Hạn nộp +{sess.homeworkDueDays || 3} ngày)
                            </strong>
                            {(sess.questions || []).length > 0 ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                                {sess.questions.map((q, idx) => (
                                  <div key={q.id} style={{ padding: '8px 12px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '0.86rem' }}>
                                    <b>Câu {idx + 1}:</b> {decodeQuestionText(q.question)}{' '}
                                    <span style={{ color: '#64748b' }}>({q.subject} · {q.grade} · {q.level})</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="muted-copy" style={{ margin: 0 }}>Chưa gắn câu hỏi bài tập cho buổi này.</p>
                            )}
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}

                {(selectedSyllabus.sessions || []).length === 0 && (
                  <div className="empty">
                    Giáo trình này chưa có buổi học nào. Hãy bấm <b>+ Soạn buổi học mới</b> để thêm nội dung, tài liệu (ảnh, video, audio) và bài tập cho từng buổi.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {syllabusModal && (
        <SyllabusFormModal
          api={api}
          flatLevels={tree.flatLevels}
          initialSyllabus={syllabusModal.mode === 'edit' ? syllabusModal.syllabus : null}
          defaultLevelId={filterNode.type === 'level' ? filterNode.id : ''}
          onClose={() => setSyllabusModal(null)}
          onSaved={saved => {
            setSyllabusModal(null);
            setSelectedSyllabus(saved);
            reloadAll(saved.id);
          }}
          onError={onError}
        />
      )}

      {sessionModal && selectedSyllabus && (
        <SessionEditorModal
          api={api}
          syllabus={selectedSyllabus}
          initialSession={sessionModal.session}
          nextNumber={(selectedSyllabus.sessions?.length || 0) + 1}
          onClose={() => setSessionModal(null)}
          onSaved={updatedSyllabus => {
            setSessionModal(null);
            setSelectedSyllabus(updatedSyllabus);
            reloadAll(updatedSyllabus.id);
          }}
          onError={onError}
        />
      )}
    </section>
  );
}
