"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { AdminSession } from "@/lib/api-types";
import {
  adminErrorMessage,
  adminLogout,
  adminSession,
} from "@/lib/admin-client";
import s from "./admin.module.css";

const links = [
  { href: "/admin", label: "Reservasi" },
  { href: "/admin/reviews", label: "Telaah bayar" },
  { href: "/admin/blocks", label: "Blokir jadwal" },
  { href: "/admin/emails", label: "Email gagal" },
  { href: "/admin/pesanan", label: "Pesanan meja" },
  { href: "/admin/meja", label: "Meja & QR" },
];

export function AdminShell({
  title,
  wide,
  children,
}: {
  title: string;
  /** Layar kasir butuh tempat untuk tiga lajur. */
  wide?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    adminSession()
      .then((fresh) => {
        if (!cancelled) {
          setSession(fresh);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(adminErrorMessage(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <main className={s.page}>
        <div className={s.wrap}>
          <p className={s.muted}>Memuat sesi staf…</p>
        </div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className={s.page}>
        <div className={s.wrap}>
          <div className={s.card}>
            <h1>Perlu login</h1>
            <p className={s.error}>{error}</p>
            <Link className={s.button} href="/admin/login">
              Ke halaman login
            </Link>
          </div>
        </div>
      </main>
    );
  }

  async function signOut() {
    try {
      await adminLogout();
    } catch {}
    router.push("/admin/login");
  }

  return (
    <main className={s.page} data-bare-page="">
      <div className={wide ? `${s.wrap} ${s.wide}` : s.wrap}>
        <header className={s.top}>
          <div className={s.brand}>
            <strong>Tentang Kopi · Dashboard</strong>
            <span>Reservasi dan pesanan meja</span>
          </div>
          <nav className={s.nav}>
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={pathname === link.href ? "page" : undefined}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className={s.user}>
            <span>{session.email}</span>
            <button type="button" className={s.ghost} onClick={signOut}>
              Keluar
            </button>
          </div>
        </header>
        <div className={s.main}>
          <h1>{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
