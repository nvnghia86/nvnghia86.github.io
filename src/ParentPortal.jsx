import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Award, Calendar, CheckCircle2, Flame, Printer, Search, Star } from 'lucide-react';
import { attendanceBadgeClass, attendanceLabel } from './CoursewareMediaViewer';
import './courseware.css';

const API = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function fetchParentApi(path) {
  const response = await fetch(`${API}${path}`);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    throw new Error(payload.error?.message || payload.error || 'Không tìm thấy sổ liên lạc với mã này.');
  }
  return payload.success === true && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

export default function ParentPortal({ api = fetchParentApi }) {
  const { accessCode: routeCode } = useParams();
  const navigate = useNavigate();
  const [codeInput, setCodeInput] = useState(routeCode || '');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function lookupCode(targetCode) {
    const clean = String(targetCode || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const data = await api(`/parent/report/${encodeURIComponent(clean)}`);
      setReport(data);
    } catch (err) {
      setReport(null);
      setError(err.message || 'Mã tra cứu phụ huynh không hợp lệ.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (routeCode) {
      setCodeInput(routeCode);
      lookupCode(routeCode);
    }
  }, [routeCode]);

  function handleSubmit(e) {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (!clean) return;
    navigate(`/parent/${encodeURIComponent(clean)}`);
    lookupCode(clean);
  }

  return (
    <section className="content-page cw-page">
      <div className="cw-header-bar">
        <div>
          <p className="eyebrow">CỔNG THÔNG TIN GIA ĐÌNH & NHÀ TRƯỜNG</p>
          <h1>Sổ Liên lạc Điện tử & Phiếu Báo cáo Học tập</h1>
          <p className="muted-copy">
            Phụ huynh nhập Mã sổ liên lạc do Giáo viên cung cấp để theo dõi điểm danh, nhận xét sau từng buổi học, điểm bài tập về nhà và Bản đồ năng lực của con.
          </p>
        </div>

        {report && (
          <button
            type="button"
            className="primary-button"
            onClick={() => window.print()}
          >
            <Printer size={16} /> In / Xuất PDF Phiếu Báo cáo
          </button>
        )}
      </div>

      {/* CODE LOOKUP BAR */}
      <div className="cw-card">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <strong>Mã tra cứu Phụ huynh:</strong>
          <input
            required
            aria-label="Mã sổ liên lạc phụ huynh"
            placeholder="Nhập mã (VD: PH-8K2M9A)"
            value={codeInput}
            onChange={e => setCodeInput(e.target.value.toUpperCase())}
            style={{ padding: '9px 14px', borderRadius: 10, border: '1px solid #cbd5e1', minWidth: 230, fontFamily: 'monospace', fontWeight: 700 }}
          />
          <button type="submit" className="primary-button" disabled={loading}>
            <Search size={16} /> {loading ? 'Đang tra cứu...' : 'Xem Sổ liên lạc'}
          </button>
        </form>
        {error && <p role="alert" style={{ color: '#dc2626', margin: '10px 0 0', fontWeight: 600 }}>{error}</p>}
      </div>

      {report && (
        <div className="cw-page" id="parent-printable-report">
          {/* HEADER CARD: STUDENT & TEACHER SUMMARY */}
          <div className="cw-card" style={{ borderLeft: '5px solid #2563eb' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <span className="cw-badge blue">PHIẾU BÁO CÁO KẾT QUẢ HỌC TẬP · MÃ {report.reportInfo?.accessCode}</span>
                <h2 style={{ fontSize: '1.5rem', margin: '8px 0 4px' }}>
                  Học sinh: {report.reportInfo?.studentName}
                </h2>
                <p className="muted-copy" style={{ margin: 0 }}>
                  Lớp: <b>{report.reportInfo?.className || '—'}</b>
                  {report.reportInfo?.classGrade ? ` (${report.reportInfo.classGrade})` : ''}
                  {report.reportInfo?.teacherName ? ` · Giáo viên phụ trách: ${report.reportInfo.teacherName}` : ''}
                  {report.reportInfo?.schoolName ? ` · Trường: ${report.reportInfo.schoolName}` : ''}
                </p>
              </div>
              <div className="cw-badge-row">
                <span className="cw-badge amber" style={{ fontSize: '0.9rem' }}>
                  <Star size={14} /> {report.gamification?.stars || 0} Sao tích cực
                </span>
                <span className="cw-badge red" style={{ fontSize: '0.9rem' }}>
                  <Flame size={14} /> Streak {report.gamification?.currentStreak || 0} ngày
                </span>
                <span className="cw-badge purple" style={{ fontSize: '0.9rem' }}>
                  <Award size={14} /> Lv.{report.gamification?.level || 1} ({report.gamification?.xp || 0} XP)
                </span>
              </div>
            </div>

            {report.reportInfo?.teacherSummaryNote && (
              <div
                style={{
                  marginTop: 14,
                  padding: '12px 16px',
                  borderRadius: 12,
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                }}
              >
                <strong style={{ color: '#1e3a8a', display: 'block', marginBottom: 4 }}>
                  📌 Nhận xét định kỳ của Giáo viên gửi Phụ huynh:
                </strong>
                <p style={{ margin: 0, color: '#0f172a', whiteSpace: 'pre-line' }}>
                  {report.reportInfo.teacherSummaryNote}
                </p>
              </div>
            )}
          </div>

          {/* KPI OVERVIEW */}
          <div className="cw-kpi-grid">
            <div className="cw-kpi-card accent-green">
              <span>Tỷ lệ Chuyên cần</span>
              <strong>{report.attendance?.attendanceRate ?? 100}%</strong>
              <small>
                Tham gia {report.attendance?.attendedCount || 0}/{report.attendance?.totalSessions || 0} buổi học
              </small>
            </div>
            <div className="cw-kpi-card accent-blue">
              <span>Bài tập về nhà</span>
              <strong>
                {report.homework?.completedCount || 0}/{report.homework?.totalAssigned || 0} bài
              </strong>
              <small>Hoàn thành bài tập được giao</small>
            </div>
            <div className="cw-kpi-card accent-purple">
              <span>Điểm Trung bình BTVN</span>
              <strong>
                {report.homework?.averageScore10 !== null && report.homework?.averageScore10 !== undefined
                  ? `${report.homework.averageScore10}/10`
                  : '—'}
              </strong>
              <small>Thang điểm 10</small>
            </div>
            <div className="cw-kpi-card accent-amber">
              <span>Độ vững kiến thức</span>
              <strong>{report.mastery?.overallAccuracy || 0}%</strong>
              <small>{report.mastery?.flashcardsMastered || 0} từ vựng đã thuộc kỹ</small>
            </div>
          </div>

          {/* SKILL MASTERY SECTION */}
          {(report.mastery?.domains || []).length > 0 && (
            <div className="cw-card">
              <div className="cw-card-head">
                <h3>1. Bản đồ Năng lực theo Môn & Kỹ năng</h3>
              </div>
              <div className="cw-syllabus-grid">
                {report.mastery.domains.map(d => (
                  <div key={d.id} className="cw-syllabus-card" style={{ padding: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="cw-badge blue">{d.subject}</span>
                      <strong>{d.accuracy}%</strong>
                    </div>
                    <strong>{d.label}</strong>
                    <div className="cw-progress-track">
                      <div className="cw-progress-fill" style={{ width: `${d.accuracy}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ATTENDANCE & TEACHER REMARKS PER SESSION */}
          <div className="cw-card">
            <div className="cw-card-head">
              <h3>2. Nhật ký Điểm danh & Nhận xét từng Buổi học ({report.attendance?.sessions?.length || 0} buổi)</h3>
            </div>
            <div className="table-scroll">
              <table className="class-roster-table">
                <thead>
                  <tr>
                    <th>Buổi học</th>
                    <th>Giáo trình</th>
                    <th>Ngày học</th>
                    <th>Điểm danh</th>
                    <th>Nhận xét của Giáo viên</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.attendance?.sessions || []).map(sess => (
                    <tr key={sess.id}>
                      <td><strong>Buổi {sess.sessionNumber}: {sess.title}</strong></td>
                      <td>{sess.syllabusTitle || '—'}</td>
                      <td><small><Calendar size={13} /> {formatDate(sess.taughtAt)}</small></td>
                      <td>
                        <span className={`cw-badge ${attendanceBadgeClass(sess.attendanceStatus)}`}>
                          {attendanceLabel(sess.attendanceStatus)}
                        </span>
                      </td>
                      <td>{sess.teacherNote || '—'}</td>
                    </tr>
                  ))}
                  {(!report.attendance?.sessions || report.attendance.sessions.length === 0) && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 16, color: '#64748b' }}>
                        Chưa có buổi học nào được ghi nhận.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* HOMEWORK RESULTS & TEACHER FEEDBACK */}
          <div className="cw-card">
            <div className="cw-card-head">
              <h3>3. Kết quả Bài tập về nhà & Nhận xét của Giáo viên</h3>
            </div>
            <div className="table-scroll">
              <table className="class-roster-table">
                <thead>
                  <tr>
                    <th>Bài tập</th>
                    <th>Trạng thái</th>
                    <th>Điểm số</th>
                    <th>Nhận xét 1-1 của Giáo viên</th>
                  </tr>
                </thead>
                <tbody>
                  {(report.homework?.items || []).map(hw => (
                    <tr key={hw.id}>
                      <td><strong>{hw.title}</strong></td>
                      <td>
                        {hw.submitted ? (
                          <span className="cw-badge green"><CheckCircle2 size={12} /> Đã nộp ({formatDate(hw.submittedAt)})</span>
                        ) : (
                          <span className="cw-badge amber">Chưa nộp</span>
                        )}
                      </td>
                      <td>
                        {hw.score10 !== null ? <strong style={{ color: '#1d4ed8' }}>{hw.score10}/10</strong> : '—'}
                      </td>
                      <td>{hw.latestTeacherFeedback || '—'}</td>
                    </tr>
                  ))}
                  {(!report.homework?.items || report.homework.items.length === 0) && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: 16, color: '#64748b' }}>
                        Lớp chưa có bài tập nào được giao.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
