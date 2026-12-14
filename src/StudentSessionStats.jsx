import React, { useEffect, useState } from 'react';
import { BarChart3, Calendar, Eye, RefreshCw, Users } from 'lucide-react';
import { attendanceBadgeClass, attendanceLabel } from './CoursewareMediaViewer';
import './courseware.css';

function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

export default function StudentSessionStats({ api, fixedClassId = '', onError, embedded = false }) {
  const [filters, setFilters] = useState({
    classId: fixedClassId || '',
    syllabusId: '',
    from: '',
    to: '',
    search: '',
  });
  const [syllabi, setSyllabi] = useState([]);
  const [data, setData] = useState({
    classes: [],
    summary: {
      totalClasses: 0,
      totalStudents: 0,
      totalSessionsTaught: 0,
      totalAttendances: 0,
      averageAttendanceRate: 0,
      averageHomeworkCompletionRate: 0,
    },
    students: [],
  });
  const [loading, setLoading] = useState(true);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (fixedClassId) {
      setFilters(prev => ({ ...prev, classId: fixedClassId }));
    }
  }, [fixedClassId]);

  useEffect(() => {
    let active = true;
    api('/syllabi')
      .then(res => { if (active) setSyllabi(res?.items || []); })
      .catch(() => {});
    return () => { active = false; };
  }, [api]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const effectiveClassId = fixedClassId || filters.classId;
    const params = new URLSearchParams();
    if (effectiveClassId) params.set('classId', effectiveClassId);
    if (filters.syllabusId) params.set('syllabusId', filters.syllabusId);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    if (filters.search.trim()) params.set('search', filters.search.trim());
    const qs = params.toString();

    api(`/courseware/stats/students${qs ? `?${qs}` : ''}`)
      .then(res => {
        if (active && res) setData(res);
      })
      .catch(err => {
        if (active) onError?.(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [api, fixedClassId, filters.classId, filters.syllabusId, filters.from, filters.to, filters.search, revision]);

  const Wrapper = embedded ? 'div' : 'section';

  return (
    <Wrapper className={embedded ? 'cw-page' : 'content-page cw-page'}>
      {!embedded && (
        <div className="cw-header-bar">
          <div>
            <p className="eyebrow">THEO DÕI CHUYÊN CẦN & TIẾN ĐỘ HỌC TẬP</p>
            <h1>Thống kê số lượng buổi học theo học sinh</h1>
            <p className="muted-copy">
              Tổng hợp số buổi đã học, chi tiết điểm danh từng buổi và kết quả hoàn thành bài tập theo buổi của từng học sinh.
            </p>
          </div>
          <button
            type="button"
            className="secondary-button"
            onClick={() => setRevision(v => v + 1)}
            disabled={loading}
          >
            <RefreshCw size={16} /> Làm mới số liệu
          </button>
        </div>
      )}

      <div className="cw-kpi-grid">
        <div className="cw-kpi-card accent-blue">
          <span>Tổng buổi đã dạy</span>
          <strong>{data.summary?.totalSessionsTaught || 0}</strong>
          <small>{data.summary?.totalClasses || 0} lớp trong phạm vi lọc</small>
        </div>
        <div className="cw-kpi-card accent-green">
          <span>Tổng lượt buổi HS đã học</span>
          <strong>{data.summary?.totalAttendances || 0}</strong>
          <small>{data.summary?.totalStudents || 0} học sinh trong danh sách</small>
        </div>
        <div className="cw-kpi-card accent-purple">
          <span>Tỷ lệ chuyên cần TB</span>
          <strong>{data.summary?.averageAttendanceRate || 0}%</strong>
          <small>Tính trên các buổi có mặt & đi muộn</small>
        </div>
        <div className="cw-kpi-card accent-amber">
          <span>Hoàn thành BTVN buổi học</span>
          <strong>{data.summary?.averageHomeworkCompletionRate || 0}%</strong>
          <small>Bài tập tự động giao sau buổi học</small>
        </div>
      </div>

      <div className="cw-card">
        <div className="cw-card-head">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={19} /> Bộ lọc & Bảng thống kê buổi học học sinh
          </h2>
          {embedded && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => setRevision(v => v + 1)}
              disabled={loading}
            >
              <RefreshCw size={15} /> Làm mới
            </button>
          )}
        </div>

        <div className="cw-filter-bar" style={{ marginBottom: 16 }}>
          {!fixedClassId && (
            <label>
              Lớp học
              <select
                aria-label="Lọc thống kê theo lớp học"
                value={filters.classId}
                onChange={e => setFilters({ ...filters, classId: e.target.value })}
              >
                <option value="">Tất cả lớp phụ trách</option>
                {(data.classes || []).map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} {cls.grade ? `(${cls.grade})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label>
            Giáo trình
            <select
              aria-label="Lọc thống kê theo giáo trình"
              value={filters.syllabusId}
              onChange={e => setFilters({ ...filters, syllabusId: e.target.value })}
            >
              <option value="">Tất cả giáo trình</option>
              {syllabi.map(s => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
          </label>

          <label>
            Từ ngày
            <input
              type="date"
              value={filters.from}
              onChange={e => setFilters({ ...filters, from: e.target.value })}
            />
          </label>

          <label>
            Đến ngày
            <input
              type="date"
              value={filters.to}
              onChange={e => setFilters({ ...filters, to: e.target.value })}
            />
          </label>

          <label>
            Tìm học sinh
            <input
              type="search"
              placeholder="Tên / nickname / username..."
              value={filters.search}
              onChange={e => setFilters({ ...filters, search: e.target.value })}
            />
          </label>
        </div>

        <div className="table-scroll">
          <table className="class-roster-table">
            <thead>
              <tr>
                <th>Học sinh</th>
                {!fixedClassId && <th>Lớp học</th>}
                <th>Số buổi đã học</th>
                <th>Có mặt</th>
                <th>Đi muộn</th>
                <th>Vắng (CP / KP)</th>
                <th>Chuyên cần</th>
                <th>BTVN buổi học</th>
                <th>Điểm TB</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {(data.students || []).map(row => (
                <tr key={`${row.classId}:${row.studentId}`}>
                  <td>
                    <strong>{row.nickname}</strong>
                    {row.username && <div style={{ fontSize: '0.78rem', color: '#64748b' }}>@{row.username}</div>}
                  </td>
                  {!fixedClassId && <td>{row.className}</td>}
                  <td>
                    <span className="cw-badge blue" style={{ fontSize: '0.88rem' }}>
                      {row.learnedSessionsCount} / {row.totalClassSessions} buổi
                    </span>
                  </td>
                  <td><span className="cw-badge green">{row.presentCount}</span></td>
                  <td><span className="cw-badge amber">{row.lateCount}</span></td>
                  <td>
                    <span className="cw-badge red">
                      {row.excusedCount + row.absentCount}
                    </span>{' '}
                    <small style={{ color: '#64748b' }}>({row.excusedCount} CP · {row.absentCount} KP)</small>
                  </td>
                  <td style={{ minWidth: 120 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div className="cw-progress-track" style={{ flex: 1 }}>
                        <div className="cw-progress-fill" style={{ width: `${row.attendanceRate}%` }} />
                      </div>
                      <strong style={{ fontSize: '0.84rem' }}>{row.attendanceRate}%</strong>
                    </div>
                  </td>
                  <td>
                    {row.assignedHomeworkCount > 0 ? (
                      <span>{row.completedHomeworkCount}/{row.assignedHomeworkCount} bài</span>
                    ) : (
                      <span style={{ color: '#94a3b8' }}>Chưa giao</span>
                    )}
                  </td>
                  <td>
                    {row.averageHomeworkScore10 !== null ? (
                      <strong style={{ color: '#1d4ed8' }}>{row.averageHomeworkScore10}/10</strong>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setSelectedStudent(row)}
                    >
                      <Eye size={14} /> Nhật ký ({row.totalClassSessions})
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && (!data.students || data.students.length === 0) && (
                <tr>
                  <td colSpan={fixedClassId ? 9 : 10} style={{ textAlign: 'center', padding: 24, color: '#64748b' }}>
                    Chưa có dữ liệu học sinh hoặc buổi học phù hợp với bộ lọc.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedStudent && (
        <div className="cw-modal-backdrop" onClick={() => setSelectedStudent(null)}>
          <div className="cw-modal" style={{ width: 'min(860px, 100%)' }} onClick={e => e.stopPropagation()}>
            <div className="cw-modal-header">
              <div>
                <p className="eyebrow" style={{ margin: 0 }}>{selectedStudent.className}</p>
                <h2>
                  Nhật ký buổi học: {selectedStudent.nickname} — Đã học {selectedStudent.learnedSessionsCount}/{selectedStudent.totalClassSessions} buổi
                </h2>
              </div>
              <button type="button" className="secondary-button" onClick={() => setSelectedStudent(null)}>Đóng</button>
            </div>
            <div className="cw-modal-body">
              <div className="cw-kpi-grid">
                <div className="cw-kpi-card accent-green">
                  <span>Số buổi đã học</span>
                  <strong>{selectedStudent.learnedSessionsCount}</strong>
                  <small>{selectedStudent.presentCount} có mặt · {selectedStudent.lateCount} đi muộn</small>
                </div>
                <div className="cw-kpi-card accent-amber">
                  <span>Số buổi vắng</span>
                  <strong>{selectedStudent.excusedCount + selectedStudent.absentCount}</strong>
                  <small>{selectedStudent.excusedCount} có phép · {selectedStudent.absentCount} không phép</small>
                </div>
                <div className="cw-kpi-card accent-blue">
                  <span>Bài tập buổi học</span>
                  <strong>{selectedStudent.completedHomeworkCount}/{selectedStudent.assignedHomeworkCount}</strong>
                  <small>Điểm TB: {selectedStudent.averageHomeworkScore10 !== null ? `${selectedStudent.averageHomeworkScore10}/10` : '—'}</small>
                </div>
              </div>

              <div className="table-scroll">
                <table className="class-roster-table">
                  <thead>
                    <tr>
                      <th>Buổi</th>
                      <th>Giáo trình</th>
                      <th>Ngày dạy</th>
                      <th>Điểm danh</th>
                      <th>Ghi chú GV</th>
                      <th>Bài tập buổi học</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selectedStudent.sessions || []).map(sess => (
                      <tr key={sess.sessionId}>
                        <td>
                          <strong>Buổi {sess.sessionNumber}: {sess.title}</strong>
                        </td>
                        <td>{sess.syllabusTitle || '—'}</td>
                        <td><small><Calendar size={13} /> {formatDateTime(sess.taughtAt)}</small></td>
                        <td>
                          <span className={`cw-badge ${attendanceBadgeClass(sess.attendanceStatus)}`}>
                            {attendanceLabel(sess.attendanceStatus)}
                          </span>
                        </td>
                        <td>{sess.attendanceNote || '—'}</td>
                        <td>
                          {!sess.homeworkAssignmentId ? (
                            <span style={{ color: '#94a3b8' }}>Không có bài tập</span>
                          ) : sess.homeworkSubmitted ? (
                            <span className="cw-badge green">Đã nộp · {sess.homeworkScore10}/10</span>
                          ) : (
                            <span className="cw-badge amber">Chưa nộp</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {(!selectedStudent.sessions || selectedStudent.sessions.length === 0) && (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 18 }}>
                          Lớp chưa có buổi học nào được ghi nhận.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </Wrapper>
  );
}
