// Native iOS Locket Profile & Settings Bottom Sheets (matches screenshots 1870, 1904, 1761, 1701 1:1).
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Avatar, GoldBadgeMark, GoldCircularStamp } from '../components/Avatar.jsx';
import { ago, vibrate } from '../lib/format.js';
import { Icon } from '../lib/icons.jsx';
import { cameraManager } from '../lib/cameraManager.js';
import { openIosInstallGuide } from '../components/AppStatus.jsx';
import { applyUpdate, checkForUpdate, isIOS, isIOSSafari, promptInstall, pwaStore } from '../lib/pwa.js';
import { setSetting, useSettings } from '../lib/settings.js';
import { useSiteConfig } from '../lib/siteConfig.js';
import { appStore, useApp } from '../store.js';
import { Navbar, nav } from '../ui/nav.jsx';
import { ui } from '../ui/overlays.jsx';
import { copyInvite, inviteLink, openFriends, shareInvite } from './Friends.jsx';
import {
  GoldHeart3D,
  formatVnMemberSince,
  openAppIconSheet,
  openCameraThemeSheet,
  openFeedbackSheet,
  openLocketGoldSheet,
  useGoldStatus,
} from './profile/GoldSheets.jsx';
import {
  openBirthdateSheet,
  openBlockedAccountsSheet,
  openEmailSheet,
  openInfoSheet,
  openIosCameraPermissionGuide,
  openNotificationsPrefSheet,
  openPasswordSheet,
  openProfileQrSheet,
  openWidgetGuideSheet,
} from './profile/ProfileModals.jsx';
import { openScheduledSheet, openWallpaperSheet } from './profile/ExclusiveSheets.jsx';

export async function editName() {
  const user = appStore.get().user;
  if (!user) return;
  const first = await ui.alert({
    title: 'Sửa tên',
    message: 'Tên của bạn',
    input: { value: user.firstName, placeholder: 'Tên', maxlength: 40 },
    buttons: [{ label: 'Hủy' }, { label: 'Tiếp', bold: true }],
  });
  if (first.index !== 1 || !first.text?.trim()) return;
  const last = await ui.alert({
    title: 'Sửa tên',
    message: 'Họ của bạn',
    input: { value: user.lastName, placeholder: 'Họ', maxlength: 40 },
    buttons: [{ label: 'Hủy' }, { label: 'Lưu', bold: true }],
  });
  if (last.index !== 1) return;
  try {
    const updated = await api.updateName(first.text.trim(), (last.text || '').trim());
    appStore.set((s) => ({ user: { ...s.user, ...updated } }));
    ui.success('Đã cập nhật tên');
  } catch (err) {
    ui.error(err.message);
  }
}

async function squareBlob(file, size = 640) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
    return await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  } finally {
    bitmap.close?.();
  }
}

function AccountSwitcherSheet({ initialAccounts = [], onSwitched, onUpdated, onClose }) {
  const inviteOnly = useSiteConfig((s) => !!s.inviteOnly);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [loading, setLoading] = useState(!initialAccounts.length);
  const [switchingUid, setSwitchingUid] = useState('');
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const reload = async () => {
    try {
      const res = await api.savedAccounts();
      const list = res?.accounts || [];
      setAccounts(list);
      onUpdated?.(list);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSwitch = async (acc) => {
    if (acc.active || switchingUid) return;
    setSwitchingUid(acc.uid);
    try {
      const res = await api.switchAccount(acc.uid);
      vibrate([10, 24, 10]);
      onClose?.();
      onSwitched?.(res);
      ui.success(`Đã chuyển sang ${acc.name}`);
    } catch (err) {
      ui.error(err.message || 'Không chuyển được tài khoản');
      reload();
    } finally {
      setSwitchingUid('');
    }
  };

  const handleRemove = async (e, acc) => {
    e.stopPropagation();
    if (acc.active) return;
    const ok = await ui.confirm(`Gỡ phiên của ${acc.name}?`, 'Tài khoản này sẽ bị xóa khỏi danh sách chuyển nhanh trên thiết bị này.', 'Gỡ phiên');
    if (!ok) return;
    try {
      await api.removeSavedAccount(acc.uid);
      const next = accounts.filter((a) => a.uid !== acc.uid);
      setAccounts(next);
      onUpdated?.(next);
      ui.info(`Đã gỡ ${acc.name} khỏi danh sách chuyển nhanh`);
    } catch (err) {
      ui.error(err.message || 'Không gỡ được tài khoản');
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.login(email.trim(), password, inviteCode.trim(), { keepSession: true });
      vibrate([12, 30, 12]);
      onClose?.();
      onSwitched?.(res);
      ui.success(`Đã đăng nhập & chuyển sang ${res?.user?.name || email.trim()}`);
    } catch (err) {
      ui.error(err.message || 'Đăng nhập thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="gold-sheet acct-sheet">
      <div className="gold-sheet-head">
        <h2>Chuyển nhanh tài khoản</h2>
        <p>Lưu tối đa 5 phiên Locket trên trình duyệt này bằng cookie HttpOnly an toàn — chạm 1 lần để đổi tài khoản tức thì.</p>
      </div>

      <div className="acct-sheet-list">
        {loading && !accounts.length ? (
          <div className="empty" style={{ padding: '20px 0' }}><span className="spinner" /></div>
        ) : accounts.map((acc) => (
          <div
            key={acc.uid}
            role="button"
            tabIndex={0}
            className={`acct-item ${acc.active ? 'active' : ''}`}
            onClick={() => handleSwitch(acc)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleSwitch(acc); } }}
          >
            <Avatar user={acc} size={44} goldBadge={acc.badge === 'locket_gold'} />
            <div className="acct-meta">
              <b className="name-with-badge">
                {acc.name}
                <GoldBadgeMark user={acc} size={14} />
              </b>
              <small>{acc.username ? `@${acc.username}` : acc.email}</small>
            </div>
            {acc.active ? (
              <span className="acct-active-pill">Đang dùng</span>
            ) : switchingUid === acc.uid ? (
              <span className="spinner" />
            ) : (
              <button
                type="button"
                className="acct-rm-btn"
                aria-label={`Gỡ ${acc.name}`}
                title="Gỡ khỏi danh sách chuyển nhanh"
                onClick={(e) => handleRemove(e, acc)}
              >
                <Icon name="closeSm" />
              </button>
            )}
          </div>
        ))}
      </div>

      {!adding ? (
        <button
          type="button"
          className="btn btn-gold-cta"
          style={{ marginTop: 14 }}
          disabled={accounts.length >= 5}
          onClick={() => setAdding(true)}
        >
          <Icon name="plus" /> {accounts.length >= 5 ? 'Đã đạt giới hạn 5 tài khoản' : 'Thêm tài khoản Locket khác'}
        </button>
      ) : (
        <form onSubmit={handleAddAccount} className="fb-form acct-add-form">
          <div className="acct-add-head">
            <b>Đăng nhập thêm tài khoản</b>
            <button type="button" className="link-btn muted" onClick={() => setAdding(false)}>Hủy</button>
          </div>
          <label className="fb-field">
            <span>Email tài khoản Locket</span>
            <input type="email" required autoComplete="username" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="fb-field">
            <span>Mật khẩu</span>
            <input type="password" required autoComplete="current-password" placeholder="Nhập mật khẩu Locket" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {inviteOnly ? (
            <label className="fb-field">
              <span>Mã mời (nếu được yêu cầu)</span>
              <input type="text" placeholder="Nhập mã mời" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} />
            </label>
          ) : null}
          <button type="submit" className="btn btn-gold-cta" disabled={submitting}>
            {submitting ? 'Đang đăng nhập…' : 'Đăng nhập & giữ phiên cũ'}
          </button>
        </form>
      )}
    </div>
  );
}

export function Profile({ view, onSwitchAccount }) {
  const user = useApp((s) => s.user);
  const isAdmin = useApp((s) => s.isAdmin);
  const friendCount = useApp((s) => s.friends.length);
  const settings = useSettings();
  const { isGold: hasGold, goldSource, statusLabel: goldStatusLabel } = useGoldStatus();
  const showGoldBadge = hasGold && (user?.gold?.badgeVisible !== undefined ? Boolean(user.gold.badgeVisible) : settings.goldBadge !== false);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const fileRef = useRef(null);

  useEffect(() => {
    api.me().then((u) => appStore.set((s) => (s.user ? { user: { ...s.user, ...u } } : {}))).catch(() => {});
    api.savedAccounts().then((res) => setSavedAccounts(res?.accounts || [])).catch(() => {});
  }, []);

  const openAccountSwitcher = () => {
    const ctl = ui.sheet(
      () => (
        <AccountSwitcherSheet
          initialAccounts={savedAccounts}
          onUpdated={setSavedAccounts}
          onSwitched={(session) => onSwitchAccount?.(session)}
          onClose={() => ctl.close()}
        />
      ),
      { className: 'sheet-dark-elevated' },
    );
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      ui.info('Đang cập nhật ảnh đại diện…', 1500);
      const updated = await api.updateAvatar(await squareBlob(file));
      appStore.set((s) => ({ user: { ...s.user, ...updated } }));
      ui.success('Đã đổi ảnh đại diện');
    } catch (err) {
      ui.error(err.message || 'Không đổi được ảnh đại diện');
    }
  };

  const pickAvatar = async () => {
    const choice = await ui.actionSheet({ actions: [{ label: 'Chọn ảnh đại diện mới', value: 'pick' }] });
    if (choice === 'pick') fileRef.current?.click();
  };

  const toggleGoldBadge = async () => {
    if (!hasGold) {
      openLocketGoldSheet('Huy hiệu Locket Gold giúp tất cả bạn bè nhìn thấy biểu tượng vàng trên hồ sơ & khoảnh khắc của bạn.');
      return;
    }
    const next = !showGoldBadge;
    vibrate(10);
    setSetting('goldBadge', next);
    appStore.set((s) => (s.user ? {
      user: {
        ...s.user,
        badge: next ? 'locket_gold' : null,
        gold: { ...(s.user.gold || {}), active: true, badgeVisible: next },
      },
    } : {}));
    try {
      const res = await api.syncGoldBadge(next);
      const badgeVal = res?.badge !== undefined ? res.badge : (next ? 'locket_gold' : null);
      appStore.set((s) => (s.user ? {
        user: {
          ...s.user,
          badge: badgeVal,
          gold: { ...(s.user.gold || {}), active: true, badgeVisible: next },
        },
      } : {}));
      if (next) {
        ui.success(
          res?.syncedUpstream
            ? 'Đã bật huy hiệu Locket Gold — đồng bộ trên cả Web và App Locket!'
            : 'Đã bật huy hiệu Locket Gold — mọi người trên web đều nhìn thấy!',
          2400,
        );
      } else {
        ui.info('Đã ẩn huy hiệu Locket Gold khỏi hồ sơ của bạn', 1800);
      }
    } catch (err) {
      setSetting('goldBadge', !next);
      appStore.set((s) => (s.user ? {
        user: {
          ...s.user,
          badge: !next ? 'locket_gold' : null,
          gold: { ...(s.user.gold || {}), active: true, badgeVisible: !next },
        },
      } : {}));
      ui.error(err.message || 'Không cập nhật được huy hiệu Locket Gold');
    }
  };

  const cleanLink = inviteLink().replace(/^https?:\/\//, '');
  const memberSince = formatVnMemberSince(user);

  return (
    <>
      <Navbar
        title=""
        back="left"
        onBack={() => nav.pop(view.id)}
        right={(
          <div className="nav-actions">
            {isAdmin ? (
              <button type="button" className="icon-btn pressable" aria-label="Bảng điều khiển Quản trị" title="Quản trị hệ thống" onClick={() => nav.push('admin')}>
                <Icon name="shield" />
              </button>
            ) : null}
            <button type="button" className="icon-btn pressable" aria-label="Chuyển nhanh tài khoản" title="Chuyển nhanh tài khoản" onClick={openAccountSwitcher}>
              <Icon name="switchUser" />
            </button>
            <button type="button" className="icon-btn pressable" aria-label="Cài đặt" onClick={() => nav.push('settings', {}, 'bottom')}>
              <Icon name="gear" />
            </button>
          </div>
        )}
      />
      <div className="view-scroll profile-v2-scroll">
        <div className="profile-head profile-head-v2">
          {hasGold ? <GoldCircularStamp since={user?.gold?.since} /> : null}
          <button type="button" className={`avatar-btn avatar-clean pressable ${showGoldBadge ? 'is-gold' : ''}`} aria-label="Ảnh đại diện" onClick={pickAvatar}>
            <Avatar user={user} goldBadge={showGoldBadge} />
          </button>
          <h1 className="name-with-badge">{user?.name || ''}<GoldBadgeMark show={showGoldBadge} size={22} /></h1>
          <button type="button" className="profile-link-row pressable" onClick={copyInvite}>
            <span>{cleanLink}</span>
            <Icon name="link" />
          </button>

          {/* 4 Circular Native Profile Action Buttons (matches 1870 & 1904) */}
          <div className="profile-quick-circles">
            <button type="button" className="pq-item pressable" onClick={openFriends}>
              <span className="pq-circle"><Icon name="people" /></span>
              <span className="pq-label">{friendCount} người bạn</span>
            </button>
            <button type="button" className="pq-item pressable" onClick={() => openProfileQrSheet(user, showGoldBadge)}>
              <span className="pq-circle"><Icon name="qr" /></span>
              <span className="pq-label">Hiện mã QR</span>
            </button>
            <button type="button" className="pq-item pressable" onClick={copyInvite}>
              <span className="pq-circle"><Icon name="copy" /></span>
              <span className="pq-label">Sao chép liên kết</span>
            </button>
            <button type="button" className="pq-item pressable" onClick={shareInvite}>
              <span className="pq-circle"><Icon name="share" /></span>
              <span className="pq-label">Chia sẻ liên kết</span>
            </button>
          </div>
        </div>

        {/* Locket Gold Card (matches 1870 1:1) */}
        <button type="button" className={`locket-gold-banner pressable ${hasGold ? 'active' : ''}`} onClick={() => openLocketGoldSheet()}>
          <span className="lgb-emblem"><GoldHeart3D size={30} /></span>
          <span className="lgb-body">
            <span className="lgb-title-row">
              <b>Locket Gold</b>
              {hasGold && goldStatusLabel ? (
                <span className={`lgb-status-tag src-${goldSource || 'admin'}`}>{goldStatusLabel}</span>
              ) : null}
            </span>
            <small>{hasGold ? memberSince : 'Mở khóa huy hiệu, biểu tượng & chủ đề máy ảnh'}</small>
          </span>
          <span className="lgb-chev"><Icon name="chevRight" /></span>
        </button>

        {/* Stealth Owner Admin Entry — strictly invisible to non-admins */}
        {isAdmin ? (
          <button type="button" className="mem-entry admin-entry" onClick={() => nav.push('admin')}>
            <span className="ic"><Icon name="shieldCheckFill" /></span>
            <span className="grow"><b>Bảng điều khiển Quản trị</b><small>Cấp quyền Gold VIP, khóa AI Gemini, hộp thư &amp; hệ thống</small></span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        ) : null}

        {/* Tiện ích Section (matches 1870: left icon + Tiện ích, right Mới [+], single 154x154 square card below) */}
        <div className="ios-sec-header">
          <span className="ios-sec-title"><Icon name="widget" /> Tiện ích</span>
          <button type="button" className="ios-sec-action pressable" onClick={() => openWidgetGuideSheet(user)}>
            <span className="ios-new-txt">Mới</span>
            <span className="ios-plus-sq"><Icon name="plus" /></span>
          </button>
        </div>
        <div className="widget-single-row">
          <button type="button" className="ios-widget-card pressable" onClick={() => openWidgetGuideSheet(user)}>
            <span className="iwc-ring">
              <Icon name="plus" />
            </span>
            <span className="iwc-btn">Tạo</span>
          </button>
        </div>

        {/* Locket Gold Customization Group (matches 1870: right link "Xem tính năng" + 3 clean rows) */}
        <div className="ios-sec-header">
          <span className="ios-sec-muted">Locket Gold</span>
          <button type="button" className="ios-gold-link pressable" onClick={() => openLocketGoldSheet()}>
            Xem tính năng
          </button>
        </div>
        <div className="group ios-gold-group">
          <button type="button" className="cell" onClick={openAppIconSheet}>
            <span className="ic gold-ic"><Icon name="goldAppIcon" /></span>
            <span className="grow">Đổi biểu tượng ứng dụng</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={openCameraThemeSheet}>
            <span className="ic gold-ic"><Icon name="goldCamTheme" /></span>
            <span className="grow">Chủ đề máy ảnh</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <div className="cell">
            <span className="ic gold-ic"><Icon name="goldSeal" /></span>
            <span className="grow">Huy hiệu Locket Gold</span>
            <button
              type="button"
              className="switch gold-switch pressable"
              role="switch"
              aria-checked={showGoldBadge ? 'true' : 'false'}
              aria-label="Huy hiệu Locket Gold"
              onClick={toggleGoldBadge}
            />
          </div>
        </div>

        {/* Multi-Account Fast Switcher Card */}
        <div className="ios-sec-header">
          <span className="ios-sec-muted">Tài khoản trên thiết bị</span>
          <button type="button" className="ios-gold-link pressable" onClick={openAccountSwitcher}>
            Quản lý
          </button>
        </div>
        <div className="group">
          <button type="button" className="cell acct-switch-cell" onClick={openAccountSwitcher}>
            <span className="ic"><Icon name="switchUser" /></span>
            <span className="grow">
              Chuyển nhanh tài khoản
              <span className="sub">
                {savedAccounts.length > 1
                  ? `${savedAccounts.length} tài khoản đã lưu · chạm để đổi ngay`
                  : 'Lưu nhiều phiên Locket để chuyển đổi 1 chạm'}
              </span>
            </span>
            {savedAccounts.length > 1 ? (
              <span className="acct-mini-stack" aria-hidden="true">
                {savedAccounts.slice(0, 3).map((acc) => (
                  <Avatar key={acc.uid} user={acc} size={24} />
                ))}
              </span>
            ) : null}
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
    </>
  );
}

function Toggle({ k, title, sub, icon, onChange }) {
  const settings = useSettings();
  return (
    <div className="cell">
      <span className="ic"><Icon name={icon} /></span>
      <span className="grow">{title}{sub ? <span className="sub">{sub}</span> : null}</span>
      <button type="button" className="switch gold-switch pressable" role="switch" aria-checked={settings[k] ? 'true' : 'false'} aria-label={title}
        onClick={() => onChange(k, !settings[k])} />
    </div>
  );
}

function Appearance() {
  const theme = useSettings().theme || 'system';
  const options = [['system', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']];
  return (
    <div className="cell" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="ic"><Icon name="sun" /></span>
        <span className="grow">Chế độ Sáng / Tối</span>
      </div>
      <div className="segmented" role="radiogroup" aria-label="Giao diện">
        {options.map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={theme === value} className={theme === value ? 'on' : ''}
            onClick={() => setSetting('theme', value)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

function fmtMB(bytes) {
  if (!bytes) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb < 0.1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(1)} MB`;
}

function PrivacyDataSheet() {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const installed = pwaStore.use((s) => s.installed);
  const installEvent = pwaStore.use((s) => s.installEvent);
  const version = pwaStore.use((s) => s.version);
  const updateReady = pwaStore.use((s) => s.updateReady);
  const supported = pwaStore.use((s) => s.supported);
  const [checking, setChecking] = useState(false);

  useEffect(() => { api.syncStatus().then(setSt).catch(() => {}); }, []);

  const syncNow = async () => {
    setBusy(true);
    try {
      const res = await api.syncNow();
      setSt(res.status);
      ui.success(res.synced ? 'Đã đồng bộ dữ liệu lên đám mây' : 'Dữ liệu đã ở bản mới nhất');
    } catch (err) {
      ui.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const checkUpd = async () => {
    setChecking(true);
    try {
      const r = await checkForUpdate();
      if (r === 'latest') ui.success('Bạn đang dùng phiên bản mới nhất');
      if (r === 'unsupported') ui.warning('Trình duyệt này chưa bật cập nhật ngoại tuyến');
    } catch { ui.error('Không kiểm tra được bản cập nhật'); } finally { setChecking(false); }
  };

  return (
    <div className="gold-sheet">
      <div className="gold-sheet-head">
        <h2>Quyền riêng tư và dữ liệu</h2>
        <p>Quản lý sao lưu mã hóa đám mây, bộ nhớ đệm và phiên bản ứng dụng PWA</p>
      </div>
      <div className="group">
        <div className="cell">
          <span className="ic"><Icon name="cloud" /></span>
          <span className="grow">
            Sao lưu đám mây
            <span className="sub">
              {!st ? 'Đang kiểm tra…' : st.enabled ? `${st.encrypted ? 'Đang bật · Mã hóa AES' : 'Đang bật'}${st.lastSyncAt ? ` · Sao lưu ${ago(st.lastSyncAt)}` : ''}` : 'Lưu cục bộ trên máy chủ'}
            </span>
          </span>
        </div>
        {st?.enabled ? (
          <button type="button" className="cell" onClick={syncNow} disabled={busy}>
            <span className="ic"><Icon name="refresh" /></span>
            <span className="grow">Đồng bộ ngay</span>
            {busy ? <span className="spinner" /> : <span className="chev"><Icon name="chevRight" /></span>}
          </button>
        ) : null}
        {st ? (
          <div className="cell">
            <span className="ic"><Icon name="grid" /></span>
            <span className="grow">Bộ nhớ đệm máy chủ<span className="sub">Ảnh thu nhỏ {fmtMB(st.thumbCacheBytes)} · Video {fmtMB(st.videoCacheBytes)}</span></span>
            <span className="val">{fmtMB(st.cacheBytes)}</span>
          </div>
        ) : null}
        {!installed && (installEvent || isIOS) ? (
          <button type="button" className="cell" onClick={() => (installEvent ? promptInstall() : openIosInstallGuide())}>
            <span className="ic"><Icon name="download" /></span>
            <span className="grow">
              {isIOS ? 'Thêm Locket vào Màn hình chính (iPhone)' : 'Cài đặt ứng dụng Locket'}
            </span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        ) : null}
        <button type="button" className="cell" onClick={updateReady ? applyUpdate : checkUpd} disabled={checking || !supported}>
          <span className="ic"><Icon name="arrowDown" /></span>
          <span className="grow">{updateReady ? 'Cập nhật ngay' : 'Kiểm tra bản cập nhật'}<span className="sub">{version ? `Phiên bản ${version}` : isIOS && !isIOSSafari ? 'Mở bằng Safari để cài PWA' : 'Ứng dụng Web'}</span></span>
          {checking ? <span className="spinner" /> : <span className="chev"><Icon name="chevRight" /></span>}
        </button>
      </div>
    </div>
  );
}

export function Settings({ view, onSignOut }) {
  const user = useApp((s) => s.user);
  const blockedCount = useApp((s) => s.blocked.length);
  const settings = useSettings();
  const footerCredit = useSiteConfig((s) => s.footerCredit);
  const avatarInputRef = useRef(null);
  const [restoring, setRestoring] = useState(false);

  const change = async (key, value) => {
    if (key === 'recordAudio' && value) {
      const ok = await cameraManager.requestMicPermissionOnce();
      if (!ok) {
        ui.warning('Trình duyệt chưa cho phép dùng micro');
        return;
      }
    }
    setSetting(key, value);
  };

  const onAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      ui.info('Đang cập nhật ảnh đại diện…', 1500);
      const updated = await api.updateAvatar(await squareBlob(file));
      appStore.set((s) => ({ user: { ...s.user, ...updated } }));
      ui.success('Đã đổi ảnh đại diện');
    } catch (err) {
      ui.error(err.message || 'Không đổi được ảnh đại diện');
    }
  };

  const restorePurchases = async () => {
    if (restoring) return;
    setRestoring(true);
    try {
      const fresh = await api.me();
      appStore.set((s) => (s.user ? { user: { ...s.user, ...fresh } } : {}));
      if (fresh?.gold?.active || fresh?.badge === 'locket_gold') {
        ui.success('Đã khôi phục & đồng bộ đặc quyền Locket Gold!');
      } else {
        ui.info('Tài khoản hiện ở gói tiêu chuẩn. Bạn có thể gửi yêu cầu cấp Gold trong mục Locket Gold.');
      }
    } catch (err) {
      ui.error(err.message);
    } finally {
      setRestoring(false);
    }
  };

  const showPhoneInfo = () => {
    ui.alert({
      title: 'Số điện thoại',
      message: user?.phone
        ? `Số điện thoại đang liên kết: ${user.phone}`
        : 'Tài khoản này đăng nhập qua Email. Để liên kết số điện thoại SMS, hãy thực hiện trên ứng dụng Locket di động.',
      buttons: [{ label: 'Đã hiểu', bold: true }],
    });
  };

  const logout = async () => {
    if (!await ui.confirm('Đăng xuất khỏi Locket?', 'Phiên đăng nhập trên máy chủ sẽ bị xóa.', 'Đăng xuất')) return;
    try { await api.logout(); } catch { /* dropped locally either way */ }
    onSignOut();
  };

  const readReceiptsOn = !settings.ghostRead;

  return (
    <>
      <Navbar title="Cài đặt" onBack={() => nav.pop(view.id)} />
      <div className="view-scroll settings-v2-scroll">
        {/* 1. Thiết lập tiện ích (matches 1761) */}
        <div className="ios-settings-head"><Icon name="widget" /> Thiết lập tiện ích</div>
        <div className="group ios-settings-group">
          <button type="button" className="cell" onClick={() => openWidgetGuideSheet(user)}>
            <span className="ic"><Icon name="widgetPlus" /></span>
            <span className="grow">Cách thêm tiện ích</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={openWallpaperSheet}>
            <span className="ic"><Icon name="wallpaper" /></span>
            <span className="grow">Hình nền Màn hình khóa<span className="sub">Ảnh 9:19.5 động + chuỗi cho iOS Shortcuts</span></span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={openScheduledSheet}>
            <span className="ic"><Icon name="clockSchedule" /></span>
            <span className="grow">Locket hẹn giờ<span className="sub">Xem &amp; quản lý khoảnh khắc chờ đăng tự động</span></span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        {/* 2. Tổng quát (matches 1761) */}
        <div className="ios-settings-head"><Icon name="userCircle" /> Tổng quát</div>
        <div className="group ios-settings-group">
          <button type="button" className="cell" onClick={openNotificationsPrefSheet}>
            <span className="ic"><Icon name="bellFill" /></span>
            <span className="grow">Thông báo</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={openBirthdateSheet}>
            <span className="ic"><Icon name="cake" /></span>
            <span className="grow">Sửa ngày sinh</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={editName}>
            <span className="ic"><Icon name="aa" /></span>
            <span className="grow">Sửa tên</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => avatarInputRef.current?.click()}>
            <span className="ic"><Icon name="userCircle" /></span>
            <span className="grow">Chỉnh sửa ảnh đại diện</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={showPhoneInfo}>
            <span className="ic"><Icon name="phoneFill" /></span>
            <span className="grow">Số điện thoại</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openEmailSheet(user?.email)}>
            <span className="ic"><Icon name="mailFill" /></span>
            <span className="grow">{user?.email ? 'Đổi địa chỉ email' : 'Thêm địa chỉ email'}</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openPasswordSheet(user?.email)}>
            <span className="ic"><Icon name="lockFill" /></span>
            <span className="grow">Đổi mật khẩu</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        {/* 3. Hỗ trợ (matches 1761 & 1701) */}
        <div className="ios-settings-head"><Icon name="infoCircleFill" /> Hỗ trợ</div>
        <div className="group ios-settings-group">
          <button type="button" className="cell" onClick={() => openInfoSheet('help')}>
            <span className="ic"><Icon name="infoCircleFill" /></span>
            <span className="grow">Trung tâm trợ giúp</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openInfoSheet('parents')}>
            <span className="ic"><Icon name="parents" /></span>
            <span className="grow">Trung tâm phụ huynh</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openInfoSheet('safety')}>
            <span className="ic"><Icon name="shieldCheckFill" /></span>
            <span className="grow">Trung tâm an toàn</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openFeedbackSheet('bug')}>
            <span className="ic"><Icon name="alertCircleFill" /></span>
            <span className="grow">Báo cáo sự cố</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openFeedbackSheet('suggestion')}>
            <span className="ic"><Icon name="chatPlusFill" /></span>
            <span className="grow">Gửi đề xuất</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={restorePurchases} disabled={restoring}>
            <span className="ic"><Icon name="restoreDollar" /></span>
            <span className="grow">Khôi phục đơn hàng</span>
            {restoring ? <span className="spinner" /> : <span className="chev"><Icon name="chevRight" /></span>}
          </button>
        </div>

        {/* 4. Riêng tư & bảo mật (matches 1701) */}
        <div className="ios-settings-head"><Icon name="lockFill" /> Riêng tư &amp; bảo mật</div>
        <div className="group ios-settings-group">
          <button type="button" className="cell" onClick={openBlockedAccountsSheet}>
            <span className="ic"><Icon name="banCircle" /></span>
            <span className="grow">Tài khoản đã bị chặn</span>
            {blockedCount > 0 ? <span className="val">{blockedCount}</span> : null}
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <div className="cell">
            <span className="ic"><Icon name="chatCheckFill" /></span>
            <span className="grow">Gửi xác nhận đã đọc</span>
            <button
              type="button"
              className="switch gold-switch pressable"
              role="switch"
              aria-checked={readReceiptsOn ? 'true' : 'false'}
              aria-label="Gửi xác nhận đã đọc"
              onClick={() => setSetting('ghostRead', readReceiptsOn)}
            />
          </div>
          <Toggle
            k="ghostView"
            title="Chế độ xem ẩn danh (Ghost View)"
            sub="Xem ảnh bạn bè không gửi trạng thái Đã xem lên Locket"
            icon="ghost"
            onChange={change}
          />
          <button type="button" className="cell" onClick={() => ui.sheet(() => <PrivacyDataSheet />, { full: true, className: 'sheet-dark-elevated' })}>
            <span className="ic"><Icon name="handRaisedFill" /></span>
            <span className="grow">Quyền riêng tư và dữ liệu</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        {/* 5. Giới thiệu (matches 1701) */}
        <div className="ios-settings-head"><Icon name="heart" /> Giới thiệu</div>
        <div className="group ios-settings-group">
          <a className="cell" href="https://www.tiktok.com/@locketcamera" target="_blank" rel="noopener noreferrer">
            <span className="ic"><Icon name="tiktok" /></span>
            <span className="grow">TikTok</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </a>
          <a className="cell" href="https://www.instagram.com/locketcamera" target="_blank" rel="noopener noreferrer">
            <span className="ic"><Icon name="instagram" /></span>
            <span className="grow">Instagram</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </a>
          <a className="cell" href="https://x.com/locketcamera" target="_blank" rel="noopener noreferrer">
            <span className="ic"><Icon name="xLogo" /></span>
            <span className="grow">X (Twitter)</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </a>
          <button type="button" className="cell" onClick={shareInvite}>
            <span className="ic"><Icon name="share" /></span>
            <span className="grow">Chia sẻ Locket</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openFeedbackSheet('suggestion')}>
            <span className="ic"><Icon name="starFill" /></span>
            <span className="grow">Đánh giá Locket</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
          <button type="button" className="cell" onClick={() => openInfoSheet('terms')}>
            <span className="ic"><Icon name="signature" /></span>
            <span className="grow">Điều khoản dịch vụ</span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        {/* 6. Tùy chọn Máy ảnh Web */}
        <div className="ios-settings-head"><Icon name="camera" /> Tùy chọn Máy ảnh</div>
        <div className="group ios-settings-group">
          <Appearance />
          <Toggle k="mirrorFront" title="Lật ảnh camera trước" sub="Lưu ảnh selfie đúng chiều gương" icon="camera" onChange={change} />
          <Toggle k="recordAudio" title="Ghi âm khi quay video" sub="Thu âm thanh khi nhấn giữ quay" icon="mic" onChange={change} />
          <Toggle k="saveAfterSend" title="Tự lưu về máy sau khi gửi" icon="download" onChange={change} />
          <Toggle k="filmDateStamp" title="Dấu ngày kiểu máy ảnh cổ" sub="In dấu ngày màu cam neon (’26 11 29) khi chụp ảnh" icon="film" onChange={change} />
          <Toggle k="watermark" title="Hiện watermark Locket" sub="Chữ ký nhỏ trên khung chủ đề & Video Recap (đồng bộ theo tài khoản)" icon="sparkles" onChange={change} />
          <button type="button" className="cell" onClick={openIosCameraPermissionGuide}>
            <span className="ic"><Icon name="shieldCheckFill" /></span>
            <span className="grow">Không hỏi lại quyền Camera (iPhone)<span className="sub">Cách bật &ldquo;Cho phép&rdquo; 1 lần duy nhất trên iOS Safari/PWA</span></span>
            <span className="chev"><Icon name="chevRight" /></span>
          </button>
        </div>

        {/* 7. Đăng xuất */}
        <div className="group ios-settings-group" style={{ marginTop: 22 }}>
          <button type="button" className="cell danger" onClick={logout}>
            <span className="ic"><Icon name="logout" /></span>
            <span className="grow">Đăng xuất</span>
          </button>
        </div>

        <p className="footnote">{footerCredit || 'Ứng dụng web không chính thức. Token đăng nhập chỉ nằm trên máy chủ của bạn.'}</p>
        <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={onAvatarFile} />
      </div>
    </>
  );
}
