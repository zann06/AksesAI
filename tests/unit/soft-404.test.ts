import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Regresi soft-404.
 *
 * `loading.tsx` di level rute membungkus halaman dalam boundary Suspense,
 * sehingga Next.js mulai mengalirkan respons (status 200) sebelum `notFound()`
 * dievaluasi. Akibatnya URL yang tidak ada membalas 200, dan karena root layout
 * mewariskan `robots: { index: true }`, respons bisa memuat `index, follow`
 * untuk halaman yang isinya tidak ada.
 *
 * Uji ini menjaga agar berkas `loading.tsx` tidak dikembalikan ke rute dinamis
 * publik, dan agar `generateMetadata` tetap menimpa `robots` untuk kasus
 * "tidak ditemukan".
 */

const root = join(import.meta.dirname, "..", "..");

function baca(relatif: string): string {
  return readFileSync(join(root, relatif), "utf8");
}

function ada(relatif: string): boolean {
  try {
    readFileSync(join(root, relatif));
    return true;
  } catch {
    return false;
  }
}

describe("soft-404 - loading.tsx tidak boleh ada di rute dinamis publik", () => {
  const ruteDinamis = [
    "src/app/(public)/info/[slug]/loading.tsx",
    "src/app/(public)/kategori/[slug]/loading.tsx",
    "src/app/(public)/kontributor/[username]/loading.tsx",
  ];

  for (const berkas of ruteDinamis) {
    it(`${berkas} tidak ada`, () => {
      expect(ada(berkas), `${berkas} memicu streaming dan merusak status 404`).toBe(false);
    });
  }

  it("loading.tsx di (public) juga tidak ada", () => {
    // Berkas ini membungkus SEMUA halaman publik, termasuk rute dinamis.
    expect(ada("src/app/(public)/loading.tsx")).toBe(false);
  });

  it("skeleton detail tidak dikembalikan sebagai loading.tsx rute", () => {
    // Skeleton di level rute memicu streaming dan merusak status 404.
    // Perbaikan ini menerima hilangnya skeleton di halaman detail; skeleton
    // untuk /info tetap ada lewat <Suspense> di dalam page.tsx.
    expect(ada("src/app/(public)/info/[slug]/loading.tsx")).toBe(false);
  });

  it("/info tetap punya skeleton internal lewat Suspense", () => {
    // UX direktori tidak dikorbankan: skeleton filter tetap ada di dalam
    // halaman, bukan di boundary loading.tsx.
    const isi = baca("src/app/(public)/info/page.tsx");
    expect(isi).toContain("Suspense");
    expect(isi).toContain("Skeleton");
  });
});

describe("soft-404 - noindex eksplisit untuk halaman tidak ditemukan", () => {
  it("not-found.tsx menimpa robots dari root layout", () => {
    const isi = baca("src/app/not-found.tsx");
    // Root layout mewariskan index:true; halaman 404 wajib menimpanya.
    expect(isi).toMatch(/robots:\s*\{\s*index:\s*false/);
    expect(isi).toContain("export const metadata");
  });

  it("detail entri menandai noindex untuk slug yang tidak ada", () => {
    const isi = baca("src/app/(public)/info/[slug]/page.tsx");
    // Kedua jalur "tidak ada" (pola invalid & entri tidak ditemukan) harus noindex.
    const jumlahNoindex = (isi.match(/robots:\s*\{\s*index:\s*false/g) ?? []).length;
    expect(jumlahNoindex).toBeGreaterThanOrEqual(2);
  });

  it("kontributor menandai noindex untuk username tidak valid & tidak ada", () => {
    const isi = baca("src/app/(public)/kontributor/[username]/page.tsx");
    const jumlahNoindex = (isi.match(/robots:\s*\{\s*index:\s*false/g) ?? []).length;
    expect(jumlahNoindex).toBeGreaterThanOrEqual(2);
  });

  it("kategori menandai noindex untuk kategori tidak dikenal", () => {
    const isi = baca("src/app/(public)/kategori/[slug]/page.tsx");
    expect(isi).toMatch(/robots:\s*\{\s*index:\s*false/);
  });
});

describe("soft-404 - halaman valid tetap punya canonical", () => {
  it("detail entri menyetel canonical ke slug-nya sendiri", () => {
    const isi = baca("src/app/(public)/info/[slug]/page.tsx");
    expect(isi).toContain("canonical");
    expect(isi).toMatch(/alternates/);
  });

  it("direktori /info tetap punya canonical", () => {
    const isi = baca("src/app/(public)/info/page.tsx");
    expect(isi).toMatch(/alternates:\s*\{\s*canonical/);
  });
});
