import { useEffect, useId, useState } from 'react';
import { initials, thumb } from '../lib/format.js';

// Soft rounded heart path matching native iOS Locket Gold badge
const ROUNDED_HEART_PATH = 'M12 17.35c-.38 0-.74-.14-1.02-.4-2.7-2.42-5.18-4.58-5.18-7.45 0-2.16 1.66-3.8 3.74-3.8 1.08 0 2.02.48 2.46 1.24.44-.76 1.38-1.24 2.46-1.24 2.08 0 3.74 1.64 3.74 3.8 0 2.87-2.48 5.03-5.18 7.45-.28.26-.64.4-1.02.4z';

export function GoldBadgeMark({ user, show, size = 16, className = '' }) {
  const uid = useId();
  const visible = show !== undefined ? Boolean(show) : user?.badge === 'locket_gold';
  if (!visible) return null;
  const gradId = `goldMarkGrad-${uid}`;
  const shineId = `goldMarkShine-${uid}`;
  return (
    <span
      className={`gold-badge-mark ${className}`}
      style={{ width: size, height: size }}
      title="Thành viên Locket Gold"
      aria-label="Huy hiệu Locket Gold"
    >
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none">
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE484" />
            <stop offset="52%" stopColor="#E8A838" />
            <stop offset="100%" stopColor="#B87A14" />
          </linearGradient>
          <radialGradient id={shineId} cx="32%" cy="24%" r="65%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.48)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>
        <circle cx="12" cy="12" r="11" fill={`url(#${gradId})`} />
        <circle cx="12" cy="12" r="11" fill={`url(#${shineId})`} />
        <path d={ROUNDED_HEART_PATH} fill="#1A1200" />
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
        <circle cx="55" cy="55" r="50" fill="none" stroke="rgba(245, 184, 65, 0.34)" strokeWidth="1" />
        <text fill="#FFE484" fontSize="9.2" fontWeight="900" letterSpacing="1.6">
          <textPath href={`#${topId}`} startOffset="50%" textAnchor="middle">LOCKET GOLD</textPath>
        </text>
        <text fill="#E8A838" fontSize="8.6" fontWeight="800" letterSpacing="1.4">
          <textPath href={`#${botId}`} startOffset="50%" textAnchor="middle">{`• SINCE ${yr} •`}</textPath>
        </text>
      </svg>
      <span className="gold-stamp-core" aria-hidden="true">
        <svg width="24" height="24" viewBox="0 0 48 48" fill="none">
          <defs>
            <radialGradient id={gradId} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFF5C4" />
              <stop offset="44%" stopColor="#FFE07D" />
              <stop offset="78%" stopColor="#E8A838" />
              <stop offset="100%" stopColor="#B87A14" />
            </radialGradient>
          </defs>
          <path
            d="M24 41.5c-.9 0-1.7-.3-2.4-.9C13.1 33.4 5.5 26.8 5.5 18.2 5.5 12 10.3 7.2 16.4 7.2c3.2 0 5.9 1.4 7.6 3.7 1.7-2.3 4.4-3.7 7.6-3.7 6.1 0 10.9 4.8 10.9 11 0 8.6-7.6 15.2-16.1 22.4-.7.6-1.5.9-2.4.9z"
            fill={`url(#${gradId})`}
          />
          <ellipse cx="16.5" cy="14.5" rx="4.4" ry="2.1" transform="rotate(-28 16.5 14.5)" fill="rgba(255,255,255,0.62)" />
        </svg>
      </span>
    </div>
  );
}

export function Avatar({ user, className = '', size, goldBadge }) {
  const src = user?.avatar ? thumb(user.avatar, size && size > 64 ? 360 : 128) : null;
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  const style = size ? { '--s': `${size}px` } : undefined;
  const showGold = goldBadge !== undefined ? Boolean(goldBadge) : user?.badge === 'locket_gold';
  const sizeClass = size && size >= 72 ? 'is-lg' : size && size <= 26 ? 'is-xs' : '';
  return (
    <span className={`avatar ${showGold ? 'gold-ring' : ''} ${sizeClass} ${className}`} style={style}>
      <span className="avatar-inner">
        {src && !broken ? <img src={src} alt="" decoding="async" draggable="false" onError={() => setBroken(true)} /> : initials(user)}
      </span>
      {showGold ? (
        <i className="avatar-gold-seal" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none">
            <path d={ROUNDED_HEART_PATH} fill="#1A1200" />
          </svg>
        </i>
      ) : null}
    </span>
  );
}
