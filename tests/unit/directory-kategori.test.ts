import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Penjaga regresi filter kategori direktori.
 *
 * Bug yang dicegah: `getDirectory()` memfilter kategori dengan
 * `.eq("categories.slug", ...)` TANPA `!inner` pada select-nya. PostgREST
 * memperlakukan `categories.slug` sebagai parameter top-level yang tidak
 * dikenali, lalu MENGABAIKANNYA TANPA ERROR. Akibatnya:
 *
 *   1. Filter kategori hilang diam-diam — 8 halaman `/kategori/<slug>`
 *      semuanya menampilkan seluruh direktori (32 entri, isinya identik),
 *      padahal seharusnya 17/8/4/4/2/1/1/0.
 *   2. Embed `categories` tidak ter-resolve sehingga label kategori pada
 *      setiap kartu jatuh ke fallback "Lainnya".
 *
 * Tidak ada tes yang menangkapnya saat itu karena tak satu pun menguji hasil
 * query kategori. Tes ini membaca sumber langsung supaya kombinasi berbahaya
 * (filter `categories.slug` tanpa `!inner`) langsung ketahuan.
 */

const ROOT = join(__dirname, "..", "..");

function read(relativePath: string): string {
  return readFileSync(join(ROOT, relativePath), "utf8");
}

function readCode(relativePath: string): string {
  return read(relativePath)
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const QUERIES = "src/lib/programs/queries.ts";

describe("Direktori — filter kategori memakai !inner", () => {
  it("select khusus filter kategori memakai categories!inner", () => {
    const code = readCode(QUERIES);
    expect(code).toContain("categories!inner(name, slug)");
  });

  it("select default TIDAK memakai !inner (agar relasi kategori tetap opsional)", () => {
    const code = readCode(QUERIES);
    expect(code).toContain("categories(name, slug)");
  });

  it("fetchDirectory memilih select bergantung pada ada/tidaknya filter kategori", () => {
    const code = readCode(QUERIES);
    // Harus ada pemilihan dinamis, bukan selalu PUBLIC_PROGRAM_SELECT.
    expect(code).toMatch(/search\.kategori\s*\?\s*PUBLIC_PROGRAM_SELECT_FILTERED\s*:\s*PUBLIC_PROGRAM_SELECT/);
  });

  it("filter categories.slug selalu didampingi select ber-!inner", () => {
    const code = readCode(QUERIES);

    // Setiap kemunculan eq("categories.slug", ...) harus berada di berkas yang
    // juga memakai categories!inner. Bila seseorang menghapus `!inner` dari
    // select tanpa menghapus filternya, tes ini merah.
    const memakaiFilter = /\.eq\(\s*["']categories\.slug["']/.test(code);
    if (!memakaiFilter) return;

    expect(
      code.includes("categories!inner"),
      "Ada filter categories.slug tetapi tidak ada categories!inner — " +
        "PostgREST akan mengabaikan filternya tanpa error.",
    ).toBe(true);
  });

  it("komentar tidak lagi menjanjikan inner join tanpa mewujudkannya", () => {
    const code = readCode(QUERIES);
    // Regresi lama: komentar bilang "gunakan inner join tersaring" padahal
    // select-nya tanpa !inner.
    expect(code).not.toMatch(/inner join tersaring/i);
  });
});

describe("Sitemap — kategori selaras dengan halaman kategori", () => {
  /**
   * Regresi: sitemap pernah menghitung entri `verified` + `expired`, sedangkan
   * halaman kategori hanya menampilkan `verified` (status default). Akibatnya
   * kategori yang isinya HANYA entri kedaluwarsa tetap dikirim ke sitemap,
   * padahal halamannya kosong dan berakhir notFound(). Sitemap harus mengirim
   * URL yang isinya nyata.
   */
  it("daftar kategori sitemap hanya menghitung status yang benar-benar tampil", () => {
    const seo = readCode("src/lib/programs/seo.ts");

    const blok = seo.slice(
      seo.indexOf("listPublicCategoryPaths"),
      seo.indexOf("export type ProgramOgData"),
    );
    expect(blok.length).toBeGreaterThan(0);

    // Status halaman kategori adalah "verified" (default directorySearchSchema).
    expect(blok).toContain('eq("assistance_programs.status", "verified")');
    // Tidak boleh ikut menghitung expired untuk keperluan sitemap kategori.
    expect(blok).not.toMatch(/in\("assistance_programs\.status",\s*\[\s*"verified",\s*"expired"/);
  });

  it("halaman kategori kosong tidak memasang canonical", () => {
    const page = readCode("src/app/(public)/kategori/[slug]/page.tsx");

    // Harus ada pemeriksaan kosong SEBELUM canonical dipasang di metadata.
    const idxCek = page.indexOf("directory.items.length === 0");
    const idxCanonical = page.indexOf("alternates: { canonical:");
    expect(idxCek).toBeGreaterThan(-1);
    expect(idxCanonical).toBeGreaterThan(idxCek);
  });
});
