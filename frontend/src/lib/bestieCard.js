// 9:16 (1080x1920) "Độ hợp cạ" (Bestie Compatibility Card) Canvas generator & Share modal.
import { createElement as h, useEffect, useState } from 'react';
import { downloadBlob, fullDate, thumb, vibrate } from './format.js';
import { Icon } from './icons.jsx';
import { ui } from '../ui/overlays.jsx';

function drawRounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitText(ctx, text, maxW) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  if (ctx.measureText(raw).width <= maxW) return raw;
  let s = raw;
  while (s.length > 2 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

async function loadAvatarBitmap(avatarUrl) {
  if (!avatarUrl) return null;
  const candidates = [thumb(avatarUrl, 360), avatarUrl].filter(Boolean);
  for (const url of candidates) {
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) continue;
      const blob = await res.blob();
      return await createImageBitmap(blob);
    } catch { /* fallback to initials */ }
  }
  return null;
}

function drawAvatarCircle(ctx, bmp, user, cx, cy, r) {
  ctx.save();
  // Outer golden halo
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, '#FFF1B2');
  ringGrad.addColorStop(0.45, '#F5B841');
  ringGrad.addColorStop(1, '#B87A14');
  ctx.shadowColor = 'rgba(245, 184, 65, 0.42)';
  ctx.shadowBlur = 32;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
  ctx.fillStyle = ringGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Inner dark separator ring
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fillStyle = '#0e0e13';
  ctx.fill();

  // Clip avatar circle
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (bmp) {
    const side = Math.min(bmp.width, bmp.height);
    const sx = (bmp.width - side) / 2;
    const sy = (bmp.height - side) / 2;
    ctx.drawImage(bmp, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
  } else {
    const bg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    bg.addColorStop(0, '#383846');
    bg.addColorStop(1, '#1e1e26');
    ctx.fillStyle = bg;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const initials = String(user?.firstName || user?.name || '?').trim().slice(0, 2).toUpperCase();
    ctx.fillStyle = '#ffd562';
    ctx.font = `900 ${Math.round(r * 0.72)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 4);
  }
  ctx.restore();
}

function computeBestieScore({ momentsCount = 0, commentsCount = 0, streakDays = 0 }) {
  const raw = 78 + Math.min(12, Math.round(Math.log2(momentsCount + 1) * 2.5))
    + Math.min(6, Math.round(Math.log2(commentsCount + 1) * 1.6))
    + Math.min(4, Math.floor(streakDays / 3));
  const score = Math.max(80, Math.min(99, raw));
  const title = score >= 96 ? 'Cặp bài trùng vũ trụ ✨'
    : score >= 92 ? 'Tri kỷ Locket chính hiệu 💛'
      : score >= 87 ? 'Hợp cạ cực đỉnh 🔥'
        : 'Bạn thân hệ chiến 🫶';
  return { score, title };
}

function drawMetricCard(ctx, x, y, w, h, title, value, sub, accent = false) {
  ctx.save();
  ctx.fillStyle = accent ? 'rgba(245, 184, 65, 0.14)' : 'rgba(255, 255, 255, 0.06)';
  drawRounded(ctx, x, y, w, h, 38);
  ctx.fill();
  ctx.strokeStyle = accent ? 'rgba(255, 214, 92, 0.48)' : 'rgba(255, 255, 255, 0.13)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, x + 36, y + 60);

  ctx.fillStyle = accent ? '#ffd666' : '#ffffff';
  ctx.font = '900 56px system-ui, -apple-system, sans-serif';
  ctx.fillText(fitText(ctx, value, w - 72), x + 36, y + 132);

  if (sub) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.font = '700 25px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, sub, w - 72), x + 36, y + 178);
  }
  ctx.restore();
}

/**
 * Render a 1080x1920 (9:16 Story) Bestie Compatibility Card PNG Blob.
 */
export async function renderBestieCard({
  me = {},
  friend = {},
  momentsCount = 0,
  videosCount = 0,
  commentsCount = 0,
  streakDays = 0,
  topEmojis = ['💛', '🔥', '😍', '🫶'],
  sinceMs = 0,
  watermark = true,
}) {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const [meBmp, friendBmp] = await Promise.all([
    loadAvatarBitmap(me?.avatar),
    loadAvatarBitmap(friend?.avatar),
  ]);

  try {
    // Rich dark midnight + warm gold + rose cosmic backdrop
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1e140c');
    bg.addColorStop(0.38, '#100e18');
    bg.addColorStop(0.75, '#191020');
    bg.addColorStop(1, '#120e0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const g1 = ctx.createRadialGradient(W * 0.25, H * 0.22, 20, W * 0.25, H * 0.22, 620);
    g1.addColorStop(0, 'rgba(255, 198, 41, 0.26)');
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.78, H * 0.34, 20, W * 0.78, H * 0.34, 580);
    g2.addColorStop(0, 'rgba(244, 114, 182, 0.22)');
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative stars
    const stars = [
      [148, 224, 12], [932, 260, 14], [124, 710, 9], [952, 690, 11],
      [186, 1520, 10], [898, 1554, 12], [540, 170, 8],
    ];
    ctx.fillStyle = 'rgba(255, 228, 132, 0.62)';
    stars.forEach(([sx, sy, sr]) => {
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + sr);
      ctx.quadraticCurveTo(sx, sy, sx - sr, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - sr);
      ctx.fill();
    });

    // Top badge pill
    const topW = 420;
    ctx.fillStyle = 'rgba(255, 198, 41, 0.16)';
    drawRounded(ctx, (W - topW) / 2, 132, topW, 64, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.48)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd666';
    ctx.font = '900 26px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOCKET · ĐỘ HỢP CẠ', W / 2, 164);

    // Dual overlapping Avatars
    const avY = 445;
    const avR = 148;
    drawAvatarCircle(ctx, meBmp, me, W / 2 - 118, avY, avR);
    drawAvatarCircle(ctx, friendBmp, friend, W / 2 + 118, avY, avR);

    // Center glowing heart connector emblem
    ctx.save();
    ctx.shadowColor = 'rgba(255, 198, 41, 0.65)';
    ctx.shadowBlur = 24;
    ctx.beginPath();
    ctx.arc(W / 2, avY + 96, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#181410';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffd666';
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.font = '44px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💛', W / 2, avY + 99);
    ctx.restore();

    // Pair names
    const meName = me?.firstName || me?.name || 'Bạn';
    const frName = friend?.firstName || friend?.name || 'Bạn thân';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 62px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, `${meName}  ×  ${frName}`, W - 120), W / 2, 704);

    const sinceLabel = sinceMs ? `Kết nối Locket từ ${fullDate(sinceMs).split(' · ')[1] || ''}` : 'Hội bạn thân trên Locket';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = '700 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(sinceLabel, W / 2, 760);

    // Compatibility Score Hero Box
    const { score, title } = computeBestieScore({ momentsCount, commentsCount, streakDays });
    const boxX = 72;
    const boxY = 824;
    const boxW = W - boxX * 2;
    const boxH = 264;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    drawRounded(ctx, boxX, boxY, boxW, boxH, 44);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.42)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('CHỈ SỐ ĐỘ HỢP CẠ', W / 2, boxY + 58);

    const scoreGrad = ctx.createLinearGradient(W * 0.3, boxY + 70, W * 0.7, boxY + 170);
    scoreGrad.addColorStop(0, '#FFF2BA');
    scoreGrad.addColorStop(0.5, '#FFC629');
    scoreGrad.addColorStop(1, '#F472B6');
    ctx.fillStyle = scoreGrad;
    ctx.font = '900 106px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${score}%`, W / 2, boxY + 162);

    // Progress meter inside hero box
    const barX = boxX + 56;
    const barW = boxW - 112;
    const barY = boxY + 188;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    drawRounded(ctx, barX, barY, barW, 18, 9);
    ctx.fill();
    const fillGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    fillGrad.addColorStop(0, '#FFE484');
    fillGrad.addColorStop(0.6, '#F5B841');
    fillGrad.addColorStop(1, '#F472B6');
    ctx.fillStyle = fillGrad;
    drawRounded(ctx, barX, barY, Math.round(barW * (score / 100)), 18, 9);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, W / 2, boxY + 245);

    // 2x2 Metrics Grid
    const gap = 28;
    const tileW = (W - boxX * 2 - gap) / 2;
    const tileH = 216;
    const gy1 = boxY + boxH + 38;
    const gy2 = gy1 + tileH + gap;
    const emojiLine = (Array.isArray(topEmojis) && topEmojis.length ? topEmojis : ['💛', '🔥', '😍', '🫶']).slice(0, 4).join(' ');

    drawMetricCard(
      ctx, boxX, gy1, tileW, tileH,
      '📸 LOCKET GỬI QUA LẠI',
      `${momentsCount}`,
      videosCount ? `Gồm ${videosCount} video khoảnh khắc` : 'Khoảnh khắc đã đồng bộ',
      true,
    );
    drawMetricCard(
      ctx, boxX + tileW + gap, gy1, tileW, tileH,
      '🔥 CHUỖI GIỮ LỬA',
      `${streakDays} ngày`,
      streakDays >= 7 ? 'Bền vững không tắt lửa' : 'Đang thắp sáng mỗi ngày',
      false,
    );
    drawMetricCard(
      ctx, boxX, gy2, tileW, tileH,
      '💬 TƯƠNG TÁC',
      `${commentsCount}`,
      'Bình luận & phản hồi qua lại',
      false,
    );
    drawMetricCard(
      ctx, boxX + tileW + gap, gy2, tileW, tileH,
      '✨ CẢM XÚC NỔI BẬT',
      emojiLine,
      'Biểu cảm hay thả nhất',
      true,
    );

    // Footer Story CTA tag
    const fy = H - 148;
    ctx.fillStyle = 'rgba(255, 198, 41, 0.14)';
    drawRounded(ctx, W / 2 - 280, fy - 38, 560, 74, 37);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd562';
    ctx.font = '900 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(watermark ? 'LOCKET WEB · CHIA SẺ LÊN STORY 9:16' : 'KỶ NIỆM BẠN THÂN 9:16', W / 2, fy - 1);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.96));
    if (!blob) throw new Error('Không tạo được ảnh Thẻ Độ hợp cạ');
    return { blob, score, title };
  } finally {
    meBmp?.close?.();
    friendBmp?.close?.();
  }
}

function BestieCardModalBody({ options }) {
  const [state, setState] = useState({ loading: true, url: '', blob: null, error: '', score: 0 });

  useEffect(() => {
    let alive = true;
    let objUrl = '';
    renderBestieCard(options).then(({ blob, score }) => {
      if (!alive) return;
      objUrl = URL.createObjectURL(blob);
      setState({ loading: false, url: objUrl, blob, error: '', score });
    }).catch((err) => {
      if (alive) setState({ loading: false, url: '', blob: null, error: err?.message || 'Không tạo được thẻ', score: 0 });
    });
    return () => {
      alive = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [options]);

  const safeSlug = (options.friend?.username || options.friend?.firstName || 'bestie').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'bestie';
  const fileName = `locket-do-hop-ca-${safeSlug}-9x16.png`;

  const handleDownload = () => {
    if (!state.blob) return;
    downloadBlob(state.blob, fileName);
    vibrate(12);
    ui.success('Đã lưu Thẻ Độ hợp cạ 9:16 vào máy!');
  };

  const handleShare = async () => {
    if (!state.blob) return;
    try {
      const file = new File([state.blob], fileName, { type: 'image/png' });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({
          title: 'Thẻ Độ hợp cạ Locket',
          text: `Độ hợp cạ ${state.score}% cùng ${options.friend?.name || 'bạn thân'} trên Locket 💛`,
          files: [file],
        });
        vibrate([10, 24, 10]);
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }
    handleDownload();
  };

  return h(
    'div',
    { className: 'gold-sheet bestie-sheet' },
    h(
      'div',
      { className: 'gold-sheet-head' },
      h('h2', null, 'Thẻ Độ hợp cạ 9:16'),
      h('p', null, 'Sẵn sàng đăng thẳng lên Instagram, TikTok hoặc Facebook Story'),
    ),
    h(
      'div',
      { className: 'bestie-preview-stage' },
      state.loading
        ? h('div', { className: 'bestie-loading' }, h('span', { className: 'spinner lg' }), h('small', null, 'Đang vẽ thẻ 1080×1920…'))
        : state.error
          ? h('div', { className: 'empty' }, state.error)
          : h('img', { className: 'bestie-card-img', src: state.url, alt: 'Thẻ Độ hợp cạ 9:16' }),
    ),
    h(
      'div',
      { className: 'bestie-actions' },
      h(
        'button',
        { type: 'button', className: 'btn btn-dark', disabled: !state.blob, onClick: handleDownload },
        h(Icon, { name: 'download' }),
        ' Tải ảnh 9:16',
      ),
      h(
        'button',
        { type: 'button', className: 'btn btn-gold-cta', disabled: !state.blob, onClick: handleShare },
        h(Icon, { name: 'share' }),
        ' Chia sẻ Story',
      ),
    ),
  );
}

export function openBestieCardModal(options) {
  ui.sheet(() => h(BestieCardModalBody, { options }), { full: true, className: 'sheet-dark-elevated' });
}
