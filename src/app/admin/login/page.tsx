"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { adminErrorMessage, adminLogin } from "@/lib/admin-client";
import s from "../admin.module.css";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminLogin(email.trim(), password);
      router.push("/admin");
    } catch (err) {
      setError(adminErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={s.page}>
      <div className={s.wrap}>
        <div className={s.brand} style={{ marginBottom: 24 }}>
          <strong>Tentang Kopi · Dashboard</strong>
          <span>Masuk untuk staf</span>
        </div>
        <form className={s.card} onSubmit={submit} style={{ maxWidth: 420 }}>
          <h1>Login staf</h1>
          <label className={s.field}>
            Email
            <input
              type="email"
              value={email}
              autoComplete="username"
              required
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className={s.field}>
            Kata sandi
            <input
              type="password"
              value={password}
              autoComplete="current-password"
              required
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          <button type="submit" className={s.button} disabled={busy}>
            {busy ? "Memeriksa…" : "Masuk"}
          </button>
          <p className={s.muted}>
            Akun dibuat oleh operator lewat CLI; tidak ada pendaftaran publik.
          </p>
        </form>
      </div>
    </main>
  );
}
