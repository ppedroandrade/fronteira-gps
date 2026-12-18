import json
import re
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

from fronteira_vision.client import ApiError, IngestClient

PKG = Path(__file__).resolve().parents[1] / "fronteira_vision"


class Handler(BaseHTTPRequestHandler):
    received: list = []

    def log_message(self, *a):
        pass

    def _json(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.headers.get("Authorization") != "Bearer chave":
            return self._json(401, {"error": {"code": "unauthorized", "message": "x"}})
        self._json(200, {"cameras": [{"id": "c1", "slug": "cam", "name": "Câmera", "streamType": "hls",
                                      "streamUrl": "https://example.test/s.m3u8", "cameraKind": "fixed",
                                      "analysisConfig": {"countingLine": [[0, 0.5], [1, 0.5]], "inDirection": "to_brazil"}}]})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        Handler.received.append(body)
        if body["cameraId"] == "revogada":
            return self._json(403, {"error": {"code": "camera_not_enabled", "message": "x"}})
        self._json(202, {"ok": True, "id": "o1", "queueObservationDerived": False})


@pytest.fixture()
def server():
    srv = HTTPServer(("127.0.0.1", 0), Handler)
    th = threading.Thread(target=srv.serve_forever, daemon=True)
    th.start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def test_list_and_post(server):
    c = IngestClient(server, "chave")
    cams = c.list_cameras()
    assert cams[0].slug == "cam" and cams[0].analysis_config["inDirection"] == "to_brazil"
    assert c.post_observation({"cameraId": "c1"})["ok"]
    with pytest.raises(ApiError) as e:
        c.post_observation({"cameraId": "revogada"})
    assert e.value.status == 403 and e.value.code == "camera_not_enabled"
    with pytest.raises(ApiError) as e:
        IngestClient(server, "errada").list_cameras()
    assert e.value.status == 401


def test_requires_key():
    with pytest.raises(ValueError):
        IngestClient("http://x", "")


def test_package_never_stores_frames_or_identifies_people():
    """Garantia de privacidade no código: nada grava imagem nem procura rosto ou placa."""
    forbidden = re.compile(r"imwrite|VideoWriter|CascadeClassifier|face|plate|placa|ocr|tesseract", re.I)
    for f in PKG.glob("*.py"):
        for i, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            code = line.split("#", 1)[0]
            if '"""' in line or code.strip().startswith(("-", "Princípios")):
                continue
            assert not forbidden.search(code), f"{f.name}:{i}: {line.strip()}"


def test_yolo_never_requests_person_class():
    from fronteira_vision.detection import COCO_VEHICLES
    assert 0 not in COCO_VEHICLES and set(COCO_VEHICLES.values()) == {"car", "motorcycle", "bus", "truck"}
