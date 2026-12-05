import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { ContentNotice } from "./ContentNotice";
import { ScrollReveal } from "./ScrollReveal";
import { rupiah } from "@/content/format";
import type { MenuCategory } from "@/content/types";
import s from "./coffee-flavors.module.css";

const flavorIds = ["cafe-latte", "americano", "caramel-latte"].map(
  (flavor) => `kopi-dingin-${flavor}`,
);

function tileStyle(tile: number): CSSProperties {
  const column = tile % 3;
  const row = Math.floor(tile / 3);
  return {
    left: `${-column * 100}%`,
    top: `${-row * 100}%`,
    transformOrigin: `${((column + 0.5) / 3) * 100}% ${
      ((row + 0.5) / 3) * 100
    }%`,
  };
}

export function CoffeeFlavors({ categories }: { categories: MenuCategory[] }) {
  const items = categories.flatMap((category) => category.items);
  const flavors = flavorIds.flatMap((id) => {
    const item = items.find((entry) => entry.id === id);
    return item?.photo ? [item] : [];
  });
  return (
    <section
      id="rasa"
      className={s.section}
      aria-labelledby="flavors-title"
      data-nav-surface="light"
    >
      <ScrollReveal className={s.layout}>
        <div className={s.heading} data-reveal="fade-up-soft">
          <h2 id="flavors-title">
            Temukan <br />
            pilihan rasa
          </h2>
          <span className={s.rule} aria-hidden="true" />
        </div>
        {flavors.length === flavorIds.length ? (
          <ul className={s.products} data-reveal-step="0.12">
            {flavors.map((item, index) => (
              <li
                key={item.id}
                data-reveal="fade-up-soft"
                data-reveal-order={index}
              >
                <Link href={`/menu#${item.id}`} className={s.product}>
                  <div className={s.visual}>
                    <div className={s.visualInner}>
                      {item.photo?.tile === undefined ? (
                        <Image
                          src={item.photo!.src}
                          alt={`Ilustrasi penyajian ${item.name}`}
                          fill
                          draggable={false}
                          sizes="(max-width: 639px) 80vw, (max-width: 1023px) 45vw, 23vw"
                        />
                      ) : (
                        <Image
                          src={item.photo.src}
                          alt={`Ilustrasi penyajian ${item.name}`}
                          width={1536}
                          height={1536}
                          draggable={false}
                          sizes="(max-width: 639px) 250vw, (max-width: 1023px) 130vw, 69vw"
                          className={s.atlasImage}
                          style={tileStyle(item.photo.tile)}
                        />
                      )}
                    </div>
                  </div>
                  <div className={s.caption}>
                    <div>
                      <h3>{item.name}</h3>
                      <p>{rupiah(item.price)}</p>
                    </div>
                    <span className={s.arrow} aria-hidden="true">
                      <ArrowUpRightIcon size={18} />
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <ContentNotice>
            Pilihan rasa sedang tidak tersedia. Silakan coba kembali nanti.
          </ContentNotice>
        )}
      </ScrollReveal>
    </section>
  );
}
