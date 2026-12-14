import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { MessageCircle, Send } from 'lucide-react';

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

export default function AssignmentDiscussionBox({
  assignmentId,
  studentId = '', // required when role === 'teacher'
  studentName = '',
  role = 'student', // 'teacher' | 'student'
  apiClient,
  onError,
}) {
  const isTeacher = role === 'teacher';
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);

  async function loadThread() {
    if (!assignmentId || (isTeacher && !studentId)) return;
    setLoading(true);
    try {
      const qs = isTeacher ? `?studentId=${encodeURIComponent(studentId)}` : '';
      const res = await apiClient(`/assignments/${assignmentId}/discussion${qs}`);
      setMessages(res?.items || []);
    } catch {
      // Keep UI graceful if offline or mocked without discussion endpoint
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadThread();
  }, [assignmentId, studentId]);

  async function handleSend(e) {
    if (e) e.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    try {
      await apiClient(`/assignments/${assignmentId}/discussion`, {
        method: 'POST',
        body: JSON.stringify({
          ...(isTeacher ? { studentId } : {}),
          content: content.trim(),
        }),
      });
      setContent('');
      toast.success(isTeacher ? 'Đã gửi nhận xét bài tập cho học sinh!' : 'Đã gửi câu hỏi bài tập tới giáo viên!');
      await loadThread();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      style={{
        border: '1px solid #bfdbfe',
        borderRadius: 14,
        padding: 14,
        background: '#f8fbff',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        marginTop: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#1e3a8a', fontSize: '0.92rem' }}>
          <MessageCircle size={16} />
          {isTeacher
            ? `Nhận xét & Giải đáp bài tập 1-1 với ${studentName || 'học sinh'}`
            : 'Nhận xét của Giáo viên & Hỏi bài trên bài tập này'}
        </strong>
        <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
          {messages.length > 0 ? `${messages.length} trao đổi` : 'Trao đổi trực tiếp'}
        </span>
      </div>

      {messages.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
          {messages.map(msg => (
            <div
              key={msg.id}
              style={{
                padding: '8px 12px',
                borderRadius: 10,
                background: msg.senderRole === 'teacher' ? '#dbeafe' : '#ffffff',
                border: '1px solid #cbd5e1',
                fontSize: '0.87rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <strong style={{ color: msg.senderRole === 'teacher' ? '#1d4ed8' : '#0f172a' }}>
                  {msg.senderName} ({msg.senderRole === 'teacher' ? 'Giáo viên' : 'Học sinh'})
                </strong>
                <small style={{ color: '#64748b' }}>{formatDateTime(msg.createdAt)}</small>
              </div>
              <div style={{ color: '#0f172a', whiteSpace: 'pre-line' }}>{msg.content}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && messages.length === 0 && (
        <small style={{ color: '#64748b' }}>
          {isTeacher
            ? 'Gửi lời khen, chữa lỗi sai hoặc giải đáp thắc mắc riêng cho học sinh về bài tập này.'
            : 'Em có câu hỏi nào chưa rõ trong bài tập này? Hãy nhắn trực tiếp cho cô/thầy tại đây nhé!'}
        </small>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          placeholder={
            isTeacher
              ? `Nhập nhận xét / chữa bài gửi cho ${studentName || 'học sinh'}...`
              : 'Nhập câu hỏi về bài tập gửi Giáo viên...'
          }
          value={content}
          onChange={e => setContent(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          style={{
            flex: 1,
            padding: '8px 12px',
            borderRadius: 9,
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            fontSize: '0.88rem',
          }}
        />
        <button
          type="button"
          className="primary-button"
          disabled={sending || !content.trim()}
          onClick={handleSend}
        >
          <Send size={14} /> {isTeacher ? 'Gửi nhận xét' : 'Gửi câu hỏi'}
        </button>
      </div>
    </div>
  );
}
