import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { detectLocale, type Locale } from "@/lib/i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fronteira GPS — Ponte da Amizade",
  description: "Rotas legais e transparentes entre Ciudad del Este e Foz do Iguaçu pela Ponte da Amizade.",
  applicationName: "Fronteira GPS",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
};

// Aplica o tema antes da pintura para evitar flash.
const themeScript = `try{var t=localStorage.getItem('fgps-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');if(t==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = (await cookies()).get("fgps-locale")?.value;
  const locale: Locale = c === "es" || c === "pt" ? c : detectLocale((await headers()).get("accept-language"));
  return (
    <html lang={locale === "es" ? "es-PY" : "pt-BR"} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body data-locale={locale}>{children}</body>
    </html>
  );
}
