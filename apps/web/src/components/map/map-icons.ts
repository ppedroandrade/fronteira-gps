/**
 * Ícones desenhados em canvas e registrados no mapa (não dependem de fontes
 * do estilo nem de arquivos externos). Re-registrados a cada troca de estilo.
 */
import type { Map as MLMap } from "maplibre-gl";

const SIZE = 48; // desenhado em 2x (pixelRatio 2) → 24px na tela

function draw(fn: (ctx: CanvasRenderingContext2D, s: number) => void, size = SIZE): ImageData | null {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  fn(ctx, size);
  return ctx.getImageData(0, 0, size, size);
}

function circle(ctx: CanvasRenderingContext2D, s: number, fill: string, stroke = "#ffffff") {
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 3, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

const ICONS: Record<string, () => ImageData | null> = {
  "fgps-arrow": () =>
    draw((ctx, s) => {
      ctx.beginPath();
      ctx.moveTo(s * 0.3, s * 0.25);
      ctx.lineTo(s * 0.72, s * 0.5);
      ctx.lineTo(s * 0.3, s * 0.75);
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    }, 32),
  "fgps-noentry": () =>
    draw((ctx, s) => {
      circle(ctx, s, "#dc2626");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(s * 0.25, s * 0.43, s * 0.5, s * 0.14);
    }),
  "fgps-noturn": () =>
    draw((ctx, s) => {
      circle(ctx, s, "#ffffff", "#e11d48");
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(s * 0.42, s * 0.72);
      ctx.lineTo(s * 0.42, s * 0.42);
      ctx.lineTo(s * 0.64, s * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.58, s * 0.34);
      ctx.lineTo(s * 0.66, s * 0.42);
      ctx.lineTo(s * 0.58, s * 0.5);
      ctx.stroke();
      ctx.strokeStyle = "#e11d48";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s * 0.22, s * 0.22);
      ctx.lineTo(s * 0.78, s * 0.78);
      ctx.stroke();
    }),
  "fgps-report": () =>
    draw((ctx, s) => {
      ctx.beginPath();
      ctx.moveTo(s / 2, 4);
      ctx.lineTo(s - 4, s - 6);
      ctx.lineTo(4, s - 6);
      ctx.closePath();
      ctx.fillStyle = "#f59e0b";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.fillStyle = "#111827";
      ctx.fillRect(s / 2 - 2.5, s * 0.36, 5, s * 0.3);
      ctx.fillRect(s / 2 - 2.5, s * 0.72, 5, 5);
    }),
  "fgps-camera": () =>
    draw((ctx, s) => {
      circle(ctx, s, "#0ea5e9");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(s * 0.24, s * 0.38, s * 0.38, s * 0.26);
      ctx.beginPath();
      ctx.moveTo(s * 0.62, s * 0.46);
      ctx.lineTo(s * 0.78, s * 0.38);
      ctx.lineTo(s * 0.78, s * 0.64);
      ctx.lineTo(s * 0.62, s * 0.56);
      ctx.fill();
    }),
  "fgps-access": () => accessIcon("#0f766e"),
  "fgps-access-pending": () => accessIcon("#a16207"),
};

function accessIcon(color: string) {
  return draw((ctx, s) => {
    ctx.beginPath();
    const r = 9;
    ctx.moveTo(4 + r, 4);
    ctx.arcTo(s - 4, 4, s - 4, s - 4, r);
    ctx.arcTo(s - 4, s - 4, 4, s - 4, r);
    ctx.arcTo(4, s - 4, 4, 4, r);
    ctx.arcTo(4, 4, s - 4, 4, r);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s * 0.22, s * 0.66);
    ctx.lineTo(s * 0.78, s * 0.66);
    ctx.moveTo(s * 0.22, s * 0.4);
    ctx.quadraticCurveTo(s / 2, s * 0.62, s * 0.78, s * 0.4);
    ctx.moveTo(s * 0.36, s * 0.66);
    ctx.lineTo(s * 0.36, s * 0.52);
    ctx.moveTo(s * 0.64, s * 0.66);
    ctx.lineTo(s * 0.64, s * 0.52);
    ctx.stroke();
  });
}

export function registerIcons(map: MLMap) {
  for (const [name, make] of Object.entries(ICONS)) {
    if (map.hasImage(name)) continue;
    const img = make();
    if (img) map.addImage(name, img, { pixelRatio: 2 });
  }
}
