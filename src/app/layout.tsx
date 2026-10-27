import type { Metadata } from "next";
import localFont from "next/font/local";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Shared";
import "./globals.css";
import "./world.css";

const outfit = localFont({
  src: [
    {
      path: "../assets/fonts/outfit-latin-300-normal.woff2",
      weight: "300",
      style: "normal",
    },
    {
      path: "../assets/fonts/outfit-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "../assets/fonts/outfit-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "../assets/fonts/outfit-latin-600-normal.woff2",
      weight: "600",
      style: "normal",
    },
  ],
  variable: "--font-outfit",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Tentang Kopi by TREN · Tangerang Selatan",
    template: "%s · Tentang Kopi by TREN",
  },
  description:
    "Kopi, pertemuan, dan percakapan. Kenali Tentang Kopi by TREN, menu, serta lokasi kedai di Tangerang Selatan.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={outfit.variable} suppressHydrationWarning>
      <head>
        {/* Tandai JS aktif sebelum paint agar keadaan awal intro tidak berkedip. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js')",
          }}
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Lewati ke konten
        </a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
