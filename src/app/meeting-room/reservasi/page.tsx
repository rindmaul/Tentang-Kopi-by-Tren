import type { Metadata } from "next";
import { meetingPackage } from "@/content/reservation";
import { rupiah, site } from "@/content/site";
import { ReservationFlow } from "./ReservationFlow";
import s from "./reservasi.module.css";

export const metadata: Metadata = { title: "Reservasi Meeting Room" };

export default function ReservationPage() {
  return (
    <main id="main" className={s.page}>
      <div className="container">
        <header className={s.intro}>
          <p>RESERVASI · MEETING ROOM LANTAI {meetingPackage.floor}</p>
          <h1>Amankan ruang untuk agendamu.</h1>
          <span>
            Paket {rupiah(meetingPackage.price)} untuk {meetingPackage.hours}{" "}
            jam, sudah termasuk {meetingPackage.platters} platter dan{" "}
            {meetingPackage.drinks} minuman pilihanmu. Pembayaran via QRIS.
          </span>
          <noscript>
            <p className={s.noscript}>
              Form reservasi membutuhkan JavaScript. Silakan hubungi admin lewat{" "}
              <a href={site.whatsapp ?? site.instagram}>
                {site.whatsapp ? "WhatsApp" : "Instagram"}
              </a>
              .
            </p>
          </noscript>
        </header>
        <ReservationFlow />
      </div>
    </main>
  );
}
