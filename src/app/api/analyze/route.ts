import { NextResponse } from "next/server";
import { runAnalysis } from "@/lib/analyze";
import { Analysis } from "@/lib/schema";

export const runtime = "nodejs";
export const maxDuration = 120;

type Body = { docs: { id: string; title?: string; text: string }[]; previous?: unknown };

export async function POST(req: Request) {
  let body: Body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be JSON." }, { status: 400 });
  }
  if (!Array.isArray(body.docs) || body.docs.length === 0) {
    return NextResponse.json({ error: "Add at least one document." }, { status: 400 });
  }
  const docs = body.docs.slice(0, 20).map((d) => ({ id: String(d.id), title: d.title || "", text: String(d.text).slice(0, 20000) }));
  const prev = body.previous ? Analysis.safeParse(body.previous) : null;
  try {
    const result = await runAnalysis(docs, prev?.success ? prev.data : null);
    return NextResponse.json(result);
  } catch (e) {
    const err = e as Error & { code?: string; status?: number };
    console.error("[analyze]", err.message);
    const status = err.code === "NO_KEY" ? 503 : err.status === 401 ? 401 : 502;
    return NextResponse.json({ error: err.message, code: err.code || err.status || "ERR" }, { status });
  }
}
