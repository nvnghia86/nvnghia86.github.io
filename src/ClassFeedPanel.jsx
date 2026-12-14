import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Megaphone, MessageSquare, Pin, RefreshCw, Send, Trash2 } from 'lucide-react';
import './courseware.css';

function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(d);
}

export default function ClassFeedPanel({ classId, className = '', role = 'student', api, disabled = false, onError }) {
  const isTeacher = role === 'teacher';
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [attachmentTitle, setAttachmentTitle] = useState('');
  const [isPinned, setIsPinned] = useState(false);

  const [commentDrafts, setCommentDrafts] = useState({});

  async function loadFeed() {
    if (!classId) return;
    setLoading(true);
    try {
      const res = await api(`/classes/${classId}/feed`);
      setPosts(res?.items || []);
    } catch (err) {
      onError?.(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFeed();
  }, [classId]);

  async function handleCreatePost(e) {
    e.preventDefault();
    if (!content.trim()) return;
    setBusy(true);
    try {
      await api(`/classes/${classId}/feed`, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim(),
          attachmentUrl: attachmentUrl.trim(),
          attachmentTitle: attachmentTitle.trim(),
          isPinned: isTeacher ? isPinned : false,
        }),
      });
      setTitle('');
      setContent('');
      setAttachmentUrl('');
      setAttachmentTitle('');
      setIsPinned(false);
      toast.success(isTeacher ? 'Đã đăng thông báo lên bảng tin lớp!' : 'Đã gửi bài trao đổi lên lớp học!');
      await loadFeed();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePin(post) {
    try {
      await api(`/classes/${classId}/feed/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPinned: !post.isPinned }),
      });
      await loadFeed();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleDeletePost(postId) {
    if (!window.confirm('Xóa bài đăng này khỏi bảng tin lớp?')) return;
    try {
      await api(`/classes/${classId}/feed/${postId}`, { method: 'DELETE' });
      await loadFeed();
    } catch (err) {
      onError?.(err.message);
    }
  }

  async function handleAddComment(e, postId) {
    e.preventDefault();
    const text = String(commentDrafts[postId] || '').trim();
    if (!text) return;
    setBusy(true);
    try {
      await api(`/classes/${classId}/feed/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      setCommentDrafts(prev => ({ ...prev, [postId]: '' }));
      await loadFeed();
    } catch (err) {
      onError?.(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cw-page">
      <div className="cw-card">
        <div className="cw-card-head">
          <div>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Megaphone size={19} /> Bảng tin & Diễn đàn lớp học {className ? `(${className})` : ''}
            </h2>
            <p className="muted-copy" style={{ margin: '4px 0 0' }}>
              Nơi giáo viên đăng thông báo, tài liệu bổ sung, dặn dò lịch học và học sinh trao đổi trực tuyến cùng cả lớp.
            </p>
          </div>
          <button type="button" className="secondary-button" onClick={loadFeed} disabled={loading}>
            <RefreshCw size={15} /> Làm mới
          </button>
        </div>

        {!disabled && (
          <form className="cw-qpicker-box" style={{ background: '#f8fafc', marginBottom: 18 }} onSubmit={handleCreatePost}>
            <input
              placeholder={isTeacher ? 'Tiêu đề thông báo (VD: Lịch ôn tập tuần này)' : 'Chủ đề câu hỏi / thảo luận (tuỳ chọn)'}
              value={title}
              onChange={e => setTitle(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#ffffff' }}
            />
            <textarea
              required
              rows={3}
              placeholder={
                isTeacher
                  ? 'Nhập thông báo, dặn dò hoặc tài liệu gửi cho cả lớp...'
                  : 'Nhập câu hỏi hoặc nội dung em muốn trao đổi với giáo viên và các bạn trong lớp...'
              }
              value={content}
              onChange={e => setContent(e.target.value)}
              style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#ffffff' }}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flex: 1 }}>
                <input
                  placeholder="Link đính kèm (tài liệu, video, phòng học...)"
                  value={attachmentUrl}
                  onChange={e => setAttachmentUrl(e.target.value)}
                  style={{ flex: 1, minWidth: 190, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff' }}
                />
                <input
                  placeholder="Tên hiển thị link (tuỳ chọn)"
                  value={attachmentTitle}
                  onChange={e => setAttachmentTitle(e.target.value)}
                  style={{ minWidth: 160, padding: '7px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff' }}
                />
                {isTeacher && (
                  <label className="cw-check-label">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={e => setIsPinned(e.target.checked)}
                    />
                    Ghim đầu bảng tin
                  </label>
                )}
              </div>
              <button type="submit" className="primary-button" disabled={busy || !content.trim()}>
                <Send size={15} /> {isTeacher ? 'Đăng thông báo lớp' : 'Gửi lên lớp học'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="muted-copy">Đang tải bảng tin lớp học...</p>
        ) : posts.length === 0 ? (
          <div className="empty">
            Bảng tin lớp chưa có bài viết nào. Hãy đăng thông báo hoặc câu hỏi đầu tiên để kết nối cả lớp!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {posts.map(post => (
              <article
                key={post.id}
                style={{
                  border: post.isPinned ? '2px solid #2563eb' : '1px solid #e2e8f0',
                  borderRadius: 16,
                  padding: 16,
                  background: post.isPinned ? '#f8fbff' : '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    <strong>{post.authorName}</strong>
                    <span className={`cw-badge ${post.authorRole === 'teacher' ? 'blue' : 'green'}`}>
                      {post.authorRole === 'teacher' ? 'Giáo viên' : 'Học sinh'}
                    </span>
                    {post.isPinned && <span className="cw-badge purple">📌 Đã ghim</span>}
                    <small style={{ color: '#64748b' }}>{formatDateTime(post.createdAt)}</small>
                  </div>

                  {isTeacher && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="cw-icon-btn"
                        onClick={() => handleTogglePin(post)}
                      >
                        <Pin size={14} /> {post.isPinned ? 'Bỏ ghim' : 'Ghim'}
                      </button>
                      <button
                        type="button"
                        className="cw-icon-btn danger"
                        onClick={() => handleDeletePost(post.id)}
                        aria-label="Xóa bài đăng"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>

                {post.title && <h3 style={{ margin: 0, fontSize: '1.08rem', color: '#0f172a' }}>{post.title}</h3>}
                <p style={{ margin: 0, whiteSpace: 'pre-line', color: '#1e293b', fontSize: '0.94rem' }}>{post.content}</p>

                {post.attachmentUrl && (
                  <div>
                    <a
                      href={post.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="secondary-button"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <ExternalLink size={14} /> {post.attachmentTitle || post.attachmentUrl}
                    </a>
                  </div>
                )}

                {/* COMMENTS SECTION */}
                <div
                  style={{
                    marginTop: 6,
                    paddingTop: 10,
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {(post.comments || []).map(c => (
                    <div
                      key={c.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: c.authorRole === 'teacher' ? '#eff6ff' : '#f8fafc',
                        fontSize: '0.87rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <strong>{c.authorName}</strong>
                        <span className={`cw-badge ${c.authorRole === 'teacher' ? 'blue' : ''}`}>
                          {c.authorRole === 'teacher' ? 'Giáo viên' : 'Học sinh'}
                        </span>
                        <small style={{ color: '#64748b' }}>{formatDateTime(c.createdAt)}</small>
                      </div>
                      <div style={{ color: '#0f172a', whiteSpace: 'pre-line' }}>{c.content}</div>
                    </div>
                  ))}

                  {!disabled && (
                    <form
                      onSubmit={e => handleAddComment(e, post.id)}
                      style={{ display: 'flex', gap: 8, marginTop: 4 }}
                    >
                      <input
                        placeholder="Viết phản hồi / bình luận..."
                        value={commentDrafts[post.id] || ''}
                        onChange={e => setCommentDrafts(prev => ({ ...prev, [post.id]: e.target.value }))}
                        style={{ flex: 1, padding: '7px 11px', borderRadius: 9, border: '1px solid #cbd5e1' }}
                      />
                      <button
                        type="submit"
                        className="secondary-button"
                        disabled={busy || !String(commentDrafts[post.id] || '').trim()}
                      >
                        <MessageSquare size={14} /> Phản hồi
                      </button>
                    </form>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
