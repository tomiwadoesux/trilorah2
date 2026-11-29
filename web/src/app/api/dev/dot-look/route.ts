import { writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { dotLookFile, sanitizeDotLook } from "../../../../../../src/design/screens/dotLook";

// Development only: the dots lab's Save button writes the website's dot look into
// src/components/dots/website-dot-look.ts (the desktop app keeps its own look).
// Same-origin requests only, and the body is reduced to known, in-range values.
export async function POST(request: Request) {
  if (process.env.NODE_ENV !== "development") {
    return new NextResponse(null, { status: 404 });
  }
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (body === null || typeof body !== "object") {
    return NextResponse.json({ error: "expected a JSON look" }, { status: 400 });
  }
  const file = path.join(process.cwd(), "src/components/dots/website-dot-look.ts");
  await writeFile(file, dotLookFile(sanitizeDotLook(body)));
  return NextResponse.json({ ok: true });
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
