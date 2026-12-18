# Kontrak Data Cloud ARKEJA FARM

Status: rancangan Tahap 3C — belum diaktifkan untuk operasi cloud.

## 1. Batas keamanan

- Identitas pemilik selalu Firebase Authentication UID; bukan email atau nama.
- Semua data pengguna berada di bawah `users/{uid}`.
- Firestore rules tetap default-deny sampai pengujian emulator membuktikan isolasi akun.
- Klien tidak boleh memilih UID target dari payload; UID harus berasal dari sesi Firebase aktif.
- Jangan aktifkan upload/download sebelum adapter, rules, idempotensi, dan uji multi-akun selesai.

## 2. Struktur dokumen

### Data bisnis
`users/{uid}/records/{documentId}`

Setiap dokumen:
- `schemaVersion`: integer versi format payload.
- `store`: salah satu dari 21 business store yang diizinkan modul cloud-sync.
- `recordId`: ID primer asli record lokal (string).
- `operation`: `upsert` atau `delete`.
- `payload`: object untuk upsert; null untuk delete.
- `revision`: integer monotonik per dokumen (server-side transaction).
- `updatedAt`: Firestore server timestamp.
- `updatedByDevice`: ID instalasi acak, bukan identitas akun.
- `deletedAt`: server timestamp untuk tombstone; null untuk upsert.

ID dokumen deterministik dihitung dari pasangan `store + NUL + recordId` dengan Base64 URL-safe. UID tidak dimasukkan ke ID karena sudah menjadi batas path.

### Metadata perangkat
`users/{uid}/sync_metadata/{deviceId}`

Field:
- `schemaVersion`
- `deviceId`
- `lastSeenAt` (server timestamp)
- `clientVersion`
- `lastAcknowledgedSequence`

Metadata perangkat tidak boleh memuat token autentikasi atau data pribadi yang tidak diperlukan.

## 3. Konsistensi dan konflik

- Outbox lokal tetap sumber antrean perubahan yang belum dikonfirmasi.
- Upload harus idempotent dan menggunakan transaksi/versi dokumen.
- Download tidak boleh mengubah record lokal jika ID sama tetapi isi berbeda.
- Konflik dua arah wajib masuk resolusi manual; tidak ada kebijakan last-write-wins.
- Tombstone diperlukan untuk propagasi penghapusan lintas perangkat.
- Snapshot parsial/paginasi tidak boleh ditafsirkan sebagai penghapusan.
- Baseline hanya diperbarui setelah perubahan cloud berhasil dikonfirmasi.
- Restore cloud harus memeriksa UID, kesiapan migrasi, duplikasi ID, dan relasi antar-record sebelum transaksi lokal.

## 4. Store yang diizinkan

`commodities`, `varieties`, `fertilizers`, `pesticides`, `zpts`, `lands`, `seasons`, `sops`, `sop_items`, `activities`, `monitorings`, `pests`, `incidences`, `irrigations`, `harvests`, `costs`, `revenues`, `inventory`, `inv_tx`, `nutrition_hist`, `mixed_recipes`.

Store internal (`meta`, `prefs`, outbox, sequence, baseline) tidak boleh diunggah sebagai data bisnis.

## 5. Gerbang aktivasi

Cloud read/write tetap nonaktif sampai:
1. Adapter Firestore Android diuji dengan Firebase Auth UID aktual.
2. Firestore Security Rules diuji di Firebase Emulator untuk akun sendiri, akun lain, dan pengguna tanpa autentikasi.
3. Upload idempotent, retry, pagination, tombstone, dan konflik diuji.
4. Restore cloud diuji pada database kosong dan database berisi data.
5. Uji Android lintas dua akun memastikan tidak ada kebocoran data.
