// Client-side Monthly / Yearly Video Recap exporter using canvas.captureStream(30) + MediaRecorder.
import { pickMime } from './cameraMedia.js';
import { fullDate, thumb } from './format.js';

async function loadImage(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('img');
  const blob = await res.blob();
  return createImageBitmap(blob);
}

function drawRounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCover(ctx, img, x, y, w, h, zoom = 1) {
  const iw = img.width || 1;
  const ih = img.height || 1;
  const side = Math.min(iw, ih) / Math.max(1, zoom);
  const sx = (iw - side) / 2;
  const sy = (ih - side) / 2;
  ctx.drawImage(img, sx, sy, side, side, x, y, w, h);
}

/**
 * Render an animated 1080x1080 Locket Recap video from a list of moments + stats.
 * Returns { blob, ext }.
 */
export async function renderRecapVideo({
  moments = [],
  stats = {},
  title = 'Locket Recap',
  subtitle = '',
  watermark = true,
  onProgress,
}) {
  const mime = pickMime();
  if (!mime) throw new Error('Trình duyệt này không hỗ trợ xuất video MediaRecorder.');

  const picked = (moments || []).filter((m) => m?.image).slice(0, 14);
  if (!picked.length) throw new Error('Chưa có đủ ảnh trong khoảng thời gian này để tạo Video Recap.');

  onProgress?.(0.05, 'Đang tải ảnh kỷ niệm…');
  const slides = [];
  for (let i = 0; i < picked.length; i += 1) {
    try {
      const bmp = await loadImage(thumb(picked[i].image, 360));
      slides.push({ bmp, m: picked[i] });
    } catch { /* skip broken */ }
    onProgress?.(0.05 + (i / picked.length) * 0.25, `Đang chuẩn bị ảnh (${i + 1}/${picked.length})…`);
  }
  if (!slides.length) throw new Error('Không tải được ảnh để dựng video.');

  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  const stream = canvas.captureStream(30);
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3_600_000 });
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  const done = new Promise((resolve, reject) => {
    recorder.onstop = () => {
      slides.forEach((s) => s.bmp.close?.());
      stream.getTracks().forEach((t) => t.stop());
      const type = mime.split(';')[0];
      resolve({ blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm' });
    };
    recorder.onerror = (e) => {
      slides.forEach((s) => s.bmp.close?.());
      stream.getTracks().forEach((t) => t.stop());
      reject(e?.error || new Error('Lỗi ghi video Recap'));
    };
  });

  const introMs = 1700;
  const slideMs = 950;
  const outroMs = 1700;
  const totalMs = introMs + slides.length * slideMs + outroMs;

  const paintFrame = (t) => {
    const bg = ctx.createLinearGradient(0, 0, S, S);
    bg.addColorStop(0, '#18140d');
    bg.addColorStop(0.55, '#0e0e11');
    bg.addColorStop(1, '#1b150c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, S, S);

    if (t < introMs) {
      const p = Math.min(1, t / 600);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = '#ffc629';
      ctx.font = '900 72px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, S / 2, S * 0.41);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 38px system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle || `${slides.length} khoảnh khắc đáng nhớ`, S / 2, S * 0.49);
      ctx.fillStyle = 'rgba(255, 198, 41, 0.9)';
      ctx.font = '800 32px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Chuỗi ${stats.myStreak || 0} ngày · ${stats.total || slides.length} Lockets`, S / 2, S * 0.58);
      ctx.restore();
      return;
    }

    const slideElapsed = t - introMs;
    if (slideElapsed < slides.length * slideMs) {
      const idx = Math.min(slides.length - 1, Math.floor(slideElapsed / slideMs));
      const local = (slideElapsed - idx * slideMs) / slideMs;
      const cur = slides[idx];

      // Ambient blur background
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawCover(ctx, cur.bmp, 0, 0, S, S, 1.05);
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillRect(0, 0, S, S);
      ctx.restore();

      // Main rounded square card with gentle Ken Burns zoom
      const pad = 74;
      const card = S - pad * 2;
      ctx.save();
      drawRounded(ctx, pad, pad - 14, card, card, 72);
      ctx.clip();
      drawCover(ctx, cur.bmp, pad, pad - 14, card, card, 1.0 + local * 0.08);
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 198, 41, 0.35)';
      ctx.lineWidth = 4;
      drawRounded(ctx, pad, pad - 14, card, card, 72);
      ctx.stroke();

      // Caption / Date pill at bottom
      const capText = (cur.m.caption || fullDate(cur.m.createdAt).split(' · ')[1] || '').slice(0, 44);
      if (capText) {
        ctx.font = '800 30px system-ui, -apple-system, sans-serif';
        const tw = Math.min(card - 80, ctx.measureText(capText).width + 56);
        ctx.fillStyle = 'rgba(18, 18, 22, 0.78)';
        drawRounded(ctx, (S - tw) / 2, pad + card - 92, tw, 60, 30);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(capText, S / 2, pad + card - 51);
      }

      // Slide counter & optional watermark
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${idx + 1} / ${slides.length}`, pad + 8, S - 24);
      if (watermark) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffc629';
        ctx.fillText('LOCKET RECAP', S - pad - 8, S - 24);
      }
      return;
    }

    // Outro card
    const outroT = slideElapsed - slides.length * slideMs;
    const p = Math.min(1, outroT / 450);
    ctx.save();
    ctx.globalAlpha = p;
    ctx.fillStyle = '#ffc629';
    ctx.font = '900 66px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(watermark ? 'LOCKET' : 'KỶ NIỆM', S / 2, S * 0.43);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    const topFriend = stats.topFriends?.[0]?.user?.name;
    ctx.fillText(topFriend ? `Bạn thân nhất: ${topFriend}` : `${stats.total || slides.length} khoảnh khắc đã lưu`, S / 2, S * 0.52);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(subtitle || title, S / 2, S * 0.59);
    ctx.restore();
  };

  paintFrame(0);
  recorder.start(200);
  const startAt = performance.now();

  await new Promise((resolve) => {
    const tick = setInterval(() => {
      const elapsed = performance.now() - startAt;
      paintFrame(Math.min(elapsed, totalMs));
      onProgress?.(0.3 + Math.min(0.68, (elapsed / totalMs) * 0.68), 'Đang xuất video Recap…');
      if (elapsed >= totalMs) {
        clearInterval(tick);
        recorder.stop();
        resolve();
      }
    }, 1000 / 30);
  });

  onProgress?.(1, 'Hoàn tất!');
  return done;
}
