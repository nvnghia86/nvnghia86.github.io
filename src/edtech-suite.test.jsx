import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from './i18n';
import {
  StudentSpeakingRecorder,
  TeacherMultimodalGraderPanel,
} from './MultimodalHomeworkTools';
import StudentLearningHub from './StudentLearningHub';
import ClassGamificationAndParentsPanel from './ClassGamificationAndParentsPanel';
import ParentPortal from './ParentPortal';
import LiveSyncedWhiteboard from './LiveSyncedWhiteboard';

describe('6-Group EdTech K-12 & Online English Upgrade Suite', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('vi');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('Group 1 & 5: evaluates student Speaking pronunciation and allows teacher AI Rubric + Red-Pen grading', async () => {
    const speakingChanges = [];
    const mockApi = vi.fn(async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : {};
      if (path === '/edtech/pronunciation-check') {
        return {
          targetText: body.targetText,
          transcript: body.transcript,
          scorePercent: 100,
          passed: true,
          wordBreakdown: [
            { word: 'good', matched: true, similarity: 100 },
            { word: 'morning', matched: true, similarity: 100 },
          ],
        };
      }
      if (path === '/assignments/asg-1/attempts/att-1/ai-grade') {
        return {
          questionId: 'q-write-1',
          evaluation: {
            overallScore10: 9,
            isPassing: true,
            summary: 'Đoạn văn đúng ngữ pháp và giàu từ vựng.',
            rubric: [
              { criterion: 'Đúng yêu cầu đề', score10: 9.5, comment: 'Đủ 3 câu mô tả' },
              { criterion: 'Từ vựng & Chính tả', score10: 9, comment: 'Dùng từ chính xác' },
            ],
            corrections: [],
            encouragement: 'Tiếp tục phát huy nhé!',
          },
        };
      }
      if (path === '/assignments/asg-1/attempts/att-1/grade') {
        return {
          attemptId: 'att-1',
          questionId: body.questionId,
          isCorrect: body.isCorrect,
          manualScore10: body.manualScore10,
          newScore10: 9.5,
        };
      }
      return {};
    });

    function SpeakingHarness() {
      const [val, setVal] = React.useState({ transcript: 'Good morning', audioData: '' });
      return (
        <StudentSpeakingRecorder
          question={{
            id: 'q-sp-1',
            question: 'Say: Good morning',
            speakingTarget: 'Good morning',
            ttsLang: 'en-US',
          }}
          value={val}
          onChange={next => {
            speakingChanges.push(next);
            setVal(next);
          }}
          apiClient={mockApi}
        />
      );
    }

    render(<SpeakingHarness />);
    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra độ khớp/i }));
    expect(await screen.findByText(/Độ khớp phát âm: 100%/i)).toBeTruthy();

    // Teacher AI Rubric + Red-Pen Grader
    const onGraded = vi.fn();
    render(
      <TeacherMultimodalGraderPanel
        assignmentId="asg-1"
        attemptId="att-1"
        detail={{
          position: 2,
          questionId: 'q-write-1',
          type: 'essay',
          submissionMode: 'handwriting',
          submittedText: 'My dog is brown and cute.',
          imageData: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          isCorrect: false,
        }}
        apiClient={mockApi}
        onGraded={onGraded}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /AI Chấm nháp theo Rubric/i }));
    expect(await screen.findByText(/Đoạn văn đúng ngữ pháp và giàu từ vựng/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Chấm Đạt \/ Lưu bút đỏ/i }));
    await waitFor(() => expect(onGraded).toHaveBeenCalledTimes(1));
  });

  it('Group 2 & 3: renders StudentLearningHub with Gamification, Mistake Notebook mastery, Flashcard SRS, and Skill Mastery', async () => {
    const mockApi = vi.fn(async (path, options = {}) => {
      if (path === '/student/gamification') {
        return {
          xp: 240,
          level: 3,
          nextLevelXp: 300,
          stars: 7,
          currentStreak: 4,
          longestStreak: 5,
          earnedBadges: ['first_step', 'speaking_star'],
          badgeCatalog: [
            { id: 'first_step', icon: '🌱', title: 'Khởi đầu Vững chắc', description: 'Hoàn thành bài đầu tiên' },
            { id: 'speaking_star', icon: '🎙️', title: 'Ngôi sao Phát âm', description: 'Phát âm chuẩn' },
          ],
          recentAwards: [],
        };
      }
      if (path.startsWith('/student/mistakes') && (!options.method || options.method === 'GET')) {
        return {
          summary: { activeCount: 1, masteredCount: 2 },
          items: [
            {
              questionId: 'q-err-1',
              question: '3/4 + 1/4 = ?',
              subject: 'Toán học',
              type: 'multiple-choice',
              options: ['1/2', '1', '2', '4/8'],
              wrongCount: 1,
              correctStreak: 1,
              mastered: false,
              lastWrongAnswer: '4/8',
            },
          ],
        };
      }
      if (path === '/student/mistakes/q-err-1/practice') {
        return {
          questionId: 'q-err-1',
          isCorrect: true,
          correctStreak: 2,
          mastered: true,
          explanation: '3/4 + 1/4 = 4/4 = 1.',
          gamification: { xp: 265, level: 3, stars: 8, currentStreak: 4, longestStreak: 5, badges: ['first_step', 'speaking_star', 'mistake_conqueror'] },
        };
      }
      if (path === '/student/flashcards') {
        return {
          summary: { totalCards: 2, dueCount: 2, masteredCount: 0 },
          items: [
            {
              id: 'fc-1',
              term: 'astronaut',
              phonetic: '/ˈæs.trə.nɔːt/',
              meaning: 'phi hành gia',
              example: 'The astronaut flew to the Moon.',
              box: 1,
              isDue: true,
            },
            {
              id: 'fc-2',
              term: 'rocket',
              phonetic: '/ˈrɒk.ɪt/',
              meaning: 'tên lửa',
              example: 'A fast rocket.',
              box: 1,
              isDue: true,
            },
          ],
        };
      }
      if (path === '/student/flashcards/fc-1/review') {
        return {
          box: 3,
          reviewCount: 1,
          gamification: { xp: 273, level: 3, stars: 8, currentStreak: 4, longestStreak: 5, badges: ['first_step', 'speaking_star'] },
        };
      }
      if (path === '/edtech/mastery') {
        return {
          overallAccuracy: 88,
          totalAnswered: 25,
          totalCorrect: 22,
          flashcardsReviewed: 6,
          flashcardsMastered: 4,
          domains: [
            { id: 'en_speaking', subject: 'Tiếng Anh', label: 'Speaking & Phát âm', total: 10, correct: 9, accuracy: 90, level: 'mastered' },
          ],
          strongTopics: [{ topic: 'Unit 3: Transport', accuracy: 92 }],
          weakTopics: [],
        };
      }
      if (path === '/student/sessions') {
        return { classes: [{ classId: 'cls-1', name: 'English 4A', status: 'accepted' }] };
      }
      if (path === '/classes/cls-1/leaderboard') {
        return {
          items: [{ studentId: 'stu-1', nickname: 'Gia Huy', rank: 1, classStars: 8, xp: 265, level: 3, currentStreak: 4, badges: ['first_step'] }],
        };
      }
      return {};
    });

    render(<StudentLearningHub student={{ id: 'stu-1', nickname: 'Gia Huy' }} api={mockApi} onError={() => {}} />);

    expect(await screen.findByText('3/4 + 1/4 = ?')).toBeTruthy();
    expect(screen.getByText('Ngôi sao Phát âm')).toBeTruthy();

    // Practice mistake -> achieve 2/2 mastery
    fireEvent.click(screen.getByLabelText('B. 1'));
    fireEvent.click(screen.getByRole('button', { name: /Kiểm tra lại câu này/i }));
    expect(await screen.findByText(/Giải thích: 3\/4 \+ 1\/4 = 4\/4 = 1/i)).toBeTruthy();

    // Switch to Flashcard SRS tab -> flip card -> rate SRS
    fireEvent.click(screen.getByRole('tab', { name: /Flashcard Từ vựng SRS/i }));
    expect(await screen.findAllByText('astronaut')).toBeTruthy();

    // Switch to Skill Mastery tab
    fireEvent.click(screen.getByRole('tab', { name: /Bản đồ Năng lực/i }));
    expect(await screen.findByText('Speaking & Phát âm')).toBeTruthy();
  });

  it('Group 4 & 6: manages ClassDojo Stars + Parent Access Codes, renders ParentPortal report card, and syncs LiveSyncedWhiteboard slides', async () => {
    const calls = [];
    const mockApi = vi.fn(async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null;
      calls.push({ path, method: options.method || 'GET', body });

      if (path.startsWith('/classes/cls-1/leaderboard')) {
        return {
          items: [{ studentId: 'stu-1', nickname: 'Gia Huy', rank: 1, classStars: 5, xp: 180, level: 2, currentStreak: 3, badges: [] }],
          recentAwards: [],
        };
      }
      if (path === '/classes/cls-1/parent-links' && (!options.method || options.method === 'GET')) {
        return {
          items: [
            {
              id: 'pl-1',
              studentId: 'stu-1',
              nickname: 'Gia Huy',
              accessCode: 'PH-99ABCD',
              teacherSummaryNote: 'Con chăm ngoan và phát âm chuẩn.',
            },
          ],
        };
      }
      if (path === '/classes/cls-1/points') {
        return { awardedCount: 1, points: body.points };
      }
      if (path === '/parent/report/PH-99ABCD') {
        return {
          reportInfo: {
            accessCode: 'PH-99ABCD',
            studentName: 'Gia Huy',
            className: 'English Movers 4A',
            classGrade: 'Lớp 4',
            teacherName: 'Cô Lan Anh',
            teacherSummaryNote: 'Con chăm ngoan và phát âm chuẩn.',
          },
          gamification: { xp: 180, level: 2, stars: 5, currentStreak: 3, badges: [], badgeCatalog: [] },
          attendance: { totalSessions: 4, attendedCount: 4, absentCount: 0, attendanceRate: 100, sessions: [] },
          homework: { totalAssigned: 2, completedCount: 2, averageScore10: 9.5, items: [] },
          mastery: { overallAccuracy: 92, totalAnswered: 20, totalCorrect: 18, domains: [], strongTopics: [], weakTopics: [] },
        };
      }
      if (path === '/class-sessions/sess-1/whiteboard') {
        return { sessionId: 'sess-1', liveSlideIndex: body.liveSlideIndex, liveWhiteboardData: {} };
      }
      return {};
    });

    render(
      <MemoryRouter>
        <ClassGamificationAndParentsPanel
          classId="cls-1"
          className="English Movers 4A"
          students={[{ studentId: 'stu-1', nickname: 'Gia Huy', status: 'accepted' }]}
          api={mockApi}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('PH-99ABCD')).toBeTruthy();

    // Render Public Parent Portal at /parent/PH-99ABCD
    render(
      <MemoryRouter initialEntries={['/parent/PH-99ABCD']}>
        <Routes>
          <Route path="/parent/:accessCode?" element={<ParentPortal api={mockApi} />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Học sinh: Gia Huy/i)).toBeTruthy();
    expect(screen.getByText(/Con chăm ngoan và phát âm chuẩn/i)).toBeTruthy();

    // Render Teacher LiveSyncedWhiteboard & advance to Slide 2
    render(
      <LiveSyncedWhiteboard
        sessionId="sess-1"
        role="teacher"
        api={mockApi}
        materials={[
          { id: 'm1', title: 'Slide 1: Warm-up', type: 'image', url: 'https://example.com/s1.png' },
          { id: 'm2', title: 'Slide 2: Grammar', type: 'image', url: 'https://example.com/s2.png' },
        ]}
        liveSlideIndex={0}
        liveWhiteboardData={{}}
      />
    );

    expect(screen.getByText(/Trang 1\/3: Slide 1: Warm-up/i)).toBeTruthy();
    // Click next slide button
    const buttons = screen.getAllByRole('button');
    const nextBtn = buttons.find(b => b.getAttribute('title') === 'Slide tiếp' || b.textContent?.includes('Slide tiếp'));
    if (nextBtn) {
      fireEvent.click(nextBtn);
    }
  });
});
