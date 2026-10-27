<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## AIMEMORY protocol (wajib)

- Sebelum mulai bekerja, baca `AIMEMORY.md` di root repo.
- Setelah setiap perubahan kode/data/fitur, **wajib update `AIMEMORY.md`** pada bagian yang relevan: status fitur, keputusan teknis, bug yang ditemukan, hasil QA, dan langkah berikutnya.
- Jangan menghapus konteks lama secara sembarangan. Tandai sebagai `SELESAI`, `BERUBAH`, atau `MASIH BERMASALAH` agar riwayat keputusan tetap terbaca.
- Jika menemukan bug baru, tulis juga di bagian **Known bugs / unfinished work** beserta file, gejala, dampak, dan saran perbaikan.
- `AIMEMORY.md` adalah memori kerja, bukan sumber kebenaran mutlak. Agent berikutnya **wajib memverifikasi ulang** kode, data, aset, dan hasil build/test sebelum mengambil kesimpulan.
- Jangan hanya mengandalkan dokumentasi lama di `README.md`, `FEATURE.md`, atau `Docs/`; dokumen tersebut bisa tertinggal dari implementasi terbaru.
