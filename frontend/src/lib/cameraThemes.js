// Camera Themes ("Chủ đề máy ảnh") — Locket Gold customization matching native iOS Locket
// Plus real 1020x1020 framed export rendering for Berry, Coquette, Film 35mm, and Polaroid.

export const CAMERA_THEMES = [
  {
    id: 'classic',
    name: 'Đen Cổ Điển',
    free: true,
    sheetBg: 'linear-gradient(180deg, #27272a 0%, #161618 100%)',
    cardGrad: 'linear-gradient(180deg, #17171a 0%, #0d0d10 100%)',
    shellBg: '#0d0d0f',
    shellGrad: 'radial-gradient(120% 80% at 50% 0%, #1d1d22 0%, #0b0b0d 72%)',
    shutterRing: '#ffc629',
    accent: '#ffc629',
    pillBg: 'rgba(44, 44, 48, 0.74)',
    pillText: '#ffffff',
    frameStyle: null,
  },
  {
    id: 'berry',
    name: 'Locket Edition Berry',
    sheetBg: 'linear-gradient(180deg, #68233d 0%, #421426 100%)',
    cardGrad: 'linear-gradient(180deg, #9f335b 0%, #731d3d 100%)',
    shellBg: '#6e1433',
    shellGrad: 'linear-gradient(180deg, #8b1c41 0%, #a92652 50%, #580e27 100%)',
    shutterRing: '#ff5ca8',
    shutterGlow: '0 0 18px rgba(255, 92, 168, 0.55)',
    accent: '#ff5ca8',
    pillBg: 'rgba(48, 8, 24, 0.56)',
    pillText: '#ffeef5',
    frameStyle: 'berry',
  },
  {
    id: 'coquette',
    name: 'Hồng Coquette',
    sheetBg: 'linear-gradient(180deg, #74413a 0%, #4d2924 100%)',
    cardGrad: 'linear-gradient(180deg, #c97167 0%, #9e4c44 100%)',
    shellBg: '#9f4a45',
    shellGrad: 'linear-gradient(180deg, #b85d56 0%, #cf746d 48%, #8f3e39 100%)',
    shutterRing: '#ff857a',
    shutterGlow: '0 0 16px rgba(255, 133, 122, 0.45)',
    accent: '#ffb3ab',
    pillBg: 'rgba(62, 20, 18, 0.52)',
    pillText: '#fff5f5',
    frameStyle: 'coquette',
  },
  {
    id: 'film35',
    name: 'Film 35mm Cổ Điển',
    sheetBg: 'linear-gradient(180deg, #2b241d 0%, #14110e 100%)',
    cardGrad: 'linear-gradient(180deg, #231e19 0%, #120f0c 100%)',
    shellBg: '#161310',
    shellGrad: 'linear-gradient(180deg, #29221b 0%, #181410 55%, #0c0a08 100%)',
    shutterRing: '#ff9f1c',
    shutterGlow: '0 0 18px rgba(255, 159, 28, 0.5)',
    accent: '#ff9f1c',
    pillBg: 'rgba(34, 26, 18, 0.72)',
    pillText: '#ffefd6',
    frameStyle: 'film35',
  },
  {
    id: 'polaroid',
    name: 'Polaroid Instant',
    sheetBg: 'linear-gradient(180deg, #4b4740 0%, #262420 100%)',
    cardGrad: 'linear-gradient(180deg, #625d55 0%, #3a3731 100%)',
    shellBg: '#36332e',
    shellGrad: 'linear-gradient(180deg, #524d45 0%, #383530 52%, #1f1d1a 100%)',
    shutterRing: '#fde047',
    shutterGlow: '0 0 16px rgba(253, 224, 71, 0.42)',
    accent: '#fef08a',
    pillBg: 'rgba(30, 28, 25, 0.65)',
    pillText: '#faf7f2',
    frameStyle: 'polaroid',
  },
  {
    id: 'sand',
    name: 'Cát Vàng Champagne',
    sheetBg: 'linear-gradient(180deg, #5c533d 0%, #3a3425 100%)',
    cardGrad: 'linear-gradient(180deg, #cdb789 0%, #a28b5d 100%)',
    shellBg: '#a98e57',
    shellGrad: 'linear-gradient(180deg, #baa06a 0%, #d2ba86 48%, #917744 100%)',
    shutterRing: '#facc15',
    accent: '#ffe066',
    pillBg: 'rgba(38, 30, 16, 0.52)',
    pillText: '#fffbeb',
    frameStyle: null,
  },
  {
    id: 'olive',
    name: 'Đêm Olive',
    sheetBg: 'linear-gradient(180deg, #303122 0%, #1c1d14 100%)',
    cardGrad: 'linear-gradient(180deg, #1b1c18 0%, #3a3f26 56%, #5c6338 100%)',
    shellBg: '#1c2116',
    shellGrad: 'linear-gradient(180deg, #171915 0%, #2d3421 54%, #4f5530 100%)',
    shutterRing: '#ffd447',
    accent: '#ffd447',
    pillBg: 'rgba(32, 36, 24, 0.68)',
    pillText: '#f7f8f0',
    frameStyle: null,
  },
  {
    id: 'sage',
    name: 'Xanh Sage Mờ Sương',
    sheetBg: 'linear-gradient(180deg, #27403b 0%, #162623 100%)',
    cardGrad: 'linear-gradient(180deg, #3d615a 0%, #233a36 100%)',
    shellBg: '#233633',
    shellGrad: 'linear-gradient(180deg, #2d4540 0%, #3f6059 50%, #1c2b28 100%)',
    shutterRing: '#6ee7b7',
    accent: '#8ce9c9',
    pillBg: 'rgba(18, 32, 29, 0.6)',
    pillText: '#ecfdf5',
    frameStyle: null,
  },
];

export function getCameraTheme(themeId = 'classic', hasGold = false) {
  if (!hasGold) return CAMERA_THEMES[0];
  return CAMERA_THEMES.find((t) => t.id === themeId) || CAMERA_THEMES[0];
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

function drawTeddySticker(ctx, cx, cy, s, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = '#9c5d34';
  ctx.beginPath();
  ctx.arc(-s * 0.3, -s * 0.28, s * 0.17, 0, Math.PI * 2);
  ctx.arc(s * 0.3, -s * 0.28, s * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#b97445';
  ctx.beginPath();
  ctx.arc(0, s * 0.04, s * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5deb3';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.14, s * 0.17, s * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#27160c';
  ctx.beginPath();
  ctx.arc(-s * 0.13, -s * 0.02, s * 0.045, 0, Math.PI * 2);
  ctx.arc(s * 0.13, -s * 0.02, s * 0.045, 0, Math.PI * 2);
  ctx.arc(0, s * 0.1, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRibbonBow(ctx, cx, cy, w) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#db2777';
  ctx.lineWidth = w * 0.07;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.06, 0);
  ctx.lineTo(-w * 0.24, w * 0.36);
  ctx.moveTo(w * 0.06, 0);
  ctx.lineTo(w * 0.24, w * 0.36);
  ctx.stroke();

  ctx.fillStyle = '#f9a8d4';
  ctx.beginPath();
  ctx.ellipse(-w * 0.26, -w * 0.02, w * 0.24, w * 0.13, -0.25, 0, Math.PI * 2);
  ctx.ellipse(w * 0.26, -w * 0.02, w * 0.24, w * 0.13, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ec4899';
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.095, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draw real decorative Camera Theme frame onto a square 1020x1020 canvas.
 * Supports: 'berry', 'coquette', 'film35', 'polaroid'.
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

  if (style === 'berry') {
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#fff7fa');
    bg.addColorStop(1, '#fce7f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // Soft rose border frame
    ctx.strokeStyle = 'rgba(219, 39, 119, 0.22)';
    ctx.lineWidth = S * 0.012;
    roundedRectPath(ctx, S * 0.028, S * 0.028, S * 0.944, S * 0.944, S * 0.04);
    ctx.stroke();

    const padX = S * 0.072;
    const padTop = S * 0.075;
    const photoW = S - padX * 2;
    const photoH = S * 0.74;
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, S * 0.026);

    // Top-right mini pink camera icon
    ctx.save();
    ctx.translate(S * 0.89, S * 0.075);
    ctx.rotate(0.18);
    ctx.fillStyle = '#fff0f6';
    ctx.strokeStyle = '#ff5ca8';
    ctx.lineWidth = S * 0.007;
    roundedRectPath(ctx, -S * 0.048, -S * 0.032, S * 0.096, S * 0.068, S * 0.016);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, S * 0.002, S * 0.017, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Bottom-left sparkle
    ctx.fillStyle = '#f472b6';
    ctx.font = `700 ${Math.round(S * 0.048)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✦', S * 0.11, S * 0.92);

    // Bottom center italic serif caption
    ctx.textAlign = 'center';
    if (watermark) {
      ctx.fillStyle = '#4a1830';
      ctx.font = `italic 700 ${Math.round(S * 0.04)}px Georgia, "Times New Roman", serif`;
      ctx.fillText('LOCKET EDITION', S / 2, S * 0.895);
    }
    ctx.fillStyle = '#8b4d67';
    ctx.font = `700 ${Math.round(S * 0.026)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(dateStr, S / 2, watermark ? S * 0.942 : S * 0.915);

    // Bottom-right mini heart polaroid badge
    ctx.save();
    ctx.translate(S * 0.885, S * 0.905);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = S * 0.006;
    roundedRectPath(ctx, -S * 0.042, -S * 0.048, S * 0.084, S * 0.096, S * 0.012);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fce7f3';
    ctx.fillRect(-S * 0.032, -S * 0.038, S * 0.064, S * 0.056);
    drawVectorHeart(ctx, 0, -S * 0.008, S * 0.042, '#ec4899');
    ctx.restore();
    return out;
  }

  if (style === 'coquette') {
    const bg = ctx.createLinearGradient(0, 0, 0, S);
    bg.addColorStop(0, '#fffaf4');
    bg.addColorStop(1, '#f9eae2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    // Subtle scalloped-style dashed pastel inner stitch
    ctx.save();
    ctx.setLineDash([S * 0.016, S * 0.012]);
    ctx.strokeStyle = 'rgba(219, 39, 119, 0.25)';
    ctx.lineWidth = S * 0.005;
    roundedRectPath(ctx, S * 0.035, S * 0.035, S * 0.93, S * 0.93, S * 0.045);
    ctx.stroke();
    ctx.restore();

    const padX = S * 0.08;
    const padTop = S * 0.11;
    const photoW = S - padX * 2;
    const photoH = S * 0.74;
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, S * 0.036);

    drawRibbonBow(ctx, S * 0.5, S * 0.075, S * 0.17);
    drawTeddySticker(ctx, S * 0.89, S * 0.105, S * 0.11, 0.2);
    drawTeddySticker(ctx, S * 0.11, S * 0.895, S * 0.105, -0.18);
    drawVectorHeart(ctx, S * 0.87, S * 0.89, S * 0.062, '#f472b6');
    drawVectorHeart(ctx, S * 0.918, S * 0.922, S * 0.042, '#fb7185');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#9f4a5a';
    ctx.font = `italic 700 ${Math.round(S * 0.028)}px Georgia, serif`;
    ctx.fillText(watermark ? `coquette · ${dateStr}` : dateStr, S / 2, S * 0.925);
    return out;
  }

  if (style === 'film35') {
    ctx.fillStyle = '#0d0c0b';
    ctx.fillRect(0, 0, S, S);

    // 35mm left & right film rails with authentic sprocket perforations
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

    // Center film frame with subtle warm film vignette
    const padY = S * 0.055;
    const fx = railW + S * 0.012;
    const fw = S - fx * 2;
    const fh = S - padY * 2;
    drawCoverInRect(ctx, sourceCanvas, fx, padY, fw, fh, S * 0.012);

    // Subtle orange film edge markings
    ctx.fillStyle = '#ff9f1c';
    ctx.font = `800 ${Math.round(S * 0.022)}px "Courier New", monospace`;
    ctx.textAlign = 'left';
    if (watermark) {
      ctx.fillText('KODAK 400  •  LOCKET 35MM', fx + S * 0.01, S * 0.036);
    }
    ctx.textAlign = 'right';
    ctx.fillText('36A', fx + fw - S * 0.01, S * 0.036);

    // Classic glowing orange analog quartz date stamp in bottom-right of image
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

    // Slight recessed inset shadow around photo
    ctx.fillStyle = '#d6d1c4';
    ctx.fillRect(padX - 3, padTop - 3, photoW + 6, photoH + 6);
    drawCoverInRect(ctx, sourceCanvas, padX, padTop, photoW, photoH, 4);

    // Handwritten-style bottom chin text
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
