import Image from "next/image";
import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";
import { categories, rupiah } from "@/content/site";
import s from "./coffee-flavors.module.css";

const flavors = ["cafe-latte", "americano", "caramel-latte"].map((flavor) => {
  const item = categories
    .flatMap((category) => category.items)
    .find((item) => item.id === `kopi-dingin-${flavor}`);
  if (!item) throw new Error(`Pilihan kopi tidak ditemukan: ${flavor}`);
  return { ...item, image: `/images/product-${flavor}.png` };
});

export function CoffeeFlavors() {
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
            pilihan rasa.
          </h2>
          <span className={s.rule} aria-hidden="true" />
        </div>
        <ul className={s.products}>
          {flavors.map((item) => (
            <li key={item.id}>
              <Link href={`/menu#${item.id}`} className={s.product}>
                <div className={s.visual}>
                  <Image
                    src={item.image}
                    alt={`Visual ${item.name} dalam kemasan Tentang Kopi`}
                    fill
                    sizes="(max-width: 639px) 72vw, (max-width: 1023px) 28vw, 23vw"
                  />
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
      </div>
    </section>
  );
}
