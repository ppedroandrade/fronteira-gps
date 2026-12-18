import { cookies, headers } from "next/headers";
import { FronteiraApp } from "@/components/map/FronteiraApp";
import { detectLocale, type Locale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Home() {
  // Mesmo critério do layout (cookie > Accept-Language), evitando divergência na hidratação.
  const c = (await cookies()).get("fgps-locale")?.value;
  const locale: Locale = c === "es" || c === "pt" ? c : detectLocale((await headers()).get("accept-language"));
  return <FronteiraApp initialLocale={locale} />;
}
