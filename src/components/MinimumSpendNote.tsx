import Link from "next/link";
import s from "./minimum-spend-note.module.css";

type MinimumSpendNoteProps = {
  href?: string;
  ctaLabel?: string;
  className?: string;
};

export function MinimumSpendNote({
  href = "/meeting-room/reservasi-fnb",
  ctaLabel = "Reservasi paket F&B",
  className,
}: MinimumSpendNoteProps) {
  return (
    <aside
      className={`${s.note}${className ? ` ${className}` : ""}`}
      aria-label="Promo minimum pembelian makanan dan minuman"
    >
      <p className={s.eyebrow}>PAKET F&amp;B</p>
      <p className={s.title}>
        Belanja menu <strong>min. Rp1.250.000</strong>, Free Meeting Room By
        TREN.
      </p>
      <p className={s.copy}>
        Free Meeting Room By TREN selama 2 jam, lengkap dengan karaoke dan Smart
        TV untuk presentasi. Menu bebas dipilih sesuai selera.
      </p>
      <Link className={s.link} href={href}>
        {ctaLabel}
        <span aria-hidden="true">→</span>
      </Link>
    </aside>
  );
}
