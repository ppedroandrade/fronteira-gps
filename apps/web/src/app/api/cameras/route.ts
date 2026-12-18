import { api, json } from "@/server/http";
import { listCameras } from "@/server/repos/misc";

export const dynamic = "force-dynamic";
export const GET = api("cameras", async () => json({ cameras: await listCameras() }));
