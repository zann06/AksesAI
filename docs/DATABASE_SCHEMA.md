# Skema Database AksesAI

Ringkasan tabel dan alasan desainnya. **Sumber kebenaran tetap migrasi** di
[`supabase/migrations/`](../supabase/migrations/) — dokumen ini hanya peta untuk
membantu membaca SQL-nya.

> [!IMPORTANT]
> Migrasi bersifat **append-only**: file lama tidak diubah setelah diterapkan.
> Karena itu sebagian kolom di bawah masih memakai nama dari domain lama
> (bantuan sosial) dan sudah **dipetakan ulang** ke konsep AI. Lihat
> [Kolom warisan](#kolom-warisan-yang-dipetakan-ulang).

## Daftar tabel

| Tabel | Isi | Akses publik |
|---|---|---|
| `assistance_programs` | Entri katalog (satu baris = satu program/provider) | Baca bila `verified`/`expired` |
| `sources` | Sumber resmi per entri (minimal satu) | Baca bila program terbaca |
| `categories` | Kategori katalog | Baca |
| `profiles` | Profil kontributor (username GitHub publik) | Baca |
| `user_roles` | Role staf (`reviewer`, `moderator`, `admin`, `super_admin`) | Baca terbatas |
| `contribution_history` | Riwayat perubahan entri | Baca bila program terbaca |
| `program_price_history` | Riwayat perubahan harga/free tier | Baca bila program terbaca |
| `program_watchlist` | Entri yang diikuti pengguna (pengingat promo) | Hanya pemilik |
| `notifications` | Notifikasi in-app | Hanya pemilik |
| `reports` | Laporan publik atas info mencurigakan | Insert publik, baca terbatas |
| `moderation_logs` | Audit log tindakan staf (append-only) | Baca terbatas |
| `site_settings` | Pengaturan situs (key-value) | Baca |
| `rate_limit_buckets` | Bucket rate limit | **0 policy** — hanya RPC |
| `program_feedback` | Suara "berguna/tidak" | **0 policy** — hanya RPC |

## Tabel inti

### `assistance_programs`

Satu baris = satu entri katalog. Kolom penting:

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | `uuid` | Primary key |
| `title`, `slug` | `text` | Judul & slug URL (unik) |
| `description` | `text` | Deskripsi (boleh memuat tabel harga pembanding) |
| `category_id` | `uuid` | → `categories.id` |
| `access_type` | `access_type` | `api` / `chat` / `tool` / `hosting` / `model` |
| `provider` | `text` | Nama provider/platform |
| `free_tier` | `text` | Teks kuota/benefit gratis |
| `free_tier_available` | `boolean` | Ada free tier atau tidak |
| `requires_card` | `boolean` | Perlu kartu kredit untuk daftar |
| `price_input_per_mtok` | `numeric(12,4)` | Harga input per 1 juta token (USD) |
| `price_output_per_mtok` | `numeric(12,4)` | Harga output per 1 juta token (USD) |
| `rate_limit_rpm` | `integer` | Batas request/menit (opsional) |
| `context_window` | `integer` | Ukuran konteks token (opsional) |
| `promo_start`, `promo_end` | `date` | Masa berlaku promo — **hanya diisi bila provider mengumumkan** |
| `status` | `program_status` | `draft` / `pending` / `needs_changes` / `verified` / `expired` / `rejected` |
| `contributor_id`, `reviewer_id` | `uuid` | → `profiles.id` |
| `claimed_by`, `claimed_at` | `uuid`, `timestamptz` | Klaim reviewer (30 menit) |
| `verified_at` | `timestamptz` | Waktu verifikasi terakhir |
| `search_tsv` | `tsvector` | Indeks pencarian full-text (`ts_rank`) |

**Aturan data yang dijaga aplikasi:** angka `0` tidak pernah dipakai sebagai
informasi; kolom dikosongkan (`null`) bila nilainya memang tidak ada.

### `sources`

Minimal satu sumber resmi per entri. Kolom `source_url_normalized` dipakai untuk
deteksi duplikat; `link_status` dan `last_checked_at` untuk pemantauan tautan
mati.

### `user_roles`

Satu pengguna bisa punya beberapa role. `super_admin` **tidak pernah** dibuat
otomatis dari data publik — hanya lewat konsol database (lihat README bagian
"Membuat Admin Pertama").

### `moderation_logs` & `contribution_history`

Keduanya **append-only**, ditegakkan trigger `trg_moderation_logs_immutable` dan
`trg_contribution_history_immutable`. Baris tidak dapat diubah atau dihapus
setelah dibuat.

## Kolom warisan yang dipetakan ulang

Migrasi `20260101000008_renovate_ai_domain.sql` mengubah **arti** tabel yang
sudah ada (bukan membuat tabel baru) agar seluruh RLS, RPC transisi status, dan
tes yang sudah teruji tetap berlaku:

| Nama kolom lama | Arti sekarang |
|---|---|
| `region_scope` | → `access_type` (jenis akses) |
| `organizer` | → `provider` |
| `published_at`, `start_date`, `end_date` | → `promo_start`, `promo_end` |
| `region`, `province`, `city` | Tidak dipakai untuk domain AI (dibiarkan ada) |

Kolom lama **sengaja tidak dihapus** karena migrasi append-only dan penghapusan
kolom akan memutus riwayat yang dapat diaudit. Saat membaca SQL, jangan
menganggap nama kolom lama sebagai konsep yang masih berlaku.

## Fungsi & RPC

Seluruh 42 fungsi `security definer` memakai `set search_path` (anti hijacking).
RPC utama untuk alur kontribusi & review ada di
`20260101000006_rpc_review.sql`:

| RPC | Fungsi |
|---|---|
| `submit_contribution` | Kirim draf → `pending` |
| `withdraw_contribution` | Tarik kiriman sendiri |
| `claim_program` | Reviewer ambil item (30 menit, auto-expire) |
| `request_revision` | Minta revisi → `needs_changes` |
| `verify_program` | Terbitkan → `verified` |
| `reject_program` | Tolak → `rejected` |

**Ditegakkan di database:** reviewer tidak dapat meninjau, meminta revisi, atau
memverifikasi kiriman miliknya sendiri.

## Menambah tabel atau kolom

1. Buat migrasi baru bernama `YYYYMMDDHHMMSS_deskripsi.sql`.
2. Tulis SQL **idempoten** bila memungkinkan (`if not exists`, `create or replace`).
3. Tambahkan policy RLS — tabel baru tanpa policy berarti **default-deny**.
4. Regenerasi tipe: `pnpm gen:types`.
5. Tambahkan tes di `tests/rls/` bila menyentuh otorisasi.

CI menerapkan seluruh migrasi ke database bersih dan menjalankan tes RLS pada
setiap pull request.
