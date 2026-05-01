import { NextResponse } from "next/server";

// Auth is enforced client-side by AuthGuard (which sends the cookie via
// fetch with credentials: 'include'). A server-side proxy here cannot read
// the auth cookie because frontend and backend live on different Railway
// subdomains, so the browser never sends backend's cookie to this origin.
export function proxy() {
  return NextResponse.next();
}

export const config = { matcher: [] };
