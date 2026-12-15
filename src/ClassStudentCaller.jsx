import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Dices, EyeOff, Rocket, RotateCcw, Shuffle, Star, Target, Trash2 } from 'lucide-react';
import {
  groupStudents,
  pickRandomGameMode,
  pickStudentsWithTargets,
} from './classroom-random';
import UfoGameStage from './UfoGameStage';
import NamePickerArcadeStage from './NamePickerArcadeStage';
import './class-workspace-i18n';
import './name-picker-arcade.css';

const GAME_TABS = [
  { id: 'ufo', icon: '🛸', labelKey: 'modeUfo' },
  { id: 'wheel', icon: '🎡', labelKey: 'modeWheel' },
  { id: 'duck-race', icon: '🦆', labelKey: 'modeDuck' },
  { id: 'claw-machine', icon: '🏗️', labelKey: 'modeClaw' },
  { id: 'slot-machine', icon: '🎰', labelKey: 'modeSlot' },
  { id: 'mystery-box', icon: '🎁', labelKey: 'modeBox' },
];

function loadSession(key) {
  try {
    const data = JSON.parse(sessionStorage.getItem(key));
    return {
      called: Array.isArray(data?.called) ? data.called.filter(id => typeof id === 'string') : [],
      rounds: Array.isArray(data?.rounds)
        ? data.rounds.filter(round => Array.isArray(round) && round.every(id => typeof id === 'string')).slice(0, 8)
        : [],
      total: Number.isSafeInteger(data?.total) && data.total >= 0 ? data.total : 0,
    };
  } catch {
    return { called: [], rounds: [], total: 0 };
  }
}

function loadTargetConfig(key) {
  try {
    const data = JSON.parse(sessionStorage.getItem(`${key}.targets`));
    return {
      queue: Array.isArray(data?.queue) ? data.queue.filter(id => typeof id === 'string') : [],
      keep: Boolean(data?.keep),
    };
  } catch {
    return { queue: [], keep: false };
  }
}

export default function ClassStudentCaller({
  students,
  classId,
  teacherId,
  api = null,
  initialMode = 'ufo',
  onError,
}) {
  const { t } = useTranslation('classWorkspace');
  const storageKey = `quizzz.caller.${teacherId}.${classId}`;
  const [session, setSession] = useState(() => loadSession(storageKey));
  const [targetQueue, setTargetQueue] = useState(() => loadTargetConfig(storageKey).queue);
  const [keepTargets, setKeepTargets] = useState(() => loadTargetConfig(storageKey).keep);
  const [preselectOpen, setPreselectOpen] = useState(false);
  const [preselectSearch, setPreselectSearch] = useState('');
  const [gameMode, setGameMode] = useState(initialMode);

  const [excluded, setExcluded] = useState([]);
  const [count, setCount] = useState(1);
  const [noRepeat, setNoRepeat] = useState(true);
  const [mission, setMission] = useState(null);
  const [flightProgress, setFlightProgress] = useState({ phase: 'approach', captured: 0 });
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false
  );
  const [showResults, setShowResults] = useState(true);
  const [resultIds, setResultIds] = useState([]);
  const [groupCount, setGroupCount] = useState(4);
  const [groups, setGroups] = useState([]);
  const [prompt, setPrompt] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState('');
  const gameRef = useRef(null);
  const missionRef = useRef(null);
  const missionSequence = useRef(0);
  const spinning = !!mission;

  const rosterKey = students.map(student => student.studentId).join(',');
  const present = students.filter(student => !excluded.includes(student.studentId));
  const available = present.filter(student => !noRepeat || !session.called.includes(student.studentId));
  const presentTargets = targetQueue.filter(id => present.some(student => student.studentId === id));
  const selectablePoolSize = Math.max(available.length, presentTargets.length);
  const actualCount = selectablePoolSize
    ? Math.min(selectablePoolSize, Math.max(1, Math.floor(Number(count) || 1)))
    : 0;
  const results = resultIds.map(id => students.find(student => student.studentId === id)).filter(Boolean);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      /* Storage may be disabled. */
    }
  }, [storageKey, session]);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        `${storageKey}.targets`,
        JSON.stringify({ queue: targetQueue, keep: keepTargets })
      );
    } catch {
      /* Storage may be disabled. */
    }
  }, [storageKey, targetQueue, keepTargets]);

  useEffect(() => {
    setResultIds([]);
    setGroups([]);
    setMission(null);
    missionRef.current = null;
    setTargetQueue(prev => prev.filter(id => students.some(s => s.studentId === id)));
    return () => {
      missionRef.current = null;
    };
  }, [rosterKey]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  function toggleTargetStudent(studentId) {
    setTargetQueue(prev =>
      prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
    );
  }

  function launch() {
    if (missionRef.current || !actualCount) return;
    const { selected, remainingQueue } = pickStudentsWithTargets(
      present,
      actualCount,
      session.called,
      noRepeat,
      targetQueue
    );
    if (!selected.length) return;
    if (!keepTargets && targetQueue.length > 0) {
      setTargetQueue(remainingQueue);
    }
    const nextMission = {
      id: ++missionSequence.current,
      winnerIds: selected.map(student => student.studentId),
      reducedMotion,
    };
    missionRef.current = nextMission;
    setResultIds([]);
    setShowResults(true);
    setNotice('');
    setFlightProgress({ phase: 'approach', captured: 0 });
    setMission(nextMission);
  }

  function finishMission(id) {
    const current = missionRef.current;
    if (!current || current.id !== id) return;
    missionRef.current = null;
    setResultIds(current.winnerIds);
    setMission(null);
    setSession(previous => ({
      called: [...new Set([...previous.called, ...current.winnerIds])],
      rounds: [current.winnerIds, ...previous.rounds].slice(0, 8),
      total: previous.total + 1,
    }));
  }

  function changePresence(ids) {
    setExcluded(ids);
    setGroups([]);
    setResultIds([]);
  }

  async function handleRewardStudent(student) {
    if (!api || !classId || !/^[0-9a-f-]{36}$/i.test(String(classId))) return;
    try {
      await api(`/classes/${classId}/points`, {
        method: 'POST',
        body: JSON.stringify({
          studentIds: [student.studentId],
          points: 1,
          category: 'participation',
          reason: `Trả lời tốt khi được gọi tên (${student.nickname})`,
        }),
      });
      toast.success(`🌟 Đã thưởng +1 Sao tích cực cho ${student.nickname}!`);
    } catch (err) {
      onError?.(err.message);
    }
  }

  const canRewardClassStar = Boolean(api && classId && /^[0-9a-f-]{36}$/i.test(String(classId)));

  const startLabelKey =
    gameMode === 'ufo'
      ? spinning
        ? 'flying'
        : 'start'
      : gameMode === 'wheel'
      ? spinning
        ? 'spinningWheel'
        : 'startWheel'
      : gameMode === 'duck-race'
      ? spinning
        ? 'racingDuck'
        : 'startDuck'
      : gameMode === 'claw-machine'
      ? spinning
        ? 'grabbingClaw'
        : 'startClaw'
      : gameMode === 'slot-machine'
      ? spinning
        ? 'spinningSlot'
        : 'startSlot'
      : spinning
      ? 'openingBox'
      : 'startBox';

  const controls = (
    <div className="caller-controls ufo-play-controls">
      <label className="field">
        {t('callCount')}
        <input
          type="number"
          min="1"
          max={Math.max(1, selectablePoolSize)}
          value={selectablePoolSize ? actualCount : 1}
          disabled={spinning || !selectablePoolSize}
          onChange={event => setCount(event.target.value)}
        />
      </label>
      <button
        type="button"
        className="primary-button"
        disabled={spinning || !selectablePoolSize}
        onClick={launch}
      >
        <Rocket size={18} />
        {t(startLabelKey)}
      </button>
      {spinning ? (
        <button
          type="button"
          className="secondary-button ufo-game-skip"
          onClick={() => {
            const id = missionRef.current?.id;
            gameRef.current?.skip();
            finishMission(id);
          }}
        >
          {t('gameSkip')}
        </button>
      ) : (
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            gameRef.current?.reset();
            setSession({ called: [], rounds: [], total: 0 });
            setResultIds([]);
            setNotice(t('resetDone'));
          }}
        >
          <RotateCcw size={18} />
          {t('reset')}
        </button>
      )}
    </div>
  );

  const filteredPreselectStudents = present.filter(st =>
    !preselectSearch.trim() ||
    st.nickname.toLowerCase().includes(preselectSearch.trim().toLowerCase()) ||
    String(st.username || '').toLowerCase().includes(preselectSearch.trim().toLowerCase())
  );

  return (
    <section className="class-caller" aria-label={t('callerTitle')}>
      <div className="class-caller-heading">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, width: '100%' }}>
          <div>
            <p className="eyebrow">{t('caller')}</p>
            <h2>{t('callerTitle')}</h2>
            <p className="muted-copy">{t('callerDescription')}</p>
          </div>

          {/* Discreet Teacher Pre-Selection Toggle (Projector-safe when collapsed) */}
          <div className="caller-preselect-bar">
            <button
              type="button"
              className={`caller-preselect-trigger ${presentTargets.length > 0 ? 'armed' : ''}`}
              disabled={spinning}
              onClick={() => setPreselectOpen(prev => !prev)}
            >
              {preselectOpen ? <EyeOff size={14} /> : <Target size={14} />}
              <span>{t(preselectOpen ? 'preselectHide' : 'preselectToggle')}</span>
              {presentTargets.length > 0 && !preselectOpen && (
                <span
                  className="caller-armed-dot"
                  title={t('preselectArmed')}
                  aria-label={t('preselectArmed')}
                />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Pre-Selection Drawer */}
      {preselectOpen && (
        <div className="caller-preselect-drawer" role="region" aria-label={t('preselectTitle')}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div>
              <strong style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#312e81' }}>
                <Target size={16} /> {t('preselectTitle')}
              </strong>
              <small className="muted-copy" style={{ display: 'block', marginTop: 2 }}>
                {t('preselectHint')}
              </small>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {targetQueue.length > 0 && (
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                  onClick={() => setTargetQueue([])}
                >
                  <Trash2 size={14} /> {t('preselectClear')}
                </button>
              )}
              <button
                type="button"
                className="secondary-button"
                style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                onClick={() => setPreselectOpen(false)}
              >
                <EyeOff size={14} /> {t('preselectHide')}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <input
              type="search"
              placeholder={t('preselectSearch')}
              value={preselectSearch}
              onChange={e => setPreselectSearch(e.target.value)}
              style={{ padding: '6px 11px', borderRadius: 9, border: '1px solid #cbd5e1', minWidth: 230, fontSize: '0.83rem' }}
            />
            <label className="check" style={{ fontSize: '0.82rem', margin: 0 }}>
              <input
                type="checkbox"
                checked={keepTargets}
                onChange={e => setKeepTargets(e.target.checked)}
              />
              {t('preselectKeep')}
            </label>
          </div>

          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#3730a3' }}>
            {t('preselectQueueLabel', { count: presentTargets.length })}:{' '}
            {presentTargets.length === 0 ? (
              <span style={{ fontWeight: 400, color: '#64748b' }}>{t('preselectEmpty')}</span>
            ) : (
              <span>
                {presentTargets
                  .map((id, i) => `#${i + 1} ${students.find(s => s.studentId === id)?.nickname || ''}`)
                  .join(' → ')}
              </span>
            )}
          </div>

          <div className="caller-preselect-chips">
            {filteredPreselectStudents.map(st => {
              const queueOrder = presentTargets.indexOf(st.studentId);
              const isQueued = queueOrder !== -1;
              return (
                <button
                  key={st.studentId}
                  type="button"
                  className={`caller-preselect-chip ${isQueued ? 'queued' : ''}`}
                  onClick={() => toggleTargetStudent(st.studentId)}
                >
                  {isQueued && <span className="order-badge">#{queueOrder + 1}</span>}
                  <span>{st.nickname}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 6-Game Mode Switcher Bar + Surprise Me */}
      <div className="caller-mode-bar" role="tablist" aria-label="Chọn trò chơi gọi tên học sinh">
        {GAME_TABS.map(item => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={gameMode === item.id}
            disabled={spinning}
            className={`caller-mode-pill ${gameMode === item.id ? 'active' : ''}`}
            onClick={() => {
              setGameMode(item.id);
              setResultIds([]);
            }}
          >
            <span>{item.icon}</span>
            <span>{t(item.labelKey)}</span>
          </button>
        ))}
        <button
          type="button"
          disabled={spinning}
          className="caller-mode-pill surprise"
          onClick={() => {
            setGameMode(prev => pickRandomGameMode(prev));
            setResultIds([]);
          }}
        >
          <Dices size={16} />
          <span>{t('surpriseMode')}</span>
        </button>
      </div>

      <div className="class-caller-layout">
        <div className="class-caller-main">
          <label className="field caller-question-input">
            {t('prompt')}
            <textarea
              rows={2}
              maxLength={1000}
              value={prompt}
              onChange={event => setPrompt(event.target.value)}
              placeholder={t('promptPlaceholder')}
            />
          </label>

          {gameMode === 'ufo' ? (
            <UfoGameStage
              ref={gameRef}
              students={present}
              mission={mission}
              reducedMotion={reducedMotion}
              progress={flightProgress}
              prompt={prompt}
              onComplete={finishMission}
              onProgress={setFlightProgress}
              onFullscreenChange={setFullscreen}
              onFullscreenError={onError}
              controls={controls}
              capturedStudents={!spinning ? results : []}
              showResults={showResults}
              onShowResults={() => setShowResults(true)}
              onDismissResults={() => setShowResults(false)}
            />
          ) : (
            <NamePickerArcadeStage
              ref={gameRef}
              mode={gameMode}
              students={present}
              mission={mission}
              reducedMotion={reducedMotion}
              prompt={prompt}
              onComplete={finishMission}
              onTriggerLaunch={launch}
              onFullscreenChange={setFullscreen}
              onFullscreenError={onError}
              controls={controls}
              capturedStudents={!spinning ? results : []}
              showResults={showResults}
              onShowResults={() => setShowResults(true)}
              onDismissResults={() => setShowResults(false)}
              onRewardStudent={canRewardClassStar ? handleRewardStudent : null}
            />
          )}

          {!fullscreen && controls}

          {/* Quick +1 Star strip right under UFO stage when UFO finishes & class API is available */}
          {gameMode === 'ufo' && !spinning && results.length > 0 && canRewardClassStar && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '8px 0' }}>
              <small style={{ fontWeight: 700, color: '#b45309' }}>🌟 Thưởng nhanh Sao phát biểu:</small>
              {results.map(st => (
                <button
                  key={st.studentId}
                  type="button"
                  className="secondary-button"
                  style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                  onClick={() => handleRewardStudent(st)}
                >
                  <Star size={13} /> +1 Sao cho {st.nickname}
                </button>
              ))}
            </div>
          )}

          <label className="check">
            <input
              type="checkbox"
              checked={noRepeat}
              disabled={spinning}
              onChange={event => setNoRepeat(event.target.checked)}
            />
            {t('noRepeat')}
          </label>
          <div className="ufo-flight-options">
            <label className="check">
              <input
                type="checkbox"
                checked={reducedMotion}
                disabled={spinning}
                onChange={event => setReducedMotion(event.target.checked)}
              />
              {t('gameReducedMotion')}
            </label>
          </div>
          <p className="muted-copy" role="status">
            {notice ||
              (!present.length
                ? t('noPresent')
                : !available.length
                ? t('exhausted')
                : t('remaining', { count: available.length }))}
          </p>
          {!!session.rounds.length && (
            <details className="caller-history">
              <summary>{t('history')}</summary>
              {session.rounds.map((ids, i) => (
                <p key={i}>
                  <b>{t('round', { number: session.total - i })}</b>
                  <span>
                    {ids
                      .map(id => students.find(student => student.studentId === id)?.nickname)
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </span>
                </p>
              ))}
            </details>
          )}
          <section className="caller-group-panel">
            <h3>{t('groups')}</h3>
            <p className="muted-copy">{t('groupsHint')}</p>
            <div className="caller-controls">
              <label className="field">
                {t('groupCount')}
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, present.length)}
                  value={Math.min(Math.max(1, present.length), Math.max(1, Number(groupCount) || 1))}
                  disabled={spinning}
                  onChange={event => setGroupCount(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="secondary-button"
                disabled={spinning || !present.length}
                onClick={() => setGroups(groupStudents(present, groupCount))}
              >
                <Shuffle size={18} />
                {t('makeGroups')}
              </button>
            </div>
            <div className="caller-groups">
              {groups.map((group, i) => (
                <article key={i}>
                  <b>{t('group', { number: i + 1 })}</b>
                  {group.map(student => (
                    <span key={student.studentId}>{student.nickname}</span>
                  ))}
                </article>
              ))}
            </div>
          </section>
        </div>

        <aside className="caller-presence">
          <h3>{t('presence')}</h3>
          <p className="muted-copy">{t('presenceHint')}</p>
          <strong>{t('selectedCount', { count: present.length, total: students.length })}</strong>
          <div className="caller-presence-actions">
            <button
              type="button"
              className="text-button"
              disabled={spinning}
              onClick={() => changePresence([])}
            >
              {t('selectAll')}
            </button>
            <button
              type="button"
              className="text-button"
              disabled={spinning}
              onClick={() => changePresence(students.map(student => student.studentId))}
            >
              {t('clearPresence')}
            </button>
          </div>
          <div className="caller-presence-list">
            {students.map((student, index) => (
              <label key={student.studentId}>
                <input
                  type="checkbox"
                  disabled={spinning}
                  checked={!excluded.includes(student.studentId)}
                  onChange={event =>
                    changePresence(
                      event.target.checked
                        ? excluded.filter(id => id !== student.studentId)
                        : [...excluded, student.studentId]
                    )
                  }
                />
                <span>
                  <b>
                    {index + 1}. {student.nickname}
                  </b>
                  <small>{student.username || ''}</small>
                </span>
                {session.called.includes(student.studentId) && (
                  <small className="caller-called">{t('called')}</small>
                )}
              </label>
            ))}
          </div>
          <p className="muted-copy">{t('sessionHint')}</p>
        </aside>
      </div>
    </section>
  );
}
