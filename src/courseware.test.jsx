import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import i18n from './i18n';
import SyllabusManagement from './SyllabusManagement';
import { TeacherClassWorkspace } from './TeacherClasses';
import StudentClassesPortal from './StudentClassesPortal';

describe('Courseware, Syllabus, Class Teaching, Attendance & Student Learned Sessions UI', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('vi');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders Program -> Module -> Level hierarchy, multi-level syllabus, media & dependent question picker', async () => {
    const calls = [];
    const mockApi = vi.fn(async (path, options = {}) => {
      calls.push({ path, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });

      if (path === '/courseware/tree') {
        return {
          programs: [
            {
              id: 'p1',
              name: 'Cambridge Primary',
              code: 'CAM',
              modules: [
                {
                  id: 'm1',
                  programId: 'p1',
                  name: 'Module Starters',
                  levels: [
                    { id: 'l1', moduleId: 'm1', name: 'Level A1.1', syllabusCount: 1 },
                    { id: 'l2', moduleId: 'm1', name: 'Level A1.2', syllabusCount: 1 },
                  ],
                },
              ],
            },
          ],
          flatLevels: [
            { id: 'l1', name: 'Level A1.1', moduleId: 'm1', moduleName: 'Module Starters', programId: 'p1', programName: 'Cambridge Primary', pathLabel: 'Cambridge Primary › Module Starters › Level A1.1' },
            { id: 'l2', name: 'Level A1.2', moduleId: 'm1', moduleName: 'Module Starters', programId: 'p1', programName: 'Cambridge Primary', pathLabel: 'Cambridge Primary › Module Starters › Level A1.2' },
          ],
        };
      }

      if (path === '/syllabi') {
        return {
          items: [
            {
              id: 'syl-1',
              title: 'Giáo trình Starters Core',
              subject: 'Tiếng Anh',
              grade: 'Lớp 3',
              sessionCount: 1,
              materialCount: 2,
              questionCount: 1,
              levelIds: ['l1', 'l2'],
              levels: [
                { levelId: 'l1', pathLabel: 'Cambridge Primary › Module Starters › Level A1.1' },
                { levelId: 'l2', pathLabel: 'Cambridge Primary › Module Starters › Level A1.2' },
              ],
            },
          ],
        };
      }

      if (path === '/syllabi/syl-1' && (!options.method || options.method === 'GET')) {
        return {
          id: 'syl-1',
          title: 'Giáo trình Starters Core',
          subject: 'Tiếng Anh',
          grade: 'Lớp 3',
          levelIds: ['l1', 'l2'],
          levels: [
            { levelId: 'l1', pathLabel: 'Cambridge Primary › Module Starters › Level A1.1' },
            { levelId: 'l2', pathLabel: 'Cambridge Primary › Module Starters › Level A1.2' },
          ],
          sessions: [],
        };
      }

      if (path.startsWith('/courseware/question-bank')) {
        const isMath = path.includes('To%C3%A1n');
        return {
          items: isMath
            ? [{ id: 'qm-1', question: '25 + 15 = ?', subject: 'Toán học', grade: 'Lớp 2', level: 'Dễ', type: 'multiple-choice', lessonTitle: 'Phép cộng' }]
            : [{ id: 'qe-1', question: 'A dog can ___', subject: 'Tiếng Anh', grade: 'Lớp 3', level: 'Dễ', type: 'multiple-choice', lessonTitle: 'Unit 1: Animals' }],
          facets: {
            subjects: [{ value: 'Tiếng Anh', count: 1 }, { value: 'Toán học', count: 1 }],
            grades: isMath ? [{ value: 'Lớp 2', count: 1 }] : [{ value: 'Lớp 3', count: 1 }],
            lessons: isMath ? [{ id: 'm2-1', title: 'Phép cộng', count: 1 }] : [{ id: 'en3-u1', title: 'Unit 1: Animals', count: 1 }],
            types: [{ value: 'multiple-choice', count: 1 }],
            levels: [{ value: 'Dễ', count: 1 }],
          },
        };
      }

      if (path === '/syllabi/syl-1/sessions' && options.method === 'POST') {
        const body = JSON.parse(options.body);
        return {
          id: 'syl-1',
          title: 'Giáo trình Starters Core',
          subject: 'Tiếng Anh',
          grade: 'Lớp 3',
          levelIds: ['l1', 'l2'],
          levels: [],
          sessions: [
            {
              id: 'ss-new',
              sessionNumber: 1,
              title: body.title,
              materials: body.materials,
              questionIds: body.questionIds,
              questionCount: body.questionIds.length,
              questions: [],
            },
          ],
        };
      }

      return {};
    });

    render(
      <MemoryRouter>
        <SyllabusManagement api={mockApi} onError={() => {}} />
      </MemoryRouter>
    );

    expect(await screen.findByText('Cambridge Primary')).toBeTruthy();
    expect(screen.getByText('Giáo trình Starters Core')).toBeTruthy();
    expect(screen.getByText('Cambridge Primary › Module Starters › Level A1.1')).toBeTruthy();
    expect(screen.getByText('Cambridge Primary › Module Starters › Level A1.2')).toBeTruthy();

    // Open Syllabus Detail & Author new Session
    fireEvent.click(screen.getByRole('button', { name: /Soạn buổi học/i }));
    const newSessionBtn = await screen.findByRole('button', { name: /Soạn buổi học mới/i });
    fireEvent.click(newSessionBtn);

    expect(await screen.findByText(/Soạn buổi học mới cho giáo trình/i)).toBeTruthy();

    // Change dependent subject filter to Toán học -> resets grade and fetches Math questions
    const subjectSelect = screen.getByLabelText('Lọc môn học kho câu hỏi');
    fireEvent.change(subjectSelect, { target: { value: 'Toán học' } });

    expect(await screen.findByText('25 + 15 = ?')).toBeTruthy();
    fireEvent.click(screen.getByText('25 + 15 = ?'));
    expect(screen.getByText(/Đã chọn cho buổi học \(1 câu\)/i)).toBeTruthy();

    // Add Audio material
    fireEvent.change(screen.getByLabelText('Loại tài liệu'), { target: { value: 'audio' } });
    fireEvent.change(screen.getByPlaceholderText('https://.../audio.mp3'), {
      target: { value: 'https://example.com/lesson1.mp3' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Thêm tài liệu vào buổi/i }));

    // Fill session title and save
    fireEvent.change(screen.getByPlaceholderText(/Unit 1 - Animals/i), {
      target: { value: 'Buổi 1: Ôn tập tổng hợp' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu buổi học vào giáo trình/i }));

    await waitFor(() => {
      const postCall = calls.find(c => c.path === '/syllabi/syl-1/sessions' && c.method === 'POST');
      expect(postCall).toBeTruthy();
      expect(postCall.body.materials.length).toBe(1);
      expect(postCall.body.materials[0].type).toBe('audio');
      expect(postCall.body.questionIds).toEqual(['qm-1']);
    });
  });

  it('supports multi-syllabus class teaching, session attendance, auto-homework on finish, and student session stats', async () => {
    const calls = [];
    const mockApi = vi.fn(async (path, options = {}) => {
      calls.push({ path, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });

      if (path === '/classes/c1/workspace') {
        return {
          classItem: { id: 'c1', name: 'Lớp 3A', grade: 'Lớp 3', isActive: true, inviteCode: 'ABC123' },
          members: [
            { studentId: 's1', nickname: 'Minh Khôi', username: 'hs_khoi', status: 'accepted' },
            { studentId: 's2', nickname: 'Ngọc Linh', username: 'hs_linh', status: 'accepted' },
          ],
          assignments: [],
        };
      }

      if (path === '/classes/c1/syllabi') {
        return {
          items: [
            {
              id: 'cs-1',
              syllabusId: 'syl-1',
              syllabusTitle: 'Starters Học kỳ 1',
              subject: 'Tiếng Anh',
              grade: 'Lớp 3',
              startDate: '2026-09-01',
              endDate: '2026-11-30',
              scheduleNote: 'Thứ 3 & Thứ 5 (18:00)',
              status: 'active',
              totalSessions: 1,
              completedSessionsCount: 0,
              sessions: [
                { id: 'ss-1', sessionNumber: 1, title: 'Unit 1: Animals', materialCount: 2, questionCount: 2, taughtSession: null },
              ],
            },
            {
              id: 'cs-2',
              syllabusId: 'syl-2',
              syllabusTitle: 'Phonics Học kỳ 2',
              subject: 'Tiếng Anh',
              grade: 'Lớp 3',
              startDate: '2026-12-01',
              endDate: '2027-02-28',
              scheduleNote: 'Thứ 7 (09:00)',
              status: 'active',
              totalSessions: 1,
              completedSessionsCount: 0,
              sessions: [],
            },
          ],
        };
      }

      if (path === '/syllabi') return { items: [] };
      if (path === '/classes/c1/sessions' && (!options.method || options.method === 'GET')) return { items: [] };

      if (path === '/classes/c1/sessions' && options.method === 'POST') {
        return {
          id: 'cts-1',
          classId: 'c1',
          className: 'Lớp 3A',
          syllabusTitle: 'Starters Học kỳ 1',
          sessionNumber: 1,
          title: 'Unit 1: Animals',
          objectives: 'Nhận diện các loài vật',
          summary: 'Học từ vựng dog, cat',
          status: 'in_progress',
          taughtAt: '2026-09-05T11:00:00Z',
          homeworkDueDays: 3,
          materials: [
            { id: 'm1', type: 'image', title: 'Tranh con vật', url: 'https://example.com/dog.png' },
            { id: 'm2', type: 'audio', title: 'File nghe từ vựng', url: 'https://example.com/dog.mp3' },
          ],
          questions: [
            { id: 'q1', question: 'A dog can bark', subject: 'Tiếng Anh', grade: 'Lớp 3', level: 'Dễ' },
          ],
          roster: [
            { studentId: 's1', nickname: 'Minh Khôi', username: 'hs_khoi', status: 'present', note: '' },
            { studentId: 's2', nickname: 'Ngọc Linh', username: 'hs_linh', status: 'present', note: '' },
          ],
          homeworkAssignment: null,
        };
      }

      if (path === '/class-sessions/cts-1/finish' && options.method === 'POST') {
        return {
          id: 'cts-1',
          classId: 'c1',
          className: 'Lớp 3A',
          syllabusTitle: 'Starters Học kỳ 1',
          sessionNumber: 1,
          title: 'Unit 1: Animals',
          status: 'completed',
          taughtAt: '2026-09-05T11:00:00Z',
          endedAt: '2026-09-05T12:30:00Z',
          materials: [],
          questions: [{ id: 'q1', question: 'A dog can bark', subject: 'Tiếng Anh', grade: 'Lớp 3', level: 'Dễ' }],
          roster: [
            { studentId: 's1', nickname: 'Minh Khôi', status: 'present', note: '' },
            { studentId: 's2', nickname: 'Ngọc Linh', status: 'absent', note: '' },
          ],
          autoAssignedHomework: true,
          homeworkAssignmentId: 'hw-auto-1',
          homeworkAssignment: {
            id: 'hw-auto-1',
            title: 'Bài tập Buổi 1: Unit 1: Animals',
            questionCount: 1,
            dueAt: '2026-09-08T12:30:00Z',
            submittedStudentsCount: 0,
          },
        };
      }

      if (path.startsWith('/courseware/stats/students')) {
        return {
          classes: [{ id: 'c1', name: 'Lớp 3A', grade: 'Lớp 3' }],
          summary: {
            totalClasses: 1,
            totalStudents: 2,
            totalSessionsTaught: 1,
            totalAttendances: 1,
            averageAttendanceRate: 50,
            averageHomeworkCompletionRate: 50,
          },
          students: [
            {
              studentId: 's1',
              nickname: 'Minh Khôi',
              username: 'hs_khoi',
              classId: 'c1',
              className: 'Lớp 3A',
              totalClassSessions: 1,
              learnedSessionsCount: 1,
              presentCount: 1,
              lateCount: 0,
              excusedCount: 0,
              absentCount: 0,
              attendanceRate: 100,
              assignedHomeworkCount: 1,
              completedHomeworkCount: 1,
              averageHomeworkScore10: 9.5,
              sessions: [],
            },
          ],
        };
      }

      return {};
    });

    render(
      <MemoryRouter initialEntries={['/teacher/my-classes/c1']}>
        <Routes>
          <Route
            path="/teacher/my-classes/:classId"
            element={<TeacherClassWorkspace api={mockApi} teacher={{ id: 't1', displayName: 'Cô Mai' }} onError={() => {}} />}
          />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Lớp 3A')).toBeTruthy();

    // Open Teaching tab
    fireEvent.click(screen.getByRole('tab', { name: /Giáo trình & Dạy học/i }));
    expect(await screen.findByText('Starters Học kỳ 1')).toBeTruthy();
    expect(screen.getByText('Phonics Học kỳ 2')).toBeTruthy();

    // Pick lesson to teach
    fireEvent.click(screen.getByRole('button', { name: /Chọn bài để dạy & Điểm danh/i }));
    expect(await screen.findByText(/Điểm danh học sinh theo buổi học/i)).toBeTruthy();
    expect(screen.getByText('Tranh con vật')).toBeTruthy();
    expect(screen.getByText('File nghe từ vựng')).toBeTruthy();

    // Mark second student as Vắng không phép
    const absentButtons = screen.getAllByRole('button', { name: 'Vắng không phép' });
    fireEvent.click(absentButtons[1]);

    // Finish session & trigger auto-homework assignment
    fireEvent.click(screen.getByRole('button', { name: /Kết thúc buổi học & Giao bài tập tự động/i }));

    expect(await screen.findByText('Bài tập Buổi 1: Unit 1: Animals')).toBeTruthy();
    const finishCall = calls.find(c => c.path === '/class-sessions/cts-1/finish');
    expect(finishCall).toBeTruthy();
    expect(finishCall.body.attendance.find(a => a.studentId === 's2').status).toBe('absent');

    // Switch to Session Stats tab
    fireEvent.click(screen.getByRole('tab', { name: /Thống kê buổi học/i }));
    expect(await screen.findByText('1 / 1 buổi')).toBeTruthy();
    expect(screen.getByText('9.5/10')).toBeTruthy();
  });

  it('allows students to view learned sessions, open session materials, and launch assigned session homework', async () => {
    const mockStudentApi = vi.fn(async (path) => {
      if (path === '/student/sessions') {
        return {
          classes: [{ classId: 'c1', name: 'Lớp 3A', status: 'accepted' }],
          summary: {
            joinedClassCount: 1,
            totalSessions: 1,
            learnedSessionsCount: 1,
            presentCount: 1,
            lateCount: 0,
            absentCount: 0,
            pendingHomeworkCount: 1,
            completedHomeworkCount: 0,
          },
          items: [
            {
              id: 'cts-1',
              classId: 'c1',
              className: 'Lớp 3A',
              syllabusTitle: 'Starters Core',
              sessionNumber: 1,
              title: 'Unit 1: Pets & Farm Animals',
              summary: 'Ôn tập 6 từ vựng động vật',
              status: 'completed',
              taughtAt: '2026-09-05T11:00:00Z',
              myAttendanceStatus: 'present',
              materialCount: 2,
              materialTypes: ['image', 'audio'],
              homework: {
                assignmentId: 'hw-auto-1',
                title: 'Bài tập Buổi 1: Unit 1: Pets',
                questionCount: 2,
                submitted: false,
                isOverdue: false,
              },
            },
          ],
        };
      }

      if (path === '/student/sessions/cts-1') {
        return {
          id: 'cts-1',
          classId: 'c1',
          className: 'Lớp 3A',
          syllabusTitle: 'Starters Core',
          teacherName: 'Cô Mai Anh',
          sessionNumber: 1,
          title: 'Unit 1: Pets & Farm Animals',
          objectives: 'Nhớ từ vựng con vật',
          summary: 'Ôn tập 6 từ vựng động vật',
          status: 'completed',
          taughtAt: '2026-09-05T11:00:00Z',
          myAttendanceStatus: 'present',
          myAttendanceNote: 'Em phát biểu rất sôi nổi!',
          materials: [
            { id: 'm1', type: 'image', title: 'Bảng từ vựng Pets', url: 'https://example.com/pets.png' },
            { id: 'm2', type: 'audio', title: 'Audio luyện nghe', url: 'https://example.com/pets.mp3' },
          ],
          homework: {
            assignmentId: 'hw-auto-1',
            title: 'Bài tập Buổi 1: Unit 1: Pets',
            description: 'Hoàn thành trước buổi học tiếp theo',
            dueAt: '2026-09-10T12:00:00Z',
            questionCount: 1,
            submitted: false,
            attemptCount: 0,
            maxAttempts: 3,
            canAttempt: true,
          },
        };
      }

      if (path === '/assignments') return { items: [] };
      if (path === '/assignments/hw-auto-1') {
        return {
          assignment: {
            id: 'hw-auto-1',
            title: 'Bài tập Buổi 1: Unit 1: Pets',
            className: 'Lớp 3A',
            quizTitle: 'Quiz Buổi 1',
            dueAt: '2026-09-10T12:00:00Z',
          },
          questions: [
            {
              id: 'q1',
              question: 'Choose the animal that barks:',
              type: 'multiple-choice',
              options: ['Cat', 'Dog', 'Fish', 'Bird'],
            },
          ],
          submitted: null,
        };
      }
      return {};
    });

    render(
      <StudentClassesPortal
        student={{ id: 's1', nickname: 'Minh Khôi' }}
        api={mockStudentApi}
        onError={() => {}}
      />
    );

    expect(await screen.findByText('Unit 1: Pets & Farm Animals')).toBeTruthy();

    // Click into Session Detail
    fireEvent.click(screen.getByRole('button', { name: /Xem buổi học & Làm bài/i }));

    expect(await screen.findByText('Em phát biểu rất sôi nổi!')).toBeTruthy();
    expect(screen.getByText('Bảng từ vựng Pets')).toBeTruthy();
    expect(screen.getByText('Audio luyện nghe')).toBeTruthy();
    expect(screen.getByText('Bài tập Buổi 1: Unit 1: Pets')).toBeTruthy();

    // Launch homework directly from session detail
    fireEvent.click(screen.getByRole('button', { name: /Làm bài tập buổi học ngay/i }));
    expect(await screen.findByText('Choose the animal that barks:')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Quay lại buổi học/i })).toBeTruthy();
  });
});
