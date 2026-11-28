// Camera "Diện mạo" (3D Studio Die-Cut Sticker Props + Gemini Nano Banana AI Looks + Live Face Tracker).
// Matches all categories & items from native iOS Locket screenshot 1647 (Goofy, Looks, Celebrate, Cute, Costumes)
// with multi-gradient 3D shading and zero cheap OS text emojis.

const CUSTOM_KEY = 'locket.customLooks.v1';
const spriteCache = new Map();

export const LOOK_CATEGORIES = [
  { id: 'custom', label: 'Của bạn' },
  { id: 'goofy', label: 'Goofy' },
  { id: 'looks', label: 'Looks' },
  { id: 'celebrate', label: 'Celebrate' },
  { id: 'cute', label: 'Cute' },
  { id: 'costumes', label: 'Costumes' },
];

export const ANCHOR_PRESETS = {
  crown: { defaultX: 0.5, defaultY: 0.27, defaultScale: 0.5, faceDy: -0.62, faceScale: 1.42 },
  forehead: { defaultX: 0.5, defaultY: 0.36, defaultScale: 0.38, faceDy: -0.26, faceScale: 1.05 },
  eyes: { defaultX: 0.5, defaultY: 0.42, defaultScale: 0.42, faceDy: -0.1, faceScale: 1.15 },
  cheeks: { defaultX: 0.5, defaultY: 0.48, defaultScale: 0.48, faceDy: 0.02, faceScale: 1.34 },
  mouth: { defaultX: 0.5, defaultY: 0.57, defaultScale: 0.31, faceDy: 0.28, faceScale: 0.84 },
  chin: { defaultX: 0.5, defaultY: 0.62, defaultScale: 0.44, faceDy: 0.42, faceScale: 1.2 },
  free: { defaultX: 0.5, defaultY: 0.5, defaultScale: 0.4, faceDy: 0, faceScale: 1.0 },
};

export const BUILTIN_LOOKS = [
  // Goofy (matches 1647 row 1)
  { id: 'okay_wig', cat: 'goofy', name: 'Okay Wig', anchor: 'crown', draw: 'wig_golden' },
  { id: 'influencer', cat: 'goofy', name: 'Influencer', anchor: 'mouth', draw: 'glam_lips_3d' },
  { id: 'looks_maxxing', cat: 'goofy', name: 'Looks-Maxxing', anchor: 'eyes', draw: 'mog_shades' },
  { id: 'toothless', cat: 'goofy', name: 'Toothless', anchor: 'mouth', draw: 'gap_grin_3d' },
  { id: 'bye_brows', cat: 'goofy', name: 'Bye Brows', anchor: 'forehead', draw: 'bleached_brows' },

  // Looks (matches 1647 row 2)
  { id: 'bowling_ball', cat: 'looks', name: 'Bowling Ball', anchor: 'crown', draw: 'bowling_3d' },
  { id: 'blonde_bleached', cat: 'looks', name: 'Blonde & Bleached', anchor: 'crown', draw: 'blonde_textured' },
  { id: 'beard', cat: 'looks', name: 'Beard', anchor: 'chin', draw: 'lumber_beard' },
  { id: 'bob_cut', cat: 'looks', name: 'Bob Cut', anchor: 'crown', draw: 'sleek_bob' },
  { id: 'buns', cat: 'looks', name: 'Buns', anchor: 'crown', draw: 'space_buns_3d' },

  // Celebrate (matches 1647 row 3)
  { id: 'slimed', cat: 'celebrate', name: 'Slimed', anchor: 'crown', draw: 'slime_3d' },
  { id: 'princess', cat: 'celebrate', name: 'Princess', anchor: 'crown', draw: 'silver_tiara' },
  { id: 'disco', cat: 'celebrate', name: 'Disco', anchor: 'crown', draw: 'disco_ball_3d' },
  { id: 'cash_money', cat: 'celebrate', name: 'Ca$h Money', anchor: 'eyes', draw: 'cash_fan_shades' },
  { id: 'happy_bday', cat: 'celebrate', name: 'Happy Birthday', anchor: 'crown', draw: 'party_cone_3d' },

  // Cute (matches 1647 row 4)
  { id: 'cutesy', cat: 'cute', name: 'Cutesy', anchor: 'cheeks', draw: 'coquette_set' },
  { id: 'sticker_face', cat: 'cute', name: 'Sticker Face', anchor: 'cheeks', draw: 'vector_cheek_stickers' },
  { id: 'flower_crown', cat: 'cute', name: 'Flower Crown', anchor: 'crown', draw: 'botanical_crown' },
  { id: 'love_bug', cat: 'cute', name: 'Love Bug', anchor: 'crown', draw: 'love_bug_boppers' },

  // Costumes
  { id: 'bunny_ears', cat: 'costumes', name: 'Bunny Ears', anchor: 'crown', draw: 'plush_bunny' },
  { id: 'cat_whiskers', cat: 'costumes', name: 'Cat Whiskers', anchor: 'cheeks', draw: 'cat_ears_whiskers' },
  { id: 'cyber_visor', cat: 'costumes', name: 'Cyber Visor', anchor: 'eyes', draw: 'chrome_visor' },
  { id: 'pirate_captain', cat: 'costumes', name: 'Pirate Hat', anchor: 'crown', draw: 'captain_hat' },
  { id: 'alien_boppers', cat: 'costumes', name: 'Alien', anchor: 'crown', draw: 'alien_3d' },
];

export function loadCustomLooks() {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => x && x.id && x.dataUrl) : [];
  } catch {
    return [];
  }
}

export function saveCustomLooks(list) {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list.slice(0, 24)));
  } catch { /* quota */ }
}

export function deleteCustomLook(id) {
  const next = loadCustomLooks().filter((x) => x.id !== id);
  saveCustomLooks(next);
  spriteCache.delete(id);
  return next;
}

function wrapWithDieCutBorder(artCanvas, borderPx = 8) {
  const w = artCanvas.width;
  const h = artCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');

  const sil = document.createElement('canvas');
  sil.width = w;
  sil.height = h;
  const sctx = sil.getContext('2d');
  sctx.drawImage(artCanvas, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#ffffff';
  sctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = borderPx * 1.6;
  ctx.shadowOffsetY = borderPx * 0.45;
  const steps = 18;
  for (let i = 0; i < steps; i += 1) {
    const ang = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(ang) * borderPx, Math.sin(ang) * borderPx);
  }
  ctx.restore();
  for (let i = 0; i < steps; i += 1) {
    const ang = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(ang) * (borderPx * 0.55), Math.sin(ang) * (borderPx * 0.55));
  }
  ctx.drawImage(artCanvas, 0, 0);
  return out;
}

function miniHeart(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.72);
  ctx.bezierCurveTo(x - r, y + r * 0.1, x - r, y - r * 0.65, x - r * 0.48, y - r * 0.72);
  ctx.bezierCurveTo(x - r * 0.15, y - r * 0.76, x, y - r * 0.44, x, y - r * 0.38);
  ctx.bezierCurveTo(x, y - r * 0.44, x + r * 0.15, y - r * 0.76, x + r * 0.48, y - r * 0.72);
  ctx.bezierCurveTo(x + r, y - r * 0.65, x + r, y + r * 0.1, x, y + r * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function miniStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStudioProp(ctx, kind, s) {
  const cx = s / 2;
  const cy = s / 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (kind) {
    case 'wig_golden': {
      // Glossy 3D layered golden-blonde bob wig (matches 1647 "Okay Wig")
      const g = ctx.createLinearGradient(0, s * 0.12, 0, s * 0.82);
      g.addColorStop(0, '#fde68a');
      g.addColorStop(0.45, '#eab308');
      g.addColorStop(1, '#a16207');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.36, cy + s * 0.34);
      ctx.quadraticCurveTo(cx - s * 0.42, cy - s * 0.28, cx, cy - s * 0.34);
      ctx.quadraticCurveTo(cx + s * 0.42, cy - s * 0.28, cx + s * 0.36, cy + s * 0.34);
      ctx.quadraticCurveTo(cx + s * 0.24, cy + s * 0.38, cx + s * 0.22, cy + s * 0.04);
      ctx.quadraticCurveTo(cx, cy - s * 0.05, cx - s * 0.22, cy + s * 0.04);
      ctx.quadraticCurveTo(cx - s * 0.24, cy + s * 0.38, cx - s * 0.36, cy + s * 0.34);
      ctx.closePath();
      ctx.fill();
      // Studio hair strand highlights
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = s * 0.022;
      ctx.beginPath();
      ctx.arc(cx, cy - s * 0.02, s * 0.27, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.32)';
      ctx.lineWidth = s * 0.014;
      [-0.28, -0.14, 0.14, 0.28].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * ox * 0.4, cy - s * 0.31);
        ctx.quadraticCurveTo(cx + s * ox, cy - s * 0.08, cx + s * ox * 0.95, cy + s * 0.28);
        ctx.stroke();
      });
      break;
    }

    case 'glam_lips_3d': {
      // 3D glossy plumped crimson lips with teeth peek & specular highlight (matches 1647 "Influencer")
      const ug = ctx.createRadialGradient(cx, cy - s * 0.06, s * 0.03, cx, cy, s * 0.36);
      ug.addColorStop(0, '#fb7185');
      ug.addColorStop(0.55, '#e11d48');
      ug.addColorStop(1, '#881337');
      ctx.fillStyle = ug;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.36, cy + s * 0.02);
      ctx.bezierCurveTo(cx - s * 0.24, cy - s * 0.22, cx - s * 0.06, cy - s * 0.22, cx, cy - s * 0.1);
      ctx.bezierCurveTo(cx + s * 0.06, cy - s * 0.22, cx + s * 0.24, cy - s * 0.22, cx + s * 0.36, cy + s * 0.02);
      ctx.bezierCurveTo(cx + s * 0.22, cy + s * 0.32, cx - s * 0.22, cy + s * 0.32, cx - s * 0.36, cy + s * 0.02);
      ctx.fill();
      // Inner mouth + pearly teeth slit
      ctx.fillStyle = '#4c0519';
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.02, s * 0.22, s * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.005, s * 0.16, s * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy wet highlights
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.11, cy + s * 0.12, s * 0.08, s * 0.028, -0.15, 0, Math.PI * 2);
      ctx.ellipse(cx + s * 0.1, cy + s * 0.11, s * 0.045, s * 0.02, 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'mog_shades': {
      // Sleek gold-rim gradient aviator shades + sharp sparkle glint
      const lg = ctx.createLinearGradient(0, cy - s * 0.14, 0, cy + s * 0.14);
      lg.addColorStop(0, '#0f172a');
      lg.addColorStop(0.6, '#1e293b');
      lg.addColorStop(1, '#475569');
      [-1, 1].forEach((dir) => {
        const lx = cx + dir * s * 0.19;
        ctx.fillStyle = lg;
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = s * 0.024;
        ctx.beginPath();
        ctx.roundRect(lx - s * 0.16, cy - s * 0.11, s * 0.32, s * 0.22, [s * 0.05, s * 0.05, s * 0.11, s * 0.11]);
        ctx.fill();
        ctx.stroke();
        // Diagonal lens reflection
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = s * 0.02;
        ctx.beginPath();
        ctx.moveTo(lx - s * 0.09, cy - s * 0.06);
        ctx.lineTo(lx - s * 0.01, cy + s * 0.06);
        ctx.stroke();
      });
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = s * 0.024;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.03, cy - s * 0.06);
      ctx.lineTo(cx + s * 0.03, cy - s * 0.06);
      ctx.stroke();
      miniStar(ctx, cx + s * 0.28, cy - s * 0.08, s * 0.055, '#fef08a');
      break;
    }

    case 'gap_grin_3d': {
      // Shaded wide grin with pink gums & missing front tooth
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.33, s * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.ellipse(cx, cy + s * 0.1, s * 0.2, s * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      [-0.22, -0.12, 0.12, 0.22].forEach((ox) => {
        ctx.beginPath();
        ctx.roundRect(cx + s * ox - s * 0.042, cy - s * 0.15, s * 0.084, s * 0.12, s * 0.02);
        ctx.fill();
      });
      const lipG = ctx.createLinearGradient(0, cy - s * 0.2, 0, cy + s * 0.2);
      lipG.addColorStop(0, '#fb7185');
      lipG.addColorStop(1, '#be123c');
      ctx.strokeStyle = lipG;
      ctx.lineWidth = s * 0.045;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 0.33, s * 0.19, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'bleached_brows': {
      [-1, 1].forEach((dir) => {
        ctx.save();
        ctx.translate(cx + dir * s * 0.2, cy);
        ctx.rotate(dir * 0.14);
        const bg = ctx.createLinearGradient(-s * 0.16, 0, s * 0.16, 0);
        bg.addColorStop(0, '#fef3c7');
        bg.addColorStop(1, '#fde68a');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(-s * 0.16, -s * 0.042, s * 0.32, s * 0.084, s * 0.042);
        ctx.fill();
        ctx.restore();
      });
      break;
    }

    case 'bowling_3d': {
      // Glossy 3D swirled cobalt/violet bowling ball helmet with finger holes
      const g = ctx.createRadialGradient(cx - s * 0.12, cy - s * 0.14, s * 0.04, cx, cy, s * 0.38);
      g.addColorStop(0, '#93c5fd');
      g.addColorStop(0.45, '#2563eb');
      g.addColorStop(0.85, '#1e1b4b');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.04, s * 0.35, Math.PI * 0.88, Math.PI * 2.12);
      ctx.quadraticCurveTo(cx, cy - s * 0.02, cx - s * 0.32, cy + s * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#090d16';
      [[-0.06, -0.12], [0.06, -0.12], [0, -0.03]].forEach(([ox, oy]) => {
        ctx.beginPath(); ctx.arc(cx + s * ox, cy + s * oy, s * 0.03, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.14, cy - s * 0.15, s * 0.08, s * 0.035, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'blonde_textured': {
      const g = ctx.createLinearGradient(0, s * 0.12, 0, s * 0.65);
      g.addColorStop(0, '#fef9c3');
      g.addColorStop(0.6, '#fde047');
      g.addColorStop(1, '#ca8a04');
      ctx.fillStyle = g;
      ctx.beginPath();
      const pts = [
        [-0.36, 0.18], [-0.35, -0.08], [-0.24, 0.01], [-0.19, -0.25],
        [-0.06, -0.08], [0, -0.32], [0.07, -0.08], [0.2, -0.25],
        [0.24, 0.01], [0.35, -0.08], [0.36, 0.18],
      ];
      ctx.moveTo(cx + s * pts[0][0], cy + s * pts[0][1]);
      pts.slice(1).forEach(([x, y]) => ctx.lineTo(cx + s * x, cy + s * y));
      ctx.quadraticCurveTo(cx, cy + s * 0.04, cx + s * pts[0][0], cy + s * pts[0][1]);
      ctx.fill();
      break;
    }

    case 'lumber_beard': {
      const g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy + s * 0.1, s * 0.4);
      g.addColorStop(0, '#78350f');
      g.addColorStop(0.65, '#451a03');
      g.addColorStop(1, '#270e02');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.35, cy - s * 0.16);
      ctx.quadraticCurveTo(cx - s * 0.39, cy + s * 0.3, cx, cy + s * 0.35);
      ctx.quadraticCurveTo(cx + s * 0.39, cy + s * 0.3, cx + s * 0.35, cy - s * 0.16);
      ctx.quadraticCurveTo(cx + s * 0.18, cy - s * 0.02, cx + s * 0.14, cy - s * 0.08);
      ctx.quadraticCurveTo(cx, cy - s * 0.16, cx - s * 0.14, cy - s * 0.08);
      ctx.quadraticCurveTo(cx - s * 0.18, cy - s * 0.02, cx - s * 0.35, cy - s * 0.16);
      ctx.fill();
      // Mustache arch
      ctx.fillStyle = '#5c2808';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.1, cy - s * 0.09, s * 0.12, s * 0.045, -0.18, 0, Math.PI * 2);
      ctx.ellipse(cx + s * 0.1, cy - s * 0.09, s * 0.12, s * 0.045, 0.18, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sleek_bob': {
      const g = ctx.createLinearGradient(0, s * 0.1, 0, s * 0.85);
      g.addColorStop(0, '#3f3f46');
      g.addColorStop(0.35, '#18181b');
      g.addColorStop(1, '#09090b');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.08, s * 0.38, Math.PI, 0);
      ctx.quadraticCurveTo(cx + s * 0.41, cy + s * 0.38, cx + s * 0.25, cy + s * 0.42);
      ctx.lineTo(cx + s * 0.24, cy + s * 0.02);
      ctx.lineTo(cx - s * 0.24, cy + s * 0.02);
      ctx.lineTo(cx - s * 0.25, cy + s * 0.42);
      ctx.quadraticCurveTo(cx - s * 0.41, cy + s * 0.38, cx - s * 0.38, cy + s * 0.08);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = s * 0.024;
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.08, s * 0.3, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }

    case 'space_buns_3d': {
      [-0.26, 0.26].forEach((bx) => {
        const rg = ctx.createRadialGradient(cx + s * (bx - 0.04), cy - s * 0.1, s * 0.02, cx + s * bx, cy - s * 0.06, s * 0.16);
        rg.addColorStop(0, '#7c4a2d');
        rg.addColorStop(0.65, '#3f2314');
        rg.addColorStop(1, '#1f1008');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(cx + s * bx, cy - s * 0.06, s * 0.155, 0, Math.PI * 2); ctx.fill();
      });
      ctx.strokeStyle = '#3f2314';
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.14, s * 0.3, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      [-0.26, 0.26].forEach((bx) => {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.ellipse(cx + s * (bx - 0.055), cy + s * 0.06, s * 0.055, s * 0.032, -0.3, 0, Math.PI * 2);
        ctx.ellipse(cx + s * (bx + 0.055), cy + s * 0.06, s * 0.055, s * 0.032, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#db2777';
        ctx.beginPath(); ctx.arc(cx + s * bx, cy + s * 0.06, s * 0.022, 0, Math.PI * 2); ctx.fill();
      });
      break;
    }

    case 'slime_3d': {
      const lg = ctx.createLinearGradient(0, s * 0.12, 0, s * 0.78);
      lg.addColorStop(0, '#d9f99d');
      lg.addColorStop(0.4, '#84cc16');
      lg.addColorStop(1, '#3f6212');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.37, cy - s * 0.02);
      ctx.quadraticCurveTo(cx, cy - s * 0.36, cx + s * 0.37, cy - s * 0.02);
      const drips = [0.32, 0.22, 0.1, 0, -0.12, -0.24, -0.34];
      const depths = [0.2, 0.03, 0.3, 0.05, 0.26, 0.04, 0.18];
      drips.forEach((dx, idx) => {
        ctx.quadraticCurveTo(cx + s * dx, cy + s * depths[idx], cx + s * (drips[idx + 1] ?? -0.37), cy + s * 0.04);
      });
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.12, cy - s * 0.14, s * 0.09, s * 0.032, -0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'silver_tiara': {
      const tg = ctx.createLinearGradient(cx - s * 0.32, cy - s * 0.24, cx + s * 0.32, cy + s * 0.18);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.45, '#e2e8f0');
      tg.addColorStop(0.75, '#94a3b8');
      tg.addColorStop(1, '#f8fafc');
      ctx.fillStyle = tg;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = s * 0.014;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.34, cy + s * 0.16);
      ctx.lineTo(cx - s * 0.27, cy - s * 0.06);
      ctx.lineTo(cx - s * 0.14, cy + s * 0.06);
      ctx.lineTo(cx, cy - s * 0.25);
      ctx.lineTo(cx + s * 0.14, cy + s * 0.06);
      ctx.lineTo(cx + s * 0.27, cy - s * 0.06);
      ctx.lineTo(cx + s * 0.34, cy + s * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      miniHeart(ctx, cx, cy - s * 0.01, s * 0.065, '#ec4899');
      ctx.fillStyle = '#38bdf8';
      [-0.18, 0.18].forEach((ox) => {
        ctx.beginPath(); ctx.arc(cx + s * ox, cy + s * 0.06, s * 0.032, 0, Math.PI * 2); ctx.fill();
      });
      break;
    }

    case 'disco_ball_3d': {
      // Faceted mirror disco ball with glints (matches 1647 "Disco")
      const r = s * 0.26;
      const rg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.08, cx, cy, r);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.5, '#cbd5e1');
      rg.addColorStop(1, '#475569');
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = Math.max(1, s * 0.008);
      for (let y = cy - r; y <= cy + r; y += r * 0.24) {
        ctx.beginPath(); ctx.moveTo(cx - r, y); ctx.lineTo(cx + r, y); ctx.stroke();
      }
      for (let x = cx - r; x <= cx + r; x += r * 0.24) {
        ctx.beginPath(); ctx.moveTo(x, cy - r); ctx.lineTo(x, cy + r); ctx.stroke();
      }
      ctx.restore();
      miniStar(ctx, cx - r * 0.75, cy - r * 0.65, s * 0.055, '#fef08a');
      miniStar(ctx, cx + r * 0.82, cy - r * 0.2, s * 0.045, '#ffffff');
      break;
    }

    case 'cash_fan_shades': {
      // Fanned 3D green dollar bills + gold $ shades (matches 1647 "Ca$h Money")
      [-0.25, 0, 0.25].forEach((rot, idx) => {
        ctx.save();
        ctx.translate(cx + (idx - 1) * s * 0.12, cy);
        ctx.rotate(rot);
        ctx.fillStyle = idx === 1 ? '#22c55e' : '#16a34a';
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = s * 0.016;
        ctx.beginPath();
        ctx.roundRect(-s * 0.18, -s * 0.1, s * 0.36, s * 0.2, s * 0.025);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#dcfce7';
        ctx.beginPath(); ctx.arc(0, 0, s * 0.055, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#14532d';
        ctx.font = `900 ${Math.round(s * 0.09)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 1);
        ctx.restore();
      });
      break;
    }

    case 'party_cone_3d': {
      const hg = ctx.createLinearGradient(cx - s * 0.2, cy - s * 0.3, cx + s * 0.2, cy + s * 0.24);
      hg.addColorStop(0, '#ec4899');
      hg.addColorStop(0.5, '#facc15');
      hg.addColorStop(1, '#3b82f6');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(cx, cy - s * 0.3);
      ctx.lineTo(cx - s * 0.24, cy + s * 0.24);
      ctx.lineTo(cx + s * 0.24, cy + s * 0.24);
      ctx.closePath();
      ctx.fill();
      // Stripes
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = s * 0.028;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.08, cy - s * 0.1); ctx.lineTo(cx + s * 0.11, cy - s * 0.02);
      ctx.moveTo(cx - s * 0.16, cy + s * 0.08); ctx.lineTo(cx + s * 0.18, cy + s * 0.16);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.31, s * 0.068, 0, Math.PI * 2); ctx.fill();
      break;
    }

    case 'coquette_set': {
      [-0.26, 0.26].forEach((ox) => {
        const rg = ctx.createRadialGradient(cx + s * ox, cy + s * 0.08, s * 0.01, cx + s * ox, cy + s * 0.08, s * 0.13);
        rg.addColorStop(0, 'rgba(251, 113, 133, 0.88)');
        rg.addColorStop(1, 'rgba(251, 113, 133, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(cx + s * ox, cy + s * 0.08, s * 0.13, 0, Math.PI * 2); ctx.fill();
      });
      // Ribbon bow
      ctx.fillStyle = '#f9a8d4';
      ctx.strokeStyle = '#db2777';
      ctx.lineWidth = s * 0.018;
      [-1, 1].forEach((dir) => {
        ctx.beginPath();
        ctx.ellipse(cx + dir * s * 0.1, cy - s * 0.22, s * 0.1, s * 0.06, dir * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = '#ec4899';
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.22, s * 0.036, 0, Math.PI * 2); ctx.fill();
      break;
    }

    case 'vector_cheek_stickers': {
      // Pure vector painted cheek stickers (stars, hearts, daisy — zero OS font emojis!)
      miniStar(ctx, cx - s * 0.27, cy + s * 0.02, s * 0.065, '#facc15');
      miniHeart(ctx, cx + s * 0.27, cy + s * 0.02, s * 0.065, '#ec4899');
      miniHeart(ctx, cx - s * 0.19, cy + s * 0.14, s * 0.048, '#38bdf8');
      miniStar(ctx, cx + s * 0.19, cy + s * 0.14, s * 0.052, '#a855f7');
      // Center cute flower
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.fillStyle = '#fbcfe8';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * s * 0.04, cy - s * 0.2 + Math.sin(a) * s * 0.04, s * 0.03, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.2, s * 0.022, 0, Math.PI * 2); ctx.fill();
      break;
    }

    case 'botanical_crown': {
      // Green leaves + 5 pastel 3D roses
      ctx.fillStyle = '#22c55e';
      [-0.3, -0.15, 0.15, 0.3].forEach((ox, idx) => {
        ctx.save();
        ctx.translate(cx + s * ox, cy + s * 0.03);
        ctx.rotate(idx % 2 === 0 ? -0.5 : 0.5);
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.06, s * 0.028, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      const cols = ['#f472b6', '#fbbf24', '#fb7185', '#c084fc', '#f9a8d4'];
      for (let i = -2; i <= 2; i += 1) {
        const fx = cx + i * s * 0.135;
        const fy = cy + Math.abs(i) * s * 0.028;
        ctx.fillStyle = cols[i + 2];
        for (let p = 0; p < 6; p += 1) {
          const a = (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(fx + Math.cos(a) * s * 0.042, fy + Math.sin(a) * s * 0.042, s * 0.036, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(fx, fy, s * 0.025, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }

    case 'love_bug_boppers': {
      // Red plush headband + springy heart boppers (matches 1647 "Love Bug")
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = s * 0.042;
      ctx.beginPath();
      ctx.arc(cx, cy + s * 0.24, s * 0.28, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
      ctx.lineWidth = s * 0.022;
      [-0.18, 0.18].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * ox * 0.65, cy + s * 0.02);
        ctx.quadraticCurveTo(cx + s * ox * 1.2, cy - s * 0.1, cx + s * ox, cy - s * 0.2);
        ctx.stroke();
        miniHeart(ctx, cx + s * ox, cy - s * 0.22, s * 0.11, '#ef4444');
      });
      break;
    }

    case 'plush_bunny': {
      [-0.16, 0.16].forEach((ox, idx) => {
        ctx.save();
        ctx.translate(cx + s * ox, cy + s * 0.04);
        ctx.rotate(idx === 0 ? -0.14 : 0.14);
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.ellipse(0, -s * 0.1, s * 0.095, s * 0.25, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f9a8d4';
        ctx.beginPath(); ctx.ellipse(0, -s * 0.09, s * 0.052, s * 0.17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      });
      break;
    }

    case 'cat_ears_whiskers': {
      miniHeart(ctx, cx, cy - s * 0.01, s * 0.048, '#fb7185');
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = s * 0.022;
      [-1, 1].forEach((dir) => {
        [-0.04, 0.02, 0.08].forEach((wy) => {
          ctx.beginPath();
          ctx.moveTo(cx + dir * s * 0.12, cy + s * wy);
          ctx.lineTo(cx + dir * s * 0.34, cy + s * (wy + (wy - 0.02) * 0.6));
          ctx.stroke();
        });
      });
      break;
    }

    case 'chrome_visor': {
      const vg = ctx.createLinearGradient(cx - s * 0.36, cy, cx + s * 0.36, cy);
      vg.addColorStop(0, '#06b6d4');
      vg.addColorStop(0.5, '#a855f7');
      vg.addColorStop(1, '#ec4899');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.36, cy - s * 0.09);
      ctx.lineTo(cx + s * 0.36, cy - s * 0.09);
      ctx.lineTo(cx + s * 0.3, cy + s * 0.1);
      ctx.lineTo(cx + s * 0.06, cy + s * 0.04);
      ctx.lineTo(cx, cy + s * 0.11);
      ctx.lineTo(cx - s * 0.06, cy + s * 0.04);
      ctx.lineTo(cx - s * 0.3, cy + s * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = s * 0.022;
      ctx.stroke();
      break;
    }

    case 'captain_hat': {
      // Tricorn pirate captain hat with crisp vector skull emblem (zero OS emoji!)
      ctx.fillStyle = '#18181b';
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = s * 0.026;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.4, cy + s * 0.14);
      ctx.quadraticCurveTo(cx, cy - s * 0.36, cx + s * 0.4, cy + s * 0.14);
      ctx.quadraticCurveTo(cx, cy + s * 0.23, cx - s * 0.4, cy + s * 0.14);
      ctx.fill();
      ctx.stroke();
      // Vector skull & crossbones
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(cx, cy - s * 0.01, s * 0.065, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - s * 0.035, cy + s * 0.03, s * 0.07, s * 0.045);
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(cx - s * 0.024, cy - s * 0.01, s * 0.015, 0, Math.PI * 2);
      ctx.arc(cx + s * 0.024, cy - s * 0.01, s * 0.015, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    default: {
      // alien_3d
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = s * 0.032;
      [-0.18, 0.18].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * (ox * 0.5), cy + s * 0.2);
        ctx.quadraticCurveTo(cx + s * ox * 1.2, cy, cx + s * ox, cy - s * 0.18);
        ctx.stroke();
        const ag = ctx.createRadialGradient(cx + s * ox - s * 0.02, cy - s * 0.22, s * 0.01, cx + s * ox, cy - s * 0.2, s * 0.07);
        ag.addColorStop(0, '#dcfce7');
        ag.addColorStop(1, '#16a34a');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(cx + s * ox, cy - s * 0.2, s * 0.068, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }
  }
}

export function getLookSprite(look, size = 280) {
  if (!look || typeof document === 'undefined') return null;
  const key = `${look.id}:${size}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  if (look.dataUrl) {
    const img = new Image();
    img.src = look.dataUrl;
    spriteCache.set(key, img);
    return img;
  }

  const raw = document.createElement('canvas');
  raw.width = size;
  raw.height = size;
  drawStudioProp(raw.getContext('2d'), look.draw, size);
  const outlined = wrapWithDieCutBorder(raw, Math.max(4, Math.round(size * 0.03)));
  spriteCache.set(key, outlined);
  return outlined;
}

export function getLookThumbUrl(look) {
  if (!look) return '';
  if (look.dataUrl) return look.dataUrl;
  const key = `thumb:${look.id}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const canvas = getLookSprite(look, 168);
  const url = canvas?.toDataURL ? canvas.toDataURL('image/png') : '';
  spriteCache.set(key, url);
  return url;
}

export function getAllLooks() {
  return [...loadCustomLooks(), ...BUILTIN_LOOKS];
}

export async function createCustomLookFromFile(file, { name = 'Diện mạo mới', anchor = 'crown', removeBg = true } = {}) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const size = 280;
    const pad = 26;
    const inner = size - pad * 2;
    const art = document.createElement('canvas');
    art.width = size;
    art.height = size;
    const ctx = art.getContext('2d');

    const ratio = Math.min(inner / bitmap.width, inner / bitmap.height);
    const dw = Math.round(bitmap.width * ratio);
    const dh = Math.round(bitmap.height * ratio);
    const dx = Math.round((size - dw) / 2);
    const dy = Math.round((size - dh) / 2);
    ctx.drawImage(bitmap, dx, dy, dw, dh);

    if (removeBg) {
      const imgData = ctx.getImageData(dx, dy, dw, dh);
      const d = imgData.data;
      const samples = [0, (dw - 1) * 4, (dh - 1) * dw * 4, ((dh - 1) * dw + (dw - 1)) * 4];
      let sr = 0; let sg = 0; let sb = 0; let sa = 0;
      samples.forEach((idx) => { sr += d[idx]; sg += d[idx + 1]; sb += d[idx + 2]; sa += d[idx + 3]; });
      sr /= 4; sg /= 4; sb /= 4; sa /= 4;
      if (sa > 200) {
        const thresh = 44;
        for (let i = 0; i < d.length; i += 4) {
          const dist = Math.hypot(d[i] - sr, d[i + 1] - sg, d[i + 2] - sb);
          if (dist < thresh) d[i + 3] = 0;
          else if (dist < thresh + 18) d[i + 3] = Math.round(((dist - thresh) / 18) * d[i + 3]);
        }
        ctx.putImageData(imgData, dx, dy);
      }
    }

    const cut = wrapWithDieCutBorder(art, 8);
    const dataUrl = cut.toDataURL('image/webp', 0.9);
    const item = {
      id: `custom_${Date.now().toString(36)}`,
      cat: 'custom',
      name: (name || 'Diện mạo mới').trim().slice(0, 28),
      anchor: ANCHOR_PRESETS[anchor] ? anchor : 'crown',
      dataUrl,
    };
    const next = [item, ...loadCustomLooks()].slice(0, 24);
    saveCustomLooks(next);
    return item;
  } finally {
    bitmap.close?.();
  }
}

export function createCustomLookFromText(text, { name = '', anchor = 'crown' } = {}) {
  const clean = (text || 'COOL').trim().slice(0, 10);
  const size = 280;
  const art = document.createElement('canvas');
  art.width = size;
  art.height = size;
  const ctx = art.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const g = ctx.createLinearGradient(0, size * 0.25, 0, size * 0.75);
  g.addColorStop(0, '#fef08a');
  g.addColorStop(1, '#f59e0b');
  ctx.font = `900 ${clean.length <= 3 ? 112 : 58}px system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = g;
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 10;
  ctx.strokeText(clean, size / 2, size / 2 + 4);
  ctx.fillText(clean, size / 2, size / 2 + 4);
  const cut = wrapWithDieCutBorder(art, 9);
  const item = {
    id: `custom_${Date.now().toString(36)}`,
    cat: 'custom',
    name: (name || clean).trim().slice(0, 28),
    anchor: ANCHOR_PRESETS[anchor] ? anchor : 'crown',
    dataUrl: cut.toDataURL('image/webp', 0.9),
  };
  const next = [item, ...loadCustomLooks()].slice(0, 24);
  saveCustomLooks(next);
  return item;
}
export const createCustomLookFromEmoji = createCustomLookFromText;

export function resolveLookPlacement(look, faceBox, manual) {
  if (!look) return null;
  const preset = ANCHOR_PRESETS[look.anchor] || ANCHOR_PRESETS.crown;
  const dx = manual?.dx || 0;
  const dy = manual?.dy || 0;
  const scaleMul = manual?.scale || 1;
  const rot = manual?.rot || 0;

  if (faceBox && faceBox.w > 0.06) {
    const cx = faceBox.cx + dx;
    const cy = faceBox.cy + faceBox.w * preset.faceDy + dy;
    const size = Math.min(0.95, Math.max(0.14, faceBox.w * preset.faceScale * scaleMul));
    return { cx, cy, size, rot: (faceBox.roll || 0) + rot };
  }
  return {
    cx: preset.defaultX + dx,
    cy: preset.defaultY + dy,
    size: Math.min(0.95, Math.max(0.14, preset.defaultScale * scaleMul)),
    rot,
  };
}

export function drawLookOnSquareCanvas(ctx, canvasSize, look, faceBox, manual) {
  if (!look || !ctx) return;
  const sprite = getLookSprite(look, 320);
  if (!sprite) return;
  if (sprite instanceof HTMLImageElement && !sprite.complete) return;
  const p = resolveLookPlacement(look, faceBox, manual);
  if (!p) return;
  const px = p.cx * canvasSize;
  const py = p.cy * canvasSize;
  const drawSize = p.size * canvasSize;
  ctx.save();
  ctx.translate(px, py);
  if (p.rot) ctx.rotate(p.rot);
  ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
  ctx.restore();
}

export function createLiveFaceTracker() {
  let nativeDetector = null;
  if (typeof window !== 'undefined' && 'FaceDetector' in window) {
    try {
      // eslint-disable-next-line no-undef
      nativeDetector = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    } catch {
      nativeDetector = null;
    }
  }
  const probe = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (probe) { probe.width = 72; probe.height = 72; }
  const pctx = probe?.getContext('2d', { willReadFrequently: true });
  let smooth = null;
  let busy = false;

  const lerp = (a, b, t) => a + (b - a) * t;

  async function detect(video, { mirror = true, zoomBy = 1 } = {}) {
    if (busy || !video || video.readyState < 2 || !video.videoWidth || !probe || !pctx) return smooth;
    busy = true;
    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const side = Math.min(vw, vh) / Math.max(1, zoomBy);
      const sx = (vw - side) / 2;
      const sy = (vh - side) / 2;
      pctx.save();
      pctx.clearRect(0, 0, 72, 72);
      if (mirror) {
        pctx.translate(72, 0);
        pctx.scale(-1, 1);
      }
      pctx.drawImage(video, sx, sy, side, side, 0, 0, 72, 72);
      pctx.restore();

      let rawBox = null;
      if (nativeDetector) {
        try {
          const faces = await nativeDetector.detect(probe);
          if (faces && faces.length) {
            const b = faces[0].boundingBox;
            let roll = 0;
            const lm = faces[0].landmarks || [];
            const eyes = lm.filter((l) => l.type === 'eye');
            if (eyes.length >= 2 && eyes[0].locations?.[0] && eyes[1].locations?.[0]) {
              const [e1, e2] = [eyes[0].locations[0], eyes[1].locations[0]].sort((a, c) => a.x - c.x);
              roll = Math.atan2(e2.y - e1.y, e2.x - e1.x) * 0.7;
            }
            rawBox = {
              cx: (b.x + b.width / 2) / 72,
              cy: (b.y + b.height / 2) / 72,
              w: b.width / 72,
              roll,
            };
          }
        } catch {
          nativeDetector = null;
        }
      }

      if (!rawBox) {
        const data = pctx.getImageData(0, 0, 72, 72).data;
        let sumX = 0; let sumY = 0; let count = 0;
        let minX = 72; let maxX = 0;
        for (let y = 8; y < 64; y += 2) {
          for (let x = 10; x < 62; x += 2) {
            const idx = (y * 72 + x) * 4;
            const r = data[idx]; const g = data[idx + 1]; const b = data[idx + 2];
            if (r > 85 && g > 40 && b > 25 && r > g && r > b && (r - Math.min(g, b)) > 18) {
              sumX += x; sumY += y; count += 1;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
            }
          }
        }
        if (count >= 18) {
          const estW = Math.min(0.62, Math.max(0.24, ((maxX - minX) / 72) * 0.92));
          rawBox = {
            cx: sumX / count / 72,
            cy: sumY / count / 72,
            w: estW,
            roll: 0,
          };
        }
      }

      if (rawBox) {
        smooth = smooth
          ? {
            cx: lerp(smooth.cx, rawBox.cx, 0.42),
            cy: lerp(smooth.cy, rawBox.cy, 0.42),
            w: lerp(smooth.w, rawBox.w, 0.35),
            roll: lerp(smooth.roll, rawBox.roll, 0.35),
          }
          : rawBox;
      }
      return smooth;
    } finally {
      busy = false;
    }
  }

  return { detect };
}
