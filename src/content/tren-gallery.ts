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
    src: "/images/foto-foto/foto%20foto/3%20foto%20TREN%20utama/modem%20merah%20baru.jpeg",
    alt: "Modem TREN merah di atas meja kayu",
    width: 1344,
    height: 756,
    position: "47.5% 50%",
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

const archiveBase =
  "/images/foto-foto/foto%20foto/Galeri%20Tren/kegiatan-2026/";

function archivePhoto(
  file: string,
  width: number,
  height: number,
  alt: string,
): TrenGalleryPhoto {
  return { src: `${archiveBase}${file}`, width, height, alt };
}

// Koleksi mempertahankan 10 foto lama dan 65 arsip kegiatan 2026 (75 foto).
// Urutan dikurasi agar foto lama, foto grup, dan landscape/portrait tersebar merata di masonry.
export const trenGalleryPhotos: readonly TrenGalleryPhoto[] = [
  photoLibrary.groupEight,
  archivePhoto(
    "IMG_20261018_141457.jpeg",
    960,
    1280,
    "Peserta menyimak paparan TREN Merchant sambil mengabadikan momen.",
  ),
  archivePhoto(
    "IMG_20261101_142525.jpeg",
    960,
    1280,
    "Peserta mengikuti presentasi TREN dengan tertib di ruang pertemuan.",
  ),
  archivePhoto(
    "IMG_20260927_161103.jpeg",
    1280,
    960,
    "Presenter menyampaikan paparan di dekat layar TV TREN.",
  ),
  archivePhoto(
    "IMG_20261011_141852.jpeg",
    720,
    1280,
    "Peserta mengikuti sesi presentasi TREN dari kursi kayu.",
  ),
  archivePhoto(
    "IMG_20261018_142352.jpeg",
    1280,
    720,
    "Presenter menjelaskan strategi di depan layar biru TREN.",
  ),
  photoLibrary.woodCorner,
  archivePhoto(
    "IMG_20260927_155032.jpeg",
    960,
    1280,
    "Sesi pemaparan TREN berlangsung dengan peserta di barisan depan.",
  ),
  archivePhoto(
    "IMG_20261101_154845.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN dengan pose jempol di depan layar paparan.",
  ),
  archivePhoto(
    "IMG_20261011_151753.jpeg",
    960,
    1280,
    "Presenter menjelaskan program TREN di depan layar paparan.",
  ),
  archivePhoto(
    "IMG_20261011_152618.jpeg",
    960,
    1280,
    "Dua pembicara berbagi sesi di depan layar presentasi TREN.",
  ),
  archivePhoto(
    "IMG_20260927_172017.jpeg",
    1280,
    960,
    "Diskusi santai peserta di meja kedai sambil menunjukkan produk TREN.",
  ),
  archivePhoto(
    "IMG_20261031_140157.jpeg",
    960,
    1280,
    "Peserta mengikuti acara komunitas TREN di ruang pertemuan.",
  ),
  photoLibrary.emptyRoomTwo,
  archivePhoto(
    "IMG_20261011_142621.jpeg",
    960,
    1280,
    "Peserta berdiri menyampaikan tanggapan di depan layar TREN.",
  ),
  archivePhoto(
    "IMG_20261101_151747.jpeg",
    960,
    1280,
    "Presenter menyampaikan paparan program TREN kepada peserta.",
  ),
  archivePhoto(
    "IMG_20261018_142316.jpeg",
    1280,
    720,
    "Suasana ruang pertemuan TREN saat peserta mengikuti presentasi.",
  ),
  archivePhoto(
    "IMG_20261101_143455.jpeg",
    960,
    1280,
    "Presenter menyampaikan pemaparan solusi TREN dengan mikrofon.",
  ),
  archivePhoto(
    "IMG_20261031_140250.jpeg",
    720,
    1280,
    "Pembicara menyampaikan sambutan di depan dinding logo TREN.",
  ),
  archivePhoto(
    "IMG_20260927_143143.jpeg",
    1280,
    960,
    "Presenter menyampaikan materi di depan layar presentasi TREN.",
  ),
  archivePhoto(
    "IMG_20261011_153858.jpeg",
    960,
    1280,
    "Foto bersama peserta di depan layar presentasi TREN.",
  ),
  photoLibrary.audienceSeven,
  archivePhoto(
    "IMG_20261018_141449.jpeg",
    960,
    1280,
    "Presenter memaparkan layanan TREN Merchant di depan layar.",
  ),
  archivePhoto(
    "IMG_20261011_151803_1.jpeg",
    960,
    1280,
    "Presenter menyampaikan paparan program TREN di depan layar.",
  ),
  archivePhoto(
    "IMG_20260927_151418.jpeg",
    1280,
    960,
    "Peserta duduk mengikuti sesi pemaparan di ruang pertemuan TREN.",
  ),
  archivePhoto(
    "IMG_20261018_142916.jpeg",
    960,
    1280,
    "Presenter menyapa peserta di tengah sesi presentasi TREN.",
  ),
  archivePhoto(
    "IMG_20261018_140434.jpeg",
    960,
    1280,
    "Sesi presentasi berlangsung dengan peserta yang menyimak dari kursi.",
  ),
  archivePhoto(
    "IMG_20260927_142919.jpeg",
    1280,
    960,
    "Presenter menjelaskan solusi TREN di depan layar biru kepada peserta.",
  ),
  archivePhoto(
    "IMG_20261031_140241.jpeg",
    720,
    1280,
    "Peserta menyimak acara komunitas TREN dari kursi kayu.",
  ),
  photoLibrary.meetingRoomThree,
  archivePhoto(
    "IMG_20261011_151514.jpeg",
    960,
    1280,
    "Presenter menyampaikan materi tentang potensi income TREN.",
  ),
  archivePhoto(
    "IMG_20261011_144101.jpeg",
    960,
    1280,
    "Peserta memberikan tanggapan dari meja di depan layar presentasi.",
  ),
  archivePhoto(
    "IMG_20261101_154843.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN sambil memegang produk di depan layar.",
  ),
  archivePhoto(
    "IMG_20261011_151934.jpeg",
    960,
    1280,
    "Para peserta menyimak presentasi di ruang pertemuan TREN.",
  ),
  archivePhoto(
    "IMG_20261101_142801.jpeg",
    960,
    1280,
    "Peserta menyimak materi dari pembicara di depan ruangan.",
  ),
  archivePhoto(
    "IMG_20260927_142109.jpeg",
    1280,
    960,
    "Presenter memaparkan materi kepada peserta di ruang pertemuan TREN.",
  ),
  archivePhoto(
    "IMG_20261018_134918.jpeg",
    960,
    1280,
    "Peserta duduk mengikuti sesi sharing di ruang pertemuan TREN.",
  ),
  photoLibrary.bonusTen,
  archivePhoto(
    "IMG_20261018_151000.jpeg",
    960,
    1280,
    "Suasana diskusi peserta TREN di ruang pertemuan.",
  ),
  archivePhoto(
    "IMG_20261101_151745.jpeg",
    960,
    1280,
    "Presenter menjelaskan program potensi income TREN di depan layar.",
  ),
  archivePhoto(
    "IMG_20261018_140413.jpeg",
    960,
    1280,
    "Presenter menyampaikan materi di depan layar presentasi TREN.",
  ),
  archivePhoto(
    "IMG_20261011_153904.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN di depan layar paparan.",
  ),
  archivePhoto(
    "IMG_20260927_155153.jpeg",
    960,
    1280,
    "Presenter menjelaskan materi kepada peserta yang duduk di ruang pertemuan TREN.",
  ),
  archivePhoto(
    "IMG_20261018_135145.jpeg",
    960,
    1280,
    "Peserta menyimak paparan presenter dari deretan kursi.",
  ),
  photoLibrary.chairmanEleven,
  archivePhoto(
    "IMG_20261011_144604.jpeg",
    960,
    1280,
    "Presenter menyampaikan paparan di depan dinding logo TREN.",
  ),
  archivePhoto(
    "IMG_20261018_134921.jpeg",
    960,
    1280,
    "Dua peserta berbincang sebelum sesi presentasi dimulai.",
  ),
  archivePhoto(
    "IMG_20260927_154853.jpeg",
    1280,
    960,
    "Presenter menyampaikan paparan potensi income di depan layar TREN.",
  ),
  archivePhoto(
    "IMG_20261018_140638.jpeg",
    960,
    1280,
    "Presenter menjelaskan solusi TREN di depan layar kepada peserta.",
  ),
  archivePhoto(
    "IMG_20261011_145628.jpeg",
    960,
    1280,
    "Peserta bekerja di meja dekat dinding logo TREN.",
  ),
  archivePhoto(
    "IMG_20260927_162318.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN di depan layar paparan.",
  ),
  archivePhoto(
    "IMG_20261018_150225.jpeg",
    960,
    1280,
    "Presenter menyampaikan tanggapan di depan layar paparan TREN.",
  ),
  photoLibrary.logoChairsFour,
  archivePhoto(
    "IMG_20261011_152744.jpeg",
    960,
    1280,
    "Peserta mengikuti jalannya diskusi dari kursi kayu.",
  ),
  archivePhoto(
    "IMG_20261011_150318.jpeg",
    960,
    1280,
    "Penutupan sesi presentasi TREN dengan layar bertuliskan terima kasih.",
  ),
  archivePhoto(
    "IMG_20261101_142749.jpeg",
    960,
    1280,
    "Presenter menjelaskan program TREN di depan layar paparan.",
  ),
  archivePhoto(
    "IMG_20260927_142108.jpeg",
    1280,
    960,
    "Peserta menyimak presentasi TREN di ruang pertemuan berlatar dinding hitam.",
  ),
  archivePhoto(
    "IMG_20261018_150253.jpeg",
    960,
    1280,
    "Peserta mendengarkan pemaparan presenter di ruang pertemuan.",
  ),
  archivePhoto(
    "IMG_20261011_142522.jpeg",
    960,
    1280,
    "Presenter berbagi materi di depan layar TREN.",
  ),
  photoLibrary.ambassadorSix,
  archivePhoto(
    "IMG_20261011_150524.jpeg",
    960,
    1280,
    "Presenter menyampaikan paparan di depan layar TV TREN.",
  ),
  archivePhoto(
    "IMG_20261031_125838.jpeg",
    1280,
    960,
    "Suasana acara komunitas TREN di kedai dengan peserta di meja-meja kayu.",
  ),
  archivePhoto(
    "IMG_20261101_152804.jpeg",
    960,
    1280,
    "Peserta mengikuti jalannya acara dari kursi kayu di ruang pertemuan.",
  ),
  archivePhoto(
    "IMG_20261018_154003.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN di depan layar presentasi.",
  ),
  archivePhoto(
    "IMG_20261011_144722.jpeg",
    960,
    1280,
    "Peserta mengikuti sesi tanya jawab di ruang pertemuan TREN.",
  ),
  archivePhoto(
    "IMG_20260927_154910.jpeg",
    1280,
    960,
    "Presenter berdiskusi dengan peserta di depan layar paparan TREN.",
  ),
  archivePhoto(
    "IMG_20261011_143845.jpeg",
    960,
    1280,
    "Peserta menyimak materi sambil duduk di ruang pertemuan.",
  ),
  photoLibrary.audienceNine,
  archivePhoto(
    "IMG_20261101_143447.jpeg",
    960,
    1280,
    "Presenter memaparkan solusi TREN di depan peserta yang duduk.",
  ),
  archivePhoto(
    "IMG_20260927_155217.jpeg",
    1280,
    960,
    "Para peserta memperhatikan presentasi dari deretan kursi kayu.",
  ),
  archivePhoto(
    "IMG_20261011_144427.jpeg",
    960,
    1280,
    "Presentasi TREN berlangsung dengan peserta yang menyimak di depan layar.",
  ),
  archivePhoto(
    "IMG_20260927_162322.jpeg",
    1280,
    960,
    "Foto bersama peserta dan pembicara TREN dengan pose jempol di depan layar.",
  ),
  archivePhoto(
    "IMG_20261018_153058.jpeg",
    960,
    1280,
    "Presenter menyampaikan penjelasan di depan layar TREN.",
  ),
  archivePhoto(
    "IMG_20260927_151444.jpeg",
    1280,
    960,
    "Peserta menyimak paparan presenter di depan layar biru TREN.",
  ),
  archivePhoto(
    "IMG_20261018_145408.jpeg",
    960,
    1280,
    "Peserta dan pembicara berbagi giliran berbicara di depan layar presentasi.",
  ),
];
