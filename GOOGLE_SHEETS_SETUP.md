# Panduan Setup Google Sheets + GitHub Actions untuk Portofolio Astro + Svelte

Seluruh konten portofolio (nama, role, bio, **foto profil**, **CV Google Drive**, pengalaman kerja, proyek, **galeri multi-foto**, pendidikan + **logo universitas saat hover**, dan kontak) dapat dikelola langsung dari **1 file Google Sheets** tanpa perlu mengedit kode.

---

## 1. Buat & Strukturkan Google Sheets

Buat 1 Google Sheets baru dengan **6 tab** berikut (nama tab harus persis, *case-sensitive*):

### Tab 1: `Profile`
Gunakan 2 kolom (`key`, `value`):

| key | value |
| :--- | :--- |
| `name` | Nama Lengkap Anda |
| `role` | Solution Architect & Fullstack Dev in Jakarta |
| `domain` | domainanda.com |
| `email` | email@domainanda.com |
| `avatarUrl` | URL foto profil (boleh link image langsung atau link Google Drive) |
| `cvUrl` | Link file CV PDF di Google Drive (atau Google Docs); otomatis jadi link **auto-download** |
| `bio` | Deskripsi singkat 1–2 kalimat tentang Anda. |

### Tab 2: `Experience`
| period | title | location | projectId |
| :--- | :--- | :--- | :--- |
| `2023 — Now` | `Solution Architect & TPM at NusaPay` | `Jakarta, ID · Remote` | `nusapay-ledger` |
| `2021 — 2023` | `Senior Fullstack Engineer at KalaOps` | `Jakarta, ID` | `kalaops-cockpit` |

> `projectId` menghubungkan baris pengalaman dengan detail proyek pada tab `Projects` dan `Gallery`.

### Tab 3: `Projects`
| id | year | index | title | summary | problem | architecture | outcome | stack | imageUrl |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `nusapay-ledger` | `2025` | `2025 · Architecture` | `NusaPay Core Ledger` | Ringkasan singkat... | Tantangan... | Solusi arsitektur... | Hasil terukur... | `Go, Kafka, PostgreSQL` | `https://...` |

- `stack`: pisahkan dengan koma (`,`).
- `imageUrl`: gambar preview saat hover (opsional).

### Tab 4: `Gallery` (Multi-Foto per Project)
| projectId | caption | imageUrl |
| :--- | :--- | :--- |
| `nusapay-ledger` | `01 — System Topology` | `https://...` |
| `nusapay-ledger` | `02 — Latency Metrics` | `https://...` |

> Tambahkan baris dengan `projectId` yang sama untuk menampilkan galeri multi-foto di halaman detail proyek.

### Tab 5: `Education`
| period | title | location | logoUrl |
| :--- | :--- | :--- | :--- |
| `2015 — 2019` | `B.Sc. in Informatics Engineering, ITB` | `Bandung, ID` | `https://...logo-itb.png` |

> `logoUrl` akan muncul otomatis di kartu floating preview saat kursor diarahkan (*hover*) ke baris Education.

### Tab 6: `Contact`
| label | value | href |
| :--- | :--- | :--- |
| `LinkedIn` | `in/username` | `https://www.linkedin.com/in/username` |
| `GitHub` | `@username` | `https://github.com/username` |
| `Email` | `email@domain.com` | `mailto:email@domain.com` |

---

## 2. Cara Menggunakan Foto & File CV dari Google Drive

Jika foto profil, gambar project, galeri, logo universitas, atau **file CV PDF** disimpan di **Google Drive**:
1. Klik kanan file di Google Drive → **Share** → ubah akses menjadi **Anyone with the link** (**Viewer**).
2. Salin link-nya (contoh: `https://drive.google.com/file/d/1AbCdEfGhIjK.../view?usp=sharing`).
3. Tempel langsung ke kolom `avatarUrl`, `cvUrl`, `imageUrl`, atau `logoUrl` di Google Sheets:
   - **Gambar (`avatarUrl`, `imageUrl`, `logoUrl`)**: saat `npm run sync` berjalan di GitHub Actions (atau lokal), script otomatis **mengunduh file gambar asli ke `public/sheets-media/<id>.<ext>`** dan Astro membungkusnya langsung ke folder hasil build (`dist/sheets-media/...`). Pengunjung mengakses gambar langsung dari domain Anda (`https://ayysz.my.id/sheets-media/...`) tanpa masalah CORS/hotlink Google Drive.
   - **File CV (`cvUrl`)**: otomatis dikonversi menjadi link **auto-download** (`https://drive.google.com/uc?export=download&id=...`, atau `/export?format=pdf` jika memakai Google Docs).

---

## 3. Share Google Sheets & Ambil `GOOGLE_SHEET_ID`

1. Di Google Sheets, klik tombol **Share** (kanan atas) → ubah General Access ke **Anyone with the link** (**Viewer**).
2. Lihat URL Google Sheets Anda di browser:
   ```
   https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit
   ```
   Bagian di antara `/d/` dan `/edit` adalah **`GOOGLE_SHEET_ID`** Anda (contoh: `1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms`).

---

## 4. Hubungkan ke GitHub Actions & GitHub Pages

1. Buka repository GitHub Anda (`https://github.com/Ayysz/Ayysz/`).
2. Masuk ke **Settings → Secrets and variables → Actions**.
3. Di tab **Variables** (atau **Secrets**), klik **New repository variable**:
   - **Name**: `GOOGLE_SHEET_ID`
   - **Value**: paste ID Google Sheet Anda.
4. Masuk ke **Settings → Pages**:
   - Pada bagian **Build and deployment → Source**, pilih **GitHub Actions**.
5. Buka tab **Actions** → pilih workflow **Sync Google Sheets & Deploy Astro Portfolio** → klik **Run workflow** untuk deploy pertama kali!
   - Selanjutnya, workflow otomatis jalan setiap kali Anda `git push` ke `main`, setiap hari pukul `09:00 WIB`, atau kapan saja lewat tombol **Run workflow** setelah Anda mengubah isi Google Sheets.

---

## 5. Tes Sinkronisasi di Lokal

```bash
# PowerShell (Windows)
$env:GOOGLE_SHEET_ID="ID_SHEET_ANDA"
npm run sync
npm run dev
```
