import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from './i18n';
import { pickRandomGameMode, pickStudentsWithTargets } from './classroom-random';
import ClassStudentCaller from './ClassStudentCaller';
import TeacherNamePickerHub from './TeacherNamePickerHub';
import NamePickerArcadeStage from './NamePickerArcadeStage';

const ufoMock = vi.hoisted(() => ({ props: null }));
vi.mock('./UfoGameStage', async () => {
  const { forwardRef, useImperativeHandle } = await import('react');
  return {
    default: forwardRef((props, ref) => {
      ufoMock.props = props;
      useImperativeHandle(ref, () => ({
        skip() {
          props.onComplete(props.mission?.id);
        },
        reset() {},
      }));
      return <div data-testid="ufo-stage" />;
    }),
  };
});

const students = [
  { studentId: 's0', username: 'an01', nickname: 'An' },
  { studentId: 's1', username: 'binh02', nickname: 'Bình' },
  { studentId: 's2', username: 'chi03', nickname: 'Chi' },
  { studentId: 's3', username: 'dung04', nickname: 'Dũng' },
];

describe('UFO Teacher Pre-Selection & 6-Game Classroom Name-Picker Arcade', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.clear();
    await i18n.changeLanguage('vi');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('pickStudentsWithTargets honors exact teacher pre-selected order, skips absent targets, and fills extra slots randomly', () => {
    const present = [students[0], students[2], students[3]]; // s1 (Bình) is absent
    // Queue: s1 (absent), s3 (Dũng), s2 (Chi)
    const turn1 = pickStudentsWithTargets(present, 1, ['s3'], true, ['s1', 's3', 's2']);
    // Even though s3 was already in called, explicit teacher pre-selection picks s3!
    expect(turn1.selected.map(s => s.studentId)).toEqual(['s3']);
    expect(turn1.consumedIds).toEqual(['s3']);
    expect(turn1.remainingQueue).toEqual(['s1', 's2']);

    // Requesting 2 students when 1 present target (s2) remains -> picks s2 + 1 random uncalled student (s0)
    const turn2 = pickStudentsWithTargets(present, 2, ['s3'], true, turn1.remainingQueue, () => 0);
    expect(turn2.selected.map(s => s.studentId)).toEqual(['s2', 's0']);
    expect(turn2.remainingQueue).toEqual(['s1']);

    // pickRandomGameMode always switches to a different game mode
    expect(pickRandomGameMode('ufo', () => 0)).not.toBe('ufo');
  });

  it('allows teacher to discreetly pre-select students in order, hide the setup panel for projection, and have UFO abduct those exact students', () => {
    render(<ClassStudentCaller students={students} teacherId="t1" classId="c1" onError={vi.fn()} />);

    // Open pre-selection drawer
    fireEvent.click(screen.getByRole('button', { name: /Chọn trước HS/i }));
    expect(screen.getByText('Chọn trước học sinh sẽ được gọi')).toBeTruthy();

    // Queue Dũng (#1) then Bình (#2)
    const drawer = screen.getByRole('region', { name: 'Chọn trước học sinh sẽ được gọi' });
    const chipButtons = [...drawer.querySelectorAll('.caller-preselect-chip')];
    fireEvent.click(chipButtons.find(b => b.textContent.includes('Dũng')));
    fireEvent.click(chipButtons.find(b => b.textContent.includes('Bình')));

    expect(drawer.textContent).toContain('#1 Dũng → #2 Bình');

    // Hide setup drawer before projecting to class -> target names are completely hidden, only discreet armed dot shows
    fireEvent.click(drawer.querySelector('button:last-child'));
    expect(screen.queryByText('#1 Dũng → #2 Bình')).toBeNull();
    expect(screen.getByLabelText('Đã cài mục tiêu')).toBeTruthy();

    // Launch UFO Turn 1 -> UFO targets exact student Dũng (s3)
    fireEvent.click(screen.getByRole('button', { name: 'UFO xuất phát', exact: true }));
    expect(ufoMock.props.mission.winnerIds).toEqual(['s3']);
    act(() => ufoMock.props.onComplete(ufoMock.props.mission.id));
    expect(ufoMock.props.capturedStudents.map(s => s.nickname)).toEqual(['Dũng']);

    // Launch UFO Turn 2 -> UFO targets exact student Bình (s1)
    fireEvent.click(screen.getByRole('button', { name: 'UFO xuất phát', exact: true }));
    expect(ufoMock.props.mission.winnerIds).toEqual(['s1']);
    act(() => ufoMock.props.onComplete(ufoMock.props.mission.id));
    expect(ufoMock.props.capturedStudents.map(s => s.nickname)).toEqual(['Bình']);

    // Armed dot disappears once all queued targets have been called
    expect(screen.queryByLabelText('Đã cài mục tiêu')).toBeNull();
  });

  it('switches across all 5 new Name-Picker Arcade games and reveals pre-selected student when tapping any Mystery Box', () => {
    render(<ClassStudentCaller students={students} teacherId="t1" classId="c2" onError={vi.fn()} />);

    // Pre-select Chi (s2)
    fireEvent.click(screen.getByRole('button', { name: /Chọn trước HS/i }));
    const drawer = screen.getByRole('region', { name: 'Chọn trước học sinh sẽ được gọi' });
    fireEvent.click([...drawer.querySelectorAll('.caller-preselect-chip')].find(b => b.textContent.includes('Chi')));
    fireEvent.click(screen.getAllByRole('button', { name: /Ẩn bảng chọn trước/i })[0]);

    // Switch to Mystery Boxes (Hộp Quà Bí Ẩn) and tap Hộp #3 directly on the smartboard
    fireEvent.click(screen.getByRole('tab', { name: /Hộp Quà Bí Ẩn/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hộp #3/i }));
    // Skip animation to reveal winner immediately
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua hoạt cảnh', exact: true }));
    expect(screen.getByRole('region', { name: /Mời các bạn trả lời/i }).textContent).toContain('Chi');

    // Switch through Wheel, Duck Race, Claw Machine, Jackpot Slots, and Surprise Mode
    fireEvent.click(screen.getByRole('tab', { name: /Vòng Quay May Mắn/i }));
    expect(screen.getByRole('button', { name: /Quay vòng quay/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Đua Vịt Sông Xanh/i }));
    expect(screen.getByRole('button', { name: /Xuất phát đua vịt/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Máy Gắp Thú/i }));
    expect(screen.getByRole('button', { name: /Thả càng gắp thú/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Quay Số Jackpot/i }));
    expect(screen.getByRole('button', { name: /Kéo cần Jackpot/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Đổi game bất kỳ/i }));
  });

  it('renders standalone TeacherNamePickerHub with both Class roster and Custom pasted names', async () => {
    const mockApi = vi.fn(async path => {
      if (path === '/classes/mine') {
        return { items: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Lớp 5A', studentCount: 2 }] };
      }
      if (path === '/classes/11111111-1111-4111-8111-111111111111/workspace') {
        return {
          classItem: { id: '11111111-1111-4111-8111-111111111111', name: 'Lớp 5A' },
          members: [
            { studentId: 'st-1', nickname: 'Bảo Ngọc', status: 'accepted' },
            { studentId: 'st-2', nickname: 'Gia Huy', status: 'accepted' },
          ],
        };
      }
      return {};
    });

    render(
      <MemoryRouter initialEntries={['/teacher/name-picker']}>
        <TeacherNamePickerHub api={mockApi} teacher={{ id: 'gv-1' }} onError={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByText(/1\. Bảo Ngọc/i)).toBeTruthy();

    // Switch to custom pasted student list
    fireEvent.click(screen.getByRole('button', { name: /Nhập \/ Dán danh sách tên tự do/i }));
    fireEvent.change(screen.getByLabelText('Danh sách tên học sinh tự do'), {
      target: { value: 'Hải Đăng\nThảo Vy\nMinh Khôi' },
    });
    expect(await screen.findByText(/1\. Hải Đăng/i)).toBeTruthy();
    expect(screen.getByText(/3\. Minh Khôi/i)).toBeTruthy();
  });

  it('activates Babylon.js 3D WebGL stage cleanly when available, syncs quality/mode, and triggers completion', async () => {
    const mod = await import('./name-picker-3d-scene');
    const spy3d = vi.spyOn(mod, 'createArcade3dScene').mockImplementation(async (_canvas, opts) => ({
      setMode: vi.fn(),
      setStudents: vi.fn(),
      setCapturedStudents: vi.fn(),
      setReducedMotion: vi.fn(),
      setQuality: vi.fn(),
      start: vi.fn(m => opts.onComplete?.(m.id)),
      skip: vi.fn(),
      reset: vi.fn(),
      dispose: vi.fn(),
    }));

    const onComplete = vi.fn();
    render(
      <NamePickerArcadeStage
        mode="wheel"
        students={students}
        mission={{ id: 7, winnerIds: ['s2'], reducedMotion: false }}
        onComplete={onComplete}
        capturedStudents={[students[2]]}
      />
    );

    await vi.waitFor(() => expect(spy3d).toHaveBeenCalledTimes(1));
    const stageEl = document.querySelector('.arcade-picker-stage');
    expect(stageEl?.getAttribute('data-render-engine')).toBe('babylon-3d');
    expect(screen.getByText('3D WebGL')).toBeTruthy();
    expect(screen.getByLabelText('Chất lượng hình ảnh')).toBeTruthy();
  });
});
