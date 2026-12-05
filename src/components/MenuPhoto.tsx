import Image from "next/image";
import type { MenuPhoto as Photo } from "@/content/types";
import s from "./menu-photo.module.css";

type ImageProps = {
  photo: Photo;
  alt: string;
  /** `sizes` untuk atlas: tiga kali lebar bingkai, karena atlas berisi 3×3 foto. */
  atlasSizes: string;
  singleSizes: string;
};

/**
 * Gambar satu item menu tanpa bingkai. Induknya harus persegi, berposisi
 * (`relative`/`absolute`), dan `overflow: hidden`.
 */
export function MenuPhotoImage({
  photo,
  alt,
  atlasSizes,
  singleSizes,
}: ImageProps) {
  return photo.tile !== undefined ? (
    <Image
      src={photo.src}
      alt={alt}
      width={1536}
      height={1536}
      sizes={atlasSizes}
      className={s.atlasImage}
      style={{
        left: `${-(photo.tile % 3) * 100}%`,
        top: `${-Math.floor(photo.tile / 3) * 100}%`,
      }}
    />
  ) : (
    <Image
      src={photo.src}
      alt={alt}
      fill
      sizes={singleSizes}
      className={s.singlePhoto}
    />
  );
}

export function MenuPhoto({ photo, name }: { photo: Photo; name: string }) {
  return (
    <div className={s.photo}>
      <div className={s.photoZoom}>
        <MenuPhotoImage
          photo={photo}
          alt={`Ilustrasi penyajian ${name}`}
          atlasSizes="(max-width: 767px) 300vw, (max-width: 1023px) 150vw, 900px"
          singleSizes="(max-width: 767px) 100vw, 30vw"
        />
      </div>
    </div>
  );
}
