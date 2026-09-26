import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="inner-page container">
      <div className="page-intro">
        <h1>
          Halaman belum
          <br />
          ditemukan.
        </h1>
        <p>Mari kembali ke tempat cerita dimulai.</p>
        <Link href="/" className="button button-primary">
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}
