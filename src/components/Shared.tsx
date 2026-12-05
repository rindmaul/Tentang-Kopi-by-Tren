import Link from "next/link";
import {
  ArrowUpRightIcon,
  ArrowRightIcon,
  InstagramLogoIcon,
} from "@phosphor-icons/react/dist/ssr";
import { TREN_URL } from "@/content/constants";
import { getSite } from "@/content/site";
import type { OpeningHours } from "@/content/types";
import { CopyAddress } from "./CopyAddress";
import { ContentNotice } from "./ContentNotice";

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
export function Hours({ hours }: { hours: OpeningHours[] }) {
  return (
    <dl className="hours">
      {hours.map((entry) => (
        <div key={entry.day}>
          <dt>{entry.day}</dt>
          <dd>{entry.time}</dd>
        </div>
      ))}
    </dl>
  );
}
export async function Visit({
  full = false,
  dark = false,
  reveal = false,
}: {
  full?: boolean;
  dark?: boolean;
  reveal?: boolean;
}) {
  const result = await getSite();
  const site = result.data;
  return (
    <section
      className={`visit section-pad ${full ? "visit-full" : ""}`}
      id="lokasi"
      data-nav-surface={dark ? "dark" : "light"}
      aria-labelledby="visit-title"
    >
      <div className="container">
        {!full && (
          <h2 id="visit-title" data-reveal-title={reveal ? "true" : undefined}>
            {reveal ? (
              <>
                <span data-reveal="mask">
                  <span>Sampai bertemu</span>
                </span>{" "}
                <span data-reveal="mask" data-reveal-delay="0.12">
                  <span>di Tentang Kopi</span>
                </span>
              </>
            ) : (
              <>
                Sampai bertemu
                <br />
                di Tentang Kopi
              </>
            )}
          </h2>
        )}
        {full && (
          <h2 id="visit-title" className="sr-only">
            Alamat dan jam buka
          </h2>
        )}
        {site ? (
          <div className="visit-grid">
            <div
              data-reveal={reveal ? "fade-up" : undefined}
              data-reveal-delay={reveal ? "0.35" : undefined}
            >
              <h3>Temukan kami</h3>
              <p className="address">{site.address}</p>
              <div
                data-reveal={reveal ? "fade-up" : undefined}
                data-reveal-delay={reveal ? "0.6" : undefined}
              >
                <CopyAddress address={site.address} />
              </div>
            </div>
            <div
              data-reveal={reveal ? "fade-up" : undefined}
              data-reveal-delay={reveal ? "0.45" : undefined}
            >
              <div className="hours-heading">
                <h3>Jam buka</h3>
                <span>WIB</span>
              </div>
              <Hours hours={site.hours} />
              <a
                className="text-link instagram"
                href={site.instagram}
                data-reveal={reveal ? "fade-up" : undefined}
                data-reveal-delay={reveal ? "0.6" : undefined}
              >
                <InstagramLogoIcon size={21} aria-hidden="true" />
                tentangkopibytren
                <ArrowUpRightIcon size={18} aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : (
          <ContentNotice>{result.error}</ContentNotice>
        )}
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
        <a href={TREN_URL} className="text-link">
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
