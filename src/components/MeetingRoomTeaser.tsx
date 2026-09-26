import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import s from "../app/tren-chapter.module.css";

export function MeetingRoomTeaser() {
  return (
    <section id="meeting-room" className={s.meetingTeaser} aria-labelledby="meeting-teaser-title">
      <div className={s.meetingTeaserImage}>
        <Image
          src="/images/interior.png"
          alt="Ruang pertemuan dengan area duduk dan layar presentasi"
          fill
          sizes="(max-width: 767px) 100vw, 48vw"
        />
        <span>MEETING ROOM TREN</span>
      </div>
      <div className={s.meetingTeaserCopy}>
        <p className={s.label}>RUANG UNTUK BERKUMPUL</p>
        <h3 id="meeting-teaser-title">Satu ruang untuk banyak ide.</h3>
        <p>
          Meeting, gathering, arisan, hingga acara spesial dalam ruang indoor
          maupun outdoor yang siap disesuaikan dengan kebutuhanmu.
        </p>
        <div className={s.meetingTeaserMeta}>
          <strong>Rp500.000</strong>
          <span>3 jam penggunaan</span>
        </div>
        <Link href="/meeting-room" className={s.meetingTeaserLink}>
          Lihat detail Meeting Room
          <ArrowUpRightIcon size={18} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
