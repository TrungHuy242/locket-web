// Stage 3 Exclusive Feature Sheets:
// - Dynamic 9:19.5 Lockscreen Wallpaper (for iOS Shortcuts auto-wallpaper)
// - Scheduled Locket queue viewer & date/time picker sheet
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api.js';
import { downloadBlob, fullDate, vibrate } from '../../lib/format.js';
import { Icon } from '../../lib/icons.jsx';
import { Spinner } from '../../ui/kit.jsx';
import { ui } from '../../ui/overlays.jsx';

async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try { await navigator.clipboard.writeText(text); return; } catch { /* fallback */ }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
}

function WallpaperSheet() {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [previewKey, setPreviewKey] = useState(() => Date.now());
  const [downloading, setDownloading] = useState(false);

  const loadToken = useCallback(async () => {
    try {
      const data = await api.getWallpaperToken();
      setInfo(data);
    } catch (err) {
      ui.error(err.message || 'Không lấy được liên kết hình nền');
    }
  }, []);

  useEffect(() => { loadToken(); }, [loadToken]);

  const rotate = async () => {
    if (busy) return;
    if (!await ui.confirm('Đổi liên kết bí mật mới?', 'Liên kết cũ trên iOS Shortcuts sẽ ngừng hoạt động và cần dán lại URL mới.', 'Đổi liên kết')) return;
    setBusy(true);
    try {
      const data = await api.rotateWallpaperToken();
      setInfo(data);
      setPreviewKey(Date.now());
      ui.success('Đã tạo liên kết hình nền mới');
    } catch (err) {
      ui.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadNow = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const tz = -new Date().getTimezoneOffset();
      const res = await fetch(`/api/tools/lockscreen-wallpaper?tz=${tz}&t=${Date.now()}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Không tạo được hình nền');
      const blob = await res.blob();
      downloadBlob(blob, `locket-lockscreen-${Date.now()}.jpg`);
      vibrate(12);
      ui.success('Đã lưu hình nền 9:19.5 về máy!');
    } catch (err) {
      ui.error(err.message || 'Không tải được hình nền');
    } finally {
      setDownloading(false);
    }
  };

  const tz = -new Date().getTimezoneOffset();
  const previewUrl = `/api/tools/lockscreen-wallpaper?tz=${tz}&t=${previewKey}`;
  const shortcutUrl = info?.url ? `${info.url}&tz=${tz}` : '';

  return (
    <div className="gold-sheet wallpaper-sheet">
      <div className="gold-sheet-head">
        <h2>Hình nền Màn hình khóa</h2>
        <p>Tự động ghép ảnh Locket mới nhất + chuỗi ngày của bạn theo tỉ lệ chuẩn iPhone 9:19.5</p>
      </div>

      <div className="wp-phone-mock">
        <div className="wp-clock-mock" aria-hidden="true">
          <small>Thứ Bảy</small>
          <b>09:41</b>
        </div>
        <img src={previewUrl} alt="Xem trước hình nền khóa Locket" />
      </div>

      <div className="wp-actions">
        <button type="button" className="btn btn-gold-cta" disabled={downloading} onClick={downloadNow}>
          <Icon name="download" /> {downloading ? 'Đang tạo ảnh…' : 'Tải hình nền ngay'}
        </button>
        <button type="button" className="btn btn-dark btn-sm" onClick={() => setPreviewKey(Date.now())}>
          <Icon name="refresh" /> Làm mới
        </button>
      </div>

      <div className="wp-shortcut-card">
        <b>Tự động đổi hình nền bằng iOS Shortcuts</b>
        <p>Dán đường dẫn riêng tư dưới đây vào Phím tắt (Shortcuts) trên iPhone để hình nền khóa tự cập nhật theo giờ:</p>
        <div className="wp-url-box">
          <code>{shortcutUrl || 'Đang tải liên kết…'}</code>
        </div>
        <div className="wp-url-btns">
          <button
            type="button"
            className="btn btn-gold btn-sm"
            disabled={!shortcutUrl}
            onClick={async () => { await copyToClipboard(shortcutUrl); ui.success('Đã sao chép URL cho iOS Shortcuts'); }}
          >
            <Icon name="copy" /> Sao chép URL
          </button>
          <button type="button" className="btn btn-dark btn-sm" disabled={busy} onClick={rotate}>
            <Icon name="refresh" /> Đổi mã bảo mật
          </button>
        </div>
        <ol className="wp-steps">
          <li>Mở ứng dụng <b>Phím tắt (Shortcuts)</b> trên iPhone → Tab <b>Tự động hóa</b> → <b>+</b>.</li>
          <li>Chọn <b>Thời gian trong ngày</b> (hoặc lặp mỗi 1–3 giờ) → chọn <b>Chạy ngay lập tức</b>.</li>
          <li>Thêm hành động <b>Lấy nội dung của URL</b> (Get Contents of URL) và dán URL ở trên.</li>
          <li>Thêm hành động <b>Đặt ảnh nền</b> (Set Wallpaper) → chọn Màn hình khóa &amp; tắt &ldquo;Hiển thị bản xem trước&rdquo;.</li>
        </ol>
      </div>
    </div>
  );
}

export function openWallpaperSheet() {
  ui.sheet(() => <WallpaperSheet />, { full: true, className: 'sheet-dark-elevated' });
}

function ScheduledQueueSheet() {
  const [jobs, setJobs] = useState(null);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.listScheduled();
      setJobs(res?.jobs || []);
    } catch (err) {
      ui.error(err.message || 'Không tải được hàng đợi hẹn giờ');
      setJobs([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const cancel = async (job) => {
    if (!await ui.confirm('Hủy lịch hẹn giờ này?', 'Ảnh đang chờ sẽ bị xóa khỏi hàng đợi.', 'Hủy lịch')) return;
    setBusyId(job.id);
    try {
      await api.cancelScheduled(job.id);
      setJobs((prev) => (prev || []).filter((x) => x.id !== job.id));
      ui.success('Đã hủy Locket hẹn giờ');
    } catch (err) {
      ui.error(err.message);
    } finally {
      setBusyId('');
    }
  };

  const badgeOf = (status) => {
    if (status === 'sent') return { cls: 'sent', text: 'Đã đăng' };
    if (status === 'failed') return { cls: 'failed', text: 'Lỗi' };
    return { cls: 'pending', text: 'Đang chờ' };
  };

  return (
    <div className="gold-sheet sched-sheet">
      <div className="gold-sheet-head">
        <h2>Locket hẹn giờ</h2>
        <p>Máy chủ sẽ tự động đăng khoảnh khắc của bạn lên Locket đúng thời điểm đã chọn.</p>
      </div>

      {!jobs ? (
        <div className="empty" style={{ padding: '36px 0' }}><Spinner /></div>
      ) : !jobs.length ? (
        <div className="blocked-empty">
          <span className="blocked-empty-ic"><Icon name="clockSchedule" /></span>
          <b>Chưa có Locket hẹn giờ nào</b>
          <small>Chụp ảnh ở màn hình Máy ảnh rồi bấm nút &ldquo;Hẹn giờ&rdquo; ở góc trên để lên lịch gửi tự động.</small>
        </div>
      ) : (
        <div className="sched-list">
          {jobs.map((j) => {
            const b = badgeOf(j.status);
            return (
              <div key={j.id} className="sched-row">
                <div className="sched-thumb">
                  {j.imageUrl ? <img src={j.imageUrl} alt="" /> : <Icon name="camera" />}
                </div>
                <div className="sched-info">
                  <div className="sched-top">
                    <span className={`sched-badge ${b.cls}`}>{b.text}</span>
                    <small>{fullDate(j.sendAt)}</small>
                  </div>
                  <b>{j.caption || '(Không có chú thích)'}</b>
                  {j.error ? <small className="sched-err">{j.error}</small> : null}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Xóa lịch"
                  disabled={busyId === j.id}
                  onClick={() => cancel(j)}
                >
                  <Icon name="trash" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function openScheduledSheet() {
  ui.sheet(() => <ScheduledQueueSheet />, { full: true, className: 'sheet-dark-elevated' });
}

function toLocalInputValue(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function SchedulePickerBody({ onConfirm, onClose }) {
  const defaultMs = Date.now() + 30 * 60 * 1000;
  const [val, setVal] = useState(() => toLocalInputValue(defaultMs));
  const [busy, setBusy] = useState(false);

  const pickOffset = (mins) => setVal(toLocalInputValue(Date.now() + mins * 60 * 1000));
  const pickHour = (hour, tomorrow = false) => {
    const d = new Date();
    if (tomorrow || d.getHours() >= hour) d.setDate(d.getDate() + 1);
    d.setHours(hour, 0, 0, 0);
    setVal(toLocalInputValue(d.getTime()));
  };

  const submit = async (e) => {
    e.preventDefault();
    const ts = new Date(val).getTime();
    if (!Number.isFinite(ts) || ts <= Date.now() + 15_000) {
      ui.warning('Hãy chọn thời điểm trong tương lai (ít nhất sau 1 phút)');
      return;
    }
    setBusy(true);
    try {
      await onConfirm(ts);
      onClose?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gold-sheet sched-picker">
      <div className="gold-sheet-head">
        <h2>Hẹn giờ gửi Locket</h2>
        <p>Chọn thời điểm tự động đăng ảnh này lên Locket kể cả khi bạn đóng trình duyệt.</p>
      </div>
      <div className="sched-quick-row">
        <button type="button" className="cap-pill-btn" onClick={() => pickOffset(15)}>+15 phút</button>
        <button type="button" className="cap-pill-btn" onClick={() => pickOffset(60)}>+1 giờ</button>
        <button type="button" className="cap-pill-btn" onClick={() => pickHour(20, false)}>20:00 tối</button>
        <button type="button" className="cap-pill-btn" onClick={() => pickHour(8, true)}>08:00 sáng mai</button>
      </div>
      <form className="fb-form" onSubmit={submit}>
        <label className="fb-field">
          <span>Ngày và giờ đăng</span>
          <input type="datetime-local" value={val} min={toLocalInputValue(Date.now() + 60_000)} onChange={(e) => setVal(e.target.value)} required />
        </label>
        <button type="submit" className="btn btn-gold-cta" disabled={busy}>
          <Icon name="clockSchedule" /> {busy ? 'Đang lên lịch…' : 'Xác nhận hẹn giờ'}
        </button>
      </form>
    </div>
  );
}

export function openSchedulePickerSheet(onConfirm) {
  const ctl = ui.sheet(
    () => <SchedulePickerBody onConfirm={onConfirm} onClose={() => ctl.close()} />,
    { className: 'sheet-dark-elevated' },
  );
  return ctl;
}
