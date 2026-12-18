"use client";
import { useState } from "react";
import { api, ApiClientError, REPORT_TYPE_LIST, type LngLat, type PublicReport, type ReportType } from "@/lib/api-client";
import { formatClock, reportTypeLabel } from "@/lib/format";
import { useT } from "@/lib/locale";
import { Badge, Sheet } from "./ui";

const EMOJI: Record<ReportType, string> = {
  accident: "💥",
  road_blocked: "⛔",
  cones: "🚧",
  traffic_change: "↪️",
  enforcement: "👮",
  congestion: "🚗",
};

export function ReportSheet({
  onClose,
  resolveLocation,
  fromGps,
  moving,
  onSent,
}: {
  onClose: () => void;
  resolveLocation: () => LngLat | null;
  fromGps: boolean;
  moving: boolean;
  onSent: () => void;
}) {
  const { t } = useT();
  const [type, setType] = useState<ReportType | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function send() {
    const location = resolveLocation();
    if (!type || !location) return;
    setState("sending");
    try {
      await api.createReport({ type, location, note: note.trim() || null });
      setState("sent");
      onSent();
    } catch (e) {
      setState("error");
      setError(
        e instanceof ApiClientError && e.status === 429
          ? t.rateLimited
          : e instanceof ApiClientError && e.status === 400
            ? t.outsideArea
            : t.reportFailed,
      );
    }
  }

  return (
    <Sheet title={t.reportTitle} onClose={onClose} closeLabel={t.close} testId="report-sheet">
      {state === "sent" ? (
        <div className="space-y-4">
          <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100">
            {t.reportSent}
          </p>
          <button type="button" onClick={onClose} className="h-12 w-full rounded-2xl bg-brand-500 font-semibold text-white">
            {t.close}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
            {moving ? t.reportMoving : t.reportOnlyStopped}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {REPORT_TYPE_LIST.map((rt) => (
              <button
                key={rt}
                type="button"
                disabled={moving}
                onClick={() => setType(rt)}
                aria-pressed={type === rt}
                className={`flex min-h-14 items-center gap-2 rounded-2xl border px-3 text-left text-sm font-medium disabled:opacity-40 ${
                  type === rt
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-500/15"
                    : "border-black/10 dark:border-white/10"
                }`}
              >
                <span className="text-xl" aria-hidden>
                  {EMOJI[rt]}
                </span>
                {reportTypeLabel(rt, t)}
              </button>
            ))}
          </div>
          <label className="block text-sm">
            <span className="mb-1 block text-slate-500 dark:text-slate-400">{t.reportNote}</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={280}
              disabled={moving}
              className="h-12 w-full rounded-2xl border border-black/10 bg-transparent px-3 dark:border-white/10"
            />
          </label>
          <p className="text-xs text-slate-500 dark:text-slate-400">{fromGps ? t.reportLocationGps : t.reportLocationMap}</p>
          {state === "error" && error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button
            type="button"
            onClick={send}
            disabled={moving || !type || state === "sending"}
            className="h-14 w-full rounded-2xl bg-brand-500 text-base font-semibold text-white disabled:opacity-40"
          >
            {t.reportSend}
          </button>
        </div>
      )}
    </Sheet>
  );
}

export function ReportDetail({
  report,
  onClose,
  onVoted,
}: {
  report: PublicReport;
  onClose: () => void;
  onVoted: () => void;
}) {
  const { t, locale } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function vote(kind: "confirm" | "dispute") {
    setBusy(true);
    try {
      await api.voteReport(report.id, kind);
      setMsg(t.voteThanks);
      onVoted();
    } catch (e) {
      setMsg(e instanceof ApiClientError && e.status === 409 ? e.message : t.voteFailed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet title={`${EMOJI[report.type]} ${reportTypeLabel(report.type, t)}`} onClose={onClose} closeLabel={t.close} testId="report-detail">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {report.verified ? <Badge tone="green">✓</Badge> : <Badge tone="amber">{t.unverified}</Badge>}
          <Badge>
            {report.confirmations} {t.confirmations}
          </Badge>
          <Badge>{formatClock(report.createdAt, locale)}</Badge>
        </div>
        {report.note && <p className="text-sm">{report.note}</p>}
        {msg ? (
          <p className="text-sm text-slate-600 dark:text-slate-300">{msg}</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => vote("confirm")}
              className="h-12 rounded-2xl bg-brand-500 font-semibold text-white disabled:opacity-40"
            >
              {t.confirm}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => vote("dispute")}
              className="h-12 rounded-2xl border border-black/10 font-semibold disabled:opacity-40 dark:border-white/15"
            >
              {t.dispute}
            </button>
          </div>
        )}
      </div>
    </Sheet>
  );
}
