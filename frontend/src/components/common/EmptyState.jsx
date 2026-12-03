// Unified iOS Empty / Error state view used across Feed, Memories, Friends, Chat, and Notifications.
import { AppIcon } from '../icons/AppIcon.jsx';

export function EmptyState({ icon = 'info', tone = '', title, text, action, onAction, children }) {
  return (
    <div className="empty ios-empty-state">
      <span className={`state-ic ${tone}`} aria-hidden="true">
        <AppIcon name={icon} size={26} strokeWidth={1.8} />
      </span>
      {title ? <b>{title}</b> : null}
      {text ? <span>{text}</span> : null}
      {action ? (
        <button
          type="button"
          className={`btn btn-${tone === 'error' ? 'secondary' : 'tinted'} btn-sm`}
          onClick={onAction}
        >
          {action}
        </button>
      ) : null}
      {children}
    </div>
  );
}
