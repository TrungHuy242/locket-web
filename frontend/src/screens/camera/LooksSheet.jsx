// Camera "Diện mạo" Bottom Sheet (matching iOS Locket Looks drawer 1647) +
// Real AI Gemini ("Nano Banana") Locket Looks transformation + Live 3D Studio AR Sticker Overlay!
import { useMemo, useRef, useState } from 'react';
import {
  BUILTIN_LOOKS,
  LOOK_CATEGORIES,
  createCustomLookFromFile,
  createCustomLookFromText,
  deleteCustomLook,
  getLookThumbUrl,
  loadCustomLooks,
  resolveLookPlacement,
} from '../../lib/cameraLooks.js';
import { vibrate } from '../../lib/format.js';
import { Icon } from '../../lib/icons.jsx';
import { useSiteConfig } from '../../lib/siteConfig.js';
import { ui } from '../../ui/overlays.jsx';

const ANCHOR_OPTIONS = [
  ['crown', 'Đầu / Tóc / Mũ'],
  ['eyes', 'Mắt / Kính'],
  ['cheeks', 'Má / Trang điểm'],
  ['mouth', 'Miệng / Môi'],
  ['chin', 'Cằm / Râu'],
  ['free', 'Tự do giữa khung'],
];

const AI_QUICK_IDEAS = [
  'Đội mũ cao bồi miền Tây cực ngầu',
  'Tóc hồng pastel anime dễ thương',
  'Kính râm ngôi sao nhạc rock thập niên 90',
  'Đội vương miện công chúa pha lê lấp lánh',
  'Mặc đồ phi hành gia ngoài vũ trụ',
];

function CreateLookModal({ aiAvailable, onRunAiPrompt, onCreated, onClose }) {
  const [tab, setTab] = useState(aiAvailable ? 'ai' : 'photo'); // ai | photo | text
  const [aiPrompt, setAiPrompt] = useState('');
  const [name, setName] = useState('');
  const [anchor, setAnchor] = useState('crown');
  const [removeBg, setRemoveBg] = useState(true);
  const [badgeText, setBadgeText] = useState('LOCKET');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const submitAi = (e) => {
    e.preventDefault();
    const p = aiPrompt.trim();
    if (!p) return;
    vibrate(14);
    onClose?.();
    onRunAiPrompt?.({ prompt: p, label: p });
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const created = await createCustomLookFromFile(file, {
        name: name.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 22) || 'Diện mạo riêng',
        anchor,
        removeBg,
      });
      vibrate(14);
      ui.success(`Đã tạo diện mạo "${created.name}"!`);
      onCreated?.(created);
      onClose?.();
    } catch {
      ui.error('Không đọc được ảnh này, hãy thử ảnh PNG/JPG khác');
    } finally {
      setBusy(false);
    }
  };

  const handleText = (e) => {
    e.preventDefault();
    if (!badgeText.trim()) return;
    const created = createCustomLookFromText(badgeText.trim(), {
      name: name.trim() || badgeText.trim(),
      anchor,
    });
    vibrate(14);
    ui.success(`Đã tạo diện mạo "${created.name}"!`);
    onCreated?.(created);
    onClose?.();
  };

  return (
    <div className="gold-sheet create-look-sheet">
      <div className="gold-sheet-head">
        <h2>Tạo diện mạo</h2>
        <p>
          {aiAvailable
            ? 'Biến hóa ảnh chân dung bằng AI Gemini Nano Banana hoặc tự tạo sticker cắt viền bám khuôn mặt'
            : 'Tự tạo sticker cắt viền trắng bám theo khuôn mặt từ ảnh riêng hoặc chữ nghệ thuật'}
        </p>
      </div>

      <div className="segmented" style={{ marginBottom: 14 }}>
        {aiAvailable ? (
          <button type="button" className={tab === 'ai' ? 'on' : ''} onClick={() => setTab('ai')}>AI Biến hóa</button>
        ) : null}
        <button type="button" className={tab === 'photo' ? 'on' : ''} onClick={() => setTab('photo')}>Từ ảnh máy</button>
        <button type="button" className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>Chữ nổi</button>
      </div>

      {tab === 'ai' && aiAvailable ? (
        <form onSubmit={submitAi} className="fb-form">
          <label className="fb-field">
            <span>Mô tả diện mạo bạn muốn AI biến hóa</span>
            <textarea
              rows={3}
              maxLength={240}
              required
              placeholder="Ví dụ: Cho mình đội mũ len tai thỏ trắng và má hồng lấp lánh…"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
            />
          </label>
          <div className="ai-idea-chips">
            {AI_QUICK_IDEAS.map((idea) => (
              <button key={idea} type="button" className="ai-idea-chip pressable" onClick={() => setAiPrompt(idea)}>
                {idea}
              </button>
            ))}
          </div>
          <button type="submit" className="btn btn-gold-cta" disabled={aiPrompt.trim().length < 2}>
            <Icon name="sparkles" /> Chụp & Biến hóa bằng AI
          </button>
        </form>
      ) : (
        <div className="fb-form">
          <label className="fb-field">
            <span>Tên diện mạo</span>
            <input type="text" maxLength={28} placeholder="Ví dụ: Nón lá, Mèo ngầu…" value={name} onChange={(e) => setName(e.target.value)} />
          </label>

          <label className="fb-field">
            <span>Vị trí bám trên khuôn mặt</span>
            <select value={anchor} onChange={(e) => setAnchor(e.target.value)} className="look-select">
              {ANCHOR_OPTIONS.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
            </select>
          </label>

          {tab === 'photo' ? (
            <>
              <label className="look-check-row">
                <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
                <span>Tự động tách nền đồng màu & bo viền trắng sticker</span>
              </label>
              <button type="button" className="btn btn-gold-cta" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Icon name="gallery" /> {busy ? 'Đang cắt viền diện mạo…' : 'Chọn ảnh để tạo diện mạo'}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleFile} />
            </>
          ) : (
            <form onSubmit={handleText} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="fb-field">
                <span>Nhập chữ ngắn (tối đa 10 ký tự)</span>
                <input type="text" maxLength={10} value={badgeText} onChange={(e) => setBadgeText(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-gold-cta">Tạo sticker ngay</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export function LooksSheet({ activeLook, onSelect, onApplyAiLook, onClose }) {
  const aiAvailable = useSiteConfig((s) => !!s.aiLooksEnabled);
  const [mode, setMode] = useState(() => (aiAvailable && onApplyAiLook ? 'ai' : 'ar')); // ai | ar
  const [customs, setCustoms] = useState(() => loadCustomLooks());

  const grouped = useMemo(() => {
    const out = [];
    LOOK_CATEGORIES.forEach((cat) => {
      const items = cat.id === 'custom'
        ? customs
        : BUILTIN_LOOKS.filter((x) => x.cat === cat.id);
      if (items.length) out.push({ ...cat, items });
    });
    return out;
  }, [customs]);

  const openCreator = () => {
    const ctl = ui.sheet(() => (
      <CreateLookModal
        aiAvailable={aiAvailable && !!onApplyAiLook}
        onRunAiPrompt={({ prompt, label }) => {
          onClose?.();
          onApplyAiLook?.({ prompt, label });
        }}
        onCreated={(item) => {
          setCustoms(loadCustomLooks());
          onSelect?.(item);
          onClose?.();
        }}
        onClose={() => ctl.close()}
      />
    ), { className: 'sheet-dark-elevated' });
  };

  const removeCustom = (e, item) => {
    e.stopPropagation();
    const next = deleteCustomLook(item.id);
    setCustoms(next);
    if (activeLook?.id === item.id) onSelect?.(null);
    ui.info(`Đã xóa "${item.name}"`, 1200);
  };

  const handlePickTile = (item, isCustom) => {
    vibrate(10);
    if (mode === 'ai' && aiAvailable && onApplyAiLook && !isCustom) {
      onClose?.();
      onApplyAiLook({ lookId: item.id, prompt: item.name, label: item.name, fallbackLook: item });
      return;
    }
    const on = activeLook?.id === item.id;
    onSelect?.(on ? null : item);
    onClose?.();
  };

  return (
    <div className="looks-drawer">
      <div className="looks-drawer-head">
        <h3>Diện mạo</h3>
        {activeLook ? (
          <button type="button" className="looks-clear-btn pressable" onClick={() => { onSelect?.(null); onClose?.(); }}>
            Gỡ diện mạo
          </button>
        ) : null}
      </div>

      {aiAvailable && onApplyAiLook ? (
        <div className="looks-mode-bar">
          <div className="segmented">
            <button type="button" className={mode === 'ai' ? 'on' : ''} onClick={() => setMode('ai')}>
              AI Locket Looks
            </button>
            <button type="button" className={mode === 'ar' ? 'on' : ''} onClick={() => setMode('ar')}>
              Sticker trực tiếp
            </button>
          </div>
          <small className="looks-mode-hint">
            {mode === 'ai'
              ? 'Chạm một diện mạo để AI Gemini biến hóa thẳng lên ảnh chân dung của bạn'
              : 'Gắn đạo cụ 3D bám theo chuyển động khuôn mặt khi chụp & quay video'}
          </small>
        </div>
      ) : null}

      <div className="looks-scroll">
        {grouped.map((group) => (
          <section key={group.id} className="looks-group">
            <h4>{group.label}</h4>
            <div className="looks-row">
              {group.items.map((item) => {
                const on = activeLook?.id === item.id;
                const isCustom = group.id === 'custom';
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`look-tile pressable ${on ? 'on' : ''}`}
                    onClick={() => handlePickTile(item, isCustom)}
                  >
                    <span className="look-art">
                      <img src={getLookThumbUrl(item)} alt={item.name} loading="lazy" />
                      {mode === 'ai' && aiAvailable && !isCustom ? (
                        <span className="look-ai-dot" aria-hidden="true">AI</span>
                      ) : null}
                      {isCustom ? (
                        <i
                          role="button"
                          tabIndex={0}
                          className="look-del"
                          title="Xóa diện mạo"
                          onClick={(e) => removeCustom(e, item)}
                          onKeyDown={(e) => { if (e.key === 'Enter') removeCustom(e, item); }}
                        >
                          <Icon name="closeSm" size={12} strokeWidth={2.5} />
                        </i>
                      ) : null}
                    </span>
                    <span className="look-label">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="looks-cta-wrap">
        <button type="button" className="looks-create-cta pressable" onClick={openCreator}>
          <Icon name="sparkles" /> Tạo diện mạo
        </button>
      </div>
    </div>
  );
}

export function openLooksSheet({ activeLook, onSelect, onApplyAiLook }) {
  const ctl = ui.sheet(
    () => (
      <LooksSheet
        activeLook={activeLook}
        onSelect={onSelect}
        onApplyAiLook={onApplyAiLook}
        onClose={() => ctl.close()}
      />
    ),
    { className: 'sheet-dark-elevated' },
  );
  return ctl;
}

export function LiveLookOverlay({ look, faceBox, manual, onChangeManual, onClear }) {
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const [editing, setEditing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [snapGuide, setSnapGuide] = useState({ x: false, y: false });
  const [overTrash, setOverTrash] = useState(false);
  const lastSnapRef = useRef({ x: false, y: false });

  if (!look) return null;
  const p = resolveLookPlacement(look, faceBox, manual);
  const imgUrl = getLookThumbUrl(look);

  const onDown = (e, mode = 'move') => {
    e.stopPropagation();
    e.preventDefault();
    const box = wrapRef.current?.parentElement?.getBoundingClientRect();
    if (!box || !box.width) return;
    setEditing(true);
    if (mode === 'move') setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const baseCx = p.cx - (manual?.dx || 0);
    const baseCy = p.cy - (manual?.dy || 0);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      boxW: box.width,
      boxH: box.height,
      boxLeft: box.left,
      boxTop: box.top,
      baseCx,
      baseCy,
      centerPxX: box.left + p.cx * box.width,
      centerPxY: box.top + p.cy * box.height,
      origDx: manual?.dx || 0,
      origDy: manual?.dy || 0,
      origScale: manual?.scale || 1,
      origRot: manual?.rot || 0,
      startDist: Math.hypot(e.clientX - (box.left + p.cx * box.width), e.clientY - (box.top + p.cy * box.height)) || 40,
      startAng: Math.atan2(e.clientY - (box.top + p.cy * box.height), e.clientX - (box.left + p.cx * box.width)),
      overTrash: false,
    };
  };

  const onMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    if (d.mode === 'move') {
      let ndx = d.origDx + (e.clientX - d.startX) / d.boxW;
      let ndy = d.origDy + (e.clientY - d.startY) / d.boxH;
      const nextCx = d.baseCx + ndx;
      const nextCy = d.baseCy + ndy;
      const snapX = Math.abs(nextCx - 0.5) < 0.036;
      const snapY = Math.abs(nextCy - 0.5) < 0.036;
      if (snapX) ndx = 0.5 - d.baseCx;
      if (snapY) ndy = 0.5 - d.baseCy;
      if ((snapX && !lastSnapRef.current.x) || (snapY && !lastSnapRef.current.y)) {
        vibrate(6);
      }
      lastSnapRef.current = { x: snapX, y: snapY };
      setSnapGuide({ x: snapX, y: snapY });

      const relX = (e.clientX - d.boxLeft) / d.boxW;
      const relY = (e.clientY - d.boxTop) / d.boxH;
      const inTrash = relY > 0.8 && Math.abs(relX - 0.5) < 0.18;
      if (inTrash !== d.overTrash) {
        d.overTrash = inTrash;
        setOverTrash(inTrash);
        if (inTrash) vibrate(12);
      }

      onChangeManual({
        ...manual,
        dx: Math.max(-0.45, Math.min(0.45, ndx)),
        dy: Math.max(-0.45, Math.min(0.45, ndy)),
      });
    } else {
      const dist = Math.hypot(e.clientX - d.centerPxX, e.clientY - d.centerPxY) || 10;
      const ang = Math.atan2(e.clientY - d.centerPxY, e.clientX - d.centerPxX);
      const nextScale = Math.max(0.45, Math.min(2.2, d.origScale * (dist / d.startDist)));
      const nextRot = d.origRot + (ang - d.startAng);
      onChangeManual({ ...manual, scale: nextScale, rot: nextRot });
    }
  };

  const onUp = (e) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    const shouldDelete = d.mode === 'move' && d.overTrash;
    dragRef.current = null;
    setDragging(false);
    setSnapGuide({ x: false, y: false });
    setOverTrash(false);
    lastSnapRef.current = { x: false, y: false };
    if (shouldDelete) {
      vibrate(15);
      onClear?.();
    }
  };

  return (
    <>
      {dragging && snapGuide.x ? <span className="vf-snap-guide vertical" aria-hidden="true" /> : null}
      {dragging && snapGuide.y ? <span className="vf-snap-guide horizontal" aria-hidden="true" /> : null}
      {dragging ? (
        <div className={`vf-trash-zone ${overTrash ? 'hot' : ''}`} aria-hidden="true">
          <Icon name="trash" />
          <span>{overTrash ? 'Thả để xóa' : 'Kéo xuống đây để xóa'}</span>
        </div>
      ) : null}
      <div
        ref={wrapRef}
        className={`live-look-prop ${editing ? 'editing' : ''} ${overTrash ? 'deleting' : ''}`}
        style={{
          left: `${p.cx * 100}%`,
          top: `${p.cy * 100}%`,
          width: `${p.size * 100}%`,
          height: `${p.size * 100}%`,
          transform: `translate(-50%, -50%) rotate(${(p.rot * 180) / Math.PI}deg) scale(${overTrash ? 0.72 : 1})`,
        }}
        onPointerDown={(e) => onDown(e, 'move')}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.07 : 0.93;
          onChangeManual({ ...manual, scale: Math.max(0.45, Math.min(2.2, (manual?.scale || 1) * factor)) });
        }}
      >
        <img src={imgUrl} alt={look.name} draggable="false" />
        <button
          type="button"
          className="look-handle close"
          aria-label="Gỡ diện mạo"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onClear?.(); }}
        >
          <Icon name="closeSm" />
        </button>
        <span
          className="look-handle transform"
          title="Kéo để xoay & phóng to"
          onPointerDown={(e) => onDown(e, 'transform')}
          onPointerMove={onMove}
          onPointerUp={onUp}
        >
          <Icon name="rotate" />
        </span>
      </div>
    </>
  );
}
