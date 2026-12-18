/**
 * Cria ou atualiza um usuário do painel.
 * Uso: pnpm admin:create --email voce@exemplo.com --role admin
 * A senha é lida da variável ADMIN_PASSWORD ou digitada no terminal (não fica no histórico).
 */
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import pg from "pg";
import { hashPassword } from "../src/server/auth";

const { values } = parseArgs({ options: { email: { type: "string" }, role: { type: "string", default: "admin" } } });
if (!values.email || !["admin", "editor"].includes(values.role!)) {
  console.error("Uso: pnpm admin:create --email <email> [--role admin|editor]");
  process.exit(1);
}
let password = process.env.ADMIN_PASSWORD ?? "";
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = await rl.question("Senha (mín. 12 caracteres): ");
  rl.close();
}
if (password.length < 12) {
  console.error("Senha muito curta (mínimo 12 caracteres).");
  process.exit(1);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira" });
await client.connect();
await client.query(
  `INSERT INTO admin_users (email, password_hash, role) VALUES ($1,$2,$3)
   ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role=EXCLUDED.role, active=true`,
  [values.email.toLowerCase(), await hashPassword(password), values.role],
);
await client.end();
console.log(`Usuário ${values.email} (${values.role}) pronto.`);
