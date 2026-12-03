import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { ErrorBoundary } from './components/AppStatus.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/home.css';
import './styles/views.css';
import './styles/layout.css';
import './styles/memories.css';
import './styles/interactions.css';
import './styles/friends.css';
import './styles/notifications.css';
import './styles/pwa.css';
import './styles/photobooth.css';
import './styles/captions.css';
import './styles/motion.css';
import './styles/native_v2.css';
import './styles/ios-components.css';
import { registerServiceWorker } from './lib/pwa.js';
import { applyTheme } from './lib/settings.js';

applyTheme();   // before the first paint, so there is no flash of the wrong theme

// Phones (especially iOS Safari): track visualViewport height, top offset & keyboard height
// so Chat threads and Camera Caption inputs stay snugly above the virtual keyboard.
function trackViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (vv) {
    const h = Math.round(vv.height);
    const top = Math.max(0, Math.round(vv.offsetTop));
    const kbd = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    root.style.setProperty('--vvh', `${h}px`);
    root.style.setProperty('--vvt', `${top}px`);
    root.style.setProperty('--kbd', `${kbd}px`);
    root.classList.toggle('kbd-open', kbd > 110);
  } else {
    root.style.setProperty('--vvh', `${window.innerHeight}px`);
    root.style.setProperty('--vvt', '0px');
    root.style.setProperty('--kbd', '0px');
    root.classList.remove('kbd-open');
  }
}
trackViewport();
window.addEventListener('resize', trackViewport);
window.visualViewport?.addEventListener('resize', trackViewport);
window.visualViewport?.addEventListener('scroll', trackViewport);

// Prevent accidental iOS Safari pinch-to-zoom on chrome while keeping app controls responsive
document.addEventListener('gesturestart', (e) => {
  if (!e.target?.closest?.('canvas')) e.preventDefault();
}, { passive: false });

createRoot(document.getElementById('root')).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>);
registerServiceWorker();
