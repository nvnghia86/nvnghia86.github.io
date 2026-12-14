import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { toast } from 'sonner';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

function formatRelativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(d);
}

function resolveNotificationTarget(item, isTeacher) {
  const data = item?.data || {};
  if (isTeacher) {
    if (data.assignmentId && data.classId) return `/teacher/assignments?classId=${encodeURIComponent(data.classId)}`;
    if (data.assignmentId) return '/teacher/assignments';
    if (data.classId) return `/teacher/my-classes/${encodeURIComponent(data.classId)}`;
    return '/teacher';
  }
  if (data.classSessionId && item.type !== 'homework_assigned' && item.type !== 'homework_feedback') {
    return `/student/classes?sessionId=${encodeURIComponent(data.classSessionId)}`;
  }
  if (data.assignmentId) {
    const fromSess = data.classSessionId ? `&fromSession=${encodeURIComponent(data.classSessionId)}` : '';
    return `/student/assignments?assignmentId=${encodeURIComponent(data.assignmentId)}${fromSess}`;
  }
  if (data.classId) return '/student/classes';
  return '/student';
}

export default function NotificationBell({ api, teacher, student, onNavigate }) {
  const ownerId = teacher?.id || student?.id || '';
  const isTeacher = Boolean(teacher?.id);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  async function loadNotifications() {
    if (!ownerId) {
      setItems([]);
      return;
    }
    try {
      const res = await api('/notifications', { silent: true });
      setItems(res?.items || []);
    } catch {}
  }

  useEffect(() => {
    loadNotifications();
  }, [ownerId]);

  // Real-time SSE notification stream
  useEffect(() => {
    if (!ownerId || typeof window === 'undefined' || typeof window.EventSource !== 'function') return undefined;
    let es;
    try {
      es = new window.EventSource(`${API_BASE}/notifications/stream`, { withCredentials: true });
      es.addEventListener('notification', ev => {
        try {
          const incoming = JSON.parse(ev.data || '{}');
          if (incoming?.id) {
            setItems(prev => [incoming, ...prev.filter(x => x.id !== incoming.id)].slice(0, 50));
            toast.info(incoming.title || 'Thông báo mới', {
              description: incoming.message || '',
            });
          }
        } catch {}
      });
    } catch {}
    return () => {
      try { es?.close(); } catch {}
    };
  }, [ownerId]);

  useEffect(() => {
    if (!open) return undefined;
    function onDocClick(ev) {
      if (wrapRef.current && !wrapRef.current.contains(ev.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  if (!ownerId) return null;

  const unreadCount = items.filter(i => !i.readAt).length;

  async function markRead(notificationId = null) {
    try {
      await api('/notifications/read', {
        method: 'POST',
        body: JSON.stringify({ id: notificationId }),
        silent: true,
      });
      const nowIso = new Date().toISOString();
      setItems(prev =>
        prev.map(i => (!notificationId || i.id === notificationId ? { ...i, readAt: i.readAt || nowIso } : i))
      );
    } catch {}
  }

  function handleItemClick(item) {
    if (!item.readAt) markRead(item.id);
    setOpen(false);
    const target = resolveNotificationTarget(item, isTeacher);
    if (onNavigate) onNavigate(target);
    else if (typeof window !== 'undefined') window.location.hash = `#${target}`;
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className="auth-button"
        aria-label={`Thông báo (${unreadCount} chưa đọc)`}
        onClick={() => setOpen(v => !v)}
        style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 6 }}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span
            style={{
              background: '#dc2626',
              color: '#ffffff',
              borderRadius: 999,
              padding: '1px 6px',
              fontSize: '0.72rem',
              fontWeight: 800,
              lineHeight: 1.3,
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Danh sách thông báo"
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: 'min(380px, 92vw)',
            maxHeight: 440,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 16,
            boxShadow: '0 18px 45px rgba(15, 23, 42, 0.18)',
            zIndex: 1200,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            color: '#0f172a',
          }}
        >
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid #e2e8f0',
              background: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <strong style={{ fontSize: '0.92rem' }}>Thông báo trực tuyến ({unreadCount} mới)</strong>
            {unreadCount > 0 && (
              <button
                type="button"
                className="text-button"
                style={{ fontSize: '0.78rem', padding: 0 }}
                onClick={() => markRead(null)}
              >
                <CheckCheck size={14} /> Đọc tất cả
              </button>
            )}
          </div>

          <div style={{ overflowY: 'auto', maxHeight: 370 }}>
            {items.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: '0.86rem' }}>
                Chưa có thông báo mới.
              </div>
            ) : (
              items.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    borderBottom: '1px solid #f1f5f9',
                    padding: '11px 14px',
                    background: item.readAt ? '#ffffff' : '#eff6ff',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 3,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: '0.86rem', color: '#0f172a' }}>{item.title}</strong>
                    <small style={{ fontSize: '0.73rem', color: '#64748b', flexShrink: 0 }}>
                      {formatRelativeTime(item.createdAt)}
                    </small>
                  </div>
                  {item.message && (
                    <span style={{ fontSize: '0.81rem', color: '#475569', lineHeight: 1.35 }}>
                      {item.message}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
