import Image from "next/image";
import type { MenuPhoto as Photo } from "@/content/menu-presentation";
import s from "@/app/menu/menu.module.css";

export function MenuPhoto({ photo, name }: { photo: Photo; name: string }) {
  return (
    <div className={s.photo}>
      <div className={s.photoZoom}>
        {photo.tile !== undefined ? (
          <Image
            src={photo.src}
            alt={`Ilustrasi penyajian ${name}`}
            width={1536}
            height={1536}
            sizes="(max-width: 767px) 300vw, (max-width: 1023px) 150vw, 900px"
            className={s.atlasImage}
            style={{
              left: `${-(photo.tile % 3) * 100}%`,
              top: `${-Math.floor(photo.tile / 3) * 100}%`,
            }}
          />
        ) : (
          <Image
            src={photo.src}
            alt={`Ilustrasi penyajian ${name}`}
            fill
            sizes="(max-width: 767px) 100vw, 30vw"
            className={s.singlePhoto}
          />
        )}
      </div>
    </div>
  );
}
