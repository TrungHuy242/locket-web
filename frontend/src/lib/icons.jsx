// SVG icons (static markup, never user data), rendered through <Icon name="..." />.
const svg = (body, size = 24, extra = '') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;

export const ICONS = {
  people: svg('<circle cx="9" cy="8" r="3.4" fill="currentColor" stroke="none"/><path d="M2.500 19.500c0-3.400 2.900-5.700 6.500-5.700s6.500 2.300 6.500 5.700z" fill="currentColor" stroke="none"/><circle cx="17.300" cy="8.800" r="2.700" fill="currentColor" stroke="none"/><path d="M17 13.600c3 0 5 1.900 5 4.900h-4.300c-.2-1.900-1-3.500-2.400-4.600.5-.2 1.100-.3 1.700-.3z" fill="currentColor" stroke="none"/>', 22),
  chat: svg('<path d="M12 3.500c5 0 9 3.500 9 7.900s-4 7.900-9 7.900c-.9 0-1.800-.1-2.600-.3L5 20.800l.9-3.500C4.100 15.800 3 13.700 3 11.400c0-4.400 4-7.900 9-7.900z" fill="currentColor" stroke="none"/>'),
  chevDown: svg('<path d="m6 9 6 6 6-6"/>', 20, 'stroke-width="2.8"'),
  chevLeft: svg('<path d="m15 5-7 7 7 7"/>', 26, 'stroke-width="2.6"'),
  chevRight: svg('<path d="m9 5 7 7-7 7"/>', 18, 'stroke-width="2.6"'),
  bolt: svg('<path d="M13.500 2 5 13.500h6L10 22l9-12h-6z" fill="currentColor" stroke="none"/>', 20),
  boltOff: svg('<path d="M13.500 2 5 13.500h6L10 22l9-12h-6z"/>', 20, 'stroke-width="1.8"'),
  flip: svg('<path d="M20 11a8 8 0 0 0-14.2-4.8L4 8"/><path d="M4 3.8V8h4.2"/><path d="M4 13a8 8 0 0 0 14.2 4.8L20 16"/><path d="M20 20.2V16h-4.2"/>', 32, 'stroke-width="2"'),
  gallery: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="8.500" cy="8.500" r="1.600" fill="currentColor"/><path d="m4 17 5-5 4 4 2.500-2.500L20 18"/>', 32),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>', 30, 'stroke-width="2.6"'),
  closeSm: svg('<path d="M6 6l12 12M18 6 6 18"/>', 18, 'stroke-width="2.8"'),
  send: svg('<path d="M21.500 3 10.400 13.600M21.500 3l-6.700 18-4.400-7.400L3 9.200z" fill="currentColor" stroke-width="1.6"/>', 36),
  textStyle: svg('<path d="M3 18 8 6l5 12M4.800 14h6.400"/><path d="M21 18v-7M21 14.500a3 3 0 1 1-3-3.300c1.700 0 3 1.300 3 3.300z"/>', 32),
  download: svg('<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14"/>', 22),
  grid: svg('<rect x="3.500" y="3.500" width="7" height="7" rx="2"/><rect x="13.500" y="3.500" width="7" height="7" rx="2"/><rect x="3.500" y="13.500" width="7" height="7" rx="2"/><rect x="13.500" y="13.500" width="7" height="7" rx="2"/>', 30),
  share: svg('<path d="M12 15V3.500M7.500 7.500 12 3l4.500 4.500M5 12v6a2.500 2.500 0 0 0 2.500 2.500h9A2.500 2.500 0 0 0 19 18v-6"/>', 28),
  search: svg('<circle cx="11" cy="11" r="6.500"/><path d="m20 20-4-4"/>', 20, 'stroke-width="2.6"'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 18, 'stroke-width="3"'),
  check: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>', 20, 'stroke-width="3"'),
  checkBig: svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>', 38, 'stroke-width="2.6"'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.400 13.500a7.600 7.600 0 0 0 0-3l2-1.500-2-3.500-2.400 1a7.600 7.600 0 0 0-2.600-1.500L14 2.500h-4L9.600 5A7.600 7.600 0 0 0 7 6.500l-2.400-1-2 3.500 2 1.500a7.600 7.600 0 0 0 0 3l-2 1.500 2 3.500 2.400-1a7.600 7.600 0 0 0 2.600 1.500l.4 2.500h4l.4-2.500a7.600 7.600 0 0 0 2.600-1.500l2.400 1 2-3.500z"/>', 22, 'stroke-width="1.9"'),
  pencil: svg('<path d="M4 20h4L19.500 8.500a2.800 2.800 0 0 0-4-4L4 16z"/>', 16),
  link: svg('<path d="M10 14a4.500 4.500 0 0 0 6.400 0l3-3a4.500 4.500 0 0 0-6.400-6.400l-1 1"/><path d="M14 10a4.500 4.500 0 0 0-6.400 0l-3 3a4.500 4.500 0 0 0 6.400 6.400l1-1"/>', 22),
  bell: svg('<path d="M6 16.500V11a6 6 0 1 1 12 0v5.500l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0"/>', 18),
  eyeOff: svg('<path d="M3 3l18 18M10.500 6.200A9.800 9.800 0 0 1 12 6c5 0 8.500 4 9.500 6a13 13 0 0 1-2.600 3.400M6.300 7.700A13.400 13.400 0 0 0 2.500 12c1 2 4.500 6 9.500 6 1.300 0 2.500-.3 3.600-.7"/>', 18),
  camera: svg('<path d="M4 8h3l1.500-2.500h7L17 8h3a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 20 19H4a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 4 8z"/><circle cx="12" cy="13" r="3.300"/>', 18),
  logout: svg('<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h9"/>', 18),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20.500c0-4 3.600-6.500 8-6.500s8 2.500 8 6.500"/>', 18),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.500 8 6 8-6"/>', 18),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500v.1"/>', 18),
  emojiAdd: svg('<circle cx="11" cy="13" r="8"/><path d="M8 15c.8 1 1.800 1.500 3 1.500s2.200-.5 3-1.500M8.500 10.500v.1M13.500 10.500v.1M20 2v6M17 5h6"/>', 24, 'stroke-width="2"'),
  arrowUp: svg('<path d="M12 19V5M5.500 11.500 12 5l6.500 6.500"/>', 20, 'stroke-width="3"'),
  arrowDown: svg('<path d="M12 5v14M5.500 12.500 12 19l6.500-6.500"/>', 20, 'stroke-width="3"'),
  play: svg('<path d="M8 5.500v13l11-6.500z" fill="currentColor" stroke="none"/>', 12),
  arrowRight: svg('<path d="M5 12h14M12.500 5.500 19 12l-6.500 6.500"/>', 22, 'stroke-width="2.8"'),
  sound: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9a4 4 0 0 1 0 6M18.500 6.500a7.500 7.500 0 0 1 0 11"/>', 18),
  mute: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16.500 9.500l5 5M21.500 9.500l-5 5"/>', 18),
  heart: svg('<path d="M12 20.500c-.4 0-.8-.1-1.100-.4C6.800 16.600 3 13.400 3 9.300 3 6.300 5.300 4 8.200 4c1.500 0 2.800.6 3.800 1.700C13 4.600 14.300 4 15.800 4 18.700 4 21 6.300 21 9.300c0 4.100-3.800 7.300-7.900 10.800-.3.300-.7.400-1.100.4z" fill="currentColor" stroke="none"/>', 26),
  messenger: svg('<path d="M12 3c5 0 9 3.700 9 8.400s-4 8.400-9 8.400c-.9 0-1.800-.1-2.600-.4L6 21v-3.200c-1.900-1.500-3-3.800-3-6.400C3 6.700 7 3 12 3z"/><path d="m7.500 13.500 3-3.300 2.500 2 3.500-2.700-3 3.500-2.500-2z" fill="currentColor"/>', 26, 'stroke-width="1.8"'),
  copy: svg('<rect x="8.500" y="8.500" width="12" height="12" rx="3"/><path d="M15.500 8.500V6a2.500 2.500 0 0 0-2.500-2.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>', 24, 'stroke-width="2"'),
  sms: svg('<path d="M12 4c5 0 9 3.300 9 7.500S17 19 12 19c-.9 0-1.700-.1-2.500-.3L5.500 20.500l.8-3.300C4.300 15.800 3 13.800 3 11.500 3 7.300 7 4 12 4z"/>', 26, 'stroke-width="2"'),
  trash: svg('<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l1 12.500h9l1-12.500"/>', 18),
  filters: svg('<circle cx="9" cy="9.500" r="5"/><circle cx="15" cy="9.500" r="5"/><circle cx="12" cy="14.500" r="5"/>', 22),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M4.600 4.600l1.400 1.400M18 18l1.400 1.400M2.500 12h2M19.500 12h2M4.600 19.400L6 18M18 6l1.400-1.400"/>', 20),
  warning: svg('<path d="M12 4 2.800 19.500h18.400z"/><path d="M12 10v4.200M12 17v.1"/>', 22),
  music: svg('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', 18),
  star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>', 18),
  pin: svg('<path d="M12 21s-6-5.3-6-10.5a6 6 0 1 1 12 0C18 15.7 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>', 18),
  cloud: svg('<path d="M6.5 19h11a4 4 0 0 0 .6-7.9A5.5 5.5 0 0 0 7.2 9.4 3.8 3.8 0 0 0 6.5 19z"/>', 18),
  timer: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>', 20),
  refresh: svg('<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.5 4.5l1.5-2M20 20v-4.5h-4.5"/>', 18),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', 18),
  rotate: svg('<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>', 20),
  checkSquare: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12.2 2.8 2.8 5.2-5.5"/>', 19),
  sparkles: svg('<path d="m10 3 1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 14l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z"/>', 18),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', 18),
  redo: svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>', 18),
  swap: svg('<path d="M7 16 3 12l4-4M3 12h18M17 8l4 4-4 4"/>', 18),
  flipH: svg('<path d="M12 3v18M8 7 3 12l5 5V7zM16 7l5 5-5 5V7z"/>', 18),
  film: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>', 18),
  square: svg('<rect x="4" y="4" width="16" height="16" rx="4.5"/>', 18),
  strip: svg('<rect x="7.5" y="3" width="9" height="18" rx="2"/><path d="M7.5 9h9M7.5 15h9"/>', 18),
  type: svg('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>', 18),
  text: svg('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>', 18),
  reply: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5V19"/>', 18),
  switchUser: svg('<circle cx="9" cy="8" r="3.5"/><path d="M3 19c.5-3.2 2.9-5 6-5s5.5 1.8 6 5"/><path d="M16 7h5m0 0-2-2m2 2-2 2M21 13h-5m0 0 2-2m-2 2 2 2"/>', 19),
  shield: svg('<path d="M12 3 5 6v6c0 4.5 3 7.8 7 9 4-1.2 7-4.5 7-9V6l-7-3z"/><path d="m9.2 12.2 2 2 3.8-4"/>', 20),
  megaphone: svg('<path d="M3.2 10.2v3.6a1.8 1.8 0 0 0 1.8 1.8h1.8l1.2 3.6a1.2 1.2 0 0 0 2.3-.4l-.6-3.2 5.5 2.8a1.1 1.1 0 0 0 1.6-1V6.6a1.1 1.1 0 0 0-1.6-1L9.7 8.4H5a1.8 1.8 0 0 0-1.8 1.8z" fill="currentColor" stroke="none"/><path d="M19.2 9.4a3.6 3.6 0 0 1 0 5.2" stroke-width="2.1"/>', 20),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 1 1 8 0v3"/>', 18),
  lockFill: svg('<path d="M8 10V7.8a4 4 0 1 1 8 0V10h1a2.5 2.5 0 0 1 2.5 2.5v6A2.5 2.5 0 0 1 17 21H7a2.5 2.5 0 0 1-2.5-2.5v-6A2.5 2.5 0 0 1 7 10h1zm2 0h4V7.8a2 2 0 1 0-4 0V10z" fill="currentColor" stroke="none"/>', 19),
  key: svg('<circle cx="8.5" cy="14.5" r="4"/><path d="m11.5 11.5 8-8M16.5 6.5 19 9M14 9l2 2"/>', 18),
  ban: svg('<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>', 18),
  banCircle: svg('<circle cx="12" cy="12" r="8.8" stroke-width="2.5"/><path d="m6.2 6.2 11.6 11.6" stroke-width="2.5"/>', 19),
  wrench: svg('<path d="M14.7 6.3a4.5 4.5 0 0 0-5.8 5.8L4 17l3 3 4.9-4.9a4.5 4.5 0 0 0 5.8-5.8l-2.6 2.6-2.8-.7-.7-2.8z"/>', 18),
  activity: svg('<path d="M3 12h4l2.5-7 5 14 2.5-7H21"/>', 18),
  qr: svg('<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="5.4" y="5.4" width="2.2" height="2.2" fill="currentColor" stroke="none"/><rect x="16.4" y="5.4" width="2.2" height="2.2" fill="currentColor" stroke="none"/><rect x="5.4" y="16.4" width="2.2" height="2.2" fill="currentColor" stroke="none"/><path d="M14 14h2.6v2.6H14zM18.2 18.2H21V21h-2.8zM18.2 14H21v2.4h-2.8zM14 18.4h2.6V21H14z" fill="currentColor" stroke="none"/>', 22),
  calendar: svg('<rect x="3.5" y="4.5" width="17" height="16" rx="4"/><path d="M8 2.8v3.4M16 2.8v3.4M3.5 9.5h17"/><rect x="7.2" y="12.2" width="2.8" height="2.8" rx=".7" fill="currentColor" stroke="none"/><rect x="14" y="12.2" width="2.8" height="2.8" rx=".7" fill="currentColor" stroke="none"/><rect x="7.2" y="16.2" width="2.8" height="2.4" rx=".6" fill="currentColor" stroke="none"/>', 22),
  homeFill: svg('<path d="M12 3.5 3.5 10.6V20a1.5 1.5 0 0 0 1.5 1.5h4.8v-5.8h4.4v5.8H19a1.5 1.5 0 0 0 1.5-1.5v-9.4z" fill="currentColor" stroke="none"/>', 22),
  crown: svg('<path d="m3 18 1.8-9.5 4.7 4L12 6l2.5 6.5 4.7-4L21 18z" fill="currentColor" stroke="none"/><rect x="4" y="19.5" width="16" height="2" rx="1" fill="currentColor" stroke="none"/>', 19),
  face: svg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1.1" fill="currentColor" stroke="none"/>', 20),
  expand: svg('<path d="M14.5 3.5h6v6M9.5 20.5h-6v-6M20.5 3.5l-6.8 6.8M3.5 20.5l6.8-6.8"/>', 17, 'stroke-width="2.3"'),
  shrink: svg('<path d="M4 14h6v6M20 10h-6V4M14 10l6.5-6.5M3.5 20.5 10 14"/>', 17, 'stroke-width="2.3"'),
  mic: svg('<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/>', 19),
  micOff: svg('<path d="m3 3 18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 9.4V6a3 3 0 0 0-5.7-1.3"/><path d="M5.5 11a6.5 6.5 0 0 0 11.4 4.2M12 17.5V21M9 21h6"/>', 19),
  bellFill: svg('<path d="M12 3a6 6 0 0 0-6 6v4.8l-1.6 2a1 1 0 0 0 .8 1.6h13.6a1 1 0 0 0 .8-1.6L18 13.8V9a6 6 0 0 0-6-6zm-2.2 16a2.3 2.3 0 0 0 4.4 0h-4.4z" fill="currentColor" stroke="none"/>', 19),
  cake: svg('<path d="M12 2.2c.9 1.2 1.4 2 1.4 2.7a1.4 1.4 0 1 1-2.8 0c0-.7.5-1.5 1.4-2.7zM11.1 6.2h1.8v2.6h-1.8z" fill="currentColor" stroke="none"/><path d="M6.5 9h11a1.8 1.8 0 0 1 1.8 1.8v2.4H4.7v-2.4A1.8 1.8 0 0 1 6.5 9zm-2.5 5.6h16v4.2A2.2 2.2 0 0 1 17.8 21H6.2A2.2 2.2 0 0 1 4 18.8v-4.2z" fill="currentColor" stroke="none"/>', 19),
  aa: svg('<path d="M2.6 18 7.2 6h2.2L14 18h-2.3l-1-2.8H5.9L4.9 18H2.6zm3.9-4.7h3.6L8.3 8.2 6.5 13.3zM18.5 18.2c-1.7 0-2.9-1-2.9-2.5 0-1.6 1.3-2.5 3.5-2.6l1.7-.1v-.5c0-.9-.6-1.4-1.6-1.4-.9 0-1.5.4-1.7 1h-2c.2-1.7 1.6-2.7 3.8-2.7 2.2 0 3.6 1.1 3.6 3.1V18h-2v-1.1c-.6.8-1.4 1.3-2.4 1.3zm.6-1.6c1 0 1.7-.7 1.7-1.6v-.6l-1.4.1c-1.1.1-1.7.5-1.7 1.1 0 .6.5 1 1.4 1z" fill="currentColor" stroke="none"/>', 20),
  userCircle: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.2a9.8 9.8 0 1 0 0 19.6 9.8 9.8 0 0 0 0-19.6zm0 3.6a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6zm0 13.8a7.6 7.6 0 0 1-5.8-2.7c.4-1.9 2.8-3.1 5.8-3.1s5.4 1.2 5.8 3.1a7.6 7.6 0 0 1-5.8 2.7z" fill="currentColor" stroke="none"/>', 20),
  phone: svg('<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/>', 18),
  phoneFill: svg('<path d="M6.6 3.4c.5-.4 1.2-.4 1.7.1l2.2 2.5c.4.5.5 1.1.2 1.7l-1.1 2a11.6 11.6 0 0 0 4.7 4.7l2-1.1c.6-.3 1.2-.2 1.7.2l2.5 2.2c.5.5.5 1.2.1 1.7l-1.4 1.7c-.8.9-2.1 1.3-3.3.9-5.8-1.8-10.8-6.8-12.6-12.6-.4-1.2 0-2.5.9-3.3l1.4-1.7z" fill="currentColor" stroke="none"/>', 19),
  mailFill: svg('<path d="M3.5 6.8A2.3 2.3 0 0 1 5.8 4.5h12.4a2.3 2.3 0 0 1 2.3 2.3v.4l-8.5 5.4L3.5 7.2v-.4zm0 2.4 7.9 5a1.2 1.2 0 0 0 1.2 0l7.9-5v8a2.3 2.3 0 0 1-2.3 2.3H5.8a2.3 2.3 0 0 1-2.3-2.3v-8z" fill="currentColor" stroke="none"/>', 19),
  infoCircleFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.3a9.7 9.7 0 1 0 0 19.4 9.7 9.7 0 0 0 0-19.4zm0 4.3a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6zm-1.1 4.4h2.2v6.2h-2.2V11z" fill="currentColor" stroke="none"/>', 20),
  parents: svg('<circle cx="7.5" cy="6.2" r="2.3" fill="currentColor" stroke="none"/><circle cx="16.8" cy="7.5" r="2" fill="currentColor" stroke="none"/><path d="M4.2 19.5v-5.2c0-2 1.4-3.4 3.3-3.4 1.3 0 2.4.6 3 1.7l1.8 1.6 1.5-1.3c.6-.9 1.6-1.4 2.8-1.4 1.7 0 3 1.3 3 3v5h-2.2v-4.2h-.6V19.5h-2.2v-4l-1.9 1.5a1.1 1.1 0 0 1-1.4 0L9.4 15.3v4.2H4.2z" fill="currentColor" stroke="none"/>', 20),
  shieldCheckFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.4 4.5 5.6v5.9c0 5 3.3 8.7 7.5 10.1 4.2-1.4 7.5-5.1 7.5-10.1V5.6L12 2.4zm3.8 7.5a1 1 0 0 0-1.4-1.4L11 11.9 9.6 10.5a1 1 0 1 0-1.4 1.4l2.1 2.1a1 1 0 0 0 1.4 0l4.1-4.1z" fill="currentColor" stroke="none"/>', 20),
  alertCircleFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 2.3a9.7 9.7 0 1 0 0 19.4 9.7 9.7 0 0 0 0-19.4zm-1.1 4.5h2.2v6.4h-2.2V6.8zm1.1 8.2a1.35 1.35 0 1 1 0 2.7 1.35 1.35 0 0 1 0-2.7z" fill="currentColor" stroke="none"/>', 20),
  chatPlusFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 3.4c5.1 0 9.2 3.5 9.2 7.8s-4.1 7.8-9.2 7.8c-1 0-2-.1-2.9-.4L4.8 20.6l.9-3.6C3.9 15.6 2.8 13.5 2.8 11.2 2.8 6.9 6.9 3.4 12 3.4zm-1 4.7v2.1H8.9v2H11v2.1h2v-2.1h2.1v-2H13V8.1h-2z" fill="currentColor" stroke="none"/>', 20),
  restoreDollar: svg('<path d="M5.2 9.2A7.5 7.5 0 1 1 6.7 17"/><path d="M4.2 5v4.5h4.5"/><path d="M12 7.5v9M14.2 9.6c0-1-1-1.6-2.2-1.6s-2.2.6-2.2 1.6 1 1.4 2.2 1.7 2.2.7 2.2 1.8-1 1.7-2.2 1.7-2.2-.6-2.2-1.6" stroke-width="2"/>', 20),
  chatCheckFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 3.4c5.1 0 9.2 3.5 9.2 7.8s-4.1 7.8-9.2 7.8c-1 0-2-.1-2.9-.4L4.8 20.6l.9-3.6C3.9 15.6 2.8 13.5 2.8 11.2 2.8 6.9 6.9 3.4 12 3.4zm3.9 5.8a1 1 0 0 0-1.4-1.4l-3.4 3.4-1.5-1.5a1 1 0 1 0-1.4 1.4l2.2 2.2a1 1 0 0 0 1.4 0l4.1-4.1z" fill="currentColor" stroke="none"/>', 20),
  handRaisedFill: svg('<path d="M11.2 2.8a1.1 1.1 0 0 1 2.2 0v6.4h.7V4a1.1 1.1 0 0 1 2.2 0v5.5h.7V5.8a1.1 1.1 0 0 1 2.2 0v7.8c0 4.2-3 7.4-7.1 7.4-3 0-5.4-1.6-6.8-4.4l-1.6-3.3a1.2 1.2 0 0 1 2.1-1.1l1.2 2.1V4.4a1.1 1.1 0 0 1 2.2 0v4.8h.8V2.8z" fill="currentColor" stroke="none"/>', 20),
  starFill: svg('<path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z" fill="currentColor" stroke="none"/>', 19),
  signature: svg('<path d="M3 16.5l3.8-4.8M6.8 16.5 3 11.7M9.6 16.2c1.2.4 2.2-.5 2.5-2.2l1.1-6.5M14.8 16.2l.8-3.8c.3-1.2 1.1-1.8 2-1.8.8 0 1.2.5 1 1.6l-.6 4M3 19.5h18" stroke-width="2"/>', 19),
  palette: svg('<path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A4.5 4.5 0 0 0 21 7.5C21 4.8 16.9 3 12 3z"/><circle cx="7.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="7.5" r="1.2" fill="currentColor" stroke="none"/>', 18),
  appIcon: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4.8"/><path d="M12 16.2c-.3 0-.5-.1-.8-.3-2.5-2-4.7-3.9-4.7-6.3 0-1.8 1.4-3.1 3.1-3.1.9 0 1.8.4 2.4 1.1.6-.7 1.5-1.1 2.4-1.1 1.7 0 3.1 1.3 3.1 3.1 0 2.4-2.2 4.3-4.7 6.3-.3.2-.5.3-.8.3z" fill="currentColor" stroke="none"/>', 18),
  goldAppIcon: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M7.6 3h8.8A4.6 4.6 0 0 1 21 7.6v8.8a4.6 4.6 0 0 1-4.6 4.6H7.6A4.6 4.6 0 0 1 3 16.4V7.6A4.6 4.6 0 0 1 7.6 3zm4.4 13.4c-.3 0-.6-.1-.8-.3-2.6-2.1-4.7-4-4.7-6.4 0-1.8 1.4-3.1 3.1-3.1.9 0 1.8.4 2.4 1.2.6-.8 1.5-1.2 2.4-1.2 1.7 0 3.1 1.3 3.1 3.1 0 2.4-2.1 4.3-4.7 6.4-.2.2-.5.3-.8.3z" fill="currentColor" stroke="none"/>', 21),
  goldCamTheme: svg('<rect x="4" y="3" width="16" height="18" rx="4.2" stroke-width="2.1"/><rect x="7.5" y="6.4" width="9" height="7.6" rx="2.2" stroke-width="1.9"/><circle cx="12" cy="17.3" r="1.4" fill="currentColor" stroke="none"/>', 21),
  goldSeal: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 1.8c.9 0 1.7.6 2.5 1 .8.3 1.8.1 2.5.6.7.5.9 1.5 1.4 2.2.5.7 1.5.9 1.8 1.7.3.8-.1 1.7.1 2.6.1.8.8 1.6.6 2.5-.2.8-1.1 1.4-1.5 2.1-.4.8-.3 1.8-.9 2.4-.6.6-1.6.5-2.4.9-.7.4-1.3 1.3-2.1 1.5-.8.2-1.7-.3-2.5-.3s-1.7.5-2.5.3c-.8-.2-1.4-1.1-2.1-1.5-.8-.4-1.8-.3-2.4-.9-.6-.6-.5-1.6-.9-2.4-.4-.7-1.3-1.3-1.5-2.1-.2-.9.5-1.7.6-2.5.2-.9-.2-1.8.1-2.6.3-.8 1.3-1 1.8-1.7.5-.7.7-1.7 1.4-2.2.7-.5 1.7-.3 2.5-.6.8-.4 1.6-1 2.5-1zm0 14.3c-.3 0-.5-.1-.7-.3-2.3-1.9-4.3-3.5-4.3-5.7 0-1.6 1.2-2.8 2.8-2.8.8 0 1.6.4 2.2 1 .6-.6 1.4-1 2.2-1 1.6 0 2.8 1.2 2.8 2.8 0 2.2-2 3.8-4.3 5.7-.2.2-.4.3-.7.3z" fill="currentColor" stroke="none"/>', 21),
  widget: svg('<rect x="3" y="3" width="8" height="8" rx="2.4" fill="currentColor" stroke="none"/><rect x="13" y="3" width="8" height="8" rx="2.4" fill="currentColor" stroke="none"/><rect x="3" y="13" width="8" height="8" rx="2.4" fill="currentColor" stroke="none"/><rect x="13" y="13" width="8" height="8" rx="2.4" stroke-width="2"/>', 18),
  widgetPlus: svg('<rect x="3" y="3" width="8" height="8" rx="2.3" fill="currentColor" stroke="none"/><rect x="13" y="3" width="8" height="8" rx="2.3" fill="currentColor" stroke="none"/><rect x="3" y="13" width="8" height="8" rx="2.3" fill="currentColor" stroke="none"/><path d="M17 13.5v7M13.5 17h7" stroke-width="2.4"/>', 19),
  eyeFill: svg('<path fill-rule="evenodd" clip-rule="evenodd" d="M12 5C6.5 5 2.7 9.3 1.5 12c1.2 2.7 5 7 10.5 7s9.3-4.3 10.5-7C21.3 9.3 17.5 5 12 5zm0 3.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2zm0 1.8a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z" fill="currentColor" stroke="none"/>', 19),
  inbox: svg('<path d="M4 5h16l2 8v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z"/><path d="M2 13h5.5a2.5 2.5 0 0 0 5 0H22"/>', 18),
  bug: svg('<rect x="8" y="7" width="8" height="11" rx="4"/><path d="M10 7V5.5a2 2 0 0 1 4 0V7M4 11h4M16 11h4M4.5 7.5 8 9M19.5 7.5 16 9M4.5 16.5 8 15M19.5 16.5 16 15"/>', 18),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.9M12 17v.1"/>', 18),
  tiktok: svg('<path d="M14.2 3.5v10.8a3.6 3.6 0 1 1-2.8-3.5v2.3a1.5 1.5 0 1 0 1 1.4V3.5h1.8c.4 2.1 2 3.7 4.1 4v2.1a6 6 0 0 1-4.1-1.6z" fill="currentColor" stroke="none"/>', 19),
  instagram: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/>', 18),
  twitter: svg('<path d="M17.8 3.5h2.9l-6.4 7.3 7.5 9.7h-5.9l-4.6-6-5.2 6H3.2l6.8-7.8-7.2-9.2h6l4.2 5.5 4.8-5.5zm-1 15.3h1.6L7.9 5.1H6.2l10.6 13.7z" fill="currentColor" stroke="none"/>', 18),
  xLogo: svg('<path d="M17.8 3.5h2.9l-6.4 7.3 7.5 9.7h-5.9l-4.6-6-5.2 6H3.2l6.8-7.8-7.2-9.2h6l4.2 5.5 4.8-5.5zm-1 15.3h1.6L7.9 5.1H6.2l10.6 13.7z" fill="currentColor" stroke="none"/>', 18),
  dualCam: svg('<rect x="3" y="4" width="18" height="16" rx="4"/><rect x="6" y="7" width="6" height="7" rx="1.6" fill="currentColor" stroke="none"/>', 19),
  brush: svg('<path d="M18.5 3.5a2.1 2.1 0 0 1 2 3.2L11 16.2l-4 .8.8-4L17.3 3.5a2.1 2.1 0 0 1 1.2 0z"/><path d="M5 19c1.5 0 2.5-.8 2.5-2.2 0-1.1-.8-1.8-1.7-1.8-1.1 0-2 .9-2 2.2 0 1 .4 1.8 1.2 1.8z"/>', 19),
  qrScan: svg('<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M5 12h14"/>', 20),
  ghost: svg('<path d="M12 3a7 7 0 0 0-7 7v9.5l2.5-2 2.2 2 2.3-2 2.3 2 2.2-2 2.5 2V10a7 7 0 0 0-7-7z"/><circle cx="9.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="14.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/>', 19),
  wallpaper: svg('<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 5.2h4M6 16l3.5-3.5 2.5 2.5 2-2L18 16"/>', 19),
  clockSchedule: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>', 19),
  flame: svg('<path d="M12 2c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2-4.5.3 1.5 1 2.5 2 3-.5-3.5 0-7.5 1.5-9.5z" fill="currentColor" stroke="none"/>', 18),
};

// SF Symbols that Locket captions reference by name. Unknown names render no icon rather than a guess.
const sym = (body) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">${body}</svg>`;
export const SYMBOLS = {
  'clock.fill': sym('<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5v4.600l3.200 1.900-1 1.700L11 12.700V7z"/>'),
  'location.fill': sym('<path d="M20.500 3.500 3 10.800l7.300 2.900 2.900 7.300z"/>'),
  'mappin': sym('<path d="M12 2a6 6 0 0 0-1 11.900V22h2v-8.100A6 6 0 0 0 12 2z"/>'),
  'eye.fill': sym('<path d="M12 5C6.500 5 2.700 9.300 1.500 12c1.200 2.700 5 7 10.500 7s9.300-4.300 10.500-7C21.300 9.300 17.500 5 12 5zm0 3.200a3.800 3.800 0 1 1 0 7.600 3.800 3.800 0 0 1 0-7.600z"/>'),
  'music.note': sym('<path d="M9 4v10.600A3.500 3.500 0 1 0 11 18V8h7V4z"/>'),
  'star.fill': sym('<path d="m12 2 3 6.500 7 .800-5.200 4.800 1.500 7L12 17.500 5.700 21.100l1.500-7L2 9.300l7-.800z"/>'),
  'flame.fill': sym('<path d="M12 2c1 3.500 5.500 5.500 5.500 11A5.500 5.500 0 0 1 12 22a5.500 5.500 0 0 1-5.500-5.500c0-2 1-3.500 2-4.500.300 1.500 1 2.500 2 3-.500-3.500 0-7.500 1.500-9.500z"/>'),
  'heart.fill': sym('<path d="M12 21C6.500 16.500 3 13.300 3 9.300 3 6.300 5.300 4 8.200 4c1.500 0 2.800.600 3.800 1.700C13 4.600 14.300 4 15.800 4 18.700 4 21 6.300 21 9.300c0 4-3.500 7.200-9 11.700z"/>'),
  'sun.max.fill': sym('<circle cx="12" cy="12" r="4.500"/><path d="M11 1.500h2v3.500h-2zM11 19h2v3.500h-2zM1.500 11H5v2H1.500zM19 11h3.500v2H19zM4.200 5.600l1.400-1.400 2.500 2.500-1.400 1.400zM16 17.400l1.400-1.400 2.500 2.500-1.400 1.400zM4.200 18.400l2.500-2.500 1.400 1.400-2.500 2.500zM16 6.600l2.500-2.500 1.400 1.400-2.500 2.500z"/>'),
  'cloud.fill': sym('<path d="M7 19a5 5 0 0 1-.600-9.960A6 6 0 0 1 18 9.500 4.800 4.800 0 0 1 17.500 19z"/>'),
  'moon.fill': sym('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>'),
  'sparkles': sym('<path d="m10 3 1.800 5.200L17 10l-5.200 1.800L10 17l-1.800-5.200L3 10l5.200-1.800zM18 14l.900 2.600 2.600.900-2.600.900L18 21l-.900-2.600-2.600-.900 2.600-.900z"/>'),
};
// weather glyphs (each condition has its own shape)
SYMBOLS['cloud.sun.fill'] = sym('<circle cx="15.500" cy="8" r="4"/><path d="M15 1.500h1.200v2H15zM20.300 3.200l.900.900-1.400 1.400-.900-.900zM21.500 7.400h2v1.200h-2z"/><path d="M8 20a4.300 4.300 0 0 1-.500-8.580A5.200 5.200 0 0 1 17.600 11 4.100 4.100 0 0 1 17 20z" stroke="#000" stroke-opacity=".18" stroke-width=".6"/>');
SYMBOLS['cloud.rain.fill'] = sym('<path d="M7.500 15.500a3.800 3.800 0 0 1-.400-7.580A4.700 4.700 0 0 1 16.300 7.600 3.700 3.700 0 0 1 15.800 15.500z"/><path d="M8.200 17.400l1.300.6-1.400 3.200-1.300-.6zM12.200 17.400l1.300.6-1.400 3.200-1.300-.6zM16.200 17.400l1.300.6-1.400 3.200-1.300-.6z"/>');
SYMBOLS['cloud.bolt.fill'] = sym('<path d="M7.500 15.500a3.800 3.800 0 0 1-.400-7.580A4.700 4.700 0 0 1 16.300 7.600 3.700 3.700 0 0 1 15.800 15.500z"/><path d="M12.600 14.500 9.500 19.300h2.600l-1 3.700 3.900-5.300h-2.600l1.400-3.200z"/>');
SYMBOLS['cloud.snow.fill'] = sym('<path d="M7.500 15.500a3.800 3.800 0 0 1-.400-7.580A4.700 4.700 0 0 1 16.300 7.600 3.700 3.700 0 0 1 15.800 15.500z"/><circle cx="8.300" cy="18.600" r="1.100"/><circle cx="12" cy="20.600" r="1.100"/><circle cx="15.700" cy="18.600" r="1.100"/><circle cx="10.200" cy="22.200" r=".9"/><circle cx="13.900" cy="22.200" r=".9"/>');
SYMBOLS['moon.stars.fill'] = sym('<path d="M17 15.500A7.500 7.500 0 0 1 7.500 5.500a7.500 7.500 0 1 0 9.500 10z"/><path d="m18.500 2.500.700 1.700 1.700.700-1.700.700-.700 1.700-.700-1.700-1.700-.700 1.700-.700zM21 9l.500 1.100 1.100.500-1.100.500L21 12.200l-.500-1.100-1.100-.500 1.100-.500z"/>');
SYMBOLS['sun.min.fill'] = SYMBOLS['sun.max.fill'];
SYMBOLS['mappin.and.ellipse'] = SYMBOLS.mappin;
SYMBOLS['battery.100'] = sym('<rect x="2" y="7" width="17" height="10" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4.5" y="9.5" width="12" height="5" rx="1"/><rect x="20" y="10" width="2.2" height="4" rx=".8"/>');
SYMBOLS['bolt.fill'] = sym('<path d="M13.5 2 5 13.5h6L10 22l9-12h-6z"/>');
SYMBOLS['location.north.line.fill'] = SYMBOLS['location.fill'];

export function Icon({ name }) {
  const markup = ICONS[name];
  if (!markup) return null;
  return <span className="ic" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function SymbolIcon({ name }) {
  const markup = SYMBOLS[name];
  if (!markup) return null;
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: markup }} />;
}
