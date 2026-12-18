import type { Metadata } from "next";
import { LoginForm } from "@/components/admin/LoginForm";

export const metadata: Metadata = { title: "Entrar — Painel Fronteira GPS", robots: { index: false } };

export default function LoginPage() {
  return <LoginForm />;
}
