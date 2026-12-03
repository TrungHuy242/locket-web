// Authentic Locket Gold Custom App Icons (36 high-craft designs matching native iOS Locket 1:1).
// Rendered procedurally on high-DPI <canvas> (Delaunay metallic foil, holo crystals, neon glass tubes,
// tilted ruled notebook + crayon, open 3D hinged gold locket pendant, satin waves, floral daisies, Pop-Art).

const cache = new Map();

export const APP_ICONS = [
  // Row 1 (matches screenshot 1853 row 1)
  { id: 'classic', name: 'Vàng cổ điển', free: true, kind: 'classic_gold' },
  { id: 'tet_horse', name: 'Tết Kim Mã', kind: 'tet_horse' },
  { id: 'dark_outline', name: 'Đen Viền Vàng', kind: 'dark_outline' },
  { id: 'dark_brushed_gold', name: 'Đen Vàng Xước', kind: 'dark_brushed_gold' },

  // Row 2 (matches screenshot 1853 row 2)
  { id: 'brushed_gold', name: 'Vàng Xước Tim Đen', kind: 'gold_plate_black' },
  { id: 'metal_gold', name: 'Kem Vàng Nổi 3D', kind: 'pastel_3d', bg: ['#f9efc7', '#ecd896'], hi: '#fffdf2', mid: '#f3be26', lo: '#9e6804' },
  { id: 'metal_pink', name: 'Hồng Phấn Nổi 3D', kind: 'pastel_3d', bg: ['#fcd8ea', '#f3b6d5'], hi: '#fff5fa', mid: '#f45ca2', lo: '#9d1757' },
  { id: 'metal_blue', name: 'Xanh Băng Nổi 3D', kind: 'pastel_3d', bg: ['#d1ebff', '#a9d6fb'], hi: '#f5fbff', mid: '#4da3f7', lo: '#154c99' },

  // Row 3 (matches screenshot 1853 row 3)
  { id: 'metal_green', name: 'Xanh Ngọc Nổi 3D', kind: 'pastel_3d', bg: ['#d1f4e0', '#a6e3c1'], hi: '#f2fdf7', mid: '#38c97a', lo: '#11693b' },
  { id: 'chrome_silver', name: 'Giấy Bạc Nhăn', kind: 'silver_foil' },
  { id: 'holo_blue', name: 'Pha Lê Lam', kind: 'holo_facets', palette: ['#67e8f9', '#38bdf8', '#c084fc', '#e0f2fe', '#818cf8'], heart: '#f8fafc' },
  { id: 'holo_pink', name: 'Pha Lê Hồng', kind: 'holo_facets', palette: ['#f472b6', '#ec4899', '#a855f7', '#fbcfe8', '#fb7185'], heart: '#fff1f8' },

  // Row 4 (matches screenshot 1853 row 4)
  { id: 'holo_lavender', name: 'Pha Lê Tím Băng', kind: 'holo_facets', palette: ['#c4b5fd', '#93c5fd', '#e9d5ff', '#a5b4fc', '#f5d0fe'], heart: '#ffffff' },
  { id: 'glow_amber', name: 'Neon Vàng Hổ Phách', kind: 'neon_tube', bg: ['#df941a', '#a15c07'], glow: '#fde047', core: '#fefce8' },
  { id: 'glow_magenta', name: 'Neon Tím Orchid', kind: 'neon_tube', bg: ['#aa4ee0', '#6d23a3'], glow: '#f5a3ff', core: '#fdf4ff' },
  { id: 'glow_cyan', name: 'Neon Xanh Dương', kind: 'neon_tube', bg: ['#2c7ef0', '#1449ad'], glow: '#7dd3fc', core: '#f0f9ff' },

  // Row 5 (matches screenshot 1853 row 5 + 1834 row 1)
  { id: 'glow_lime', name: 'Neon Xanh Lá', kind: 'neon_tube', bg: ['#31c454', '#168031'], glow: '#bef264', core: '#f7fee7' },
  { id: 'notebook_sketch', name: 'Giấy Vở Vẽ Tay', kind: 'notebook_crayon' },
  { id: 'petals_light', name: 'Hoa Cầu Vồng Trắng', kind: 'rainbow_flower', dark: false },
  { id: 'ripple_gold', name: 'Tim Vàng Ba Tầng', kind: 'concentric_3d' },

  // Row 6 (matches screenshot 1834 row 2)
  { id: 'pendant_3d', name: 'Dây Chuyền Locket Mở', kind: 'open_locket' },
  { id: 'silk_gold', name: 'Lụa Vàng Óng', kind: 'satin_waves', bg: ['#dfb028', '#8a5a08'], ribbon: '#fae28c', heart: '#fff7d6' },
  { id: 'silk_obsidian', name: 'Lụa Đen Huyền', kind: 'satin_waves', bg: ['#26262c', '#0b0b0e'], ribbon: '#52525e', heart: '#f4c430' },
  { id: 'silk_ocean', name: 'Lụa Xanh Đại Dương', kind: 'satin_waves', bg: ['#2563eb', '#172554'], ribbon: '#93c5fd', heart: '#e0f2fe' },

  // Row 7 (matches screenshot 1834 row 3)
  { id: 'silk_violet', name: 'Lụa Tím Hoàng Gia', kind: 'satin_waves', bg: ['#7c3aed', '#2e1065'], ribbon: '#c4b5fd', heart: '#f3e8ff' },
  { id: 'daisy_coral', name: 'Hoa Cúc Đỏ Cam', kind: 'daisy_pattern', bg: ['#e3563e', '#c93f29'], petal: '#fff7ed', center: '#facc15', heart: '#521310' },
  { id: 'daisy_orchid', name: 'Hoa Cúc Tím Hồng', kind: 'daisy_pattern', bg: ['#e58ad6', '#cc6abb'], petal: '#fdf2f8', center: '#fde047', heart: '#6e1652' },
  { id: 'daisy_pink', name: 'Hoa Cúc Hồng Phấn', kind: 'daisy_pattern', bg: ['#f6bad6', '#e89bbf'], petal: '#ffffff', center: '#facc15', heart: '#8e4472' },

  // Row 8 (matches screenshot 1834 row 4)
  { id: 'daisy_peach', name: 'Hoa Cúc Kem Đào', kind: 'daisy_pattern', bg: ['#fbe6d4', '#efd0b6'], petal: '#ffffff', center: '#f59e0b', heart: '#9c685e' },
  { id: 'toon_gold', name: 'Pop-Art Vàng', kind: 'pop_art', bg: ['#fbbd18', '#efa80b'], fill: '#fffbeb' },
  { id: 'toon_pink', name: 'Pop-Art Hồng', kind: 'pop_art', bg: ['#f77ac3', '#ea58ad'], fill: '#fff5fa' },
  { id: 'toon_sky', name: 'Pop-Art Xanh Mây', kind: 'pop_art', bg: ['#75c0e6', '#51a7d4'], fill: '#f0f9ff' },

  // Row 9 (matches screenshot 1834 row 5)
  { id: 'toon_lavender', name: 'Pop-Art Tím Phấn', kind: 'pop_art', bg: ['#ac88f8', '#8f65ea'], fill: '#faf5ff' },
  { id: 'petals_dark', name: 'Hoa Cầu Vồng Đen', kind: 'rainbow_flower', dark: true },
  { id: 'rainbow_aura', name: 'Viền Lụa Cầu Vồng', kind: 'dark_rainbow_ribbon' },
  { id: 'dark_gold_3d', name: 'Đen Tim Vàng 3D', kind: 'dark_gold_3d' },
];

const LEGACY_ALIASES = {
  neon_gold_outline: 'dark_outline',
  daisy_sky: 'toon_sky',
  daisy_sunny: 'daisy_coral',
};

function heartPath(ctx, cx, cy, scale) {
  ctx.beginPath();
  const s = scale;
  ctx.moveTo(cx, cy + s * 0.74);
  ctx.bezierCurveTo(cx - s * 0.98, cy + s * 0.16, cx - s * 1.04, cy - s * 0.62, cx - s * 0.49, cy - s * 0.73);
  ctx.bezierCurveTo(cx - s * 0.19, cy - s * 0.79, cx - s * 0.04, cy - s * 0.56, cx, cy - s * 0.41);
  ctx.bezierCurveTo(cx + s * 0.04, cy - s * 0.56, cx + s * 0.19, cy - s * 0.79, cx + s * 0.49, cy - s * 0.73);
  ctx.bezierCurveTo(cx + s * 1.04, cy - s * 0.62, cx + s * 0.98, cy + s * 0.16, cx, cy + s * 0.74);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBrushedLines(ctx, s, alpha = 0.14, dark = false) {
  ctx.save();
  ctx.strokeStyle = dark ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
  ctx.lineWidth = Math.max(1, s * 0.008);
  for (let i = -s; i < s * 2; i += Math.max(2.5, s * 0.022)) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s * 0.68, s);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLowPolyMesh(ctx, s, colors, seedOffset = 0) {
  const cols = 5;
  const rows = 5;
  const pts = [];
  for (let r = 0; r <= rows; r += 1) {
    const row = [];
    for (let c = 0; c <= cols; c += 1) {
      const jx = (r === 0 || r === rows || c === 0 || c === cols)
        ? 0
        : Math.sin((r * 7 + c * 13 + seedOffset) * 1.7) * (s / cols) * 0.34;
      const jy = (r === 0 || r === rows || c === 0 || c === cols)
        ? 0
        : Math.cos((r * 11 + c * 5 + seedOffset) * 1.9) * (s / rows) * 0.34;
      row.push([(c / cols) * s + jx, (r / rows) * s + jy]);
    }
    pts.push(row);
  }
  let idx = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p00 = pts[r][c];
      const p10 = pts[r][c + 1];
      const p01 = pts[r + 1][c];
      const p11 = pts[r + 1][c + 1];
      [[p00, p10, p11], [p00, p11, p01]].forEach((tri) => {
        ctx.beginPath();
        ctx.moveTo(tri[0][0], tri[0][1]);
        ctx.lineTo(tri[1][0], tri[1][1]);
        ctx.lineTo(tri[2][0], tri[2][1]);
        ctx.closePath();
        ctx.fillStyle = colors[(idx * 3 + seedOffset) % colors.length];
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(0.6, s * 0.005);
        ctx.stroke();
        idx += 1;
      });
    }
  }
}

function draw3DPillowyHeart(ctx, cx, cy, hs, { hi, mid, lo, shadow = 'rgba(0,0,0,0.26)' }) {
  ctx.save();
  ctx.shadowColor = shadow;
  ctx.shadowBlur = hs * 0.28;
  ctx.shadowOffsetY = hs * 0.14;
  heartPath(ctx, cx, cy, hs);
  const g = ctx.createRadialGradient(cx - hs * 0.28, cy - hs * 0.34, hs * 0.08, cx, cy + hs * 0.1, hs * 1.15);
  g.addColorStop(0, hi);
  g.addColorStop(0.48, mid);
  g.addColorStop(1, lo);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  ctx.save();
  heartPath(ctx, cx, cy, hs);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - hs * 0.34, cy - hs * 0.36, hs * 0.24, hs * 0.11, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + hs * 0.32, cy - hs * 0.38, hs * 0.14, hs * 0.07, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTinyDaisy(ctx, x, y, r, petalColor, centerColor) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawAppIcon(ctx, spec, size, { fullBleed = false } = {}) {
  const s = size;
  const cx = s / 2;
  const cy = s * 0.52;
  const hs = s * 0.34;
  ctx.save();
  ctx.clearRect(0, 0, s, s);
  if (!fullBleed) {
    roundRect(ctx, 0, 0, s, s, s * 0.225);
    ctx.clip();
  }

  switch (spec.kind) {
    case 'classic_gold': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, '#ffd426');
      bg.addColorStop(1, '#f5a800');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      ctx.shadowColor = 'rgba(255, 240, 170, 0.45)';
      ctx.shadowBlur = s * 0.03;
      ctx.shadowOffsetY = s * 0.015;
      heartPath(ctx, cx, cy, hs * 0.96);
      const hg = ctx.createLinearGradient(cx, cy - hs, cx, cy + hs);
      hg.addColorStop(0, '#3d2800');
      hg.addColorStop(1, '#614105');
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'tet_horse': {
      const bg = ctx.createLinearGradient(0, 0, s, s);
      bg.addColorStop(0, '#c8141b');
      bg.addColorStop(1, '#78070c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      roundRect(ctx, s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.16);
      ctx.strokeStyle = 'rgba(255, 214, 102, 0.5)';
      ctx.lineWidth = Math.max(1.2, s * 0.016);
      ctx.stroke();
      heartPath(ctx, cx, cy, hs * 1.02);
      ctx.strokeStyle = '#ffd56b';
      ctx.lineWidth = Math.max(1.8, s * 0.028);
      ctx.stroke();
      // Stylized golden prancing horse silhouette in center
      ctx.save();
      ctx.translate(cx, cy - s * 0.01);
      ctx.fillStyle = '#ffe082';
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.1, s * 0.06, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 0.05, -s * 0.03);
      ctx.quadraticCurveTo(s * 0.12, -s * 0.14, s * 0.06, -s * 0.16);
      ctx.quadraticCurveTo(s * 0.01, -s * 0.12, s * 0.01, -s * 0.03);
      ctx.fill();
      ctx.strokeStyle = '#ffe082';
      ctx.lineWidth = Math.max(1.6, s * 0.024);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s * 0.07, s * 0.02); ctx.lineTo(s * 0.14, -s * 0.04);
      ctx.moveTo(-s * 0.07, s * 0.03); ctx.lineTo(-s * 0.13, s * 0.11);
      ctx.moveTo(s * 0.03, s * 0.04); ctx.lineTo(s * 0.08, s * 0.12);
      ctx.moveTo(-s * 0.09, -s * 0.02); ctx.quadraticCurveTo(-s * 0.17, -s * 0.08, -s * 0.15, s * 0.03);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'dark_outline': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, '#1c1c20');
      bg.addColorStop(1, '#0b0b0e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      heartPath(ctx, cx, cy, hs * 0.96);
      const sg = ctx.createLinearGradient(cx - hs, cy - hs, cx + hs, cy + hs);
      sg.addColorStop(0, '#fff0ad');
      sg.addColorStop(0.5, '#eab308');
      sg.addColorStop(1, '#a16207');
      ctx.strokeStyle = sg;
      ctx.lineWidth = Math.max(2, s * 0.036);
      ctx.stroke();
      break;
    }

    case 'dark_brushed_gold': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, '#1a1a1e');
      bg.addColorStop(1, '#0a0a0c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      heartPath(ctx, cx, cy, hs);
      ctx.clip();
      const hg = ctx.createLinearGradient(cx - hs, cy - hs, cx + hs, cy + hs);
      hg.addColorStop(0, '#fef08a');
      hg.addColorStop(0.35, '#d99b16');
      hg.addColorStop(0.65, '#fffbeb');
      hg.addColorStop(1, '#925709');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, s, s);
      drawBrushedLines(ctx, s, 0.22, false);
      ctx.restore();
      break;
    }

    case 'gold_plate_black': {
      const bg = ctx.createLinearGradient(0, 0, s, s);
      bg.addColorStop(0, '#fae596');
      bg.addColorStop(0.45, '#cfa032');
      bg.addColorStop(0.72, '#fef3c7');
      bg.addColorStop(1, '#9b6b15');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      drawBrushedLines(ctx, s, 0.18, false);
      heartPath(ctx, cx, cy, hs * 0.96);
      ctx.fillStyle = '#141416';
      ctx.fill();
      break;
    }

    case 'pastel_3d': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, spec.bg[0]);
      bg.addColorStop(1, spec.bg[1]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      draw3DPillowyHeart(ctx, cx, cy, hs, spec);
      break;
    }

    case 'silver_foil': {
      drawLowPolyMesh(ctx, s, ['#ffffff', '#cbd5e1', '#94a3b8', '#e2e8f0', '#64748b', '#f1f5f9'], 3);
      heartPath(ctx, cx, cy, hs * 0.96);
      ctx.fillStyle = '#111114';
      ctx.fill();
      break;
    }

    case 'holo_facets': {
      drawLowPolyMesh(ctx, s, spec.palette, spec.id.length);
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.65)';
      ctx.shadowBlur = s * 0.08;
      heartPath(ctx, cx, cy, hs * 0.94);
      ctx.fillStyle = spec.heart;
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'neon_tube': {
      const bg = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.72);
      bg.addColorStop(0, spec.bg[0]);
      bg.addColorStop(1, spec.bg[1]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      ctx.shadowColor = spec.glow;
      ctx.shadowBlur = s * 0.14;
      heartPath(ctx, cx, cy, hs * 0.92);
      ctx.strokeStyle = spec.glow;
      ctx.lineWidth = s * 0.075;
      ctx.stroke();
      ctx.shadowBlur = s * 0.04;
      ctx.strokeStyle = spec.core;
      ctx.lineWidth = s * 0.032;
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'notebook_crayon': {
      ctx.fillStyle = '#faf7ee';
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.08);
      ctx.translate(-cx, -cy);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.42)';
      ctx.lineWidth = Math.max(1, s * 0.011);
      for (let y = s * 0.12; y < s * 1.1; y += s * 0.13) {
        ctx.beginPath(); ctx.moveTo(-s * 0.1, y); ctx.lineTo(s * 1.1, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.52)';
      ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.1); ctx.lineTo(s * 0.2, s * 1.1); ctx.stroke();
      ctx.restore();
      // Sketchy charcoal crayon heart
      ctx.save();
      ctx.strokeStyle = '#27272a';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      [[-0.012, 0.008, 0.94, 0.042], [0.01, -0.01, 0.91, 0.025], [0, 0.004, 0.86, 0.018]].forEach(([dx, dy, sc, lw]) => {
        heartPath(ctx, cx + s * dx, cy + s * dy, hs * sc);
        ctx.lineWidth = s * lw;
        ctx.stroke();
      });
      ctx.fillStyle = 'rgba(39, 39, 42, 0.85)';
      heartPath(ctx, cx, cy, hs * 0.87);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'rainbow_flower': {
      ctx.fillStyle = spec.dark ? '#111114' : '#ffffff';
      ctx.fillRect(0, 0, s, s);
      const cols = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#8b5cf6', '#ec4899'];
      cols.forEach((col, i) => {
        const a = (i / cols.length) * Math.PI * 2 - Math.PI / 2;
        ctx.save();
        ctx.translate(cx + Math.cos(a) * s * 0.13, cy + Math.sin(a) * s * 0.13);
        ctx.rotate(a + Math.PI / 2);
        ctx.globalAlpha = spec.dark ? 0.82 : 0.72;
        heartPath(ctx, 0, 0, hs * 0.56);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
      });
      break;
    }

    case 'concentric_3d': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, '#fbf2d8');
      bg.addColorStop(1, '#edd8a1');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      [
        [1.18, '#fffbeb', '#d99b26', '#854d0e'],
        [0.86, '#fef3c7', '#c27d16', '#713f12'],
        [0.54, '#fde68a', '#a16207', '#451a03'],
      ].forEach(([sc, hi, mid, lo]) => {
        draw3DPillowyHeart(ctx, cx, cy, hs * sc, { hi, mid, lo, shadow: 'rgba(69,26,3,0.28)' });
      });
      break;
    }

    case 'open_locket': {
      const bg = ctx.createRadialGradient(cx, cy, s * 0.08, cx, cy, s * 0.75);
      bg.addColorStop(0, '#362c19');
      bg.addColorStop(1, '#14120e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      // Gold chain
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = s * 0.026;
      ctx.setLineDash([s * 0.03, s * 0.018]);
      ctx.beginPath();
      ctx.moveTo(s * 0.24, 0);
      ctx.quadraticCurveTo(cx + s * 0.06, s * 0.34, cx + s * 0.08, cy - hs * 0.52);
      ctx.moveTo(s * 0.88, 0);
      ctx.quadraticCurveTo(cx + s * 0.1, s * 0.34, cx + s * 0.08, cy - hs * 0.52);
      ctx.stroke();
      ctx.setLineDash([]);
      // Left swung-open locket cover
      ctx.save();
      ctx.translate(cx - s * 0.21, cy + s * 0.03);
      ctx.scale(0.55, 0.9);
      draw3DPillowyHeart(ctx, 0, 0, hs * 0.92, { hi: '#fef08a', mid: '#ca8a04', lo: '#713f12' });
      ctx.restore();
      // Right main open locket chamber with glowing heart inside
      draw3DPillowyHeart(ctx, cx + s * 0.09, cy + s * 0.03, hs * 0.95, { hi: '#fffbeb', mid: '#eab308', lo: '#78350f' });
      heartPath(ctx, cx + s * 0.09, cy + s * 0.03, hs * 0.62);
      ctx.fillStyle = '#fef08a';
      ctx.fill();
      break;
    }

    case 'satin_waves': {
      const bg = ctx.createLinearGradient(0, 0, s, s);
      bg.addColorStop(0, spec.bg[0]);
      bg.addColorStop(1, spec.bg[1]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      for (let i = -2; i <= 4; i += 1) {
        ctx.beginPath();
        const off = i * s * 0.22;
        ctx.moveTo(-s * 0.2, off);
        ctx.bezierCurveTo(s * 0.3, off - s * 0.18, s * 0.7, off + s * 0.22, s * 1.2, off - s * 0.05);
        ctx.strokeStyle = spec.ribbon;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = s * 0.11;
        ctx.stroke();
      }
      ctx.restore();
      draw3DPillowyHeart(ctx, cx, cy, hs * 0.94, { hi: '#ffffff', mid: spec.heart, lo: spec.bg[0] });
      break;
    }

    case 'daisy_pattern': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, spec.bg[0]);
      bg.addColorStop(1, spec.bg[1]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      const spots = [
        [0.16, 0.16], [0.5, 0.12], [0.84, 0.17],
        [0.12, 0.48], [0.88, 0.48],
        [0.18, 0.83], [0.5, 0.88], [0.83, 0.82],
        [0.32, 0.28], [0.7, 0.28], [0.28, 0.7], [0.72, 0.7],
      ];
      spots.forEach(([px, py]) => drawTinyDaisy(ctx, s * px, s * py, s * 0.085, spec.petal, spec.center));
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = s * 0.06;
      heartPath(ctx, cx, cy, hs * 0.92);
      ctx.fillStyle = spec.heart;
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'pop_art': {
      const bg = ctx.createLinearGradient(0, 0, 0, s);
      bg.addColorStop(0, spec.bg[0]);
      bg.addColorStop(1, spec.bg[1]);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s, s);
      ctx.save();
      heartPath(ctx, cx + s * 0.022, cy + s * 0.028, hs * 0.96);
      ctx.fillStyle = '#141416';
      ctx.fill();
      heartPath(ctx, cx, cy, hs * 0.96);
      ctx.fillStyle = spec.fill;
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, s * 0.052);
      ctx.strokeStyle = '#141416';
      ctx.stroke();
      // Comic curved shine arc on left lobe
      ctx.strokeStyle = '#141416';
      ctx.lineWidth = Math.max(1.8, s * 0.028);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx - hs * 0.36, cy - hs * 0.26, hs * 0.2, Math.PI * 1.08, Math.PI * 1.62);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'dark_rainbow_ribbon': {
      ctx.fillStyle = '#0e0e11';
      ctx.fillRect(0, 0, s, s);
      const rg = ctx.createLinearGradient(0, 0, s, s);
      rg.addColorStop(0, '#ff3b30');
      rg.addColorStop(0.2, '#ffcc00');
      rg.addColorStop(0.45, '#34c759');
      rg.addColorStop(0.7, '#38bdf8');
      rg.addColorStop(1, '#ec4899');
      roundRect(ctx, s * 0.06, s * 0.06, s * 0.88, s * 0.88, s * 0.19);
      ctx.strokeStyle = rg;
      ctx.lineWidth = s * 0.1;
      ctx.stroke();
      draw3DPillowyHeart(ctx, cx, cy, hs * 0.88, { hi: '#52525b', mid: '#18181b', lo: '#09090b' });
      break;
    }

    default: {
      ctx.fillStyle = '#121215';
      ctx.fillRect(0, 0, s, s);
      draw3DPillowyHeart(ctx, cx, cy, hs, { hi: '#fffbeb', mid: '#ffc629', lo: '#92400e' });
      break;
    }
  }

  // Crisp subtle iOS squircle edge sheen (in-app previews only; Home Screen icons stay full-bleed)
  if (!fullBleed) {
    roundRect(ctx, 0, 0, s, s, s * 0.225);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.max(1, s * 0.016);
    ctx.stroke();
  }
  ctx.restore();
}

export function getAppIconSpec(id) {
  const resolved = LEGACY_ALIASES[id] || id;
  return APP_ICONS.find((item) => item.id === resolved) || APP_ICONS[0];
}

export function getAppIconDataUrl(id = 'classic', size = 160, opts = {}) {
  const spec = getAppIconSpec(id);
  const fullBleed = !!opts.fullBleed;
  const key = `${spec.id}:${size}:${fullBleed ? 'fb' : 'sq'}`;
  if (cache.has(key)) return cache.get(key);
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  drawAppIcon(ctx, spec, size, { fullBleed });
  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

export function getAppIconPngBlob(id = 'classic', size = 512, { fullBleed = true } = {}) {
  const spec = getAppIconSpec(id);
  if (typeof document === 'undefined') return Promise.resolve(null);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  drawAppIcon(ctx, spec, size, { fullBleed });
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function syncDocumentAppIcon(iconId = 'classic', hasGold = false, serverUrls = null) {
  if (typeof document === 'undefined') return;
  const effectiveId = hasGold ? getAppIconSpec(iconId).id : 'classic';
  const favUrl = serverUrls?.url192
    || (effectiveId === 'classic' ? '/icons/icon-192.png' : getAppIconDataUrl(effectiveId, 192));
  const touchUrl = serverUrls?.url180
    || (effectiveId === 'classic' ? '/icons/apple-touch-icon.png' : getAppIconDataUrl(effectiveId, 180, { fullBleed: true }));
  if (!favUrl) return;
  let fav = document.querySelector('link[rel="icon"][type="image/png"]') || document.querySelector('link[rel="icon"]');
  if (!fav) {
    fav = document.createElement('link');
    fav.rel = 'icon';
    document.head.appendChild(fav);
  }
  fav.type = 'image/png';
  fav.href = favUrl;

  let touch = document.querySelector('link[rel="apple-touch-icon"]');
  if (!touch) {
    touch = document.createElement('link');
    touch.rel = 'apple-touch-icon';
    document.head.appendChild(touch);
  }
  touch.href = touchUrl;

  const manifest = document.querySelector('link[rel="manifest"]');
  if (manifest) {
    manifest.href = serverUrls?.manifestUrl || `/manifest.webmanifest?v=${encodeURIComponent(effectiveId)}`;
  }
}
