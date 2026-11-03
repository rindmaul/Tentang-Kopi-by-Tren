import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { ContentNotice } from "./ContentNotice";
import { rupiah } from "@/content/format";
import type { MenuCategory } from "@/content/types";
import s from "./coffee-flavors.module.css";

const flavorIds = ["cafe-latte", "americano", "caramel-latte"].map(
  (flavor) => `kopi-dingin-${flavor}`,
);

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
      <div className={s.layout}>
        <div className={s.heading}>
          <h2 id="flavors-title">
            Temukan <br />
            pilihan rasa
          </h2>
          <span className={s.rule} aria-hidden="true" />
        </div>
        {flavors.length === flavorIds.length ? (
          <ul className={s.products}>
            {flavors.map((item) => (
              <li key={item.id}>
                <Link href={`/menu#${item.id}`} className={s.product}>
                  <div className={s.visual}>
                    {item.photo?.tile === undefined ? (
                      <Image
                        src={item.photo!.src}
                        alt={`Ilustrasi penyajian ${item.name}`}
                        fill
                        sizes="(max-width: 639px) 72vw, (max-width: 1023px) 28vw, 23vw"
                      />
                    ) : (
                      <Image
                        src={item.photo.src}
                        alt={`Ilustrasi penyajian ${item.name}`}
                        width={1536}
                        height={1536}
                        sizes="(max-width: 639px) 216vw, (max-width: 1023px) 84vw, 69vw"
                        className={s.atlasImage}
                        style={{
                          left: `${-(item.photo.tile % 3) * 100}%`,
                          top: `${-Math.floor(item.photo.tile / 3) * 100}%`,
                        }}
                      />
                    )}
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
      </div>
    </section>
  );
}
