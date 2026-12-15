import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Edit3, Sparkles, Users } from 'lucide-react';
import ClassStudentCaller from './ClassStudentCaller';
import './courseware.css';
import './class-workspace.css';

const CUSTOM_LIST_STORAGE_KEY = 'quizzz.customCallerNames.v1';

const SAMPLE_STUDENTS = [
  'Nguyễn Minh Anh',
  'Trần Gia Bảo',
  'Lê Hoàng Châu',
  'Phạm Đức Dũng',
  'Vũ Ngọc Hân',
  'Đặng Quốc Khánh',
  'Bùi Phương Linh',
  'Hoàng Tuấn Minh',
  'Ngô Bảo Ngọc',
  'Đỗ Hải Phong',
];

function parseCustomStudents(rawText) {
  const lines = String(rawText || '')
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const unique = [];
  const seen = new Set();
  lines.forEach((name, idx) => {
    const norm = name.toLowerCase();
    if (!seen.has(norm)) {
      seen.add(norm);
      unique.push({
        studentId: `custom-${idx}-${norm.replace(/\s+/g, '_')}`,
        nickname: name,
        username: '',
      });
    }
  });
  return unique;
}

export default function TeacherNamePickerHub({ api, teacher, onError }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialClassParam = searchParams.get('classId') || '';

  const [sourceMode, setSourceMode] = useState('class'); // 'class' | 'custom'
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState(initialClassParam);
  const [classStudents, setClassStudents] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingRoster, setLoadingRoster] = useState(false);

  const [customText, setCustomText] = useState(() => {
    try {
      return localStorage.getItem(CUSTOM_LIST_STORAGE_KEY) || SAMPLE_STUDENTS.join('\n');
    } catch {
      return SAMPLE_STUDENTS.join('\n');
    }
  });
  const [showCustomEditor, setShowCustomEditor] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingClasses(true);
    api('/classes/mine')
      .then(res => {
        if (!active) return;
        const list = res?.items || [];
        setClasses(list);
        if (list.length > 0) {
          const preferred = list.find(c => c.id === initialClassParam) ? initialClassParam : list[0].id;
          setSelectedClassId(preferred);
        } else {
          setSourceMode('custom');
        }
      })
      .catch(err => {
        if (active) {
          setSourceMode('custom');
          onError?.(err.message);
        }
      })
      .finally(() => {
        if (active) setLoadingClasses(false);
      });
    return () => {
      active = false;
    };
  }, [api]);

  useEffect(() => {
    if (sourceMode !== 'class' || !selectedClassId) return undefined;
    let active = true;
    setLoadingRoster(true);
    api(`/classes/${selectedClassId}/workspace`)
      .then(res => {
        if (!active) return;
        const accepted = (res?.members || []).filter(m => m.status === 'accepted');
        setClassStudents(accepted);
      })
      .catch(err => {
        if (active) onError?.(err.message);
      })
      .finally(() => {
        if (active) setLoadingRoster(false);
      });
    return () => {
      active = false;
    };
  }, [api, sourceMode, selectedClassId]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_LIST_STORAGE_KEY, customText);
    } catch {
      /* ignore */
    }
  }, [customText]);

  const customStudents = useMemo(() => parseCustomStudents(customText), [customText]);
  const activeStudents = sourceMode === 'class' ? classStudents : customStudents;
  const activeClassKey = sourceMode === 'class' ? selectedClassId || 'default-class' : 'custom-list';

  return (
    <section className="content-page cw-page">
      <div className="cw-header-bar">
        <div>
          <p className="eyebrow">ARCADE LỚP HỌC TƯƠNG TÁC · 6 TRÒ CHƠI GỌI TÊN</p>
          <h1>Trung tâm Game Gọi Tên Học Sinh</h1>
          <p className="muted-copy">
            Tạo hứng khởi cho cả lớp với UFO Vũ Trụ 3D, Vòng Quay May Mắn, Đua Vịt Sông Xanh, Máy Gắp Thú Arcade, Máy Quay Số Jackpot và Hộp Quà Bí Ẩn — hỗ trợ chọn trước học sinh kín đáo khi trình chiếu.
          </p>
        </div>
      </div>

      {/* ROSTER SOURCE BAR */}
      <div className="cw-card">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className={`caller-mode-pill ${sourceMode === 'class' ? 'active' : ''}`}
              onClick={() => setSourceMode('class')}
            >
              <Users size={16} /> Lấy danh sách từ Lớp học ({classes.length})
            </button>
            <button
              type="button"
              className={`caller-mode-pill ${sourceMode === 'custom' ? 'active' : ''}`}
              onClick={() => {
                setSourceMode('custom');
                setShowCustomEditor(true);
              }}
            >
              <Edit3 size={16} /> Nhập / Dán danh sách tên tự do ({customStudents.length} HS)
            </button>
          </div>

          {sourceMode === 'class' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.88rem' }}>Lớp đang gọi tên:</strong>
              <select
                aria-label="Chọn lớp học để gọi tên"
                value={selectedClassId}
                disabled={loadingClasses || classes.length === 0}
                onChange={e => {
                  const nextId = e.target.value;
                  setSelectedClassId(nextId);
                  setSearchParams(nextId ? { classId: nextId } : {});
                }}
                style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid #cbd5e1', minWidth: 230, fontWeight: 600 }}
              >
                {classes.length === 0 && <option value="">Chưa có lớp học nào</option>}
                {classes.map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.studentCount || 0} HS)
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setShowCustomEditor(v => !v)}
            >
              <Edit3 size={15} /> {showCustomEditor ? 'Thu gọn ô nhập tên' : 'Sửa danh sách tên'}
            </button>
          )}
        </div>

        {sourceMode === 'custom' && showCustomEditor && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <small className="muted-copy">
                Nhập hoặc dán danh sách học sinh từ Excel / Word (mỗi dòng 1 học sinh, hoặc ngăn cách bởi dấu phẩy):
              </small>
              <button
                type="button"
                className="text-button"
                onClick={() => setCustomText(SAMPLE_STUDENTS.join('\n'))}
              >
                <Sparkles size={14} /> Nạp danh sách mẫu 10 học sinh
              </button>
            </div>
            <textarea
              rows={5}
              aria-label="Danh sách tên học sinh tự do"
              value={customText}
              onChange={e => setCustomText(e.target.value)}
              placeholder="Ví dụ:\nNguyễn Minh Anh\nTrần Gia Bảo\nLê Hoàng Châu"
              style={{ width: '100%', padding: 12, borderRadius: 12, border: '1px solid #cbd5e1', fontFamily: 'inherit' }}
            />
          </div>
        )}
      </div>

      {sourceMode === 'class' && loadingRoster ? (
        <div className="panel" role="status">Đang tải danh sách học sinh của lớp…</div>
      ) : (
        <div className="panel">
          <ClassStudentCaller
            key={`${teacher?.id || 'teacher'}:${activeClassKey}`}
            classId={activeClassKey}
            teacherId={teacher?.id || 'teacher'}
            students={activeStudents}
            api={sourceMode === 'class' ? api : null}
            onError={onError}
          />
        </div>
      )}
    </section>
  );
}
