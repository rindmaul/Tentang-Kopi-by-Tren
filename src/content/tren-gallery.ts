export type TrenGalleryPhoto = {
  src: string;
  alt: string;
  width: number;
  height: number;
  position?: string;
};

export type TrenGalleryStory = TrenGalleryPhoto & {
  label: string;
  title: string;
  lead: string;
  body: string;
  quote?: string;
  ratio: string;
};

const photoLibrary = {
  meetingRoom: {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%201.jpeg",
    alt: "Presenter berbicara di depan peserta dengan logo TREN di dinding ruang pertemuan",
    width: 1280,
    height: 960,
    position: "78% 50%",
  },
  ambassadorGroup: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%208.jpeg",
    alt: "Foto bersama peserta dan pembicara di depan layar program Ambassador TREN",
    width: 1280,
    height: 960,
    position: "50% 50%",
  },
  router: {
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/foto%203%20perangkat%20tren.jpeg",
    alt: "Perangkat modem TREN berwarna biru di atas meja kayu",
    width: 720,
    height: 1280,
    position: "50% 60%",
  },
  presentationFive: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%205.jpeg",
    alt: "Presentasi di depan para peserta dengan logo TREN di dinding",
    width: 1280,
    height: 960,
  },
  ambassadorSix: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%206.jpeg",
    alt: "Presentasi program Ambassador TREN di depan layar",
    width: 1280,
    height: 960,
  },
  audienceSeven: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%207.jpeg",
    alt: "Para peserta duduk mengikuti acara TREN",
    width: 1280,
    height: 960,
  },
  groupEight: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%208.jpeg",
    alt: "Foto bersama peserta dan pembicara acara TREN",
    width: 1280,
    height: 960,
  },
  audienceNine: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%209.jpeg",
    alt: "Presentasi TREN di depan peserta yang duduk",
    width: 1280,
    height: 960,
  },
  bonusTen: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%2010.jpeg",
    alt: "Presentasi tabel potensi bonus residual TREN",
    width: 1280,
    height: 960,
  },
  chairmanEleven: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%2011.jpeg",
    alt: "Presentasi Chairman TREN di depan peserta",
    width: 1280,
    height: 960,
  },
  woodCorner: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%201.jpeg",
    alt: "Sudut dinding kayu dengan logo TREN dan kursi kayu",
    width: 720,
    height: 1280,
    position: "50% 0%",
  },
  emptyRoomTwo: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%202.jpeg",
    alt: "Ruang presentasi dengan layar TV dan logo TREN di pilar",
    width: 1600,
    height: 736,
  },
  meetingRoomThree: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%203.jpeg",
    alt: "Ruang pertemuan dengan TV, kursi, dan logo TREN di dinding",
    width: 1280,
    height: 720,
  },
  logoChairsFour: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/foto%204.jpeg",
    alt: "Deretan kursi dengan logo TREN di dinding hitam",
    width: 1280,
    height: 720,
    position: "85% 50%",
  },
  laptopsTwelve: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/12.jpeg",
    alt: "Diskusi kerja dengan laptop di kedai",
    width: 1280,
    height: 720,
  },
  balconyThirteen: {
    src: "/images/foto-foto/foto%20foto/Galeri%20Tren/13.jpeg",
    alt: "Area balkon dengan tempat duduk santai",
    width: 1600,
    height: 736,
  },
} satisfies Record<string, TrenGalleryPhoto>;

// Tiga cerita mini. Foto boleh sama dengan foto di koleksi karena koleksi
// tetap menampilkan seluruh arsip, sedangkan cerita memakai sorotan terpisah.
export const trenGalleryStories: readonly TrenGalleryStory[] = [
  {
    ...photoLibrary.meetingRoom,
    label: "Ruang",
    title: "Ruang yang menyambut setiap koneksi.",
    lead: "Setiap cabang menjadi titik temu untuk aktivitas, percakapan, dan peluang baru.",
    body: "Ruang pertemuan TREN dirancang agar nyaman dipakai berlama-lama: pencahayaan hangat, kursi yang tertata, dan identitas TREN di dinding utama. Di sinilah anggota komunitas berkumpul, berdiskusi, dan mengikuti berbagai kegiatan.",
    ratio: "1 / 1",
  },
  {
    ...photoLibrary.ambassadorGroup,
    label: "Komunitas",
    title: "Tempat untuk bertemu dan bertumbuh.",
    lead: "Suasana yang dibangun untuk berbagi ide, pengalaman, dan langkah berikutnya bersama.",
    body: "Dari sesi berbagi hingga foto bersama, setiap pertemuan meninggalkan cerita. Layar presentasi, sapaan hangat, dan antusiasme peserta menjadi ciri khas kegiatan komunitas TREN.",
    quote: "Setiap pertemuan adalah titik awal untuk langkah berikutnya.",
    ratio: "806 / 757",
  },
  {
    ...photoLibrary.router,
    label: "Teknologi",
    title: "Teknologi di balik setiap koneksi.",
    lead: "Perangkat dan layanan TREN hadir agar setiap aktivitas tetap terhubung.",
    body: "Di balik setiap pertemuan dan kegiatan, ada koneksi internet yang menopangnya. TREN menghadirkan perangkat dan layanan agar komunitas dan pelaku usaha dapat terus berjalan bersama.",
    ratio: "1 / 1",
  },
];

// Koleksi memakai seluruh 13 foto arsip yang sudah ada. Rasio asli dipertahankan.
export const trenGalleryPhotos: readonly TrenGalleryPhoto[] = [
  photoLibrary.groupEight,
  photoLibrary.woodCorner,
  photoLibrary.emptyRoomTwo,
  photoLibrary.presentationFive,
  photoLibrary.balconyThirteen,
  photoLibrary.audienceSeven,
  photoLibrary.meetingRoomThree,
  photoLibrary.bonusTen,
  photoLibrary.laptopsTwelve,
  photoLibrary.chairmanEleven,
  photoLibrary.logoChairsFour,
  photoLibrary.ambassadorSix,
  photoLibrary.audienceNine,
];
