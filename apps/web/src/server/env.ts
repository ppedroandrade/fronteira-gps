import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0"])
  .optional()
  .transform((v) => v === "true" || v === "1");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1).default("postgres://fronteira:fronteira@localhost:5432/fronteira"),
  /** Segredo para assinar a sessão do painel. Obrigatório em produção (>= 32 caracteres). */
  SESSION_SECRET: z.string().optional(),
  /** Sal do hash diário usado para limitar abuso nos relatos anônimos. */
  REPORT_SALT: z.string().optional(),
  /** Caminho do JSON do Overpass com a malha viária (gerado por `pnpm osm:import`). */
  OSM_GRAPH_PATH: z.string().default("../../data/osm/region.json"),
  /** "real" (OSM) ou "simulated" (grade sintética de teste). Exibido na interface. */
  OSM_GRAPH_KIND: z.enum(["real", "simulated"]).default("real"),
  /** Mostra acessos ainda não validados em campo (somente para validação). */
  SHOW_UNVALIDATED_ACCESSES: bool,
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.parse(process.env);
  if (parsed.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    if (!parsed.SESSION_SECRET || parsed.SESSION_SECRET.length < 32) {
      throw new Error("SESSION_SECRET ausente ou curto (mínimo 32 caracteres) em produção");
    }
  }
  cached = parsed;
  return parsed;
}

export function sessionSecret(): string {
  const s = env().SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (env().NODE_ENV === "production") throw new Error("SESSION_SECRET obrigatório em produção");
  return "dev-only-insecure-session-secret-change-me!!";
}

export function reportSalt(): string {
  return env().REPORT_SALT ?? sessionSecret();
}
