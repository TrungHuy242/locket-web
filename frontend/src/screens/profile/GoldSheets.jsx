// Locket Gold iOS Flagship Sheet:
// - Glowing User Avatar Hero with metallic 2.5px Gold ring & 4-o'clock heart badge + Gold gradient title
// - 3 Interactive Swipeable Preview Cards (Gold Ring & Badge, Live Camera Themes, iPhone Home Screen App Icons)
// - 8 Official Locket Gold Perks with cohesive rounded metallic gold vector icons
// - Shimmering Metallic Gold Pill CTA
// Plus 36-Icon Picker, Full-Screen Synchronized Camera Theme Carousel, and User Feedback / Gold Request sheet.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { api } from '../../api.js';
import { Avatar, GoldBadgeMark } from '../../components/Avatar.jsx';
import { APP_ICONS, getAppIconDataUrl, getAppIconPngBlob, syncDocumentAppIcon } from '../../lib/appIcons.js';
import { CAMERA_THEMES, formatEditionDate } from '../../lib/cameraThemes.js';
import { downloadBlob, thumb, vibrate } from '../../lib/format.js';
import { Icon } from '../../lib/icons.jsx';
import { getSettings, setSetting, useSettings } from '../../lib/settings.js';
import { appStore, useApp } from '../../store.js';
import { ui } from '../../ui/overlays.jsx';
import {
  FourPointStarSvg,
  LiveThemeFrameOverlay,
  PastelBowSvg,
  StrawberrySvg,
  ThemeSparkleField,
} from '../camera/ThemeFrameOverlay.jsx';

export function getGoldSource(user, isAdmin = false) {
  const src = user?.goldSource || user?.gold?.source || user?.gold?.goldSource || null;
  if (src === 'official' || src === 'vip' || src === 'admin') return src;
  if (user?.officialGold || user?.gold?.tier === 'native' || user?.badge === 'locket_gold') return 'official';
  if (isAdmin || user?.gold?.tier === 'owner') return 'vip';
  if (user?.isGold || user?.gold?.active) return 'admin';
  return null;
}

export function getGoldStatusLabel(source) {
  if (source === 'official') return 'Đã đồng bộ Locket Gold chính chủ';
  if (source === 'vip') return 'Đặc quyền VIP Admin';
  if (source === 'admin') return 'Đã kích hoạt bởi Admin';
  return '';
}

export function useGoldStatus() {
  const user = useApp((s) => s.user);
  const isAdmin = useApp((s) => !!s.isAdmin);
  const isGold = !!(user?.isGold || user?.gold?.active || user?.badge === 'locket_gold' || isAdmin);
  const goldSource = isGold ? getGoldSource(user, isAdmin) : null;
  return {
    isGold,
    goldSource,
    statusLabel: getGoldStatusLabel(goldSource),
  };
}

export function useHasGold() {
  return useGoldStatus().isGold;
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
  const user = useApp((s) => s.user);
  const cfg = FEEDBACK_CONFIG[category] || FEEDBACK_CONFIG.suggestion;
  const [title, setTitle] = useState(category === 'gold_request' ? cfg.defaultSubject : '');
  const [message, setMessage] = useState(
    category === 'gold_request'
      ? `Chào Admin, cấp giúp tài khoản ${user?.username ? `@${user.username}` : (user?.name || 'của mình')} quyền Locket Gold nhé! Cảm ơn bạn nhiều.`
      : '',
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
          screen: category === 'gold_request' ? 'locket_gold_sheet' : 'feedback',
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
      {category === 'gold_request' && user?.uid ? (
        <div className="fb-identity-chip">
          <span>Tài khoản gửi yêu cầu: <b>{user.username ? `@${user.username}` : (user.name || 'Bạn')}</b></span>
          <code>UID: {user.uid.slice(0, 12)}{user.uid.length > 12 ? '…' : ''}</code>
        </div>
      ) : null}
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
        <button type="submit" className="btn btn-gold-cta lgm-shimmer-btn" disabled={busy || message.trim().length < 2}>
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

// Bespoke 3D-shaded metallic gold heart emblem
export function GoldHeart3D({ size = 36 }) {
  const uid = useId();
  const gradId = `gh3d-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="34%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#FFF7C2" />
          <stop offset="40%" stopColor="#FFE07D" />
          <stop offset="76%" stopColor="#E8A838" />
          <stop offset="100%" stopColor="#A66A0C" />
        </radialGradient>
      </defs>
      <path
        d="M24 41.5c-.9 0-1.7-.3-2.4-.9C13.1 33.4 5.5 26.8 5.5 18.2 5.5 12 10.3 7.2 16.4 7.2c3.2 0 5.9 1.4 7.6 3.7 1.7-2.3 4.4-3.7 7.6-3.7 6.1 0 10.9 4.8 10.9 11 0 8.6-7.6 15.2-16.1 22.4-.7.6-1.5.9-2.4.9z"
        fill={`url(#${gradId})`}
      />
      <ellipse cx="16.5" cy="14.5" rx="4.4" ry="2.1" transform="rotate(-28 16.5 14.5)" fill="rgba(255,255,255,0.62)" />
    </svg>
  );
}

// Cohesive rounded metallic gold vector icons for the 8 official Locket Gold perks
function GoldPerkIcon({ kind }) {
  const uid = useId();
  const gid = `gpi-${kind}-${uid}`;
  const def = (
    <defs>
      <linearGradient id={gid} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFF0AD" />
        <stop offset="52%" stopColor="#F5B841" />
        <stop offset="100%" stopColor="#C98515" />
      </linearGradient>
    </defs>
  );

  switch (kind) {
    case 'badge':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <circle cx="12" cy="12" r="9.5" fill={`url(#${gid})`} />
          <path
            d="M12 16.6c-.32 0-.62-.12-.86-.34-2.25-2-4.34-3.82-4.34-6.22 0-1.8 1.38-3.18 3.12-3.18.9 0 1.68.4 2.08 1.04.4-.64 1.18-1.04 2.08-1.04 1.74 0 3.12 1.38 3.12 3.18 0 2.4-2.09 4.22-4.34 6.22-.24.22-.54.34-.86.34z"
            fill="#1A1200"
          />
        </svg>
      );
    case 'themes':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <rect x="3" y="6.5" width="18" height="13" rx="4" stroke={`url(#${gid})`} strokeWidth="2.1" />
          <path d="M8.5 6.5l1.4-2.2h4.2l1.4 2.2" stroke={`url(#${gid})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="12" cy="13" r="3.4" stroke={`url(#${gid})`} strokeWidth="2" />
          <path d="M18 3.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" fill="#FFE484" />
        </svg>
      );
    case 'icons':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2.2" fill={`url(#${gid})`} />
          <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2.2" stroke={`url(#${gid})`} strokeWidth="1.9" />
          <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2.2" stroke={`url(#${gid})`} strokeWidth="1.9" />
          <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2.2" fill={`url(#${gid})`} opacity="0.65" />
        </svg>
      );
    case 'streak':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <path
            d="M12.8 2.8c1.1 2.7 4.4 4.4 4.8 8.3.4 3.9-2.2 7.5-5.8 7.5-3.4 0-6-2.8-5.8-6.4.1-2.1 1-4.1 2.5-5.6-.1 1.2.4 2.2 1.2 2.9.6-3 2.3-4.9 3.1-6.7z"
            fill={`url(#${gid})`}
          />
          <path d="M12 18.6c-1.4 0-2.5-1.1-2.5-2.5 0-1.5 1.1-2.6 2.5-3.8 1.4 1.2 2.5 2.3 2.5 3.8 0 1.4-1.1 2.5-2.5 2.5z" fill="#1A1200" opacity="0.55" />
        </svg>
      );
    case 'video':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <rect x="2.8" y="6" width="13.4" height="12" rx="3.4" stroke={`url(#${gid})`} strokeWidth="2.1" />
          <path d="M16.2 10.2l4.8-2.6v8.8l-4.8-2.6v-3.6z" fill={`url(#${gid})`} />
          <circle cx="7.4" cy="10.4" r="1.4" fill="#FFE484" />
        </svg>
      );
    case 'roll':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <rect x="3.2" y="4.2" width="17.6" height="15.6" rx="3.6" stroke={`url(#${gid})`} strokeWidth="2" />
          <circle cx="8.6" cy="9.4" r="1.7" fill={`url(#${gid})`} />
          <path d="M4.2 16.4l4.5-4.4 3.4 3.2 2.8-2.6 4.9 4.5" stroke={`url(#${gid})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'friends':
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <circle cx="9.2" cy="8.4" r="3.4" fill={`url(#${gid})`} />
          <path d="M3.2 18.8c.4-3 2.8-5 6-5s5.6 2 6 5" stroke={`url(#${gid})`} strokeWidth="2.1" strokeLinecap="round" />
          <circle cx="16.8" cy="9.6" r="2.5" stroke={`url(#${gid})`} strokeWidth="1.9" />
          <path d="M16.8 14.4c2.1.2 3.8 1.7 4.2 4.1" stroke={`url(#${gid})`} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'noads':
    default:
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
          {def}
          <circle cx="12" cy="12" r="8.8" stroke={`url(#${gid})`} strokeWidth="2.2" />
          <path d="M6.2 6.2l11.6 11.6" stroke={`url(#${gid})`} strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
  }
}

const OFFICIAL_GOLD_PERKS = [
  { kind: 'badge', title: 'Huy hiệu Gold', desc: 'Viền ảnh đại diện vàng kim & trái tim Gold nổi bật khắp ứng dụng' },
  { kind: 'themes', title: 'Chủ đề máy ảnh', desc: 'Nhuộm nền toàn màn hình Camera & khung viền Gold Luxe, Berry, Coquette', action: 'themes' },
  { kind: 'icons', title: 'Biểu tượng ứng dụng', desc: 'Tùy biến 36 biểu tượng Locket đẳng cấp trên Màn hình chính', action: 'icons' },
  { kind: 'streak', title: 'Khôi phục chuỗi', desc: 'Giữ vững chuỗi ngày đăng khi bạn lỡ quên chụp một ngày', action: 'streak' },
  { kind: 'video', title: 'Video dài hơn', desc: 'Quay và chia sẻ video khoảnh khắc sắc nét lên tới 15 giây' },
  { kind: 'roll', title: 'Tải từ thư viện', desc: 'Đăng ảnh & video có sẵn trực tiếp từ cuộn camera của bạn' },
  { kind: 'friends', title: 'Không giới hạn bạn bè', desc: 'Kết nối thả ga với tất cả bạn bè và người thân yêu' },
  { kind: 'noads', title: 'Không quảng cáo', desc: 'Trải nghiệm Locket thuần khiết, không bao giờ bị làm phiền' },
];

// Artistic fallback portrait data URIs when user has 0 moments yet
const SAMPLE_PORTRAITS = [
  'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6d365"/><stop offset="1" stop-color="#fda085"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><circle cx="120" cy="96" r="42" fill="#3b2621"/><path d="M56 240c8-52 40-78 64-78s56 26 64 78z" fill="#291b18"/><circle cx="182" cy="54" r="18" fill="rgba(255,255,255,0.35)"/></svg>'),
  'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g2" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#a18cd1"/><stop offset="1" stop-color="#fbc2eb"/></linearGradient></defs><rect width="240" height="240" fill="url(#g2)"/><circle cx="120" cy="98" r="40" fill="#2f2235"/><path d="M58 240c8-50 38-76 62-76s54 26 62 76z" fill="#231829"/></svg>'),
];

const PREVIEW_THEME_IDS = ['gold_luxe', 'berry', 'coquette', 'midnight', 'matcha'];
const PREVIEW_ICON_IDS = ['dark_gold_3d', 'brushed_gold', 'pendant_3d', 'metal_pink', 'holo_blue', 'silk_obsidian'];

const PREVIEW_TABS = [
  { id: 'badge', label: 'Huy hiệu Gold' },
  { id: 'themes', label: 'Chủ đề Camera' },
  { id: 'icons', label: 'Biểu tượng App' },
];

export function LocketGoldSheet({ reasonText = '', onClose }) {
  const user = useApp((s) => s.user);
  const moments = useApp((s) => s.moments);
  const settings = useSettings();
  const { isGold: hasGold, goldSource, statusLabel } = useGoldStatus();
  const memberSince = formatVnMemberSince(user);

  const carouselRef = useRef(null);
  const [activeCard, setActiveCard] = useState(0);
  const [restoring, setRestoring] = useState(false);
  const [previewBadgeOn, setPreviewBadgeOn] = useState(true);
  const [previewThemeId, setPreviewThemeId] = useState(() => (
    PREVIEW_THEME_IDS.includes(settings.cameraTheme) ? settings.cameraTheme : 'gold_luxe'
  ));
  const [previewIconId, setPreviewIconId] = useState(() => (
    PREVIEW_ICON_IDS.includes(settings.appIcon) ? settings.appIcon : 'dark_gold_3d'
  ));

  const previewTheme = useMemo(
    () => CAMERA_THEMES.find((t) => t.id === previewThemeId) || CAMERA_THEMES[1],
    [previewThemeId],
  );

  const previewThemes = useMemo(
    () => PREVIEW_THEME_IDS.map((id) => CAMERA_THEMES.find((t) => t.id === id)).filter(Boolean),
    [],
  );

  const previewIcons = useMemo(
    () => PREVIEW_ICON_IDS.map((id) => {
      const def = APP_ICONS.find((x) => x.id === id) || APP_ICONS[0];
      return { ...def, url: getAppIconDataUrl(def.id, 128) };
    }),
    [],
  );

  const selectedIcon = useMemo(
    () => previewIcons.find((ic) => ic.id === previewIconId) || previewIcons[0],
    [previewIcons, previewIconId],
  );

  const samplePhoto = useMemo(() => {
    for (const m of moments || []) {
      const src = m?.image || m?.thumbnailUrl || m?.imageUrl;
      if (src) return thumb(src, 360);
    }
    if (user?.avatar) return thumb(user.avatar, 360);
    return SAMPLE_PORTRAITS[0];
  }, [moments, user?.avatar]);

  const jumpToCard = (idx) => {
    setActiveCard(idx);
    const el = carouselRef.current;
    const card = el?.children[idx];
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };

  const onCarouselScroll = (e) => {
    const el = e.currentTarget;
    const center = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    Array.from(el.children).forEach((child, idx) => {
      const c = child.offsetLeft + child.offsetWidth / 2;
      const d = Math.abs(c - center);
      if (d < bestDist) { bestDist = d; best = idx; }
    });
    if (best !== activeCard) setActiveCard(best);
  };

  const applyThemeDirect = () => {
    if (!hasGold) {
      onClose?.();
      openFeedbackSheet('gold_request');
      return;
    }
    vibrate(12);
    setSetting('cameraTheme', previewTheme.id);
    ui.success(`Đã áp dụng chủ đề "${previewTheme.name}"`, 1600);
  };

  const applyIconDirect = async () => {
    if (!hasGold) {
      onClose?.();
      openFeedbackSheet('gold_request');
      return;
    }
    vibrate(12);
    setSetting('appIcon', selectedIcon.id);
    syncDocumentAppIcon(selectedIcon.id, true);
    try {
      const blob = selectedIcon.id === 'classic' ? null : await getAppIconPngBlob(selectedIcon.id, 512, { fullBleed: true });
      const res = await api.setAppIcon(selectedIcon.id, blob);
      syncDocumentAppIcon(selectedIcon.id, true, res?.custom ? res : null);
    } catch { /* local fallback already applied */ }
    ui.success(`Đã đổi biểu tượng "${selectedIcon.name}"`, 1600);
  };

  const handlePerkClick = (perk) => {
    if (!perk.action) return;
    if (perk.action === 'themes') {
      onClose?.();
      openCameraThemeSheet();
    } else if (perk.action === 'icons') {
      onClose?.();
      openAppIconSheet();
    } else if (perk.action === 'streak') {
      onClose?.();
      import('../RecapModal.jsx').then((m) => m.openRecap()).catch(() => {});
    }
  };

  const restorePurchase = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const res = await api.restoreGoldPurchase().catch(async () => {
        const freshMe = await api.me(true);
        return { restored: !!freshMe?.isGold, isGold: !!freshMe?.isGold, goldSource: freshMe?.goldSource || null, user: freshMe };
      });
      const freshUser = res?.user;
      if (freshUser) {
        appStore.set((s) => (s.user ? { user: { ...s.user, ...freshUser } } : {}));
      }
      const nextIsGold = !!(res?.isGold || freshUser?.isGold || freshUser?.gold?.active);
      const nextSource = res?.goldSource || freshUser?.goldSource || freshUser?.gold?.source || null;
      if (nextIsGold) {
        vibrate([10, 28, 12]);
        const label = getGoldStatusLabel(nextSource) || 'Đã kích hoạt Locket Gold';
        ui.success(`${label}!`, 2400);
      } else {
        ui.info('Chưa tìm thấy gói Locket Gold trên tài khoản Locket gốc. Bạn có thể bấm "Mở khóa Locket Gold" để gửi yêu cầu tới Admin.', 3200);
      }
    } catch (err) {
      ui.error(err.message || 'Không kiểm tra được gói Locket Gold lúc này');
    } finally {
      setRestoring(false);
    }
  };

  const manageSub = () => {
    ui.actionSheet({
      title: hasGold ? `Locket Gold • ${statusLabel || memberSince}` : 'Gói đăng ký Locket Gold',
      actions: hasGold
        ? [
          { label: 'Khôi phục đơn hàng (Đồng bộ lại)', value: 'restore' },
          { label: 'Đổi biểu tượng ứng dụng', value: 'icons' },
          { label: 'Đổi chủ đề máy ảnh', value: 'themes' },
          { label: 'Gửi đề xuất cho Quản trị viên', value: 'suggest' },
        ]
        : [
          { label: 'Khôi phục đơn hàng từ Locket gốc', value: 'restore' },
          { label: 'Yêu cầu cấp Locket Gold VIP', value: 'request' },
        ],
    }).then((val) => {
      if (!val) return;
      if (val === 'restore') {
        restorePurchase();
        return;
      }
      onClose?.();
      if (val === 'icons') openAppIconSheet();
      else if (val === 'themes') openCameraThemeSheet();
      else if (val === 'suggest') openFeedbackSheet('suggestion');
      else if (val === 'request') openFeedbackSheet('gold_request');
    });
  };

  const displayName = user?.name || user?.firstName || 'Bạn';

  return (
    <div className="locket-gold-modal">
      <button type="button" className="lgm-close pressable" aria-label="Đóng" onClick={onClose}>
        <Icon name="closeSm" />
      </button>

      {/* Hero: Current User's Real Avatar wearing the Metallic Gold Ring & 4-o'clock Heart Badge */}
      <div className="lgm-hero">
        <div className="lgm-hero-avatar-stage">
          <span className="lgm-hero-halo" aria-hidden="true" />
          <span className="lgm-hero-spark sp-1" aria-hidden="true"><FourPointStarSvg size={16} color="#FFF3B8" /></span>
          <span className="lgm-hero-spark sp-2" aria-hidden="true"><FourPointStarSvg size={11} color="#F5B841" /></span>
          <span className="lgm-hero-spark sp-3" aria-hidden="true"><FourPointStarSvg size={13} color="#FFE484" /></span>
          <span className="lgm-hero-spark sp-4" aria-hidden="true"><FourPointStarSvg size={9} color="#FFF6D6" /></span>
          <div className="lgm-hero-avatar">
            <Avatar user={user} size={88} goldBadge />
          </div>
        </div>
        <h2 className="lgm-gold-title">Locket Gold</h2>
        {hasGold && statusLabel ? (
          <span className={`lgm-status-pill src-${goldSource || 'admin'}`} role="status">
            <Icon name="check" /> {statusLabel}
          </span>
        ) : null}
        <p className="lgm-since">
          {hasGold ? memberSince : 'Nâng tầm Locket với huy hiệu vàng, chủ đề & 36 biểu tượng'}
        </p>
        {reasonText ? <p className="gold-reason-note">{reasonText}</p> : null}
      </div>

      {/* Interactive Swipeable Preview Cards */}
      <div className="lgm-preview-wrap">
        <div className="lgm-preview-tabs" role="tablist" aria-label="Xem trước tính năng Locket Gold">
          {PREVIEW_TABS.map((tab, idx) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeCard === idx}
              className={`lgm-ptab pressable ${activeCard === idx ? 'on' : ''}`}
              onClick={() => jumpToCard(idx)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          ref={carouselRef}
          className="lgm-preview-carousel"
          onScroll={onCarouselScroll}
        >
          {/* Card 1: Live Gold Avatar Ring & Heart Badge Preview */}
          <div className="lgm-pcard lgm-pcard-badge">
            <div className="lgm-pcard-head">
              <b>Huy hiệu &amp; Viền Gold</b>
              <button
                type="button"
                className={`lgm-toggle-pill pressable ${previewBadgeOn ? 'on' : ''}`}
                onClick={() => { vibrate(8); setPreviewBadgeOn((v) => !v); }}
              >
                {previewBadgeOn ? 'Đang đeo Gold' : 'Bản thường'}
              </button>
            </div>
            <div className="lgm-badge-demo-stage">
              <div className="lgm-demo-profile-row">
                <Avatar user={user} size={54} goldBadge={previewBadgeOn} />
                <div className="lgm-demo-profile-meta">
                  <span className="name-with-badge lgm-demo-name">
                    {displayName}
                    <GoldBadgeMark show={previewBadgeOn} size={17} />
                  </span>
                  <small>{previewBadgeOn ? 'Hiển thị viền vàng & trái tim ở Feed, Chat, Bạn bè' : 'Chạm nút trên để bật thử huy hiệu Gold'}</small>
                </div>
              </div>
              <div className="lgm-demo-mini-pills">
                <span className="lgm-demo-feed-pill">
                  <Avatar user={user} size={24} goldBadge={previewBadgeOn} />
                  <span className="name-with-badge">
                    {user?.firstName || displayName}
                    <GoldBadgeMark show={previewBadgeOn} size={13} />
                  </span>
                  <em>vừa xong</em>
                </span>
                <span className="lgm-demo-chat-pill">
                  <Icon name="chat" />
                  <span className="name-with-badge">
                    {user?.firstName || displayName}
                    <GoldBadgeMark show={previewBadgeOn} size={13} />
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Interactive Full-Screen Camera Theme Preview */}
          <div
            className="lgm-pcard lgm-pcard-theme"
            style={{ background: previewTheme.cardGrad }}
          >
            <ThemeSparkleField theme={previewTheme} mini />
            <div className="lgm-pcard-head">
              <b>Chủ đề: {previewTheme.name}</b>
              <button
                type="button"
                className="lgm-mini-apply pressable"
                onClick={applyThemeDirect}
              >
                {hasGold ? (settings.cameraTheme === previewTheme.id ? 'Đang dùng' : 'Áp dụng') : 'Mở khóa'}
              </button>
            </div>

            <div className="lgm-cam-demo-body">
              <div
                className="lgm-mini-phone"
                style={{
                  background: previewTheme.shellGrad,
                  borderColor: previewTheme.pillBorder,
                }}
              >
                <div className="lgm-mp-top">
                  <span className="lgm-mp-dot" style={{ background: previewTheme.pillBg, borderColor: previewTheme.pillBorder }} />
                  <span className="lgm-mp-pill" style={{ background: previewTheme.pillBg, borderColor: previewTheme.pillBorder, color: previewTheme.pillText }}>
                    Bạn bè
                  </span>
                  <span className="lgm-mp-dot" style={{ background: previewTheme.pillBg, borderColor: previewTheme.pillBorder }} />
                </div>
                <div className="lgm-mp-vf">
                  <img src={samplePhoto} alt="" />
                  <LiveThemeFrameOverlay theme={previewTheme} mini />
                  <span className="lgm-mp-vfbtn tl" style={{ background: previewTheme.vfBtnBg, borderColor: previewTheme.vfBtnBorder }} />
                  <span className="lgm-mp-vfbtn tr" style={{ background: previewTheme.vfBtnBg, borderColor: previewTheme.vfBtnBorder }} />
                  <span className="lgm-mp-vfbtn bl" style={{ background: previewTheme.vfBtnBg, borderColor: previewTheme.vfBtnBorder }} />
                  <span className="lgm-mp-vfbtn br" style={{ background: previewTheme.vfBtnBg, borderColor: previewTheme.vfBtnBorder }} />
                </div>
                <div className="lgm-mp-shutter-row">
                  <span
                    className="lgm-mp-shutter"
                    style={{
                      boxShadow: `inset 0 0 0 2.5px ${previewTheme.shutterRing}${previewTheme.shutterGlow ? `, ${previewTheme.shutterGlow}` : ''}`,
                    }}
                  />
                </div>
              </div>

              <div className="lgm-theme-swatches" role="radiogroup" aria-label="Chạm thử chủ đề máy ảnh">
                {previewThemes.map((t) => {
                  const on = t.id === previewTheme.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={`lgm-swatch-btn pressable ${on ? 'on' : ''}`}
                      onClick={() => { vibrate(8); setPreviewThemeId(t.id); }}
                    >
                      <span className="lgm-swatch-dot" style={{ background: t.swatch }} />
                      <span>{t.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Card 3: Interactive iPhone Home Screen App Icons Mockup */}
          <div className="lgm-pcard lgm-pcard-icons">
            <div className="lgm-pcard-head">
              <b>Biểu tượng ứng dụng</b>
              <button
                type="button"
                className="lgm-mini-apply pressable"
                onClick={applyIconDirect}
              >
                {hasGold ? (settings.appIcon === selectedIcon.id ? 'Đang dùng' : 'Áp dụng') : '36 mẫu'}
              </button>
            </div>

            <div className="lgm-icons-demo-body">
              {/* Mini iPhone Home Screen Mockup */}
              <div className="lgm-iphone-home" aria-label="Xem trước trên Màn hình chính iPhone">
                <div className="lgm-ih-status">
                  <span>9:41</span>
                  <span className="lgm-ih-island" />
                  <span className="lgm-ih-bars"><i /><i /><i /></span>
                </div>
                <div className="lgm-ih-grid">
                  <div className="lgm-ih-app is-locket">
                    <img key={selectedIcon.id} src={selectedIcon.url} alt={selectedIcon.name} className="lgm-ih-locket-img" />
                    <span>Locket</span>
                  </div>
                  <div className="lgm-ih-app">
                    <span className="lgm-ih-fake fake-photos" />
                    <span>Ảnh</span>
                  </div>
                  <div className="lgm-ih-app">
                    <span className="lgm-ih-fake fake-music" />
                    <span>Nhạc</span>
                  </div>
                  <div className="lgm-ih-app">
                    <span className="lgm-ih-fake fake-msg" />
                    <span>Tin nhắn</span>
                  </div>
                </div>
                <div className="lgm-ih-dock">
                  <i /><i /><i /><i />
                </div>
              </div>

              {/* 6 Tappable Gold App Icons */}
              <div className="lgm-icon-picker-mini">
                <div className="lgm-ipm-grid" role="radiogroup" aria-label="Chọn thử biểu tượng ứng dụng">
                  {previewIcons.map((ic) => {
                    const on = ic.id === selectedIcon.id;
                    return (
                      <button
                        key={ic.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={ic.name}
                        className={`lgm-ipm-btn pressable ${on ? 'on' : ''}`}
                        onClick={() => { vibrate(8); setPreviewIconId(ic.id); }}
                      >
                        <img src={ic.url} alt="" />
                      </button>
                    );
                  })}
                </div>
                <span className="lgm-ipm-caption">{selectedIcon.name}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="lgm-preview-dots" aria-hidden="true">
          {PREVIEW_TABS.map((t, idx) => (
            <button
              key={t.id}
              type="button"
              className={`lgm-pdot ${activeCard === idx ? 'on' : ''}`}
              onClick={() => jumpToCard(idx)}
              tabIndex={-1}
            />
          ))}
        </div>
      </div>

      {/* Official 8 Locket Gold Perks */}
      <div className="lgm-perks-section">
        <div className="lgm-perks-heading">8 đặc quyền chính thức của Locket Gold</div>
        <div className="lgm-perks-list">
          {OFFICIAL_GOLD_PERKS.map((p) => {
            const interactive = !!p.action && hasGold;
            const Tag = interactive ? 'button' : 'div';
            return (
              <Tag
                key={p.kind}
                type={interactive ? 'button' : undefined}
                className={`lgm-perk-row ${interactive ? 'pressable clickable' : ''}`}
                onClick={interactive ? () => handlePerkClick(p) : undefined}
              >
                <span className="lgm-perk-ic"><GoldPerkIcon kind={p.kind} /></span>
                <span className="lgm-perk-copy">
                  <b>{p.title}</b>
                  <small>{p.desc}</small>
                </span>
                {interactive ? <span className="lgm-perk-chev"><Icon name="chevRight" /></span> : null}
              </Tag>
            );
          })}
        </div>
      </div>

      {/* Shimmering Metallic Gold Pill CTA */}
      <div className="lgm-footer">
        {hasGold ? (
          <button
            type="button"
            className="lgm-cta lgm-shimmer-btn pressable"
            onClick={() => { onClose?.(); openCameraThemeSheet(); }}
          >
            Tùy chỉnh Chủ đề &amp; Giao diện Gold
          </button>
        ) : (
          <button
            type="button"
            className="lgm-cta lgm-shimmer-btn pressable"
            onClick={() => { onClose?.(); openFeedbackSheet('gold_request'); }}
          >
            Mở khóa Locket Gold
          </button>
        )}
        <div className="lgm-footer-links">
          <button
            type="button"
            className="lgm-manage-link pressable"
            disabled={restoring}
            onClick={restorePurchase}
          >
            {restoring ? 'Đang kiểm tra…' : 'Khôi phục đơn hàng'}
          </button>
          <span className="lgm-footer-sep" aria-hidden="true">•</span>
          <button type="button" className="lgm-manage-link pressable" onClick={manageSub}>
            {hasGold ? 'Quản lý gói' : 'Quản lý Gói đăng ký'}
          </button>
        </div>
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
  const [syncedCustom, setSyncedCustom] = useState(activeId !== 'classic');

  const previews = useMemo(
    () => APP_ICONS.map((ic) => ({ ...ic, url: getAppIconDataUrl(ic.id, 168) })),
    [],
  );

  const pick = async (ic) => {
    if (!hasGold && !ic.free) {
      onClose?.();
      openLocketGoldSheet(`Biểu tượng "${ic.name}" thuộc gói Locket Gold. Hãy gửi yêu cầu để mở khóa ngay!`);
      return;
    }
    vibrate(12);
    setSetting('appIcon', ic.id);
    syncDocumentAppIcon(ic.id, hasGold);
    try {
      const blob = ic.id === 'classic' ? null : await getAppIconPngBlob(ic.id, 512, { fullBleed: true });
      const res = await api.setAppIcon(ic.id, blob);
      syncDocumentAppIcon(ic.id, hasGold, res?.custom ? res : null);
      setSyncedCustom(Boolean(res?.custom));
    } catch {
      setSyncedCustom(ic.id !== 'classic');
    }
    ui.success(`Đã đổi biểu tượng sang "${ic.name}"`, 1800);
  };

  const downloadPng = async () => {
    const blob = await getAppIconPngBlob(activeId, 512, { fullBleed: true });
    if (blob) {
      downloadBlob(blob, `locket-icon-${activeId}.png`);
      ui.success('Đã tải ảnh biểu tượng PNG 512×512');
    }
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
      <div className="app-icon-guide">
        <div className="app-icon-guide-text">
          <b>Cập nhật biểu tượng ngoài Màn hình chính</b>
          <p>
            {syncedCustom
              ? 'Biểu tượng mới đã được lưu trực tiếp trên máy chủ. Do cơ chế bảo mật của iPhone/Android với lối tắt đã cài sẵn, hãy xóa biểu tượng cũ ngoài Màn hình chính rồi bấm Chia sẻ → Thêm vào MH chính lại 1 lần để hiện biểu tượng mới ngay.'
              : 'Chọn một mẫu biểu tượng bên trên rồi thêm Locket ra Màn hình chính để hiển thị biểu tượng tùy chỉnh.'}
          </p>
        </div>
        <button type="button" className="btn btn-dark btn-sm app-icon-dl pressable" onClick={downloadPng}>
          <Icon name="download" /> Tải ảnh biểu tượng PNG
        </button>
      </div>
    </div>
  );
}

export function openAppIconSheet() {
  const ctl = ui.sheet(() => <AppIconSheet onClose={() => ctl.close()} />, { full: true, className: 'sheet-dark-elevated' });
  return ctl;
}

function ThemeViewfinderContent({ theme, photos, editionDate }) {
  const p0 = photos[0] || SAMPLE_PORTRAITS[0];
  const p1 = photos[1] || p0;
  const p2 = photos[2] || p0;
  const p3 = photos[3] || p1;

  if (theme.frameStyle === 'gold_luxe') {
    return (
      <div className="ctp-print gold-luxe-print">
        <span className="ctp-gold-double outer" aria-hidden="true" />
        <span className="ctp-gold-double inner" aria-hidden="true" />
        <span className="ctp-sticker gl-s1" aria-hidden="true"><FourPointStarSvg size={14} color="#FFF3B8" /></span>
        <span className="ctp-sticker gl-s2" aria-hidden="true"><FourPointStarSvg size={11} color="#FFE484" /></span>
        <span className="ctp-sticker gl-s3" aria-hidden="true"><FourPointStarSvg size={12} color="#FFF3B8" /></span>
        <div className="ctp-gold-photo">
          <img src={p0} alt="" />
        </div>
        <div className="ctp-gold-caption">
          <i>✦ LOCKET GOLD ✦</i>
          <small>{editionDate}</small>
        </div>
      </div>
    );
  }

  if (theme.frameStyle === 'berry') {
    return (
      <div className="ctp-print berry-print">
        <span className="ctp-lace-inner berry" aria-hidden="true" />
        <span className="ctp-sticker berry-s-tl" aria-hidden="true"><StrawberrySvg size={20} /></span>
        <span className="ctp-sticker berry-s-tr" aria-hidden="true"><StrawberrySvg size={19} /></span>
        <div className="ctp-print-grid">
          <img src={p0} alt="" />
          <img src={p1} alt="" />
          <img src={p2} alt="" />
          <img src={p3} alt="" />
        </div>
        <span className="ctp-sticker berry-s-bl" aria-hidden="true"><StrawberrySvg size={17} /></span>
        <span className="ctp-sticker berry-s-br" aria-hidden="true"><StrawberrySvg size={17} /></span>
        <div className="ctp-berry-caption">
          <i>LOCKET BERRY</i>
          <small>{editionDate}</small>
        </div>
      </div>
    );
  }

  if (theme.frameStyle === 'coquette') {
    return (
      <div className="ctp-print coquette-print">
        <span className="ctp-lace-inner coq" aria-hidden="true" />
        <span className="ctp-sticker coq-b-tl" aria-hidden="true"><PastelBowSvg size={22} /></span>
        <span className="ctp-sticker coq-b-tr" aria-hidden="true"><PastelBowSvg size={22} /></span>
        <div className="ctp-print-grid">
          <img src={p0} alt="" />
          <img src={p1} alt="" />
          <img src={p2} alt="" />
          <img src={p3} alt="" />
        </div>
        <span className="ctp-sticker coq-b-bl" aria-hidden="true"><PastelBowSvg size={20} /></span>
        <span className="ctp-sticker coq-b-br" aria-hidden="true"><PastelBowSvg size={20} /></span>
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

  // Classic / Midnight / Matcha: Full-bleed rounded 1:1 user photo inside phone card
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
        <p>Nhuộm màu toàn màn hình máy ảnh &amp; viền trang trí chuẩn Locket Gold</p>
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
              style={{ background: t.cardGrad, borderColor: isFocused ? t.pillBorder : 'rgba(255,255,255,0.16)' }}
              onClick={() => focusCard(idx)}
            >
              <ThemeSparkleField theme={t} mini />
              <div className="cts-dynamic-island" />
              <div className="cts-phone-top">
                <span className="cts-circle" style={{ background: t.pillBg, border: `1px solid ${t.pillBorder}` }} />
                <span className="cts-friends-bar" style={{ background: t.pillBg, border: `1px solid ${t.pillBorder}` }} />
                <span className="cts-circle" style={{ background: t.pillBg, border: `1px solid ${t.pillBorder}` }} />
              </div>

              <div className="cts-phone-vf">
                <ThemeViewfinderContent theme={t} photos={userPhotos} editionDate={editionDate} />
              </div>

              <div className="cts-phone-controls">
                <span className="cts-side-dot" style={{ background: t.pillBg }} />
                <span
                  className="cts-shutter-ring"
                  style={{
                    boxShadow: `inset 0 0 0 3.5px ${t.shutterRing}${t.shutterGlow ? `, ${t.shutterGlow}` : ''}`,
                  }}
                />
                <span className="cts-side-dot" style={{ background: t.pillBg }} />
              </div>

              {locked ? <span className="cts-lock-pill"><Icon name="lockFill" /> Gold</span> : null}
            </button>
          );
        })}
      </div>

      <div className="cts-footer">
        <div className="cts-theme-name">{focused.name}</div>
        <button type="button" className="cts-save-btn lgm-shimmer-btn pressable" onClick={handleSaveTheme}>
          {isLocked ? 'Mở khóa Locket Gold' : 'Lưu chủ đề'}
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
