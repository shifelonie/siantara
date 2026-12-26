# SIANTARA — Sistem Informasi Layanan Semester Antara

**SIANTARA** (*Sistem Informasi Layanan Semester Antara*) adalah aplikasi web multi-peran tanpa kerangka kerja *frontend* (*vanilla* HTML, CSS, dan JavaScript ES Modules) yang terintegrasi dengan **Supabase** sebagai *Backend-as-a-Service* (BaaS). Aplikasi ini dirancang untuk mendukung digitalisasi layanan Semester Antara pada Program Studi Teknik Informatika, Fakultas Sains dan Teknologi, UIN Syarif Hidayatullah Jakarta (Mata Kuliah Rekayasa Perangkat Lunak).

---

## Tujuan dan Objektif

### Tujuan Utama
Menyediakan platform terpadu berbasis web untuk mengelola seluruh siklus layanan Semester Antara—mulai dari pengajuan mata kuliah, pemungutan suara (*voting*) pembukaan kelas, persetujuan staf, penjadwalan ruang dan dosen, hingga pencatatan nilai akhir—dalam satu sistem yang tervalidasi.

### Objektif Pengembangan
* **Integrasi Multi-Peran (Mahasiswa, Dosen, Staf Akademik):** Memisahkan hak akses dan antarmuka dasbor sesuai tanggung jawab masing-masing aktor melalui autentikasi sesi dan penjagaan peran (*role guard*).
* **Otomatisasi Validasi Aturan Akademik:**
  * Syarat mata kuliah **Mengulang** khusus untuk nilai `C`, `D`, atau `E`.
  * Syarat pengambilan mata kuliah **Semester Atas** mulai semester 3.
  * Batas beban studi maksimal **9 SKS** per periode serta pencegahan duplikasi kode mata kuliah aktif.
  * Ambang minimum **15 suara mahasiswa** sebagai prasyarat pembukaan kelas baru melalui mekanisme *voting* dengan kendala unik di tingkat basis data.
* **Penjadwalan Anti-Bentrok & Pengelolaan Nilai:** Membantu staf menyusun jadwal kelas dengan pemeriksaan bentrok hari, gedung, ruangan, dan jam, serta memfasilitasi dosen dalam menginput atau memperbarui nilai huruf (`A`–`E`) bagi peserta terdaftar.
* **Arsitektur *Zero-Build* & *Deployment* Terpisah:** Memanfaatkan HTML/CSS/ES Modules langsung dengan Supabase Cloud (PostgreSQL, Auth, *Row-Level Security*, RPC, dan Storage) serta pemisahan cabang Git (`staging` dan `main`) untuk alur rilis bertahap pada platform *hosting* statis Vercel.

---

## Fitur Utama per Peran

| Peran | Fitur Utama |
| :--- | :--- |
| **Mahasiswa** | Login menggunakan email atau NIM (resolusi RPC), katalog mata kuliah Teknik Informatika, pengajuan Semester Atas/Mengulang, pemantauan status pengajuan, *voting* pembukaan kelas, serta pembaruan profil dan unggah foto (JPG/PNG/WebP, maks. 2 MB). |
| **Dosen** | Melihat jadwal mengajar yang ditugaskan, memantau daftar mahasiswa berstatus `Terdaftar`, dan memasukkan atau memperbarui nilai huruf mahasiswa (`A`–`E`). |
| **Staf Akademik (Admin)** | Meninjau dan memutuskan pengajuan tahap awal (`Menunggu Review`), memfinalisasi hasil *voting* berstatus `Ready for Approval`, serta membuat dan memperbarui jadwal kelas dengan validasi bentrok ruang dan waktu. |

---

## Teknologi yang Digunakan

* **Frontend:** HTML5, CSS3, JavaScript (Native ES Modules via `<script type="module">`)
* **Backend-as-a-Service (BaaS):** [Supabase](https://supabase.com/) (`@supabase/supabase-js@2` melalui CDN `esm.sh`)
  * Basis data relasional PostgreSQL (11 tabel) dan 3 fungsi RPC (`get_login_email_by_nim`, `daftar_pengajuan_voting`, `proses_keputusan_staff`)
  * Supabase Auth & *Row-Level Security* (RLS)
  * Supabase Storage (`profile-photos`)
* **Tipografi & Ikon:** Google Fonts (`DM Sans`, `Manrope`) dan Font Awesome `6.5.0` (dasbor mahasiswa)
* **Kontrol Versi & Hosting:** GitHub (`main` untuk Production, `staging` untuk Staging) dan Vercel

---

## Struktur Direktori Utama

```text
siantara/
├── landing.html                # Halaman utama portal (entry point)
├── landing.css                 # Gaya halaman landing
├── login.html                  # Halaman masuk dan pendaftaran akun
├── login.js                    # Logika autentikasi email/NIM & redirect peran
├── dashboard-auth.js           # Penjaga sesi dan validasi peran antar-dasbor
├── siantara.css                # Gaya global halaman login & dasbor
├── siantara.js                 # Logika utama dasbor mahasiswa
├── mahasiswa/
│   └── dashboard.html          # Antarmuka dasbor Mahasiswa (5 menu)
├── dosen/
│   ├── dashboard.html          # Antarmuka dasbor Dosen (4 menu)
│   └── dosen-dashboard.js      # Logika jadwal, peserta, dan input nilai
├── staff/
│   ├── dashboard.html          # Antarmuka dasbor Staf Akademik (8 menu)
│   └── staff-dashboard.js      # Logika persetujuan, voting, dan penjadwalan
├── js/
│   └── supabase.js             # Modul ekspor klien Supabase
├── vercel.json                 # Pengalihan otomatis jalur '/' ke '/landing.html'
├── package.json                # Dependensi pengembangan Supabase CLI
└── .gitignore                  # Pengecualian file lokal dan sensitif dari Git
```

---

## Cara Menjalankan Proyek Secara Lokal

> **Penting:** Jangan membuka `landing.html` atau `login.html` dengan klik dua kali langsung (`file://`). Peramban modern memblokir impor JavaScript ES Modules (`<script type="module">`) melalui protokol `file://` karena kebijakan CORS, serta fitur autentikasi Supabase memerlukan asal protokol `http://`.

### Prasyarat
* Peramban web modern (Chrome, Edge, Firefox, atau lainnya).
* **Koneksi internet aktif** (diperlukan untuk terhubung ke Supabase Cloud, `esm.sh`, Google Fonts, dan Font Awesome).
* Salah satu peladen HTTP statis lokal: **Visual Studio Code + ekstensi Live Server** atau **Python 3**.
* Tidak diperlukan perintah `npm install` maupun peladen backend lokal karena layanan basis data dan autentikasi berjalan penuh di Supabase Cloud (`package.json` hanya mencantumkan Supabase CLI sebagai `devDependency`).

### Langkah Awal: Clone Repositori
```bash
git clone [https://github.com/shifelonie/siantara.git](https://github.com/shifelonie/siantara.git)
cd siantara
```

### Opsi 1 — Menggunakan Ekstensi Live Server (VS Code)
1. Buka folder `siantara` di **Visual Studio Code**.
2. Pastikan ekstensi **Live Server** (oleh *Ritwick Dey*) sudah terpasang melalui panel **Extensions** (`Ctrl + Shift + X`).
3. Pada panel Explorer, klik kanan file **`landing.html`**, lalu pilih **Open with Live Server**.
4. Peramban akan terbuka otomatis pada alamat berikut:
   ```text
   [http://127.0.0.1:5500/landing.html](http://127.0.0.1:5500/landing.html)
   ```
   *(Jika port `5500` sedang dipakai, sesuaikan dengan nomor port yang ditampilkan pada bilah status VS Code.)*

### Opsi 2 — Menggunakan Skrip Server Bawaan Python
1. Buka terminal (PowerShell, Command Prompt, atau Terminal VS Code) di dalam folder utama proyek `siantara`.
2. Jalankan perintah berikut:
   ```bash
   python -m http.server 8000
   ```
   *(Pada macOS/Linux atau sistem yang membedakan perintah Python 3, gunakan `python3 -m http.server 8000`.)*
3. Buka peramban dan akses salah satu halaman berikut:
   * Portal utama: `http://localhost:8000/landing.html`
   * Halaman login: `http://localhost:8000/login.html`
4. Untuk menghentikan server lokal, tekan `Ctrl + C` pada jendela terminal.

> **Catatan Jalur Root:** Proyek ini tidak menggunakan `index.html`. Saat dijalankan secara lokal, selalu tambahkan `/landing.html` atau `/login.html` di akhir URL. Pada *deployment* Vercel, pengalihan otomatis dari `/` menuju `/landing.html` sudah ditangani oleh `vercel.json`.

---

## Alur Cabang Git & Keamanan

* **Cabang `staging`:** Digunakan untuk pengujian fitur baru dan perbaikan *defect* sebelum rilis utama.
* **Cabang `main`:** Menyimpan versi stabil untuk lingkungan *production*.
* **Catatan Keamanan:** Kunci klien Supabase yang disertakan di sisi *frontend* adalah *publishable key* yang dirancang aman untuk publik selama kebijakan *Row-Level Security* (RLS) aktif pada basis data. Kredensial akun uji (Mahasiswa, Dosen, dan Staf) **tidak disimpan** di dalam repositori publik ini dan dikelola secara terpisah.
