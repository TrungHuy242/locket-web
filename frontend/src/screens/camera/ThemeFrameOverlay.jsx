// Live decorative frame overlay & ambient sparkles for Locket Gold Camera Themes.
// Renders crisp SVG vector frames on the live camera viewfinder AND miniature preview cards
// matching renderThemedPhotoCanvas() 1:1 without interfering with pointer/touch controls.
import { useId } from 'react';

export function FourPointStarSvg({ size = 18, color = '#FFE484', className = '' }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none" aria-hidden="true">
      <path
        d="M12 1.2L14.55 9.45L22.8 12L14.55 14.55L12 22.8L9.45 14.55L1.2 12L9.45 9.45L12 1.2Z"
        fill={color}
      />
    </svg>
  );
}

export function StrawberrySvg({ size = 24, className = '' }) {
  const uid = useId();
  const gid = `berryGrad-${uid}`;
  return (
    <svg viewBox="0 0 36 38" width={size} height={size} className={className} fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="35%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FF7597" />
          <stop offset="55%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#9F1239" />
        </radialGradient>
      </defs>
      <path
        d="M18 35.5C11 30.2 5.5 23.8 5.5 16.5C5.5 11.4 9.3 8.8 14.2 8.8H21.8C26.7 8.8 30.5 11.4 30.5 16.5C30.5 23.8 25 30.2 18 35.5Z"
        fill={`url(#${gid})`}
      />
      <ellipse cx="12.5" cy="15.5" rx="2.4" ry="4.5" transform="rotate(-18 12.5 15.5)" fill="rgba(255,240,245,0.34)" />
      <g fill="#FDE68A">
        <ellipse cx="13" cy="15" rx="0.9" ry="1.4" />
        <ellipse cx="18.2" cy="14.2" rx="0.9" ry="1.4" />
        <ellipse cx="23.2" cy="15.5" rx="0.9" ry="1.4" />
        <ellipse cx="12.2" cy="21" rx="0.9" ry="1.4" />
        <ellipse cx="18" cy="20.4" rx="0.9" ry="1.4" />
        <ellipse cx="23.5" cy="21.4" rx="0.9" ry="1.4" />
        <ellipse cx="15.2" cy="26.8" rx="0.9" ry="1.4" />
        <ellipse cx="20.8" cy="26.8" rx="0.9" ry="1.4" />
        <ellipse cx="18" cy="31" rx="0.85" ry="1.3" />
      </g>
      <path
        d="M18 9.2C14.5 5.6 10.5 6.4 8.2 9.4C11.4 10.4 14.4 10.4 18 9.2ZM18 9.2C21.5 5.6 25.5 6.4 27.8 9.4C24.6 10.4 21.6 10.4 18 9.2ZM18 9.2C16.2 11.2 15.6 12.6 18 13.8C20.4 12.6 19.8 11.2 18 9.2Z"
        fill="#22C55E"
        stroke="#15803D"
        strokeWidth="0.7"
      />
      <path d="M18 8.6C18.4 5.8 19.6 4.2 21.2 3.2" stroke="#16A34A" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function PastelBowSvg({ size = 28, className = '' }) {
  const uid = useId();
  const gid = `bowGrad-${uid}`;
  return (
    <svg viewBox="0 0 48 36" width={size} height={Math.round(size * 0.75)} className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="4" y1="6" x2="44" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE0EC" />
          <stop offset="50%" stopColor="#FFB3D1" />
          <stop offset="100%" stopColor="#F48FB1" />
        </linearGradient>
      </defs>
      <path
        d="M21 16.5C18 22.5 14.5 27.5 12 32M27 16.5C30 22.5 33.5 27.5 36 32"
        stroke="#F48FB1"
        strokeWidth="4.4"
        strokeLinecap="round"
      />
      <path
        d="M21 17C18.2 22.4 15 27.2 12.8 31M27 17C29.8 22.4 33 27.2 35.2 31"
        stroke="rgba(255,255,255,0.62)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M22.5 15C16.5 6.5 4.5 7.8 5.8 15.8C7 22.8 16.8 21.2 22.5 16.6Z"
        fill={`url(#${gid})`}
        stroke="#DB5B8D"
        strokeWidth="1.4"
      />
      <path
        d="M25.5 15C31.5 6.5 43.5 7.8 42.2 15.8C41 22.8 31.2 21.2 25.5 16.6Z"
        fill={`url(#${gid})`}
        stroke="#DB5B8D"
        strokeWidth="1.4"
      />
      <ellipse cx="24" cy="15.8" rx="4.2" ry="3.8" fill="#F8A5C2" stroke="#DB5B8D" strokeWidth="1.3" />
      <ellipse cx="22.8" cy="14.5" rx="1.6" ry="0.9" transform="rotate(-20 22.8 14.5)" fill="rgba(255,255,255,0.68)" />
    </svg>
  );
}

// Ambient floating sparkle dust for Gold Luxe / Midnight camera screens
export function ThemeSparkleField({ theme, mini = false }) {
  if (!theme?.sparkles) return null;
  const isMidnight = theme.id === 'midnight';
  const color = isMidnight ? '#BFD5FF' : '#FFE484';
  const dots = mini
    ? [
      { top: '12%', left: '14%', s: 7, d: '0s' },
      { top: '18%', right: '14%', s: 6, d: '0.8s' },
      { bottom: '20%', left: '12%', s: 5, d: '1.4s' },
      { bottom: '16%', right: '16%', s: 7, d: '0.4s' },
    ]
    : [
      { top: '10%', left: '11%', s: 12, d: '0s' },
      { top: '14%', right: '13%', s: 10, d: '0.9s' },
      { top: '28%', left: '5%', s: 8, d: '1.7s' },
      { top: '34%', right: '6%', s: 9, d: '0.4s' },
      { bottom: '26%', left: '9%', s: 11, d: '1.2s' },
      { bottom: '22%', right: '10%', s: 13, d: '0.6s' },
      { bottom: '12%', left: '24%', s: 8, d: '2.0s' },
      { bottom: '14%', right: '26%', s: 9, d: '1.5s' },
    ];

  return (
    <div className={`theme-sparkle-field ${mini ? 'is-mini' : ''}`} aria-hidden="true">
      {dots.map((p, idx) => (
        <span
          key={idx}
          className="theme-sparkle-star"
          style={{
            top: p.top,
            bottom: p.bottom,
            left: p.left,
            right: p.right,
            animationDelay: p.d,
          }}
        >
          <FourPointStarSvg size={p.s} color={color} />
        </span>
      ))}
    </div>
  );
}

/**
 * Live Viewfinder Frame Overlay — renders inside `.viewfinder` (pointer-events: none)
 * so the user previews Gold Luxe / Berry / Coquette / Film35 / Polaroid borders live!
 * Set `mini={true}` when used inside compact preview cards in GoldSheets.
 */
export function LiveThemeFrameOverlay({ theme, enabled = true, mini = false }) {
  const style = theme?.frameStyle;
  if (!enabled || !style) return null;

  if (style === 'gold_luxe') {
    const sLg = mini ? 11 : 17;
    const sSm = mini ? 8 : 11;
    return (
      <div className={`vf-theme-frame frame-gold-luxe ${mini ? 'is-mini' : ''}`} aria-hidden="true">
        <span className="vf-gold-pinstripe outer" />
        <span className="vf-gold-pinstripe inner" />
        <span className="vf-frame-orn star-tc"><FourPointStarSvg size={sLg} color="#FFF2B8" /></span>
        <span className="vf-frame-orn star-bc"><FourPointStarSvg size={sSm} color="#FFE484" /></span>
        <span className="vf-frame-orn star-lm"><FourPointStarSvg size={sSm} color="#FFE484" /></span>
        <span className="vf-frame-orn star-rm"><FourPointStarSvg size={sLg - 3} color="#FFF2B8" /></span>
        {mini ? (
          <>
            <span className="vf-frame-orn star-tl"><FourPointStarSvg size={10} color="#FFE484" /></span>
            <span className="vf-frame-orn star-br"><FourPointStarSvg size={10} color="#FFE484" /></span>
          </>
        ) : null}
        <span className="vf-gold-dust d1" />
        <span className="vf-gold-dust d2" />
        <span className="vf-gold-dust d3" />
        <span className="vf-gold-dust d4" />
      </div>
    );
  }

  if (style === 'berry') {
    const sz = mini ? 16 : 24;
    return (
      <div className={`vf-theme-frame frame-berry ${mini ? 'is-mini' : ''}`} aria-hidden="true">
        <span className="vf-lace-ring berry-lace" />
        <span className="vf-frame-orn berry-t1"><StrawberrySvg size={sz} /></span>
        <span className="vf-frame-orn berry-t2"><StrawberrySvg size={sz - 3} /></span>
        <span className="vf-frame-orn berry-b1"><StrawberrySvg size={sz - 2} /></span>
        <span className="vf-frame-orn berry-b2"><StrawberrySvg size={sz} /></span>
        <span className="vf-frame-orn berry-sp1"><FourPointStarSvg size={mini ? 8 : 12} color="#FF9BB3" /></span>
        <span className="vf-frame-orn berry-sp2"><FourPointStarSvg size={mini ? 7 : 11} color="#FFD1DC" /></span>
      </div>
    );
  }

  if (style === 'coquette') {
    const sz = mini ? 18 : 28;
    return (
      <div className={`vf-theme-frame frame-coquette ${mini ? 'is-mini' : ''}`} aria-hidden="true">
        <span className="vf-lace-ring coq-lace" />
        <span className="vf-frame-orn coq-c-tl"><PastelBowSvg size={sz} /></span>
        <span className="vf-frame-orn coq-c-tr"><PastelBowSvg size={sz} /></span>
        <span className="vf-frame-orn coq-c-bl"><PastelBowSvg size={sz - 2} /></span>
        <span className="vf-frame-orn coq-c-br"><PastelBowSvg size={sz - 2} /></span>
      </div>
    );
  }

  if (style === 'film35') {
    return (
      <div className={`vf-theme-frame frame-film35 ${mini ? 'is-mini' : ''}`} aria-hidden="true">
        <span className="vf-film-rail-live left" />
        <span className="vf-film-rail-live right" />
      </div>
    );
  }

  if (style === 'polaroid') {
    return (
      <div className={`vf-theme-frame frame-polaroid ${mini ? 'is-mini' : ''}`} aria-hidden="true">
        <span className="vf-polaroid-rim" />
      </div>
    );
  }

  return null;
}
