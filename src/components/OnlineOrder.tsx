import Image from "next/image";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import {
  ONLINE_ORDER_PLATFORMS,
  type OnlineOrderPlatform,
} from "@/content/constants";
import s from "./online-order.module.css";

// Struk hanya ilustrasi, jadi isinya contoh tetap dan disembunyikan dari
// pembaca layar.
const RECEIPT_ITEMS = [
  "Palm Sugar Coffee Latte",
  "Ice Chocolate",
  "Nasi Ayam Lombok Ijo",
];

/** Logo resmi platform, atau namanya bila logonya belum ada. */
function PlatformMark({
  platform,
  tone,
  alt,
}: {
  platform: OnlineOrderPlatform;
  tone: "onLight" | "onDark";
  alt: string;
}) {
  if (!platform.logo) return <span>{platform.name}</span>;
  return (
    <Image
      src={platform.logo[tone]}
      alt={alt}
      width={platform.logo.width}
      height={platform.logo.height}
      sizes="140px"
    />
  );
}

/**
 * Bagian "Pesan antar": tautan ke toko Tentang Kopi di GrabFood dan ShopeeFood.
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
      className={`${s.section} ${className ?? ""}`}
      aria-labelledby="online-order-title"
      data-nav-surface="light"
    >
      <div className={s.inner}>
        <div>
          <p className={s.label}>PESAN ANTAR</p>
          <h2 id="online-order-title" className={s.title}>
            Pesanan kamu,
            <br />
            <em>kami antar.</em>
          </h2>
          <p className={s.body}>Pilih menu favoritmu di aplikasi.</p>
          <ul className={s.buttons}>
            {platforms.map((platform) => (
              <li key={platform.id}>
                <a
                  className={s.button}
                  href={platform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className={s.buttonCopy}>
                    <span className={s.caption}>Pesan sekarang di </span>
                    <span className={s.mark}>
                      <PlatformMark
                        platform={platform}
                        tone="onDark"
                        alt={platform.name}
                      />
                    </span>
                  </span>
                  <span className={s.srOnly}> (membuka tab baru)</span>
                  <ArrowUpRightIcon size={18} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          <p className={s.note}>Harga dan promo mengikuti aplikasi.</p>
        </div>

        <div className={s.art}>
          <div className={s.photo}>
            <Image
              src="/images/menu/signature.webp"
              alt="Palm Sugar Coffee Latte di atas alas batu dengan biji kopi"
              fill
              sizes="(max-width: 767px) 80vw, 36vw"
            />
          </div>
          <div className={s.receiptWrap} aria-hidden="true">
            <div className={s.receipt}>
              <p className={s.receiptName}>Tentang Kopi by TREN</p>
              <p className={s.receiptPlace}>Tangerang Selatan</p>
              <ul className={s.receiptRows}>
                {RECEIPT_ITEMS.map((item) => (
                  <li key={item}>
                    <span>{item}</span>
                    <span>×1</span>
                  </li>
                ))}
              </ul>
              <div className={s.receiptRows}>
                <p>
                  <span>Dikirim ke</span>
                  <span>Tempatmu</span>
                </p>
                <p>
                  <span>Lewat</span>
                  <span className={s.via}>
                    {platforms.map((platform) => (
                      <PlatformMark
                        key={platform.id}
                        platform={platform}
                        tone="onLight"
                        alt=""
                      />
                    ))}
                  </span>
                </p>
              </div>
              <p className={s.thanks}>Terima kasih, selamat ngopi.</p>
              <div className={s.barcode} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
