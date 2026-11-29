// Personal Locket Recap & Statistics modal:
// - Posting streaks + Locket Gold Streak Restoration
// - 12-month bar chart & top friends
// - Client-side Monthly / Yearly Video Recap exporter (canvas.captureStream + MediaRecorder)
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Avatar } from '../components/Avatar.jsx';
import { openBestieCardModal } from '../lib/bestieCard.js';
import { downloadBlob, vibrate } from '../lib/format.js';
import { Icon } from '../lib/icons.jsx';
import { renderRecapVideo } from '../lib/recapVideo.js';
import { getSettings } from '../lib/settings.js';
import { appStore } from '../store.js';
import { nav } from '../ui/nav.jsx';
import { ui } from '../ui/overlays.jsx';
import { Spinner, StateView } from '../ui/kit.jsx';
import { openLocketGoldSheet, useHasGold } from './profile/GoldSheets.jsx';

function RecapBody({ close }) {
  const hasGold = useHasGold();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [restoring, setRestoring] = useState(false);
  const [exportState, setExportState] = useState(null); // { pct, label } | null

  const load = () => {
    setError('');
    api.memoriesStats().then(setData).catch((err) => setError(err.message));
  };

  useEffect(() => { load(); }, []);

  const handleRestoreStreak = async () => {
    if (!hasGold) {
      close();
      openLocketGoldSheet('Khôi phục chuỗi ngày đăng (Streak Restoration) là đặc quyền dành cho thành viên Locket Gold!');
      return;
    }
    if (restoring) return;
    setRestoring(true);
    try {
      const res = await api.restoreStreak();
      vibrate([12, 30, 12]);
      if (res?.stats) setData(res.stats);
      else load();
      ui.success(`Đã khôi phục chuỗi ngày ${res?.restoredDate || 'hôm qua'} thành công!`);
    } catch (err) {
      ui.error(err.message || 'Không khôi phục được chuỗi');
    } finally {
      setRestoring(false);
    }
  };

  const handleExportVideo = async (scope) => {
    if (exportState || !data) return;
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    setExportState({ pct: 0.02, label: 'Đang lấy danh sách khoảnh khắc…' });
    try {
      const query = scope === 'month' ? { year, month, kind: 'photo', limit: 30 } : { year, kind: 'photo', limit: 40 };
      let res = await api.memories(query);
      let list = res?.moments || [];
      if (!list.length && scope === 'month') {
        res = await api.memories({ kind: 'photo', limit: 20 });
        list = res?.moments || [];
      }
      const { blob, ext } = await renderRecapVideo({
        moments: list,
        stats: data,
        title: scope === 'month' ? `Recap Tháng ${month}/${year}` : `Locket Recap ${year}`,
        subtitle: scope === 'month' ? `Tháng ${month} năm ${year}` : `Một năm đầy kỷ niệm (${year})`,
        watermark: getSettings().watermark !== false,
        onProgress: (pct, label) => setExportState({ pct, label }),
      });
      downloadBlob(blob, `locket-recap-${scope === 'month' ? `${year}-${month}` : year}.${ext}`);
      vibrate([12, 40, 12]);
      ui.success('Đã xuất Video Recap về thiết bị!');
    } catch (err) {
      ui.error(err.message || 'Không tạo được Video Recap');
    } finally {
      setExportState(null);
    }
  };

  if (!data && !error) return <div className="empty" style={{ padding: '48px 0' }}><Spinner size="lg" /></div>;
  if (!data) return <StateView icon="chart" tone="error" title="Không tải được thống kê" text={error} action="Thử lại" onAction={load} />;

  const maxMonth = Math.max(1, ...(data.monthly || []).map((m) => m.total));

  return (
    <div className="recap">
      <div className="sheet-title">Thống kê &amp; Recap</div>
      <div className="sheet-sub">Tổng hợp từ {data.total} khoảnh khắc đã đồng bộ của bạn</div>

      <div className="recap-cards">
        <div className="recap-card gold">
          <b>{data.myStreak}</b>
          <span>Chuỗi ngày đăng</span>
          <small>Kỷ lục: {data.myLongestStreak} ngày</small>
        </div>
        <div className="recap-card">
          <b>{data.total}</b>
          <span>Tổng khoảnh khắc</span>
          <small>{data.photos} ảnh · {data.videos} video</small>
        </div>
        <div className="recap-card">
          <b>{data.mineCount}</b>
          <span>Bạn đã gửi</span>
          <small>{data.friendsCount} từ bạn bè</small>
        </div>
        <div className="recap-card">
          <b>{data.activeDays}</b>
          <span>Ngày có kỷ niệm</span>
          <small>Chuỗi chung: {data.currentStreak} ngày</small>
        </div>
      </div>

      {/* Gold Streak Restoration Card */}
      <div className="recap-action-card">
        <div className="rac-left">
          <span className="rac-badge"><Icon name="flame" /></span>
          <div>
            <b>Khôi phục chuỗi (Locket Gold)</b>
            <small>
              {data.canRestoreStreak
                ? 'Bạn bỏ lỡ hôm qua? Khôi phục ngay để giữ nguyên chuỗi đăng liên tiếp!'
                : `Chuỗi của bạn đang an toàn${data.restoredDays?.length ? ` · Đã dùng ${data.restoredDays.length} lần bảo vệ` : ''}.`}
            </small>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-gold btn-sm"
          disabled={restoring || !data.canRestoreStreak}
          onClick={handleRestoreStreak}
        >
          {restoring ? 'Đang xử lý…' : hasGold ? 'Khôi phục' : 'Mở Gold'}
        </button>
      </div>

      {/* Video Recap Exporter */}
      <div className="recap-video-box">
        <div className="section-label" style={{ marginTop: 0 }}><Icon name="film" /> Xuất Video Recap Story 9:16</div>
        <div className="recap-video-btns">
          <button type="button" className="btn btn-gold btn-sm" disabled={!!exportState} onClick={() => handleExportVideo('month')}>
            <Icon name="play" /> Story tháng này (9:16)
          </button>
          <button type="button" className="btn btn-dark btn-sm" disabled={!!exportState} onClick={() => handleExportVideo('year')}>
            <Icon name="sparkles" /> Story năm {new Date().getFullYear()} (9:16)
          </button>
        </div>
        {exportState ? (
          <div className="recap-prog">
            <div className="recap-prog-bar"><i style={{ width: `${Math.round(exportState.pct * 100)}%` }} /></div>
            <small>{exportState.label} ({Math.round(exportState.pct * 100)}%)</small>
          </div>
        ) : null}
      </div>

      <div className="section-label"><Icon name="chart" /> 12 tháng gần nhất</div>
      <div className="recap-bars" role="img" aria-label="Biểu đồ khoảnh khắc 12 tháng gần nhất">
        {(data.monthly || []).map((m) => {
          const pct = m.total ? Math.max(8, Math.round((m.total / maxMonth) * 100)) : 3;
          return (
            <div key={`${m.year}-${m.month}`} className="recap-col" title={`Tháng ${m.month}/${m.year}: ${m.total} (${m.photos} ảnh, ${m.videos} video)`}>
              <span className="val">{m.total || ''}</span>
              <div className="track"><i style={{ height: `${pct}%` }} className={m.total ? 'on' : ''} /></div>
              <span className="lbl">{m.label}</span>
            </div>
          );
        })}
      </div>

      {data.topFriends?.length ? (
        <>
          <div className="section-label between">
            <span><Icon name="people" /> Bạn thân tương tác nhiều nhất</span>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const top = data.topFriends[0];
                openBestieCardModal({
                  me: appStore.get().user,
                  friend: top.user,
                  momentsCount: top.moments || 0,
                  videosCount: top.videos || 0,
                  commentsCount: top.comments || 0,
                  streakDays: data.currentStreak || data.myStreak || 0,
                  watermark: getSettings().watermark !== false,
                });
              }}
            >
              Tạo thẻ Độ hợp cạ
            </button>
          </div>
          <div className="recap-top">
            {data.topFriends.map((f, i) => (
              <div key={f.user.uid} className="recap-friend-row">
                <button type="button" className="person" onClick={() => { close(); nav.push('friend', { uid: f.user.uid, user: f.user }); }}>
                  <span className={`rank r${i + 1}`}>{i + 1}</span>
                  <Avatar user={f.user} />
                  <div className="who">
                    {f.user.name}
                    <small>{f.moments} khoảnh khắc · {f.comments} bình luận</small>
                  </div>
                </button>
                <button
                  type="button"
                  className="btn btn-dark btn-sm recap-bestie-btn"
                  title={`Tạo thẻ Độ hợp cạ với ${f.user.name}`}
                  onClick={() => openBestieCardModal({
                    me: appStore.get().user,
                    friend: f.user,
                    momentsCount: f.moments || 0,
                    videosCount: f.videos || 0,
                    commentsCount: f.comments || 0,
                    streakDays: data.currentStreak || data.myStreak || 0,
                    watermark: getSettings().watermark !== false,
                  })}
                >
                  <Icon name="sparkles" /> Hợp cạ
                </button>
              </div>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function openRecap() {
  ui.sheet(({ close }) => <RecapBody close={close} />, { full: true });
}
