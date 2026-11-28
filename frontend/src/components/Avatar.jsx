import { useEffect, useId, useState } from 'react';
import { initials, thumb } from '../lib/format.js';

const SEAL_PATH = 'M12 1.4c1 0 1.8.7 2.6 1 .9.4 2 .1 2.7.7.7.6 1 1.6 1.5 2.4.5.7 1.6 1 1.9 1.8.3.9-.2 1.9 0 2.8.2.9.9 1.7.7 2.6-.2.9-1.2 1.5-1.6 2.3-.4.8-.3 1.9-1 2.6-.6.6-1.7.6-2.5 1-.8.4-1.4 1.4-2.3 1.6-.9.2-1.8-.3-2.7-.3s-1.8.5-2.7.3c-.9-.2-1.5-1.2-2.3-1.6-.8-.4-1.9-.4-2.5-1-.7-.7-.6-1.8-1-2.6-.4-.8-1.4-1.4-1.6-2.3-.2-.9.5-1.7.7-2.6.2-.9-.3-1.9 0-2.8.3-.8 1.4-1.1 1.9-1.8.5-.8.8-1.8 1.5-2.4.7-.6 1.8-.3 2.7-.7.8-.3 1.6-1 2.6-1z';
const HEART_CUTOUT_PATH = 'M12 16.4c-.3 0-.6-.1-.8-.3-2.3-1.9-4.3-3.6-4.3-5.8 0-1.6 1.3-2.9 2.9-2.9.8 0 1.6.4 2.2 1.1.6-.7 1.4-1.1 2.2-1.1 1.6 0 2.9 1.3 2.9 2.9 0 2.2-2 3.9-4.3 5.8-.2.2-.5.3-.8.3z';

export function GoldBadgeMark({ user, show, size = 16, className = '' }) {
  const visible = show !== undefined ? Boolean(show) : user?.badge === 'locket_gold';
  if (!visible) return null;
  return (
    <span
      className={`gold-badge-mark ${className}`}
      style={{ width: size, height: size }}
      title="Thành viên Locket Gold"
      aria-label="Huy hiệu Locket Gold"
    >
      <svg viewBox="0 0 24 24" width={size} height={size}>
        <path d={SEAL_PATH} fill="#ffc72c" />
        <path d={HEART_CUTOUT_PATH} fill="#19191b" />
      </svg>
    </span>
  );
}

export function GoldCircularStamp({ since }) {
  const yr = since || new Date().getFullYear();
  const uid = useId();
  const topId = `goldArcTop-${uid}`;
  const botId = `goldArcBot-${uid}`;
  const gradId = `stampHeartG-${uid}`;
  return (
    <div className="gold-stamp" aria-label={`Locket Gold Since ${yr}`}>
      <svg viewBox="0 0 110 110" className="gold-stamp-svg">
        <defs>
          <path id={topId} d="M 20,55 A 35,35 0 0,1 90,55" />
          <path id={botId} d="M 12,55 A 43,43 0 0,0 98,55" />
        </defs>
        <circle cx="55" cy="55" r="50" fill="none" stroke="rgba(255, 199, 44, 0.28)" strokeWidth="1" />
        <text fill="#f7c948" fontSize="9.2" fontWeight="900" letterSpacing="1.6">
          <textPath href={`#${topId}`} startOffset="50%" textAnchor="middle">LOCKET GOLD</textPath>
        </text>
        <text fill="#d9a528" fontSize="8.6" fontWeight="800" letterSpacing="1.4">
          <textPath href={`#${botId}`} startOffset="50%" textAnchor="middle">{`• SINCE ${yr} •`}</textPath>
        </text>
      </svg>
      <span className="gold-stamp-core" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 48 48" fill="none">
          <defs>
            <radialGradient id={gradId} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#fff9c4" />
              <stop offset="44%" stopColor="#facc15" />
              <stop offset="85%" stopColor="#ca8a04" />
              <stop offset="100%" stopColor="#78350f" />
            </radialGradient>
          </defs>
          <path
            d="M24 41.5c-.9 0-1.7-.3-2.4-.9C13.1 33.4 5.5 26.8 5.5 18.2 5.5 12 10.3 7.2 16.4 7.2c3.2 0 5.9 1.4 7.6 3.7 1.7-2.3 4.4-3.7 7.6-3.7 6.1 0 10.9 4.8 10.9 11 0 8.6-7.6 15.2-16.1 22.4-.7.6-1.5.9-2.4.9z"
            fill={`url(#${gradId})`}
          />
          <ellipse cx="16.5" cy="14.5" rx="4.4" ry="2.1" transform="rotate(-28 16.5 14.5)" fill="rgba(255,255,255,0.6)" />
        </svg>
      </span>
    </div>
  );
}

export function Avatar({ user, className = '', size, goldBadge }) {
  const src = user?.avatar ? thumb(user.avatar, 128) : null;
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  const style = size ? { '--s': `${size}px` } : undefined;
  const showGold = goldBadge !== undefined ? Boolean(goldBadge) : user?.badge === 'locket_gold';
  return (
    <span className={`avatar ${showGold ? 'gold-ring' : ''} ${className}`} style={style}>
      {src && !broken ? <img src={src} alt="" decoding="async" draggable="false" onError={() => setBroken(true)} /> : initials(user)}
      {showGold ? (
        <i className="avatar-gold-seal" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="100%" height="100%">
            <path d={SEAL_PATH} fill="#ffc72c" stroke="#19191b" strokeWidth="1.2" />
            <path d={HEART_CUTOUT_PATH} fill="#19191b" />
          </svg>
        </i>
      ) : null}
    </span>
  );
}
