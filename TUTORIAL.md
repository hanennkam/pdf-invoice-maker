# Panduan Invoice Maker

Sistem invois, sebut harga, bayaran dan pelanggan untuk perniagaan anda. Berjalan di
Cloudflare Workers + D1 — data sama di Mac, iPhone dan mana-mana peranti.

---

## 1. Deploy (setiap kali kod berubah)

```bash
cd ~/Projects/pdf-invoice-maker
wrangler login        # sekali sahaja, atau bila token tamat
wrangler deploy
```

Tiada langkah migrasi pangkalan data. Pada permintaan pertama selepas deploy, Worker akan:

- cipta jadual baharu (`quotations`, `clients`, `payments`, `business_settings`, `app_settings`) jika belum ada;
- tambah lajur baharu pada `invoices` (perkara/tajuk, diskaun, jumlah dibayar, dll.);
- pisahkan nombor lama seperti `I-0115 SBM OFFSHORE` kepada **No.** `I-0115` + **Perkara** `SBM OFFSHORE`;
- bina senarai pelanggan daripada invois sedia ada;
- isi Profil Utama dengan maklumat HANENNKAM RISE VENTURES (boleh diubah di Tetapan).

> Disyorkan: muat turun sandaran dahulu dengan
> `wrangler d1 export invoice-db --remote --output=backup-sebelum-upgrade.sql`

## 2. Kunci sistem dengan kata laluan (sangat disyorkan)

Tanpa kata laluan, sesiapa yang tahu URL boleh lihat data pelanggan anda.

```bash
wrangler secret put APP_PASSWORD
```

Masukkan kata laluan pilihan anda. Selepas itu sistem akan minta log masuk (sesi kekal 30 hari
per peranti). Untuk buang kunci: `wrangler secret delete APP_PASSWORD`.

## 3. Pasang di iPhone seperti app

Safari → buka URL sistem → butang **Share** → **Add to Home Screen**.

---

## Aliran kerja harian

### Sebut harga → invois → bayaran → resit

1. **Sebut Harga Baru** — pilih pelanggan (taip nama untuk cari), tambah item, simpan.
2. Tekan **Hantar via WhatsApp** atau **Kongsi** (iPhone: hantar fail PDF terus ke WhatsApp).
3. Bila pelanggan setuju, tekan **Tukar kepada Invois** — invois baharu dicipta dengan nombor seterusnya.
4. Bila deposit/bayaran masuk, buka invois → panel **Bayaran** → **Rekod**.
   Pilih *Deposit 50%* atau *Baki penuh*. Status invois bertukar automatik
   (Belum Bayar → Bayaran Separa → Dibayar) dan **resit rasmi** PDF boleh dimuat turun.

### Kemas kini invois lama yang sebenarnya sudah dibayar

Sistem lama tiada rekod bayaran, jadi invois lama akan nampak *Belum Bayar* / *Tertunggak*.
Pergi ke **Invois → Pilih**, tanda semua invois yang sudah dibayar, tekan **Tanda Dibayar**.

### Ciri berguna

| Ciri | Di mana |
|------|---------|
| Ringkasan jualan, kutipan, tertunggak | Papan Pemuka |
| Cari & tapis ikut status, kategori, bulan | Senarai Invois / Sebut Harga |
| Eksport CSV (untuk akaun / cukai) | Butang **CSV** di setiap senarai |
| Harga terakhir diisi automatik | Taip nama item yang pernah digunakan |
| Diskaun (RM atau %) dan SST | Editor → Diskaun & Cukai |
| Duplikat invois (pesanan ulangan) | Editor → **Duplikat** |
| Sejarah & baki setiap pelanggan | Pelanggan |
| Logo, tandatangan, bank berbeza ikut kategori | Tetapan → Profil Perniagaan |
| Format nombor (I-, Q-, RS-) | Tetapan → Penomboran & Lalai |
| Sandaran penuh (JSON) | Tetapan → Data & Keselamatan |
| Simpan pantas | `Cmd/Ctrl + S` dalam editor |

### Profil perniagaan

- **Profil Utama** dicetak pada semua dokumen.
- Setiap **kategori** (Jersey, Media, Photobooth, Wedding) boleh ada nilai sendiri —
  isi hanya medan yang berbeza; medan kosong guna Profil Utama.

---

## Pembangunan lokal

```bash
wrangler dev            # http://localhost:8787 dengan D1 lokal
```

## Jika ada masalah

| Masalah | Penyelesaian |
|---------|--------------|
| `Not logged in` semasa deploy | Jalankan `wrangler login` |
| Halaman masih versi lama | Tarik untuk muat semula / tutup dan buka semula app |
| Lupa kata laluan | `wrangler secret put APP_PASSWORD` untuk tetapkan yang baharu |
