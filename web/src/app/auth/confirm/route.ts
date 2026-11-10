// Landing for the link in Supabase's "Confirm signup" email. Signs the agent in and opens onboarding.
// Accepts both link styles:
//  - ?token_hash=...&type=email  (custom email template; works when the email is opened on another device)
//  - ?code=...                   (default template, PKCE; only works in the browser that signed up)
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink", "recovery", "email_change"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  // Only same-site paths, so the link cannot bounce agents to another website.
  const nextParam = searchParams.get("next") ?? "/bienvenida";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/bienvenida";

  const supabase = await createClient();
  let error: unknown = null;
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else {
    error = new Error("link sin token");
  }

  const url = request.nextUrl.clone();
  url.search = "";
  if (error) {
    console.error("auth/confirm", error);
    url.pathname = "/entrar";
    url.searchParams.set("aviso", "link");
  } else {
    url.pathname = next;
  }
  return NextResponse.redirect(url);
}
