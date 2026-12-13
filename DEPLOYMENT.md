# Deploy Backend ke Render (Free)

Panduan singkat deploy API ini ke Render free tier dari repo GitHub `backend-telUCoffe-purwokerto`.

## 1. Siapkan akun

1. Daftar/masuk di https://dashboard.render.com.
2. Hubungkan akun GitHub Anda dan izinkan akses ke repo `backend-telUCoffe-purwokerto`.

## 2. Deploy via Blueprint (paling cepat)

1. Di dashboard Render: **New + → Blueprint**.
2. Pilih repo `backend-telUCoffe-purwokerto`.
3. Render akan mendeteksi `render.yaml` di root repo.
4. Isi variabel yang ditandai `sync: false` saat diminta:
   - `DATABASE_URL` — connection string Supabase **transaction pooler** (port 6543, `?pgbouncer=true`).
   - `DIRECT_URL` — connection string Supabase **session pooler** (port 5432), dipakai Prisma CLI.
   - `REGISTRATION_CODE` — kode undangan untuk registrasi staf.
   - `CSRF_SECRET` — sudah di-generate otomatis oleh Render (`generateValue: true`), tidak perlu diisi.
5. Klik **Apply**. Render akan menjalankan `npm install` (postinstall otomatis `prisma generate`) lalu `npm start`.

Alternatif manual: **New + → Web Service** → pilih repo → Runtime `Node`, Build `npm install`, Start `npm start`, Plan `Free`, Health Check Path `/api/health`, lalu isi env var seperti daftar di bawah.

## 3. Environment variables

| Key | Nilai | Catatan |
|---|---|---|
| `NODE_VERSION` | `22` | Sesuai `engines` di `package.json` |
| `NODE_ENV` | `production` | Mengaktifkan `trust proxy` & cookie aman |
| `DATABASE_URL` | Supabase pooler 6543 | Wajib; jangan pernah commit `.env` |
| `DIRECT_URL` | Supabase session 5432 | Dipakai `npm run db:migrate` / `db:deploy` |
| `CSRF_SECRET` | ≥ 16 karakter | Di-generate Render; simpan aman |
| `REGISTRATION_CODE` | Kode undangan staf | Jika kosong, registrasi ditutup (403) |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Nanti ditambah URL frontend production, dipisah koma |
| `AI_FORECAST_URL` | `https://asah-final-project-production.up.railway.app/api/ai/forecast` | Service AI tim |
| `COOKIE_SAME_SITE` | `none` | Wajib untuk frontend di domain berbeda |
| `COOKIE_SECURE` | `true` | Wajib bersama HTTPS |

Setelah frontend di-deploy, ubah `FRONTEND_ORIGIN` menjadi:
```
http://localhost:5173,https://<frontend-anda>.vercel.app
```

## 4. Verifikasi

Buka:
```
https://<nama-service>.onrender.com/api/health
```
Harus mengembalikan `{"success":true,"status":"ok",...}`.

Cek juga:
- `GET /api/auth/csrf` → 200 + `csrfToken`
- `GET /api/menus` tanpa login → 401 (normal)
- Login manager → `GET /api/forecast` → 200 dengan data AI

## 5. Catatan penting

- **Cold start**: Free web service Render berhenti setelah 15 menit tanpa traffic dan butuh ±1 menit untuk bangun. Untuk demo, tambahkan ping berkala ke `/api/health` (misal UptimeRobot gratis tiap 5–10 menit atau GitHub Actions cron).
- **Migrasi**: tabel sudah ada di Supabase. Jika perlu migrasi ulang, jalankan lokal `npm run db:deploy` dengan `DIRECT_URL` yang benar.
- **Jangan commit `.env`** — sudah ada di `.gitignore`.
- Setelah URL backend diketahui, berikan ke tim frontend untuk diisi sebagai `VITE_API_URL`.
