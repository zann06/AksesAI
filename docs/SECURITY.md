# Catatan Keamanan Internal AksesAI

Dokumen ini adalah **rujukan teknis** untuk keputusan keamanan di dalam kode.
Untuk kebijakan pelaporan kerentanan, lihat [`SECURITY.md`](../SECURITY.md) di
akar repo.

> [!IMPORTANT]
> Dokumen ini tidak memuat rahasia. Jangan pernah menambahkan kunci, token,
> atau data pengguna ke sini — repo ini publik.

Berkas kode merujuk ke bagian bernomor di bawah ini (mis. `docs/SECURITY.md §7`
pada `src/lib/security/rate-limit.ts`). **Nomor bagian dipertahankan** agar
rujukan di kode tetap valid.

| § | Topik | Dirujuk oleh |
|---|---|---|
| 1 | Data pribadi & minimalisasi data | `ip-hash.ts`, `sensitive-scan.ts`, `0002_core_tables.sql` |
| 2 | Sesi & otorisasi | `session.ts` |
| 3 | Row Level Security | `session.ts`, `0005_rls_policies.sql` |
| 4 | Escape JSON-LD (anti-XSS) | — |
| 5 | Validasi URL sumber (anti-SSRF) | `ssrf-guard.ts` |
| 6 | Audit log append-only | — |
| 7 | Rate limiting | `rate-limit.ts` |
| 8 | Header keamanan | `next.config.ts` |
| 9 | Cron | — |

---

## §1 — Data pribadi & minimalisasi data

**Berkas:** [`src/lib/security/ip-hash.ts`](../src/lib/security/ip-hash.ts),
[`src/lib/security/sensitive-scan.ts`](../src/lib/security/sensitive-scan.ts)

### Email tidak disalin

Email dari GitHub **tidak disalin** ke `profiles` dan tidak ditampilkan. Yang
disimpan hanya `github_username`, avatar, URL profil, dan bio publik.

### IP tidak pernah disimpan mentah

Yang disimpan hanya `sha256(salt + purpose + ip)`.

- `IP_HASH_SALT` wajib ada; tanpa itu fungsi melempar error dan permintaan
  ditolak (fail-closed), bukan diam-diam menyimpan IP mentah.
- `purpose` memisahkan hash per fitur (mis. `report`), sehingga hash dari satu
  fitur tidak bisa dicocokkan dengan fitur lain.
- Hash dipakai untuk rate limiting dan dibersihkan cron `/api/cron/cleanup`.

### Pemindaian data sensitif

Ini **lapis tambahan**, bukan pengganti strategi privasi. UI mendidik pengguna
untuk tidak menulis data pribadi, dan reviewer tetap memeriksa manual.

Yang benar-benar dideteksi (berbasis pola angka, bukan kata kunci):

| Pola | Jenis | Contoh tertangkap |
|---|---|---|
| 16 digit, dengan/tanpa pemisah | `nik` | `3201234567890123`, `3201 2345 6789 0123` |
| 10–16 digit | `rekening` | `1234567890123` |

**Batas yang disengaja:** pemindai **tidak** mendeteksi API key berbentuk teks
(`sk-…`, `ghp_…`), token `Bearer`, kata sandi, alamat email, atau foto. Jangan
mengklaim sebaliknya di UI maupun dokumentasi. Pesan hasil pemindaian **tidak
pernah** mengulang nilai yang terdeteksi — hanya menyebut jenisnya.

Diterapkan di dua tempat:
- [`src/app/api/reports/route.ts`](../src/app/api/reports/route.ts) — laporan publik
- [`src/app/dashboard/kontribusi/actions.ts`](../src/app/dashboard/kontribusi/actions.ts) — form kontribusi

---

## §2 — Sesi & otorisasi

**Berkas:** [`src/lib/auth/session.ts`](../src/lib/auth/session.ts)

- Role dibaca dari **database**, bukan dari klaim JWT. Login GitHub hanya
  memberi role `member`.
- Perubahan status program hanya lewat RPC `security definer` di server; klien
  tidak dapat menulis kolom status secara langsung.
- Reviewer tidak dapat meninjau kiriman sendiri — ditegakkan di database pada
  `claim_program`, `request_revision`, dan `verify_program`
  (`supabase/migrations/20260101000006_rpc_review.sql`).

---

## §3 — Row Level Security

**Berkas:** `supabase/migrations/20260101000005_rls_policies.sql`

Prinsip: **default-deny**, semua tabel di-RLS-kan.

- `rate_limit_buckets` dan `program_feedback` punya **0 policy** — hanya lewat RPC.
- `user_roles`, `moderation_logs`, dan `contribution_history` tidak punya policy
  tulis untuk klien — hanya lewat RPC `security definer`.
- Tidak ada policy `delete` untuk data katalog. Satu-satunya policy ber-aksi
  `all` adalah `sources_owner_write`, dan itu pun dibatasi `using`/`with check`
  ke program milik kontributor yang berstatus `draft` atau `needs_changes`.
- Seluruh 42 fungsi `security definer` memakai `set search_path`.

---

## §4 — Escape JSON-LD (anti-XSS)

**Berkas:** [`src/lib/security/json-ld.ts`](../src/lib/security/json-ld.ts)

HTML parser menutup `<script>` pada kemunculan pertama `</script`. Tanpa escape,
judul entri berisi `</script><img src=x onerror=...>` dapat menutup tag lebih
awal dan menyisipkan HTML.

Perbaikan: semua `<` di-escape menjadi `\u003c` (escape sequence JSON yang
setara secara semantik). Ini juga menutup jalur `<!--`, yang di dalam `<script>`
membuat parser masuk mode escaped sehingga `</script>` di dalamnya diabaikan.

Tidak ada `dangerouslySetInnerHTML` untuk konten pengguna.

---

## §5 — Validasi URL sumber (anti-SSRF)

**Berkas:** [`src/lib/security/ssrf-guard.ts`](../src/lib/security/ssrf-guard.ts)

Aplikasi **tidak** melakukan fetch ke URL sumber dari server. Fungsi ini tetap
menolak alamat privat agar tautan yang ditampilkan tidak mengarah ke jaringan
internal, dan tetap aman bila kelak ada pengecekan tautan otomatis.

Yang ditolak: protokol selain `http`/`https`, URL berkredensial, `localhost`
(termasuk varian berakhiran titik dan `*.localhost`), IPv4 privat/loopback/
link-local/metadata cloud, IPv6 unique-local & link-local, serta host tanpa titik.

Normalisasi untuk deteksi duplikat: host di-lowercase, `www.` dibuang, fragment
dibuang, parameter pelacakan (`utm_*`, `fbclid`, `gclid`, `ref`, …) dihapus.

---

## §6 — Audit log append-only

**Berkas:** `supabase/migrations/` (trigger penjaga)

`moderation_logs` dan `contribution_history` bersifat append-only, ditegakkan
oleh trigger `trg_moderation_logs_immutable` dan
`trg_contribution_history_immutable`. Baris tidak dapat diubah atau dihapus
setelah dibuat.

Pengecualian yang disengaja: fungsi `bersihkan_*` (migrasi `...0022`, `...0027`,
`...0028`, `...0030`) menonaktifkan trigger **hanya di dalam transaksi** untuk
menghapus data uji, lalu menyalakannya kembali. Data pengguna asli tidak
disentuh.

---

## §7 — Rate limiting

**Berkas:** [`src/lib/security/rate-limit.ts`](../src/lib/security/rate-limit.ts)

Urutan sumber: **Upstash Redis (sliding window) → PostgreSQL → fail-closed**.

Bila Upstash gagal, permintaan **tidak** digagalkan; ia jatuh ke fallback
PostgreSQL lewat RPC `check_rate_limit`. Tabel `rate_limit_buckets` tidak punya
policy RLS sama sekali — default-deny, hanya dapat diakses lewat RPC.

Di produksi, bila keduanya tidak tersedia, permintaan yang di-rate-limit
**ditolak**. Ini disengaja: salah konfigurasi tidak boleh diam-diam mematikan
proteksi.

Batas yang berlaku (`RATE_LIMITS` di kode): laporan 5/jam per IP, 1/hari per
program per IP, kiriman 10/hari per pengguna, pencarian 60/menit, callback login
10/menit, aksi staf 60/menit.

---

## §8 — Header keamanan

**Berkas:** [`next.config.ts`](../next.config.ts)

Diterapkan ke seluruh rute (`/:path*`):

| Header | Nilai |
|---|---|
| `Content-Security-Policy` | `default-src 'self'`; `script-src` dibatasi `'self'` + Turnstile; `frame-ancestors 'none'`; `object-src 'none'` |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-origin` |
| `X-Permitted-Cross-Domain-Policies` | `none` |
| `X-DNS-Prefetch-Control` | `on` |

`poweredByHeader: false` menyembunyikan `X-Powered-By`.

**Catatan jujur soal CSP:** `script-src` memakai `'unsafe-inline'` karena Next.js
App Router meng-inline bootstrap script, dan nonce per-request akan memaksa
semua halaman menjadi dinamis (bertentangan dengan ISR halaman publik).
Kontrol pengganti: tidak ada `dangerouslySetInnerHTML` untuk konten pengguna.

**Catatan soal `preload` pada HSTS:** token itu hanya deklarasi niat. Domain ini
**tidak** didaftarkan ke HSTS preload list, dan penghapusan dari daftar itu
sangat lambat — jangan daftarkan tanpa keputusan sadar.

**Catatan soal `form-action`:** direktif ini sengaja tidak dipakai. Chromium
menerapkannya pada URL di header `Location` dari respons POST, bukan hanya
tujuan form; dengan `form-action 'self'`, redirect login ke Supabase diblokir
dan tombol "Lanjutkan dengan GitHub" tampak mati.

---

## §9 — Cron

Endpoint `/api/cron/expire` dan `/api/cron/cleanup` diamankan
`Authorization: Bearer <CRON_SECRET>`. Tanpa secret yang benar, keduanya
membalas **401**. Vercel Cron mengirim header ini otomatis bila `CRON_SECRET`
diset di environment.
