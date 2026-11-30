import { NextResponse, type NextRequest } from "next/server";
import { appOrigin, enabledProviders, OAUTH_PROVIDERS, type OAuthName } from "@/lib/authutil";
import { supaForRequest } from "@/lib/supa";

export const dynamic = "force-dynamic";

// "Sign in with Google / LINE": starts the Supabase OAuth (PKCE) flow on the server — the code verifier is kept in a cookie —
// and sends the browser to the provider. The provider comes back to /auth/callback.
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const name = (req.nextUrl.searchParams.get("provider") || "") as OAuthName;
  if (!(name in OAUTH_PROVIDERS) || !enabledProviders().includes(name)) return NextResponse.redirect(`${origin}/login?e=provider`);
  try {
    const { sb, apply } = supaForRequest(req);
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: OAUTH_PROVIDERS[name] as "google",
      options: { redirectTo: `${origin}/auth/callback`, skipBrowserRedirect: true },
    });
    if (error || !data?.url) return NextResponse.redirect(`${origin}/login?e=oauth`);
    return apply(NextResponse.redirect(data.url));
  } catch {
    return NextResponse.redirect(`${origin}/login?e=oauth`);
  }
}
