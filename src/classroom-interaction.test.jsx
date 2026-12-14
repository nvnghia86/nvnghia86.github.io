import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from './i18n';
import LiveSessionInteractionPanel from './LiveSessionInteractionPanel';
import ClassFeedPanel from './ClassFeedPanel';
import AssignmentDiscussionBox from './AssignmentDiscussionBox';
import NotificationBell from './NotificationBell';

describe('Online Classroom Interaction: Live Session Room, Polls, Q&A, Class Feed, Homework Feedback & Notification Bell', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('vi');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('allows student to check in online, raise hand, vote on live poll, and post a question in LiveSessionInteractionPanel', async () => {
    const calls = [];
    let state = {
      session: {
        id: 'sess-live-1',
        classId: 'c1',
        className: 'Lớp 5A',
        sessionNumber: 2,
        title: 'Số thập phân & Phép cộng',
        status: 'in_progress',
        meetingUrl: 'https://meet.jit.si/Quizzz-5A-Buoi2',
        liveBoardNote: 'Chú ý đặt dấu phẩy thẳng cột!',
      },
      onlineCount: 0,
      onlineStudents: [],
      messages: [],
      hands: [],
      myHand: null,
      polls: [
        {
          id: 'poll-1',
          question: 'Các em đã hiểu quy tắc đặt tính chưa?',
          options: ['Đã hiểu rõ', 'Cần thêm ví dụ'],
          isActive: true,
          showResults: true,
          totalVotes: 0,
          voteCounts: [0, 0],
          myVote: null,
          correctOption: null,
        },
      ],
    };

    const mockApi = vi.fn(async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null;
      calls.push({ path, method: options.method || 'GET', body });

      if (path === '/class-sessions/sess-live-1/live') return state;
      if (path === '/student/sessions/sess-live-1/join-live') {
        state = { ...state, onlineCount: 1 };
        return state;
      }
      if (path === '/class-sessions/sess-live-1/hands') {
        state = {
          ...state,
          myHand: { studentId: 's1', status: 'raised', note: body.note },
          hands: [{ studentId: 's1', nickname: 'Bảo Châu', status: 'raised', note: body.note }],
        };
        return state;
      }
      if (path === '/class-sessions/sess-live-1/polls/poll-1/vote') {
        state = {
          ...state,
          polls: [
            {
              ...state.polls[0],
              totalVotes: 1,
              voteCounts: [1, 0],
              myVote: body.optionIndex,
            },
          ],
        };
        return state;
      }
      if (path === '/class-sessions/sess-live-1/messages' && options.method === 'POST') {
        const msg = {
          id: 'm-1',
          senderRole: 'student',
          senderName: 'Bảo Châu',
          kind: body.kind,
          content: body.content,
          isPinned: false,
          isResolved: false,
          createdAt: '2026-12-12T10:00:00Z',
        };
        state = { ...state, messages: [msg] };
        return msg;
      }
      return {};
    });

    render(
      <LiveSessionInteractionPanel
        sessionId="sess-live-1"
        role="student"
        api={mockApi}
        onError={() => {}}
      />
    );

    expect(await screen.findByText('Chú ý đặt dấu phẩy thẳng cột!')).toBeTruthy();

    // Online check-in
    fireEvent.click(screen.getByRole('button', { name: /Điểm danh vào buổi học online/i }));
    expect(await screen.findByText(/1 HS đã vào lớp online/i)).toBeTruthy();

    // Raise hand
    fireEvent.change(screen.getByPlaceholderText(/Ghi chú ngắn khi giơ tay/i), {
      target: { value: 'Em xin làm bài 2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Giơ tay phát biểu/i }));
    expect(await screen.findByRole('button', { name: /Hạ tay xuống/i })).toBeTruthy();

    // Vote on live poll
    fireEvent.click(screen.getByText('Đã hiểu rõ'));
    expect(await screen.findByText('Em chọn')).toBeTruthy();

    // Ask a question in live Q&A
    fireEvent.change(screen.getByLabelText('Loại tin nhắn buổi học'), { target: { value: 'question' } });
    fireEvent.change(screen.getByPlaceholderText(/Nhập câu hỏi em chưa rõ/i), {
      target: { value: 'Thưa thầy số nguyên cộng số thập phân làm thế nào ạ?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi/i }));

    expect(await screen.findByText('Thưa thầy số nguyên cộng số thập phân làm thế nào ạ?')).toBeTruthy();
    expect(screen.getByText(/Câu hỏi cần giải đáp/i)).toBeTruthy();
  });

  it('supports Class Feed announcements & comments, 1-on-1 Homework Discussion, and NotificationBell navigation', async () => {
    let posts = [
      {
        id: 'post-1',
        classId: 'c1',
        authorRole: 'teacher',
        authorName: 'Thầy Hoàng',
        title: 'Lịch học bù tối thứ Sáu',
        content: 'Lớp mình học lúc 19h30 trên phòng trực tuyến nhé!',
        isPinned: true,
        createdAt: '2026-12-12T08:00:00Z',
        comments: [],
      },
    ];
    let hwThread = [
      {
        id: 'ac-1',
        assignmentId: 'hw-1',
        studentId: 's1',
        senderRole: 'teacher',
        senderName: 'Thầy Hoàng',
        content: 'Bài làm của em đạt 10/10 rất đáng khen!',
        createdAt: '2026-12-12T09:00:00Z',
      },
    ];

    const navigatedTo = [];
    const mockApi = vi.fn(async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null;
      if (path === '/classes/c1/feed' && (!options.method || options.method === 'GET')) {
        return { items: posts };
      }
      if (path === '/classes/c1/feed/post-1/comments' && options.method === 'POST') {
        const c = {
          id: 'c-1',
          announcementId: 'post-1',
          authorRole: 'student',
          authorName: 'Bảo Châu',
          content: body.content,
          createdAt: '2026-12-12T08:30:00Z',
        };
        posts = [{ ...posts[0], comments: [c] }];
        return c;
      }
      if (path.startsWith('/assignments/hw-1/discussion') && (!options.method || options.method === 'GET')) {
        return { items: hwThread };
      }
      if (path === '/assignments/hw-1/discussion' && options.method === 'POST') {
        const nextMsg = {
          id: 'ac-2',
          assignmentId: 'hw-1',
          studentId: 's1',
          senderRole: 'student',
          senderName: 'Bảo Châu',
          content: body.content,
          createdAt: '2026-12-12T09:10:00Z',
        };
        hwThread = [...hwThread, nextMsg];
        return nextMsg;
      }
      if (path === '/notifications') {
        return {
          items: [
            {
              id: 'n-1',
              type: 'live_session_started',
              title: '🟢 Đang học trực tuyến: Lớp 5A',
              message: 'Vào lớp ngay!',
              data: { classId: 'c1', classSessionId: 'sess-live-1' },
              readAt: null,
              createdAt: '2026-12-12T09:00:00Z',
            },
          ],
        };
      }
      if (path === '/notifications/read') return { ok: true };
      return {};
    });

    render(
      <div>
        <NotificationBell
          api={mockApi}
          student={{ id: 's1', nickname: 'Bảo Châu' }}
          onNavigate={to => navigatedTo.push(to)}
        />
        <ClassFeedPanel classId="c1" className="Lớp 5A" role="student" api={mockApi} onError={() => {}} />
        <AssignmentDiscussionBox assignmentId="hw-1" role="student" apiClient={mockApi} onError={() => {}} />
      </div>
    );

    // Verify Class Feed & student comment
    expect(await screen.findByText('Lịch học bù tối thứ Sáu')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Viết phản hồi / bình luận...'), {
      target: { value: 'Dạ vâng em nhớ rồi ạ!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Phản hồi/i }));
    expect(await screen.findByText('Dạ vâng em nhớ rồi ạ!')).toBeTruthy();

    // Verify 1-on-1 Homework Discussion
    expect(screen.getByText('Bài làm của em đạt 10/10 rất đáng khen!')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/Nhập câu hỏi về bài tập/i), {
      target: { value: 'Em cảm ơn thầy nhiều ạ!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));
    expect(await screen.findByText('Em cảm ơn thầy nhiều ạ!')).toBeTruthy();

    // Verify Notification Bell unread badge & click navigation
    const bellBtn = await screen.findByRole('button', { name: /Thông báo \(1 chưa đọc\)/i });
    fireEvent.click(bellBtn);
    fireEvent.click(await screen.findByText('🟢 Đang học trực tuyến: Lớp 5A'));
    await waitFor(() => {
      expect(navigatedTo).toContain('/student/classes?sessionId=sess-live-1');
    });
  });
});
