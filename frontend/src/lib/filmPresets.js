// Curated real-time Film / CCD camera color presets + retro quartz orange date stamp renderer.
// Live viewfinder uses zero-lag GPU CSS filters; captured photos render full WebGL grain/vignette/leak via filters.js.

export const FILM_PRESETS = [
  { id: 'none', name: 'Gốc', filterId: 'none', css: '', dot: '#ffffff' },
  { id: 'ccd_2004', name: 'CCD 2004', filterId: 'retro', css: 'contrast(1.12) saturate(1.16) sepia(0.14) hue-rotate(-4deg)', dot: '#38bdf8' },
  { id: 'kodak_gold', name: 'Kodak Gold', filterId: 'vintage', css: 'contrast(1.06) saturate(0.92) sepia(0.24) brightness(1.03)', dot: '#f59e0b' },
  { id: 'fuji_400', name: 'Fuji 400', filterId: 'analog', css: 'contrast(1.05) saturate(0.92) hue-rotate(6deg) brightness(1.02)', dot: '#34d399' },
  { id: 'disposable', name: 'Máy film', filterId: 'disposable', css: 'contrast(1.18) saturate(1.08) sepia(0.18) brightness(1.04)', dot: '#fb923c' },
  { id: 'vhs_98', name: "VHS '98", filterId: 'vhs', css: 'contrast(1.12) saturate(1.28) hue-rotate(-8deg)', dot: '#c084fc' },
  { id: 'ilford_bw', name: 'Ilford B&W', filterId: 'bw', css: 'grayscale(1) contrast(1.22)', dot: '#a1a1aa' },
];

export function getFilmPreset(id) {
  return FILM_PRESETS.find((f) => f.id === id) || FILM_PRESETS[0];
}

export function formatQuartzDate(d = new Date()) {
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `'${yy} ${mm} ${dd}`;
}

export function drawRetroDateStamp(ctx, size, date = new Date()) {
  if (!ctx) return;
  const label = formatQuartzDate(date);
  ctx.save();
  ctx.font = `800 ${Math.round(size * 0.044)}px "Courier New", ui-monospace, monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.shadowColor = 'rgba(255, 84, 0, 0.92)';
  ctx.shadowBlur = Math.round(size * 0.014);
  ctx.fillStyle = '#ff922b';
  ctx.fillText(label, size * 0.94, size * 0.945);
  // Second bright core pass for authentic quartz LED glow
  ctx.shadowBlur = Math.round(size * 0.004);
  ctx.fillStyle = '#ffc078';
  ctx.fillText(label, size * 0.94, size * 0.945);
  ctx.restore();
}
