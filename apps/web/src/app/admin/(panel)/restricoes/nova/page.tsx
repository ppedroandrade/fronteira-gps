import { RestrictionEditor, type ReportPrefill } from "@/components/admin/RestrictionEditor";

export default async function NewRestrictionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));
  const report = one("report");
  const lon = Number(one("lon"));
  const lat = Number(one("lat"));
  const uuidOk = report && /^[0-9a-f-]{36}$/i.test(report);
  const fromReport: ReportPrefill | undefined =
    uuidOk && Number.isFinite(lon) && Number.isFinite(lat)
      ? { reportId: report!, location: [lon, lat], reportType: one("type") ?? null }
      : undefined;
  return <RestrictionEditor fromReport={fromReport} />;
}
