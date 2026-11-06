import { NextResponse } from "next/server";
import { loadSet } from "@/lib/docs";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const set = new URL(req.url).searchParams.get("set") || "main";
  return NextResponse.json({ docs: loadSet(set) });
}
