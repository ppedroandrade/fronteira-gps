import pino from "pino";

/** Logs estruturados em JSON (stdout). Nunca logar senhas, tokens ou localização precisa de usuários. */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "fronteira-web" },
  redact: {
    paths: ["password", "*.password", "headers.cookie", "headers.authorization", "token", "*.token"],
    censor: "[redacted]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
