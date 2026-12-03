// Modular iOS Floating Bottom Navigation for Home Camera & Feed views.
// Keeps touch targets >= 44x44px, uniform 22px Lucide icons, and zero viewfinder overlap.
import { AppIcon } from '../icons/AppIcon.jsx';

export function CameraBottomDock({ chatEnabled, unread, onOpenMemories, onGoCamera, onOpenChat }) {
  return (
    <nav className="camera-dock" aria-label="Điều hướng chính">
      <div className="dock-pill">
        <button type="button" className="dock-tab pressable" aria-label="Kỷ niệm" onClick={onOpenMemories}>
          <AppIcon name="calendar" size={22} strokeWidth={1.9} />
        </button>
        <button type="button" className="dock-tab active pressable" aria-label="Máy ảnh" onClick={onGoCamera}>
          <AppIcon name="homeFill" size={22} strokeWidth={1.8} />
        </button>
        {chatEnabled ? (
          <button type="button" className="dock-tab pressable" aria-label="Tin nhắn" onClick={onOpenChat}>
            <AppIcon name="chat" size={22} strokeWidth={1.9} />
            {unread ? <i className="badge">{unread > 9 ? '9+' : unread}</i> : null}
          </button>
        ) : null}
      </div>
    </nav>
  );
}

export function FeedBottomDock({ chatEnabled, unread, onOpenGrid, onOpenMemories, onGoCamera, onOpenChat, onOpenMore }) {
  return (
    <nav className="feednav" aria-label="Điều hướng bảng tin">
      <button type="button" data-act="grid" className="dock-circle pressable" aria-label="Tất cả khoảnh khắc" onClick={onOpenGrid}>
        <AppIcon name="grid" size={22} strokeWidth={1.9} />
      </button>
      <div className="dock-pill feed-dock-pill">
        <button type="button" data-act="memories" className="dock-tab pressable" aria-label="Kỷ niệm" onClick={onOpenMemories}>
          <AppIcon name="calendar" size={22} strokeWidth={1.9} />
        </button>
        <button type="button" className="shutter-mini pressable" aria-label="Về camera" onClick={onGoCamera} />
        {chatEnabled ? (
          <button type="button" data-act="chat" className="dock-tab pressable" aria-label="Tin nhắn" onClick={onOpenChat}>
            <AppIcon name="chat" size={22} strokeWidth={1.9} />
            {unread ? <i className="badge">{unread > 9 ? '9+' : unread}</i> : null}
          </button>
        ) : null}
      </div>
      <button type="button" className="dock-circle pressable" aria-label="Chia sẻ & Tùy chọn" onClick={onOpenMore}>
        <AppIcon name="share" size={21} strokeWidth={1.9} />
      </button>
    </nav>
  );
}
