"""Linha de comando.

  fronteira-vision run --api https://... [--detector motion|yolo] [--weights pesos.pt]
      Analisa as câmeras que a API libera para esta fonte (chave em FRONTEIRA_VISION_KEY)
      e envia uma observação agregada por janela.

  fronteira-vision analyze-file clipe.mp4 --config config.json
      Analisa um vídeo local (por exemplo, gravado por você com permissão) e imprime as janelas em JSON.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import threading
import time
from datetime import datetime, timedelta, timezone

from .analytics import WindowAnalyzer
from .client import ApiError, CameraAssignment, IngestClient
from .config import AnalysisConfig
from .detection import make_detector
from .source import frames

log = logging.getLogger("fronteira_vision")


def analyze_file(path: str, cfg: AnalysisConfig, detector_kind: str = "motion", weights: str | None = None,
                 window_s: float = 60.0, fps: float = 5.0, camera_id: str = "local",
                 quality: str = "estimated") -> list[dict]:
    analyzer = WindowAnalyzer(cfg, make_detector(detector_kind, weights), quality=quality)  # type: ignore[arg-type]
    base = datetime(2000, 1, 1, tzinfo=timezone.utc)
    out: list[dict] = []
    win_start = 0.0
    t = 0.0
    for t, frame in frames(path if "://" in path else "file://" + os.path.abspath(path), fps=fps, is_file=True):
        while t >= win_start + window_s:
            out.append(analyzer.flush(camera_id, base + timedelta(seconds=win_start),
                                      base + timedelta(seconds=win_start + window_s), int(window_s * fps)))
            win_start += window_s
        analyzer.process(t, frame)
    if analyzer.frames:
        out.append(analyzer.flush(camera_id, base + timedelta(seconds=win_start), base + timedelta(seconds=t),
                                  max(1, int((t - win_start) * fps))))
    return out


def _camera_loop(client: IngestClient, cam: CameraAssignment, stop: threading.Event, detector_kind: str,
                 weights: str | None, window_s: float, fps: float) -> None:
    cfg = AnalysisConfig.from_api(cam.analysis_config)
    backoff = 5.0
    while not stop.is_set():
        analyzer = WindowAnalyzer(cfg, make_detector(detector_kind, weights))
        try:
            win_start = datetime.now(timezone.utc)
            for _, frame in frames(cam.stream_url, fps=fps):
                if stop.is_set():
                    return
                analyzer.process(time.monotonic(), frame)
                now = datetime.now(timezone.utc)
                if (now - win_start).total_seconds() >= window_s:
                    obs = analyzer.flush(cam.id, win_start, now, int(window_s * fps))
                    client.post_observation(obs)
                    log.info("camera=%s janela enviada: %s", cam.slug, obs["vehiclesCounted"])
                    win_start = now
            backoff = 5.0
        except ApiError as e:
            if e.status in (401, 403):
                log.warning("camera=%s não liberada pela API (%s); parando", cam.slug, e.code)
                return
            log.warning("camera=%s erro da API: %s", cam.slug, e)
        except (ConnectionError, OSError) as e:
            log.warning("camera=%s stream indisponível: %s", cam.slug, e)
        stop.wait(backoff)
        backoff = min(backoff * 2, 300.0)


def run(api: str, key: str, detector_kind: str, weights: str | None, window_s: float, fps: float,
        refresh_s: float = 300.0) -> None:
    client = IngestClient(api, key)
    workers: dict[str, tuple[threading.Thread, threading.Event]] = {}
    while True:
        try:
            cams = {c.id: c for c in client.list_cameras()}
        except (ApiError, OSError) as e:
            log.error("não foi possível listar câmeras: %s", e)
            cams = None
        if cams is not None:
            for cid, (th, ev) in list(workers.items()):
                if cid not in cams or not th.is_alive():  # revogada/desabilitada ou terminou
                    ev.set()
                    del workers[cid]
            for cid, cam in cams.items():
                if cid not in workers:
                    ev = threading.Event()
                    th = threading.Thread(target=_camera_loop, daemon=True, name=cam.slug,
                                          args=(client, cam, ev, detector_kind, weights, window_s, fps))
                    th.start()
                    workers[cid] = (th, ev)
            log.info("%d câmera(s) autorizada(s) em análise", len(workers))
        time.sleep(refresh_s)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="fronteira-vision")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--api", default=os.environ.get("FRONTEIRA_API_URL", "http://localhost:3000"))
    r.add_argument("--detector", choices=["motion", "yolo"], default=os.environ.get("VISION_DETECTOR", "motion"))
    r.add_argument("--weights", default=os.environ.get("YOLO_WEIGHTS"))
    r.add_argument("--window", type=float, default=60.0)
    r.add_argument("--fps", type=float, default=2.0)
    a = sub.add_parser("analyze-file")
    a.add_argument("path")
    a.add_argument("--config", required=True, help="JSON no formato analysisConfig da API")
    a.add_argument("--detector", choices=["motion", "yolo"], default="motion")
    a.add_argument("--weights", default=os.environ.get("YOLO_WEIGHTS"))
    a.add_argument("--window", type=float, default=60.0)
    a.add_argument("--fps", type=float, default=5.0)
    args = p.parse_args(argv)
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
    if args.cmd == "analyze-file":
        with open(args.config, encoding="utf-8") as f:
            cfg = AnalysisConfig.from_api(json.load(f))
        for obs in analyze_file(args.path, cfg, args.detector, args.weights, args.window, args.fps):
            print(json.dumps(obs, ensure_ascii=False))
        return 0
    run(args.api, os.environ.get("FRONTEIRA_VISION_KEY", ""), args.detector, args.weights, args.window, args.fps)
    return 0


if __name__ == "__main__":
    sys.exit(main())
