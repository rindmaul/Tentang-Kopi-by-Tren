import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { ONLINE_ORDER_PLATFORMS } from "@/content/constants";
import s from "./online-order.module.css";

/**
 * Band "Pesan antar": tautan ke toko Tentang Kopi di GrabFood dan ShopeeFood.
 * Tidak dirender sama sekali bila belum ada link yang diisi di constants.ts.
 */
export function OnlineOrder({ className }: { className?: string }) {
  const platforms = ONLINE_ORDER_PLATFORMS.filter(
    (platform): platform is typeof platform & { url: string } => !!platform.url,
  );
  if (platforms.length === 0) return null;

  return (
    <section
      id="pesan-antar"
      className={`${s.band} ${className ?? ""}`}
      aria-labelledby="online-order-title"
      data-nav-surface="light"
    >
      <div className={s.inner}>
        <div className={s.copy}>
          <h2 id="online-order-title">
            Tentang Kopi,
            <br />
            diantar ke tempatmu.
          </h2>
          <p>
            Menu yang sama dengan di kedai, bisa dipesan lewat{" "}
            {platforms.map((platform) => platform.name).join(" dan ")}.
          </p>
        </div>
        <ul className={s.cards}>
          {platforms.map((platform) => (
            <li key={platform.id}>
              <a
                className={s.card}
                href={platform.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={s.meta} aria-hidden="true">
                  <span className={s.platform}>
                    <span
                      className={s.dot}
                      style={{ background: platform.color }}
                      aria-hidden="true"
                    />
                    {platform.name}
                  </span>
                  <ArrowUpRightIcon size={20} />
                </span>
                <strong>Pesan di {platform.name}</strong>
                <span className={s.srOnly}> (membuka tab baru)</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
