// ===== APLIKASI KOLEKSIKU (terhubung ke PHP + MySQL) =====
// Semua data dibaca dan disimpan lewat api.php. Halaman ini hanya boleh dibuka
// setelah login (login.php); jika sesi tidak ada, otomatis diarahkan ke login.
// Buka lewat server, mis. http://localhost/koleksiku/  (bukan klik dua kali file).

const $ = (id) => document.getElementById(id);

let CSRF = "";
let data = { genre: [], buku: [], teman: [], pinjam: [] };

const hariIni = () => new Date().toLocaleDateString("en-CA");

function escapeHTML(teks) {
  return String(teks ?? "").replace(/[&<>"']/g, (k) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[k]);
}

function formatTanggal(iso) {
  if (!iso) return "-";
  const [t, b, h] = iso.split("-");
  return `${h}/${b}/${t}`;
}

// ---------- KOMUNIKASI DENGAN SERVER ----------

async function api(aksi, isi = {}) {
  try {
    const res = await fetch("api.php", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": CSRF },
      body: JSON.stringify({ aksi, ...isi })
    });

    if (res.status === 401) {
      window.location.replace("login.php");
      return { ok: false, pesan: "Sesi berakhir." };
    }
    return await res.json();
  } catch (e) {
    return { ok: false, pesan: "Tidak dapat terhubung ke server." };
  }
}

async function muatData() {
  const h = await api("muat");
  if (h.ok) {
    data = h.data;
  } else {
    toast(h.pesan || "Gagal memuat data.", false);
  }
}

// Kirim perubahan, tampilkan notifikasi, lalu muat ulang data dari database
async function jalankan(aksi, isi, dialogId) {
  const h = await api(aksi, isi);
  toast(h.pesan || (h.ok ? "Berhasil." : "Gagal."), h.ok);

  if (h.ok) {
    if (dialogId) $(dialogId).close();
    await muatData();
    renderSemua();
  }
  return h.ok;
}

// ---------- PEMBANTU ----------

const cariGenre = (id) => data.genre.find((g) => g.id === id);
const cariBuku = (id) => data.buku.find((b) => b.id === id);
const cariTeman = (id) => data.teman.find((t) => t.id === id);
const namaGenre = (id) => cariGenre(id)?.nama || "-";

const pinjamanAktifBuku = (bukuId) =>
  data.pinjam.find((p) => p.bukuId === bukuId && p.status === "Dipinjam");

const statusBuku = (bukuId) => (pinjamanAktifBuku(bukuId) ? "Dipinjam" : "Tersedia");

const labelBuku = (b) =>
  b ? b.judul + (b.volume ? ` Vol. ${b.volume}` : "") : "Data buku tidak tersedia";

function badgeStatus(status) {
  const kelas = status === "Tersedia" || status === "Dikembalikan" ? "badge-hijau" : "badge-oranye";
  return `<span class="badge ${kelas}">${escapeHTML(status)}</span>`;
}

function badgeKondisi(kondisi) {
  const kelas = kondisi === "Baik" ? "badge-hijau" : kondisi === "Cukup" ? "badge-abu" : "badge-merah";
  return `<span class="badge ${kelas}">${escapeHTML(kondisi)}</span>`;
}

function baris(kolom, isi) {
  return `<tr><td colspan="${kolom}" class="kosong">${isi}</td></tr>`;
}

// Notifikasi. Wadahnya "popover" agar tampil di atas dialog yang sedang terbuka.
function toast(pesan, berhasil = true) {
  const wadah = $("toastWadah");
  const el = document.createElement("div");
  el.className = "toast" + (berhasil ? "" : " gagal");
  el.textContent = pesan;
  wadah.appendChild(el);

  try {
    if (wadah.hidePopover) {
      wadah.hidePopover();
      wadah.showPopover();
    }
  } catch (e) { /* browser lama: abaikan */ }

  setTimeout(() => el.remove(), 3200);
}

// isi <select> tanpa menghilangkan pilihan yang sedang aktif
function isiSelect(el, opsi, placeholder) {
  const lama = el.value;
  el.innerHTML =
    (placeholder !== undefined ? `<option value="">${escapeHTML(placeholder)}</option>` : "") +
    opsi.map((o) => `<option value="${escapeHTML(o.nilai)}">${escapeHTML(o.teks)}</option>`).join("");
  if (opsi.some((o) => o.nilai === lama) || (lama === "" && placeholder !== undefined)) {
    el.value = lama;
  }
}

// ---------- NAVIGASI ----------

function gantiHalaman(nama) {
  document.querySelectorAll(".page").forEach((h) => h.classList.toggle("hidden", h.id !== nama));
  document.querySelectorAll(".menu").forEach((m) => m.classList.toggle("active", m.dataset.page === nama));
  renderSemua();
}

document.querySelectorAll(".menu").forEach((m) =>
  m.addEventListener("click", () => gantiHalaman(m.dataset.page))
);

document.querySelectorAll("[data-tutup]").forEach((b) =>
  b.addEventListener("click", () => $(b.dataset.tutup).close())
);

$("tombolKeluar").addEventListener("click", async () => {
  if (!confirm("Yakin ingin keluar dari aplikasi?")) return;
  await api("logout");
  window.location.href = "login.php";
});

// ---------- GENRE ----------

function bukaFormGenre(id = "") {
  $("genreForm").reset();
  $("idGenre").value = id;
  $("judulFormGenre").textContent = id ? "Edit Genre" : "Tambah Genre";
  if (id) $("namaGenre").value = cariGenre(id)?.nama || "";
  $("dialogGenre").showModal();
}

$("tambahGenre").addEventListener("click", () => bukaFormGenre());

$("genreForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("idGenre").value;
  const nama = $("namaGenre").value.trim();

  if (!nama) return toast("Nama genre wajib diisi.", false);

  if (data.genre.some((g) => g.id !== id && g.nama.toLowerCase() === nama.toLowerCase())) {
    return toast("Genre tersebut sudah ada.", false);
  }

  await jalankan("genre_simpan", { id, nama }, "dialogGenre");
});

function renderGenre() {
  const kata = $("cariGenre").value.trim().toLowerCase();
  const hasil = data.genre.filter((g) => g.nama.toLowerCase().includes(kata));

  $("tabelGenre").innerHTML = hasil.length
    ? hasil.map((g) => `
      <tr>
        <td>${escapeHTML(g.nama)}</td>
        <td>${data.buku.filter((b) => b.genreId === g.id).length}</td>
        <td>
          <button data-edit-genre="${g.id}">Edit</button>
          <button class="danger" data-hapus-genre="${g.id}">Hapus</button>
        </td>
      </tr>`).join("")
    : baris(3, "Data tidak ditemukan.");
}

$("cariGenre").addEventListener("input", renderGenre);

$("tabelGenre").addEventListener("click", async (e) => {
  const edit = e.target.closest("[data-edit-genre]");
  const hapus = e.target.closest("[data-hapus-genre]");

  if (edit) bukaFormGenre(edit.dataset.editGenre);

  if (hapus) {
    const g = cariGenre(hapus.dataset.hapusGenre);
    if (!g) return;
    if (data.buku.some((b) => b.genreId === g.id)) {
      return toast("Genre masih dipakai oleh koleksi. Ubah genre koleksi terlebih dahulu.", false);
    }
    if (confirm(`Hapus genre "${g.nama}"?`)) {
      await jalankan("genre_hapus", { id: g.id });
    }
  }
});

// ---------- KOLEKSI ----------

function bukaFormBuku(id = "") {
  if (data.genre.length === 0) {
    toast("Tambahkan genre terlebih dahulu.", false);
    gantiHalaman("genre");
    return;
  }

  $("bukuForm").reset();
  $("idBuku").value = id;
  $("judulFormBuku").textContent = id ? "Edit Koleksi" : "Tambah Koleksi";

  isiSelect($("genreBuku"), data.genre.map((g) => ({ nilai: g.id, teks: g.nama })));

  if (id) {
    const b = cariBuku(id);
    if (!b) return;
    $("judulBuku").value = b.judul;
    $("penulisBuku").value = b.penulis;
    $("genreBuku").value = b.genreId;
    $("volumeBuku").value = b.volume || "";
    $("tahunBuku").value = b.tahun;
    $("kondisiBuku").value = b.kondisi;
  }

  $("dialogBuku").showModal();
}

$("tambahBuku").addEventListener("click", () => bukaFormBuku());

$("bukuForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = $("idBuku").value;
  const judul = $("judulBuku").value.trim();
  const penulis = $("penulisBuku").value.trim();
  const genreId = $("genreBuku").value;
  const volume = $("volumeBuku").value.trim();
  const tahun = Number($("tahunBuku").value);
  const kondisi = $("kondisiBuku").value;
  const tahunMaks = new Date().getFullYear() + 1;

  if (!judul || !penulis || !genreId) {
    return toast("Judul, penulis, dan genre wajib diisi.", false);
  }
  if (volume.length > 20) {
    return toast("Volume maksimal 20 karakter.", false);
  }
  if (!Number.isInteger(tahun) || tahun < 1901 || tahun > tahunMaks) {
    return toast(`Tahun terbit harus antara 1901 dan ${tahunMaks}.`, false);
  }
  if (data.buku.some((b) =>
        b.id !== id &&
        b.judul.toLowerCase() === judul.toLowerCase() &&
        String(b.volume || "").toLowerCase() === volume.toLowerCase())) {
    return toast("Koleksi dengan judul dan volume yang sama sudah ada.", false);
  }

  await jalankan("buku_simpan", { id, judul, penulis, genreId, volume, tahun, kondisi }, "dialogBuku");
});

function renderBuku() {
  isiSelect(
    $("filterGenreBuku"),
    data.genre.map((g) => ({ nilai: g.id, teks: g.nama })),
    "Semua genre"
  );

  const kata = $("cariBuku").value.trim().toLowerCase();
  const fGenre = $("filterGenreBuku").value;
  const fStatus = $("filterStatusBuku").value;

  const hasil = data.buku.filter((b) =>
    `${b.judul} ${b.penulis} ${namaGenre(b.genreId)}`.toLowerCase().includes(kata) &&
    (!fGenre || b.genreId === fGenre) &&
    (!fStatus || statusBuku(b.id) === fStatus)
  );

  $("tabelBuku").innerHTML = hasil.length
    ? hasil.map((b) => `
      <tr>
        <td>${escapeHTML(b.judul)}</td>
        <td>${escapeHTML(b.penulis)}</td>
        <td>${escapeHTML(namaGenre(b.genreId))}</td>
        <td>${escapeHTML(b.volume || "-")}</td>
        <td>${b.tahun}</td>
        <td>${badgeKondisi(b.kondisi)}</td>
        <td>${badgeStatus(statusBuku(b.id))}</td>
        <td>
          <button data-edit-buku="${b.id}">Edit</button>
          <button class="danger" data-hapus-buku="${b.id}">Hapus</button>
        </td>
      </tr>`).join("")
    : baris(8, "Data tidak ditemukan.");
}

["cariBuku", "filterGenreBuku", "filterStatusBuku"].forEach((id) =>
  $(id).addEventListener("input", renderBuku)
);

$("tabelBuku").addEventListener("click", async (e) => {
  const edit = e.target.closest("[data-edit-buku]");
  const hapus = e.target.closest("[data-hapus-buku]");

  if (edit) bukaFormBuku(edit.dataset.editBuku);

  if (hapus) {
    const id = hapus.dataset.hapusBuku;
    if (pinjamanAktifBuku(id)) {
      return toast("Koleksi masih dipinjam dan belum bisa dihapus.", false);
    }
    if (data.pinjam.some((p) => p.bukuId === id)) {
      return toast("Koleksi sudah memiliki riwayat peminjaman, tidak dapat dihapus. Hapus transaksinya terlebih dahulu jika salah input.", false);
    }
    if (confirm("Yakin ingin menghapus koleksi ini?")) {
      await jalankan("buku_hapus", { id });
    }
  }
});

// ---------- TEMAN ----------

function bukaFormTeman(id = "") {
  $("temanForm").reset();
  $("idTeman").value = id;
  $("judulFormTeman").textContent = id ? "Edit Teman" : "Tambah Teman";
  if (id) {
    const t = cariTeman(id);
    $("namaTeman").value = t.nama;
    $("noHpTeman").value = t.noHp || "";
  }
  $("dialogTeman").showModal();
}

$("tambahTeman").addEventListener("click", () => bukaFormTeman());

$("temanForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("idTeman").value;
  const nama = $("namaTeman").value.trim();
  const noHp = $("noHpTeman").value.trim();

  if (!nama) return toast("Nama teman wajib diisi.", false);

  if (noHp && !/^[0-9+\-\s()]{5,20}$/.test(noHp)) {
    return toast("No. HP hanya boleh berisi angka (5-20 karakter).", false);
  }

  if (data.teman.some((t) => t.id !== id && t.nama.toLowerCase() === nama.toLowerCase())) {
    return toast("Nama teman tersebut sudah terdaftar.", false);
  }

  await jalankan("teman_simpan", { id, nama, noHp }, "dialogTeman");
});

function renderTeman() {
  const kata = $("cariTeman").value.trim().toLowerCase();
  const hasil = data.teman.filter((t) => `${t.nama} ${t.noHp || ""}`.toLowerCase().includes(kata));

  $("tabelTeman").innerHTML = hasil.length
    ? hasil.map((t) => `
      <tr>
        <td>${escapeHTML(t.nama)}</td>
        <td>${escapeHTML(t.noHp || "-")}</td>
        <td>${data.pinjam.filter((p) => p.temanId === t.id && p.status === "Dipinjam").length}</td>
        <td>
          <button data-edit-teman="${t.id}">Edit</button>
          <button class="danger" data-hapus-teman="${t.id}">Hapus</button>
        </td>
      </tr>`).join("")
    : baris(4, "Data tidak ditemukan.");
}

$("cariTeman").addEventListener("input", renderTeman);

$("tabelTeman").addEventListener("click", async (e) => {
  const edit = e.target.closest("[data-edit-teman]");
  const hapus = e.target.closest("[data-hapus-teman]");

  if (edit) bukaFormTeman(edit.dataset.editTeman);

  if (hapus) {
    const id = hapus.dataset.hapusTeman;
    if (data.pinjam.some((p) => p.temanId === id && p.status === "Dipinjam")) {
      return toast("Teman masih memiliki pinjaman aktif.", false);
    }
    if (data.pinjam.some((p) => p.temanId === id)) {
      return toast("Teman sudah memiliki riwayat peminjaman, tidak dapat dihapus.", false);
    }
    if (confirm("Hapus data teman ini?")) {
      await jalankan("teman_hapus", { id });
    }
  }
});

// ---------- PEMINJAMAN ----------

function renderPilihanPinjam() {
  isiSelect(
    $("pilihTeman"),
    data.teman.map((t) => ({ nilai: t.id, teks: t.nama })),
    data.teman.length ? "-- Pilih teman --" : "Belum ada teman"
  );

  const tersedia = data.buku.filter((b) => statusBuku(b.id) === "Tersedia" && b.kondisi !== "Rusak");
  isiSelect(
    $("pilihBuku"),
    tersedia.map((b) => ({ nilai: b.id, teks: labelBuku(b) })),
    tersedia.length ? "-- Pilih buku --" : "Tidak ada buku tersedia"
  );

  if (!$("tanggalPinjam").value) $("tanggalPinjam").value = hariIni();
}

$("pinjamForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const temanId = $("pilihTeman").value;
  const bukuId = $("pilihBuku").value;
  const tanggal = $("tanggalPinjam").value;
  const catatan = $("catatanPinjam").value.trim();

  if (!temanId || !bukuId || !tanggal) {
    return toast("Teman, buku, dan tanggal pinjam wajib diisi.", false);
  }

  const buku = cariBuku(bukuId);
  if (!cariTeman(temanId) || !buku) return toast("Data teman atau buku tidak valid.", false);
  if (statusBuku(bukuId) !== "Tersedia") return toast("Buku sedang dipinjam.", false);
  if (buku.kondisi === "Rusak") return toast("Buku berkondisi rusak tidak dapat dipinjamkan.", false);

  const berhasil = await jalankan("pinjam_tambah", { temanId, bukuId, tanggal, catatan });
  if (berhasil) {
    $("catatanPinjam").value = "";
    $("pilihBuku").value = "";
  }
});

function renderPinjam() {
  const kata = $("cariTransaksi").value.trim().toLowerCase();
  const fStatus = $("filterStatusTransaksi").value;

  const hasil = [...data.pinjam].reverse().filter((p) => {
    const teks = `${cariTeman(p.temanId)?.nama || ""} ${labelBuku(cariBuku(p.bukuId))}`.toLowerCase();
    return teks.includes(kata) && (!fStatus || p.status === fStatus);
  });

  $("tabelPinjam").innerHTML = hasil.length
    ? hasil.map((p) => `
      <tr>
        <td>${escapeHTML(cariTeman(p.temanId)?.nama || "Data teman tidak tersedia")}</td>
        <td>${escapeHTML(labelBuku(cariBuku(p.bukuId)))}</td>
        <td>${formatTanggal(p.tanggal)}</td>
        <td>${formatTanggal(p.tanggalKembali)}</td>
        <td>${badgeStatus(p.status)}</td>
        <td>${escapeHTML(p.catatan || "-")}</td>
        <td>
          ${p.status === "Dipinjam" ? `<button class="success" data-kembali="${p.id}">Kembalikan</button>` : ""}
          <button data-edit-transaksi="${p.id}">Edit</button>
          <button class="danger" data-hapus-transaksi="${p.id}">Hapus</button>
        </td>
      </tr>`).join("")
    : baris(7, "Data tidak ditemukan.");
}

["cariTransaksi", "filterStatusTransaksi"].forEach((id) =>
  $(id).addEventListener("input", renderPinjam)
);

$("tabelPinjam").addEventListener("click", async (e) => {
  const kembali = e.target.closest("[data-kembali]");
  const edit = e.target.closest("[data-edit-transaksi]");
  const hapus = e.target.closest("[data-hapus-transaksi]");

  if (kembali) {
    const p = data.pinjam.find((x) => x.id === kembali.dataset.kembali);
    if (!p || p.status !== "Dipinjam") return;
    if (confirm("Catat buku ini sudah dikembalikan?")) {
      await jalankan("pinjam_kembali", { id: p.id, tanggalKembali: hariIni() });
    }
  }

  if (edit) bukaFormTransaksi(edit.dataset.editTransaksi);

  if (hapus) {
    const p = data.pinjam.find((x) => x.id === hapus.dataset.hapusTransaksi);
    if (!p) return;
    const peringatan = p.status === "Dipinjam"
      ? "Transaksi ini masih aktif. Menghapusnya akan mengembalikan status buku menjadi Tersedia. Lanjutkan?"
      : "Hapus transaksi ini dari riwayat?";
    if (confirm(peringatan)) {
      await jalankan("pinjam_hapus", { id: p.id });
    }
  }
});

function bukaFormTransaksi(id) {
  const p = data.pinjam.find((x) => x.id === id);
  if (!p) return;

  $("idTransaksi").value = id;
  $("infoTransaksi").textContent =
    `${cariTeman(p.temanId)?.nama || "Teman?"} meminjam ${labelBuku(cariBuku(p.bukuId))} (${p.status})`;
  $("tglPinjamEdit").value = p.tanggal;
  $("tglKembaliEdit").value = p.tanggalKembali || "";
  $("catatanEdit").value = p.catatan || "";
  $("barisTglKembali").classList.toggle("hidden", p.status !== "Dikembalikan");
  $("dialogTransaksi").showModal();
}

$("transaksiForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const p = data.pinjam.find((x) => x.id === $("idTransaksi").value);
  if (!p) return;

  const tglPinjam = $("tglPinjamEdit").value;
  const tglKembali = $("tglKembaliEdit").value;

  if (!tglPinjam) return toast("Tanggal pinjam wajib diisi.", false);

  if (p.status === "Dikembalikan") {
    if (!tglKembali) return toast("Tanggal kembali wajib diisi.", false);
    if (tglKembali < tglPinjam) return toast("Tanggal kembali tidak boleh sebelum tanggal pinjam.", false);
  }

  await jalankan("pinjam_ubah", {
    id: p.id,
    tanggal: tglPinjam,
    tanggalKembali: tglKembali,
    catatan: $("catatanEdit").value.trim()
  }, "dialogTransaksi");
});

// ---------- DASHBOARD ----------

function selisihHari(dariIso) {
  const a = new Date(dariIso + "T00:00:00");
  const b = new Date(hariIni() + "T00:00:00");
  return Math.max(0, Math.round((b - a) / 86400000));
}

function renderDashboard() {
  const dipinjam = data.pinjam.filter((p) => p.status === "Dipinjam");

  $("totalBuku").textContent = data.buku.length;
  $("totalDipinjam").textContent = dipinjam.length;
  $("totalTersedia").textContent = data.buku.filter((b) => statusBuku(b.id) === "Tersedia").length;
  $("totalTeman").textContent = data.teman.length;
  $("totalTransaksi").textContent = data.pinjam.length;

  $("tabelDashboardPinjam").innerHTML = dipinjam.length
    ? dipinjam.map((p) => `
      <tr>
        <td>${escapeHTML(cariTeman(p.temanId)?.nama || "-")}</td>
        <td>${escapeHTML(labelBuku(cariBuku(p.bukuId)))}</td>
        <td>${formatTanggal(p.tanggal)}</td>
        <td>${selisihHari(p.tanggal)}</td>
      </tr>`).join("")
    : baris(4, "Tidak ada buku yang sedang dipinjam.");

  const terakhir = [...data.pinjam].reverse().slice(0, 5);
  $("tabelDashboardRiwayat").innerHTML = terakhir.length
    ? terakhir.map((p) => `
      <tr>
        <td>${escapeHTML(cariTeman(p.temanId)?.nama || "-")}</td>
        <td>${escapeHTML(labelBuku(cariBuku(p.bukuId)))}</td>
        <td>${formatTanggal(p.tanggal)}</td>
        <td>${badgeStatus(p.status)}</td>
      </tr>`).join("")
    : baris(4, "Belum ada transaksi.");
}

// ---------- LAPORAN ----------
// Semua angka dan tabel dihitung dari data yang dibaca dari database.

function ambilFilterLaporan() {
  return {
    genreId: $("filterGenreLaporan").value,
    status: $("filterStatusLaporan").value,
    temanId: $("filterTemanLaporan").value,
    dari: $("filterDari").value,
    sampai: $("filterSampai").value
  };
}

function barisTotal(kolom, label, jumlah) {
  return `<tr><td colspan="${kolom - 1}">${label}</td><td>${jumlah}</td></tr>`;
}

function renderLaporan() {
  isiSelect(
    $("filterGenreLaporan"),
    data.genre.map((g) => ({ nilai: g.id, teks: g.nama })),
    "Semua genre"
  );
  isiSelect(
    $("filterTemanLaporan"),
    data.teman.map((t) => ({ nilai: t.id, teks: t.nama })),
    "Semua teman"
  );

  const { genreId, status, temanId, dari, sampai } = ambilFilterLaporan();

  if (dari && sampai && dari > sampai) {
    toast("Tanggal awal tidak boleh melebihi tanggal akhir.", false);
  }

  const koleksi = data.buku.filter((b) =>
    (!genreId || b.genreId === genreId) && (!status || statusBuku(b.id) === status)
  );

  const transaksi = data.pinjam.filter((p) => {
    const b = cariBuku(p.bukuId);
    if (genreId && (!b || b.genreId !== genreId)) return false;
    if (temanId && p.temanId !== temanId) return false;
    if (dari && p.tanggal < dari) return false;
    if (sampai && p.tanggal > sampai) return false;
    return true;
  });

  const sedangDipinjam = transaksi.filter((p) => p.status === "Dipinjam");
  const dipinjamKoleksi = koleksi.filter((b) => statusBuku(b.id) === "Dipinjam").length;

  $("laporanJudul").textContent = koleksi.length;
  $("laporanTersedia").textContent = koleksi.length - dipinjamKoleksi;
  $("laporanDipinjam").textContent = dipinjamKoleksi;
  $("laporanTransaksi").textContent = transaksi.length;
  $("laporanKembali").textContent = transaksi.filter((p) => p.status === "Dikembalikan").length;

  // 1. Daftar koleksi berdasarkan genre/status
  $("tabelLaporanKoleksi").innerHTML = koleksi.length
    ? koleksi.map((b) => `
      <tr>
        <td>${escapeHTML(b.judul)}</td>
        <td>${escapeHTML(b.penulis)}</td>
        <td>${escapeHTML(namaGenre(b.genreId))}</td>
        <td>${escapeHTML(b.volume || "-")}</td>
        <td>${badgeKondisi(b.kondisi)}</td>
        <td>${badgeStatus(statusBuku(b.id))}</td>
      </tr>`).join("")
    : baris(6, "Data tidak ditemukan.");
  $("footLaporanKoleksi").innerHTML = koleksi.length
    ? barisTotal(6, "Total koleksi", koleksi.length) : "";

  // 2. Daftar buku yang sedang dipinjam
  $("tabelLaporanDipinjam").innerHTML = sedangDipinjam.length
    ? sedangDipinjam.map((p) => {
        const b = cariBuku(p.bukuId);
        return `<tr>
          <td>${escapeHTML(labelBuku(b))}</td>
          <td>${escapeHTML(namaGenre(b?.genreId))}</td>
          <td>${escapeHTML(cariTeman(p.temanId)?.nama || "-")}</td>
          <td>${formatTanggal(p.tanggal)}</td>
        </tr>`;
      }).join("")
    : baris(4, "Data tidak ditemukan.");
  $("footLaporanDipinjam").innerHTML = sedangDipinjam.length
    ? barisTotal(4, "Total sedang dipinjam", sedangDipinjam.length) : "";

  // 3. Rekap peminjaman per teman
  const daftarTeman = data.teman.filter((t) => !temanId || t.id === temanId);
  let tJumlah = 0, tAktif = 0, tKembali = 0;

  const barisTeman = daftarTeman.map((t) => {
    const milik = transaksi.filter((p) => p.temanId === t.id);
    const aktif = milik.filter((p) => p.status === "Dipinjam").length;
    tJumlah += milik.length; tAktif += aktif; tKembali += milik.length - aktif;
    return { t, jumlah: milik.length, aktif };
  }).filter((r) => r.jumlah > 0);

  $("tabelRekapTeman").innerHTML = barisTeman.length
    ? barisTeman.map((r) => `
      <tr>
        <td>${escapeHTML(r.t.nama)}</td>
        <td>${r.jumlah}</td>
        <td>${r.aktif}</td>
        <td>${r.jumlah - r.aktif}</td>
      </tr>`).join("")
    : baris(4, "Data tidak ditemukan.");
  $("footRekapTeman").innerHTML = barisTeman.length
    ? `<tr><td>Total</td><td>${tJumlah}</td><td>${tAktif}</td><td>${tKembali}</td></tr>` : "";

  // 4. Riwayat peminjaman
  const riwayat = [...transaksi].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  $("tabelLaporanRiwayat").innerHTML = riwayat.length
    ? riwayat.map((p) => {
        const b = cariBuku(p.bukuId);
        return `<tr>
          <td>${formatTanggal(p.tanggal)}</td>
          <td>${escapeHTML(cariTeman(p.temanId)?.nama || "-")}</td>
          <td>${escapeHTML(labelBuku(b))}</td>
          <td>${escapeHTML(namaGenre(b?.genreId))}</td>
          <td>${badgeStatus(p.status)}</td>
          <td>${formatTanggal(p.tanggalKembali)}</td>
        </tr>`;
      }).join("")
    : baris(6, "Data tidak ditemukan.");
  $("footLaporanRiwayat").innerHTML = riwayat.length
    ? barisTotal(6, "Total transaksi", riwayat.length) : "";
}

["filterGenreLaporan", "filterStatusLaporan", "filterTemanLaporan", "filterDari", "filterSampai"]
  .forEach((id) => $(id).addEventListener("change", renderLaporan));

$("resetLaporan").addEventListener("click", () => {
  ["filterGenreLaporan", "filterStatusLaporan", "filterTemanLaporan", "filterDari", "filterSampai"]
    .forEach((id) => { $(id).value = ""; });
  renderLaporan();
});

$("cetakLaporan").addEventListener("click", () => window.print());

// ---------- RENDER & MULAI ----------

function renderSemua() {
  renderGenre();
  renderBuku();
  renderTeman();
  renderPilihanPinjam();
  renderPinjam();
  renderDashboard();
  renderLaporan();
}

async function mulai() {
  try {
    // Memeriksa sesi login sekaligus mengambil token keamanan
    const res = await fetch("api.php?aksi=token", { credentials: "same-origin" });

    if (res.status === 401) {
      window.location.replace("login.php");
      return;
    }

    const h = await res.json();
    CSRF = h.token;
    $("namaPengguna").textContent = h.nama || "";
  } catch (e) {
    document.body.classList.remove("memuat");
    toast("Tidak dapat terhubung ke server. Buka lewat http://localhost/koleksiku/ dan pastikan Apache + MySQL aktif.", false);
    return;
  }

  await muatData();
  renderSemua();
  document.body.classList.remove("memuat");
}

mulai();
