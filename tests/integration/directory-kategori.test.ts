import { beforeAll, describe, expect, it } from "vitest";

import { anonClient, createTestUser, isLocalSupabaseUp, serviceClient, type TestUser } from "../rls/helpers";

/**
 * Regresi filter kategori direktori — diuji terhadap PostgREST NYATA.
 *
 * Bug nyata yang pernah terjadi: `getDirectory()` memakai
 * `.eq("categories.slug", ...)` tanpa `!inner` pada select. PostgREST
 * mengabaikan parameter yang tidak dikenali TANPA error, jadi filter kategori
 * hilang diam-diam: semua halaman `/kategori/<slug>` menampilkan seluruh
 * direktori, dan embed kategori jadi null sehingga label kartu jatuh ke
 * "Lainnya".
 *
 * Tes unit hanya bisa memeriksa bentuk kode; tes ini membuktikan perilaku
 * PostgREST-nya, sehingga kesalahan yang sama tidak bisa lolos lagi.
 *
 * Butuh Supabase lokal (`supabase start` + `db reset`). Di-skip bila tidak ada.
 */

const SELECT_PLAIN = "id, slug, categories(name, slug)";
const SELECT_INNER = "id, slug, categories!inner(name, slug)";

describe("Regresi — filter kategori direktori (PostgREST nyata)", () => {
  let up = false;
  let kontributor: TestUser;
  let slugA = "";
  let slugB = "";
  let slugEntriA = "";
  let slugEntriB = "";

  beforeAll(async () => {
    up = await isLocalSupabaseUp();
    if (!up) {
      console.warn("⚠ Supabase lokal tidak berjalan — tes filter kategori di-skip.");
      return;
    }

    const admin = serviceClient();
    const suffix = Date.now().toString(36);

    slugA = `uji-kat-a-${suffix}`;
    slugB = `uji-kat-b-${suffix}`;
    slugEntriA = `entri-uji-kat-a-${suffix}`;
    slugEntriB = `entri-uji-kat-b-${suffix}`;

    // Dua kategori berbeda + satu entri terbit di masing-masing, supaya hasil
    // filter bisa dibedakan dengan tegas.
    const { error: katError } = await admin.from("categories").insert([
      { name: `Uji Kategori A ${suffix}`, slug: slugA, is_active: true },
      { name: `Uji Kategori B ${suffix}`, slug: slugB, is_active: true },
    ]);
    if (katError) throw new Error(`Gagal membuat kategori uji: ${katError.message}`);

    const { data: kats, error: bacaKatError } = await admin
      .from("categories")
      .select("id, slug")
      .in("slug", [slugA, slugB]);
    if (bacaKatError) throw new Error(`Gagal membaca kategori uji: ${bacaKatError.message}`);
    const idA = kats!.find((k) => k.slug === slugA)!.id;
    const idB = kats!.find((k) => k.slug === slugB)!.id;

    // Profil dibuat otomatis oleh trigger handle_new_user saat user uji dibuat.
    kontributor = await createTestUser("katdir");

    const { error: progError } = await admin.from("assistance_programs").insert([
      {
        title: `Entri Uji Kategori A ${suffix}`,
        slug: slugEntriA,
        description:
          "Entri uji untuk membuktikan filter kategori bekerja dengan benar pada PostgREST.",
        category_id: idA,
        organizer: "Uji",
        contributor_id: kontributor.id,
        access_type: "api",
        status: "verified",
        verified_at: new Date().toISOString(),
      },
      {
        title: `Entri Uji Kategori B ${suffix}`,
        slug: slugEntriB,
        description:
          "Entri uji kedua pada kategori berbeda untuk memastikan hasil filter tidak tercampur.",
        category_id: idB,
        organizer: "Uji",
        contributor_id: kontributor.id,
        access_type: "api",
        status: "verified",
        verified_at: new Date().toISOString(),
      },
    ]);
    if (progError) throw new Error(`Gagal membuat entri uji: ${progError.message}`);
  });

  it("TANPA !inner: filter categories.slug DIABAIKAN dan embed jadi null (dokumentasi bug)", async () => {
    if (!up) return;
    const anon = anonClient();

    const { data, error } = await anon
      .from("assistance_programs")
      .select(SELECT_PLAIN)
      .eq("categories.slug", slugA);

    // PostgREST tidak melempar error — inilah yang membuat bug tidak terlihat.
    expect(error).toBeNull();
    expect(data).toBeTruthy();

    // Baris dari kategori B ikut terbawa: filter tidak bekerja sama sekali.
    const slugs = (data ?? []).map((row) => row.slug);
    expect(slugs).toContain(slugEntriB);

    // Embed kategori tidak ter-resolve → null → label kartu jadi "Lainnya".
    expect((data ?? []).some((row) => row.categories === null)).toBe(true);
  });

  it("DENGAN !inner: hanya baris kategori yang diminta, dan label kategori terisi", async () => {
    if (!up) return;
    const anon = anonClient();

    const { data, error } = await anon
      .from("assistance_programs")
      .select(SELECT_INNER)
      .eq("categories.slug", slugA);

    expect(error).toBeNull();
    expect(data).toBeTruthy();

    const slugs = (data ?? []).map((row) => row.slug);
    expect(slugs).toContain(slugEntriA);
    expect(slugs).not.toContain(slugEntriB);

    // Semua baris berasal dari kategori A dan labelnya terisi (bukan "Lainnya").
    const kategoriSlugs = (data ?? []).map(
      (row) => (row.categories as unknown as { slug: string }).slug,
    );
    expect(kategoriSlugs.length).toBeGreaterThan(0);
    expect(kategoriSlugs.every((s) => s === slugA)).toBe(true);
    expect((data ?? []).every((row) => row.categories !== null)).toBe(true);
  });

  it("DENGAN !inner: kategori tanpa entri mengembalikan nol baris, bukan seluruh direktori", async () => {
    if (!up) return;
    const anon = anonClient();
    const suffix = Date.now().toString(36);

    const { data, error } = await anon
      .from("assistance_programs")
      .select(SELECT_INNER)
      .eq("categories.slug", `kategori-kosong-${suffix}`);

    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(0);
  });
});
