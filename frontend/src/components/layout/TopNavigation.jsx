// Modular iOS Topbar for Home (Camera + Feed):
// Left Updates/Notifications circle · Center Friends/Filter glass pill · Right User Avatar.
import { Avatar, GoldBadgeMark } from '../Avatar.jsx';
import { AppIcon } from '../icons/AppIcon.jsx';

export function TopNavigation({
  user,
  showGoldBadge,
  friendsCount,
  notifUnread,
  view,
  who,
  filterLabel,
  ghostView,
  onOpenNotifications,
  onOpenFriends,
  onOpenFilter,
  onOpenProfile,
}) {
  return (
    <header className="topbar">
      <button
        type="button"
        data-act="updates"
        className="topbar-circle pressable"
        aria-label="Thông báo & Cập nhật"
        onClick={onOpenNotifications}
      >
        <AppIcon name="megaphone" size={20} strokeWidth={1.9} />
        {notifUnread ? <i className="badge">{notifUnread > 9 ? '9+' : notifUnread}</i> : null}
      </button>

      <div className="topbar-center">
        <button type="button" className="pill pill-friends" onClick={onOpenFriends}>
          <AppIcon name="people" size={18} strokeWidth={1.9} />
          <span>{friendsCount ? `${friendsCount} người bạn` : 'Thêm bạn bè'}</span>
        </button>

        <button type="button" className="pill pill-filter" onClick={(e) => onOpenFilter(e.currentTarget)}>
          <span className="name-with-badge">
            {filterLabel}
            {who ? <GoldBadgeMark user={who} size={15} /> : null}
          </span>
          <AppIcon name="chevDown" size={16} strokeWidth={2.1} />
        </button>

        {ghostView && view === 'feed' ? (
          <span className="ghost-view-pill" title="Chế độ Ghost View đang bật — xem ảnh bạn bè không gửi thông báo đã xem">
            <AppIcon name="ghost" size={14} strokeWidth={2} /> Ẩn danh
          </span>
        ) : null}
      </div>

      <button
        type="button"
        data-act="profile"
        className="topbar-avatar-btn pressable"
        aria-label="Hồ sơ"
        onClick={onOpenProfile}
      >
        <Avatar user={user} goldBadge={showGoldBadge} />
      </button>
    </header>
  );
}
