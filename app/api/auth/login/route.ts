import { NextResponse } from "next/server";
import { loginEmail } from "@/lib/authutil";
import { supaForRequest } from "@/lib/supa";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    // the box takes an e-mail or a user name (accounts made by the admin)
    const email = loginEmail(body?.email);
    const password = typeof body?.password === "string" ? body.password.slice(0, 200) : "";
    if (!email || !password) return NextResponse.json({ error: "กรุณาใส่อีเมลหรือชื่อผู้ใช้ และรหัสผ่าน" }, { status: 400 });
    const { sb, apply } = supaForRequest(req);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) {
      const msg = /email not confirmed/i.test(error.message)
        ? "ยังไม่ได้ยืนยันอีเมล — เปิดอีเมลที่เราส่งให้แล้วกดลิงก์ยืนยันก่อน"
        : /rate limit|too many/i.test(error.message)
          ? "ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่"
          : "อีเมล/ชื่อผู้ใช้ หรือรหัสผ่านไม่ถูกต้อง";
      return NextResponse.json({ error: msg, unconfirmed: /email not confirmed/i.test(error.message) }, { status: error.status === 429 ? 429 : 401 });
    }
    return apply(NextResponse.json({ ok: true }));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
