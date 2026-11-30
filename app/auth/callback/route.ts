import { NextResponse, type NextRequest } from "next/server";
import { appOrigin } from "@/lib/authutil";
import { supaForRequest } from "@/lib/supa";

export const dynamic = "force-dynamic";

// where Google / LINE send the person back (via Supabase): swap the one-time code for a session cookie
export async function GET(req: NextRequest) {
  const origin = appOrigin(req);
  const code = req.nextUrl.searchParams.get("code");
  if (!code || req.nextUrl.searchParams.get("error")) return NextResponse.redirect(`${origin}/login?e=oauth`);
  const { sb, apply } = supaForRequest(req);
  const { error } = await sb.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?e=oauth`);
  return apply(NextResponse.redirect(`${origin}/`));
}
