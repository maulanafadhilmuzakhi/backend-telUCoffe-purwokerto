import 'dotenv/config';
import app from './app.js';

if (!process.env.CSRF_SECRET || process.env.CSRF_SECRET.length < 16) {
  throw new Error('CSRF_SECRET wajib diisi minimal 16 karakter di .env');
}

const port = Number(process.env.PORT) || 5000;

app.listen(port, () => {
  console.log(`Tel-U Coffee API running at http://localhost:${port}`);
});
