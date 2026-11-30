// the login "password" is a 6-digit PIN (typed on the keypad); Supabase's minimum length is 6
export const PIN_LEN = 6;
export const PIN_MSG = "รหัสผ่านต้องเป็นตัวเลข 6 หลัก";
export const validPassword = (p: unknown): p is string => typeof p === "string" && /^\d{6}$/.test(p);

/** where e-mail links should point: the address the visitor used (works for custom domains and previews) */
export function appOrigin(req: Request): string {
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || u.host;
  const proto = req.headers.get("x-forwarded-proto") || u.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** only same-site relative paths are allowed as a post-login destination */
export const safeNext = (n: string | null) => (n && /^\/[A-Za-z0-9/_-]*$/.test(n) && !n.startsWith("//") ? n : "/");

// ---- sign-in methods -------------------------------------------------------------------------------------------
// Accounts made by the admin use a user name; Supabase still wants an e-mail, so we give it a made-up address on a
// domain that never receives mail (nothing is ever sent to it). LINE accounts without an e-mail get one the same way.
export const userDomain = () => (process.env.USERNAME_DOMAIN || "paotang.local").trim().toLowerCase();
export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
export const usernameToEmail = (u: string) => `${u}@${userDomain()}`;
export const isSynthetic = (email: string) => email.toLowerCase().endsWith("@" + userDomain());
/** what to show the person: the user name for made-up addresses, the real e-mail otherwise ("" for a no-e-mail account) */
export const loginLabel = (email: string) => (isSynthetic(email) ? (/^[0-9a-f]{8}@/.test(email) ? "" : email.split("@")[0]) : email);
/** the login box accepts an e-mail or a user name; returns the e-mail Supabase knows (or "" if it is neither) */
export function loginEmail(input: unknown): string {
  const v = String(input || "").trim().toLowerCase().slice(0, 120);
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : "";
  return USERNAME_RE.test(v) ? usernameToEmail(v) : "";
}
export const OAUTH_PROVIDERS = { google: "google", line: "custom:line" } as const;
export type OAuthName = keyof typeof OAUTH_PROVIDERS;
/** which social buttons to show: AUTH_PROVIDERS="google,line" (set once the provider is switched on in Supabase) */
export const enabledProviders = (): OAuthName[] =>
  (process.env.AUTH_PROVIDERS || "").toLowerCase().split(/[\s,]+/).filter((p): p is OAuthName => p in OAUTH_PROVIDERS);
/** self-service e-mail sign-up and "forgot password" — turn off with EMAIL_SIGNUP=off (the admin then creates accounts) */
export const emailSignupOn = () => (process.env.EMAIL_SIGNUP || "").toLowerCase() !== "off";
