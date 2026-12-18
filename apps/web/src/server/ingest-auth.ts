import { hashApiKey } from "./auth";
import { ApiError } from "./http";
import { findDataSourceByKeyHash } from "./repos/misc";

/** Autentica uma fonte de dados por `Authorization: Bearer <chave>`. */
export async function requireDataSource(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const source = key ? await findDataSourceByKeyHash(hashApiKey(key)) : null;
  if (!source) throw new ApiError(401, "unauthorized", "Fonte de dados não autorizada");
  return source;
}
