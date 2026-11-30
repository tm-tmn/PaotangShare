import { NextResponse } from "next/server";
import { PIN_MSG, USERNAME_RE, usernameToEmail, validPassword } from "@/lib/authutil";
import { requireAdmin } from "@/lib/session";
import { createUser, listUsers, StoreError } from "@/lib/store";
import { adminCreateAuthUser, deleteAuthUser } from "@/lib/supa";
import { fail } from "@/lib/txform";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const me = await requireAdmin(req);
    return NextResponse.json({ users: await listUsers(), me: me.id });
  } catch (e) {
    return fail(e);
  }
}

// the admin creates a login with a user name + 6-digit password; no e-mail is involved
export async function POST(req: Request) {
  try {
    await requireAdmin(req);
    const body = await req.json().catch(() => ({}));
    const username = String(body?.username || "").trim().toLowerCase();
    const name = String(body?.name || "").trim().slice(0, 60) || username;
    if (!USERNAME_RE.test(username)) throw new StoreError("ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3–30 ตัว และขึ้นต้นด้วยตัวอักษรหรือตัวเลข", 400);
    if (!validPassword(body?.password)) throw new StoreError(PIN_MSG, 400);
    const email = usernameToEmail(username);
    let id: string;
    try {
      id = await adminCreateAuthUser(email, body.password, name);
    } catch (e) {
      throw new StoreError((e as Error).message, /ถูกใช้แล้ว/.test((e as Error).message) ? 409 : 400);
    }
    try {
      const user = await createUser({ id, email, name, status: "active", role: body?.role === "admin" ? "admin" : "user" });
      return NextResponse.json({ user });
    } catch (e) {
      await deleteAuthUser(id).catch(() => false); // do not leave a login without its Sheet row
      throw e;
    }
  } catch (e) {
    return fail(e);
  }
}
