import React, { useState } from 'react';
import { Film, Headphones, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';

export function attendanceLabel(status) {
  switch (status) {
    case 'present':
      return 'Có mặt';
    case 'late':
      return 'Đi muộn';
    case 'excused':
      return 'Vắng có phép';
    case 'absent':
      return 'Vắng không phép';
    default:
      return 'Chưa điểm danh';
  }
}

export function attendanceBadgeClass(status) {
  switch (status) {
    case 'present':
      return 'green';
    case 'late':
      return 'amber';
    case 'excused':
      return 'blue';
    case 'absent':
      return 'red';
    default:
      return '';
  }
}

function getEmbedVideoUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  const ytWatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/i);
  if (ytWatch?.[1]) return `https://www.youtube.com/embed/${ytWatch[1]}`;
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo?.[1]) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return null;
}

export function CoursewareMediaGallery({ materials = [], editable = false, onRemove }) {
  const [zoomImage, setZoomImage] = useState(null);

  if (!Array.isArray(materials) || materials.length === 0) {
    return <p className="muted-copy" style={{ margin: 0 }}>Chưa có tài liệu đính kèm cho buổi học này.</p>;
  }

  return (
    <>
      <div className="cw-media-grid">
        {materials.map((item, index) => {
          const type = item.type || 'image';
          const embedUrl = type === 'video' ? getEmbedVideoUrl(item.url) : null;
          return (
            <article className="cw-media-card" key={item.id || `${type}-${index}`}>
              <div className={`cw-media-preview ${type === 'audio' ? 'audio-mode' : ''}`}>
                {type === 'image' && (
                  <img
                    src={item.url}
                    alt={item.title || `Hình ảnh ${index + 1}`}
                    onClick={() => setZoomImage(item)}
                  />
                )}
                {type === 'video' && (
                  embedUrl ? (
                    <iframe
                      src={embedUrl}
                      title={item.title || `Video ${index + 1}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video controls preload="metadata" src={item.url} />
                  )
                )}
                {type === 'audio' && (
                  <audio controls preload="metadata" src={item.url} />
                )}
              </div>
              <div className="cw-media-caption">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span className={`cw-badge ${type === 'image' ? 'blue' : type === 'video' ? 'purple' : 'amber'}`}>
                    {type === 'image' && <><ImageIcon size={13} /> Ảnh</>}
                    {type === 'video' && <><Film size={13} /> Video</>}
                    {type === 'audio' && <><Headphones size={13} /> Audio</>}
                  </span>
                  {editable && onRemove && (
                    <button
                      type="button"
                      className="cw-icon-btn danger"
                      onClick={() => onRemove(index)}
                      aria-label={`Xóa tài liệu ${item.title || index + 1}`}
                    >
                      <Trash2 size={14} /> Xóa
                    </button>
                  )}
                </div>
                <strong>{item.title || `Tài liệu ${index + 1}`}</strong>
                {item.description && <small>{item.description}</small>}
              </div>
            </article>
          );
        })}
      </div>

      {zoomImage && (
        <div className="cw-modal-backdrop" onClick={() => setZoomImage(null)}>
          <div
            className="cw-modal narrow"
            style={{ width: 'min(920px, 96vw)', background: '#0f172a', color: '#fff' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="cw-modal-header" style={{ background: '#0f172a', borderColor: '#1e293b', color: '#fff' }}>
              <h2 style={{ color: '#fff' }}>{zoomImage.title || 'Xem hình ảnh'}</h2>
              <button type="button" className="secondary-button" onClick={() => setZoomImage(null)}>Đóng</button>
            </div>
            <div className="cw-modal-body" style={{ alignItems: 'center' }}>
              <img
                src={zoomImage.url}
                alt={zoomImage.title || 'Hình ảnh buổi học'}
                style={{ maxWidth: '100%', maxHeight: '72dvh', objectFit: 'contain', borderRadius: 10 }}
              />
              {zoomImage.description && <p style={{ margin: 0, color: '#cbd5e1' }}>{zoomImage.description}</p>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function CoursewareMaterialInput({ onAdd, onError }) {
  const [type, setType] = useState('image');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [uploading, setUploading] = useState(false);

  function handleAdd() {
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      onError?.('Hãy nhập đường dẫn (URL) hoặc tải tệp lên cho tài liệu.');
      return;
    }
    onAdd({
      type,
      title: title.trim() || (type === 'image' ? 'Hình minh họa' : type === 'video' ? 'Video bài giảng' : 'File nghe Audio'),
      url: trimmedUrl,
      description: description.trim(),
    });
    setTitle('');
    setUrl('');
    setDescription('');
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const maxBytes = 5 * 1024 * 1024; // 5MB safe inline data URL limit
    if (file.size > maxBytes) {
      onError?.('Tệp tải trực tiếp tối đa 5MB. Với video/audio dung lượng lớn, hãy dán link URL (YouTube, Google Drive, CDN...).');
      event.target.value = '';
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setUrl(String(reader.result || ''));
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      setUploading(false);
    };
    reader.onerror = () => {
      setUploading(false);
      onError?.('Không thể đọc tệp đã chọn.');
    };
    reader.readAsDataURL(file);
  }

  const acceptMime = type === 'image' ? 'image/*' : type === 'video' ? 'video/*' : 'audio/*';

  return (
    <div className="cw-qpicker-box" style={{ background: '#ffffff' }}>
      <div className="cw-filter-bar">
        <label>
          Loại tài liệu
          <select value={type} onChange={e => setType(e.target.value)} aria-label="Loại tài liệu">
            <option value="image">Hình ảnh (Image)</option>
            <option value="video">Video / YouTube</option>
            <option value="audio">Âm thanh (Audio)</option>
          </select>
        </label>
        <label>
          Tiêu đề tài liệu
          <input
            placeholder="VD: Slide từ vựng Unit 1"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
        </label>
        <label style={{ gridColumn: 'span 2' }}>
          Đường dẫn URL (hoặc tải tệp bên dưới)
          <input
            placeholder={
              type === 'video'
                ? 'https://www.youtube.com/watch?v=... hoặc link .mp4'
                : type === 'audio'
                ? 'https://.../audio.mp3'
                : 'https://.../image.png'
            }
            value={url}
            onChange={e => setUrl(e.target.value)}
          />
        </label>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', flex: 1 }}>
          <input
            style={{ flex: 1, minWidth: 200, padding: '8px 10px', borderRadius: 9, border: '1px solid #cbd5e1' }}
            placeholder="Ghi chú / hướng dẫn xem tài liệu (tuỳ chọn)"
            value={description}
            onChange={e => setDescription(e.target.value)}
          />
          <label className="secondary-button" style={{ cursor: 'pointer', margin: 0 }}>
            <Upload size={15} /> {uploading ? 'Đang tải...' : 'Chọn tệp từ máy (≤5MB)'}
            <input type="file" accept={acceptMime} style={{ display: 'none' }} onChange={handleFileChange} />
          </label>
        </div>
        <button type="button" className="primary-button" onClick={handleAdd} disabled={uploading}>
          <Plus size={16} /> Thêm tài liệu vào buổi
        </button>
      </div>
    </div>
  );
}
