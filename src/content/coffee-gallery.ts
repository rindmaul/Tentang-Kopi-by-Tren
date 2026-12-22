export const coffeeGalleryPhotos = {
  corner: {
    src: "/images/tentang-kopi-gallery/sudut-sofa.jpeg",
    alt: "Sudut sofa biru dan kursi rotan di bawah logo Tentang Kopi pada dinding kayu",
  },
  coffee: {
    src: "/images/tentang-kopi-gallery/bar-kopi.jpeg",
    alt: "Mesin espresso dan penggiling biji kopi di balik meja bar kayu",
  },
  interior: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-01.jpeg",
    alt: "Pengunjung duduk di meja kayu ruang Tentang Kopi dengan bar kopi dan lampu gantung di latar belakang",
  },
  barTalk: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-02.jpeg",
    alt: "Dua perempuan berbincang di samping mesin espresso dan cangkir di bar Tentang Kopi",
  },
  barCrowd: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-03.jpeg",
    alt: "Pengunjung dan barista berbincang di sekitar mesin espresso di bar Tentang Kopi",
  },
  serveCup: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-04.jpeg",
    alt: "Seorang pria menyerahkan cangkir kopi kepada perempuan berhijab di dekat mesin espresso",
  },
  sofaWomen: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-05.jpeg",
    alt: "Dua perempuan duduk di sofa biru di bawah logo Tentang Kopi pada dinding kayu",
  },
  seatedGroup: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-06.jpeg",
    alt: "Sekelompok pria duduk bersama di depan logo Tentang Kopi di dekat jendela",
  },
  roomTables: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-07.jpeg",
    alt: "Pengunjung duduk di meja kayu ruang Tentang Kopi dengan logo di dinding kayu dan pintu kaca di belakang",
  },
  standingGroup: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-08.jpeg",
    alt: "Sekelompok orang berfoto bersama di depan logo Tentang Kopi pada dinding kayu",
  },
  longTable: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-09.jpeg",
    alt: "Peserta duduk di sepanjang meja panjang ruang Tentang Kopi sambil menikmati kopi",
  },
  longTableCups: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-10.jpeg",
    alt: "Peserta berkumpul di meja panjang dengan cangkir kopi di ruang Tentang Kopi",
  },
  longTableGreen: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-11.jpeg",
    alt: "Seorang pria berbaju hijau menoleh ke kamera di antara peserta yang duduk di meja panjang Tentang Kopi",
  },
  panorama: {
    src: "/images/tentang-kopi-gallery/galeri-kopi-12.jpeg",
    alt: "Suasana ruang Tentang Kopi dengan area duduk, logo di dinding kayu, dan tangga di sisi kanan",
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
      align: "left",
      columns: [1, 5],
      row: 1,
    },
    photos: [
      {
        photo: "roomTables",
        columns: [5, 10],
        row: 1,
        ratio: 3 / 2,
        objectPosition: "center 50%",
      },
      {
        photo: "seatedGroup",
        columns: [10, 13],
        row: 1,
        ratio: 4 / 3,
        objectPosition: "center 45%",
      },
      {
        photo: "corner",
        columns: [1, 4],
        row: 2,
        ratio: 1,
        objectPosition: "center 45%",
      },
      {
        photo: "barCrowd",
        columns: [4, 9],
        row: 2,
        ratio: 6 / 5,
        objectPosition: "center 45%",
      },
      {
        photo: "serveCup",
        columns: [9, 13],
        row: 2,
        ratio: 1,
        framed: true,
        objectPosition: "center 40%",
      },
    ],
  },
  {
    id: "stay-longer",
    caption: {
      italic: "Stay a little",
      upright: "longer.",
      align: "center",
      columns: [5, 9],
      row: 1,
    },
    photos: [
      {
        photo: "standingGroup",
        columns: [1, 5],
        row: 1,
        ratio: 4 / 5,
        framed: true,
        objectPosition: "center 50%",
      },
      {
        photo: "longTableGreen",
        columns: [9, 13],
        row: 1,
        ratio: 4 / 5,
        objectPosition: "center 50%",
      },
      {
        photo: "longTable",
        columns: [1, 8],
        row: 2,
        ratio: 8 / 5,
        objectPosition: "center 45%",
      },
      {
        photo: "longTableCups",
        columns: [8, 13],
        row: 2,
        ratio: 3 / 2,
        objectPosition: "center 48%",
      },
    ],
  },
];
