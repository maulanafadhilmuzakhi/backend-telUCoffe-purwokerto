# backend-telUCoffe-purwokerto

## Tentang proyek

Backend REST API untuk **Tel-U Coffee Purwokerto**, bagian dari Capstone Project Asah 2026 (ID tim A26-CS023, tim SYNAPSIX). UMKM ini menjual makanan & minuman dengan sistem bayar di kasir. Stok bahan baku sebelumnya masih dicatat manual dan baru dilaporkan saat closing, sehingga kasir sering menerima pesanan menu yang bahannya sudah habis dan harus membatalkan pesanan.

Solusi yang dibangun tim mencakup aplikasi kasir web dengan indikator ketersediaan menu real-time, **auto-deduct stok** berdasarkan resep setiap transaksi, penguncian menu saat bahan habis, dasbor stok, antrean barista, dan rekomendasi restock berbasis model forecasting AI.

Repository ini berisi **backend-nya**: Express 5 + Prisma 7 + PostgreSQL (Supabase), validasi Joi, autentikasi cookie session + CSRF, dan integrasi ke layanan AI forecasting tim. Frontend ada di repository terpisah: `frontend-telUCoffe-purwokerto`.

### Fitur utama backend

- Autentikasi staf (register dengan kode undangan, login, logout, `me`) dengan cookie HttpOnly, session hash, dan CSRF yang diikat ke sesi.
- Katalog menu & bahan baku lengkap dengan resep, stok minimum/maksimum, dan status ketersediaan.
- Transaksi kasir dengan pemotongan stok atomik dalam satu transaksi database (Serializable) + snapshot resep + ledger pergerakan stok.
- Antrean barista dengan transisi status yang divalidasi dan konkurensi aman.
- Endpoint forecasting yang mengirim stok & transaksi terbaru dari database ke layanan AI di Railway, lalu mengembalikan hasil yang siap ditampilkan frontend.
- Role `cashier`, `barista`, dan `manager` dengan pembatasan akses per endpoint.

Dikembangkan oleh tim Full-Stack SYNAPSIX (Teriana Halawa, Maulana Fadhil Muzakhi); penyempurnaan keamanan, pengujian, dan integrasi layanan AI dilakukan oleh Maulana Fadhil Muzakhi.

## Menjalankan secara lokal

```bash
npm install
cp .env.example .env   # lalu isi kredensial Supabase, CSRF_SECRET, dan REGISTRATION_CODE
npm run dev
npm test               # pengujian unit (node:test)
```

Server berjalan di `http://localhost:5000` secara default. `CSRF_SECRET` (minimal 16 karakter) wajib diisi atau server akan menolak untuk start.

## Supabase dan Prisma

Tambahkan nilai `DATABASE_URL` dan `DIRECT_URL` dari `.env.example` ke `.env` yang sudah ada, lalu ganti `<SUPABASE_DB_PASSWORD>` dengan database password dari project Supabase. Jika password berisi karakter khusus seperti `@` atau `#`, URL-encode karakter tersebut. Jangan commit `.env` atau membagikan connection string.

`DATABASE_URL` dipakai aplikasi Express melalui Prisma PostgreSQL adapter. `DIRECT_URL` dipakai Prisma CLI untuk menjalankan migrasi. Skema Prisma ada di `prisma/schema.prisma`; migrasi awal mengikuti `database_schema.sql` proyek.

```bash
npm run db:generate
npm run db:migrate
```

`db:migrate` membuat tabel pada database yang ditunjuk `DIRECT_URL` (atau `DATABASE_URL` jika `DIRECT_URL` tidak diatur). Jangan commit `.env` atau membagikan connection string.

## Health check

`GET /api/health`

Contoh respons:

```json
{
  "success": true,
  "status": "ok",
  "service": "tel-u-coffee-backend",
  "timestamp": "2026-12-09T00:00:00.000Z"
}
```

Endpoint ini hanya memastikan proses API hidup; endpoint ini belum memeriksa database.

## Validasi dan error API

Request body untuk restock, transaksi, dan perubahan status pesanan memiliki skema Joi di `src/validators/api-schemas.js`. Pasang `validateBody(schema)` pada route sebelum controller. Error validasi, endpoint yang tidak ditemukan, JSON rusak, dan error server memakai bentuk respons yang sama:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Data request tidak valid.",
    "details": [{ "field": "amount", "message": "..." }]
  }
}
```

## Endpoint inventori dan transaksi

- `GET /api/ingredients`: stok aktif dan batas minimum/maksimum.
- `POST /api/ingredients/:id/restock`: tambah stok dan catat pergerakan inventori.
- `GET /api/menus`: katalog, resep, ketersediaan, dan estimasi porsi maksimal.
- `POST /api/transactions`: simpan transaksi, antrean awal, snapshot resep, potong stok, dan catat pergerakan stok dalam satu transaksi database. Field `notes` opsional (maks. 500 karakter) akan tampil di antrean barista.
- `GET /api/orders`: membaca hingga 100 pesanan terbaru untuk antrean barista.
- `PATCH /api/orders/:id/status`: memajukan status pesanan dari `Menunggu` → `Sedang Diracik` → `Selesai`.
- `GET /api/forecast` (manager): mengambil stok & transaksi 14 hari terakhir dari DB, memetakan nama bahan ke ID resmi AI (`src/utils/forecast-mapper.js`), mengirim `POST` ke `AI_FORECAST_URL`, lalu mengembalikan hasil yang sudah disesuaikan dengan tampilan frontend.

ID pada API memakai awalan `B` untuk bahan, `M` untuk menu, dan `TRX` untuk nomor transaksi. Field maksimum stok, kategori, dan ikon bernilai `null` sampai datanya diisi.
Transaksi baru membuat antrean dengan status `Menunggu`; endpoint antrean hanya mengizinkan transisi maju ke `Sedang Diracik`, lalu `Selesai`.
Constraint khusus untuk status pesanan dan tautan ledger stok juga dijaga oleh file migrasi SQL.

### Integrasi AI Forecasting

Service AI sudah di-deploy di `https://asah-final-project-production.up.railway.app` (Swagger: `/docs`). Backend memanggil `POST /api/ai/forecast` dengan payload:

- `current_stocks`: stok terkini dari tabel `ingredients`.
- `recent_daily_usages`: pemakaian harian dari `inventory_movements` bertipe `sale` (14 hari terakhir).
- `recent_transactions`: item transaksi dari `sale_items` + `sales` (14 hari terakhir).
- `days: 6`, `include_ai_summary: true`.

ID resmi 33 bahan diambil dari `GET /api/ai/ingredients`. Nama bahan di DB Full-Stack tidak identik, jadi `INGREDIENT_ALIASES` di `src/utils/forecast-mapper.js` memetakan misalnya `Biji Kopi Arabika → Kopi (2)` dan `Susu UHT Full Cream → Susu (1)`. Bahan tanpa padanan tetap dikirim memakai `ingredient_name`.

Response AI diubah menjadi bentuk yang dipakai `ForecastView` (`chartTitle`, `chartSubtitle`, `series`, `recommendations`) dan ditambah `aiSummary`, `insights`, serta `meta`. Jika service lambat atau bermasalah, endpoint mengembalikan `504 FORECAST_TIMEOUT` / `502 FORECAST_SERVICE_ERROR` dengan pesan yang jelas. `AI_FORECAST_URL` bisa diganti di `.env`; default-nya URL Railway tersebut.

## Login dengan cookie

- `GET /api/auth/csrf`: mengambil token CSRF sebelum request yang mengubah data.
- `POST /api/auth/register`: mendaftarkan staf baru sebagai `cashier`. Hanya aktif jika `REGISTRATION_CODE` diisi, dan request harus menyertakan `inviteCode` yang sama. Jika `REGISTRATION_CODE` kosong, endpoint mengembalikan `403 REGISTRATION_DISABLED`.
- `POST /api/auth/login`: login dan menerima cookie sesi `HttpOnly`.
- `GET /api/auth/me`: membaca profil dari sesi aktif.
- `POST /api/auth/logout`: mencabut sesi dan menghapus cookie.

Kirim `credentials: 'include'` pada request frontend. Untuk setiap `POST`, `PATCH`, atau `DELETE`, ambil token dari `/api/auth/csrf`, lalu kirim sebagai header `x-csrf-token`. Token CSRF ditandatangani dengan `CSRF_SECRET` dan diikat ke sesi aktif; cookie `tuc_csrf` hanya berisi nonce bersifat `HttpOnly`, token asli dikembalikan lewat JSON. Cookie sesi berlaku 7 hari, disimpan sebagai hash di database, dan dicabut saat logout. Login dan registrasi dibatasi 10 percobaan per 15 menit.

Alur frontend: panggil `GET /api/auth/csrf` dengan credentials, simpan `csrfToken` dari JSON, lalu sertakan token itu di header `x-csrf-token`. Setelah login/registrasi/logout, respons mengembalikan `csrfToken` baru yang sudah terikat pada sesi terbaru — **selalu perbarui header** dengan nilai ini sebelum request berikutnya. Jika sesi berubah di luar alur tersebut, panggil ulang `GET /api/auth/csrf`.

Registrasi selalu membuat akun `cashier`; role tidak dapat dipilih dari request. Manager dapat mengubah role staf melalui database. Restock dan forecast memerlukan role `manager`; antrean memerlukan `barista` atau `manager`. Restock yang melebihi `maxStock` ditolak dengan `409 RESTOCK_EXCEEDS_MAX`.

Jika frontend dan backend berada pada domain berbeda di produksi, gunakan HTTPS dan atur `COOKIE_SAME_SITE=none`. Izinkan origin frontend yang tepat pada `FRONTEND_ORIGIN`.

## Konfigurasi

Variabel yang dibaca kode: `PORT`, `FRONTEND_ORIGIN`, `DATABASE_URL`, `DIRECT_URL`, `CSRF_SECRET`, `REGISTRATION_CODE`, `DS_FORECAST_URL`, `NODE_ENV`, `COOKIE_SAME_SITE`, dan `COOKIE_SECURE`. Salin `.env.example` ke `.env` lalu sesuaikan. Jangan pernah commit `.env` yang berisi password database, secret CSRF, atau kode undangan.
