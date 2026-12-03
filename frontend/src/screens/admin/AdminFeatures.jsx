// Admin Features & Maintenance tab v2: dedicated Feature Flags console + Maintenance Mode with live preview & sticky Save Bar.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api.js';
import { Icon } from '../../lib/icons.jsx';
import { applySiteConfig, loadSiteConfig, useSiteConfig } from '../../lib/siteConfig.js';
import { Button } from '../../ui/kit.jsx';
import { ui } from '../../ui/overlays.jsx';

const FEATURE_META = [
  ['photobooth', 'Photobooth ghép ảnh 1:1', 'Chế độ chụp nhiều tấm, chọn ảnh từ thư viện, khung trang trí và sticker'],
  ['boothVideo', 'Video động Photobooth', 'Xuất video 1:1 có hiệu ứng chuyển động từ bộ ảnh Photobooth (tốn CPU trình duyệt)'],
  ['cameraLooks', 'Diện mạo & Sticker khuôn mặt AR', 'Bộ phụ kiện bám theo khuôn mặt trực tiếp trên ống kính và tạo diện mạo từ ảnh riêng'],
  ['smartCaptions', 'Chú thích thông minh (Nhạc / Thời tiết / Vị trí)', 'Tra cứu bài hát Spotify/iTunes, thời tiết trực tiếp và check-in địa điểm'],
  ['zipExport', 'Xuất album ZIP Kỷ niệm', 'Cho phép người dùng chọn nhiều khoảnh khắc tải xuống dạng file .zip (tốn băng thông)'],
  ['chat', 'Tin nhắn trò chuyện', 'Nhắn tin trực tiếp và đồng bộ tin nhắn chưa đọc với bạn bè ngay trên web'],
];

function pickFields(c) {
  if (!c) return null;
  return {
    maintenance: {
      enabled: !!c.maintenance?.enabled,
      message: c.maintenance?.message || 'Hệ thống đang bảo trì nâng cấp. Vui lòng quay lại sau ít phút nhé!',
    },
    features: {
      photobooth: c.features?.photobooth !== false,
      boothVideo: c.features?.boothVideo !== false,
      cameraLooks: c.features?.cameraLooks !== false,
      smartCaptions: c.features?.smartCaptions !== false,
      zipExport: c.features?.zipExport !== false,
      chat: c.features?.chat !== false,
    },
  };
}

export function AdminFeatures({ onDirtyChange, onSaved }) {
  const appName = useSiteConfig((s) => s.appName);
  const [savedCfg, setSavedCfg] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [aiInfo, setAiInfo] = useState(null);
  const [aiKeyInput, setAiKeyInput] = useState('');
  const [aiModel, setAiModel] = useState('gemini-flash-latest');
  const [orKeyInput, setOrKeyInput] = useState('');
  const [orModelsInput, setOrModelsInput] = useState('openrouter/free\nnvidia/nemotron-3-ultra:free\ngoogle/gemma-4-31b-it:free\nliquid/lfm-3.1-8b-instruct:free');
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    api.admin.getConfig()
      .then((res) => {
        const p = pickFields(res);
        setSavedCfg(p);
        setCfg(p);
      })
      .catch((err) => ui.error(err.message));
    api.admin.getAiConfig()
      .then((info) => {
        setAiInfo(info);
        if (info?.model) setAiModel(info.model);
        if (Array.isArray(info?.openrouterModels) && info.openrouterModels.length) {
          setOrModelsInput(info.openrouterModels.join('\n'));
        }
      })
      .catch(() => {});
  }, []);

  const saveAi = async (clearKey = false) => {
    setAiBusy(true);
    try {
      const payload = clearKey
        ? { clearKey: true, model: aiModel }
        : { ...(aiKeyInput.trim() ? { apiKey: aiKeyInput.trim() } : {}), model: aiModel };
      const updated = await api.admin.saveAiConfig(payload);
      setAiInfo(updated);
      setAiKeyInput('');
      await loadSiteConfig();
      ui.success(clearKey ? 'Đã xóa khóa Gemini API' : 'Đã lưu cấu hình Gemini AI!');
    } catch (err) {
      ui.error(err.message || 'Không lưu được cấu hình AI');
    } finally {
      setAiBusy(false);
    }
  };

  const saveOpenRouter = async (clearOpenrouterKey = false) => {
    setAiBusy(true);
    try {
      const models = orModelsInput
        .split(/[\n,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = clearOpenrouterKey
        ? { clearOpenrouterKey: true, openrouterModels: models }
        : {
          ...(orKeyInput.trim() ? { openrouterApiKey: orKeyInput.trim() } : {}),
          openrouterModels: models,
        };
      const updated = await api.admin.saveAiConfig(payload);
      setAiInfo(updated);
      setOrKeyInput('');
      if (Array.isArray(updated?.openrouterModels) && updated.openrouterModels.length) {
        setOrModelsInput(updated.openrouterModels.join('\n'));
      }
      await loadSiteConfig();
      ui.success(clearOpenrouterKey ? 'Đã xóa khóa OpenRouter API' : 'Đã lưu cấu hình OpenRouter AI (xoay vòng miễn phí)!');
    } catch (err) {
      ui.error(err.message || 'Không lưu được cấu hình OpenRouter');
    } finally {
      setAiBusy(false);
    }
  };

  const dirty = useMemo(() => {
    if (!cfg || !savedCfg) return false;
    return JSON.stringify(cfg) !== JSON.stringify(savedCfg);
  }, [cfg, savedCfg]);

  useEffect(() => {
    onDirtyChange?.(dirty);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  if (!cfg) {
    return <div className="empty"><span className="spinner" /></div>;
  }

  const setMnt = (k, v) => setCfg((c) => ({ ...c, maintenance: { ...c.maintenance, [k]: v } }));
  const setFeat = (k, v) => setCfg((c) => ({ ...c, features: { ...c.features, [k]: v } }));

  const save = async () => {
    setSaving(true);
    try {
      const saved = await api.admin.saveConfig(cfg);
      const p = pickFields(saved);
      setSavedCfg(p);
      setCfg(p);
      applySiteConfig(saved);
      onSaved?.();
      ui.success('Đã lưu cài đặt tính năng & bảo trì!');
    } catch (err) {
      ui.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = Object.values(cfg.features).filter(Boolean).length;

  return (
    <>
      <div className="adm-page-head">
        <div>
          <h1>Tính năng &amp; Bảo trì</h1>
          <p>Bật/tắt tức thì từng tính năng để tối ưu tài nguyên Render Free hoặc tạm khóa web khi cần nâng cấp.</p>
        </div>
      </div>

      <div className="adm-grid-2">
        <section className="adm-section">
          <div className="adm-card">
            <div className="adm-section-head">
              <h3><Icon name="gear" /> Công tắc Tính năng</h3>
              <span className="adm-tag online">{enabledCount} / {FEATURE_META.length} đang bật</span>
            </div>

            {FEATURE_META.map(([key, title, desc]) => {
              const on = !!cfg.features[key];
              return (
                <div key={key} className="adm-toggle-row">
                  <div>
                    <b>
                      <span>{title}</span>
                      <span className={`adm-tag ${on ? 'online' : 'info'}`}>{on ? 'Đang bật' : 'Đã tắt'}</span>
                    </b>
                    <small>{desc}</small>
                  </div>
                  <button
                    type="button"
                    className="switch pressable"
                    role="switch"
                    aria-checked={on ? 'true' : 'false'}
                    aria-label={title}
                    onClick={() => setFeat(key, !on)}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section className="adm-section">
          <div className={`adm-card ${cfg.maintenance.enabled ? 'danger-border' : ''}`}>
            <div className="adm-section-head">
              <h3><Icon name="wrench" /> Chế độ Bảo trì</h3>
              <button
                type="button"
                className="switch pressable"
                role="switch"
                aria-checked={cfg.maintenance.enabled ? 'true' : 'false'}
                aria-label="Bật chế độ bảo trì"
                onClick={() => setMnt('enabled', !cfg.maintenance.enabled)}
              />
            </div>

            <div className="adm-field">
              <label htmlFor="adm-mnt-msg">Thông điệp hiển thị cho người dùng thường</label>
              <textarea
                id="adm-mnt-msg"
                className="adm-textarea"
                maxLength={260}
                value={cfg.maintenance.message}
                onChange={(e) => setMnt('message', e.target.value)}
              />
              <small>Khi bật, người dùng thường sẽ bị tạm khóa truy cập; tài khoản Chủ sở hữu của bạn vẫn đăng nhập &amp; sử dụng bình thường.</small>
            </div>

            <div className="adm-mockup-phone" style={{ marginTop: 14, padding: 16 }}>
              <div className="adm-mockup-label">
                <span>Xem trước màn hình bảo trì</span>
                <span style={{ color: cfg.maintenance.enabled ? 'var(--danger)' : '#8e8e93' }}>
                  {cfg.maintenance.enabled ? '● ĐANG KÍCH HOẠT' : 'Đang tắt'}
                </span>
              </div>
              <div className="adm-mockup-center" style={{ padding: '10px 6px' }}>
                <div className="adm-mockup-mark" style={{ background: 'var(--gold-soft)', color: 'var(--gold-text)' }}>
                  <Icon name="wrench" />
                </div>
                <b style={{ fontSize: 16 }}>{appName} đang bảo trì</b>
                <div className="adm-mockup-tag">{cfg.maintenance.message}</div>
              </div>
            </div>
          </div>

          <div className="adm-card" style={{ marginTop: 16 }}>
            <div className="adm-section-head">
              <h3><Icon name="sparkles" /> OpenRouter AI (Xoay vòng 4 model miễn phí)</h3>
              <span className={`adm-tag ${aiInfo?.openrouterHasKey ? 'online' : 'info'}`}>
                {aiInfo?.openrouterHasKey ? `● Đã kích hoạt (${aiInfo.openrouterMaskedKey})` : 'Chưa gắn OpenRouter Key'}
              </span>
            </div>

            <div className="adm-field">
              <label htmlFor="adm-or-key">Khóa OpenRouter API Key</label>
              <input
                id="adm-or-key"
                type="password"
                className="adm-input"
                autoComplete="off"
                placeholder={aiInfo?.openrouterHasKey ? `Đang dùng ${aiInfo.openrouterMaskedKey} — nhập khóa mới để thay thế…` : 'Dán khóa sk-or-v1-... từ openrouter.ai'}
                value={orKeyInput}
                onChange={(e) => setOrKeyInput(e.target.value)}
              />
              <small>
                Tự động xoay vòng qua danh sách model miễn phí (round-robin) và chuyển model dự phòng ngay lập tức nếu gặp giới hạn 429.
              </small>
            </div>

            <div className="adm-field" style={{ marginTop: 10 }}>
              <label htmlFor="adm-or-models">Danh sách model xoay vòng (mỗi dòng 1 model)</label>
              <textarea
                id="adm-or-models"
                className="adm-textarea"
                rows={4}
                value={orModelsInput}
                onChange={(e) => setOrModelsInput(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                size="sm"
                icon="check"
                loading={aiBusy}
                onClick={() => saveOpenRouter(false)}
              >
                Lưu OpenRouter AI
              </Button>
              {aiInfo?.openrouterHasKey && aiInfo?.openrouterSource === 'admin' ? (
                <Button variant="destructive-tinted" size="sm" icon="trash" loading={aiBusy} onClick={() => saveOpenRouter(true)}>
                  Xóa khóa OpenRouter
                </Button>
              ) : null}
            </div>
          </div>

          <div className="adm-card" style={{ marginTop: 16 }}>
            <div className="adm-section-head">
              <h3><Icon name="sparkles" /> AI Locket Looks (Gemini Nano Banana)</h3>
              <span className={`adm-tag ${aiInfo?.hasKey ? 'online' : 'info'}`}>
                {aiInfo?.hasKey ? `● Đã kích hoạt (${aiInfo.maskedKey})` : 'Chưa gắn API Key'}
              </span>
            </div>

            <div className="adm-field">
              <label htmlFor="adm-ai-key">Khóa Gemini API Key (Google AI Studio)</label>
              <input
                id="adm-ai-key"
                type="password"
                className="adm-input"
                autoComplete="off"
                placeholder={aiInfo?.hasKey ? `Đang dùng ${aiInfo.maskedKey} — nhập khóa mới để thay thế…` : 'Dán khóa AIzaSy... từ aistudio.google.com'}
                value={aiKeyInput}
                onChange={(e) => setAiKeyInput(e.target.value)}
              />
              <small>
                Khóa được lưu mã hóa phía máy chủ (AES-Fernet khi đồng bộ HF) và không bao giờ lộ ra trình duyệt. Khi bật, người dùng có thể biến hóa ảnh selfie thật bằng Gemini giống Locket iOS!
              </small>
            </div>

            <div className="adm-field" style={{ marginTop: 10 }}>
              <label htmlFor="adm-ai-model">Mô hình tạo ảnh Gemini</label>
              <select
                id="adm-ai-model"
                className="adm-select"
                style={{ width: '100%' }}
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
              >
                <option value="gemini-2.5-flash-image">gemini-2.5-flash-image (Nano Banana — Chuẩn Locket Looks)</option>
                <option value="gemini-2.0-flash-exp-image-generation">gemini-2.0-flash-exp-image-generation (Dự phòng)</option>
              </select>
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <Button
                variant="primary"
                size="sm"
                icon="check"
                loading={aiBusy}
                disabled={!aiKeyInput.trim() && aiModel === aiInfo?.model}
                onClick={() => saveAi(false)}
              >
                Lưu cấu hình AI
              </Button>
              {aiInfo?.hasKey && aiInfo?.source === 'admin' ? (
                <Button variant="destructive-tinted" size="sm" icon="trash" loading={aiBusy} onClick={() => saveAi(true)}>
                  Xóa khóa đã lưu
                </Button>
              ) : null}
            </div>
          </div>
        </section>
      </div>

      {dirty ? (
        <div className="adm-dirty-bar" role="status">
          <div className="adm-dirty-msg">
            <i className="adm-dirty-dot" />
            <span>Bạn có thay đổi tính năng / bảo trì chưa lưu</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" size="sm" disabled={saving} onClick={() => setCfg(savedCfg)}>Hoàn tác</Button>
            <Button variant="primary" size="sm" icon="check" loading={saving} onClick={save}>Lưu &amp; Áp dụng ngay</Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
