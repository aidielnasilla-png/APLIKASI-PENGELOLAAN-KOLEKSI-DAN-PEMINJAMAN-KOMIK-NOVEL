<?php
require_once __DIR__ . '/fungsi.php';

if (sudah_login()) {
    redirect('beranda.html');
}

$pesan    = '';
$nama     = '';
$username = '';
$email    = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nama       = trim($_POST['nama'] ?? '');
    $username   = trim($_POST['username'] ?? '');
    $email      = trim($_POST['email'] ?? '');
    $password   = $_POST['password'] ?? '';
    $konfirmasi = $_POST['konfirmasi'] ?? '';
    $setuju     = isset($_POST['setuju']);

    if (!csrf_valid()) {
        $pesan = 'Sesi formulir tidak valid. Muat ulang halaman lalu coba lagi.';
    } elseif ($password !== $konfirmasi) {
        $pesan = 'Konfirmasi password tidak sama.';
    } elseif (!$setuju) {
        $pesan = 'Anda harus menyetujui syarat penggunaan.';
    } else {
        try {
            // Validasi lengkap (username, email, kekuatan password, duplikat) dilakukan
            // oleh prosedur sp_daftar_pengguna di database.
            $stmt = db()->prepare('CALL sp_daftar_pengguna(:nama, :username, :email, :password, @pesan)');
            $stmt->execute([
                ':nama'     => $nama,
                ':username' => $username,
                ':email'    => $email,
                ':password' => $password,
            ]);
            while ($stmt->nextRowset()) { /* habiskan semua hasil prosedur */ }
            $stmt->closeCursor();

            $hasil = db()->query('SELECT @pesan')->fetchColumn();

            if ($hasil === 'OK') {
                set_flash('Akun berhasil dibuat. Silakan masuk.');
                redirect('login.php');
            }

            $pesan = $hasil ?: 'Pendaftaran gagal.';
        } catch (PDOException $ex) {
            error_log('Daftar error: ' . $ex->getMessage());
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
  <title>Buat Akun Baru - KoleksiKu</title>
  <link rel="stylesheet" href="gaya-koleksiku.css">
</head>
<body class="login-body">
  <div class="login-card">
    <div class="logo">📚</div>
    <h1>KoleksiKu</h1>

    <form method="post" action="daftar.php" novalidate>
      <?= csrf_input() ?>
      <h3 class="auth-judul">Buat Akun Baru</h3>

      <label for="nama">Nama lengkap
        <input id="nama" name="nama" type="text" maxlength="60" value="<?= e($nama) ?>"
               placeholder="Nama Anda" autocomplete="name" required>
      </label>

      <label for="username">Username
        <input id="username" name="username" type="text" maxlength="20" value="<?= e($username) ?>"
               placeholder="4-20 karakter: huruf, angka, _" autocomplete="username" required>
      </label>

      <label for="email">Email
        <input id="email" name="email" type="email" maxlength="100" value="<?= e($email) ?>"
               placeholder="nama@email.com" autocomplete="email" required>
      </label>

      <label for="password">Password
        <input id="password" name="password" type="password"
               placeholder="Minimal 8 karakter, ada huruf dan angka" autocomplete="new-password" required>
      </label>

      <label for="konfirmasi">Ulangi password
        <input id="konfirmasi" name="konfirmasi" type="password"
               placeholder="Ketik ulang password" autocomplete="new-password" required>
      </label>

      <label class="check-row">
        <input type="checkbox"
               onchange="var t=this.checked?'text':'password';
                         document.getElementById('password').type=t;
                         document.getElementById('konfirmasi').type=t;">
        Tampilkan password
      </label>

      <label class="check-row check-syarat">
        <input name="setuju" type="checkbox">
        <span>Saya menyetujui syarat penggunaan dan bersedia data koleksi disimpan di database.</span>
      </label>

      <button type="submit">Buat Akun</button>

      <?php if ($pesan): ?>
        <p class="message" role="alert"><?= e($pesan) ?></p>
      <?php endif; ?>

      <p class="auth-switch">Sudah punya akun?
        <a href="login.php">Masuk</a>
      </p>
    </form>
  </div>
</body>
</html>
