// Ikon konfirmasi WhatsApp: biji kopi berbentuk gelembung chat dengan celah
// diagonal dan uap/daun keemasan. `tone` menyesuaikan warna isi dengan latar
// tombol (terang di tombol gelap, gelap di tombol terang).
const BEAN_UPPER =
  "M6.4 23.8 C3.2 21.4 2.4 17 3.8 13.2 C5.8 7.6 11 4.4 16.2 4.8 C19.8 5.1 22.6 6.5 24.4 8.6 C22.2 8 20 8.5 18 9.8 C15.4 11.5 13.8 14.2 12.2 17 C10.6 19.8 8.8 22 6.4 23.8 Z";
const BEAN_LOWER =
  "M25.2 9.8 C27.3 12.4 28.4 16 27.5 19.9 C26.1 25.8 21.1 29.6 15.2 29.4 C12.8 29.4 11.4 29.2 10.4 28.9 C7.4 30.2 4 30.7 1.5 30.2 C3.2 28.4 5.2 26.8 7.5 25.2 C9.7 23.2 11.6 20.8 13.2 18.1 C14.8 15.5 16.4 12.9 18.8 11 C20.8 9.4 23.2 8.8 25.2 9.8 Z";
const STEAM =
  "M24.7 9.1 C23.8 7.3 24.1 5 25.2 3.4 C26 2.2 27 1.4 28.3 1 C28.3 2.6 28 4 27.5 5.1 C28.4 4.5 29.2 3.7 29.8 2.7 C30.1 4.7 29.6 6.5 28.5 7.8 C27.7 8.8 26.5 9.4 24.7 9.1 Z";

export function CoffeeChatIcon({
  size = 24,
  tone = "on-dark",
}: {
  size?: number;
  tone?: "on-dark" | "on-light";
}) {
  const body = tone === "on-dark" ? "#f5f2ec" : "#2b1e17";
  const steam = tone === "on-dark" ? "#c9a45c" : "#c9a27a";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path d={BEAN_UPPER} fill={body} />
      <path d={BEAN_LOWER} fill={body} />
      <path d={STEAM} fill={steam} />
    </svg>
  );
}
