// Direct Camera QR Scanner for adding Locket friends (native BarcodeDetector + jsQR fallback + image upload).
import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { api } from '../../api.js';
import { vibrate } from '../../lib/format.js';
import { Icon } from '../../lib/icons.jsx';
import { nav } from '../../ui/nav.jsx';
import { ui } from '../../ui/overlays.jsx';

function extractUsernameFromQr(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  try {
    const u = new URL(txt);
    if (/locket\.(cam|camera)$/i.test(u.hostname)) {
      const seg = u.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || '';
      if (seg && seg !== 'invites') return seg;
    }
  } catch { /* plain text */ }
  const cleaned = txt.replace(/^@/, '').replace(/^https?:\/\/locket\.cam\//i, '').split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9._-]{2,40}$/.test(cleaned) ? cleaned : '';
}

export function QrScannerSheet({ onClose }) {
  const videoRef = useRef(null);
  const fileRef = useRef(null);
  const [status, setStatus] = useState('Đưa camera vào mã QR Locket của bạn bè…');
  const [camError, setCamError] = useState('');
  const [busy, setBusy] = useState(false);
  const handledRef = useRef(false);

  const handleDecoded = async (rawValue) => {
    if (handledRef.current) return;
    const uname = extractUsernameFromQr(rawValue);
    if (!uname) {
      setStatus('Mã QR này không phải liên kết Locket hợp lệ.');
      return;
    }
    handledRef.current = true;
    vibrate([16, 30, 16]);
    setBusy(true);
    setStatus(`Đang tìm @${uname}…`);
    try {
      const found = await api.lookup(uname);
      onClose?.();
      setTimeout(() => nav.push('friend', { uid: found.uid, user: found }), 80);
    } catch (err) {
      handledRef.current = false;
      setBusy(false);
      setStatus(err.status === 404 ? `Không tìm thấy @${uname} trên Locket` : (err.message || 'Không tra được tài khoản'));
    }
  };

  useEffect(() => {
    let stream = null;
    let timer = 0;
    let alive = true;
    const probe = document.createElement('canvas');
    const pctx = probe.getContext('2d', { willReadFrequently: true });
    let detector = null;
    if ('BarcodeDetector' in window) {
      try {
        detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detector = null;
      }
    }

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamError('Trình duyệt không hỗ trợ mở camera. Bạn có thể chọn ảnh chụp mã QR từ máy.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (!alive) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          await v.play().catch(() => {});
        }
        timer = setInterval(async () => {
          const vid = videoRef.current;
          if (!alive || handledRef.current || !vid || vid.readyState < 2 || !vid.videoWidth) return;
          if (detector) {
            try {
              const codes = await detector.detect(vid);
              if (codes?.[0]?.rawValue) {
                handleDecoded(codes[0].rawValue);
                return;
              }
            } catch {
              detector = null;
            }
          }
          const w = Math.min(480, vid.videoWidth);
          const h = Math.round((w * vid.videoHeight) / vid.videoWidth);
          probe.width = w;
          probe.height = h;
          pctx.drawImage(vid, 0, 0, w, h);
          const imgData = pctx.getImageData(0, 0, w, h);
          const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
          if (decoded?.data) handleDecoded(decoded.data);
        }, 180);
      } catch {
        setCamError('Chưa cấp quyền camera. Bạn vẫn có thể chọn ảnh mã QR từ thư viện máy.');
      }
    })();

    const stopStream = () => {
      clearInterval(timer);
      timer = 0;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (videoRef.current) videoRef.current.srcObject = null;
    };

    const onVisibility = () => {
      if (document.hidden) stopStream();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stopStream);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stopStream);
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const cnv = document.createElement('canvas');
      cnv.width = w;
      cnv.height = h;
      const ctx = cnv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const data = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(data.data, w, h);
      if (decoded?.data) {
        await handleDecoded(decoded.data);
      } else {
        setBusy(false);
        ui.warning('Không tìm thấy mã QR trong ảnh này');
      }
    } catch {
      setBusy(false);
      ui.error('Không đọc được ảnh này');
    }
  };

  return (
    <div className="gold-sheet qr-scan-sheet">
      <div className="gold-sheet-head">
        <h2>Quét mã QR kết bạn</h2>
        <p>{status}</p>
      </div>

      <div className="qr-scan-box">
        {camError ? (
          <div className="qr-scan-err">
            <Icon name="qrScan" />
            <p>{camError}</p>
          </div>
        ) : (
          <>
            <video ref={videoRef} playsInline muted autoPlay />
            <div className="qr-scan-reticle" aria-hidden="true" />
          </>
        )}
      </div>

      <button type="button" className="btn btn-gold-cta" disabled={busy} onClick={() => fileRef.current?.click()}>
        <Icon name="gallery" /> {busy ? 'Đang xử lý…' : 'Chọn ảnh mã QR từ thư viện'}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPickImage} />
    </div>
  );
}

export function openQrScannerSheet() {
  const ctl = ui.sheet(() => <QrScannerSheet onClose={() => ctl.close()} />, { full: true, className: 'sheet-dark-elevated' });
  return ctl;
}
