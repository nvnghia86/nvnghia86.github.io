import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Award, Copy, ExternalLink, Flame, RefreshCw, Save, Share2, Star, Trophy } from 'lucide-react';
import './courseware.css';

const STAR_PRESETS = [
  { points: 1, category: 'participation', label: '🌟 Phát biểu hay (+1)' },
  { points: 2, category: 'excellence', label: '🏆 Giải bài xuất sắc (+2)' },
  { points: 1, category: 'homework', label: '📚 Chuẩn bị bài tốt (+1)' },
  { points: 1, category: 'teamwork', label: '🤝 Giúp đỡ bạn (+1)' },
  { points: -1, category: 'focus', label: '⚠️ Nhắc tập trung (-1)' },
];

export default function ClassGamificationAndParentsPanel({ classId, className = '', students = [], api, disabled = false, onError }) {
  const [period, setPeriod] = useState('all'); // 'week' | 'month' | 'all'
  const [leaderboard, setLeaderboard] = useState({ items: [], recentAwards: [] });
  const [parentLinks, setParentLinks] = useState([]);
  const [noteDrafts, setNoteDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  async function loadAll() {
    if (!classId) return;
    setLoading(true);
    try {
      const [lbRes, plRes] = await Promise.all([
        api(`/classes/${classId}/leaderboard?period=${encodeURIComponent(period)}`),
        api(`/classes/${classId}/parent-links`),
      ]);
      if (lbRes) setLeaderboard(lbRes);
      const links = plRes?.items || [];
      setParentLinks(links);
      const drafts = {};
      for (const l of links) drafts[l.studentId] = l.teacherSummaryNote || '';
      setNoteDrafts(drafts);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [classId, period]);

  async function handleAwardStars(studentIds, preset) {
    if (!studentIds.length) return;
    setBusy(true);
    try {
      await api(`/classes/${classId}/points`, {
        method: 'POST',
        body: JSON.stringify({
          studentIds,
          points: preset.points,
          category: preset.category,
          reason: preset.label.replace(/\s*\([+-]\d+\)$/, ''),
        }),
      });
      toast.success(`Đã cập nhật ${preset.points > 0 ? `+${preset.points}` : preset.points} Sao cho ${studentIds.length} học sinh!`);
      await loadAll();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateOrSaveParentLink(studentId, regenerateCode = false) {
    setBusy(true);
    try {
      const saved = await api(`/classes/${classId}/parent-links`, {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          teacherSummaryNote: noteDrafts[studentId] || '',
          regenerateCode,
        }),
      });
      toast.success(`Đã lưu Sổ liên lạc Phụ huynh (Mã: ${saved.accessCode})`);
      await loadAll();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  function copyParentShareLink(accessCode) {
    const origin = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
    const fullUrl = `${origin}#/parent/${accessCode}`;
    navigator.clipboard?.writeText(fullUrl).then(
      () => toast.success(`Đã sao chép link gửi Phụ huynh: ${accessCode}`),
      () => toast.info(`Mã phụ huynh: ${accessCode}`)
    );
  }

  const linkByStudent = new Map(parentLinks.map(l => [l.studentId, l]));

  return (
    <div className="cw-page">
      {/* 1. CLASSDOJO STAR REWARDS & LEADERBOARD */}
      <div className="cw-card">
        <div className="cw-card-head">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Trophy size={20} /> Thi đua Sao ClassDojo & Bảng vàng Lớp học
            </h2>
            <p className="muted-copy" style={{ margin: '4px 0 0' }}>
              Thưởng Sao phát biểu tích cực, theo dõi chuỗi ngày học liên tiếp (Streak) và vinh danh học sinh chăm chỉ.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {[
              ['week', 'Tuần này'],
              ['month', 'Tháng này'],
              ['all', 'Toàn khóa'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`cw-level-chip ${period === key ? 'active' : ''}`}
                onClick={() => setPeriod(key)}
              >
                {label}
              </button>
            ))}
            <button type="button" className="secondary-button" onClick={loadAll} disabled={loading}>
              <RefreshCw size={15} /> Làm mới
            </button>
          </div>
        </div>

        {!disabled && students.length > 0 && (
          <div className="cw-qpicker-box" style={{ background: '#fffbeb', borderColor: '#fde68a', marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <strong style={{ color: '#92400e' }}>🌟 Thưởng nhanh cho toàn bộ cả lớp ({students.length} HS):</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {STAR_PRESETS.filter(p => p.points > 0).map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="secondary-button"
                    style={{ fontSize: '0.8rem', padding: '5px 10px' }}
                    disabled={busy}
                    onClick={() => handleAwardStars(students.map(s => s.studentId), preset)}
                  >
                    {preset.label} (Cả lớp)
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="table-scroll">
          <table className="class-roster-table">
            <thead>
              <tr>
                <th>Hạng</th>
                <th>Học sinh</th>
                <th>Sao trong lớp</th>
                <th>Cấp độ & XP</th>
                <th>Streak</th>
                <th>Thưởng Sao nhanh (ClassDojo)</th>
              </tr>
            </thead>
            <tbody>
              {(leaderboard.items || []).map(row => (
                <tr key={row.studentId}>
                  <td>
                    <strong style={{ fontSize: '1.05rem', color: row.rank <= 3 ? '#d97706' : '#334155' }}>
                      {row.rank === 1 ? '🥇 #1' : row.rank === 2 ? '🥈 #2' : row.rank === 3 ? '🥉 #3' : `#${row.rank}`}
                    </strong>
                  </td>
                  <td>
                    <strong>{row.nickname}</strong>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      {(row.badges || []).length} huy hiệu đã mở
                    </div>
                  </td>
                  <td>
                    <span className="cw-badge amber" style={{ fontSize: '0.88rem' }}>
                      <Star size={13} /> {row.classStars} Sao
                    </span>
                  </td>
                  <td>
                    <span className="cw-badge blue">Lv.{row.level} · {row.xp} XP</span>
                  </td>
                  <td>
                    <span className="cw-badge red">
                      <Flame size={13} /> {row.currentStreak || 0} ngày
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {STAR_PRESETS.map((preset, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="cw-level-chip"
                          disabled={busy || disabled}
                          onClick={() => handleAwardStars([row.studentId], preset)}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && (!leaderboard.items || leaderboard.items.length === 0) && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 18, color: '#64748b' }}>
                    Lớp chưa có học sinh chính thức để xếp hạng thi đua.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. PARENT PORTAL ACCESS LINKS & PERIODIC REPORT CARD */}
      <div className="cw-card">
        <div className="cw-card-head">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Share2 size={19} /> Sổ Liên lạc Phụ huynh & Phiếu Báo cáo Học tập ({className})
            </h2>
            <p className="muted-copy" style={{ margin: '4px 0 0' }}>
              Cấp mã tra cứu riêng cho từng Phụ huynh (gửi qua Zalo không cần đăng nhập) để xem điểm danh, điểm BTVN, nhận xét và in Phiếu báo cáo tháng/khóa.
            </p>
          </div>
          <Link className="secondary-button" to="/parent">
            <ExternalLink size={15} /> Mở Cổng tra cứu Phụ huynh
          </Link>
        </div>

        <div className="table-scroll">
          <table className="class-roster-table">
            <thead>
              <tr>
                <th>Học sinh</th>
                <th>Mã Sổ liên lạc</th>
                <th>Nhận xét định kỳ của Giáo viên gửi Phụ huynh</th>
                <th>Thao tác chia sẻ</th>
              </tr>
            </thead>
            <tbody>
              {students.map(st => {
                const link = linkByStudent.get(st.studentId);
                return (
                  <tr key={st.studentId}>
                    <td><strong>{st.nickname}</strong></td>
                    <td>
                      {link ? (
                        <span className="cw-badge green" style={{ fontSize: '0.88rem', fontFamily: 'monospace' }}>
                          {link.accessCode}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '0.84rem' }}>Chưa cấp mã</span>
                      )}
                    </td>
                    <td>
                      <input
                        placeholder="VD: Tháng này con đi học đầy đủ, phát âm tiến bộ rõ rệt..."
                        value={noteDrafts[st.studentId] ?? ''}
                        onChange={e => setNoteDrafts(prev => ({ ...prev, [st.studentId]: e.target.value }))}
                        style={{ width: '100%', minWidth: 240, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                      />
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <button
                          type="button"
                          className="primary-button"
                          style={{ padding: '6px 11px', fontSize: '0.8rem' }}
                          disabled={busy}
                          onClick={() => handleCreateOrSaveParentLink(st.studentId, false)}
                        >
                          <Save size={14} /> {link ? 'Lưu nhận xét' : 'Cấp mã Phụ huynh'}
                        </button>
                        {link && (
                          <>
                            <button
                              type="button"
                              className="secondary-button"
                              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                              onClick={() => copyParentShareLink(link.accessCode)}
                            >
                              <Copy size={14} /> Copy link Zalo
                            </button>
                            <Link
                              className="secondary-button"
                              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                              to={`/parent/${encodeURIComponent(link.accessCode)}`}
                            >
                              <Award size={14} /> Xem Phiếu báo cáo
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {students.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: 18, color: '#64748b' }}>
                    Chưa có học sinh trong lớp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
