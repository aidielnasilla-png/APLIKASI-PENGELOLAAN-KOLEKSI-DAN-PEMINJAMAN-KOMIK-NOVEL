-- =====================================================================
--  KOLEKSIKU - DATABASE LENGKAP (satu file)
--  Aplikasi Data Koleksi dan Peminjaman Komik/Novel Pribadi  (PRO-11)
--  DBMS : MySQL 8.0.16+ / MariaDB 10.2+
--
--  Cara pakai: buka phpMyAdmin > tab SQL > tempel seluruh isi file > Go.
--  Perhatian : database `koleksiku` lama (jika ada) akan DIHAPUS dan dibuat ulang.
--
--  Isi:
--    1. Tabel: genre, koleksi, teman, pinjam_koleksi, pengguna, log_login
--    2. Trigger  : status koleksi otomatis sesuai transaksi
--    3. View     : katalog, riwayat, buku dipinjam, pengguna aman
--    4. Prosedur : sp_daftar_pengguna, sp_login, sp_ganti_password
--    5. Data uji + akun admin
--    6. Contoh query laporan
-- =====================================================================

DROP DATABASE IF EXISTS koleksiku;
CREATE DATABASE koleksiku CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE koleksiku;

-- =====================================================================
-- 1. TABEL
-- =====================================================================

CREATE TABLE genre (
  id_genre    INT          NOT NULL AUTO_INCREMENT,
  nama_genre  VARCHAR(50)  NOT NULL,
  PRIMARY KEY (id_genre),
  UNIQUE KEY uq_genre_nama (nama_genre)
) ENGINE=InnoDB;

CREATE TABLE koleksi (
  id_koleksi  INT          NOT NULL AUTO_INCREMENT,
  id_genre    INT          NOT NULL,
  judul       VARCHAR(150) NOT NULL,
  penulis     VARCHAR(100) NOT NULL,
  volume      VARCHAR(20)  NOT NULL DEFAULT '',
  tahun       YEAR         NOT NULL,
  kondisi     VARCHAR(30)  NOT NULL DEFAULT 'Baik',
  status      VARCHAR(20)  NOT NULL DEFAULT 'Tersedia',
  PRIMARY KEY (id_koleksi),
  UNIQUE KEY uq_koleksi_judul_volume (judul, volume),
  KEY idx_koleksi_genre (id_genre),
  KEY idx_koleksi_status (status),
  CONSTRAINT fk_koleksi_genre FOREIGN KEY (id_genre)
    REFERENCES genre (id_genre) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_koleksi_kondisi CHECK (kondisi IN ('Baik', 'Cukup', 'Rusak')),
  CONSTRAINT ck_koleksi_status  CHECK (status IN ('Tersedia', 'Dipinjam'))
) ENGINE=InnoDB;

CREATE TABLE teman (
  id_teman  INT          NOT NULL AUTO_INCREMENT,
  nama      VARCHAR(100) NOT NULL,
  no_hp     VARCHAR(20)  NULL,
  PRIMARY KEY (id_teman),
  UNIQUE KEY uq_teman_nama (nama)
) ENGINE=InnoDB;

CREATE TABLE pinjam_koleksi (
  id_pinjam    INT          NOT NULL AUTO_INCREMENT,
  id_koleksi   INT          NOT NULL,
  id_teman     INT          NOT NULL,
  tgl_pinjam   DATE         NOT NULL,
  tgl_kembali  DATE         NULL,
  status       VARCHAR(20)  NOT NULL DEFAULT 'Dipinjam',
  catatan      VARCHAR(200) NULL,
  PRIMARY KEY (id_pinjam),
  KEY idx_pinjam_koleksi (id_koleksi),
  KEY idx_pinjam_teman (id_teman),
  KEY idx_pinjam_tanggal (tgl_pinjam),
  CONSTRAINT fk_pinjam_koleksi FOREIGN KEY (id_koleksi)
    REFERENCES koleksi (id_koleksi) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_pinjam_teman FOREIGN KEY (id_teman)
    REFERENCES teman (id_teman) ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT ck_pinjam_status  CHECK (status IN ('Dipinjam', 'Dikembalikan')),
  CONSTRAINT ck_pinjam_tanggal CHECK (tgl_kembali IS NULL OR tgl_kembali >= tgl_pinjam)
) ENGINE=InnoDB;

CREATE TABLE pengguna (
  id_pengguna      INT          NOT NULL AUTO_INCREMENT,
  nama_lengkap     VARCHAR(60)  NOT NULL,
  username         VARCHAR(20)  NOT NULL,
  email            VARCHAR(100) NOT NULL,
  salt             CHAR(32)     NOT NULL,
  password_hash    CHAR(64)     NOT NULL,
  aktif            TINYINT(1)   NOT NULL DEFAULT 1,
  gagal_login      TINYINT      NOT NULL DEFAULT 0,
  terkunci_sampai  DATETIME     NULL,
  terakhir_login   DATETIME     NULL,
  dibuat_pada      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_pengguna),
  UNIQUE KEY uq_pengguna_username (username),
  UNIQUE KEY uq_pengguna_email (email),
  CONSTRAINT ck_pengguna_username CHECK (username REGEXP '^[a-z0-9_]{4,20}$'),
  CONSTRAINT ck_pengguna_aktif    CHECK (aktif IN (0, 1))
) ENGINE=InnoDB;

CREATE TABLE log_login (
  id_log       INT          NOT NULL AUTO_INCREMENT,
  id_pengguna  INT          NULL,
  identitas    VARCHAR(100) NOT NULL,
  berhasil     TINYINT(1)   NOT NULL,
  waktu        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_log),
  KEY idx_log_pengguna (id_pengguna),
  KEY idx_log_waktu (waktu),
  CONSTRAINT fk_log_pengguna FOREIGN KEY (id_pengguna)
    REFERENCES pengguna (id_pengguna) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- 2. VIEW
-- =====================================================================

CREATE VIEW v_koleksi AS
SELECT k.id_koleksi, k.judul, k.penulis, g.nama_genre, k.volume,
       k.tahun, k.kondisi, k.status
FROM koleksi k
JOIN genre g ON g.id_genre = k.id_genre;

CREATE VIEW v_pinjam AS
SELECT p.id_pinjam, t.nama AS peminjam, k.judul, k.volume,
       g.nama_genre, p.tgl_pinjam, p.tgl_kembali, p.status, p.catatan
FROM pinjam_koleksi p
JOIN teman   t ON t.id_teman   = p.id_teman
JOIN koleksi k ON k.id_koleksi = p.id_koleksi
JOIN genre   g ON g.id_genre   = k.id_genre;

CREATE VIEW v_buku_dipinjam AS
SELECT * FROM v_pinjam WHERE status = 'Dipinjam';

CREATE VIEW v_pengguna AS
SELECT id_pengguna, nama_lengkap, username, email, aktif, terakhir_login, dibuat_pada
FROM pengguna;

-- =====================================================================
-- 3. TRIGGER : status koleksi diatur otomatis dari transaksi
-- =====================================================================

DELIMITER $$

CREATE TRIGGER trg_pinjam_sebelum_insert
BEFORE INSERT ON pinjam_koleksi
FOR EACH ROW
BEGIN
  DECLARE v_status  VARCHAR(20);
  DECLARE v_kondisi VARCHAR(30);

  IF NEW.status = 'Dipinjam' THEN
    SELECT status, kondisi INTO v_status, v_kondisi
      FROM koleksi WHERE id_koleksi = NEW.id_koleksi;

    IF v_status <> 'Tersedia' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Koleksi sedang dipinjam.';
    END IF;

    IF v_kondisi = 'Rusak' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Koleksi berkondisi rusak tidak dapat dipinjamkan.';
    END IF;

    SET NEW.tgl_kembali = NULL;
  END IF;
END$$

CREATE TRIGGER trg_pinjam_setelah_insert
AFTER INSERT ON pinjam_koleksi
FOR EACH ROW
BEGIN
  IF NEW.status = 'Dipinjam' THEN
    UPDATE koleksi SET status = 'Dipinjam' WHERE id_koleksi = NEW.id_koleksi;
  END IF;
END$$

CREATE TRIGGER trg_pinjam_sebelum_update
BEFORE UPDATE ON pinjam_koleksi
FOR EACH ROW
BEGIN
  IF NEW.status = 'Dikembalikan' AND NEW.tgl_kembali IS NULL THEN
    SET NEW.tgl_kembali = CURDATE();
  END IF;
END$$

CREATE TRIGGER trg_pinjam_setelah_update
AFTER UPDATE ON pinjam_koleksi
FOR EACH ROW
BEGIN
  IF OLD.status = 'Dipinjam' AND NEW.status = 'Dikembalikan' THEN
    UPDATE koleksi SET status = 'Tersedia' WHERE id_koleksi = NEW.id_koleksi;
  END IF;
END$$

CREATE TRIGGER trg_pinjam_setelah_delete
AFTER DELETE ON pinjam_koleksi
FOR EACH ROW
BEGIN
  IF OLD.status = 'Dipinjam' THEN
    UPDATE koleksi SET status = 'Tersedia' WHERE id_koleksi = OLD.id_koleksi;
  END IF;
END$$

-- =====================================================================
-- 4. PROSEDUR LOGIN / AKUN
-- =====================================================================

-- Buat akun baru:  CALL sp_daftar_pengguna(nama, username, email, password, @pesan);
CREATE PROCEDURE sp_daftar_pengguna(
  IN  p_nama      VARCHAR(60),
  IN  p_username  VARCHAR(20),
  IN  p_email     VARCHAR(100),
  IN  p_password  VARCHAR(100),
  OUT p_pesan     VARCHAR(100)
)
proc: BEGIN
  DECLARE v_salt CHAR(32);

  SET p_nama     = TRIM(COALESCE(p_nama, ''));
  SET p_username = LOWER(TRIM(COALESCE(p_username, '')));
  SET p_email    = LOWER(TRIM(COALESCE(p_email, '')));
  SET p_password = COALESCE(p_password, '');

  IF p_nama = '' OR p_username = '' OR p_email = '' OR p_password = '' THEN
    SET p_pesan = 'Semua kolom wajib diisi.';
    LEAVE proc;
  END IF;

  IF p_username NOT REGEXP '^[a-z0-9_]{4,20}$' THEN
    SET p_pesan = 'Username 4-20 karakter: huruf, angka, dan garis bawah (_).';
    LEAVE proc;
  END IF;

  IF EXISTS (SELECT 1 FROM pengguna WHERE username = p_username) THEN
    SET p_pesan = 'Username sudah dipakai.';
    LEAVE proc;
  END IF;

  IF p_email NOT REGEXP '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]{2,}$' THEN
    SET p_pesan = 'Format email tidak valid.';
    LEAVE proc;
  END IF;

  IF EXISTS (SELECT 1 FROM pengguna WHERE email = p_email) THEN
    SET p_pesan = 'Email sudah terdaftar.';
    LEAVE proc;
  END IF;

  IF CHAR_LENGTH(p_password) < 8
     OR p_password NOT REGEXP '[A-Za-z]'
     OR p_password NOT REGEXP '[0-9]' THEN
    SET p_pesan = 'Password minimal 8 karakter dan mengandung huruf serta angka.';
    LEAVE proc;
  END IF;

  IF LOCATE(p_username, LOWER(p_password)) > 0 THEN
    SET p_pesan = 'Password tidak boleh mengandung username.';
    LEAVE proc;
  END IF;

  SET v_salt = MD5(CONCAT(UUID(), RAND()));

  INSERT INTO pengguna (nama_lengkap, username, email, salt, password_hash)
  VALUES (p_nama, p_username, p_email, v_salt, SHA2(CONCAT(v_salt, p_password), 256));

  SET p_pesan = 'OK';
END$$

-- Login (username ATAU email):  CALL sp_login(identitas, password, @pesan);
-- Salah 5 kali berturut-turut: akun dikunci 15 menit.
CREATE PROCEDURE sp_login(
  IN  p_identitas  VARCHAR(100),
  IN  p_password   VARCHAR(100),
  OUT p_pesan      VARCHAR(100)
)
proc: BEGIN
  DECLARE v_id     INT;
  DECLARE v_salt   CHAR(32);
  DECLARE v_hash   CHAR(64);
  DECLARE v_aktif  TINYINT;
  DECLARE v_gagal  TINYINT;
  DECLARE v_kunci  DATETIME;

  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_id = NULL;

  SET p_identitas = LOWER(TRIM(COALESCE(p_identitas, '')));
  SET p_password  = COALESCE(p_password, '');

  IF p_identitas = '' OR p_password = '' THEN
    SET p_pesan = 'Username/email dan password wajib diisi.';
    LEAVE proc;
  END IF;

  SET v_id = NULL;
  SELECT id_pengguna, salt, password_hash, aktif, gagal_login, terkunci_sampai
    INTO v_id, v_salt, v_hash, v_aktif, v_gagal, v_kunci
    FROM pengguna
   WHERE username = p_identitas OR email = p_identitas
   LIMIT 1;

  IF v_id IS NULL THEN
    INSERT INTO log_login (id_pengguna, identitas, berhasil) VALUES (NULL, p_identitas, 0);
    SET p_pesan = 'Username/email atau password salah!';
    LEAVE proc;
  END IF;

  IF v_aktif = 0 THEN
    INSERT INTO log_login (id_pengguna, identitas, berhasil) VALUES (v_id, p_identitas, 0);
    SET p_pesan = 'Akun tidak aktif.';
    LEAVE proc;
  END IF;

  IF v_kunci IS NOT NULL AND v_kunci > NOW() THEN
    INSERT INTO log_login (id_pengguna, identitas, berhasil) VALUES (v_id, p_identitas, 0);
    SET p_pesan = CONCAT('Akun terkunci sementara hingga ', DATE_FORMAT(v_kunci, '%H:%i'), '.');
    LEAVE proc;
  END IF;

  IF SHA2(CONCAT(v_salt, p_password), 256) = v_hash THEN
    UPDATE pengguna
       SET gagal_login = 0, terkunci_sampai = NULL, terakhir_login = NOW()
     WHERE id_pengguna = v_id;

    INSERT INTO log_login (id_pengguna, identitas, berhasil) VALUES (v_id, p_identitas, 1);
    SET p_pesan = 'OK';

    SELECT id_pengguna, nama_lengkap, username, email
      FROM pengguna WHERE id_pengguna = v_id;
  ELSE
    SET v_gagal = v_gagal + 1;

    IF v_gagal >= 5 THEN
      UPDATE pengguna
         SET gagal_login = 0, terkunci_sampai = NOW() + INTERVAL 15 MINUTE
       WHERE id_pengguna = v_id;
      SET p_pesan = 'Terlalu banyak percobaan. Akun dikunci 15 menit.';
    ELSE
      UPDATE pengguna SET gagal_login = v_gagal WHERE id_pengguna = v_id;
      SET p_pesan = 'Username/email atau password salah!';
    END IF;

    INSERT INTO log_login (id_pengguna, identitas, berhasil) VALUES (v_id, p_identitas, 0);
  END IF;
END$$

-- Ganti password:  CALL sp_ganti_password(username, password_lama, password_baru, @pesan);
CREATE PROCEDURE sp_ganti_password(
  IN  p_username  VARCHAR(20),
  IN  p_lama      VARCHAR(100),
  IN  p_baru      VARCHAR(100),
  OUT p_pesan     VARCHAR(100)
)
proc: BEGIN
  DECLARE v_id    INT;
  DECLARE v_salt  CHAR(32);
  DECLARE v_hash  CHAR(64);
  DECLARE v_baru  CHAR(32);

  DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_id = NULL;

  SET p_username = LOWER(TRIM(COALESCE(p_username, '')));
  SET p_lama = COALESCE(p_lama, '');
  SET p_baru = COALESCE(p_baru, '');

  SET v_id = NULL;
  SELECT id_pengguna, salt, password_hash INTO v_id, v_salt, v_hash
    FROM pengguna WHERE username = p_username;

  IF v_id IS NULL OR SHA2(CONCAT(v_salt, p_lama), 256) <> v_hash THEN
    SET p_pesan = 'Username atau password lama salah.';
    LEAVE proc;
  END IF;

  IF CHAR_LENGTH(p_baru) < 8
     OR p_baru NOT REGEXP '[A-Za-z]'
     OR p_baru NOT REGEXP '[0-9]' THEN
    SET p_pesan = 'Password baru minimal 8 karakter dan mengandung huruf serta angka.';
    LEAVE proc;
  END IF;

  IF LOCATE(p_username, LOWER(p_baru)) > 0 THEN
    SET p_pesan = 'Password baru tidak boleh mengandung username.';
    LEAVE proc;
  END IF;

  SET v_baru = MD5(CONCAT(UUID(), RAND()));

  UPDATE pengguna
     SET salt = v_baru, password_hash = SHA2(CONCAT(v_baru, p_baru), 256)
   WHERE id_pengguna = v_id;

  SET p_pesan = 'OK';
END$$

DELIMITER ;

-- =====================================================================
-- 5. DATA UJI + AKUN ADMIN
-- =====================================================================

INSERT INTO genre (nama_genre) VALUES
  ('Komik'), ('Novel'), ('Fantasi'), ('Romantis');

INSERT INTO koleksi (id_genre, judul, penulis, volume, tahun, kondisi) VALUES
  (1, 'One Piece',      'Eiichiro Oda',  '1', 1997, 'Baik'),
  (2, 'Laskar Pelangi', 'Andrea Hirata', '',  2005, 'Cukup'),
  (3, 'Harry Potter',   'J.K. Rowling',  '1', 1997, 'Baik'),
  (4, 'Dilan 1990',     'Pidi Baiq',     '',  2014, 'Baik');

INSERT INTO teman (nama, no_hp) VALUES
  ('Rina', '081200001111'),
  ('Budi', '081200002222');

-- Transaksi aktif (trigger mengubah status koleksi menjadi Dipinjam)
INSERT INTO pinjam_koleksi (id_koleksi, id_teman, tgl_pinjam, status, catatan)
VALUES (1, 1, CURDATE(), 'Dipinjam', 'Contoh data uji');

-- Transaksi yang sudah selesai
INSERT INTO pinjam_koleksi (id_koleksi, id_teman, tgl_pinjam, tgl_kembali, status)
VALUES (2, 2, '2026-11-01', '2026-11-10', 'Dikembalikan');

-- Akun awal:  username admin  |  password koleksiku123
CALL sp_daftar_pengguna('Pemilik Koleksi', 'admin', 'admin@koleksiku.local', 'koleksiku123', @pesan);
SELECT @pesan AS hasil_buat_admin;

-- =====================================================================
-- 6. CONTOH QUERY LAPORAN (FR-07)
--    Isi variabel filter, atau biarkan NULL untuk semua data.
-- =====================================================================

SET @f_genre  = NULL;   -- contoh: 'Komik'
SET @f_status = NULL;   -- 'Tersedia' atau 'Dipinjam'
SET @f_teman  = NULL;   -- contoh: 'Rina'
SET @f_dari   = NULL;   -- contoh: '2026-11-01'
SET @f_sampai = NULL;   -- contoh: '2026-12-31'

-- 6.1 Daftar koleksi berdasarkan genre/status
SELECT judul, penulis, nama_genre, volume, kondisi, status
FROM v_koleksi
WHERE (@f_genre IS NULL OR nama_genre = @f_genre)
  AND (@f_status IS NULL OR status = @f_status)
ORDER BY nama_genre, judul;

-- 6.2 Daftar buku yang sedang dipinjam
SELECT judul, volume, nama_genre, peminjam, tgl_pinjam,
       DATEDIFF(CURDATE(), tgl_pinjam) AS lama_hari
FROM v_buku_dipinjam
WHERE (@f_genre IS NULL OR nama_genre = @f_genre)
  AND (@f_teman IS NULL OR peminjam = @f_teman)
ORDER BY tgl_pinjam;

-- 6.3 Riwayat peminjaman per teman / periode
SELECT tgl_pinjam, peminjam, judul, volume, nama_genre, status, tgl_kembali
FROM v_pinjam
WHERE (@f_genre  IS NULL OR nama_genre = @f_genre)
  AND (@f_teman  IS NULL OR peminjam = @f_teman)
  AND (@f_dari   IS NULL OR tgl_pinjam >= @f_dari)
  AND (@f_sampai IS NULL OR tgl_pinjam <= @f_sampai)
ORDER BY tgl_pinjam DESC;

-- 6.4 Rekap peminjaman per teman (dengan baris total)
SELECT COALESCE(peminjam, 'TOTAL') AS peminjam,
       COUNT(*)                     AS jumlah_pinjam,
       SUM(status = 'Dipinjam')     AS masih_dipinjam,
       SUM(status = 'Dikembalikan') AS sudah_dikembalikan
FROM v_pinjam
WHERE (@f_dari   IS NULL OR tgl_pinjam >= @f_dari)
  AND (@f_sampai IS NULL OR tgl_pinjam <= @f_sampai)
GROUP BY peminjam WITH ROLLUP;

-- 6.5 Rekap koleksi per genre (dengan baris total)
SELECT COALESCE(nama_genre, 'TOTAL') AS genre,
       COUNT(*)                      AS jumlah_koleksi,
       SUM(status = 'Tersedia')      AS tersedia,
       SUM(status = 'Dipinjam')      AS dipinjam
FROM v_koleksi
GROUP BY nama_genre WITH ROLLUP;
