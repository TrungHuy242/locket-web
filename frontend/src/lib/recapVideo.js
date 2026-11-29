// Client-side Vertical 9:16 (1080x1920) Story Video Recap exporter using canvas.captureStream(30) + MediaRecorder.
// Features Instagram/TikTok Story progress bars, smooth crossfade + slide transitions, Ken Burns motion,
// ambient full-bleed backdrop, and an end Stats Summary Card ready to post to Stories.
import { pickMime } from './cameraMedia.js';
import { fullDate, thumb } from './format.js';

async function loadImage(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('img');
  const blob = await res.blob();
  return createImageBitmap(blob);
}

async function loadBestMomentImage(m) {
  const candidates = [m?.image, thumb(m?.image, 360)].filter(Boolean);
  for (const url of candidates) {
    try {
      return await loadImage(url);
    } catch { /* try next candidate */ }
  }
  throw new Error('img');
}

function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - (1 - c) ** 3;
}

function easeInOutQuad(x) {
  const c = Math.max(0, Math.min(1, x));
  return c < 0.5 ? 2 * c * c : 1 - ((-2 * c + 2) ** 2) / 2;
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
  const targetRatio = w / h;
  const imgRatio = iw / ih;
  let sw = iw;
  let sh = ih;
  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
  } else {
    sh = iw / targetRatio;
  }
  sw /= Math.max(1, zoom);
  sh /= Math.max(1, zoom);
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function fitText(ctx, text, maxW) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  if (ctx.measureText(raw).width <= maxW) return raw;
  let s = raw;
  while (s.length > 2 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

function paintBackdrop(ctx, W, H) {
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1c1509');
  bg.addColorStop(0.42, '#0d0d10');
  bg.addColorStop(1, '#1a1308');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.5, H * 0.24, 40, W * 0.5, H * 0.24, W * 0.85);
  glow.addColorStop(0, 'rgba(255, 204, 64, 0.22)');
  glow.addColorStop(0.55, 'rgba(255, 184, 0, 0.05)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function drawStoryProgress(ctx, W, total, activeIdx, activeRatio) {
  const padX = 48;
  const gap = 10;
  const y = 74;
  const h = 7;
  const count = Math.max(1, total);
  const segW = (W - padX * 2 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i += 1) {
    const x = padX + i * (segW + gap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    drawRounded(ctx, x, y, segW, h, h / 2);
    ctx.fill();

    let fill = 0;
    if (i < activeIdx) fill = 1;
    else if (i === activeIdx) fill = Math.max(0, Math.min(1, activeRatio));
    if (fill > 0) {
      ctx.fillStyle = '#ffd159';
      drawRounded(ctx, x, y, Math.max(h, segW * fill), h, h / 2);
      ctx.fill();
    }
  }
}

function paintSlideLayer(ctx, W, H, slide, localRatio, alpha, translateX = 0, scaleMul = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;

  // Ambient full-bleed 9:16 blurred/darkened photo backdrop
  ctx.save();
  ctx.globalAlpha = alpha * 0.34;
  drawCover(ctx, slide.bmp, 0, 0, W, H, 1.12);
  ctx.fillStyle = 'rgba(10, 10, 14, 0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Centered 9:16 Story Locket square card
  const cardSize = 936;
  const cx = (W - cardSize) / 2;
  const cy = 438;
  const radius = 84;

  ctx.save();
  ctx.translate(W / 2 + translateX, cy + cardSize / 2);
  ctx.scale(scaleMul, scaleMul);
  ctx.translate(-W / 2, -(cy + cardSize / 2));

  // Soft gold ambient halo under card
  ctx.shadowColor = 'rgba(255, 198, 41, 0.24)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#121216';
  drawRounded(ctx, cx, cy, cardSize, cardSize, radius);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip & draw photo with gentle Ken Burns zoom
  ctx.save();
  drawRounded(ctx, cx, cy, cardSize, cardSize, radius);
  ctx.clip();
  drawCover(ctx, slide.bmp, cx, cy, cardSize, cardSize, 1.0 + localRatio * 0.075);
  ctx.restore();

  // Metallic gold stroke rim
  const rimGrad = ctx.createLinearGradient(cx, cy, cx + cardSize, cy + cardSize);
  rimGrad.addColorStop(0, 'rgba(255, 228, 132, 0.72)');
  rimGrad.addColorStop(0.5, 'rgba(232, 168, 56, 0.42)');
  rimGrad.addColorStop(1, 'rgba(255, 228, 132, 0.65)');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 5;
  drawRounded(ctx, cx, cy, cardSize, cardSize, radius);
  ctx.stroke();

  // Author & Date pill above card
  const authorName = slide.m.mine ? 'Bạn' : (slide.m.user?.firstName || slide.m.user?.name || 'Bạn bè');
  const dateOnly = slide.m.createdAt ? (fullDate(slide.m.createdAt).split(' · ')[1] || '') : '';
  const topLabel = [authorName, dateOnly].filter(Boolean).join('  ·  ');
  if (topLabel) {
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    const labelStr = fitText(ctx, topLabel, cardSize - 60);
    const pillW = Math.min(cardSize - 40, ctx.measureText(labelStr).width + 64);
    ctx.fillStyle = 'rgba(22, 22, 28, 0.78)';
    drawRounded(ctx, (W - pillW) / 2, cy - 92, pillW, 64, 32);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelStr, W / 2, cy - 60);
  }

  // Caption glass pill overlapping bottom of card
  const capRaw = (slide.m.caption || '').trim();
  if (capRaw) {
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    const capStr = fitText(ctx, capRaw, cardSize - 110);
    const pillW = Math.min(cardSize - 56, ctx.measureText(capStr).width + 72);
    const pillY = cy + cardSize - 104;
    ctx.fillStyle = 'rgba(14, 14, 18, 0.82)';
    drawRounded(ctx, (W - pillW) / 2, pillY, pillW, 74, 37);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(capStr, W / 2, pillY + 37);
  }

  ctx.restore();
  ctx.restore();
}

function drawStatTile(ctx, x, y, w, h, label, value, sub, highlight = false) {
  ctx.save();
  ctx.fillStyle = highlight ? 'rgba(255, 198, 41, 0.14)' : 'rgba(255, 255, 255, 0.06)';
  drawRounded(ctx, x, y, w, h, 38);
  ctx.fill();
  ctx.strokeStyle = highlight ? 'rgba(255, 214, 92, 0.52)' : 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.font = '700 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(label, x + 36, y + 60);

  ctx.fillStyle = highlight ? '#ffd562' : '#ffffff';
  ctx.font = '900 58px system-ui, -apple-system, sans-serif';
  ctx.fillText(fitText(ctx, value, w - 72), x + 36, y + 132);

  if (sub) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.font = '700 25px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, sub, w - 72), x + 36, y + 178);
  }
  ctx.restore();
}

/**
 * Render an animated vertical 9:16 (1080x1920) Locket Story Recap video
 * with smooth crossfade/slide transitions and a Story-ready Stats Summary Card.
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

  onProgress?.(0.05, 'Đang tải ảnh độ phân giải cao…');
  const slides = [];
  for (let i = 0; i < picked.length; i += 1) {
    try {
      const bmp = await loadBestMomentImage(picked[i]);
      slides.push({ bmp, m: picked[i] });
    } catch { /* skip broken */ }
    onProgress?.(0.05 + (i / picked.length) * 0.25, `Đang chuẩn bị ảnh (${i + 1}/${picked.length})…`);
  }
  if (!slides.length) throw new Error('Không tải được ảnh để dựng video.');

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const stream = canvas.captureStream(30);
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_200_000 });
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

  const introMs = 1800;
  const slideMs = 1100;
  const transMs = 260;
  const outroMs = 2600;
  const totalMs = introMs + slides.length * slideMs + outroMs;
  const topFriend = stats.topFriends?.[0];

  const paintFrame = (t) => {
    paintBackdrop(ctx, W, H);

    // 1. INTRO CARD (9:16 Story Opening)
    if (t < introMs) {
      const p = easeOutCubic(t / 700);
      const lift = (1 - p) * 44;

      // Subtle background mosaic of up to 3 preview slides
      ctx.save();
      ctx.globalAlpha = 0.16 * p;
      drawCover(ctx, slides[0].bmp, 0, 0, W, H, 1.15);
      ctx.fillStyle = 'rgba(10, 10, 13, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = p;

      // Top Story Badge Pill
      const pillW = 360;
      ctx.fillStyle = 'rgba(255, 198, 41, 0.16)';
      drawRounded(ctx, (W - pillW) / 2, 610 + lift, pillW, 64, 32);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 214, 92, 0.55)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffd666';
      ctx.font = '900 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LOCKET STORY RECAP', W / 2, 642 + lift);

      // Gold metallic gradient title
      const titleGrad = ctx.createLinearGradient(W * 0.2, 720, W * 0.8, 860);
      titleGrad.addColorStop(0, '#FFF0B0');
      titleGrad.addColorStop(0.5, '#FFC629');
      titleGrad.addColorStop(1, '#E0991B');
      ctx.fillStyle = titleGrad;
      ctx.font = '900 88px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(fitText(ctx, title, W - 120), W / 2, 795 + lift);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 42px system-ui, -apple-system, sans-serif';
      ctx.fillText(fitText(ctx, subtitle || `${slides.length} khoảnh khắc đáng nhớ`, W - 140), W / 2, 875 + lift);

      // Mini highlights pill
      const metaStr = `🔥 Chuỗi ${stats.myStreak || 0} ngày  ·  📸 ${stats.total || slides.length} khoảnh khắc`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.font = '700 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(metaStr, W / 2, 980 + lift);

      // Preview thumbnail trio
      const trio = slides.slice(0, 3);
      const tSize = 210;
      const gap = 28;
      const startX = (W - (trio.length * tSize + (trio.length - 1) * gap)) / 2;
      trio.forEach((s, idx) => {
        const tx = startX + idx * (tSize + gap);
        const ty = 1100 + lift + (idx === 1 ? -18 : 0);
        ctx.save();
        drawRounded(ctx, tx, ty, tSize, tSize, 42);
        ctx.clip();
        drawCover(ctx, s.bmp, tx, ty, tSize, tSize, 1.04);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255, 214, 92, 0.45)';
        ctx.lineWidth = 3;
        drawRounded(ctx, tx, ty, tSize, tSize, 42);
        ctx.stroke();
      });

      ctx.restore();
      return;
    }

    // 2. PHOTO SLIDES WITH SMOOTH CROSSFADE + SLIDE TRANSITION
    const slideElapsed = t - introMs;
    if (slideElapsed < slides.length * slideMs) {
      const idx = Math.min(slides.length - 1, Math.floor(slideElapsed / slideMs));
      const localMs = slideElapsed - idx * slideMs;
      const localRatio = localMs / slideMs;
      const cur = slides[idx];

      if (idx > 0 && localMs < transMs) {
        const tr = easeInOutQuad(localMs / transMs);
        const prev = slides[idx - 1];
        paintSlideLayer(ctx, W, H, prev, 1, 1 - tr, -tr * 72, 1 - tr * 0.04);
        paintSlideLayer(ctx, W, H, cur, localRatio, tr, (1 - tr) * 72, 0.96 + tr * 0.04);
      } else {
        const fadeIn = idx === 0 && localMs < transMs ? easeOutCubic(localMs / transMs) : 1;
        paintSlideLayer(ctx, W, H, cur, localRatio, fadeIn, 0, 0.97 + fadeIn * 0.03);
      }

      // Top Instagram-style Story progress bars
      drawStoryProgress(ctx, W, slides.length, idx, localRatio);

      // Header branding under Story bar
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(fitText(ctx, title, 640), 54, 148);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.textAlign = 'right';
      ctx.fillText(`${idx + 1} / ${slides.length}`, W - 54, 148);
      ctx.restore();

      // Footer Story Tag / Watermark
      if (watermark) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 214, 92, 0.9)';
        ctx.font = '900 28px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LOCKET RECAP · 9:16 STORY', W / 2, H - 110);
        ctx.restore();
      }
      return;
    }

    // 3. OUTRO STATS SUMMARY CARD (9:16 Story Shareable Card)
    const outroT = slideElapsed - slides.length * slideMs;
    const p = easeOutCubic(outroT / 520);
    const lift = (1 - p) * 38;

    drawStoryProgress(ctx, W, slides.length, slides.length, 1);

    ctx.save();
    ctx.globalAlpha = p;

    // Header
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffd562';
    ctx.font = '900 30px system-ui, -apple-system, sans-serif';
    ctx.fillText('TỔNG KẾT KỶ NIỆM', W / 2, 236 + lift);

    const outGrad = ctx.createLinearGradient(W * 0.2, 250, W * 0.8, 350);
    outGrad.addColorStop(0, '#FFF1B8');
    outGrad.addColorStop(0.5, '#FFC629');
    outGrad.addColorStop(1, '#E0991B');
    ctx.fillStyle = outGrad;
    ctx.font = '900 80px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, title, W - 120), W / 2, 336 + lift);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '700 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, subtitle || 'Những khoảnh khắc đẹp nhất cùng bạn bè', W - 140), W / 2, 398 + lift);

    // 2x2 Stats Grid
    const gx = 72;
    const gap = 28;
    const tileW = (W - gx * 2 - gap) / 2;
    const tileH = 220;
    const y1 = 472 + lift;
    const y2 = y1 + tileH + gap;

    drawStatTile(
      ctx, gx, y1, tileW, tileH,
      '🔥 CHUỖI NGÀY ĐĂNG',
      `${stats.myStreak || 0} ngày`,
      `Kỷ lục: ${stats.myLongestStreak || stats.myStreak || 0} ngày`,
      true,
    );
    drawStatTile(
      ctx, gx + tileW + gap, y1, tileW, tileH,
      '📸 TỔNG KHOẢNH KHẮC',
      `${stats.total || slides.length}`,
      `${stats.photos || slides.length} ảnh · ${stats.videos || 0} video`,
      false,
    );
    drawStatTile(
      ctx, gx, y2, tileW, tileH,
      '🗓️ NGÀY CÓ KỶ NIỆM',
      `${stats.activeDays || 0} ngày`,
      `Bạn đã gửi: ${stats.mineCount || 0}`,
      false,
    );
    drawStatTile(
      ctx, gx + tileW + gap, y2, tileW, tileH,
      '💛 BẠN THÂN NHẤT',
      topFriend?.user?.firstName || topFriend?.user?.name || `${stats.friendsCount || 0} ảnh`,
      topFriend ? `${topFriend.moments || 0} khoảnh khắc chung` : 'Từ hội bạn thân Locket',
      true,
    );

    // Mini 4-photo filmstrip collage at bottom
    const strip = slides.slice(0, 4);
    const sGap = 22;
    const sSize = (W - gx * 2 - sGap * (strip.length - 1)) / Math.max(1, strip.length);
    const sy = y2 + tileH + 54;
    strip.forEach((item, i) => {
      const sx = gx + i * (sSize + sGap);
      ctx.save();
      drawRounded(ctx, sx, sy, sSize, sSize, 34);
      ctx.clip();
      drawCover(ctx, item.bmp, sx, sy, sSize, sSize, 1.05);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 3;
      drawRounded(ctx, sx, sy, sSize, sSize, 34);
      ctx.stroke();
    });

    // Bottom Story signature pill
    const footY = H - 156;
    ctx.fillStyle = 'rgba(255, 198, 41, 0.14)';
    drawRounded(ctx, W / 2 - 260, footY - 40, 520, 74, 37);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 214, 92, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffd562';
    ctx.font = '900 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(watermark ? 'LOCKET · CHIA SẺ LÊN STORY' : 'KỶ NIỆM ĐÁNG NHỚ', W / 2, footY - 3);

    ctx.restore();
  };

  paintFrame(0);
  recorder.start(200);
  const startAt = performance.now();

  await new Promise((resolve) => {
    const tick = setInterval(() => {
      const elapsed = performance.now() - startAt;
      paintFrame(Math.min(elapsed, totalMs));
      onProgress?.(0.3 + Math.min(0.68, (elapsed / totalMs) * 0.68), 'Đang xuất Story Recap 9:16…');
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
