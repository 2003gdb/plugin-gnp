import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: pages still verify the session themselves.
export function proxy(req: NextRequest) {
  if (!req.cookies.get("crm_session")?.value) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|login|registro|simulador|favicon.ico|.*\\.(?:png|svg|ico|html|js|css)$).*)"],
};
