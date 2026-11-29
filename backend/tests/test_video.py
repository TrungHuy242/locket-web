"""Tests for video normalization (bytes & Path) and H.264 cache lock cleanup."""
from __future__ import annotations

import pytest

from backend.app import video
from backend.app.providers.base import ProviderError


def test_normalize_passthrough_without_ffmpeg_for_bytes_and_path(monkeypatch, tmp_path):
    monkeypatch.setattr(video, "ffmpeg_path", lambda: None)
    fake_mp4 = b"\x00\x00\x00\x18ftypisom" + b"\x00" * 100

    assert video.normalize_for_locket(fake_mp4) == fake_mp4

    mp4_path = tmp_path / "clip.mp4"
    mp4_path.write_bytes(fake_mp4)
    assert video.normalize_for_locket(mp4_path) == fake_mp4

    # Mirror requested without ffmpeg -> 501
    with pytest.raises(ProviderError) as exc:
        video.normalize_for_locket(mp4_path, mirror=True)
    assert exc.value.status == 501


def test_normalize_rejects_invalid_video_path_and_bytes(tmp_path):
    bad_path = tmp_path / "bad.bin"
    bad_path.write_bytes(b"definitely-not-a-video")

    with pytest.raises(ProviderError) as exc:
        video.normalize_for_locket(bad_path)
    assert exc.value.status == 422

    with pytest.raises(ProviderError) as exc2:
        video.normalize_for_locket(b"definitely-not-a-video")
    assert exc2.value.status == 422


def test_h264_copy_cleans_up_per_key_lock_on_error(isolated_data, monkeypatch):
    monkeypatch.setattr(video, "ffmpeg_path", lambda: "ffmpeg")

    class _BadResponse:
        status_code = 404
        headers = {}

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    monkeypatch.setattr(video.requests, "get", lambda *a, **kw: _BadResponse())

    with pytest.raises(ProviderError) as exc:
        video.h264_copy("https://firebasestorage.googleapis.com/v0/b/locket-video/o/test.mp4")
    assert exc.value.status == 404
    assert video._locks == {}


def test_normalize_uses_fast_720_ultrafast_crf24_flags(monkeypatch, tmp_path):
    monkeypatch.setattr(video, "ffmpeg_path", lambda: "ffmpeg")
    monkeypatch.setattr(
        video,
        "probe",
        lambda path: {"width": 1080, "height": 1920, "codec": "vp8", "duration": 25.0, "audio": True},
    )
    captured_cmds: list[list[str]] = []

    def fake_run(cmd, timeout=240):
        captured_cmds.append(list(cmd))
        out_path = cmd[-1]
        with open(out_path, "wb") as fh:
            fh.write(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 1024)
        return True

    monkeypatch.setattr(video, "_run", fake_run)
    src = tmp_path / "rec.webm"
    src.write_bytes(b"\x1a\x45\xdf\xa3" + b"\x00" * 512)

    out = video.normalize_for_locket(src, mirror=True, length=20.0)
    assert out.startswith(b"\x00\x00\x00\x18ftypmp42")
    assert len(captured_cmds) == 1
    cmd = captured_cmds[0]
    assert "-t" in cmd and cmd[cmd.index("-t") + 1] == "15.000"
    assert "-vf" in cmd and "crop='min(iw,ih)':'min(iw,ih)',scale=720:720,hflip" in cmd
    assert "-preset" in cmd and cmd[cmd.index("-preset") + 1] == "ultrafast"
    assert "-crf" in cmd and cmd[cmd.index("-crf") + 1] == "24"
    assert "-tune" in cmd and cmd[cmd.index("-tune") + 1] == "fastdecode"
    assert "-movflags" in cmd and cmd[cmd.index("-movflags") + 1] == "+faststart"
    assert video.SIDE == 720
    assert video.MAX_SECONDS == 15
    assert video.MAX_DURATION == 15
    assert video.TARGET_BYTES < video.LOCKET_MAX_BYTES


def test_compose_voice_locket_uses_showwaves_720_under_5mb(monkeypatch, tmp_path):
    import io
    from PIL import Image

    monkeypatch.setattr(video, "ffmpeg_path", lambda: "ffmpeg")
    monkeypatch.setattr(video, "probe", lambda path: {"audio": True, "duration": 14.5})
    captured: list[list[str]] = []

    def fake_run(cmd, timeout=120):
        captured.append(list(cmd))
        with open(cmd[-1], "wb") as fh:
            fh.write(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 2048)
        return True

    monkeypatch.setattr(video, "_run", fake_run)

    buf = io.BytesIO()
    Image.new("RGB", (600, 800), (240, 180, 60)).save(buf, "JPEG")
    aud = tmp_path / "voice.webm"
    aud.write_bytes(b"\x1a\x45\xdf\xa3" + b"\x00" * 256)

    out = video.compose_voice_locket(buf.getvalue(), aud, max_seconds=10.0)
    assert out.startswith(b"\x00\x00\x00\x18ftypmp42")
    assert len(captured) == 1
    cmd = captured[0]
    assert "-t" in cmd and cmd[cmd.index("-t") + 1] == "10.000"
    assert "-filter_complex" in cmd
    fc = cmd[cmd.index("-filter_complex") + 1]
    assert "showwaves=" in fc and "scale=720:720" in fc
    assert "-preset" in cmd and cmd[cmd.index("-preset") + 1] == "ultrafast"
    assert "-movflags" in cmd and cmd[cmd.index("-movflags") + 1] == "+faststart"
    assert video.VOICE_TARGET_BYTES < 5 * 1024 * 1024
