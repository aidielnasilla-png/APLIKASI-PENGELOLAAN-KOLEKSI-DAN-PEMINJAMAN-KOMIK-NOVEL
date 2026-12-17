<?php
// ===== KONEKSI DATABASE KOLEKSIKU (PDO + MySQL) =====
// Sesuaikan 4 pengaturan di bawah dengan server Anda.
// Pengaturan bawaan XAMPP/Laragon: user "root", password kosong.

const DB_HOST    = 'localhost';
const DB_NAME    = 'koleksiku';
const DB_USER    = 'root';
const DB_PASS    = '';
const DB_CHARSET = 'utf8mb4';

date_default_timezone_set('Asia/Jakarta');

// true  = halaman login/daftar menampilkan detail error teknis (untuk mencari masalah)
// false = tampilkan pesan umum saja (disarankan setelah semuanya berjalan)
const TAMPILKAN_ERROR = true;

/**
 * Mengembalikan satu objek PDO yang dipakai bersama (dibuat sekali saja).
 * Pemakaian di file lain:  $baris = db()->query("SELECT ...")->fetchAll();
 */
function db(): PDO
{
    static $pdo = null;

    if ($pdo === null) {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;

        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,   // error jadi exception
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,         // hasil berupa array asosiatif
                PDO::ATTR_EMULATE_PREPARES   => false,                    // prepared statement asli
            ]);
        } catch (PDOException $e) {
            error_log('Koneksi database gagal: ' . $e->getMessage());
            http_response_code(500);
            exit('Koneksi database gagal. Pastikan MySQL aktif, database "koleksiku" sudah dibuat, '
               . 'dan pengaturan di koneksi.php sudah benar.');
        }
    }

    return $pdo;
}
