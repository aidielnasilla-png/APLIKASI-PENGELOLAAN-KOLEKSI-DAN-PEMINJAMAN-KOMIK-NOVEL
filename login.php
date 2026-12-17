<?php
require_once __DIR__ . '/fungsi.php';

if (sudah_login()) {
    redirect('beranda.html');
}

$pesan      = '';
$identitas  = '';
$pesanSukses = ambil_flash();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $identitas = trim($_POST['identitas'] ?? '');
    $password  = $_POST['password'] ?? '';

    if (!csrf_valid()) {
        $pesan = 'Sesi formulir tidak valid. Muat ulang halaman lalu coba lagi.';
    } elseif ($identitas === '' || $password === '') {
        $pesan = 'Username/email dan password wajib diisi.';
    } else {
        try {
            // Memanggil prosedur sp_login (lihat koleksiku_login.sql)
            $stmt = db()->prepare('CALL sp_login(:identitas, :password, @pesan)');
            $stmt->execute([':identitas' => $identitas, ':password' => $password]);

            // Baca semua hasil prosedur sampai habis agar query berikutnya bisa dijalankan
            $pengguna = false;
            do {
                if ($pengguna === false && $stmt->columnCount() > 0) {
                    $pengguna = $stmt->fetch();
                }
            } while ($stmt->nextRowset());
            $stmt->closeCursor();

            $hasil = db()->query('SELECT @pesan')->fetchColumn();

            if ($hasil === 'OK' && $pengguna) {
                session_regenerate_id(true);               // cegah session fixation
                $_SESSION['id_pengguna'] = (int) $pengguna['id_pengguna'];
                $_SESSION['username']    = $pengguna['username'];
                $_SESSION['nama']        = $pengguna['nama_lengkap'];
                redirect('beranda.html');
            }

            $pesan = $hasil ?: 'Login gagal.';
        } catch (PDOException $ex) {
            error_log('Login error: ' . $ex->getMessage());
            $pesan = 'Terjadi kesalahan pada server. Pastikan database_koleksiku.sql sudah diimpor.'
                   . (TAMPILKAN_ERROR ? ' Detail: ' . $ex->getMessage() : '');
        }
    }
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login - KoleksiKu</title>
  <link rel="stylesheet" href="gaya-koleksiku.css">
</head>
<body class="login-body">
  <div class="login-card">
    <div class="logo">📚</div>
    <h1>KoleksiKu</h1>
    <p>Pengelolaan Koleksi dan Peminjaman Komik/Novel Pribadi</p>

    <form method="post" action="login.php" novalidate>
      <?= csrf_input() ?>

      <label for="identitas">Username atau Email
        <input id="identitas" name="identitas" type="text" value="<?= e($identitas) ?>"
               placeholder="Masukkan username atau email" autocomplete="username" required autofocus>
      </label>

      <label for="password">Password
        <input id="password" name="password" type="password"
               placeholder="Masukkan password" autocomplete="current-password" required>
      </label>

      <label class="check-row">
        <input id="tampilPassword" type="checkbox"
               onchange="document.getElementById('password').type = this.checked ? 'text' : 'password'">
        Tampilkan password
      </label>

      <button type="submit">Masuk ke Aplikasi</button>

      <?php if ($pesanSukses): ?>
        <p class="message sukses" role="status"><?= e($pesanSukses) ?></p>
      <?php endif; ?>
      <?php if ($pesan): ?>
        <p class="message" role="alert"><?= e($pesan) ?></p>
      <?php endif; ?>

      <p class="auth-switch">Belum punya akun?
        <a href="daftar.php">Buat akun baru</a>
      </p>
    </form>
  </div>
</body>
</html>
