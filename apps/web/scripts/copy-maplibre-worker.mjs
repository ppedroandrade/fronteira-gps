// Copia o worker do MapLibre (módulo ES autocontido) para public/vendor.
// O bundler do Next não consegue resolver o worker pelo import.meta.url do pacote,
// então o servimos como arquivo estático e chamamos setWorkerUrl() no cliente.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("maplibre-gl/package.json"));
const outDir = join(import.meta.dirname, "..", "public", "vendor");
mkdirSync(outDir, { recursive: true });
copyFileSync(join(pkgDir, "dist", "maplibre-gl-worker.mjs"), join(outDir, "maplibre-gl-worker.mjs"));
console.log("maplibre worker copiado para public/vendor/");
