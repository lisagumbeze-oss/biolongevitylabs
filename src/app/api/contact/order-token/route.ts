import { NextRequest, NextResponse } from "next/server";
import { checkContactRateLimit, signOrderToken } from "@/lib/contact-channels-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
} as const;

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (!checkContactRateLimit(ip)) {
    return NextResponse.json(
      { error: "Rate limit exceeded" },
      { status: 429, headers: HEADERS }
    );
  }

  const rawId = request.nextUrl.searchParams.get("id")?.trim() || "";
  const cleanId = rawId.replace(/^#/, "");

  // Accept valid order identifier patterns only (e.g. ORD-123456, UUID, alphanumeric)
  if (!cleanId || cleanId.length < 4 || cleanId.length > 64 || !/^[A-Za-z0-9_-]+$/.test(cleanId)) {
    return NextResponse.json(
      { error: "Invalid order reference" },
      { status: 400, headers: HEADERS }
    );
  }

  const token = signOrderToken(cleanId);
  return NextResponse.json({ token }, { status: 200, headers: HEADERS });
}
