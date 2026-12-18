"""Cliente da API de ingestão do Fronteira GPS (chave Bearer da fonte de dados)."""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(f"{status} {code}: {message}")
        self.status = status
        self.code = code


@dataclass(frozen=True)
class CameraAssignment:
    id: str
    slug: str
    name: str
    stream_type: str
    stream_url: str
    camera_kind: str
    analysis_config: dict[str, Any]


class IngestClient:
    def __init__(self, base_url: str, api_key: str, timeout: float = 15.0) -> None:
        if not api_key:
            raise ValueError("chave da fonte de dados ausente (FRONTEIRA_VISION_KEY)")
        self.base = base_url.rstrip("/")
        self.key = api_key
        self.timeout = timeout

    def _req(self, method: str, path: str, body: dict[str, Any] | None = None) -> Any:
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={
            "Authorization": f"Bearer {self.key}",
            "Content-Type": "application/json",
            "User-Agent": "fronteira-vision/0.1",
        })
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as res:
                raw = res.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as e:
            try:
                err = json.loads(e.read()).get("error", {})
            except Exception:
                err = {}
            raise ApiError(e.code, err.get("code", "http_error"), err.get("message", str(e))) from None

    def list_cameras(self) -> list[CameraAssignment]:
        """Só câmeras AUTORIZADAS e habilitadas para esta fonte (a API filtra)."""
        data = self._req("GET", "/api/ingest/cameras")
        return [CameraAssignment(c["id"], c["slug"], c["name"], c["streamType"], c["streamUrl"],
                                 c.get("cameraKind", "unknown"), c["analysisConfig"])
                for c in data.get("cameras", [])]

    def post_observation(self, obs: dict[str, Any]) -> dict[str, Any]:
        return self._req("POST", "/api/ingest/camera-observations", obs)
