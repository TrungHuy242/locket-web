// Locket Gold Perks Sheet (1886), 36-Icon Picker without label clutter (1853/1834),
// Crossfading 3D Phone-Card Camera Theme Carousel with real user photos (1723/1740/1781/1800/1817),
// and User Feedback / Gold Request sheet. Zero cheap OS emojis — pure vector/3D graphics!
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../../api.js';
import { APP_ICONS, getAppIconDataUrl, syncDocumentAppIcon } from '../../lib/appIcons.js';
import { CAMERA_THEMES, formatEditionDate } from '../../lib/cameraThemes.js';
import { thumb, vibrate } from '../../lib/format.js';
import { Icon } from '../../lib/icons.jsx';
import { getSettings, setSetting, useSettings } from '../../lib/settings.js';
import { useApp } from '../../store.js';
import { ui } from '../../ui/overlays.jsx';

export function useHasGold() {
  const isGold = useApp((s) => !!(s.user?.gold?.active || s.user?.badge === 'locket_gold'));
  const isAdmin = useApp((s) => !!s.isAdmin);
  return isGold || isAdmin;
}

export function formatVnMemberSince(user) {
  const raw = user?.gold?.grantedAt || user?.createdAt;
  let d = null;
  if (typeof raw === 'number' && raw > 0) {
    d = new Date(raw > 1e12 ? raw : raw * 1000);
  } else if (typeof raw === 'string' && raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }
  if (!d) {
    const yr = user?.gold?.since || new Date().getFullYear();
    return `Thành viên kể từ năm ${yr}`;
  }
  return `Thành viên kể từ ngày ${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

const FEEDBACK_CONFIG = {
  gold_request: {
    title: 'Mở khóa Locket Gold VIP',
    subtitle: 'Gửi lời nhắn tới Quản trị viên để kích hoạt huy hiệu Locket Gold, mở khóa 36 biểu tượng & chủ đề máy ảnh.',
    subjectPlaceholder: 'Ví dụ: Cho mình xin nâng cấp Locket Gold nhé!',
    bodyPlaceholder: 'Nhập lời nhắn của bạn gửi tới chủ trang web…',
    submitLabel: 'Gửi yêu cầu mở khóa Gold',
    defaultSubject: 'Yêu cầu mở khóa Locket Gold VIP',
    successToast: 'Đã gửi yêu cầu Locket Gold tới Quản trị viên!',
  },
  bug: {
    title: 'Báo cáo sự cố',
    subtitle: 'Mô tả lỗi bạn gặp phải để Quản trị viên kiểm tra và khắc phục nhanh nhất.',
    subjectPlaceholder: 'Tóm tắt lỗi (ví dụ: Không bật được camera trước)',
    bodyPlaceholder: 'Bạn đang thao tác ở màn hình nào và lỗi hiển thị ra sao?…',
    submitLabel: 'Gửi báo cáo sự cố',
    defaultSubject: 'Báo cáo sự cố từ người dùng',
    successToast: 'Cảm ơn bạn! Báo cáo sự cố đã gửi tới Quản trị viên.',
  },
  suggestion: {
    title: 'Gửi đề xuất',
    subtitle: 'Ý kiến đóng góp của bạn sẽ được chuyển trực tiếp tới hộp thư của Quản trị viên.',
    subjectPlaceholder: 'Tiêu đề góp ý ngắn gọn…',
    bodyPlaceholder: 'Chia sẻ đề xuất cải thiện giao diện hoặc trải nghiệm…',
    submitLabel: 'Gửi đề xuất',
    defaultSubject: 'Đề xuất cải tiến ứng dụng',
    successToast: 'Đã gửi đề xuất tới Quản trị viên!',
  },
  feature: {
    title: 'Yêu cầu một tính năng',
    subtitle: 'Bạn muốn Locket có thêm tính năng hay chủ đề mới nào? Hãy chia sẻ ngay!',
    subjectPlaceholder: 'Tên tính năng bạn mong muốn…',
    bodyPlaceholder: 'Mô tả chi tiết tính năng bạn muốn thêm…',
    submitLabel: 'Gửi yêu cầu tính năng',
    defaultSubject: 'Yêu cầu tính năng mới',
    successToast: 'Đã gửi yêu cầu tính năng tới Quản trị viên!',
  },
};

export function FeedbackSheet({ category = 'suggestion', onClose }) {
  const cfg = FEEDBACK_CONFIG[category] || FEEDBACK_CONFIG.suggestion;
  const [title, setTitle] = useState(category === 'gold_request' ? cfg.defaultSubject : '');
  const [message, setMessage] = useState(
    category === 'gold_request' ? 'Chào Admin, cấp giúp tài khoản của mình quyền Locket Gold VIP nhé! Cảm ơn bạn nhiều.' : '',
  );
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!message.trim() || busy) return;
    setBusy(true);
    try {
      const st = getSettings();
      await api.submitFeedback({
        category,
        title: title.trim() || cfg.defaultSubject,
        message: message.trim(),
        meta: {
          appIcon: st.appIcon || 'classic',
          cameraTheme: st.cameraTheme || 'classic',
          platform: navigator.platform || 'web',
        },
      });
      vibrate(15);
      ui.success(cfg.successToast);
      onClose?.();
    } catch (err) {
      ui.error(err.message || 'Không gửi được phản hồi');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="gold-sheet feedback-modal">
      <div className="gold-sheet-head">
        <h2>{cfg.title}</h2>
        <p>{cfg.subtitle}</p>
      </div>
      <form onSubmit={submit} className="fb-form">
        <label className="fb-field">
          <span>Tiêu đề</span>
          <input
            type="text"
            maxLength={120}
            placeholder={cfg.subjectPlaceholder}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="fb-field">
          <span>Nội dung chi tiết</span>
          <textarea
            rows={4}
            maxLength={1500}
            required
            placeholder={cfg.bodyPlaceholder}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-gold-cta" disabled={busy || message.trim().length < 2}>
          {busy ? 'Đang gửi…' : cfg.submitLabel}
        </button>
      </form>
    </div>
  );
}

export function openFeedbackSheet(category = 'suggestion') {
  const ctl = ui.sheet(() => <FeedbackSheet category={category} onClose={() => ctl.close()} />);
  return ctl;
}

// Bespoke 3D-shaded SVG artwork for Locket Gold perks (matches screenshot 1886 1:1 — zero OS emojis!)
export function GoldHeart3D({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="gh3d" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fff9c4" />
          <stop offset="42%" stopColor="#facc15" />
          <stop offset="82%" stopColor="#ca8a04" />
          <stop offset="100%" stopColor="#78350f" />
        </radialGradient>
      </defs>
      <path
        d="M24 41.5c-.9 0-1.7-.3-2.4-.9C13.1 33.4 5.5 26.8 5.5 18.2 5.5 12 10.3 7.2 16.4 7.2c3.2 0 5.9 1.4 7.6 3.7 1.7-2.3 4.4-3.7 7.6-3.7 6.1 0 10.9 4.8 10.9 11 0 8.6-7.6 15.2-16.1 22.4-.7.6-1.5.9-2.4.9z"
        fill="url(#gh3d)"
      />
      <ellipse cx="16.5" cy="14.5" rx="4.4" ry="2.1" transform="rotate(-28 16.5 14.5)" fill="rgba(255,255,255,0.62)" />
    </svg>
  );
}

function PerkArtwork({ kind }) {
  switch (kind) {
    case 'noads':
      return (
        <svg viewBox="0 0 44 44" width="34" height="34" fill="none">
          <defs>
            <linearGradient id="pkNoAds" x1="6" y1="6" x2="38" y2="38" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ff6b6b" />
              <stop offset="0.55" stopColor="#ef233c" />
              <stop offset="1" stopColor="#9b0a1e" />
            </linearGradient>
          </defs>
          <circle cx="22" cy="22" r="16" stroke="url(#pkNoAds)" strokeWidth="5.2" />
          <path d="M11 11l22 22" stroke="url(#pkNoAds)" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M13 10.5a14 14 0 0 1 16-1" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'video':
      return (
        <svg viewBox="0 0 44 44" width="34" height="34" fill="none">
          <defs>
            <linearGradient id="pkCamBody" x1="8" y1="16" x2="30" y2="36" gradientUnits="userSpaceOnUse">
              <stop stopColor="#9ca3af" />
              <stop offset="0.5" stopColor="#4b5563" />
              <stop offset="1" stopColor="#1f2937" />
            </linearGradient>
          </defs>
          <circle cx="14.5" cy="13.5" r="5.5" fill="#6b7280" stroke="#d1d5db" strokeWidth="1.5" />
          <circle cx="25.5" cy="12.5" r="6.2" fill="#6b7280" stroke="#d1d5db" strokeWidth="1.5" />
          <circle cx="14.5" cy="13.5" r="2" fill="#1f2937" />
          <circle cx="25.5" cy="12.5" r="2.2" fill="#1f2937" />
          <rect x="8" y="18.5" width="21" height="15" rx="4" fill="url(#pkCamBody)" stroke="#9ca3af" strokeWidth="1" />
          <path d="M29 22.5l8-4v15l-8-4v-7z" fill="#6b7280" stroke="#d1d5db" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="14" cy="24" r="1.6" fill="#ef4444" />
        </svg>
      );
    case 'views':
      return (
        <svg viewBox="0 0 44 44" width="34" height="34" fill="none">
          <ellipse cx="14.5" cy="22" rx="7.5" ry="10.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <ellipse cx="29.5" cy="22" rx="7.5" ry="10.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
          <ellipse cx="12.8" cy="22.5" rx="3.8" ry="5.2" fill="#1e293b" />
          <ellipse cx="27.8" cy="22.5" rx="3.8" ry="5.2" fill="#1e293b" />
          <circle cx="11.6" cy="20.2" r="1.5" fill="#ffffff" />
          <circle cx="26.6" cy="20.2" r="1.5" fill="#ffffff" />
        </svg>
      );
    case 'roll':
      return (
        <svg viewBox="0 0 44 44" width="34" height="34" fill="none">
          <rect x="6" y="8" width="32" height="28" rx="5.5" fill="#d97706" stroke="#fbbf24" strokeWidth="2" />
          <rect x="9.5" y="11.5" width="25" height="21" rx="3" fill="#38bdf8" />
          <circle cx="28" cy="17" r="3" fill="#fde047" />
          <path d="M9.5 29l7.5-7.5 5.5 5 5-4 7 6.5v3.5h-25V29z" fill="#22c55e" />
          <path d="M9.5 32.5l6.5-5 5.5 5h-12z" fill="#15803d" />
        </svg>
      );
    case 'friends':
      return (
        <svg viewBox="0 0 44 44" width="34" height="34" fill="none">
          <path d="M22 4.5c2.2 4.2 7.5 6.8 8.8 12.8 1-1.5 1.8-3.4 1.6-5.6 3.5 3.4 5.6 8.2 5.1 13.4-.8 8-7.4 14.4-15.5 14.4S7.3 33.1 6.5 25.1c-.5-4.8 1.5-9.5 4.8-12.8-.2 2 .5 3.8 1.6 5.2 1.3-5.8 6.8-8.8 9.1-13z" fill="#f97316" />
          <path d="M22 36.5c-.6 0-1.1-.2-1.6-.6-5.5-4.6-10.4-8.9-10.4-14.4 0-4 3.1-7.1 7-7.1 2.1 0 3.8.9 5 2.4 1.2-1.5 2.9-2.4 5-2.4 3.9 0 7 3.1 7 7.1 0 5.5-4.9 9.8-10.4 14.4-.5.4-1 .6-1.6.6z" fill="#ef4444" stroke="#fde047" strokeWidth="1.4" />
          <ellipse cx="17.5" cy="19" rx="2.6" ry="1.3" transform="rotate(-25 17.5 19)" fill="rgba(255,255,255,0.55)" />
        </svg>
      );
    default:
      return <GoldHeart3D size={32} />;
  }
}

const GOLD_PERKS = [
  { kind: 'noads', title: 'Không có quảng cáo!', desc: 'Không bao giờ nhìn thấy một quảng cáo nào nữa' },
  { kind: 'video', title: 'Video Lockets', badge: 'Truy cập sớm!', desc: 'Ghi lại các video clip ngắn!' },
  { kind: 'views', title: 'Lượt xem Locket', desc: 'Xem những người đã mở Locket của bạn' },
  { kind: 'roll', title: 'Tải lên từ cuộn camera', desc: 'Chia sẻ các kỷ niệm từ thư viện của bạn' },
  { kind: 'friends', title: 'Thêm bạn bè tùy ý', badge: 'Truy cập sớm!', desc: 'Thêm bao nhiêu bạn bè tùy ý!' },
  { kind: 'icons', title: 'Biểu tượng ứng dụng tùy chỉnh', desc: 'Trang trí Màn hình chính của bạn', openIcons: true },
];

export function LocketGoldSheet({ reasonText = '', onClose }) {
  const user = useApp((s) => s.user);
  const hasGold = useHasGold();
  const memberSince = formatVnMemberSince(user);

  const manageSub = () => {
    ui.actionSheet({
      title: hasGold ? `Locket Gold • ${memberSince}` : 'Gói đăng ký Locket Gold',
      actions: hasGold
        ? [
          { label: 'Đổi biểu tượng ứng dụng', value: 'icons' },
          { label: 'Đổi chủ đề máy ảnh', value: 'themes' },
          { label: 'Gửi đề xuất cho Quản trị viên', value: 'suggest' },
        ]
        : [
          { label: 'Yêu cầu cấp Locket Gold VIP', value: 'request' },
        ],
    }).then((val) => {
      if (!val) return;
      onClose?.();
      if (val === 'icons') openAppIconSheet();
      else if (val === 'themes') openCameraThemeSheet();
      else if (val === 'suggest') openFeedbackSheet('suggestion');
      else if (val === 'request') openFeedbackSheet('gold_request');
    });
  };

  return (
    <div className="locket-gold-modal">
      <button type="button" className="lgm-close pressable" aria-label="Đóng" onClick={onClose}>
        <Icon name="closeSm" />
      </button>

      <div className="lgm-hero">
        <div className="lgm-glass-tile">
          <GoldHeart3D size={38} />
        </div>
        <h2>Locket Gold</h2>
        <p className="lgm-since">
          {hasGold ? memberSince : 'Mở khóa trọn bộ đặc quyền Locket Gold VIP'}
        </p>
        {reasonText ? <p className="gold-reason-note">{reasonText}</p> : null}
      </div>

      <div className="lgm-cards">
        {GOLD_PERKS.map((p) => {
          const clickable = p.openIcons && hasGold;
          const Tag = clickable ? 'button' : 'div';
          return (
            <Tag
              key={p.title}
              type={clickable ? 'button' : undefined}
              className={`lgm-card ${clickable ? 'pressable' : ''}`}
              onClick={clickable ? () => { onClose?.(); openAppIconSheet(); } : undefined}
            >
              <span className="lgm-card-art"><PerkArtwork kind={p.kind} /></span>
              <span className="lgm-card-body">
                <span className="lgm-card-title-row">
                  <b>{p.title}</b>
                  {p.badge ? <i className="lgm-early-pill">{p.badge}</i> : null}
                </span>
                <small>{p.desc}</small>
              </span>
            </Tag>
          );
        })}
      </div>

      <div className="lgm-footer">
        {hasGold ? (
          <button
            type="button"
            className="lgm-cta pressable"
            onClick={() => { onClose?.(); openFeedbackSheet('feature'); }}
          >
            Yêu cầu một tính năng
          </button>
        ) : (
          <button
            type="button"
            className="lgm-cta pressable"
            onClick={() => { onClose?.(); openFeedbackSheet('gold_request'); }}
          >
            Mở khóa Locket Gold VIP
          </button>
        )}
        <button type="button" className="lgm-manage-link pressable" onClick={manageSub}>
          Quản lý Gói đăng ký
        </button>
      </div>
    </div>
  );
}

export function openLocketGoldSheet(reasonText = '') {
  const ctl = ui.sheet(
    () => <LocketGoldSheet reasonText={reasonText} onClose={() => ctl.close()} />,
    {
      full: true,
      className: 'sheet-gold-obsidian',
      hideGrab: true,
    },
  );
  return ctl;
}

export function AppIconSheet({ onClose }) {
  const settings = useSettings();
  const hasGold = useHasGold();
  const activeId = hasGold ? (settings.appIcon || 'classic') : 'classic';

  const previews = useMemo(
    () => APP_ICONS.map((ic) => ({ ...ic, url: getAppIconDataUrl(ic.id, 168) })),
    [],
  );

  const pick = (ic) => {
    if (!hasGold && !ic.free) {
      onClose?.();
      openLocketGoldSheet(`Biểu tượng "${ic.name}" thuộc gói Locket Gold. Hãy gửi yêu cầu để mở khóa ngay!`);
      return;
    }
    vibrate(12);
    setSetting('appIcon', ic.id);
    syncDocumentAppIcon(ic.id, hasGold);
    ui.success(`Đã đổi biểu tượng sang "${ic.name}"`, 1500);
  };

  return (
    <div className="gold-sheet app-icon-sheet">
      <div className="gold-sheet-head">
        <h2>Biểu tượng ứng dụng</h2>
        <p>Chọn một biểu tượng ứng dụng tùy chỉnh cho Màn hình chính của bạn</p>
      </div>
      <div className="app-icon-grid" role="radiogroup" aria-label="Biểu tượng ứng dụng">
        {previews.map((ic) => {
          const selected = activeId === ic.id;
          const locked = !hasGold && !ic.free;
          return (
            <button
              key={ic.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={ic.name}
              className={`app-icon-cell pressable ${selected ? 'on' : ''}`}
              onClick={() => pick(ic)}
            >
              <span className="app-icon-squircle">
                <img src={ic.url} alt="" loading="lazy" />
                {locked ? <i className="app-icon-lock"><Icon name="lockFill" /></i> : null}
              </span>
              <span className={`app-icon-radio ${selected ? 'on' : ''}`} aria-hidden="true">
                {selected ? <Icon name="check" /> : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function openAppIconSheet() {
  const ctl = ui.sheet(() => <AppIconSheet onClose={() => ctl.close()} />, { full: true, className: 'sheet-dark-elevated' });
  return ctl;
}

// Artistic fallback portrait data URI when a brand-new user has 0 moments yet
const SAMPLE_PORTRAITS = [
  'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6d365"/><stop offset="1" stop-color="#fda085"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><circle cx="120" cy="96" r="42" fill="#3b2621"/><path d="M56 240c8-52 40-78 64-78s56 26 64 78z" fill="#291b18"/><circle cx="182" cy="54" r="18" fill="rgba(255,255,255,0.35)"/></svg>'),
  'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a18cd1"/><stop offset="1" stop-color="#fbc2eb"/></linearGradient></defs><rect width="240" height="240" fill="url(#g2)"/><circle cx="120" cy="98" r="40" fill="#2f2235"/><path d="M58 240c8-50 38-76 62-76s54 26 62 76z" fill="#231829"/></svg>'),
];

function ThemeViewfinderContent({ theme, photos, editionDate }) {
  const p0 = photos[0] || SAMPLE_PORTRAITS[0];
  const p1 = photos[1] || p0;
  const p2 = photos[2] || p0;
  const p3 = photos[3] || p1;

  if (theme.frameStyle === 'berry') {
    // Matches screenshot 1781: Cream 2x2 print + pink line camera + italic serif LOCKET EDITION + date + pink heart polaroid
    return (
      <div className="ctp-print berry-print">
        <span className="ctp-sticker berry-cam" aria-hidden="true">
          <svg viewBox="0 0 32 28" width="24" height="21" fill="none" stroke="#ff6ba9" strokeWidth="2">
            <rect x="3" y="7" width="26" height="18" rx="4" fill="#fff0f6" />
            <path d="M10 7l2-3.5h8L22 7" />
            <circle cx="16" cy="16" r="4.5" />
          </svg>
        </span>
        <div className="ctp-print-grid">
          <img src={p0} alt="" />
          <img src={p1} alt="" />
          <img src={p2} alt="" />
          <img src={p3} alt="" />
        </div>
        <span className="ctp-sticker berry-spark" aria-hidden="true">✦</span>
        <div className="ctp-berry-caption">
          <i>LOCKET EDITION</i>
          <small>{editionDate}</small>
        </div>
        <span className="ctp-sticker berry-polaroid" aria-hidden="true">
          <svg viewBox="0 0 28 30" width="22" height="24">
            <rect x="2" y="2" width="24" height="26" rx="3" fill="#fff" stroke="#f9a8d4" strokeWidth="1.5" />
            <rect x="5" y="5" width="18" height="15" rx="1.5" fill="#fce7f3" />
            <path d="M14 17c-3-2.5-5-4.3-5-6.4 0-1.6 1.2-2.7 2.7-2.7.9 0 1.7.4 2.3 1.1.6-.7 1.4-1.1 2.3-1.1 1.5 0 2.7 1.1 2.7 2.7 0 2.1-2 3.9-5 6.4z" fill="#ec4899" />
          </svg>
        </span>
      </div>
    );
  }

  if (theme.frameStyle === 'coquette') {
    // Matches screenshot 1740: Cream 2x2 print + pink ribbon bow at top center + cute brown teddy bears + pink hearts
    return (
      <div className="ctp-print coquette-print">
        <span className="ctp-sticker coq-bow" aria-hidden="true">
          <svg viewBox="0 0 44 28" width="32" height="20" fill="none">
            <path d="M22 13C15 5 5 6 6 13c1 6 10 5 16 0zm0 0c7-8 17-7 16 0-1 6-10 5-16 0z" fill="#f9a8d4" stroke="#db2777" strokeWidth="1.6" />
            <path d="M20 14l-5 11M24 14l5 11" stroke="#db2777" strokeWidth="2" strokeLinecap="round" />
            <circle cx="22" cy="13" r="2.6" fill="#ec4899" />
          </svg>
        </span>
        <span className="ctp-sticker coq-bear-tr" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22">
            <circle cx="7" cy="8" r="4" fill="#a16237" />
            <circle cx="21" cy="8" r="4" fill="#a16237" />
            <circle cx="14" cy="15" r="8.5" fill="#b87343" />
            <ellipse cx="14" cy="17" rx="3.8" ry="2.8" fill="#f5deb3" />
            <circle cx="11" cy="13.5" r="1.2" fill="#27160c" />
            <circle cx="17" cy="13.5" r="1.2" fill="#27160c" />
            <circle cx="14" cy="16" r="1.3" fill="#27160c" />
          </svg>
        </span>
        <div className="ctp-print-grid">
          <img src={p0} alt="" />
          <img src={p1} alt="" />
          <img src={p2} alt="" />
          <img src={p3} alt="" />
        </div>
        <span className="ctp-sticker coq-bear-bl" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22">
            <circle cx="7" cy="8" r="4" fill="#a16237" />
            <circle cx="21" cy="8" r="4" fill="#a16237" />
            <circle cx="14" cy="15" r="8.5" fill="#b87343" />
            <ellipse cx="14" cy="17" rx="3.8" ry="2.8" fill="#f5deb3" />
            <circle cx="11" cy="13.5" r="1.2" fill="#27160c" />
            <circle cx="17" cy="13.5" r="1.2" fill="#27160c" />
          </svg>
        </span>
        <span className="ctp-sticker coq-hearts" aria-hidden="true">
          <svg viewBox="0 0 28 22" width="21" height="17">
            <path d="M9 17c-4-3.2-7-5.7-7-8.8A3.8 3.8 0 0 1 5.8 4.4c1.3 0 2.4.6 3.2 1.6.8-1 1.9-1.6 3.2-1.6A3.8 3.8 0 0 1 16 8.2c0 3.1-3 5.6-7 8.8z" fill="#f472b6" />
            <path d="M21 19c-2.6-2.1-4.5-3.7-4.5-5.7a2.5 2.5 0 0 1 2.5-2.5c.8 0 1.5.4 2 1 .5-.6 1.2-1 2-1a2.5 2.5 0 0 1 2.5 2.5c0 2-1.9 3.6-4.5 5.7z" fill="#fb7185" />
          </svg>
        </span>
      </div>
    );
  }

  if (theme.frameStyle === 'film35') {
    return (
      <div className="ctp-print film35-print">
        <div className="ctp-film-rail left" aria-hidden="true">
          <i /><i /><i /><i /><i /><i />
        </div>
        <div className="ctp-film-frame">
          <img src={p0} alt="" />
          <span className="ctp-film-stamp">&apos;{String(new Date().getFullYear()).slice(-2)} {editionDate.slice(3, 5)} {editionDate.slice(0, 2)}</span>
        </div>
        <div className="ctp-film-rail right" aria-hidden="true">
          <i /><i /><i /><i /><i /><i />
        </div>
      </div>
    );
  }

  if (theme.frameStyle === 'polaroid') {
    return (
      <div className="ctp-print polaroid-print">
        <div className="ctp-polaroid-photo">
          <img src={p0} alt="" />
        </div>
        <div className="ctp-polaroid-foot">
          <i>{editionDate}</i>
          <small>LOCKET</small>
        </div>
      </div>
    );
  }

  // Classic / Sand / Olive / Sage (1723, 1800, 1817): Full-bleed rounded 1:1 user photo inside phone card
  return <img className="ctp-full-photo" src={p0} alt="" />;
}

export function CameraThemeSheet({ onClose, setSheetStyle }) {
  const settings = useSettings();
  const hasGold = useHasGold();
  const moments = useApp((s) => s.moments);
  const user = useApp((s) => s.user);
  const currentId = hasGold ? (settings.cameraTheme || 'classic') : 'classic';
  const [selectedIdx, setSelectedIdx] = useState(() => Math.max(0, CAMERA_THEMES.findIndex((t) => t.id === currentId)));
  const scrollerRef = useRef(null);
  const editionDate = useMemo(() => formatEditionDate(), []);

  const userPhotos = useMemo(() => {
    const urls = [];
    for (const m of moments || []) {
      const src = m?.image || m?.thumbnailUrl || m?.imageUrl;
      if (src) urls.push(thumb(src, 360));
      if (urls.length >= 4) break;
    }
    if (!urls.length && user?.avatar) urls.push(thumb(user.avatar, 360));
    return urls;
  }, [moments, user?.avatar]);

  const focused = CAMERA_THEMES[selectedIdx] || CAMERA_THEMES[0];

  // Crossfade the entire Bottom Sheet background to match the centered phone card!
  useEffect(() => {
    setSheetStyle?.({
      background: focused.sheetBg,
      transition: 'background 0.42s cubic-bezier(0.22, 1, 0.36, 1), transform 0.36s cubic-bezier(0.32, 0.72, 0, 1)',
    });
  }, [focused.sheetBg, setSheetStyle]);

  // Center initial active card on mount
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const card = el.children[selectedIdx];
    if (card) {
      el.scrollLeft = card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScroll = (e) => {
    const el = e.currentTarget;
    const center = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, idx) => {
      const c = child.offsetLeft + child.offsetWidth / 2;
      const d = Math.abs(c - center);
      if (d < bestDist) { bestDist = d; best = idx; }
    });
    if (best !== selectedIdx) setSelectedIdx(best);
  };

  const focusCard = (idx) => {
    setSelectedIdx(idx);
    const el = scrollerRef.current;
    const card = el?.children[idx];
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const handleSaveTheme = () => {
    if (!hasGold && !focused.free) {
      onClose?.();
      openLocketGoldSheet(`Chủ đề "${focused.name}" thuộc gói Locket Gold VIP. Gửi yêu cầu để mở khóa ngay!`);
      return;
    }
    vibrate(14);
    setSetting('cameraTheme', focused.id);
    ui.success(`Đã lưu chủ đề "${focused.name}"`, 1600);
    onClose?.();
  };

  const isLocked = !hasGold && !focused.free;

  return (
    <div className="cam-theme-sheet-v2">
      <div className="cts-head">
        <h2>Chủ đề máy ảnh</h2>
        <p>Trang trí máy ảnh bằng cách chọn một chủ đề</p>
      </div>

      <div
        ref={scrollerRef}
        className="cts-carousel"
        role="listbox"
        aria-label="Chủ đề máy ảnh"
        onScroll={onScroll}
      >
        {CAMERA_THEMES.map((t, idx) => {
          const isFocused = selectedIdx === idx;
          const locked = !hasGold && !t.free;
          return (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={isFocused}
              aria-label={t.name}
              className={`cts-phone pressable ${isFocused ? 'focused' : ''}`}
              style={{ background: t.cardGrad }}
              onClick={() => focusCard(idx)}
            >
              <div className="cts-dynamic-island" />
              <div className="cts-phone-top">
                <span className="cts-circle" />
                <span className="cts-friends-bar" />
                <span className="cts-circle" />
              </div>

              <div className="cts-phone-vf">
                <ThemeViewfinderContent theme={t} photos={userPhotos} editionDate={editionDate} />
              </div>

              <div className="cts-phone-controls">
                <span className="cts-side-dot" />
                <span
                  className="cts-shutter-ring"
                  style={{
                    boxShadow: `inset 0 0 0 3.5px ${t.shutterRing}${t.shutterGlow ? `, ${t.shutterGlow}` : ''}`,
                  }}
                />
                <span className="cts-side-dot" />
              </div>

              {locked ? <span className="cts-lock-pill"><Icon name="lockFill" /> Gold</span> : null}
            </button>
          );
        })}
      </div>

      <div className="cts-footer">
        <div className="cts-theme-name">{focused.name}</div>
        <button type="button" className="cts-save-btn pressable" onClick={handleSaveTheme}>
          {isLocked ? 'Mở khóa Locket Gold' : 'Lưu'}
        </button>
      </div>
    </div>
  );
}

export function openCameraThemeSheet() {
  const ctl = ui.sheet(
    ({ setSheetStyle }) => <CameraThemeSheet onClose={() => ctl.close()} setSheetStyle={setSheetStyle} />,
    { full: true, className: 'sheet-cam-themes' },
  );
  return ctl;
}
