import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gift, Maximize, Minimize, Radio, Sparkles, Star } from 'lucide-react';
import GameAudioControls from './GameAudioControls';
import { useGameAudio } from './use-game-audio';
import './ufo-game.css';
import './name-picker-arcade.css';

const WHEEL_COLORS = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f43f5e',
];

const MODE_TITLES = {
  wheel: { icon: '🎡', worldVi: 'VÒNG QUAY MAY MẮN', worldEn: 'WHEEL OF NAMES' },
  'duck-race': { icon: '🦆', worldVi: 'ĐƯỜNG ĐUA VỊT SÔNG XANH', worldEn: 'RIVER DUCK RACE' },
  'claw-machine': { icon: '🏗️', worldVi: 'MÁY GẮP THÚ ARCADE', worldEn: 'ARCADE CLAW MACHINE' },
  'slot-machine': { icon: '🎰', worldVi: 'MÁY QUAY SỐ JACKPOT', worldEn: 'JACKPOT SLOT REELS' },
  'mystery-box': { icon: '🎁', worldVi: 'KHO BÁU HỘP QUÀ BÍ ẨN', worldEn: 'MYSTERY TREASURE BOXES' },
};

function seededNoise(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const NamePickerArcadeStage = forwardRef(function NamePickerArcadeStage(
  {
    mode = 'wheel',
    students = [],
    mission = null,
    reducedMotion = false,
    prompt = '',
    onComplete,
    onTriggerLaunch,
    onFullscreenChange,
    onFullscreenError,
    controls,
    capturedStudents = [],
    showResults = true,
    onShowResults,
    onDismissResults,
    onRewardStudent,
  },
  ref
) {
  const { t, i18n } = useTranslation('classWorkspace');
  const arenaRef = useRef(null);
  const wheelCanvasRef = useRef(null);
  const rafRef = useRef(null);
  const latestRef = useRef({ onComplete, mission });
  latestRef.current = { onComplete, mission };

  const [fullscreen, setFullscreen] = useState(false);
  const [animProgress, setAnimProgress] = useState(0); // 0..1
  const [wheelAngle, setWheelAngle] = useState(0);
  const [tappedBoxIndices, setTappedBoxIndices] = useState([]);
  const sound = useGameAudio();
  const lastTickRef = useRef(-1);

  const isEn = i18n.language?.startsWith('en');
  const meta = MODE_TITLES[mode] || MODE_TITLES.wheel;

  // Audio unlock & celebratory completion cue
  const wasRunningRef = useRef(false);
  useEffect(() => {
    if (navigator.userActivation?.hasBeenActive) void sound.audio.unlock();
  }, [sound.audio]);

  useEffect(() => {
    if (mission) {
      wasRunningRef.current = true;
      sound.audio.play('start');
    } else if (wasRunningRef.current) {
      wasRunningRef.current = false;
      if (capturedStudents.length > 0) {
        sound.audio.play('success');
      }
    }
  }, [mission, capturedStudents.length, sound.audio]);

  useEffect(() => {
    const sync = () => {
      const isFs = document.fullscreenElement === arenaRef.current;
      setFullscreen(isFs);
      onFullscreenChange?.(isFs);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, [onFullscreenChange]);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === arenaRef.current) await document.exitFullscreen();
      else if (arenaRef.current?.requestFullscreen) await arenaRef.current.requestFullscreen();
      else onFullscreenError?.(t('fullscreenFailed'));
    } catch {
      onFullscreenError?.(t('fullscreenFailed'));
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      skip() {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        setAnimProgress(1);
      },
      reset() {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        setAnimProgress(0);
        setTappedBoxIndices([]);
      },
    }),
    []
  );

  // Compute wheel target rotation so slice of winnerIds[0] stops right under top pointer (-PI/2)
  const targetWheelRotation = useMemo(() => {
    if (!mission || mode !== 'wheel' || !students.length) return 0;
    const primaryWinnerId = mission.winnerIds?.[0];
    const winnerIdx = Math.max(0, students.findIndex(s => s.studentId === primaryWinnerId));
    const sliceAngle = (Math.PI * 2) / students.length;
    const sliceCenter = winnerIdx * sliceAngle + sliceAngle / 2;
    // Top pointer is at -PI/2 (or 3*PI/2). We want (sliceCenter + finalAngle) % 2PI == 3*PI/2
    const extraSpins = Math.PI * 2 * 6;
    const alignAngle = (Math.PI * 1.5 - sliceCenter + Math.PI * 4) % (Math.PI * 2);
    return extraSpins + alignAngle;
  }, [mission, mode, students]);

  // Master animation loop for whichever game mode is active
  useEffect(() => {
    if (!mission) {
      setAnimProgress(0);
      lastTickRef.current = -1;
      return undefined;
    }

    const durationMs =
      reducedMotion || mission.reducedMotion
        ? 380
        : mode === 'wheel'
        ? 4100
        : mode === 'duck-race'
        ? 4400
        : mode === 'claw-machine'
        ? 3800
        : mode === 'slot-machine'
        ? 3400
        : 2200;

    const startTime = performance.now();
    const missionId = mission.id;

    const step = now => {
      const rawT = Math.min(1, Math.max(0, (now - startTime) / durationMs));
      setAnimProgress(rawT);

      if (mode === 'wheel' && students.length > 0) {
        const eased = 1 - Math.pow(1 - rawT, 3.4);
        const angle = eased * targetWheelRotation;
        setWheelAngle(angle);
        const sliceAngle = (Math.PI * 2) / students.length;
        const tickCount = Math.floor(angle / sliceAngle);
        if (tickCount !== lastTickRef.current && rawT < 0.97) {
          lastTickRef.current = tickCount;
          sound.audio.play('tick');
        }
      } else if (mode === 'slot-machine') {
        const tickSlot = Math.floor(rawT * 14);
        if (tickSlot !== lastTickRef.current && rawT < 0.95) {
          lastTickRef.current = tickSlot;
          sound.audio.play('tick');
        }
      } else if (mode === 'claw-machine') {
        if (rawT >= 0.45 && lastTickRef.current < 1) {
          lastTickRef.current = 1;
          sound.audio.play('beam');
        }
      }

      if (rawT < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        latestRef.current.onComplete?.(missionId);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [mission, mode, reducedMotion, students.length, targetWheelRotation, sound.audio]);

  // Draw Wheel of Names Canvas
  useEffect(() => {
    if (mode !== 'wheel') return;
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 360;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 10;
    const list = students.length > 0 ? students : [{ studentId: 'empty', nickname: '—' }];
    const slice = (Math.PI * 2) / list.length;

    // Outer golden rim
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();

    list.forEach((st, index) => {
      const startA = wheelAngle + index * slice;
      const endA = startA + slice;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, startA, endA);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[index % WHEEL_COLORS.length];
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.stroke();

      // Student name along slice radius
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(startA + slice / 2);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      const fontSize = list.length > 26 ? 10 : list.length > 16 ? 12 : 14;
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Inter, sans-serif`;
      const label = String(st.nickname || '').slice(0, 18);
      ctx.fillText(label, radius - 14, 0);
      ctx.restore();
    });

    ctx.restore();
  }, [mode, students, wheelAngle]);

  // Duck Race lanes (up to 14 visible ducks, always including all mission winners!)
  const duckRacers = useMemo(() => {
    if (mode !== 'duck-race') return [];
    const winnerSet = new Set(mission?.winnerIds || capturedStudents.map(s => s.studentId));
    if (students.length <= 14) return students;
    const winners = students.filter(s => winnerSet.has(s.studentId));
    const others = students.filter(s => !winnerSet.has(s.studentId)).slice(0, Math.max(0, 14 - winners.length));
    return [...winners, ...others];
  }, [mode, students, mission, capturedStudents]);

  // Mystery boxes count (up to 15 boxes on screen)
  const mysteryBoxCount = Math.min(15, Math.max(4, students.length || 6));

  function handleMysteryBoxClick(boxIndex) {
    if (mission || !students.length) return;
    setTappedBoxIndices([boxIndex]);
    onTriggerLaunch?.(boxIndex);
  }

  const activeBoxes = useMemo(() => {
    if (!mission && !capturedStudents.length) return [];
    const countNeeded = mission?.winnerIds?.length || capturedStudents.length || 1;
    const base = tappedBoxIndices.length ? [...tappedBoxIndices] : [mission ? mission.id % mysteryBoxCount : 0];
    for (let i = 0; base.length < countNeeded && i < mysteryBoxCount; i++) {
      const candidate = (base[0] + i * 3 + 1) % mysteryBoxCount;
      if (!base.includes(candidate)) base.push(candidate);
    }
    return base;
  }, [mission, capturedStudents.length, tappedBoxIndices, mysteryBoxCount]);

  // Status text
  const statusText = mission
    ? mode === 'wheel'
      ? t('spinningWheel')
      : mode === 'duck-race'
      ? t('racingDuck')
      : mode === 'claw-machine'
      ? t('grabbingClaw')
      : mode === 'slot-machine'
      ? t('spinningSlot')
      : t('openingBox')
    : t('gameReady');

  return (
    <div
      ref={arenaRef}
      className={`arcade-picker-stage mode-${mode} ${fullscreen ? 'arcade-fullscreen ufo-game-fullscreen' : ''}`}
      data-arcade-mode={mode}
      aria-busy={Boolean(mission)}
    >
      {/* Accessible roster list matching UfoGameStage */}
      <ul className="ufo-game-roster-accessible" aria-label={t('presence')}>
        {students.map(student => (
          <li key={student.studentId}>{student.nickname}</li>
        ))}
      </ul>

      {/* Top HUD */}
      <div className="ufo-game-hud">
        <span className="ufo-game-world">
          <span>{meta.icon}</span>
          {isEn ? meta.worldEn : meta.worldVi}
        </span>
        <span className="ufo-game-roster">
          <Radio size={14} />
          {t('students', { count: students.length })}
        </span>
      </div>

      <div className="ufo-game-transmission" role="status">
        <i aria-hidden="true" />
        <span>{statusText}</span>
      </div>

      {/*FullScreen & Audio Controls */}
      <button
        type="button"
        className="ufo-game-fullscreen-button"
        aria-label={t(fullscreen ? 'exitFullscreen' : 'fullscreen')}
        title={t(fullscreen ? 'exitFullscreen' : 'fullscreen')}
        onClick={toggleFullscreen}
      >
        {fullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
      </button>
      <GameAudioControls {...sound} />

      {/* ================================================================= */}
      {/* 1. WHEEL OF NAMES                                                 */}
      {/* ================================================================= */}
      {mode === 'wheel' && (
        <div className="wheel-arena">
          <div className="wheel-pointer" aria-hidden="true" />
          <canvas
            ref={wheelCanvasRef}
            style={{ width: '100%', height: '100%', borderRadius: '50%' }}
            aria-label="Vòng quay gọi tên học sinh"
          />
          <button
            type="button"
            className="wheel-center-btn"
            disabled={Boolean(mission) || !students.length}
            onClick={() => onTriggerLaunch?.()}
          >
            {mission ? '•••' : 'QUAY'}
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* 2. RIVER DUCK RACE                                                */}
      {/* ================================================================= */}
      {mode === 'duck-race' && (
        <div className="duck-race-track" aria-label="Đường đua vịt gọi tên học sinh">
          <div className="duck-finish-line" aria-hidden="true" />
          {duckRacers.map((st, idx) => {
            const winnerRank = (mission?.winnerIds || []).indexOf(st.studentId);
            const isWinner = winnerRank !== -1;
            const noiseA = seededNoise((mission?.id || 1) * 31 + idx * 7);
            const noiseB = seededNoise((mission?.id || 1) * 17 + idx * 13);

            let progressX = 3; // start at 3%
            if (mission) {
              const p = animProgress;
              const surge = Math.sin(p * Math.PI) * (isWinner ? 0.08 * noiseA : 0.19 * noiseB);
              const targetEnd = isWinner
                ? 85 - winnerRank * 2.5
                : 58 + noiseA * 21;
              progressX = 3 + Math.min(86, (p * targetEnd) + surge * 25);
            } else if (capturedStudents.some(c => c.studentId === st.studentId)) {
              progressX = 85;
            }

            return (
              <div className="duck-lane" key={st.studentId}>
                <div className="duck-racer" style={{ left: `${progressX}%` }}>
                  <span className="duck-sprite" aria-hidden="true">🦆</span>
                  <span className={`duck-name-tag ${!mission && capturedStudents.some(c => c.studentId === st.studentId) ? 'winner' : ''}`}>
                    {st.nickname}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================= */}
      {/* 3. ARCADE CLAW MACHINE                                            */}
      {/* ================================================================= */}
      {mode === 'claw-machine' && (() => {
        const p = mission ? animProgress : 0;
        // Phase 1 (0..0.4): scan X across pit to target X (50%)
        // Phase 2 (0.4..0.68): drop cable down
        // Phase 3 (0.68..1): lift grabbed capsule up!
        const clawX = !mission
          ? 50
          : p < 0.4
          ? 20 + Math.sin(p * Math.PI * 5) * 28 + (p / 0.4) * 30
          : 50;
        const cableHeight = !mission
          ? 26
          : p < 0.4
          ? 26
          : p < 0.68
          ? 26 + ((p - 0.4) / 0.28) * 145
          : 171 - ((p - 0.68) / 0.32) * 135;
        const hasGrabbed = Boolean(mission && p >= 0.66);
        const grabbedNames = (mission?.winnerIds || [])
          .map(id => students.find(s => s.studentId === id)?.nickname)
          .filter(Boolean)
          .join(' · ');

        return (
          <div className="claw-cabinet" aria-label="Máy gắp thú gọi tên học sinh">
            <div className="claw-rail" />
            <div className="claw-carriage" style={{ left: `${Math.min(84, Math.max(16, clawX))}%` }}>
              <div className="claw-cable" style={{ height: `${cableHeight}px` }} />
              <div className="claw-head" aria-hidden="true">{hasGrabbed ? '✊' : '🪝'}</div>
              {hasGrabbed && grabbedNames && (
                <div className="claw-grabbed-capsule">✨ {grabbedNames}</div>
              )}
            </div>

            <div className="claw-pit">
              {students.slice(0, 28).map((st, idx) => (
                <span
                  key={st.studentId}
                  className="claw-capsule"
                  style={{ background: WHEEL_COLORS[idx % WHEEL_COLORS.length] }}
                >
                  {st.nickname}
                </span>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* 4. JACKPOT SLOT MACHINE                                           */}
      {/* ================================================================= */}
      {mode === 'slot-machine' && (() => {
        const winners = (mission?.winnerIds || capturedStudents.map(s => s.studentId))
          .map(id => students.find(s => s.studentId === id))
          .filter(Boolean);
        const reelTargets =
          winners.length === 1
            ? [winners[0], winners[0], winners[0]]
            : [0, 1, 2].map(i => winners[i % Math.max(1, winners.length)] || students[i % Math.max(1, students.length)]);

        const lockThresholds = [0.48, 0.74, 0.96];

        return (
          <div className="slot-cabinet" aria-label="Máy quay Jackpot gọi tên học sinh">
            <div className="slot-marquee">
              <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              SUPER CLASSROOM JACKPOT
            </div>
            <div className="slot-reels">
              {[0, 1, 2].map(reelIdx => {
                const locked = !mission ? capturedStudents.length > 0 : animProgress >= lockThresholds[reelIdx];
                const rollingIndex = Math.floor(animProgress * 38 + reelIdx * 5) % Math.max(1, students.length);
                const displayStudent = locked
                  ? reelTargets[reelIdx]
                  : students[rollingIndex];

                return (
                  <div key={reelIdx} className={`slot-reel-window ${locked ? 'locked' : ''}`}>
                    <small style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>
                      {winners.length > 1 ? `LƯỢT #${reelIdx + 1}` : `CUỘN #${reelIdx + 1}`}
                    </small>
                    <div className="slot-reel-name">
                      {displayStudent ? displayStudent.nickname : '🎲 ? ? ?'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* 5. MYSTERY TREASURE BOXES (Smartboard Touch Interactive!)         */}
      {/* ================================================================= */}
      {mode === 'mystery-box' && (
        <div className="mystery-grid" aria-label="Hộp quà bí ẩn gọi tên học sinh">
          {Array.from({ length: mysteryBoxCount }, (_, boxIdx) => {
            const activeSlot = activeBoxes.indexOf(boxIdx);
            const isTargetBox = activeSlot !== -1;
            const isShaking = Boolean(mission && isTargetBox);
            const isOpened = Boolean(!mission && capturedStudents.length > 0 && isTargetBox);
            const revealedStudent = isOpened ? capturedStudents[activeSlot % capturedStudents.length] : null;

            return (
              <button
                key={boxIdx}
                type="button"
                className={`mystery-box-card ${isShaking ? 'shaking' : ''} ${isOpened ? 'opened' : ''}`}
                disabled={Boolean(mission) || !students.length}
                onClick={() => handleMysteryBoxClick(boxIdx)}
              >
                <span style={{ fontSize: '1.85rem' }} aria-hidden="true">
                  {isOpened ? '🌟' : '🎁'}
                </span>
                <strong style={{ fontSize: '0.84rem', textAlign: 'center' }}>
                  {revealedStudent ? revealedStudent.nickname : `Hộp #${boxIdx + 1}`}
                </strong>
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Teacher Question / Prompt Overlay */}
      {prompt && (
        <div className="ufo-game-question">
          <small>{t('gameTask')}</small>
          <p>{prompt}</p>
        </div>
      )}

      {/* Celebratory Winner Modal (identical structure to UfoGameStage + optional +1 Star reward!) */}
      {capturedStudents.length > 0 &&
        (showResults ? (
          <section
            className="ufo-game-results"
            role="region"
            aria-live="polite"
            aria-label={t('selected')}
          >
            <div className="ufo-game-results-heading">
              <h3>🎉 {t('selected')}</h3>
              <button type="button" className="text-button" onClick={onDismissResults}>
                {t('gameContinue')}
              </button>
            </div>
            <div className="ufo-winners">
              {capturedStudents.map(student => (
                <article key={student.studentId} className="ufo-winner" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <strong>{student.nickname}</strong>
                  {student.username && <small>{student.username}</small>}
                  {onRewardStudent && (
                    <button
                      type="button"
                      className="secondary-button"
                      style={{ padding: '4px 10px', fontSize: '0.78rem', alignSelf: 'flex-start' }}
                      onClick={() => onRewardStudent(student)}
                    >
                      <Star size={13} /> Thưởng +1 Sao
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        ) : (
          <button type="button" className="ufo-game-last-results" onClick={onShowResults}>
            <Gift size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
            {capturedStudents.map(s => s.nickname).join(' · ')}
          </button>
        ))}

      {fullscreen && <div className="ufo-game-controls">{controls}</div>}
    </div>
  );
});

export default NamePickerArcadeStage;
