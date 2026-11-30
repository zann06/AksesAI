import "server-only";

import { unstable_cache } from "next/cache";

import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAnonClient } from "@/lib/supabase/server";
import { TAG_PROGRAMS_PUBLIC } from "@/lib/cache-tags";
import {
  rankTopContributors,
  TOP_CONTRIBUTORS_LIMIT,
  type RawTopContributorRow,
  type TopContributor,
} from "./seo-rank";

export { TOP_CONTRIBUTORS_LIMIT, type TopContributor };

/**
 * Data pendukung SEO: sitemap, gambar Open Graph, dan bukti sosial.
 * Semua query memakai client anon (RLS berlaku) dan hanya menyentuh
 * entri berstatus verified/expired.
 *
 * Tag cache memakai konstanta `TAG_PROGRAMS_PUBLIC` yang sama dengan direktori.
 * Sebelumnya modul ini memakai string `"programs-public"` (tanda hubung)
 * sedangkan direktori memakai `"programs:public"` (titik dua) — aksi yang
 * merevalidasi satu tag tidak pernah menyegarkan satunya, sehingga sitemap &
 * kartu OG terus menyajikan data lama. Satu konstanta menghilangkan kelas bug
 * ini sepenuhnya.
 */

export type PublicProgramPath = {
  slug: string;
  updatedAt: string | null;
};

export const listPublicProgramPaths = unstable_cache(
  async (): Promise<PublicProgramPath[]> => {
    if (!isSupabaseConfigured()) return [];

    const supabase = createSupabaseAnonClient();
    const { data, error } = await supabase
      .from("assistance_programs")
      .select("slug, updated_at")
      .in("status", ["verified", "expired"])
      .order("updated_at", { ascending: false, nullsFirst: false })
      .limit(5000);

    if (error) {
      console.error("[seo] Daftar slug gagal:", error.message);
      return [];
    }
    return ((data ?? []) as Array<{ slug: string; updated_at: string | null }>).map(
      (row) => ({ slug: row.slug, updatedAt: row.updated_at }),
    );
  },
  ["seo-program-paths"],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);

/**
 * Slug kategori yang punya minimal satu entri yang BENAR-BENAR TAMPIL di
 * halaman kategori, untuk sitemap.
 *
 * Dua hal yang harus selaras dengan `getDirectory()`:
 *
 * 1. Hanya kategori aktif — RLS `categories_read` menyembunyikan sisanya.
 * 2. Hanya status `verified`. Halaman kategori memakai filter status default
 *    (`verified`), sama seperti `/info`. Sebelumnya fungsi ini ikut menghitung
 *    `expired`, sehingga kategori yang isinya HANYA entri kedaluwarsa tetap
 *    masuk sitemap padahal halamannya kosong (soft-404). Sitemap harus
 *    mengirim URL yang isinya nyata, bukan yang akan ditolak `notFound()`.
 *
 * Memakai embed `!inner` agar penyaringan terjadi di database: tanpa `!inner`,
 * filter relasi diabaikan PostgREST tanpa error.
 */
export const listPublicCategoryPaths = unstable_cache(
  async (): Promise<string[]> => {
    if (!isSupabaseConfigured()) return [];

    const supabase = createSupabaseAnonClient();
    const { data, error } = await supabase
      .from("categories")
      .select("slug, assistance_programs!inner(status)")
      .eq("is_active", true)
      .eq("assistance_programs.status", "verified");

    if (error) {
      console.error("[seo] Daftar kategori gagal:", error.message);
      return [];
    }

    const slugs = new Set<string>();
    for (const row of (data ?? []) as Array<{ slug: string }>) {
      if (row.slug) slugs.add(row.slug);
    }
    return [...slugs].sort();
  },
  ["seo-category-paths"],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);

export type ProgramOgData = {
  title: string;
  provider: string | null;
  status: string;
};

export const getProgramForOg = unstable_cache(
  async (slug: string): Promise<ProgramOgData | null> => {
    if (!isSupabaseConfigured()) return null;

    const supabase = createSupabaseAnonClient();
    const { data, error } = await supabase
      .from("assistance_programs")
      .select("title, provider, status")
      .eq("slug", slug)
      .in("status", ["verified", "expired"])
      .maybeSingle();

    if (error || !data) return null;
    return data as ProgramOgData;
  },
  ["seo-program-og"],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);

/**
 * Username kontributor yang punya minimal satu entri publik, untuk sitemap.
 *
 * Sebelumnya halaman `/kontributor/<nama>` tidak pernah masuk sitemap sama
 * sekali, padahal halaman itu publik dan punya metadata sendiri. Akibatnya
 * Google hanya menemukannya lewat tautan (dan tautan itu pun baru ada setelah
 * kontributor masuk daftar "paling aktif" di beranda).
 *
 * Definisi "punya entri publik" disamakan dengan `getContributor`
 * (`verified` + `expired`) agar sitemap tidak mengirim URL yang berujung 404.
 * Username yang sudah dihapus (`is_deleted`) tetap disaring oleh RLS profil.
 */
export const listPublicContributorPaths = unstable_cache(
  async (): Promise<string[]> => {
    if (!isSupabaseConfigured()) return [];

    const supabase = createSupabaseAnonClient();
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "github_username, assistance_programs!assistance_programs_contributor_id_fkey!inner(status)",
      )
      .in("assistance_programs.status", ["verified", "expired"]);

    if (error) {
      console.error("[seo] Daftar kontributor gagal:", error.message);
      return [];
    }

    const names = new Set<string>();
    for (const row of (data ?? []) as Array<{ github_username: string | null }>) {
      if (row.github_username) names.add(row.github_username);
    }
    return [...names].sort();
  },
  ["seo-contributor-paths"],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);

/**
 * Kontributor paling aktif berdasarkan entri publik (verified/expired).
 * Mengembalikan array kosong bila DB tidak dikonfigurasi / kosong.
 *
 * Definisi "terverifikasi" di sini sengaja SAMA dengan halaman
 * `/kontributor/[username]` (`./contributors.ts`): `verified` + `expired`.
 * Sebelumnya beranda hanya menghitung `verified`, sehingga angka di beranda dan
 * angka di halaman profil orang yang sama bisa berbeda — entri yang promonya
 * sudah lewat tetap kontribusi yang sah.
 *
 * Pengurutan & pemotongan tinggal di `./seo-rank` agar dapat diuji tanpa
 * memuat `server-only` / koneksi database.
 */
export const getTopContributors = unstable_cache(
  async (limit: number = TOP_CONTRIBUTORS_LIMIT): Promise<TopContributor[]> => {
    if (!isSupabaseConfigured()) return [];

    const supabase = createSupabaseAnonClient();
    // profiles punya DUA FK ke assistance_programs (contributor & reviewer),
    // jadi nama relasi wajib eksplisit agar PostgREST tidak ambigu.
    //
    // Batas 200 dihapus: `.limit()` di sini berlaku pada baris yang BELUM
    // terurut (PostgREST menghitung agregat lalu memotong), sehingga begitu
    // profil melewati 200, kontributor paling aktif bisa terbuang secara acak.
    // Yang perlu dibatasi adalah hasil di memori (`rankTopContributors`), bukan
    // baris mentahnya.
    const { data, error } = await supabase
      .from("profiles")
      .select(
        "github_username, github_avatar, assistance_programs!assistance_programs_contributor_id_fkey!inner(count)",
      )
      .in("assistance_programs.status", ["verified", "expired"]);

    if (error) {
      console.error("[seo] Top kontributor gagal:", error.message);
      return [];
    }

    return rankTopContributors((data ?? []) as RawTopContributorRow[], limit);
  },
  ["seo-top-contributors", String(TOP_CONTRIBUTORS_LIMIT)],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);

export type DirectoryStats = {
  /** Entri yang masih berlaku. */
  aktif: number;
  /** Entri yang promonya sudah lewat / ditandai kedaluwarsa. */
  kedaluwarsa: number;
  /** Jumlah kontributor yang punya minimal satu entri terverifikasi. */
  kontributor: number;
  /** Jumlah sumber resmi yang tercatat di seluruh entri publik. */
  sumber: number;
};

/**
 * Angka ringkas direktori untuk pita statistik di beranda.
 *
 * Mengapa `count` + `head: true` dan bukan mengambil barisnya: yang dibutuhkan
 * hanya jumlah, dan PostgREST menghitung di server tanpa mengirim data. Untuk
 * jumlah sumber & kontributor, angkanya hanya bisa didapat dari sisi klien
 * (`sources` tidak punya agregat), jadi query-nya dibatasi kolom yang sangat
 * kecil dan dibatasi RLS yang sama.
 *
 * Mengembalikan `null` bila DB tidak dikonfigurasi atau query gagal — beranda
 * lalu menyembunyikan pitanya alih-alih menampilkan angka nol yang menyesatkan
 * (pelajaran dari badge GitHub: "0" terbaca sebagai fakta, bukan kegagalan).
 */
export const getDirectoryStats = unstable_cache(
  async (): Promise<DirectoryStats | null> => {
    if (!isSupabaseConfigured()) return null;

    const supabase = createSupabaseAnonClient();

    const [aktif, kedaluwarsa, sumber, kontributor] = await Promise.all([
      supabase
        .from("assistance_programs")
        .select("*", { count: "exact", head: true })
        .eq("status", "verified"),
      supabase
        .from("assistance_programs")
        .select("*", { count: "exact", head: true })
        .eq("status", "expired"),
      // Sumber hanya dihitung untuk entri yang tampil di direktori.
      supabase
        .from("sources")
        .select("id, assistance_programs!inner(status)", {
          count: "exact",
          head: true,
        })
        .in("assistance_programs.status", ["verified", "expired"]),
      supabase
        .from("profiles")
        .select(
          "github_username, assistance_programs!assistance_programs_contributor_id_fkey!inner(count)",
          { count: "exact" },
        )
        .eq("assistance_programs.status", "verified")
        .limit(500),
    ]);

    const failed = [aktif, kedaluwarsa, sumber, kontributor].find((r) => r.error);
    if (failed) {
      console.error("[seo] Statistik direktori gagal:", failed.error?.message);
      return null;
    }

    return {
      aktif: aktif.count ?? 0,
      kedaluwarsa: kedaluwarsa.count ?? 0,
      sumber: sumber.count ?? 0,
      kontributor: kontributor.count ?? 0,
    };
  },
  ["seo-directory-stats"],
  { revalidate: 300, tags: [TAG_PROGRAMS_PUBLIC] },
);
