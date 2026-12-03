// Modular Camera capture & preview controls row:
// Capture: 2-photo gallery stack · white circular shutter with gold progress ring · flip camera.
// Preview: close/retake · circular send button · caption style picker.
import { thumb } from '../../lib/format.js';
import { AppIcon } from '../icons/AppIcon.jsx';

export function CameraControls({
  mode,
  boothShotsCount,
  latest,
  secondLatest,
  shutterRef,
  ringRef,
  ringCircumference,
  recording,
  run,
  spin,
  onPickGallery,
  onShutterDown,
  onShutterRelease,
  onShutterKeyDown,
  onFlip,
  onExitPreview,
  onSend,
  onOpenStyles,
}) {
  return (
    <>
      <div className="cam-controls" data-when="capture">
        <button
          type="button"
          className="cam-side cam-card-picker pressable"
          aria-label={mode === 'booth' ? 'Chọn 2–6 ảnh ghép Photobooth' : 'Chọn ảnh hoặc video từ thư viện'}
          onClick={onPickGallery}
        >
          <span className="photo-stack-back" aria-hidden="true">
            {(secondLatest?.image || latest?.image) ? (
              <img src={thumb(secondLatest?.image || latest?.image, 128)} alt="" />
            ) : null}
          </span>
          <span className="photo-stack-front">
            {latest?.image ? (
              <img src={thumb(latest.image, 128)} alt="" />
            ) : (
              <AppIcon name="gallery" size={20} strokeWidth={1.9} />
            )}
          </span>
        </button>

        <button
          ref={shutterRef}
          type="button"
          className={`shutter ${recording ? 'recording' : ''} ${mode === 'booth' ? 'booth' : ''} ${run && !run.manual ? 'running' : ''}`}
          aria-label={mode === 'booth' ? `Chụp photobooth ${boothShotsCount} ảnh` : 'Chạm để chụp, giữ để quay video'}
          onPointerDown={onShutterDown}
          onPointerUp={() => onShutterRelease(false)}
          onPointerCancel={() => onShutterRelease(true)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={onShutterKeyDown}
        >
          <svg className="ring" viewBox="0 0 88 88" aria-hidden="true">
            <circle
              ref={ringRef}
              cx="44"
              cy="44"
              r="42"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference}
            />
          </svg>
        </button>

        <button
          type="button"
          key={spin}
          className={`cam-side flip pressable ${spin ? 'spin' : ''}`}
          aria-label="Đổi camera"
          onClick={onFlip}
        >
          <AppIcon name="flip" size={26} strokeWidth={1.9} />
        </button>
      </div>

      <div className="cam-controls" data-when="preview">
        <button type="button" className="cam-side pressable" aria-label="Chụp lại" onClick={onExitPreview}>
          <AppIcon name="close" size={26} strokeWidth={2} />
        </button>
        <button type="button" className="send-btn pressable" aria-label="Gửi" onClick={onSend}>
          <AppIcon name="send" size={26} strokeWidth={2} />
        </button>
        <button type="button" className="cam-side pressable" aria-label="Kiểu chú thích" onClick={onOpenStyles}>
          <AppIcon name="textStyle" size={25} strokeWidth={1.9} />
        </button>
      </div>
    </>
  );
}
