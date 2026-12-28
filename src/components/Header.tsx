"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CaretDownIcon, ListIcon, XIcon } from "@phosphor-icons/react";
import { whatsappContactHref } from "@/content/contact";

const links = [
  { href: "/#beranda", label: "Beranda" },
  { href: "/#produk-tren", label: "Produk" },
  { href: "/#kemitraan", label: "Kemitraan" },
  { href: "/#tentang-kopi", label: "Tentang Kopi" },
  { href: "/menu", label: "Menu" },
  { href: "/#lokasi", label: "Lokasi" },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [surface, setSurface] = useState<"dark" | "light" | "coffee">("dark");
  const [pill, setPill] = useState(false);
  const [hidden, setHidden] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  // Pill setelah 40px. Navbar baru sembunyi setelah pengguna terus turun
  // sejauh HIDE_AFTER sejak terakhir berganti arah (dan sudah lewat satu
  // layar penuh), lalu muncul lagi setelah naik sejauh SHOW_AFTER.
  useEffect(() => {
    const HIDE_AFTER = 360;
    const SHOW_AFTER = 24;
    let last = Math.max(0, window.scrollY);
    let anchor = last;
    let down = true;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      setPill(y > 40);
      const goingDown = y > last;
      if (y !== last && goingDown !== down) {
        down = goingDown;
        anchor = last;
      }
      last = y;
      if (y <= window.innerHeight) setHidden(false);
      else if (down && y - anchor > HIDE_AFTER) setHidden(true);
      else if (!down && anchor - y > SHOW_AFTER) setHidden(false);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  useEffect(() => {
    const surfaces = Array.from(
      document.querySelectorAll<HTMLElement>("[data-nav-surface]"),
    );
    const update = () => {
      const y = window.innerWidth > 900 ? 42 : 38;
      const activeSurface = surfaces.find((section) => {
        const rect = section.getBoundingClientRect();
        return rect.top <= y && rect.bottom > y;
      });
      setSurface(
        activeSurface?.dataset.navSurface === "light"
          ? "light"
          : activeSurface?.dataset.navSurface === "coffee"
            ? "coffee"
            : "dark",
      );
    };
    let observer: IntersectionObserver;
    let frame = 0;
    const observe = () => {
      observer?.disconnect();
      const y = window.innerWidth > 900 ? 42 : 38;
      observer = new IntersectionObserver(update, {
        rootMargin: `-${y - 1}px 0px -${Math.max(0, window.innerHeight - y - 1)}px 0px`,
      });
      surfaces.forEach((section) => observer.observe(section));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    observe();
    window.addEventListener("resize", observe);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", observe);
    };
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    // Halaman di belakang drawer tidak ikut tergulir.
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const standardLinks = links.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      aria-current={path === link.href ? "page" : undefined}
      onClick={() => setOpen(false)}
    >
      {link.label}
    </Link>
  ));
  const trenNavigation = (
    <div className="nav-dropdown">
      <Link
        href="/#tren"
        className="nav-dropdown-trigger"
        aria-current={path === "/#tren" ? "page" : undefined}
        onClick={() => setOpen(false)}
      >
        TREN <CaretDownIcon size={14} aria-hidden="true" />
      </Link>
      <div className="nav-dropdown-menu">
        <Link href="/#produk-tren" onClick={() => setOpen(false)}>
          Produk
        </Link>
        <Link href="/#kemitraan" onClick={() => setOpen(false)}>
          Kemitraan
        </Link>
        <Link href="/galeri" onClick={() => setOpen(false)}>
          Galeri
        </Link>
        <Link href="/meeting-room" onClick={() => setOpen(false)}>
          Meeting Room
        </Link>
        <Link href="/meeting-room/reservasi" onClick={() => setOpen(false)}>
          Reservasi
        </Link>
      </div>
    </div>
  );
  const coffeeNavigation = (
    <div className="nav-dropdown">
      <Link
        href="/#tentang-kopi"
        className="nav-dropdown-trigger"
        onClick={() => setOpen(false)}
      >
        Tentang Kopi <CaretDownIcon size={14} aria-hidden="true" />
      </Link>
      <div className="nav-dropdown-menu">
        <Link
          href="/galeri-kopi"
          aria-current={path === "/galeri-kopi" ? "page" : undefined}
          onClick={() => setOpen(false)}
        >
          Galeri
        </Link>
        <Link href="/menu" onClick={() => setOpen(false)}>
          Menu
        </Link>
      </div>
    </div>
  );
  const contactHref = whatsappContactHref();
  return (
    <header
      className="site-header"
      data-ink={surface === "light" && !open && !pill ? "dark" : "light"}
      data-surface={surface}
      data-pill={pill && !open}
      data-hidden={hidden && !open}
      data-open={open}
    >
      <div className="header-grid">
        <Link
          href="/#beranda"
          className="brand-lockup"
          aria-label="Tentang Kopi by TREN, ke beranda"
          onClick={() => setOpen(false)}
        >
          <span className="brand-pin">
            <Image
              src="/images/hero/logo-badge.webp"
              alt=""
              width={96}
              height={96}
            />
            <span className="brand-text" aria-hidden="true">
              <strong>Tentang Kopi by TREN</strong>
            </span>
          </span>
        </Link>
        <div className="nav-panel">
          <nav className="desktop-nav" aria-label="Navigasi utama">
            {standardLinks.slice(0, 1)}
            {coffeeNavigation}
            {trenNavigation}
          </nav>
          <Link href="/#lokasi" className="header-cta">
            Kunjungi kami <span aria-hidden="true">↗</span>
          </Link>
        </div>
        <div className="header-balance">
          <button
            className="mobile-toggle"
            aria-label={open ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen(!open)}
            ref={toggle}
            type="button"
          >
            {open ? <XIcon size={23} /> : <ListIcon size={23} />}
            <span>Menu</span>
          </button>
        </div>
      </div>
      {contactHref && (
        <a
          className="header-contact"
          href={contactHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contact us via WhatsApp"
          onClick={() => setOpen(false)}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="12" cy="9.5" r="4.6" />
            <path
              d="M5 11V9a7 7 0 0 1 14 0v2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <rect x="3.6" y="8.5" width="3.2" height="5.2" rx="1.6" />
            <rect x="17.2" y="8.5" width="3.2" height="5.2" rx="1.6" />
            <path d="M3.5 22c0-4 4-6.3 8.5-6.3s8.5 2.3 8.5 6.3z" />
          </svg>
          <span className="header-contact-label">Contact us</span>
        </a>
      )}
      <div
        className="nav-backdrop"
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />
      <nav
        id="mobile-navigation"
        className="mobile-nav"
        aria-label="Navigasi mobile"
        inert={!open}
      >
        {standardLinks.slice(0, 1)}
        <Link href="/#tren" onClick={() => setOpen(false)}>
          TREN
        </Link>
        <Link href="/galeri" onClick={() => setOpen(false)}>
          Galeri TREN
        </Link>
        <Link href="/meeting-room" onClick={() => setOpen(false)}>
          Meeting Room
        </Link>
        <Link href="/meeting-room/reservasi" onClick={() => setOpen(false)}>
          Reservasi Meeting Room
        </Link>
        {standardLinks.slice(1, 4)}
        <Link
          href="/galeri-kopi"
          aria-current={path === "/galeri-kopi" ? "page" : undefined}
          onClick={() => setOpen(false)}
        >
          Galeri Tentang Kopi
        </Link>
        {standardLinks.slice(4)}
      </nav>
      <noscript>
        <nav className="noscript-nav" aria-label="Navigasi alternatif">
          <Link href="/#beranda">Beranda</Link>
          <Link href="/#tren">TREN</Link>
          <Link href="/galeri">Galeri TREN</Link>
          <Link href="/meeting-room">Meeting Room</Link>
          <Link href="/meeting-room/reservasi">Reservasi Meeting Room</Link>
          {links.slice(1).map((link) => (
            <a href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
          <Link href="/galeri-kopi">Galeri Tentang Kopi</Link>
        </nav>
      </noscript>
    </header>
  );
}
