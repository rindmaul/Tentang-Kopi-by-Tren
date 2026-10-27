"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CaretDownIcon, ListIcon, XIcon } from "@phosphor-icons/react";

const links = [
  { href: "/#beranda", label: "Beranda" },
  { href: "/#produk-tren", label: "Produk" },
  { href: "/#kemitraan", label: "Kemitraan" },
  { href: "/#kopi", label: "Tentang Kopi" },
  { href: "/#menu", label: "Menu" },
  { href: "/#lokasi", label: "Lokasi" },
];

export function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lightSurface, setLightSurface] = useState(path === "/");
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const lightSections = Array.from(
      document.querySelectorAll<HTMLElement>("[data-nav-surface='light']"),
    );
    const update = () => {
      const y = window.innerWidth > 900 ? 42 : 38;
      setLightSurface(
        lightSections.some((section) => {
          const rect = section.getBoundingClientRect();
          return rect.top <= y && rect.bottom > y;
        }),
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
      lightSections.forEach((section) => observer.observe(section));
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
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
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
        href="/#kopi"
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
  return (
    <header
      className="site-header"
      data-ink={lightSurface && !open ? "dark" : "light"}
    >
      <div className="header-grid">
        <Link
          href="/#beranda"
          className="brand-lockup"
          aria-label="Tentang Kopi × TREN, ke beranda"
          onClick={() => setOpen(false)}
        >
          <Image
            src="/images/hero/logo-badge.webp"
            alt=""
            width={96}
            height={96}
          />
          <span className="brand-text" aria-hidden="true">
            <strong>Tentang Kopi × TREN</strong>
            <small>KOPI &amp; KONEKSI</small>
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
      <nav
        id="mobile-navigation"
        className="mobile-nav"
        aria-label="Navigasi mobile"
        hidden={!open}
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
