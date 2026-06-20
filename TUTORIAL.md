# Cara Menjalankan Invoice Maker

Panduan langkah demi langkah untuk menjalankan PDF Invoice Maker.

---

## Prasyarat

- **Mac** dengan Python 3 dipasang (biasanya sudah tersedia)
- **WiFi** yang sama antara Mac dan iPhone (jika ingin akses dari iPhone)

---

## Langkah 1: Buka Terminal

1. Tekan `Cmd + Space` untuk membuka Spotlight Search
2. Taip **Terminal**, tekan `Enter`

---

## Langkah 2: Navigasi ke Folder Projek

Taip command berikut dan tekan `Enter`:

```bash
cd ~/Projects/pdf-invoice-maker
```

---

## Langkah 3: Jalankan Server

Taip salah satu dari command berikut dan tekan `Enter`:

### Cara Mudah (menggunakan skrip):

```bash
bash start.sh
```

### Cara Manual:

```bash
python3 -m http.server 8080 --bind 0.0.0.0
```

Skrip `start.sh` akan paparkan alamat IP secara automatik.

---

## Langkah 4: Buka di Pelayar

### Dari Mac (komputer yang sama):

1. Buka Safari / Chrome
2. Pergi ke: **http://localhost:8080**

### Dari iPhone:

1. Pastikan iPhone disambungkan ke **WiFi yang sama** dengan Mac
2. Buka Safari
3. Pergi ke alamat yang dipaparkan oleh `start.sh`, contoh: **http://192.168.1.14:8080**

> **Petua:** Tambah ke Home Screen (Share → Add to Home Screen) untuk akses seperti app.

---

## Langkah 5: Guna Invoice Maker

1. **Profil Perniagaan** ― klik tab *Profil Perniagaan*, tetapkan nama, alamat, bank, dan nota lalai
2. Pilih **Jenis Perniagaan** pada invois (Event Photobooth / Media Production / Sublimation Jersey / Wedding & Convocation)
3. **Tambah Item** ― pilih perkhidmatan dari senarai dropdown, masukkan kuantiti dan harga
4. **Isi Maklumat Pelanggan** ― nama, alamat, dan maklumat lain
5. **Simpan** invois
6. **Muat Turun PDF** ― klik butang muat turun

---

## Langkah 6: Muat Turun PDF di iPhone

1. Tekan butang **Muat Turun PDF**
2. PDF akan dibuka dalam tab baru
3. Tekan ikon **Share** (segi empat dengan anak panah ke atas)
4. Pilih **Save to Files** untuk simpan

---

## Langkah 7: Hentikan Server

Apabila selesai, kembali ke Terminal dan tekan `Ctrl + C` untuk menghentikan server.

---

## Nota Penting

- Semua data disimpan dalam `localStorage` pelayar
- Data **tidak dikongsi** antara Mac dan iPhone (setiap peranti ada storage sendiri)
- Tiada data dihantar ke server cloud

---

## Jika Ada Masalah

| Masalah | Penyelesaian |
|---------|--------------|
| Port 8080 sudah digunakan | Tukar nombor port dalam command, contoh `8081` |
| iPhone tidak dapat sambung | Pastikan kedua-dua peranti di WiFi yang sama |
| Firewall menyekat sambungan | Benarkan sambungan masuk untuk Python pada Mac |
| IP tidak dijumpai | Cuba `ipconfig getifaddr en1` (WiFi adapter kedua) |