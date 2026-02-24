import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

export async function middleware(request: NextRequest) {
  const token = await getToken({ req: request });
  if (!token) return NextResponse.next();

  // Redirect new users to welcome page
  if (request.nextUrl.pathname.startsWith("/app") && !request.nextUrl.pathname.startsWith("/app/welcome")) {
    // Check onboarding status (we'll do this in the page component for now)
    // Middleware can't easily access Prisma, so we handle redirects in layout/page
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*"],
};
