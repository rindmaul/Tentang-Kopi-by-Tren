import type { Metadata } from "next";
import localFont from "next/font/local";
import { site } from "@/content/reservation-data";
import { ReservationFlow } from "../reservasi/ReservationFlow";
import s from "../reservasi/reservasi.module.css";

export const metadata: Metadata = { title: "Reservasi F&B Meeting Room TREN" };

const jakarta = localFont({
  src: "../../../assets/fonts/plus-jakarta-sans-latin.woff2",
  weight: "400 800",
  variable: "--font-jakarta",
  display: "swap",
});

export default function ReservationFnbPage() {
  return (
    <main id="main" className={`${s.page} ${jakarta.variable}`}>
      <div className={s.container}>
        <ReservationFlow initialPackageId="fnb" />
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
