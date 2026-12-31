import { NextRequest, NextResponse } from "next/server";
import {
  contactChannelsConfig,
  isChannelEnabled,
  type ContactChannel,
} from "@/lib/contact-channels";
import {
  buildContactRedirect,
  checkContactRateLimit,
} from "@/lib/contact-channels-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SECURITY_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "private, no-store, no-cache, must-revalidate",
  "Referrer-Policy": "no-referrer",
} as const;

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ channel: string }> }
) {
  const { channel: rawChannel } = await context.params;
  const channel = rawChannel?.toLowerCase();

  if (channel !== "whatsapp" && channel !== "telegram") {
    return new NextResponse("Not Found", {
      status: 404,
      headers: SECURITY_HEADERS,
    });
  }

  if (!contactChannelsConfig.enabled || !isChannelEnabled(channel as ContactChannel)) {
    return new NextResponse("Channel unavailable", {
      status: 404,
      headers: SECURITY_HEADERS,
    });
  }

  const ip = getClientIp(request);
  if (!checkContactRateLimit(ip)) {
    return new NextResponse("Too many requests. Please try again in a moment.", {
      status: 429,
      headers: {
        ...SECURITY_HEADERS,
        "Retry-After": "60",
      },
    });
  }

  try {
    const result = await buildContactRedirect(
      channel as ContactChannel,
      request.nextUrl.searchParams
    );

    if (!result) {
      return new NextResponse("Contact channel not configured", {
        status: 503,
        headers: SECURITY_HEADERS,
      });
    }

    return NextResponse.redirect(result.destinationUrl, {
      status: 302,
      headers: SECURITY_HEADERS,
    });
  } catch (error) {
    console.error("[contact redirect] failed:", error);
    return NextResponse.redirect(new URL("/support", request.url), {
      status: 302,
      headers: SECURITY_HEADERS,
    });
  }
}
