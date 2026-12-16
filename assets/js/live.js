/*
 * SCE CENTRAL DEV: sambungan ke backend DEV (P1-3).
 * Dimuatkan SEBELUM app.js. Menyediakan window.SCE_LIVE:
 *  - login/logout sebenar (emel + password) ke projek Apps Script "SCE CENTRAL - DEV" (baca sahaja)
 *  - api(action) untuk data sebenar Program dan Order Signboard
 * Mod pratonton UI dengan data contoh sahaja: tambah ?demo=1 pada URL.
 * Token disimpan dalam localStorage supaya dikongsi antara tab (contoh pautan emel dibuka dalam tab baharu).
 * Tamat tempoh tetap dikawal server (2 jam tanpa aktiviti, 12 jam mutlak). Log keluar di satu tab = semua tab.
 */
(function () {
  "use strict";

  // Versi aplikasi yang dipaparkan kepada pengguna. Naikkan bersama ?v= dalam index.html setiap kali dikemas kini.
  const VERSI = "2026.12.16-10";
  const API_URL_RASMI = "https://script.google.com/macros/s/AKfycbxYxl2vb0bc1gCQ0RqsyOXHvydXcmQy8m59bfqpyAXkWXQTFpM9Z_zLDGkE5IyLjhag/exec";
  // Persekitaran UJIAN (03/12/2026, Fasa 0.8): backend "SCE CENTRAL - UJIAN" dengan data rekaan. HANYA di komputer
  // pembangun (localhost): buka ?env=ujian untuk guna UJIAN, ?env=rasmi untuk kembali. Laman awam sentiasa guna rasmi.
  const API_URL_UJIAN = "https://script.google.com/macros/s/AKfycbyDP1rHCn8ETEbZKbo-YK6XRPi9RGU5WeIMSt5P51dVjq-PQiN2g00QorkVLDAhN4a4/exec";
  const TEMPATAN = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  let envPilih = "";
  try {
    const p = new URLSearchParams(location.search).get("env");
    if (TEMPATAN && (p === "ujian" || p === "rasmi")) sessionStorage.setItem("sce.env", p);
    envPilih = TEMPATAN ? sessionStorage.getItem("sce.env") || "" : "";
  } catch (e) { /* tiada storan: kekal rasmi */ }
  const UJIAN = !!(TEMPATAN && API_URL_UJIAN && envPilih === "ujian");
  const API_URL = UJIAN ? API_URL_UJIAN : API_URL_RASMI;
  const SFX = UJIAN ? "-ujian" : ""; // sesi UJIAN dan rasmi disimpan berasingan
  const K_TOKEN = "sce-live-token" + SFX, K_USER = "sce-live-user" + SFX, K_MT = "sce-live-mesti-tukar" + SFX;
  const ROLE_LABEL = { SUPER_ADMIN: "SUPER ADMIN", MANAGEMENT: "MANAGEMENT", PROJECT_MANAGER: "PROJECT MANAGER", STAFF: "STAFF", VIEWER: "VIEWER" };

  const ss = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* tiada storan */ } },
    del(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* tiada storan */ } }
  };
  // Pindah sesi lama (sessionStorage) ke localStorage sekali sahaja.
  try { ["sce-live-token", "sce-live-user", "sce-live-mesti-tukar"].forEach((k) => { const v = sessionStorage.getItem(k); if (v && !localStorage.getItem(k)) localStorage.setItem(k, v); sessionStorage.removeItem(k); }); } catch (e) { /* tiada storan */ }
  // Log keluar / log masuk di tab lain: muat semula tab ini.
  window.addEventListener("storage", (ev) => { if (ev.key === K_TOKEN && (ev.oldValue || "") !== (ev.newValue || "")) location.reload(); });
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const demo = new URLSearchParams(location.search).get("demo") === "1";

  function user() {
    if (demo) return null;
    try {
      const u = JSON.parse(ss.get(K_USER) || "null");
      return u && ss.get(K_TOKEN) && ROLE_LABEL[u.role] ? u : null;
    } catch (e) { return null; }
  }

  function clear() { ss.del(K_TOKEN); ss.del(K_USER); ss.del(K_MT); }
  const mustChange = () => !demo && ss.get(K_MT) === "1";

  async function post(body) {
    const res = await fetch(API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), redirect: "follow", credentials: "omit" });
    if (!res.ok) throw new Error("Pelayan tidak dapat dihubungi (" + res.status + ").");
    return res.json();
  }

  /** Panggil action backend dengan token sesi. Sesi tamat → kembali ke skrin login. */
  // 03/12/2026 (Fasa 0.5): permintaan BACA SAHAJA dicuba semula bila server balas RALAT_SERVER (contoh had
  // permintaan Google sementara). Permintaan simpan/ubah TIDAK dicuba semula supaya tiada rekod berganda.
  const BACA_SAHAJA = /(\.list|\.get|\.summary|\.meta|\.config|\.besar|\.imej)$/;
  async function api(action, extra) {
    let out;
    for (let cubaan = 0; ; cubaan++) {
      out = await post(Object.assign({ action: action, token: ss.get(K_TOKEN) || "" }, extra || {}));
      if (out.ok || out.code !== "RALAT_SERVER" || !BACA_SAHAJA.test(action) || cubaan >= 2) break;
      await new Promise((r) => setTimeout(r, 2000 * (cubaan + 1)));
    }
    if (!out.ok && (out.code === "SESI_TAMAT")) { clear(); location.reload(); throw new Error(out.error); }
    if (!out.ok && out.code === "MESTI_TUKAR_PASSWORD") { ss.set(K_MT, "1"); location.reload(); throw new Error(out.error); }
    if (!out.ok) { const e = new Error(out.error || "Ralat."); e.code = out.code; throw e; }
    return out;
  }

  async function logout() {
    try { await post({ action: "auth.logout", token: ss.get(K_TOKEN) || "" }); } catch (e) { /* tetap log keluar di pelayar */ }
    clear();
    location.hash = "";
    location.reload();
  }

  function renderLogin() {
    document.title = "Log Masuk · SCE CENTRAL";
    const app = document.querySelector(".app");
    if (app) app.hidden = true;
    const box = document.createElement("main");
    box.className = "login-screen";
    box.innerHTML =
      '<form class="login-card" novalidate>' +
        '<div class="login-brand"><span class="brand-mark" aria-hidden="true">SCE</span><div><strong>SCE CENTRAL</strong><small>Sri Cheras Enterprise</small></div></div>' +
        '<h1>Log masuk</h1>' +
        '<p class="login-note">Sistem kerja Sri Cheras Enterprise. Data Program dibaca daripada rekod syarikat secara baca sahaja.</p>' +
        '<div class="login-msg" role="alert" hidden></div>' +
        '<div class="field"><label for="login-emel">Emel</label><input id="login-emel" type="email" autocomplete="username" required maxlength="254"></div>' +
        '<div class="field"><label for="login-pw">Password</label><input id="login-pw" type="password" autocomplete="current-password" required maxlength="200"></div>' +
        '<button type="submit" class="btn primary login-btn">Log masuk</button>' +
        '<p class="login-foot">Notis PDPA: emel dan rekod cubaan log masuk diproses untuk kawalan akses dan audit keselamatan sahaja. <a href="?demo=1">Pratonton UI dengan data contoh</a></p>' +
      "</form>";
    document.body.appendChild(box);
    const form = box.querySelector("form"), msg = box.querySelector(".login-msg"), btn = box.querySelector(".login-btn");
    const show = (t) => { msg.textContent = t; msg.hidden = false; };
    box.querySelector("#login-emel").focus();
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const emel = form.querySelector("#login-emel").value.trim(), pw = form.querySelector("#login-pw").value;
      if (!emel || !pw) { show("Sila isi emel dan password."); return; }
      btn.disabled = true; btn.textContent = "Mengesahkan…"; msg.hidden = true;
      try {
        const out = await post({ action: "auth.login", emel: emel, password: pw });
        if (!out.ok) { show(out.error || "Log masuk gagal."); return; }
        ss.set(K_TOKEN, out.token);
        ss.set(K_USER, JSON.stringify(out.user));
        if (out.mestiTukar) ss.set(K_MT, "1"); else ss.del(K_MT);
        location.reload();
      } catch (e) {
        show("Tidak dapat menghubungi pelayan. Semak sambungan internet dan cuba lagi.");
      } finally {
        btn.disabled = false; btn.textContent = "Log masuk";
        form.querySelector("#login-pw").value = "";
      }
    });
  }

  /** Skrin wajib tukar password (selepas reset oleh SUPER ADMIN). */
  function renderChangePassword() {
    document.title = "Tukar Password · SCE CENTRAL";
    const app = document.querySelector(".app");
    if (app) app.hidden = true;
    const u = user() || {};
    const box = document.createElement("main");
    box.className = "login-screen";
    box.innerHTML =
      '<form class="login-card" novalidate>' +
        '<div class="login-brand"><span class="brand-mark" aria-hidden="true">SCE</span><div><strong>SCE CENTRAL</strong><small>' + esc(u.nama || u.emel || "") + "</small></div></div>" +
        "<h1>Tukar password</h1>" +
        '<p class="login-note">Anda log masuk dengan password sementara. Sila tetapkan password baharu sebelum meneruskan. Minimum 10 aksara, dengan huruf dan nombor.</p>' +
        '<div class="login-msg" role="alert" hidden></div>' +
        '<div class="field"><label for="pw-lama">Password sementara</label><input id="pw-lama" type="password" autocomplete="current-password" required maxlength="200"></div>' +
        '<div class="field"><label for="pw-baru">Password baharu</label><input id="pw-baru" type="password" autocomplete="new-password" required maxlength="200"></div>' +
        '<div class="field"><label for="pw-sah">Sahkan password baharu</label><input id="pw-sah" type="password" autocomplete="new-password" required maxlength="200"></div>' +
        '<button type="submit" class="btn primary login-btn">Tukar password</button>' +
        '<p class="login-foot"><a href="#" data-live-logout>Log keluar</a></p>' +
      "</form>";
    document.body.appendChild(box);
    const form = box.querySelector("form"), msg = box.querySelector(".login-msg"), btn = box.querySelector(".login-btn");
    const show = (t) => { msg.textContent = t; msg.hidden = false; };
    box.querySelector("#pw-lama").focus();
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const lama = form.querySelector("#pw-lama").value, baru = form.querySelector("#pw-baru").value, sah = form.querySelector("#pw-sah").value;
      if (!lama || !baru) { show("Sila isi semua medan."); return; }
      if (baru !== sah) { show("Pengesahan password tidak sepadan."); return; }
      btn.disabled = true; btn.textContent = "Menyimpan…"; msg.hidden = true;
      try {
        const out = await post({ action: "auth.changePassword", token: ss.get(K_TOKEN) || "", lama: lama, baru: baru });
        if (!out.ok) { if (out.code === "SESI_TAMAT") { clear(); location.reload(); return; } show(out.error || "Gagal menukar password."); return; }
        ss.del(K_MT);
        location.reload();
      } catch (e) {
        show("Tidak dapat menghubungi pelayan. Cuba lagi.");
      } finally {
        btn.disabled = false; btn.textContent = "Tukar password";
        form.querySelectorAll("input").forEach((i) => { i.value = ""; });
      }
    });
  }

  document.addEventListener("click", (ev) => { if (ev.target.closest("[data-live-logout]")) { ev.preventDefault(); logout(); } });

  const setUser = (u) => ss.set(K_USER, JSON.stringify(u));
  window.SCE_LIVE = Object.freeze({ setUser: setUser, versi: VERSI, ujian: UJIAN, demo: demo, user: user, api: api, logout: logout, renderLogin: renderLogin, mustChange: mustChange, renderChangePassword: renderChangePassword, roleLabel: (r) => ROLE_LABEL[r] || r, esc: esc });
})();
