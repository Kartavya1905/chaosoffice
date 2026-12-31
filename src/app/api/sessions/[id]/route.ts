import { getStore } from "@/lib/state";
import { isSessionId } from "@/lib/state/store";
import { parseEnv } from "@/lib/validation/env";

export const dynamic = "force-dynamic";

/** Returns one saved simulation. The random id is what grants access. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => Response.json({ error: "No such simulation." }, { status: 404 });
  if (!isSessionId(id)) return notFound();
  const parsed = parseEnv(process.env);
  if (!parsed.ok) return Response.json({ error: "The server is not configured correctly." }, { status: 503 });
  try {
    const session = await getStore(parsed.env).load(id);
    return session
      ? Response.json(session, { headers: { "Cache-Control": "no-store" } })
      : notFound();
  } catch (error) {
    console.error("Could not load a session", error);
    return Response.json({ error: "The simulation could not be loaded." }, { status: 503 });
  }
}
