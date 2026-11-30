import { describe, expect, it } from "vitest";

import { PROMO_ENDING_SOON_DAYS, promoState } from "@/lib/utils";

/**
 * Status promo pada halaman entri.
 *
 * Alasan fitur ini ada: status `verified` berarti reviewer pernah memeriksa
 * sumbernya, BUKAN bahwa penawaran masih berlaku. Cron `expire_due_programs`
 * baru menandai entri `expired` setelah `end_date` lewat, sehingga ada jeda
 * di mana entri tampak aktif padahal promonya sudah habis.
 */

// Tengah hari supaya pergeseran zona waktu tidak membuat tes rapuh.
const SEKARANG = new Date("2026-11-30T12:00:00+07:00");

describe("promoState — status promo", () => {
  it("tanpa tanggal berakhir mengembalikan 'none'", () => {
    expect(promoState(null, SEKARANG)).toBe("none");
    expect(promoState(undefined, SEKARANG)).toBe("none");
    expect(promoState("", SEKARANG)).toBe("none");
  });

  it("tanggal tidak valid dianggap 'none', bukan 'ended'", () => {
    // Lebih aman menampilkan tanpa badge daripada mengklaim promo sudah habis
    // berdasarkan tanggal yang tidak bisa diurai.
    expect(promoState("bukan-tanggal", SEKARANG)).toBe("none");
  });

  it("promo yang berakhir jauh di depan berstatus 'active'", () => {
    expect(promoState("2027-01-15", SEKARANG)).toBe("active");
  });

  it("promo yang berakhir hari ini MASIH berlaku (akhir hari)", () => {
    // Penting: promo "berakhir 30 November" harus tetap tampil berlaku
    // sepanjang 30 November, bukan hilang sejak 00:00.
    expect(promoState("2026-11-30", SEKARANG)).toBe("ending_soon");
  });

  it("promo yang berakhir kemarin berstatus 'ended'", () => {
    expect(promoState("2026-11-29", SEKARANG)).toBe("ended");
  });

  it("promo dalam ambang hari dianggap 'ending_soon'", () => {
    const besok = new Date(SEKARANG);
    besok.setDate(besok.getDate() + PROMO_ENDING_SOON_DAYS);
    const iso = besok.toISOString().slice(0, 10);
    expect(promoState(iso, SEKARANG)).toBe("ending_soon");
  });

  it("promo lewat ambang hari berstatus 'active'", () => {
    const nanti = new Date(SEKARANG);
    nanti.setDate(nanti.getDate() + PROMO_ENDING_SOON_DAYS + 2);
    const iso = nanti.toISOString().slice(0, 10);
    expect(promoState(iso, SEKARANG)).toBe("active");
  });

  it("menerima timestamp ISO lengkap, bukan hanya tanggal", () => {
    expect(promoState("2026-11-29T10:00:00.000Z", SEKARANG)).toBe("ended");
  });
});
