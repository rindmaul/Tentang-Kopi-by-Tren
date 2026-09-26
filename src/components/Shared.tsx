import Link from "next/link";
import {
  ArrowUpRightIcon,
  ArrowRightIcon,
  InstagramLogoIcon,
} from "@phosphor-icons/react/dist/ssr";
import { site } from "@/content/site";
import { CopyAddress } from "./CopyAddress";

export function ArrowLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className="text-link">
      {children}
      <ArrowUpRightIcon size={20} aria-hidden="true" />
    </Link>
  );
}
export function Hours() {
  return (
    <dl className="hours">
      {site.hours.map(([day, time]) => (
        <div key={day}>
          <dt>{day}</dt>
          <dd>{time}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Visit({
  full = false,
  dark = false,
}: {
  full?: boolean;
  dark?: boolean;
}) {
  return (
    <section
      className={`visit section-pad ${full ? "visit-full" : ""}`}
      id="lokasi"
      data-nav-surface={dark ? "dark" : "light"}
      aria-labelledby="visit-title"
    >
      <div className="container">
        {!full && (
          <h2 id="visit-title">
            Sampai bertemu
            <br />
            di Tentang Kopi.
          </h2>
        )}
        {full && (
          <h2 id="visit-title" className="sr-only">
            Alamat dan jam buka
          </h2>
        )}
        <div className="visit-grid">
          <div>
            <h3>Temukan kami</h3>
            <p className="address">{site.address}</p>
            <CopyAddress address={site.address} />
          </div>
          <div>
            <div className="hours-heading">
              <h3>Jam buka</h3>
              <span>WIB</span>
            </div>
            <Hours />
            <a className="text-link instagram" href={site.instagram}>
              <InstagramLogoIcon size={21} aria-hidden="true" />
              tentangkopibytren
              <ArrowUpRightIcon size={18} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <Link href="/" className="footer-brand">
          Tentang Kopi<span>by TREN</span>
        </Link>
        <p>Kopi, pertemuan, dan percakapan.</p>
        <a href={site.tren} className="text-link">
          Kenali TREN
          <ArrowRightIcon size={18} aria-hidden="true" />
        </a>
      </div>
      <div className="container footer-bottom">
        <span>Tangerang Selatan, Indonesia</span>
        <nav aria-label="Navigasi footer">
          <Link href="/menu">Menu</Link>
          <Link href="/tentang">Tentang Kami</Link>
          <Link href="/kontak">Lokasi</Link>
        </nav>
      </div>
    </footer>
  );
}
