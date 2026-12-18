export const TYPE_LABEL: Record<string, string> = {
  closure: "Bloqueio",
  one_way: "Sentido único",
  turn_ban: "Conversão proibida",
};

export const STATUS_LABEL: Record<string, string> = {
  active: "Ativa",
  inactive: "Inativa",
  pending_review: "Em revisão",
};

export const STATUS_CLASS: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  inactive: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300",
  pending_review: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
};

export const DIRECTION_LABEL: Record<string, string> = {
  both: "Ambos os sentidos",
  forward: "Sentido do desenho",
  backward: "Contrário ao desenho",
};

export const SOURCE_LABEL: Record<string, string> = {
  field_verification: "Verificação em campo",
  official: "Órgão oficial",
  traffic_agent: "Agente de trânsito",
  user_report: "Relato de usuário",
  camera: "Câmera",
  other: "Outro",
};

export const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const ACCESS_STATUS_LABEL: Record<string, string> = {
  validated: "Validado",
  pending_validation: "Pendente de validação",
  disabled: "Desativado",
};

export const ACCESS_STATUS_CLASS: Record<string, string> = {
  validated: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
  pending_validation: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  disabled: "bg-slate-200 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300",
};

export const CROSSING_LABEL: Record<string, string> = {
  to_brazil: "Para o Brasil",
  to_paraguay: "Para o Paraguai",
};

export const QUALITY_LABEL: Record<string, string> = {
  real: "Real (observado)",
  estimated: "Estimado",
  simulated: "Simulado (teste)",
};

export const REPORT_TYPE_LABEL: Record<string, string> = {
  accident: "Acidente",
  road_blocked: "Rua bloqueada",
  cones: "Cones",
  traffic_change: "Mudança de circulação",
  enforcement: "Fiscalização",
  congestion: "Congestionamento",
};

export const REPORT_STATUS_LABEL: Record<string, string> = {
  open: "Aberto",
  confirmed: "Confirmado",
  dismissed: "Descartado",
  promoted: "Promovido a restrição",
  expired: "Expirado",
};

export const CONFIDENCE_LABEL: Record<string, string> = {
  high: "alta",
  medium: "média",
  low: "baixa",
  none: "nenhuma",
};

const TZ = "America/Asuncion";

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(d);
}

/** ISO → valor de <input type="datetime-local"> no fuso de Asunción (UTC-3). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 16);
}

/** Valor de datetime-local (interpretado em UTC-3) → ISO com offset. */
export function localInputToIso(v: string): string | null {
  if (!v) return null;
  return `${v.length === 16 ? v + ":00" : v}-03:00`;
}

export function scheduleSummary(r: {
  daysOfWeek: number[];
  startTime: string | null;
  endTime: string | null;
  validFrom: string | null;
  validUntil: string | null;
}): string {
  const days =
    r.daysOfWeek.length === 0 || r.daysOfWeek.length === 7
      ? "Todos os dias"
      : r.daysOfWeek.map((d) => DAY_SHORT[d]).join(", ");
  const hours = r.startTime && r.endTime ? `${r.startTime}–${r.endTime}` : "dia inteiro";
  const parts = [days, hours];
  if (r.validFrom || r.validUntil) parts.push(`validade ${fmtDateTime(r.validFrom)} → ${fmtDateTime(r.validUntil)}`);
  return parts.join(" · ");
}
