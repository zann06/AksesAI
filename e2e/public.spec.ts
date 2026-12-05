import { test, expect } from "@playwright/test";

/**
 * E2E alur PUBLIK (tanpa login): beranda, direktori, detail, halaman statis,
 * 404, dan metadata keamanan dasar.
 */

test.describe("Halaman publik", () => {
  test("beranda tampil dengan hero & navigasi", async ({ page }) => {
    const res = await page.goto("/");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("banner")).toBeVisible();
  });

  test("direktori /info dapat dimuat & menampilkan hasil atau empty state", async ({
    page,
  }) => {
    const res = await page.goto("/info");
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Entah ada kartu info atau empty state — keduanya sah.
    const main = page.getByRole("main");
    await expect(main).toBeVisible();
  });

  test("pencarian direktori menerima query", async ({ page }) => {
    await page.goto("/info?q=groq");
    expect(page.url()).toContain("q=groq");
    await expect(page.getByRole("main")).toBeVisible();
  });

  test("halaman statis utama dapat dimuat", async ({ page }) => {
    for (const path of ["/tentang", "/panduan", "/kebijakan-privasi"]) {
      const res = await page.goto(path);
      expect(res?.status(), `status ${path}`).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("halaman login dapat dimuat", async ({ page }) => {
    const res = await page.goto("/login");
    expect(res?.status()).toBe(200);
    // Tombol masuk via GitHub tersedia (SVG inline).
    await expect(page.getByRole("button", { name: /github/i })).toBeVisible();
  });

  /**
   * Status HTTP 404 kini DIPERIKSA, bukan diabaikan.
   *
   * Sebelumnya rute publik memakai `loading.tsx` di level rute. Berkas itu
   * membungkus seluruh halaman dalam boundary Suspense, sehingga Next.js 16
   * mulai mengalirkan respons (status 200 terkirim) sebelum `notFound()`
   * dievaluasi. Akibatnya URL sampah membalas 200 - dan karena root layout
   * mewariskan `robots: { index: true, follow: true }`, respons itu bisa
   * memuat tiga tag robots sekaligus dengan urutan yang berubah-ubah antar
   * request. Crawler yang berhenti di tag pertama membaca "index, follow"
   * untuk halaman yang isinya tidak ada.
   *
   * Perbaikannya: skeleton dipindah dari `loading.tsx` ke komponen biasa
   * (`ProgramDetailSkeleton`) dan `notFound()` dipanggil sebelum streaming
   * dimulai. `generateMetadata` juga menimpa `robots` secara eksplisit agar
   * tidak mewarisi `index, follow` dari root layout.
   */
  test("slug info tak dikenal → HTTP 404, UI 404, noindex", async ({ page }) => {
    const res = await page.goto("/info/tidak-ada-info-ini-xyz");
    expect(res?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: /halaman tidak ditemukan/i }),
    ).toBeVisible();
    // SEMUA tag robots harus noindex - tidak boleh ada "index, follow" yang
    // bocor dari root layout, karena urutan tag tidak dijamin.
    const robots = await page
      .locator('meta[name="robots"]')
      .evaluateAll((els) => els.map((e) => e.getAttribute("content") ?? ""));
    expect(robots.length).toBeGreaterThan(0);
    for (const nilai of robots) expect(nilai).toMatch(/noindex/i);
    // Tidak boleh ada canonical yang menunjuk slug palsu.
    expect(await page.locator('link[rel="canonical"]').count()).toBe(0);
  });

  test("kategori tak dikenal → HTTP 404 & UI 404", async ({ page }) => {
    const res = await page.goto("/kategori/tidak-ada-kategori-xyz");
    expect(res?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: /halaman tidak ditemukan/i }),
    ).toBeVisible();
  });

  test("kontributor tak dikenal → HTTP 404 & UI 404", async ({ page }) => {
    const res = await page.goto("/kontributor/tidak-ada-kontributor-xyz");
    expect(res?.status()).toBe(404);
    await expect(
      page.getByRole("heading", { name: /halaman tidak ditemukan/i }),
    ).toBeVisible();
  });

  test("halaman valid tetap 200 dengan canonical sendiri", async ({ page }) => {
    const res = await page.goto("/info");
    expect(res?.status()).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      /\/info$/,
    );
  });

  test("header keamanan terkirim pada respons HTML", async ({ page }) => {
    const res = await page.goto("/");
    const headers = res?.headers() ?? {};
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("skip link dapat memindahkan fokus ke konten utama", async ({ page }) => {
    await page.goto("/");
    // Tekan Tab — elemen pertama yang fokusable adalah skip link.
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
    expect(focused.toLowerCase()).toMatch(/lewati|skip/);
  });
});

test.describe("Akses tanpa sesi", () => {
  test("rute terproteksi mengarahkan ke /login", async ({ page }) => {
    for (const path of ["/dashboard", "/review", "/admin"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login/);
    }
  });
});
