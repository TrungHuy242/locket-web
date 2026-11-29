// Camera Themes ("Chủ đề máy ảnh") — Full-screen Locket Gold theming matching iOS Locket
// Supports full-screen camera radial gradients, synchronized frosted-glass pills & corner controls,
// Gold Luxe sparkle effects, and crisp 1020x1020 vector framed export (Gold Luxe, Berry, Coquette, Film 35mm, Polaroid).

export const CAMERA_THEMES = [
  {
    id: 'classic',
    name: 'Mặc định',
    shortName: 'Mặc định',
    free: true,
    swatch: '#26262a',
    sheetBg: 'linear-gradient(180deg, #27272a 0%, #141416 100%)',
    cardGrad: 'radial-gradient(120% 85% at 50% 0%, #24242a 0%, #0d0d10 100%)',
    shellBg: '#0d0d0f',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #1d1d22 0%, #0b0b0d 78%)',
    shutterRing: '#ffc629',
    shutterGlow: '0 0 14px rgba(255, 198, 41, 0.24)',
    accent: '#ffc629',
    pillBg: 'rgba(44, 44, 48, 0.74)',
    pillBorder: 'rgba(255, 255, 255, 0.12)',
    pillText: '#ffffff',
    vfBtnBg: 'rgba(20, 20, 24, 0.56)',
    vfBtnBorder: 'rgba(255, 255, 255, 0.16)',
    frameStyle: null,
    sparkles: false,
  },
  {
    id: 'gold_luxe',
    name: 'Gold Luxe',
    shortName: 'Gold Luxe',
    swatch: 'linear-gradient(135deg, #FFE484, #E8A838, #B87A14)',
    sheetBg: 'linear-gradient(180deg, #332610 0%, #140F05 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #443215 0%, #241A09 54%, #140F05 100%)',
    shellBg: '#140F05',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #332610 0%, #211809 50%, #140F05 100%)',
    shutterRing: '#F5B841',
    shutterGlow: '0 0 22px rgba(245, 184, 65, 0.58)',
    accent: '#FFE484',
    pillBg: 'rgba(66, 48, 18, 0.64)',
    pillBorder: 'rgba(255, 228, 132, 0.36)',
    pillText: '#FFF6D8',
    vfBtnBg: 'rgba(44, 32, 12, 0.58)',
    vfBtnBorder: 'rgba(255, 224, 125, 0.42)',
    frameStyle: 'gold_luxe',
    sparkles: true,
  },
  {
    id: 'berry',
    name: 'Berry',
    shortName: 'Berry',
    swatch: 'linear-gradient(135deg, #FF758F, #A4133C)',
    sheetBg: 'linear-gradient(180deg, #4A1C1A 0%, #1C0A09 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #592220 0%, #331312 56%, #1C0A09 100%)',
    shellBg: '#1C0A09',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #3D1816 0%, #2B100F 52%, #1C0A09 100%)',
    shutterRing: '#FF6B8B',
    shutterGlow: '0 0 20px rgba(255, 107, 139, 0.55)',
    accent: '#FF8FA8',
    pillBg: 'rgba(76, 26, 26, 0.64)',
    pillBorder: 'rgba(255, 152, 174, 0.34)',
    pillText: '#FFF0F3',
    vfBtnBg: 'rgba(56, 18, 18, 0.58)',
    vfBtnBorder: 'rgba(255, 152, 174, 0.38)',
    frameStyle: 'berry',
    sparkles: false,
  },
  {
    id: 'coquette',
    name: 'Coquette',
    shortName: 'Coquette',
    swatch: 'linear-gradient(135deg, #FFD1E1, #C96B8E)',
    sheetBg: 'linear-gradient(180deg, #4B2536 0%, #1A0C13 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #5B2D42 0%, #311724 56%, #1A0C13 100%)',
    shellBg: '#1A0C13',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #3B1E2B 0%, #2A141F 52%, #1A0C13 100%)',
    shutterRing: '#FFB3C6',
    shutterGlow: '0 0 20px rgba(255, 179, 198, 0.52)',
    accent: '#FFD1E0',
    pillBg: 'rgba(72, 34, 52, 0.64)',
    pillBorder: 'rgba(255, 206, 222, 0.36)',
    pillText: '#FFF5F8',
    vfBtnBg: 'rgba(54, 24, 38, 0.58)',
    vfBtnBorder: 'rgba(255, 206, 222, 0.4)',
    frameStyle: 'coquette',
    sparkles: false,
  },
  {
    id: 'midnight',
    name: 'Midnight',
    shortName: 'Midnight',
    swatch: 'linear-gradient(135deg, #6E9BFF, #162447)',
    sheetBg: 'linear-gradient(180deg, #1B2B52 0%, #070C18 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #223666 0%, #101A34 56%, #070B16 100%)',
    shellBg: '#070B16',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #162447 0%, #0D162C 52%, #070B16 100%)',
    shutterRing: '#7AA2FF',
    shutterGlow: '0 0 20px rgba(122, 162, 255, 0.52)',
    accent: '#A9C5FF',
    pillBg: 'rgba(24, 38, 72, 0.66)',
    pillBorder: 'rgba(147, 184, 255, 0.32)',
    pillText: '#EEF4FF',
    vfBtnBg: 'rgba(16, 27, 54, 0.6)',
    vfBtnBorder: 'rgba(147, 184, 255, 0.36)',
    frameStyle: null,
    sparkles: true,
  },
  {
    id: 'matcha',
    name: 'Matcha',
    shortName: 'Matcha',
    swatch: 'linear-gradient(135deg, #A3D9A5, #2D5A36)',
    sheetBg: 'linear-gradient(180deg, #27422D 0%, #0B150E 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #305238 0%, #1B3020 56%, #0B150E 100%)',
    shellBg: '#0B150E',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #1F3625 0%, #142418 52%, #0B150E 100%)',
    shutterRing: '#95D5B2',
    shutterGlow: '0 0 18px rgba(149, 213, 178, 0.48)',
    accent: '#B7E4C7',
    pillBg: 'rgba(30, 54, 36, 0.66)',
    pillBorder: 'rgba(167, 226, 188, 0.32)',
    pillText: '#F0FDF4',
    vfBtnBg: 'rgba(20, 38, 25, 0.6)',
    vfBtnBorder: 'rgba(167, 226, 188, 0.36)',
    frameStyle: null,
    sparkles: false,
  },
  {
    id: 'film35',
    name: 'Film 35mm',
    shortName: 'Film 35mm',
    swatch: 'linear-gradient(135deg, #FF9F1C, #2B241D)',
    sheetBg: 'linear-gradient(180deg, #2b241d 0%, #14110e 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #2c241c 0%, #120f0c 100%)',
    shellBg: '#120f0c',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #2b231b 0%, #17130f 55%, #0c0a08 100%)',
    shutterRing: '#ff9f1c',
    shutterGlow: '0 0 18px rgba(255, 159, 28, 0.5)',
    accent: '#ffb648',
    pillBg: 'rgba(38, 29, 20, 0.72)',
    pillBorder: 'rgba(255, 174, 72, 0.3)',
    pillText: '#ffefd6',
    vfBtnBg: 'rgba(32, 24, 16, 0.62)',
    vfBtnBorder: 'rgba(255, 174, 72, 0.36)',
    frameStyle: 'film35',
    sparkles: false,
  },
  {
    id: 'polaroid',
    name: 'Polaroid Instant',
    shortName: 'Polaroid',
    swatch: 'linear-gradient(135deg, #FAF7F2, #625D55)',
    sheetBg: 'linear-gradient(180deg, #4b4740 0%, #24221e 100%)',
    cardGrad: 'radial-gradient(125% 90% at 50% 0%, #5c574f 0%, #262420 100%)',
    shellBg: '#24221e',
    shellGrad: 'radial-gradient(120% 85% at 50% 0%, #423e38 0%, #2c2925 52%, #191714 100%)',
    shutterRing: '#fde047',
    shutterGlow: '0 0 16px rgba(253, 224, 71, 0.42)',
    accent: '#fef08a',
    pillBg: 'rgba(42, 39, 34, 0.68)',
    pillBorder: 'rgba(254, 240, 138, 0.28)',
    pillText: '#faf7f2',
    vfBtnBg: 'rgba(30, 28, 24, 0.6)',
    vfBtnBorder: 'rgba(254, 240, 138, 0.32)',
    frameStyle: 'polaroid',
    sparkles: false,
  },
];

// Backward-compatible aliases for earlier saved theme IDs
const LEGACY_THEME_MAP = {
  sand: 'gold_luxe',
  olive: 'matcha',
  sage: 'matcha',
};

export function getCameraTheme(themeId = 'classic', hasGold = false) {
  if (!hasGold) return CAMERA_THEMES[0];
  const resolved = LEGACY_THEME_MAP[themeId] || themeId;
  return CAMERA_THEMES.find((t) => t.id === resolved) || CAMERA_THEMES[0];
}

export function formatEditionDate(d = new Date()) {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function roundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverInRect(ctx, source, x, y, w, h, radius = 0) {
  const sw = source.videoWidth || source.width || 1020;
  const sh = source.videoHeight || source.height || 1020;
  const targetRatio = w / h;
  const srcRatio = sw / sh;
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;
  if (srcRatio > targetRatio) {
    cw = sh * targetRatio;
    sx = (sw - cw) / 2;
  } else {
    ch = sw / targetRatio;
    sy = (sh - ch) / 2;
  }
  ctx.save();
  if (radius > 0) {
    roundedRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  }
  ctx.drawImage(source, sx, sy, cw, ch, x, y, w, h);
  ctx.restore();
}

function drawVectorHeart(ctx, cx, cy, size, fill) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  const s = size;
  ctx.moveTo(0, s * 0.42);
  ctx.bezierCurveTo(-s * 0.56, s * 0.04, -s * 0.58, -s * 0.44, -s * 0.28, -s * 0.48);
  ctx.bezierCurveTo(-s * 0.1, -s * 0.5, 0, -s * 0.34, 0, -s * 0.22);
  ctx.bezierCurveTo(0, -s * 0.34, s * 0.1, -s * 0.5, s * 0.28, -s * 0.48);
  ctx.bezierCurveTo(s * 0.58, -s * 0.44, s * 0.56, s * 0.04, 0, s * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 4-point metallic sparkle star for Gold Luxe
function drawFourPointStar(ctx, cx, cy, outerR, fill, glowColor = 'rgba(255, 228, 132, 0.72)') {
  const innerR = outerR * 0.26;
  ctx.save();
  ctx.translate(cx, cy);
  if (glowColor) {
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = outerR * 0.65;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Scalloped lace border along a rectangle (for Berry & Coquette)
function drawScallopedLaceBorder(ctx, x, y, w, h, scallopR, strokeStyle, fillStyle = null, lineWidth = 2) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  if (fillStyle) ctx.fillStyle = fillStyle;
  const step = scallopR * 1.95;

  const drawEdge = (x1, y1, x2, y2, nx, ny) => {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const count = Math.max(2, Math.floor(dist / step));
    const actualStep = dist / count;
    const r = actualStep * 0.5;
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const cx = x1 + (x2 - x1) * t;
      const cy = y1 + (y2 - y1) * t;
      const baseAngle = Math.atan2(ny, nx);
      ctx.beginPath();
      ctx.arc(cx, cy, r, baseAngle - Math.PI / 2, baseAngle + Math.PI / 2);
      if (fillStyle) ctx.fill();
      ctx.stroke();
    }
  };

  const inset = scallopR * 1.1;
  drawEdge(x + inset, y, x + w - inset, y, 0, -1); // Top
  drawEdge(x + w, y + inset, x + w, y + h - inset, 1, 0); // Right
  drawEdge(x + w - inset, y + h, x + inset, y + h, 0, 1); // Bottom
  drawEdge(x, y + h - inset, x, y + inset, -1, 0); // Left
  ctx.restore();
}

// Crisp vector strawberry motif (Berry theme)
function drawStrawberry(ctx, cx, cy, size, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const s = size;

  // Berry body
  const grad = ctx.createRadialGradient(-s * 0.12, -s * 0.14, s * 0.06, 0, 0, s * 0.55);
  grad.addColorStop(0, '#FF6B8B');
  grad.addColorStop(0.55, '#E11D48');
  grad.addColorStop(1, '#9F1239');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.48);
  ctx.bezierCurveTo(-s * 0.44, s * 0.22, -s * 0.46, -s * 0.26, -s * 0.2, -s * 0.34);
  ctx.bezierCurveTo(-s * 0.06, -s * 0.38, s * 0.06, -s * 0.38, s * 0.2, -s * 0.34);
  ctx.bezierCurveTo(s * 0.46, -s * 0.26, s * 0.44, s * 0.22, 0, s * 0.48);
  ctx.closePath();
  ctx.fill();

  // Soft glossy highlight
  ctx.fillStyle = 'rgba(255, 240, 245, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-s * 0.14, -s * 0.08, s * 0.08, s * 0.15, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Golden seeds
  ctx.fillStyle = '#FDE68A';
  const seeds = [
    [-0.16, -0.1], [0.02, -0.14], [0.18, -0.08],
    [-0.18, 0.08], [0, 0.06], [0.16, 0.09],
    [-0.08, 0.24], [0.08, 0.24], [0, 0.35],
  ];
  for (const [sx, sy] of seeds) {
    ctx.beginPath();
    ctx.ellipse(sx * s, sy * s, s * 0.025, s * 0.042, 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Green calyx leaves
  ctx.fillStyle = '#22C55E';
  ctx.strokeStyle = '#15803D';
  ctx.lineWidth = Math.max(1, s * 0.025);
  const leaves = [-0.3, -0.15, 0, 0.15, 0.3];
  for (const lx of leaves) {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.34);
    ctx.quadraticCurveTo(lx * s * 1.15, -s * 0.48, lx * s * 1.05, -s * 0.22);
    ctx.quadraticCurveTo(lx * s * 0.4, -s * 0.24, 0, -s * 0.34);
    ctx.fill();
  }
  // Tiny stem
  ctx.strokeStyle = '#16A34A';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.34);
  ctx.quadraticCurveTo(s * 0.05, -s * 0.48, s * 0.11, -s * 0.52);
  ctx.stroke();

  ctx.restore();
}

// Satin pastel pink ribbon bow for Coquette corners
function drawPastelRibbonBow(ctx, cx, cy, w, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  // Flowing ribbon tails
  ctx.strokeStyle = '#F48FB1';
  ctx.lineWidth = w * 0.115;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.06, w * 0.03);
  ctx.quadraticCurveTo(-w * 0.2, w * 0.24, -w * 0.26, w * 0.42);
  ctx.moveTo(w * 0.06, w * 0.03);
  ctx.quadraticCurveTo(w * 0.2, w * 0.24, w * 0.26, w * 0.42);
  ctx.stroke();

  ctx.strokeStyle = '#FFF0F5';
  ctx.lineWidth = w * 0.03;
  ctx.beginPath();
  ctx.moveTo(-w * 0.07, w * 0.05);
  ctx.quadraticCurveTo(-w * 0.19, w * 0.24, -w * 0.24, w * 0.39);
  ctx.moveTo(w * 0.07, w * 0.05);
  ctx.quadraticCurveTo(w * 0.19, w * 0.24, w * 0.24, w * 0.39);
  ctx.stroke();

  // Left & Right satin loops
  const loopGrad = ctx.createLinearGradient(-w * 0.45, -w * 0.18, w * 0.45, w * 0.18);
  loopGrad.addColorStop(0, '#FFD6E7');
  loopGrad.addColorStop(0.5, '#FFB3D1');
  loopGrad.addColorStop(1, '#F48FB1');
  ctx.fillStyle = loopGrad;
  ctx.strokeStyle = '#DB5B8D';
  ctx.lineWidth = Math.max(1.5, w * 0.032);

  // Left loop
  ctx.beginPath();
  ctx.moveTo(-w * 0.04, 0);
  ctx.bezierCurveTo(-w * 0.22, -w * 0.28, -w * 0.52, -w * 0.18, -w * 0.46, w * 0.04);
  ctx.bezierCurveTo(-w * 0.42, w * 0.22, -w * 0.16, w * 0.16, -w * 0.04, w * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right loop
  ctx.beginPath();
  ctx.moveTo(w * 0.04, 0);
  ctx.bezierCurveTo(w * 0.22, -w * 0.28, w * 0.52, -w * 0.18, w * 0.46, w * 0.04);
  ctx.bezierCurveTo(w * 0.42, w * 0.22, w * 0.16, w * 0.16, w * 0.04, w * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Center knot
  ctx.fillStyle = '#F8A5C2';
  ctx.beginPath();
  ctx.ellipse(0, w * 0.01, w * 0.095, w * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Subtle pearl sheen on knot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath();
  ctx.ellipse(-w * 0.025, -w * 0.02, w * 0.035, w * 0.02, -0.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Draw real decorative Camera Theme frame onto a square 1020x1020 canvas.
 * Supports: 'gold_luxe', 'berry', 'coquette', 'film35', 'polaroid'.
 */
export function renderThemedPhotoCanvas(sourceCanvas, theme, { watermark = true, date = new Date() } = {}) {
  const style = theme?.frameStyle;
  if (!style || !sourceCanvas) return sourceCanvas;

  const S = sourceCanvas.width || 1020;
  const out = document.createElement('canvas');
  out.width = S;
  out.height = S;
  const ctx = out.getContext('2d');
  const dateStr = formatEditionDate(date);

  if (style === 'gold_luxe') {
    // Rich obsidian-gold satin matte
    const bg = ctx.createRadialGradient(S * 0.5, S * 0.15, S * 0.08, S * 0.5, S * 0.5, S * 0.78);
    bg.addColorStop(0, '#332610');
    bg.addColorStop(0.55, '#1D1508');
    bg.addColorStop(1, '#120D04');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // Metallic gold gradient for double pinstripe frame
    const goldGrad = ctx.createLinearGradient(0, 0, S, S);
    goldGrad.addColorStop(0, '#FFE484');
    goldGrad.addColorStop(0.35, '#F5B841');
    goldGrad.addColorStop(0.68, '#B87A14');
    goldGrad.addColorStop(1, '#FFE484');

    // Outer pinstripe
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = S * 0.0055;
    roundedRectPath(ctx, S * 0.026, S * 0.026, S * 0.948, S * 0.948, S * 0.044);
    ctx.stroke();

    // Inner pinstripe
    ctx.lineWidth = S * 0.0028;
    ctx.globalAlpha = 0.72;
    roundedRectPath(ctx, S * 0.041, S * 0.041, S * 0.918, S * 0.918, S * 0.036);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Photo window with fine metallic edge
    const padX = S * 0.072;
    const padTop = S * 0.072;
    const photoW = S - padX * 2;
    const photoH = S * 0.775;
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, S * 0.028);

    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = S * 0.0045;
    roundedRectPath(ctx, padX, padTop, photoW, photoH, S * 0.028);
    ctx.stroke();

    // Glowing 4-point stars at corners & golden dust bokeh
    const stars = [
      [S * 0.072, S * 0.072, S * 0.036],
      [S * 0.928, S * 0.072, S * 0.038],
      [S * 0.072, S * 0.847, S * 0.03],
      [S * 0.928, S * 0.847, S * 0.034],
      [S * 0.135, S * 0.91, S * 0.018],
      [S * 0.865, S * 0.91, S * 0.02],
      [S * 0.885, S * 0.135, S * 0.016],
      [S * 0.115, S * 0.135, S * 0.015],
    ];
    for (const [sx, sy, sr] of stars) {
      drawFourPointStar(ctx, sx, sy, sr, '#FFF2B8', 'rgba(245, 184, 65, 0.85)');
    }

    // Subtle floating gold dust dots
    const specks = [
      [0.22, 0.048, 0.005], [0.78, 0.048, 0.005], [0.34, 0.925, 0.004],
      [0.66, 0.925, 0.004], [0.052, 0.45, 0.004], [0.948, 0.52, 0.004],
    ];
    ctx.fillStyle = 'rgba(255, 228, 132, 0.75)';
    for (const [dx, dy, dr] of specks) {
      ctx.beginPath();
      ctx.arc(dx * S, dy * S, dr * S, 0, Math.PI * 2);
      ctx.fill();
    }

    // Metallic serif footer signature
    ctx.textAlign = 'center';
    if (watermark) {
      ctx.fillStyle = goldGrad;
      ctx.font = `700 ${Math.round(S * 0.032)}px Georgia, "Times New Roman", serif`;
      ctx.fillText('✦  LOCKET GOLD  ✦', S / 2, S * 0.905);
    }
    ctx.fillStyle = 'rgba(255, 232, 168, 0.76)';
    ctx.font = `700 ${Math.round(S * 0.023)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(dateStr, S / 2, watermark ? S * 0.945 : S * 0.92);
    return out;
  }

  if (style === 'berry') {
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#FFF8FA');
    bg.addColorStop(1, '#FCE7EE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // Delicate rose scalloped lace frame around perimeter
    drawScallopedLaceBorder(
      ctx,
      S * 0.032,
      S * 0.032,
      S * 0.936,
      S * 0.936,
      S * 0.017,
      'rgba(225, 29, 72, 0.34)',
      'rgba(255, 255, 255, 0.65)',
      S * 0.0035,
    );

    // Subtle inner rose stitch
    ctx.save();
    ctx.setLineDash([S * 0.012, S * 0.01]);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.28)';
    ctx.lineWidth = S * 0.003;
    roundedRectPath(ctx, S * 0.056, S * 0.056, S * 0.888, S * 0.888, S * 0.036);
    ctx.stroke();
    ctx.restore();

    const padX = S * 0.078;
    const padTop = S * 0.082;
    const photoW = S - padX * 2;
    const photoH = S * 0.74;
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, S * 0.03);

    // Crisp rose rim around photo
    ctx.strokeStyle = 'rgba(225, 29, 72, 0.25)';
    ctx.lineWidth = S * 0.004;
    roundedRectPath(ctx, padX, padTop, photoW, photoH, S * 0.03);
    ctx.stroke();

    // Vector strawberries framing corners
    drawStrawberry(ctx, S * 0.095, S * 0.092, S * 0.088, -0.32);
    drawStrawberry(ctx, S * 0.905, S * 0.092, S * 0.088, 0.32);
    drawStrawberry(ctx, S * 0.115, S * 0.895, S * 0.078, -0.22);
    drawStrawberry(ctx, S * 0.885, S * 0.895, S * 0.078, 0.24);

    // Delicate berry blossoms / sparkles
    drawFourPointStar(ctx, S * 0.21, S * 0.895, S * 0.017, '#F43F5E', null);
    drawFourPointStar(ctx, S * 0.79, S * 0.895, S * 0.017, '#F43F5E', null);

    // Bottom center italic serif caption
    ctx.textAlign = 'center';
    if (watermark) {
      ctx.fillStyle = '#6B1228';
      ctx.font = `italic 700 ${Math.round(S * 0.038)}px Georgia, "Times New Roman", serif`;
      ctx.fillText('LOCKET BERRY', S / 2, S * 0.895);
    }
    ctx.fillStyle = '#9F3550';
    ctx.font = `700 ${Math.round(S * 0.025)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(dateStr, S / 2, watermark ? S * 0.938 : S * 0.915);
    return out;
  }

  if (style === 'coquette') {
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#FFFDF9');
    bg.addColorStop(1, '#FBEFE8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // Authentic cream scalloped lace border
    drawScallopedLaceBorder(
      ctx,
      S * 0.03,
      S * 0.03,
      S * 0.94,
      S * 0.94,
      S * 0.019,
      'rgba(219, 128, 158, 0.42)',
      'rgba(255, 252, 248, 0.92)',
      S * 0.0038,
    );

    // Inner delicate lace eyelet stitch
    ctx.save();
    ctx.setLineDash([S * 0.014, S * 0.012]);
    ctx.strokeStyle = 'rgba(236, 134, 168, 0.36)';
    ctx.lineWidth = S * 0.0032;
    roundedRectPath(ctx, S * 0.056, S * 0.056, S * 0.888, S * 0.888, S * 0.04);
    ctx.stroke();
    ctx.restore();

    const padX = S * 0.084;
    const padTop = S * 0.095;
    const photoW = S - padX * 2;
    const photoH = S * 0.745;
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, S * 0.036);

    ctx.strokeStyle = 'rgba(244, 143, 177, 0.4)';
    ctx.lineWidth = S * 0.004;
    roundedRectPath(ctx, padX, padTop, photoW, photoH, S * 0.036);
    ctx.stroke();

    // 4-corner pastel pink satin ribbon bows!
    drawPastelRibbonBow(ctx, S * 0.105, S * 0.105, S * 0.145, -0.45);
    drawPastelRibbonBow(ctx, S * 0.895, S * 0.105, S * 0.145, 0.45);
    drawPastelRibbonBow(ctx, S * 0.105, S * 0.835, S * 0.135, 0.35);
    drawPastelRibbonBow(ctx, S * 0.895, S * 0.835, S * 0.135, -0.35);

    // Subtle pastel hearts
    drawVectorHeart(ctx, S * 0.5, S * 0.056, S * 0.032, '#F48FB1');
    drawVectorHeart(ctx, S * 0.25, S * 0.912, S * 0.028, '#F8BBD0');
    drawVectorHeart(ctx, S * 0.75, S * 0.912, S * 0.028, '#F8BBD0');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#9F4A65';
    ctx.font = `italic 700 ${Math.round(S * 0.028)}px Georgia, "Times New Roman", serif`;
    ctx.fillText(watermark ? `coquette · ${dateStr}` : dateStr, S / 2, S * 0.922);
    return out;
  }

  if (style === 'film35') {
    ctx.fillStyle = '#0d0c0b';
    ctx.fillRect(0, 0, S, S);

    const railW = S * 0.115;
    const holes = 8;
    const step = S / holes;
    ctx.fillStyle = '#ece6db';
    for (let i = 0; i < holes; i += 1) {
      const hy = i * step + step * 0.24;
      const hw = railW * 0.48;
      const hh = step * 0.52;
      roundedRectPath(ctx, (railW - hw) / 2, hy, hw, hh, S * 0.01);
      ctx.fill();
      roundedRectPath(ctx, S - railW + (railW - hw) / 2, hy, hw, hh, S * 0.01);
      ctx.fill();
    }

    const padY = S * 0.055;
    const fx = railW + S * 0.012;
    const fw = S - fx * 2;
    const fh = S - padY * 2;
    drawCoverInRect(ctx, sourceCanvas, fx, padY, fw, fh, S * 0.012);

    ctx.fillStyle = '#ff9f1c';
    ctx.font = `800 ${Math.round(S * 0.022)}px "Courier New", monospace`;
    ctx.textAlign = 'left';
    if (watermark) {
      ctx.fillText('KODAK 400  •  LOCKET 35MM', fx + S * 0.01, S * 0.036);
    }
    ctx.textAlign = 'right';
    ctx.fillText('36A', fx + fw - S * 0.01, S * 0.036);

    const yy = String(date.getFullYear()).slice(-2);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    ctx.save();
    ctx.shadowColor = 'rgba(255, 110, 20, 0.85)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff8c24';
    ctx.font = `900 ${Math.round(S * 0.032)}px "Courier New", monospace`;
    ctx.textAlign = 'right';
    ctx.fillText(`'${yy} ${mm} ${dd}`, fx + fw - S * 0.028, padY + fh - S * 0.03);
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 159, 28, 0.78)';
    ctx.font = `700 ${Math.round(S * 0.02)}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`◀  ${dateStr}  ▶`, S / 2, S * 0.982);
    return out;
  }

  if (style === 'polaroid') {
    const bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#fcfbf7');
    bg.addColorStop(1, '#f0ece1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    const padX = S * 0.068;
    const padTop = S * 0.068;
    const photoW = S - padX * 2;
    const photoH = S * 0.725;

    ctx.fillStyle = '#d6d1c4';
    ctx.fillRect(padX - 3, padTop - 3, photoW + 6, photoH + 6);
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, 4);

    ctx.fillStyle = '#33302b';
    ctx.font = `italic 700 ${Math.round(S * 0.034)}px Georgia, "Times New Roman", serif`;
    ctx.textAlign = 'left';
    ctx.fillText(dateStr, padX + S * 0.012, S * 0.905);

    if (watermark) {
      ctx.fillStyle = '#a89f91';
      ctx.font = `800 ${Math.round(S * 0.024)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText('LOCKET INSTANT', S - padX - S * 0.012, S * 0.905);
    }
    return out;
  }

  return sourceCanvas;
}
