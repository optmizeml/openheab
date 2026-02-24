import { NextResponse } from "next/server";

/**
 * Legacy POST /api/browser/connect is deprecated.
 * Use POST /api/browser/connect/start then POST /api/browser/connect/complete
 * with the real browser connect flow (see /app/browser/connect).
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const domain = url.searchParams.get("domain");
  const query = domain ? `?domain=${encodeURIComponent(domain)}` : "";
  return NextResponse.redirect(new URL(`/app/browser/connect${query}`, request.url), { status: 302 });
}
