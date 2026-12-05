import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { TableOrdering } from "./TableOrdering";
import s from "./meja.module.css";

export const metadata: Metadata = {
  title: "Pesan dari Meja",
  description:
    "Pilih menu, bayar dengan QRIS atau di kasir, dan pesanan diantar ke mejamu.",
};

export const viewport: Viewport = {
  themeColor: "#f2ece2",
  viewportFit: "cover",
};

// Token berasal dari QR di meja. Semua data meja dibaca klien lewat API supaya
// status buka dan pesanan tidak pernah ter-cache di server.
export default async function TablePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <main id="main" className={s.page} data-bare-page="">
      <Suspense
        fallback={
          <p className={s.loading} role="status">
            Menyiapkan mejamu…
          </p>
        }
      >
        <TableOrdering key={token} token={token} />
      </Suspense>
      <noscript>
        <p className={s.loading}>
          Pemesanan dari meja membutuhkan JavaScript. Silakan pesan langsung di
          kasir.
        </p>
      </noscript>
    </main>
  );
}
