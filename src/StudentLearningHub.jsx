import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Gamepad2,
  Layers,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Star,
  Trophy,
  Volume2,
} from 'lucide-react';
import { QuestionAudioAndTtsBar, speakTextTts } from './MultimodalHomeworkTools';
import { decodeQuestionText } from './QuestionFormComparison';
import './courseware.css';

export function SessionFlashcardWidget({ flashcards = [], api }) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (!Array.isArray(flashcards) || flashcards.length === 0) return null;
  const card = flashcards[Math.min(flashcards.length - 1, Math.max(0, idx))];

  async function rateCard(rating) {
    if (card?.id && api) {
      try {
        await api(`/student/flashcards/${card.id}/review`, {
          method: 'POST',
          body: JSON.stringify({ rating }),
        });
      } catch {}
    }
    setFlipped(false);
    setIdx(prev => (prev + 1) % flashcards.length);
  }

  return (
    <div className="cw-card">
      <div className="cw-card-head">
        <h2>🃏 Thẻ Từ vựng & Kiến thức buổi học ({idx + 1}/{flashcards.length})</h2>
        <span className="cw-badge purple">Bấm vào thẻ để lật mặt sau</span>
      </div>

      <div
        onClick={() => setFlipped(v => !v)}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setFlipped(v => !v); }}
        style={{
          minHeight: 170,
          borderRadius: 16,
          padding: 24,
          background: flipped
            ? 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)'
            : 'linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)',
          border: '2px solid #93c5fd',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          gap: 8,
          cursor: 'pointer',
        }}
      >
        {!flipped ? (
          <>
            <strong style={{ fontSize: '1.65rem', color: '#1e3a8a' }}>{card.term}</strong>
            {card.phonetic && <span style={{ color: '#475569', fontSize: '1rem' }}>{card.phonetic}</span>}
            <button
              type="button"
              className="secondary-button"
              style={{ marginTop: 6 }}
              onClick={e => {
                e.stopPropagation();
                speakTextTts(card.term, 'en-US');
              }}
            >
              <Volume2 size={15} /> Nghe phát âm
            </button>
          </>
        ) : (
          <>
            <strong style={{ fontSize: '1.45rem', color: '#14532d' }}>{card.meaning}</strong>
            {card.example && (
              <p style={{ margin: '6px 0 0', color: '#166534', fontStyle: 'italic' }}>
                Ví dụ: “{card.example}”
              </p>
            )}
          </>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <button
          type="button"
          className="secondary-button"
          onClick={() => setFlipped(v => !v)}
        >
          <RotateCw size={15} /> Lật thẻ
        </button>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <button type="button" className="cw-level-chip" onClick={() => rateCard('again')}>Chưa nhớ</button>
          <button type="button" className="cw-level-chip" onClick={() => rateCard('good')}>✓ Đã nhớ (+XP)</button>
          <button type="button" className="cw-level-chip active" onClick={() => rateCard('easy')}>⚡ Rất thuộc (+XP)</button>
        </div>
      </div>
    </div>
  );
}

function FlashcardMatchMiniGame({ cards = [] }) {
  const gameCards = useMemo(() => cards.slice(0, 6), [cards]);
  const [tiles, setTiles] = useState([]);
  const [picked, setPicked] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);

  function initGame() {
    const raw = [];
    for (const c of gameCards) {
      raw.push({ uid: `t-${c.id}`, cardId: c.id, kind: 'term', text: c.term });
      raw.push({ uid: `m-${c.id}`, cardId: c.id, kind: 'meaning', text: c.meaning });
    }
    for (let i = raw.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [raw[i], raw[j]] = [raw[j], raw[i]];
    }
    setTiles(raw);
    setPicked(null);
    setMatchedIds([]);
  }

  useEffect(() => {
    initGame();
  }, [gameCards.length]);

  if (gameCards.length < 2) return null;

  function handlePick(tile) {
    if (matchedIds.includes(tile.cardId)) return;
    if (!picked) {
      setPicked(tile);
      return;
    }
    if (picked.uid === tile.uid) {
      setPicked(null);
      return;
    }
    if (picked.cardId === tile.cardId && picked.kind !== tile.kind) {
      const next = [...matchedIds, tile.cardId];
      setMatchedIds(next);
      setPicked(null);
      if (next.length === gameCards.length) {
        toast.success('🎉 Xuất sắc! Em đã ghép đúng toàn bộ cặp Từ vựng – Nghĩa!');
      }
    } else {
      setPicked(tile);
    }
  }

  return (
    <div className="cw-card" style={{ background: '#faf5ff', borderColor: '#d8b4fe' }}>
      <div className="cw-card-head">
        <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#581c87' }}>
          <Gamepad2 size={18} /> Mini-game Ghép nhanh Từ vựng – Nghĩa ({matchedIds.length}/{gameCards.length} cặp)
        </h3>
        <button type="button" className="secondary-button" onClick={initGame}>Chơi ván mới</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
        {tiles.map(tile => {
          const isMatched = matchedIds.includes(tile.cardId);
          const isSelected = picked?.uid === tile.uid;
          return (
            <button
              key={tile.uid}
              type="button"
              disabled={isMatched}
              onClick={() => handlePick(tile)}
              style={{
                padding: '12px 10px',
                borderRadius: 12,
                border: isMatched ? '2px solid #16a34a' : isSelected ? '2px solid #7c3aed' : '1px solid #cbd5e1',
                background: isMatched ? '#dcfce7' : isSelected ? '#ede9fe' : '#ffffff',
                color: isMatched ? '#15803d' : '#0f172a',
                fontWeight: 700,
                cursor: isMatched ? 'default' : 'pointer',
                minHeight: 62,
              }}
            >
              {isMatched ? `✓ ${tile.text}` : tile.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function StudentLearningHub({ student, api, onError }) {
  const [tab, setTab] = useState('mistakes'); // 'mistakes' | 'flashcards' | 'mastery' | 'leaderboard'
  const [gamification, setGamification] = useState(null);
  const [flashcardsData, setFlashcardsData] = useState({ summary: {}, items: [] });
  const [mistakesData, setMistakesData] = useState({ summary: {}, items: [] });
  const [mastery, setMastery] = useState(null);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [leaderboard, setLeaderboard] = useState({ items: [] });
  const [loading, setLoading] = useState(true);

  // Mistake practice answers & feedback
  const [practiceInputs, setPracticeInputs] = useState({});
  const [practiceResults, setPracticeResults] = useState({});
  const [mistakeFilter, setMistakeFilter] = useState('active'); // 'active' | 'mastered' | 'all'

  // Flashcard deck state
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  async function loadHubData() {
    if (!student?.id) return;
    setLoading(true);
    try {
      const [gRes, fcRes, mRes, masRes, sessRes] = await Promise.all([
        api('/student/gamification'),
        api('/student/flashcards'),
        api(`/student/mistakes?status=${encodeURIComponent(mistakeFilter)}`),
        api('/edtech/mastery'),
        api('/student/sessions'),
      ]);
      if (gRes) setGamification(gRes);
      if (fcRes) setFlashcardsData(fcRes);
      if (mRes) setMistakesData(mRes);
      if (masRes) setMastery(masRes);
      const accepted = (sessRes?.classes || []).filter(c => c.status === 'accepted');
      setClasses(accepted);
      if (accepted.length > 0 && !selectedClassId) {
        setSelectedClassId(accepted[0].classId);
      }
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHubData();
  }, [student?.id, mistakeFilter]);

  useEffect(() => {
    if (!selectedClassId) return;
    api(`/classes/${selectedClassId}/leaderboard`)
      .then(res => { if (res) setLeaderboard(res); })
      .catch(() => {});
  }, [selectedClassId]);

  async function handlePracticeMistake(item) {
    const val = practiceInputs[item.questionId];
    if (val === undefined || val === '') {
      onError?.('Hãy chọn hoặc nhập đáp án trước khi kiểm tra.');
      return;
    }
    try {
      const res = await api(`/student/mistakes/${item.questionId}/practice`, {
        method: 'POST',
        body: JSON.stringify({ answer: val }),
      });
      setPracticeResults(prev => ({ ...prev, [item.questionId]: res }));
      if (res.gamification) setGamification(prev => ({ ...prev, ...res.gamification, earnedBadges: res.gamification.badges }));
      if (res.isCorrect) {
        toast.success(
          res.mastered
            ? '🛡️ Chúc mừng! Em đã chinh phục hoàn toàn câu hỏi này (+25 XP & +1 Sao)!'
            : '✓ Chính xác! Trả lời đúng thêm 1 lần nữa để đưa vào mục Đã chinh phục (+10 XP).'
        );
      } else {
        toast.error('Chưa chính xác, hãy xem giải thích và thử lại nhé!');
      }
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleReviewFlashcard(card, rating) {
    try {
      const res = await api(`/student/flashcards/${card.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating }),
      });
      if (res?.gamification) {
        setGamification(prev => ({ ...prev, ...res.gamification, earnedBadges: res.gamification.badges }));
      }
      setFlipped(false);
      setCardIdx(prev => (prev + 1) % Math.max(1, flashcardsData.items.length));
      toast.success('Đã cập nhật chu kỳ lặp lại ngắt quãng (SRS) +XP!');
    } catch (err) {
      onError?.(err.message);
    }
  }

  if (!student) {
    return (
      <section className="content-page">
        <h1>Trung tâm Ôn tập & Thành tích</h1>
        <p className="muted-copy">Hãy đăng nhập học sinh để sử dụng Flashcard SRS, Sổ tay câu sai và Bản đồ năng lực.</p>
      </section>
    );
  }

  const earnedSet = new Set(gamification?.earnedBadges || []);
  const activeCard = flashcardsData.items?.[cardIdx % Math.max(1, flashcardsData.items?.length || 1)];

  return (
    <section className="content-page cw-page">
      <div className="cw-header-bar">
        <div>
          <p className="eyebrow">ÔN TẬP THÔNG MINH & THÀNH TÍCH CÁ NHÂN</p>
          <h1>Góc Học tập & Chinh phục Kiến thức</h1>
          <p className="muted-copy">
            Ôn từ vựng lặp lại ngắt quãng (Flashcard SRS), luyện lại các câu hay sai, theo dõi Bản đồ năng lực và sưu tầm Sao / Huy hiệu.
          </p>
        </div>
        <button type="button" className="secondary-button" onClick={loadHubData} disabled={loading}>
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>

      {/* GAMIFICATION KPI BANNER */}
      <div className="cw-kpi-grid">
        <div className="cw-kpi-card accent-blue">
          <span>Cấp độ & Kinh nghiệm</span>
          <strong>Lv.{gamification?.level || 1} · {gamification?.xp || 0} XP</strong>
          <small>Mục tiêu cấp tiếp: {gamification?.nextLevelXp || 100} XP</small>
        </div>
        <div className="cw-kpi-card accent-amber">
          <span>Tổng Sao tích lũy</span>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Star size={22} color="#d97706" /> {gamification?.stars || 0} Sao
          </strong>
          <small>Từ phát biểu trên lớp & BTVN xuất sắc</small>
        </div>
        <div className="cw-kpi-card accent-purple">
          <span>Chuỗi ngày học (Streak)</span>
          <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flame size={22} color="#dc2626" /> {gamification?.currentStreak || 0} ngày
          </strong>
          <small>Kỷ lục cao nhất: {gamification?.longestStreak || 0} ngày</small>
        </div>
        <div className="cw-kpi-card accent-green">
          <span>Huy hiệu đạt được</span>
          <strong>{earnedSet.size} / {(gamification?.badgeCatalog || []).length || 8}</strong>
          <small>{mistakesData.summary?.activeCount || 0} câu cần ôn · {flashcardsData.summary?.dueCount || 0} thẻ đến hạn</small>
        </div>
      </div>

      {/* BADGES STRIP */}
      {(gamification?.badgeCatalog || []).length > 0 && (
        <div className="cw-card" style={{ padding: '14px 18px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {gamification.badgeCatalog.map(b => {
              const unlocked = earnedSet.has(b.id);
              return (
                <div
                  key={b.id}
                  title={b.description}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: unlocked ? '1px solid #f59e0b' : '1px dashed #cbd5e1',
                    background: unlocked ? '#fffbeb' : '#f8fafc',
                    opacity: unlocked ? 1 : 0.55,
                    fontSize: '0.83rem',
                  }}
                >
                  <span style={{ fontSize: '1.1rem' }}>{b.icon}</span>
                  <strong>{b.title}</strong>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* NAVIGATION TABS */}
      <div className="class-tabs" role="tablist" aria-label="Chế độ ôn tập thông minh">
        <button type="button" role="tab" aria-selected={tab === 'mistakes'} onClick={() => setTab('mistakes')}>
          <ShieldAlert size={17} /> Sổ tay Câu hay sai ({mistakesData.summary?.activeCount || 0})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'flashcards'} onClick={() => setTab('flashcards')}>
          <Layers size={17} /> Flashcard Từ vựng SRS ({flashcardsData.summary?.totalCards || 0})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'mastery'} onClick={() => setTab('mastery')}>
          <BarChart3 size={17} /> Bản đồ Năng lực
        </button>
        <button type="button" role="tab" aria-selected={tab === 'leaderboard'} onClick={() => setTab('leaderboard')}>
          <Trophy size={17} /> Bảng vàng Thi đua Lớp
        </button>
      </div>

      {/* TAB 1: MISTAKE NOTEBOOK */}
      {tab === 'mistakes' && (
        <div className="cw-card">
          <div className="cw-card-head">
            <div>
              <h2>🛡️ Sổ tay Câu hay sai (Luyện lại đến khi thành thạo)</h2>
              <p className="muted-copy" style={{ margin: '4px 0 0' }}>
                Hệ thống tự động lưu lại các câu em làm sai trong BTVN. Trả lời đúng 2 lần liên tiếp để đánh dấu Đã chinh phục!
              </p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                ['active', `Cần ôn (${mistakesData.summary?.activeCount || 0})`],
                ['mastered', `Đã chinh phục (${mistakesData.summary?.masteredCount || 0})`],
                ['all', 'Tất cả'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`cw-level-chip ${mistakeFilter === k ? 'active' : ''}`}
                  onClick={() => setMistakeFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {(mistakesData.items || []).length === 0 ? (
            <div className="empty">
              Tuyệt vời! Hiện không có câu hỏi nào trong danh sách cần khắc phục.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {mistakesData.items.map((item, idx) => {
                const opts = Array.isArray(item.options) ? item.options : [];
                const isEssay = item.type === 'essay' || opts.length === 0;
                const result = practiceResults[item.questionId];

                return (
                  <article key={item.questionId} className="cw-session-item">
                    <div className="cw-session-item-head">
                      <div className="cw-badge-row">
                        <span className="cw-session-num">Câu ôn #{idx + 1}</span>
                        <span className="cw-badge blue">{item.subject}</span>
                        {item.lessonTitle && <span className="cw-badge">{item.lessonTitle}</span>}
                        <span className="cw-badge red">Đã sai {item.wrongCount} lần</span>
                        <span className={`cw-badge ${(result?.mastered ?? item.mastered) ? 'green' : 'amber'}`}>
                          {(result?.mastered ?? item.mastered)
                            ? '✓ Đã chinh phục'
                            : `Tiến độ khắc phục: ${result?.correctStreak ?? item.correctStreak}/2`}
                        </span>
                      </div>
                    </div>

                    <strong style={{ fontSize: '1rem', color: '#0f172a' }}>
                      {decodeQuestionText(item.question)}
                    </strong>
                    <QuestionAudioAndTtsBar question={item} />

                    {isEssay ? (
                      <input
                        placeholder="Nhập đáp án đúng để khắc phục lỗi sai..."
                        value={practiceInputs[item.questionId] ?? ''}
                        onChange={e => setPracticeInputs(prev => ({ ...prev, [item.questionId]: e.target.value }))}
                        style={{ padding: '8px 12px', borderRadius: 9, border: '1px solid #cbd5e1', maxWidth: 420 }}
                      />
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                        {opts.map((opt, optIdx) => {
                          const selected = practiceInputs[item.questionId] === optIdx;
                          return (
                            <label key={optIdx} className="cw-check-label" style={{ borderColor: selected ? '#2563eb' : '#e2e8f0', background: selected ? '#eff6ff' : '#ffffff' }}>
                              <input
                                type="radio"
                                name={`mistake-${item.questionId}`}
                                checked={selected}
                                onChange={() => setPracticeInputs(prev => ({ ...prev, [item.questionId]: optIdx }))}
                              />
                              <span>{String.fromCharCode(65 + optIdx)}. {decodeQuestionText(opt)}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <small style={{ color: '#64748b' }}>
                        Lần sai trước em điền/chọn: <b>{item.lastWrongAnswer || '—'}</b>
                      </small>
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => handlePracticeMistake(item)}
                      >
                        <CheckCircle2 size={15} /> Kiểm tra lại câu này
                      </button>
                    </div>

                    {result && (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: result.isCorrect ? '#f0fdf4' : '#fef2f2',
                          border: `1px solid ${result.isCorrect ? '#86efac' : '#fecaca'}`,
                          fontSize: '0.88rem',
                        }}
                      >
                        <strong>{result.isCorrect ? '✓ Chính xác!' : '✗ Chưa đúng.'}</strong>{' '}
                        {result.explanation && <span>Giải thích: {decodeQuestionText(result.explanation)}</span>}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FLASHCARDS SRS + MINI GAME */}
      {tab === 'flashcards' && (
        <div className="cw-page">
          <div className="cw-card">
            <div className="cw-card-head">
              <div>
                <h2>🃏 Sổ Từ vựng Thông minh (Spaced Repetition SRS)</h2>
                <p className="muted-copy" style={{ margin: '4px 0 0' }}>
                  Tổng hợp từ vựng từ các buổi học của em. Đánh giá mức độ nhớ để hệ thống tự động nhắc ôn đúng thời điểm vàng!
                </p>
              </div>
              <div className="cw-badge-row">
                <span className="cw-badge amber">{flashcardsData.summary?.dueCount || 0} thẻ cần ôn hôm nay</span>
                <span className="cw-badge green">{flashcardsData.summary?.masteredCount || 0} thẻ đã thuộc kỹ</span>
              </div>
            </div>

            {!activeCard ? (
              <div className="empty">
                Chưa có thẻ từ vựng nào từ các buổi học. Khi giáo viên đính kèm từ vựng Flashcard vào giáo trình, thẻ sẽ tự động xuất hiện tại đây!
              </div>
            ) : (
              <div>
                <div
                  onClick={() => setFlipped(v => !v)}
                  role="button"
                  tabIndex={0}
                  style={{
                    minHeight: 200,
                    borderRadius: 18,
                    padding: 28,
                    background: flipped
                      ? 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)'
                      : 'linear-gradient(135deg, #eff6ff 0%, #e0e7ff 100%)',
                    border: '2px solid #60a5fa',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textAlign: 'center',
                    gap: 8,
                    cursor: 'pointer',
                  }}
                >
                  <span className="cw-badge">
                    Thẻ {(cardIdx % flashcardsData.items.length) + 1}/{flashcardsData.items.length} · Hộp nhớ SRS #{activeCard.box || 1}
                    {activeCard.sessionTitle ? ` · ${activeCard.sessionTitle}` : ''}
                  </span>
                  {!flipped ? (
                    <>
                      <strong style={{ fontSize: '2rem', color: '#1e3a8a', marginTop: 6 }}>{activeCard.term}</strong>
                      {activeCard.phonetic && <span style={{ fontSize: '1.1rem', color: '#475569' }}>{activeCard.phonetic}</span>}
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={e => { e.stopPropagation(); speakTextTts(activeCard.term, 'en-US'); }}
                        >
                          <Volume2 size={15} /> Phát âm US
                        </button>
                        <button
                          type="button"
                          className="secondary-button"
                          onClick={e => { e.stopPropagation(); speakTextTts(activeCard.term, 'en-GB'); }}
                        >
                          <Volume2 size={15} /> Phát âm UK
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <strong style={{ fontSize: '1.6rem', color: '#14532d', marginTop: 6 }}>{activeCard.meaning}</strong>
                      {activeCard.example && (
                        <p style={{ margin: '6px 0 0', color: '#166534', fontSize: '1rem', fontStyle: 'italic' }}>
                          “{activeCard.example}”
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 14 }}>
                  <button type="button" className="secondary-button" onClick={() => handleReviewFlashcard(activeCard, 'again')}>
                    🔁 Quên rồi (Ôn lại ngay)
                  </button>
                  <button type="button" className="secondary-button" onClick={() => handleReviewFlashcard(activeCard, 'hard')}>
                    🤔 Hơi khó (+12 giờ)
                  </button>
                  <button type="button" className="primary-button" onClick={() => handleReviewFlashcard(activeCard, 'good')}>
                    ✓ Nhớ tốt (+Hộp SRS)
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    style={{ background: '#16a34a' }}
                    onClick={() => handleReviewFlashcard(activeCard, 'easy')}
                  >
                    ⚡ Quá dễ (+2 Hộp SRS)
                  </button>
                </div>
              </div>
            )}
          </div>

          <FlashcardMatchMiniGame cards={flashcardsData.items || []} />
        </div>
      )}

      {/* TAB 3: SKILL MASTERY ANALYTICS */}
      {tab === 'mastery' && (
        <div className="cw-card">
          <div className="cw-card-head">
            <div>
              <h2>📊 Bản đồ Làm chủ Kiến thức & Kỹ năng (Skill Mastery)</h2>
              <p className="muted-copy" style={{ margin: '4px 0 0' }}>
                Phân tích tỷ lệ chính xác theo từng mảng kỹ năng Nghe – Nói – Đọc – Viết, Số học – Hình học để gợi ý lộ trình ôn tập.
              </p>
            </div>
            <span className="cw-badge blue" style={{ fontSize: '0.92rem' }}>
              Độ chính xác chung: {mastery?.overallAccuracy || 0}% ({mastery?.totalCorrect || 0}/{mastery?.totalAnswered || 0} câu)
            </span>
          </div>

          {(!mastery?.domains || mastery.domains.length === 0) ? (
            <div className="empty">
              Em hãy hoàn thành các bài tập về nhà để hệ thống vẽ Bản đồ năng lực theo từng môn và kỹ năng nhé!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="cw-syllabus-grid">
                {mastery.domains.map(dom => (
                  <div key={dom.id} className="cw-syllabus-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="cw-badge blue">{dom.subject}</span>
                      <span
                        className={`cw-badge ${
                          dom.level === 'mastered' ? 'green' : dom.level === 'developing' ? 'amber' : 'red'
                        }`}
                      >
                        {dom.level === 'mastered' ? '★ Vững vàng' : dom.level === 'developing' ? 'Đang tiến bộ' : 'Cần ôn thêm'}
                      </span>
                    </div>
                    <strong>{dom.label}</strong>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                      <span>Đúng {dom.correct}/{dom.total} câu</span>
                      <strong>{dom.accuracy}%</strong>
                    </div>
                    <div className="cw-progress-track">
                      <div className="cw-progress-fill" style={{ width: `${dom.accuracy}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {(mastery.weakTopics?.length > 0 || mastery.strongTopics?.length > 0) && (
                <div className="cw-kpi-grid" style={{ marginTop: 6 }}>
                  <div className="cw-kpi-card accent-green">
                    <span>Điểm mạnh nổi bật (≥80%)</span>
                    {(mastery.strongTopics || []).length > 0 ? (
                      mastery.strongTopics.map(t => (
                        <small key={t.topic} style={{ color: '#15803d', fontWeight: 600 }}>
                          ✓ {t.topic} ({t.accuracy}%)
                        </small>
                      ))
                    ) : (
                      <small>Tiếp tục luyện tập để đạt mốc ≥80%!</small>
                    )}
                  </div>
                  <div className="cw-kpi-card accent-amber">
                    <span>Chủ đề gợi ý ôn bù lỗ hổng (&lt;65%)</span>
                    {(mastery.weakTopics || []).length > 0 ? (
                      mastery.weakTopics.map(t => (
                        <small key={t.topic} style={{ color: '#b45309', fontWeight: 600 }}>
                          • {t.topic} ({t.accuracy}%) — Hãy ôn trong Sổ tay câu sai!
                        </small>
                      ))
                    ) : (
                      <small>Không có chủ đề nào bị hổng kiến thức!</small>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CLASS LEADERBOARD */}
      {tab === 'leaderboard' && (
        <div className="cw-card">
          <div className="cw-card-head">
            <h2>🏆 Bảng vàng Thi đua Lớp học</h2>
            {classes.length > 0 && (
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                style={{ padding: '7px 12px', borderRadius: 9, border: '1px solid #cbd5e1' }}
              >
                {classes.map(c => (
                  <option key={c.classId} value={c.classId}>{c.name}</option>
                ))}
              </select>
            )}
          </div>

          {classes.length === 0 ? (
            <div className="empty">Em hãy tham gia lớp học để xem bảng xếp hạng thi đua cùng các bạn!</div>
          ) : (
            <div className="table-scroll">
              <table className="class-roster-table">
                <thead>
                  <tr>
                    <th>Hạng</th>
                    <th>Học sinh</th>
                    <th>Sao thi đua</th>
                    <th>Cấp độ & XP</th>
                    <th>Streak</th>
                  </tr>
                </thead>
                <tbody>
                  {(leaderboard.items || []).map(row => (
                    <tr
                      key={row.studentId}
                      style={row.studentId === student.id ? { background: '#eff6ff' } : undefined}
                    >
                      <td>
                        <strong>
                          {row.rank === 1 ? '🥇 #1' : row.rank === 2 ? '🥈 #2' : row.rank === 3 ? '🥉 #3' : `#${row.rank}`}
                        </strong>
                      </td>
                      <td>
                        <strong>{row.nickname}</strong>{' '}
                        {row.studentId === student.id && <span className="cw-badge blue">Em</span>}
                      </td>
                      <td><span className="cw-badge amber">🌟 {row.classStars} Sao</span></td>
                      <td>Lv.{row.level} · {row.xp} XP</td>
                      <td>🔥 {row.currentStreak || 0} ngày</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
