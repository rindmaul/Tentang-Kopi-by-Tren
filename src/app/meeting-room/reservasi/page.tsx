import type { Metadata } from "next";
import localFont from "next/font/local";
import { site } from "@/content/reservation-data";
import { ReservationFlow } from "./ReservationFlow";
import s from "./reservasi.module.css";

export const metadata: Metadata = { title: "Reservasi Area Lantai 3" };

const jakarta = localFont({
  src: "../../../assets/fonts/plus-jakarta-sans-latin.woff2",
  weight: "400 800",
  variable: "--font-jakarta",
  display: "swap",
});

export default async function ReservationPage({
  searchParams,
}: {
  searchParams: Promise<{ paket?: string | string[] }>;
}) {
  const requested = (await searchParams).paket;
  const packageId = Array.isArray(requested) ? requested[0] : requested;
  return (
    <main id="main" className={`${s.page} ${jakarta.variable}`}>
      <div className={s.container}>
        <ReservationFlow initialPackageId={packageId ?? ""} />
        <noscript>
          <p className={s.error}>
            Form reservasi membutuhkan JavaScript. Silakan hubungi admin lewat{" "}
            <a href={site.whatsapp ?? site.instagram}>
              {site.whatsapp ? "WhatsApp" : "Instagram"}
            </a>
            .
          </p>
        </noscript>
      </div>
    </main>
  );
}
