import { NextRequest, NextResponse } from "next/server";

// ─── Public routes (no auth required, ever) ───────────────────────────────────
// Everything NOT listed here is protected by default.
// Add a route here only if it should be visible without signing in.
const PUBLIC_ROUTES = [
  "/",            // Sign-in / Sign-up landing page
  "/docs",        // Public documentation
  "/onboarding",  // Post-registration flow (no auth cookie set yet after sign-up)
  "/auth/reset-password", // Password reset page
  "/dashboard/admin", // Admin panel — gates access on its own (admin login form)
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes (and all their sub-paths) through immediately
  const isPublic = PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(route + "/"));
  if (isPublic) {
    return NextResponse.next();
  }

  const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const token = request.cookies.get("access_token")?.value;

  try {
    // Forward the cookie to the backend to validate (or trigger the debug bypass)
    const res = await fetch(`${backendUrl}/auth/me`, {
      method: "GET",
      headers: token ? { Cookie: `access_token=${token}` } : {},
      cache: "no-store",
    });

    if (res.ok) {
      return NextResponse.next(); // Authenticated (real user or debug bypass) → allow
    }
  } catch {
    // Backend unreachable — fail closed (block access to be safe)
  }

  // Not authenticated → redirect to sign-in page
  const response = NextResponse.redirect(new URL("/", request.url));
  // Also clear any stale/invalid cookie
  if (token) response.cookies.delete("access_token");
  return response;
}

export const config = {
  matcher: [
    /*
     * Match ALL routes EXCEPT:
     * - _next/static  (Next.js static files)
     * - _next/image   (Next.js image optimization)
     * - favicon.ico   (browser icon)
     * - Public file extensions (images, fonts, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2|ttf|otf)$).*)",
  ],
};
