// ===== OTENTIKASI KOLEKSIKU =====
// Dipakai oleh login.html (form login) dan beranda.html (penjaga sesi + logout).

const AKUN_PENGGUNA = { username: "admin", password: "admin", nama: "Pemilik Koleksi" };
const KUNCI_SESI = "koleksikuLogin";
const KUNCI_NAMA = "koleksikuNama";

function sudahLogin() {
  return sessionStorage.getItem(KUNCI_SESI) === "true";
}

// Dipanggil dari beranda.html: jika belum login, kembalikan ke halaman login.
function wajibLogin() {
  if (!sudahLogin()) {
    window.location.replace("login.html");
  }
}

function logout() {
  if (!confirm("Yakin ingin keluar dari aplikasi?")) return;
  sessionStorage.removeItem(KUNCI_SESI);
  sessionStorage.removeItem(KUNCI_NAMA);
  window.location.href = "login.html";
}

const formLogin = document.getElementById("loginForm");

if (formLogin) {
  if (sudahLogin()) {
    window.location.href = "beranda.html";
  }

  const inputPassword = document.getElementById("password");
  const pesan = document.getElementById("loginMessage");

  document.getElementById("tampilPassword").addEventListener("change", (e) => {
    inputPassword.type = e.target.checked ? "text" : "password";
  });

  formLogin.addEventListener("submit", (event) => {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = inputPassword.value;

    if (!username || !password) {
      pesan.textContent = "Username dan password wajib diisi.";
      return;
    }

    if (username === AKUN_PENGGUNA.username && password === AKUN_PENGGUNA.password) {
      sessionStorage.setItem(KUNCI_SESI, "true");
      sessionStorage.setItem(KUNCI_NAMA, AKUN_PENGGUNA.nama);
      window.location.href = "beranda.html";
    } else {
      pesan.textContent = "Username atau password salah!";
      inputPassword.value = "";
      inputPassword.focus();
    }
  });
}
