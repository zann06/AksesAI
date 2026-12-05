import type { Metadata } from "next";
import Link from "next/link";

import { NotFoundIllustration } from "@/components/not-found-illustration";
import { buttonVariants } from "@/components/ui/button";

/**
 * Metadata untuk halaman 404.
 *
 * Wajib ada di sini, bukan hanya di root layout. Root layout mendeklarasikan
 * `robots: { index: true, follow: true }`, dan nilai itu DIWARISI oleh setiap
 * halaman yang tidak menimpanya. Tanpa penimpaan ini, satu respons 404 bisa
 * memuat tiga tag `<meta name="robots">` sekaligus ("index, follow" dari
 * layout + dua "noindex" dari boundary not-found) dengan urutan yang
 * berubah-ubah antar request - crawler yang berhenti di tag pertama akan
 * membaca "index, follow" untuk URL yang isinya tidak ada.
 */
export const metadata: Metadata = {
  title: "Halaman tidak ditemukan",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="relative flex min-h-[60vh] flex-col items-center justify-center overflow-hidden px-4 py-16 text-center">
      {/* Latar dekoratif: grid halus yang memudar, tidak mengganggu teks. */}
      <div
        aria-hidden="true"
        className="bg-grid-soft pointer-events-none absolute inset-0 opacity-60"
      />

      <div className="relative flex flex-col items-center">
        <NotFoundIllustration />

        <p className="mt-2 text-sm font-semibold tracking-wide text-primary">404</p>
        <h1 className="mt-1.5 text-2xl font-bold sm:text-3xl">Halaman tidak ditemukan</h1>
        <p className="mt-2 max-w-md text-balance text-muted-foreground">
          Halaman yang Anda cari mungkin sudah dipindahkan, diarsipkan, atau tidak
          pernah ada. Coba kembali ke direktori untuk menemukan informasi lain.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/info" className={buttonVariants()}>
            Buka direktori
          </Link>
          <Link href="/" className={buttonVariants({ variant: "secondary" })}>
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </div>
  );
}
