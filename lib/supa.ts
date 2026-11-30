// Supabase Auth only: accounts, e-mail verification, password login & reset. All app data stays in Google Sheet/Drive.
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextResponse } from "next/server";

export const supaEnv = () => ({
  url: (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""),
  key: process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "",
});

export const supaConfigured = () => {
  const { url, key } = supaEnv();
  return !!(url && key);
};

export type CookieItem = { name: string; value: string; options?: Record<string, unknown> };

export function parseCookieHeader(header: string): { name: string; value: string }[] {
  return header
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const i = p.indexOf("=");
      const raw = i < 0 ? "" : p.slice(i + 1);
      let value = raw;
      try { value = decodeURIComponent(raw); } catch { /* keep raw */ }
      return { name: i < 0 ? p : p.slice(0, i), value };
    });
}

/** A Supabase client bound to this request's cookies; `apply(res)` copies any refreshed/cleared auth cookies onto the response. */
export function supaForRequest(req: Request) {
  const { url, key } = supaEnv();
  if (!url || !key) throw new SupaConfigError();
  const pending: CookieItem[] = [];
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => parseCookieHeader(req.headers.get("cookie") || ""),
      setAll: (list: CookieItem[]) => { pending.push(...list); },
    },
  }) as unknown as SupabaseClient;
  const apply = <T extends NextResponse>(res: T): T => {
    for (const c of pending) res.cookies.set(c.name, c.value, c.options as never);
    return res;
  };
  return { sb, apply };
}

export class SupaConfigError extends Error {
  constructor() {
    super("ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_ANON_KEY ใน Vercel");
  }
}

export interface Claims {
  uid: string;
  email: string;
  name: string;
  /** true when the account has an e-mail/password identity (false for Google/LINE-only accounts) */
  hasPassword: boolean;
}

export async function claimsOf(sb: SupabaseClient): Promise<Claims | null> {
  const { data, error } = await sb.auth.getClaims();
  const c = data?.claims as
    | { sub?: string; email?: string; user_metadata?: { name?: string; full_name?: string; preferred_username?: string }; app_metadata?: { provider?: string; providers?: string[] } }
    | undefined;
  if (error || !c?.sub) return null;
  const m = c.user_metadata || {};
  const providers = c.app_metadata?.providers || (c.app_metadata?.provider ? [c.app_metadata.provider] : ["email"]);
  return {
    uid: c.sub,
    email: String(c.email || "").toLowerCase(),
    name: String(m.name || m.full_name || m.preferred_username || ""),
    hasPassword: providers.includes("email"),
  };
}

/** optional: remove the Supabase login too when the admin deletes an account (needs SUPABASE_SERVICE_ROLE_KEY) */
export async function deleteAuthUser(id: string): Promise<boolean> {
  const { url } = supaEnv();
  const sr = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !sr) return false;
  const res = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { apikey: sr, Authorization: `Bearer ${sr}` },
  });
  return res.ok;
}

/** for server components (pages): the signed-in user from next/headers cookies, or null */
export async function claimsFromCookies(): Promise<Claims | null> {
  const { cookies } = await import("next/headers");
  const { url, key } = supaEnv();
  if (!url || !key) return null;
  const jar = await cookies();
  const sb = createServerClient(url, key, { cookies: { getAll: () => jar.getAll(), setAll: () => {} } }) as unknown as SupabaseClient;
  return claimsOf(sb);
}

/** what the Supabase project says about its sign-up settings (public endpoint) */
export async function authSettings(): Promise<{ ok: boolean; confirmEmail?: boolean; signupOpen?: boolean; error?: string }> {
  const { url, key } = supaEnv();
  if (!url || !key) return { ok: false, error: "ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_ANON_KEY" };
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store" });
    if (!res.ok) return { ok: false, error: `Supabase ตอบ ${res.status} — ตรวจ SUPABASE_URL / SUPABASE_ANON_KEY` };
    const d = (await res.json()) as { mailer_autoconfirm?: boolean; disable_signup?: boolean };
    return { ok: true, confirmEmail: !d.mailer_autoconfirm, signupOpen: !d.disable_signup };
  } catch (e) {
    return { ok: false, error: "เชื่อมต่อ Supabase ไม่ได้: " + (e as Error).message };
  }
}

const adminHeaders = (sr: string) => ({ apikey: sr, Authorization: `Bearer ${sr}`, "Content-Type": "application/json" });
const needKey = () => {
  const { url } = supaEnv();
  const sr = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !sr) throw new Error("ต้องใส่ SUPABASE_SERVICE_ROLE_KEY ใน Vercel ก่อน (Supabase → Project Settings → API Keys → secret key)");
  return { url, sr };
};

/** admin creates a login that is already confirmed (no e-mail is sent); returns the new Supabase user id */
export async function adminCreateAuthUser(email: string, password: string, name: string): Promise<string> {
  const { url, sr } = needKey();
  const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: "POST",
    headers: adminHeaders(sr),
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } }),
  });
  const d = (await res.json().catch(() => ({}))) as { id?: string; msg?: string; message?: string; error_description?: string };
  if (!res.ok || !d.id) {
    const m = d.msg || d.message || d.error_description || String(res.status);
    if (/already|registered|exists/i.test(m)) throw new Error("ชื่อผู้ใช้นี้ถูกใช้แล้ว");
    throw new Error("สร้างบัญชีไม่สำเร็จ: " + m);
  }
  return d.id;
}

/** admin sets a new password (6-digit PIN) for any account */
export async function adminSetPassword(id: string, password: string): Promise<void> {
  const { url, sr } = needKey();
  const res = await fetch(`${url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: adminHeaders(sr),
    body: JSON.stringify({ password }),
  });
  if (!res.ok) {
    const d = (await res.json().catch(() => ({}))) as { msg?: string; message?: string };
    throw new Error("ตั้งรหัสไม่สำเร็จ: " + (d.msg || d.message || res.status));
  }
}
