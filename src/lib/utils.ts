import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format tanggal panjang Bahasa Indonesia, contoh: "3 Maret 2026". */
export function formatDateID(
  value: string | Date | null | undefined,
): string | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

/** Format tanggal ringkas untuk tabel/log, contoh: "03/03/2026 14:05". */
export function formatDateTimeID(
  value: string | Date | null | undefined,
): string | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

/** Jumlah hari sejak tanggal (>= 0). */
export function daysSince(value: string | Date): number {
  const date = typeof value === "string" ? new Date(value) : value;
  const diff = Date.now() - date.getTime();
  return Math.max(0, Math.floor(diff / 86_400_000));
}

/** Batas verifikasi basi (hari) — lewat ini entri berbadge "Perlu cek ulang". */
export const VERIFICATION_STALE_DAYS = 90;

/**
 * Apakah verifikasi terakhir entri sudah melewati batas berkala.
 * verified_at kosong dianggap basi (harus dicek ulang).
 */
export function isVerificationStale(verifiedAt: string | null | undefined): boolean {
  if (!verifiedAt) return true;
  return daysSince(verifiedAt) >= VERIFICATION_STALE_DAYS;
}

/** Batas promo dianggap "hampir berakhir" (hari). */
export const PROMO_ENDING_SOON_DAYS = 3;

export type PromoState = "none" | "active" | "ending_soon" | "ended";

/**
 * Status promo berdasarkan tanggal berakhirnya.
 *
 * Dipakai halaman detail untuk menandai entri yang promonya sudah lewat.
 * Tanpa ini, entri tetap berlabel "Terverifikasi" meski promo-nya sudah habis:
 * status `verified` hanya berarti reviewer pernah memeriksa sumbernya, bukan
 * bahwa penawaran masih berlaku. Cron `expire_due_programs` baru menandai
 * `expired` setelah `end_date` lewat, jadi ada jeda yang bisa menyesatkan.
 *
 * Tanggal dihitung pada tenggat hari itu juga (akhir hari, zona Asia/Jakarta):
 * promo yang berakhir "hari ini" masih dianggap berlaku sampai hari berganti.
 */
export function promoState(
  promoEnd: string | null | undefined,
  now: Date = new Date(),
): PromoState {
  if (!promoEnd) return "none";

  const akhir = new Date(promoEnd);
  if (Number.isNaN(akhir.getTime())) return "none";

  // Akhir hari promo (23:59:59.999 waktu lokal server).
  const batas = new Date(akhir);
  batas.setHours(23, 59, 59, 999);

  const sisaMs = batas.getTime() - now.getTime();
  if (sisaMs < 0) return "ended";

  const sisaHari = Math.floor(sisaMs / 86_400_000);
  return sisaHari <= PROMO_ENDING_SOON_DAYS ? "ending_soon" : "active";
}
