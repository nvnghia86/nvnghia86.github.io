import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from './i18n';
import HomeworkManagement from './HomeworkManagement';
import StudentHomework from './StudentHomework';

describe('upgraded homework management & student auto-graded homework', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('vi');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('displays teacher KPI overview, student progress overview tab, and detailed class tracking modal', async () => {
    const mockFetch = vi.fn(async (url) => {
      const u = String(url);
      let data = {};
      if (u.includes('/assignments/overview')) {
        data = {
          summary: {
            totalAssignments: 2,
            activeAssignments: 1,
            expiredAssignments: 1,
            totalStudents: 2,
            averageCompletionRate: 75,
            averageScore10: 8.5,
            averageAccuracy: 85,
            overdueCount: 1,
            needsAttentionCount: 1,
          },
          students: [
            {
              studentId: 's1',
              nickname: 'Nguyễn Minh An',
              username: 'hs_an',
              classId: 'c1',
              className: '4A',
              assignedCount: 2,
              completedCount: 2,
              pendingCount: 0,
              overdueCount: 0,
              lateCount: 0,
              completionRate: 100,
              averagePercentage: 90,
              averageScore10: 9.0,
              totalAttempts: 2,
              lastSubmittedAt: '2026-11-28T10:00:00Z',
              level: 'excellent',
              needsAttention: false,
              assignments: [],
            },
            {
              studentId: 's2',
              nickname: 'Trần Bảo Bình',
              username: 'hs_binh',
              classId: 'c1',
              className: '4A',
              assignedCount: 2,
              completedCount: 1,
              pendingCount: 0,
              overdueCount: 1,
              lateCount: 0,
              completionRate: 50,
              averagePercentage: 80,
              averageScore10: 8.0,
              totalAttempts: 1,
              lastSubmittedAt: '2026-11-28T11:00:00Z',
              level: 'needs_attention',
              needsAttention: true,
              assignments: [],
            },
          ],
        };
      } else if (u.includes('/assignments/a1/results')) {
        data = {
          assignment: {
            id: 'a1',
            title: 'BTVN Phân số',
            className: '4A',
            quizTitle: 'Bộ đề Phân số',
            questionCount: 2,
            dueAt: '2026-12-05T14:00:00Z',
            status: 'published',
            studentCount: 2,
            submittedStudentCount: 1,
            pendingCount: 1,
            lateCount: 0,
            completionRate: 50,
            averageScore10: 10,
            highestScore10: 10,
            lowestScore10: 10,
            scoreDistribution: { excellent: 1, good: 0, average: 0, belowAverage: 0 },
          },
          items: [],
          roster: [
            {
              studentId: 's1',
              nickname: 'Nguyễn Minh An',
              username: 'hs_an',
              submitted: true,
              status: 'on_time',
              attemptCount: 1,
              score: 2,
              total: 2,
              percentage: 100,
              score10: 10,
              durationSeconds: 48,
              isLate: false,
              submittedAt: '2026-11-28T10:00:00Z',
              answerDetails: [],
            },
            {
              studentId: 's2',
              nickname: 'Trần Bảo Bình',
              username: 'hs_binh',
              submitted: false,
              status: 'pending',
              attemptCount: 0,
              score: null,
              total: 2,
              percentage: null,
              score10: null,
              durationSeconds: null,
              isLate: false,
              submittedAt: null,
              answerDetails: [],
            },
          ],
          questionStats: [
            { questionId: 'q1', position: 1, question: '1/2 + 1/2 = ?', attemptCount: 1, correctCount: 1, accuracy: 100 },
          ],
        };
      } else if (u.includes('/assignments')) {
        data = {
          items: [
            {
              id: 'a1',
              classId: 'c1',
              quizId: 'qz1',
              title: 'BTVN Phân số',
              description: 'Làm trước tối thứ Sáu',
              dueAt: '2026-12-05T14:00:00Z',
              status: 'published',
              computedStatus: 'published',
              quizTitle: 'Bộ đề Phân số',
              className: '4A',
              questionCount: 2,
              studentCount: 2,
              submittedStudentCount: 1,
              pendingCount: 1,
              lateCount: 0,
              completionRate: 50,
              averageScore10: 10,
            },
          ],
        };
      } else if (u.includes('/quiz-sets')) {
        data = { items: [{ id: 'qz1', title: 'Bộ đề Phân số', questionCount: 2 }] };
      } else if (u.includes('/classes')) {
        data = { items: [{ id: 'c1', name: '4A', studentCount: 2 }] };
      }
      return {
        ok: true,
        json: async () => ({ success: true, data }),
      };
    });
    vi.stubGlobal('fetch', mockFetch);

    render(
      <MemoryRouter>
        <HomeworkManagement onError={vi.fn()} />
      </MemoryRouter>
    );

    await screen.findByText('BTVN Phân số');
    expect(screen.getByText('8.5 / 10')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();

    // Switch to Student Progress Overview tab
    fireEvent.click(screen.getByRole('tab', { name: /Overview tiến độ học sinh/i }));
    await screen.findByText('Nguyễn Minh An');
    expect(screen.getByText('9 / 10')).toBeInTheDocument();
    expect(screen.getByText('Trần Bảo Bình')).toBeInTheDocument();
    expect(screen.getByText('Cần nhắc nhở')).toBeInTheDocument();

    // Switch back to assignments and open tracking modal
    fireEvent.click(screen.getByRole('tab', { name: /Danh sách bài tập/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Theo dõi & Điểm' }));
    await screen.findByRole('dialog', { name: 'Theo dõi kết quả bài tập' });
    expect(screen.getByText('Chưa làm bài')).toBeInTheDocument();
  });

  it('allows a student to complete homework, receive an instant 10-point auto-grade, view explanations, and retry', async () => {
    const apiClient = vi.fn(async (path, options) => {
      if (path === '/assignments') {
        return {
          items: [
            {
              id: 'hw1',
              title: 'BTVN Toán lớp 4',
              description: 'Chúc các em làm bài tốt',
              dueAt: '2026-12-10T14:00:00Z',
              status: 'published',
              quizTitle: 'Đề ôn tập',
              className: '4A',
              questionCount: 2,
              submitted: false,
              expired: false,
              canAttempt: true,
            },
          ],
        };
      }
      if (path === '/assignments/hw1' && !options?.method) {
        return {
          assignment: {
            id: 'hw1',
            title: 'BTVN Toán lớp 4',
            description: 'Chúc các em làm bài tốt',
            dueAt: '2026-12-10T14:00:00Z',
            className: '4A',
            quizTitle: 'Đề ôn tập',
            durationMinutes: 15,
            canRetry: true,
          },
          questions: [
            { id: 'q1', question: '5 + 5 = ?', options: ['8', '10', '12', '15'], answerFormat: 'multiple-choice' },
            { id: 'q2', question: 'Điền kết quả: 3 x 4 = ?', options: [], type: 'essay', answerFormat: 'short-answer' },
          ],
          submitted: null,
          attempts: [],
        };
      }
      if (path === '/assignments/hw1' && options?.method === 'POST') {
        return {
          attempt: {
            id: 'att1',
            score: 2,
            total: 2,
            percentage: 100,
            score10: 10,
            isLate: false,
            canRetry: true,
            submittedAt: '2026-11-29T03:00:00Z',
            answerDetails: [
              { id: 'q1', position: 1, question: '5 + 5 = ?', options: ['8', '10', '12', '15'], answer: 1, submittedAnswer: 1, isCorrect: true, explanation: '5 cộng 5 bằng 10' },
              { id: 'q2', position: 2, question: 'Điền kết quả: 3 x 4 = ?', options: [], expectedText: '12', submittedText: '12', isCorrect: true, explanation: '3 nhân 4 bằng 12' },
            ],
          },
        };
      }
      return {};
    });

    render(<StudentHomework student={{ id: 's1', nickname: 'An' }} apiClient={apiClient} onError={vi.fn()} />);

    await screen.findByText('BTVN Toán lớp 4');
    fireEvent.click(screen.getByRole('button', { name: /Làm bài/i }));

    await screen.findByText(/Thời gian còn lại: 15:00/);
    fireEvent.click(screen.getByLabelText(/B\. 10/));
    fireEvent.change(screen.getByPlaceholderText('Nhập câu trả lời...'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /Nộp bài/i }));

    await screen.findByText('Chấm điểm tự động hoàn tất!');
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText(/5 cộng 5 bằng 10/)).toBeInTheDocument();
    expect(screen.getAllByText(/Thời gian làm bài/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Câu 1: Đúng' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 2: Đúng' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Làm lại bài tập/i })).toBeInTheDocument();
  });

  it('renders geometry diagram only once per question, updates stationary right sidebar stats, jumps to clicked question, and shows right/wrong + completion time after submit', async () => {
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    const geometryPayload = {
      version: 1,
      type: 'geometry',
      boundingBox: [-5, 5, 5, -5],
      elements: [
        { type: 'point', id: 'A', coords: [0, 0], label: 'A' },
        { type: 'point', id: 'B', coords: [3, 0], label: 'B' },
        { type: 'point', id: 'C', coords: [0, 4], label: 'C' },
        { type: 'polygon', points: ['A', 'B', 'C'] },
      ],
    };

    const apiClient = vi.fn(async (path, options) => {
      if (path === '/assignments') {
        return {
          items: [
            {
              id: 'a40c4d12-a30c-4aaa-8244-eb134ccc0eec',
              title: 'Bài tập Hình học phẳng',
              dueAt: '2026-12-10T14:00:00Z',
              status: 'published',
              quizTitle: 'Hình học Lớp 5',
              className: '5A',
              questionCount: 2,
              submitted: false,
              expired: false,
              canAttempt: true,
            },
          ],
        };
      }
      if (path === '/assignments/a40c4d12-a30c-4aaa-8244-eb134ccc0eec' && !options?.method) {
        return {
          assignment: {
            id: 'a40c4d12-a30c-4aaa-8244-eb134ccc0eec',
            title: 'Bài tập Hình học phẳng',
            dueAt: '2026-12-10T14:00:00Z',
            className: '5A',
            quizTitle: 'Hình học Lớp 5',
            canRetry: false,
          },
          questions: [
            {
              id: 'geo-q1',
              question: 'Cho tam giác ABC vuông tại A như hình vẽ. Cạnh huyền là cạnh nào?',
              options: ['AB', 'AC', 'BC', 'AH'],
              answerFormat: 'multiple-choice',
              geometry: geometryPayload,
            },
            {
              id: 'geo-q2',
              question: 'Tam giác có mấy đỉnh?',
              options: ['2 đỉnh', '3 đỉnh', '4 đỉnh', '5 đỉnh'],
              answerFormat: 'multiple-choice',
            },
          ],
          submitted: null,
          attempts: [],
        };
      }
      if (path === '/assignments/a40c4d12-a30c-4aaa-8244-eb134ccc0eec' && options?.method === 'POST') {
        return {
          attempt: {
            id: 'att-geo',
            score: 1,
            total: 2,
            percentage: 50,
            score10: 5,
            durationSeconds: 85,
            isLate: false,
            canRetry: false,
            submittedAt: '2026-11-29T14:30:00Z',
            answerDetails: [
              {
                id: 'geo-q1',
                position: 1,
                question: 'Cho tam giác ABC vuông tại A như hình vẽ. Cạnh huyền là cạnh nào?',
                options: ['AB', 'AC', 'BC', 'AH'],
                geometry: geometryPayload,
                answer: 2,
                submittedAnswer: 2,
                isCorrect: true,
              },
              {
                id: 'geo-q2',
                position: 2,
                question: 'Tam giác có mấy đỉnh?',
                options: ['2 đỉnh', '3 đỉnh', '4 đỉnh', '5 đỉnh'],
                answer: 1,
                submittedAnswer: 0,
                isCorrect: false,
              },
            ],
          },
        };
      }
      return {};
    });

    const { container } = render(
      <StudentHomework student={{ id: 's1', nickname: 'An' }} apiClient={apiClient} onError={vi.fn()} />
    );

    await screen.findByText('Bài tập Hình học phẳng');
    fireEvent.click(screen.getByRole('button', { name: /Làm bài/i }));

    await screen.findByText(/Cho tam giác ABC vuông tại A/);

    // 1. Full-screen workspace + stationary right sidebar rendered
    expect(container.querySelector('.shw-fullscreen-workspace')).toBeTruthy();
    const sidebar = screen.getByRole('complementary', { name: /Bảng theo dõi và chuyển câu hỏi/i });
    expect(sidebar).toBeInTheDocument();

    // 2. Geometry diagram rendered ONLY ONCE (no duplicate .geometry-diagram in question 1)
    const q1Card = container.querySelector('#shw-question-1');
    expect(q1Card.querySelectorAll('.geometry-diagram')).toHaveLength(1);

    // 3. Clicking question 2 button in right sidebar jumps/scrolls to question 2
    const q2NavBtn = screen.getByRole('button', { name: 'Câu 2: Chưa làm' });
    fireEvent.click(q2NavBtn);
    expect(scrollSpy).toHaveBeenCalled();

    // 4. Selecting answers updates sidebar button status from 'Chưa làm' to 'Đã làm'
    fireEvent.click(screen.getByLabelText(/C\. BC/));
    fireEvent.click(screen.getByLabelText(/A\. 2 đỉnh/));
    expect(screen.getByRole('button', { name: 'Câu 1: Đã làm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 2: Đã làm' })).toBeInTheDocument();

    // 5. Submit -> displays Right/Wrong per question AND formatted completion time (1 phút 25 giây)
    fireEvent.click(screen.getByRole('button', { name: /Nộp bài/i }));
    await screen.findByText('Chấm điểm tự động hoàn tất!');

    expect(screen.getAllByText('1 phút 25 giây').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Câu 1: Đúng' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Câu 2: Sai' })).toBeInTheDocument();
    // Geometry diagram in review mode is still rendered strictly once
    expect(container.querySelector('#shw-question-1').querySelectorAll('.geometry-diagram')).toHaveLength(1);
  });
});
