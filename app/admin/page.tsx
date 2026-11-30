"use client";
import { ChevronLeft } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BgDeco } from "@/components/Cute";

interface U {
  id: string;
  email: string;
  name: string;
  status: "active" | "suspended";
  role: "admin" | "user";
  createdAt: string;
  lastLogin: string;
  txCount?: number;
}

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
// made-up addresses (user-name accounts) show just the user name
const shownId = (email: string) => (email.endsWith(".local") || /^[0-9a-f]{8}@/.test(email) ? (/^[0-9a-f]{8}@/.test(email) ? "บัญชี LINE (ไม่มีอีเมล)" : email.split("@")[0]) : email);

const STATUS = { active: "ใช้งานอยู่", suspended: "ระงับ" } as const;
const when = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "–" : d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit" });
};

export default function Admin() {
  const [users, setUsers] = useState<U[] | null>(null);
  const [me, setMe] = useState("");
  const [err, setErr] = useState("");
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState("");
  const [nu, setNu] = useState({ username: "", name: "", password: "" });
  const [made, setMade] = useState("");
  const [filter, setFilter] = useState<"all" | U["status"]>("all");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.status === 401) return location.replace("/login");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error || "โหลดไม่สำเร็จ");
      if (res.status === 403) setDenied(true);
      setUsers([]);
      return;
    }
    setUsers(data.users);
    setMe(data.me);
  }, []);

  useEffect(() => { load(); }, [load]);

  async function act(u: U, body: Record<string, unknown>, method = "PATCH") {
    setBusy(u.id);
    setErr("");
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "PATCH" ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "ทำรายการไม่สำเร็จ");
      await load();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMade("");
    const username = nu.username.trim().toLowerCase();
    if (!USERNAME.test(username)) return setErr("ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3–30 ตัว");
    if (!/^\d{6}$/.test(nu.password)) return setErr("รหัสผ่านต้องเป็นตัวเลข 6 หลัก");
    setBusy("new");
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, name: nu.name.trim(), password: nu.password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "สร้างบัญชีไม่สำเร็จ");
      setMade(`สร้างบัญชี “${username}” แล้ว — บอกชื่อผู้ใช้และรหัสนี้ให้เจ้าของบัญชีได้เลย (เปลี่ยนรหัสเองได้ที่ ตั้งค่า)`);
      setNu({ username: "", name: "", password: "" });
      await load();
    } catch (e2) {
      setErr((e2 as Error).message);
    } finally {
      setBusy("");
    }
  }

  const counts = useMemo(() => {
    const c = { all: 0, active: 0, suspended: 0 };
    (users || []).forEach((u) => { c.all++; c[u.status]++; });
    return c;
  }, [users]);
  const shown = (users || [])
    .filter((u) => filter === "all" || u.status === filter)
    .sort((a, b) => shownId(a.email).localeCompare(shownId(b.email)));

  return (
    <>
      <BgDeco />
      <main className="wrap">
        <a href="/" className="link-btn"><ChevronLeft size={16} /> กลับหน้าหลัก</a>
        <h2>👑 จัดการผู้ใช้</h2>
        {!denied && <div className="chips">
          {(["all", "active", "suspended"] as const).map((k) => (
            <button key={k} className={`chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>
              {k === "all" ? "ทั้งหมด" : STATUS[k]} {counts[k]}
            </button>
          ))}
        </div>}
        {err && <p className="err" role="alert">{err}</p>}
        {made && <p className="ok" role="status">{made}</p>}
        {!denied && (
        <section className="panel glass">
          <h3>➕ สร้างบัญชีให้ผู้ใช้</h3>
          <form onSubmit={create} className="new-user">
            <input className="in" aria-label="ชื่อผู้ใช้" placeholder="ชื่อผู้ใช้ (a-z 0-9)" autoCapitalize="none" autoCorrect="off" value={nu.username} onChange={(e) => setNu({ ...nu, username: e.target.value.replace(/[^A-Za-z0-9._-]/g, "") })} />
            <input className="in" aria-label="ชื่อที่ใช้แสดง" placeholder="ชื่อที่ใช้แสดง (ไม่ใส่ก็ได้)" value={nu.name} maxLength={60} onChange={(e) => setNu({ ...nu, name: e.target.value })} />
            <input className="in" type="password" inputMode="numeric" autoComplete="new-password" aria-label="รหัสผ่าน 6 หลัก" placeholder="รหัสผ่าน (ตัวเลข 6 หลัก)" maxLength={6} value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value.replace(/\D/g, "").slice(0, 6) })} />
            <button className="btn" disabled={busy === "new"}>{busy === "new" ? "กำลังสร้าง…" : "สร้างบัญชี"}</button>
          </form>
        </section>
        )}
        {!denied && (
        <section className="panel glass">
          {users === null && <p className="hint">กำลังโหลด…</p>}
          {users && shown.length === 0 && <p className="hint">ไม่มีผู้ใช้ในกลุ่มนี้</p>}
          {shown.map((u) => {
            const self = u.id === me;
            const b = busy === u.id;
            return (
              <div className="user-row" key={u.id} data-email={u.email}>
                <div className="who">
                  <b>{u.name || "(ไม่มีชื่อ)"} {self && "· คุณ"}</b>
                  <span>
                    {u.role === "admin" && <span className="badge admin">ผู้ดูแล</span>}{" "}
                    <span className={`badge ${u.status}`}>{STATUS[u.status]}</span>
                  </span>
                </div>
                <small>{shownId(u.email)}</small>
                <small>สมัคร {when(u.createdAt)} · เข้าล่าสุด {u.lastLogin ? when(u.lastLogin) : "–"} · {u.txCount ?? 0} รายการ</small>
                {!self && (
                  <div className="acts">
                    {u.status !== "active" && (
                      <button className="chip on" disabled={b} onClick={() => act(u, { status: "active" })}>
                        เปิดใช้งานอีกครั้ง
                      </button>
                    )}
                    {u.status === "active" && (
                      <button className="chip" disabled={b} onClick={() => confirm(`ระงับการใช้งานของ ${shownId(u.email)}?`) && act(u, { status: "suspended" })}>ระงับ</button>
                    )}
                    {u.status === "active" && (
                      <button className="chip" disabled={b} onClick={() => act(u, { role: u.role === "admin" ? "user" : "admin" })}>
                        {u.role === "admin" ? "ถอดสิทธิ์ผู้ดูแล" : "ตั้งเป็นผู้ดูแล"}
                      </button>
                    )}
                    <button
                      className="chip"
                      disabled={b}
                      onClick={() => {
                        const p = prompt(`ตั้งรหัสผ่านใหม่ (ตัวเลข 6 หลัก) ให้ ${shownId(u.email)}`) || "";
                        if (!p) return;
                        if (!/^\d{6}$/.test(p)) return setErr("รหัสผ่านต้องเป็นตัวเลข 6 หลัก");
                        act(u, { password: p });
                      }}
                    >
                      ตั้งรหัสผ่านใหม่
                    </button>
                    <button
                      className="chip danger-text"
                      disabled={b}
                      onClick={() =>
                        confirm(`ลบบัญชี ${shownId(u.email)} พร้อมรายการทั้งหมด ${u.txCount ?? 0} รายการ และรูปสลิป?\nลบแล้วกู้คืนรายการไม่ได้ (รูปสลิปอยู่ในถังขยะ Drive 30 วัน)\n(ถ้าตั้ง SUPABASE_SERVICE_ROLE_KEY ไว้ ระบบจะลบการเข้าสู่ระบบด้วย)`) &&
                        act(u, {}, "DELETE")
                      }
                    >
                      ลบบัญชี
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
        )}
        <p className="hint">สร้างบัญชีด้วยชื่อผู้ใช้ได้ที่นี่ หรือให้เพื่อนเข้าด้วย Google / LINE ได้เลย ไม่ต้องรออนุมัติ — ที่นี่ใช้ระงับ/ลบเมื่อจำเป็น · ข้อมูลทั้งหมดอยู่ใน Google Sheet และ Drive ของคุณ — <a href="/setup">สถานะการเชื่อมต่อ</a></p>
      </main>
    </>
  );
}
