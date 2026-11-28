// Direct Camera QR Scanner for adding Locket friends (native BarcodeDetector + jsQR fallback + image upload).
// Shares hardware exclusively via singleton cameraManager so switching Camera <-> QR Scanner never causes black screens on iOS.
import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { api } from '../../api.js';
import { cameraManager } from '../../lib/cameraManager.js';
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
  const aliveRef = useRef(true);
  const timerRef = useRef(0);
  const probeRef = useRef(null);
  const detectorRef = useRef(null);

  const handleDecoded = useCallback(async (rawValue) => {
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
      cameraManager.release('qr-scanner');
      onClose?.();
      setTimeout(() => nav.push('friend', { uid: found.uid, user: found }), 80);
    } catch (err) {
      handledRef.current = false;
      setBusy(false);
      setStatus(err.status === 404 ? `Không tìm thấy @${uname} trên Locket` : (err.message || 'Không tra được tài khoản'));
    }
  }, [onClose]);

  const stopScanner = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = 0;
    cameraManager.release('qr-scanner');
  }, []);

  const startScanner = useCallback(async ({ forceRestart = false } = {}) => {
    if (!aliveRef.current || document.hidden) return;
    setCamError('');
    if (!probeRef.current) {
      const cnv = document.createElement('canvas');
      probeRef.current = { cnv, ctx: cnv.getContext('2d', { willReadFrequently: true }) };
    }
    if (detectorRef.current === null && 'BarcodeDetector' in window) {
      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = undefined;
      }
    }

    try {
      const res = await cameraManager.acquire({
        owner: 'qr-scanner',
        videoEl: videoRef.current,
        facingMode: 'environment',
        width: 1280,
        height: 720,
        forceRestart,
      });
      if (!res || res.aborted || !aliveRef.current) {
        if (!aliveRef.current) cameraManager.release('qr-scanner');
        return;
      }
      if (res.autoplayBlocked) {
        setCamError('iOS đang tạm dừng khung ngắm QR. Chạm nút bên dưới để bật lại camera.');
        return;
      }
      clearInterval(timerRef.current);
      timerRef.current = setInterval(async () => {
        const vid = videoRef.current;
        if (!aliveRef.current || handledRef.current || !vid || vid.readyState < 2 || !vid.videoWidth) return;
        const det = detectorRef.current;
        if (det) {
          try {
            const codes = await det.detect(vid);
            if (codes?.[0]?.rawValue) {
              handleDecoded(codes[0].rawValue);
              return;
            }
          } catch {
            detectorRef.current = undefined;
          }
        }
        const { cnv, ctx } = probeRef.current;
        const w = Math.min(480, vid.videoWidth);
        const h = Math.round((w * vid.videoHeight) / vid.videoWidth);
        cnv.width = w;
        cnv.height = h;
        ctx.drawImage(vid, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
        if (decoded?.data) handleDecoded(decoded.data);
      }, 180);
    } catch (err) {
      if (err?.name === 'UnsupportedError') {
        setCamError('Trình duyệt không hỗ trợ mở camera. Bạn có thể chọn ảnh mã QR từ thư viện máy.');
      } else if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
        setCamError('Chưa cấp quyền camera. Bật quyền camera hoặc chọn ảnh mã QR từ thư viện máy.');
      } else {
        setCamError('Camera đang bận hoặc bị gián đoạn. Bấm nút bên dưới để bật lại camera quét QR.');
      }
    }
  }, [handleDecoded]);

  useEffect(() => {
    aliveRef.current = true;
    startScanner();

    const onVisibility = () => {
      if (document.hidden) stopScanner();
      else setTimeout(() => startScanner({ forceRestart: true }), 140);
    };
    const onPageHide = () => stopScanner();
    const onPageShow = () => {
      if (!document.hidden) setTimeout(() => startScanner({ forceRestart: true }), 160);
    };
    const unsub = cameraManager.subscribe((evt) => {
      if ((evt.type === 'track-ended' || evt.type === 'track-muted') && evt.owner === 'qr-scanner' && !document.hidden && aliveRef.current) {
        setTimeout(() => {
          if (aliveRef.current && !cameraManager.isHealthy('qr-scanner', videoRef.current)) {
            startScanner({ forceRestart: true });
          }
        }, 450);
      }
    });

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      aliveRef.current = false;
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      stopScanner();
    };
  }, [startScanner, stopScanner]);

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
            <button type="button" className="btn btn-gold btn-sm" onClick={() => startScanner({ forceRestart: true })}>
              <Icon name="refresh" /> Chạm để bật lại camera
            </button>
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
