<?php
// ===== API KOLEKSIKU =====
// Satu pintu untuk semua operasi data (genre, koleksi, teman, peminjaman).
// Dipanggil oleh aplikasi-koleksiku.js memakai fetch().
//  - GET  api.php?aksi=token  -> token CSRF + nama pengguna (juga cek sesi login)
//  - POST api.php  (JSON {aksi: "...", ...}) dengan header X-CSRF-Token

require_once __DIR__ . '/fungsi.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function jawab(bool $ok, string $pesan = '', array $tambahan = [], int $kode = 200): never
{
    http_response_code($kode);
    echo json_encode(['ok' => $ok, 'pesan' => $pesan] + $tambahan, JSON_UNESCAPED_UNICODE);
    exit;
}

// ---------- Pengaman ----------

if (!sudah_login()) {
    jawab(false, 'Sesi berakhir. Silakan login kembali.', [], 401);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (($_GET['aksi'] ?? '') === 'token') {
        jawab(true, '', [
            'token'    => csrf_token(),
            'nama'     => $_SESSION['nama'] ?? '',
            'username' => $_SESSION['username'] ?? '',
        ]);
    }
    jawab(false, 'Permintaan tidak valid.', [], 400);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jawab(false, 'Metode tidak diizinkan.', [], 405);
}

$token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) {
    jawab(false, 'Token keamanan tidak valid. Muat ulang halaman.', [], 403);
}

$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) {
    jawab(false, 'Permintaan tidak valid.', [], 400);
}

// ---------- Fungsi bantu ----------

function teks(array $in, string $kunci): string
{
    return trim((string) ($in[$kunci] ?? ''));
}

function angka(array $in, string $kunci): int
{
    return (int) ($in[$kunci] ?? 0);
}

function tanggal_valid(string $t): bool
{
    $d = DateTime::createFromFormat('Y-m-d', $t);
    return $d !== false && $d->format('Y-m-d') === $t;
}

function ada(string $sql, array $param): bool
{
    $s = db()->prepare($sql);
    $s->execute($param);
    return (bool) $s->fetchColumn();
}

function pesan_db(PDOException $e): string
{
    $kode = (int) ($e->errorInfo[1] ?? 0);

    if ($kode === 1644) {                       // SIGNAL dari trigger: pesan sudah berbahasa Indonesia
        return (string) ($e->errorInfo[2] ?? 'Aturan basis data tidak terpenuhi.');
    }
    if ($kode === 1062) return 'Data yang sama sudah ada.';
    if ($kode === 1451) return 'Data masih dipakai oleh data lain sehingga tidak dapat dihapus.';
    if ($kode === 1452) return 'Data terkait tidak ditemukan.';
    if ($kode === 3819 || $kode === 4025) return 'Data melanggar aturan validasi basis data.';

    error_log('API error: ' . $e->getMessage());
    return 'Terjadi kesalahan pada database.';
}

function muat_data(): array
{
    $pdo = db();

    $genre = array_map(
        fn ($r) => ['id' => (string) $r['id_genre'], 'nama' => $r['nama_genre']],
        $pdo->query('SELECT id_genre, nama_genre FROM genre ORDER BY nama_genre')->fetchAll()
    );

    $buku = array_map(
        fn ($r) => [
            'id'      => (string) $r['id_koleksi'],
            'judul'   => $r['judul'],
            'penulis' => $r['penulis'],
            'genreId' => (string) $r['id_genre'],
            'volume'  => $r['volume'],
            'tahun'   => (int) $r['tahun'],
            'kondisi' => $r['kondisi'],
            'status'  => $r['status'],
        ],
        $pdo->query('SELECT * FROM koleksi ORDER BY judul, volume')->fetchAll()
    );

    $teman = array_map(
        fn ($r) => ['id' => (string) $r['id_teman'], 'nama' => $r['nama'], 'noHp' => $r['no_hp'] ?? ''],
        $pdo->query('SELECT * FROM teman ORDER BY nama')->fetchAll()
    );

    $pinjam = array_map(
        fn ($r) => [
            'id'             => (string) $r['id_pinjam'],
            'temanId'        => (string) $r['id_teman'],
            'bukuId'         => (string) $r['id_koleksi'],
            'tanggal'        => $r['tgl_pinjam'],
            'tanggalKembali' => $r['tgl_kembali'] ?? '',
            'status'         => $r['status'],
            'catatan'        => $r['catatan'] ?? '',
        ],
        $pdo->query('SELECT * FROM pinjam_koleksi ORDER BY id_pinjam')->fetchAll()
    );

    return compact('genre', 'buku', 'teman', 'pinjam');
}

// ---------- Aksi ----------

$aksi = (string) ($in['aksi'] ?? '');
$pdo  = db();

try {
    switch ($aksi) {

        case 'muat':
            jawab(true, '', ['data' => muat_data()]);

        case 'logout':
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                $p = session_get_cookie_params();
                setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
            }
            session_destroy();
            jawab(true, 'Anda telah keluar.');

        // ===== GENRE =====
        case 'genre_simpan':
            $id   = angka($in, 'id');
            $nama = teks($in, 'nama');

            if ($nama === '')              jawab(false, 'Nama genre wajib diisi.');
            if (mb_strlen($nama) > 50)     jawab(false, 'Nama genre maksimal 50 karakter.');
            if (ada('SELECT 1 FROM genre WHERE nama_genre = ? AND id_genre <> ?', [$nama, $id])) {
                jawab(false, 'Genre tersebut sudah ada.');
            }

            if ($id) {
                if (!ada('SELECT 1 FROM genre WHERE id_genre = ?', [$id])) jawab(false, 'Genre tidak ditemukan.');
                $pdo->prepare('UPDATE genre SET nama_genre = ? WHERE id_genre = ?')->execute([$nama, $id]);
                jawab(true, 'Genre berhasil diubah.');
            }
            $pdo->prepare('INSERT INTO genre (nama_genre) VALUES (?)')->execute([$nama]);
            jawab(true, 'Genre berhasil ditambahkan.');

        case 'genre_hapus':
            $id = angka($in, 'id');
            if (ada('SELECT 1 FROM koleksi WHERE id_genre = ?', [$id])) {
                jawab(false, 'Genre masih dipakai oleh koleksi. Ubah genre koleksi terlebih dahulu.');
            }
            $pdo->prepare('DELETE FROM genre WHERE id_genre = ?')->execute([$id]);
            jawab(true, 'Genre berhasil dihapus.');

        // ===== KOLEKSI =====
        case 'buku_simpan':
            $id      = angka($in, 'id');
            $judul   = teks($in, 'judul');
            $penulis = teks($in, 'penulis');
            $genreId = angka($in, 'genreId');
            $volume  = teks($in, 'volume');
            $tahun   = angka($in, 'tahun');
            $kondisi = teks($in, 'kondisi');
            $tahunMaks = min((int) date('Y') + 1, 2155);

            if ($judul === '' || $penulis === '' || !$genreId) jawab(false, 'Judul, penulis, dan genre wajib diisi.');
            if (mb_strlen($judul) > 150)   jawab(false, 'Judul maksimal 150 karakter.');
            if (mb_strlen($penulis) > 100) jawab(false, 'Penulis maksimal 100 karakter.');
            if (mb_strlen($volume) > 20)   jawab(false, 'Volume maksimal 20 karakter.');
            if ($tahun < 1901 || $tahun > $tahunMaks) jawab(false, "Tahun terbit harus antara 1901 dan $tahunMaks.");
            if (!in_array($kondisi, ['Baik', 'Cukup', 'Rusak'], true)) jawab(false, 'Kondisi tidak valid.');
            if (!ada('SELECT 1 FROM genre WHERE id_genre = ?', [$genreId])) jawab(false, 'Genre tidak ditemukan.');
            if (ada('SELECT 1 FROM koleksi WHERE judul = ? AND volume = ? AND id_koleksi <> ?', [$judul, $volume, $id])) {
                jawab(false, 'Koleksi dengan judul dan volume yang sama sudah ada.');
            }

            if ($id) {
                if (!ada('SELECT 1 FROM koleksi WHERE id_koleksi = ?', [$id])) jawab(false, 'Koleksi tidak ditemukan.');
                $pdo->prepare(
                    'UPDATE koleksi SET id_genre=?, judul=?, penulis=?, volume=?, tahun=?, kondisi=? WHERE id_koleksi=?'
                )->execute([$genreId, $judul, $penulis, $volume, $tahun, $kondisi, $id]);
                jawab(true, 'Data koleksi berhasil diubah.');
            }
            $pdo->prepare(
                'INSERT INTO koleksi (id_genre, judul, penulis, volume, tahun, kondisi) VALUES (?,?,?,?,?,?)'
            )->execute([$genreId, $judul, $penulis, $volume, $tahun, $kondisi]);
            jawab(true, 'Koleksi berhasil ditambahkan.');

        case 'buku_hapus':
            $id = angka($in, 'id');
            if (ada("SELECT 1 FROM pinjam_koleksi WHERE id_koleksi = ? AND status = 'Dipinjam'", [$id])) {
                jawab(false, 'Koleksi masih dipinjam dan belum bisa dihapus.');
            }
            if (ada('SELECT 1 FROM pinjam_koleksi WHERE id_koleksi = ?', [$id])) {
                jawab(false, 'Koleksi sudah memiliki riwayat peminjaman, tidak dapat dihapus. Hapus transaksinya terlebih dahulu jika salah input.');
            }
            $pdo->prepare('DELETE FROM koleksi WHERE id_koleksi = ?')->execute([$id]);
            jawab(true, 'Koleksi berhasil dihapus.');

        // ===== TEMAN =====
        case 'teman_simpan':
            $id   = angka($in, 'id');
            $nama = teks($in, 'nama');
            $noHp = teks($in, 'noHp');

            if ($nama === '')            jawab(false, 'Nama teman wajib diisi.');
            if (mb_strlen($nama) > 100)  jawab(false, 'Nama maksimal 100 karakter.');
            if ($noHp !== '' && !preg_match('/^[0-9+\-\s()]{5,20}$/', $noHp)) {
                jawab(false, 'No. HP hanya boleh berisi angka (5-20 karakter).');
            }
            if (ada('SELECT 1 FROM teman WHERE nama = ? AND id_teman <> ?', [$nama, $id])) {
                jawab(false, 'Nama teman tersebut sudah terdaftar.');
            }
            $noHp = $noHp === '' ? null : $noHp;

            if ($id) {
                if (!ada('SELECT 1 FROM teman WHERE id_teman = ?', [$id])) jawab(false, 'Teman tidak ditemukan.');
                $pdo->prepare('UPDATE teman SET nama = ?, no_hp = ? WHERE id_teman = ?')->execute([$nama, $noHp, $id]);
                jawab(true, 'Data teman berhasil diubah.');
            }
            $pdo->prepare('INSERT INTO teman (nama, no_hp) VALUES (?, ?)')->execute([$nama, $noHp]);
            jawab(true, 'Teman berhasil ditambahkan.');

        case 'teman_hapus':
            $id = angka($in, 'id');
            if (ada("SELECT 1 FROM pinjam_koleksi WHERE id_teman = ? AND status = 'Dipinjam'", [$id])) {
                jawab(false, 'Teman masih memiliki pinjaman aktif.');
            }
            if (ada('SELECT 1 FROM pinjam_koleksi WHERE id_teman = ?', [$id])) {
                jawab(false, 'Teman sudah memiliki riwayat peminjaman, tidak dapat dihapus.');
            }
            $pdo->prepare('DELETE FROM teman WHERE id_teman = ?')->execute([$id]);
            jawab(true, 'Data teman berhasil dihapus.');

        // ===== PEMINJAMAN =====
        case 'pinjam_tambah':
            $temanId = angka($in, 'temanId');
            $bukuId  = angka($in, 'bukuId');
            $tanggal = teks($in, 'tanggal');
            $catatan = teks($in, 'catatan');

            if (!$temanId || !$bukuId || $tanggal === '') jawab(false, 'Teman, buku, dan tanggal pinjam wajib diisi.');
            if (!tanggal_valid($tanggal))   jawab(false, 'Format tanggal pinjam tidak valid.');
            if (mb_strlen($catatan) > 200)  jawab(false, 'Catatan maksimal 200 karakter.');
            if (!ada('SELECT 1 FROM teman WHERE id_teman = ?', [$temanId])) jawab(false, 'Data teman tidak valid.');

            $s = $pdo->prepare('SELECT status, kondisi FROM koleksi WHERE id_koleksi = ?');
            $s->execute([$bukuId]);
            $buku = $s->fetch();
            if (!$buku) jawab(false, 'Data buku tidak valid.');
            if ($buku['status'] !== 'Tersedia') jawab(false, 'Buku sedang dipinjam.');
            if ($buku['kondisi'] === 'Rusak')   jawab(false, 'Buku berkondisi rusak tidak dapat dipinjamkan.');

            $pdo->prepare(
                "INSERT INTO pinjam_koleksi (id_koleksi, id_teman, tgl_pinjam, status, catatan) VALUES (?,?,?,'Dipinjam',?)"
            )->execute([$bukuId, $temanId, $tanggal, $catatan === '' ? null : $catatan]);
            jawab(true, 'Peminjaman berhasil dicatat.');

        case 'pinjam_kembali':
            $id = angka($in, 'id');
            $s = $pdo->prepare('SELECT status, tgl_pinjam FROM pinjam_koleksi WHERE id_pinjam = ?');
            $s->execute([$id]);
            $p = $s->fetch();

            if (!$p) jawab(false, 'Transaksi tidak ditemukan.');
            if ($p['status'] !== 'Dipinjam') jawab(false, 'Buku ini sudah dikembalikan.');

            $tgl = teks($in, 'tanggalKembali');
            if ($tgl === '' || !tanggal_valid($tgl)) $tgl = date('Y-m-d');
            if ($tgl < $p['tgl_pinjam']) jawab(false, 'Tanggal kembali tidak boleh sebelum tanggal pinjam.');

            $pdo->prepare(
                "UPDATE pinjam_koleksi SET status = 'Dikembalikan', tgl_kembali = ? WHERE id_pinjam = ? AND status = 'Dipinjam'"
            )->execute([$tgl, $id]);
            jawab(true, 'Pengembalian buku berhasil dicatat.');

        case 'pinjam_ubah':
            $id      = angka($in, 'id');
            $tanggal = teks($in, 'tanggal');
            $tglKem  = teks($in, 'tanggalKembali');
            $catatan = teks($in, 'catatan');

            $s = $pdo->prepare('SELECT status, tgl_kembali FROM pinjam_koleksi WHERE id_pinjam = ?');
            $s->execute([$id]);
            $p = $s->fetch();

            if (!$p) jawab(false, 'Transaksi tidak ditemukan.');
            if ($tanggal === '' || !tanggal_valid($tanggal)) jawab(false, 'Tanggal pinjam wajib diisi dengan benar.');
            if (mb_strlen($catatan) > 200) jawab(false, 'Catatan maksimal 200 karakter.');

            $kembaliBaru = $p['tgl_kembali'];
            if ($p['status'] === 'Dikembalikan') {
                if ($tglKem === '' || !tanggal_valid($tglKem)) jawab(false, 'Tanggal kembali wajib diisi dengan benar.');
                if ($tglKem < $tanggal) jawab(false, 'Tanggal kembali tidak boleh sebelum tanggal pinjam.');
                $kembaliBaru = $tglKem;
            }

            $pdo->prepare('UPDATE pinjam_koleksi SET tgl_pinjam = ?, tgl_kembali = ?, catatan = ? WHERE id_pinjam = ?')
                ->execute([$tanggal, $kembaliBaru, $catatan === '' ? null : $catatan, $id]);
            jawab(true, 'Transaksi berhasil diubah.');

        case 'pinjam_hapus':
            $id = angka($in, 'id');
            if (!ada('SELECT 1 FROM pinjam_koleksi WHERE id_pinjam = ?', [$id])) jawab(false, 'Transaksi tidak ditemukan.');
            $pdo->prepare('DELETE FROM pinjam_koleksi WHERE id_pinjam = ?')->execute([$id]);
            jawab(true, 'Transaksi berhasil dihapus.');

        default:
            jawab(false, 'Aksi tidak dikenal.', [], 400);
    }
} catch (PDOException $e) {
    jawab(false, pesan_db($e));
}
