// Camera Themes ("Chủ đề máy ảnh") — Locket Gold customization matching native iOS Locket 1:1
// (Screenshots 1723, 1740, 1781, 1800, 1817).
// Includes ambient sheet crossfade backgrounds, phone shell gradients, shutter ring colors,
// and authentic 2x2 Photobooth frame presets (LOCKET EDITION Berry & Coquette Bow/Teddy).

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
