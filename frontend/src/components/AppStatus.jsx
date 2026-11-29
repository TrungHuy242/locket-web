// App-level status: the offline / server-unreachable banner, smart Android/iOS PWA install banner,
// the "reconnected" signal, the "new version available" prompt from the service worker, and React error boundaries.
import { Component, useEffect, useRef, useState } from 'react';
import { Icon } from '../lib/icons.jsx';
import { applyUpdate, isIOS, isIOSSafari, promptInstall, pwaStore } from '../lib/pwa.js';
import { useApp } from '../store.js';
import { ui } from '../ui/overlays.jsx';
import { Button, StateView } from '../ui/kit.jsx';

export const RECONNECT_EVENT = 'locket:reconnect';
const INSTALL_DISMISS_KEY = 'locket.installDismissedAt';
const DISMISS_TTL_MS = 7 * 86400 * 1000;

function isInstallDismissed() {
  try {
    const ts = Number(localStorage.getItem(INSTALL_DISMISS_KEY) || 0);
    return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function openIosInstallGuide() {
  ui.sheet(() => (
    <div className="install-steps">
      <div className="sheet-title">Cài Locket về Màn hình chính</div>
      <div className="sheet-sub">
        {isIOSSafari
          ? 'Làm theo 3 bước nhanh để mở Locket toàn màn hình & nhận thông báo Web Push như app thật trên iPhone:'
          : 'Hãy mở liên kết này bằng trình duyệt Safari trên iPhone, sau đó làm theo 3 bước:'}
      </div>
      <ol>
        <li>
          <span className="n">1</span>
          <span>Bấm nút <b>Chia sẻ</b> <span className="glyph"><Icon name="share" /></span> ở thanh công cụ dưới cùng của Safari.</span>
        </li>
        <li>
          <span className="n">2</span>
          <span>Vuốt lên và chọn <b>Thêm vào MH chính</b> (Add to Home Screen).</span>
        </li>
        <li>
          <span className="n">3</span>
          <span>Bấm <b>Thêm</b> (Add) ở góc trên phải rồi mở Locket từ Màn hình chính!</span>
        </li>
      </ol>
      <p>Khi mở từ Màn hình chính (iOS 16.4+), ứng dụng sẽ tự ẩn thanh địa chỉ và hỗ trợ nhận thông báo đẩy Web Push.</p>
    </div>
  ), { className: 'sheet-dark-elevated' });
}

export function AppStatus({ banner = true, showInstall = false }) {
  const online = pwaStore.use((s) => s.online);
  const serverDown = pwaStore.use((s) => s.serverDown);
  const updateReady = pwaStore.use((s) => s.updateReady);
  const installed = pwaStore.use((s) => s.installed);
  const installEvent = pwaStore.use((s) => s.installEvent);
  const wakingUp = useApp((s) => s.wakingUp);
  const [installDismissed, setInstallDismissed] = useState(isInstallDismissed);
  const [updateHidden, setUpdateHidden] = useState(false);
  const down = !online || serverDown;
  const wasDown = useRef(false);

  useEffect(() => {
    if (down) { wasDown.current = true; return; }
    if (wasDown.current) {
      wasDown.current = false;
      if (!wakingUp) ui.success('Đã kết nối lại');
      window.dispatchEvent(new Event(RECONNECT_EVENT));   // screens reload what they show
    }
  }, [down, wakingUp]);

  const dismissInstall = () => {
    setInstallDismissed(true);
    try { localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
  };

  const canShowInstall = showInstall && !installed && !installDismissed && !down && !wakingUp && !updateReady && (!!installEvent || isIOS);

  const onInstallClick = async () => {
    if (installEvent) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') ui.success('Đang cài đặt Locket về màn hình chính!');
      else dismissInstall();
    } else if (isIOS) {
      openIosInstallGuide();
    }
  };

  return (
    <>
      {wakingUp && banner ? (
        <div className="wake-pill" role="status" aria-live="polite">
          <i className="wake-dot" aria-hidden="true" />
          <span>{online ? 'Đang đồng bộ ngầm với máy chủ…' : 'Ngoại tuyến · Đang xem bản lưu'}</span>
        </div>
      ) : null}
      {down && banner && !wakingUp ? (
        <div className="net-banner" role="status">
          <Icon name="info" />
          <span>{!online ? 'Không có kết nối mạng. Sẽ tự cập nhật khi có mạng trở lại.' : 'Đang kết nối lại với máy chủ…'}</span>
        </div>
      ) : null}
      {updateReady && !updateHidden ? (
        <div className="update-pill" role="status">
          <Icon name="sparkles" />
          <span>Đã có bản cập nhật mới</span>
          <button type="button" className="upd-go" onClick={applyUpdate}>Cập nhật</button>
          <button type="button" className="upd-x" aria-label="Để sau" onClick={() => setUpdateHidden(true)}>
            <Icon name="closeSm" />
          </button>
        </div>
      ) : null}
      {canShowInstall ? (
        <div className="install-banner" role="region" aria-label="Tải ứng dụng về màn hình chính">
          <img className="ib-ic" src="/icons/icon-192.png" alt="" width="38" height="38" />
          <div className="ib-body">
            <b>Tải Locket về màn hình chính</b>
            <small>{isIOS ? 'Bấm Chia sẻ → Thêm vào MH chính' : 'Mở toàn màn hình mượt như app điện thoại'}</small>
          </div>
          <button type="button" className="ib-act pressable" onClick={onInstallClick}>
            {isIOS ? 'Hướng dẫn' : 'Cài đặt'}
          </button>
          <button type="button" className="ib-x" aria-label="Đóng" onClick={dismissInstall}>
            <Icon name="closeSm" />
          </button>
        </div>
      ) : null}
    </>
  );
}

export function OfflineScreen({ onRetry, busy }) {
  const online = pwaStore.use((s) => s.online);
  return (
    <div className="offline-screen">
      <img src="/icons/icon-192.png" alt="" width="72" height="72" />
      <b>{online ? 'Đang kết nối lại máy chủ…' : 'Bạn đang ngoại tuyến'}</b>
      <p>{online
        ? 'Máy chủ có thể đang khởi động lại sau bản cập nhật. Ứng dụng sẽ tự mở lại sau vài giây.'
        : 'Locket cần kết nối mạng để đăng nhập và tải khoảnh khắc. Ứng dụng sẽ tự mở lại khi có mạng.'}</p>
      <Button variant="primary" loading={busy} onClick={onRetry}>Thử lại ngay</Button>
    </div>
  );
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[Locket UI error]', error, info?.componentStack);
  }

  reset = () => { this.setState({ error: null }); };

  render() {
    if (!this.state.error) return this.props.children;
    const { inline = false, title = 'Đã xảy ra sự cố hiển thị', onClose } = this.props;
    if (inline) {
      return (
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
          <StateView icon="warning" tone="error" title={title}
            text="Màn hình này gặp lỗi bất ngờ. Bạn có thể thử mở lại hoặc đóng màn hình này."
            action="Thử lại" onAction={this.reset} />
          {onClose ? <Button variant="plain" size="sm" onClick={() => { this.reset(); onClose(); }}>Quay lại</Button> : null}
        </div>
      );
    }
    return (
      <div className="offline-screen">
        <img src="/icons/icon-192.png" alt="" width="72" height="72" />
        <b>{title}</b>
        <p>Ứng dụng vừa gặp lỗi không mong muốn. Hãy thử khôi phục hoặc tải lại trang.</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="secondary" onClick={this.reset}>Thử lại</Button>
          <Button variant="primary" onClick={() => window.location.reload()}>Tải lại</Button>
        </div>
      </div>
    );
  }
}
