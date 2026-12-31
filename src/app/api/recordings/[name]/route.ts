import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/** Benchmark recordings, published as they were written. Built once, never at runtime. */
export const dynamic = "force-static";
export const dynamicParams = false;

const folder = () => path.join(process.cwd(), "docs", "evidence", "runs");

export function generateStaticParams() {
  return readdirSync(folder())
    .filter((file) => file.endsWith(".json"))
    .map((file) => ({ name: file.slice(0, -5) }));
}

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!/^[a-z_]+-(rules|team|solo)-\d+$/.test(name)) return new Response(null, { status: 404 });
  return Response.json(JSON.parse(readFileSync(path.join(folder(), `${name}.json`), "utf8")));
}
