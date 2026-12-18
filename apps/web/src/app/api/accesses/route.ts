import { env } from "@/server/env";
import { api, json } from "@/server/http";
import { listAccesses } from "@/server/repos/accesses";

export const dynamic = "force-dynamic";

export const GET = api("accesses.public", async () => {
  const showPending = env().SHOW_UNVALIDATED_ACCESSES;
  const list = (await listAccesses()).filter(
    (a) => a.status === "validated" || (showPending && a.status === "pending_validation"),
  );
  return json({ accesses: list });
});
