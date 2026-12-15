function randomIndex(limit) {
  if (!globalThis.crypto?.getRandomValues) return Math.floor(Math.random() * limit);
  const values = new Uint32Array(1);
  const ceiling = Math.floor(0x100000000 / limit) * limit;
  do { crypto.getRandomValues(values); } while (values[0] >= ceiling);
  return values[0] % limit;
}

export function shuffleStudents(students, index = randomIndex) {
  const result = [...students];
  for (let i = result.length - 1; i > 0; i--) {
    const j = index(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function pickStudents(students, count, called = [], noRepeat = true, index) {
  const seen = new Set(called);
  const available = students.filter(student => !noRepeat || !seen.has(student.studentId));
  return shuffleStudents(available, index).slice(0, Math.max(0, Math.min(available.length, Number(count) || 0)));
}

export function pickStudentsWithTargets(students, count, called = [], noRepeat = true, targetQueue = [], index) {
  const desired = Math.max(0, Math.min(students.length, Math.floor(Number(count) || 0)));
  if (!desired) {
    return { selected: [], consumedIds: [], remainingQueue: Array.isArray(targetQueue) ? [...targetQueue] : [] };
  }
  const cleanQueue = [...new Set((Array.isArray(targetQueue) ? targetQueue : []).filter(id => typeof id === 'string' && id))];
  const presentById = new Map(students.map(student => [student.studentId, student]));

  const forcedWinners = [];
  const consumedIds = [];
  for (const targetId of cleanQueue) {
    if (forcedWinners.length >= desired) break;
    const matched = presentById.get(targetId);
    if (matched) {
      forcedWinners.push(matched);
      consumedIds.push(targetId);
    }
  }

  const consumedSet = new Set(consumedIds);
  const neededRandom = desired - forcedWinners.length;
  let randomFill = [];
  if (neededRandom > 0) {
    const remainingPool = students.filter(student => !consumedSet.has(student.studentId));
    randomFill = pickStudents(remainingPool, neededRandom, called, noRepeat, index);
  }

  return {
    selected: [...forcedWinners, ...randomFill],
    consumedIds,
    remainingQueue: cleanQueue.filter(id => !consumedSet.has(id)),
  };
}

export const CALLER_GAME_MODES = ['ufo', 'wheel', 'duck-race', 'claw-machine', 'slot-machine', 'mystery-box'];

export function pickRandomGameMode(currentMode, index = randomIndex) {
  const candidates = CALLER_GAME_MODES.filter(mode => mode !== currentMode);
  const pool = candidates.length ? candidates : CALLER_GAME_MODES;
  return pool[index(pool.length)];
}

export function groupStudents(students, count, index) {
  const size = Math.min(students.length, Math.max(1, Math.floor(Number(count) || 1)));
  if (!size) return [];
  const groups = Array.from({ length: size }, () => []);
  shuffleStudents(students, index).forEach((student, i) => groups[i % size].push(student));
  return groups;
}
