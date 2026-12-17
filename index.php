<?php
// Pintu masuk: arahkan ke aplikasi jika sudah login, jika belum ke halaman login.
require_once __DIR__ . '/fungsi.php';

redirect(sudah_login() ? 'beranda.html' : 'login.php');
