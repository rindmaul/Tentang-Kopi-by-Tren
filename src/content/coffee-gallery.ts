export const coffeeGalleryPhotos = {
  corner: {
    src: "/images/tentang-kopi-gallery/sudut-sofa.jpeg",
    alt: "Sudut sofa biru dan kursi rotan di bawah logo Tentang Kopi pada dinding kayu",
  },
  space: {
    src: "/images/tentang-kopi-gallery/area-kedai.jpeg",
    alt: "Meja dan kursi kayu di area duduk Tentang Kopi dengan bar kopi di belakangnya",
  },
  coffee: {
    src: "/images/tentang-kopi-gallery/bar-kopi.jpeg",
    alt: "Mesin espresso dan penggiling biji kopi di balik meja bar kayu",
  },
  conversation: {
    src: "/images/tentang-kopi-gallery/ruang-bertemu.jpeg",
    alt: "Sofa biru, kursi rotan, dan meja bundar kecil untuk berbincang di kedai",
  },
  wide: {
    src: "/images/tentang-kopi-gallery/suasana-kedai.jpeg",
    alt: "Area duduk Tentang Kopi dengan sofa, kursi rotan, meja kayu, dan logo kedai pada dinding",
  },
};

export type CoffeeGalleryPhotoKey = keyof typeof coffeeGalleryPhotos;

type GridColumns = readonly [start: number, end: number];

export type CoffeeGalleryStoryPhoto = {
  photo: CoffeeGalleryPhotoKey;
  columns: GridColumns;
  row: 1 | 2;
  ratio: number;
  framed?: boolean;
  objectPosition?: string;
};

export type CoffeeGalleryStory = {
  id: string;
  caption: {
    italic: string;
    upright: string;
    subtitle: string;
    align: "left" | "center";
    columns: GridColumns;
    row: 1 | 2;
  };
  photos: CoffeeGalleryStoryPhoto[];
};

// Bagian ganjil menaruh bingkai di kanan, bagian genap di kiri.
// Semua foto tetap menempel pada garis kolom grid 12 kolom.
export const coffeeGalleryStories: CoffeeGalleryStory[] = [
  {
    id: "morning-light",
    caption: {
      italic: "Morning light,",
      upright: "slow pours.",
      subtitle: "Mulai hari dengan seduhan yang pelan.",
      align: "left",
      columns: [1, 5],
      row: 1,
    },
    photos: [
      {
        photo: "space",
        columns: [5, 10],
        row: 1,
        ratio: 3 / 2,
        objectPosition: "center 55%",
      },
      {
        photo: "wide",
        columns: [10, 13],
        row: 1,
        ratio: 4 / 3,
        objectPosition: "center 58%",
      },
      {
        photo: "corner",
        columns: [1, 4],
        row: 2,
        ratio: 1,
        objectPosition: "center 45%",
      },
      {
        photo: "coffee",
        columns: [4, 9],
        row: 2,
        ratio: 6 / 5,
        objectPosition: "center 52%",
      },
      {
        photo: "conversation",
        columns: [9, 13],
        row: 2,
        ratio: 1,
        framed: true,
        objectPosition: "center 48%",
      },
    ],
  },
  {
    id: "stay-longer",
    caption: {
      italic: "Stay a little",
      upright: "longer.",
      subtitle: "Satu cangkir lagi tak apa.",
      align: "center",
      columns: [5, 9],
      row: 1,
    },
    photos: [
      {
        photo: "corner",
        columns: [1, 5],
        row: 1,
        ratio: 4 / 5,
        framed: true,
        objectPosition: "center 55%",
      },
      {
        photo: "conversation",
        columns: [9, 13],
        row: 1,
        ratio: 4 / 5,
        objectPosition: "center 42%",
      },
      {
        photo: "wide",
        columns: [1, 8],
        row: 2,
        ratio: 8 / 5,
        objectPosition: "center 58%",
      },
      {
        photo: "coffee",
        columns: [8, 13],
        row: 2,
        ratio: 3 / 2,
        objectPosition: "center 50%",
      },
    ],
  },
];
