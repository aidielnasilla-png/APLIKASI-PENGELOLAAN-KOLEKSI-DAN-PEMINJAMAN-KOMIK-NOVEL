<?php
// ===== FUNGSI BANTU: SESI, KEAMANAN FORM, PENJAGA HALAMAN =====
// Cukup tulis  require 'fungsi.php';  di bagian atas setiap halaman PHP.

require_once __DIR__ . '/koneksi.php';

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'httponly' => true,      // cookie sesi tidak bisa dibaca JavaScript
        'samesite' => 'Lax',     // mengurangi risiko CSRF
        'secure'   => !empty($_SERVER['HTTPS']),
    ]);
    session_start();
}

/** Escape teks sebelum ditampilkan di HTML (mencegah XSS). */
function e(?string $teks): string
{
    return htmlspecialchars($teks ?? '', ENT_QUOTES, 'UTF-8');
}

function redirect(string $tujuan): never
{
    header('Location: ' . $tujuan);
    exit;
}

/** Token CSRF: disisipkan di setiap form POST. */
function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_input(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function csrf_valid(): bool
{
    return isset($_POST['csrf'], $_SESSION['csrf'])
        && hash_equals($_SESSION['csrf'], (string) $_POST['csrf']);
}

function sudah_login(): bool
{
    return !empty($_SESSION['id_pengguna']);
}

/** Letakkan di halaman yang hanya boleh dibuka setelah login. */
function wajib_login(): void
{
    if (!sudah_login()) {
        redirect('login.php');
    }
}

/** Pesan satu kali (misalnya "Akun berhasil dibuat") yang hilang setelah ditampilkan. */
function set_flash(string $pesan): void
{
    $_SESSION['flash'] = $pesan;
}

function ambil_flash(): string
{
    $pesan = $_SESSION['flash'] ?? '';
    unset($_SESSION['flash']);
    return $pesan;
}
