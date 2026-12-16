/* SCE CENTRAL: gabung Laporan Penuh Signboard menjadi satu PDF (16/12/2026).
 * Dijana dalam pelayar dengan pdf-lib (MIT, pdf-lib.min.js). Tiada fail dihantar keluar.
 * Semua halaman diseragamkan ke A4 menegak: halaman asal dikecilkan / dibesarkan (tiada herotan), halaman melintang
 * dipusing 90° ikut contoh laporan pemilik. Anotasi (cop, tandatangan digital) dikekalkan kerana halaman disalin, bukan diimejkan. */
(function (root) {
  "use strict";
  const L = root.PDFLib, A4 = { w: 595.28, h: 841.89 }, EMU = 12700;

  /** Salin satu halaman ke A4 menegak. tajuk = teks di atas halaman (ikut arah baca halaman). */
  function muatA4(hal, font, tajuk) {
    const r0 = ((hal.getRotation().angle % 360) + 360) % 360, k = hal.getCropBox(), m = hal.getMediaBox();
    // CropBox boleh melebihi MediaBox dalam fail rosak: guna persilangan sahaja
    const x0 = Math.max(k.x, m.x), y0 = Math.max(k.y, m.y), x1 = Math.min(k.x + k.width, m.x + m.width), y1 = Math.min(k.y + k.height, m.y + m.height);
    const b = x1 - x0 > 1 && y1 - y0 > 1 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: m.x, y: m.y, w: m.width, h: m.height };
    if (b.x - m.x > 0.5 || b.y - m.y > 0.5 || m.width - b.w > 0.5 || m.height - b.h > 0.5) { // sorok kandungan di luar CropBox
      const ctx = hal.doc.context, op = (t) => ctx.register(ctx.flateStream(t));
      hal.node.normalize(); hal.node.wrapContentStreams(op("q " + b.x + " " + b.y + " " + b.w + " " + b.h + " re W n "), op(" Q"));
    }
    const balik = r0 % 180 !== 0, w = balik ? b.h : b.w, h = balik ? b.w : b.h; // saiz seperti dibaca
    const pusing = w > h * 1.02, r = (r0 + (pusing ? 90 : 0)) % 360;
    const W = pusing ? A4.h : A4.w, H = pusing ? A4.w : A4.h, atas = tajuk ? 34 : 0; // kertas dalam arah baca
    const s = Math.min(W / w, (H - atas) / h);
    hal.scale(s, s);
    const cx = (b.x + b.w / 2) * s, cy = (b.y + b.h / 2) * s, sud = r0 * Math.PI / 180;
    const peta = (u, v) => ({ x: cx + u * Math.cos(sud) - v * Math.sin(sud), y: cy + u * Math.sin(sud) + v * Math.cos(sud) });
    const p = peta(0, atas / 2), kw = r % 180 ? A4.h : A4.w, kh = r % 180 ? A4.w : A4.h;
    ["setMediaBox", "setCropBox", "setBleedBox", "setTrimBox", "setArtBox"].forEach((f) => hal[f](p.x - kw / 2, p.y - kh / 2, kw, kh));
    hal.setRotation(L.degrees(r));
    if (tajuk) { const t = peta(-font.widthOfTextAtSize(tajuk, 18) / 2, h * s / 2 + 12); hal.drawText(tajuk, { x: t.x, y: t.y, size: 18, font: font, rotate: L.degrees(r0) }); }
  }

  function pembahagi(doc, font, teks) {
    const hal = doc.addPage([A4.w, A4.h]), saiz = 44, baris = [];
    teks.split(/\s+/).forEach((k) => { const n = baris.length - 1, cuba = n < 0 ? k : baris[n] + " " + k; if (n >= 0 && font.widthOfTextAtSize(cuba, saiz) <= A4.w - 70) baris[n] = cuba; else baris.push(k); });
    let y = A4.h / 2 + (baris.length - 1) * 33 - 15;
    baris.forEach((b) => { hal.drawText(b, { x: (A4.w - font.widthOfTextAtSize(b, saiz)) / 2, y: y, size: saiz, font: font }); y -= 66; });
  }

  async function gambarBenam(doc, cache, im) {
    if (!cache.has(im)) cache.set(im, im.ext === "png" ? await doc.embedPng(im.b64) : await doc.embedJpg(im.b64));
    return cache.get(im);
  }
  /** Halaman gambar tapak: geometri sama dengan PPTX / pratonton Penjana Gambar (SCE_PPTX.susun). */
  async function halGambar(doc, cache, h) {
    const hal = doc.addPage([A4.w, A4.h]), P = root.SCE_PPTX.SLAID, s = Math.min(A4.w / (P.w / EMU), A4.h / (P.h / EMU)) / EMU;
    const ox = (A4.w - P.w * s) / 2, oy = (A4.h - P.h * s) / 2;
    for (const e of root.SCE_PPTX.susun(h)) {
      const g = await gambarBenam(doc, cache, e.img), x = ox + e.f.x * s, w = e.f.w * s, t = e.f.h * s, y = A4.h - oy - e.f.y * s - t;
      const gw = w / (1 - e.c.l - e.c.r), gh = t / (1 - e.c.t - e.c.b);
      hal.pushOperators(L.pushGraphicsState(), L.rectangle(x, y, w, t), L.clip(), L.endPath());
      hal.drawImage(g, { x: x - e.c.l * gw, y: y - e.c.b * gh, width: gw, height: gh });
      hal.pushOperators(L.popGraphicsState());
    }
  }
  async function halWebImej(doc, cache, font, im) {
    const g = await gambarBenam(doc, cache, im), lebar = im.w > im.h, W = lebar ? A4.h : A4.w, H = lebar ? A4.w : A4.h, hal = doc.addPage([W, H]);
    const s = Math.min((W - 20) / im.w, (H - 54) / im.h), t = "LAMAN WEB DBKL";
    hal.drawImage(g, { x: (W - im.w * s) / 2, y: (H - 44 - im.h * s) / 2, width: im.w * s, height: im.h * s });
    hal.drawText(t, { x: (W - font.widthOfTextAtSize(t, 18)) / 2, y: H - 30, size: 18, font: font });
    if (lebar) hal.setRotation(L.degrees(90));
  }

  /**
   * bahagian: [{ pembahagi: "TEKS", item: [{ jenis: "PDF"|"WEB", bait, nama } | { jenis: "GAMBAR", hal } | { jenis: "WEB_IMEJ", img }] }].
   * Pulangkan { bait, halaman, gagal: [{ nama, sebab }] }. Fail yang gagal dilaporkan, tidak disorok.
   */
  async function bina(bahagian, opsyen) {
    const doc = await L.PDFDocument.create(), font = await doc.embedFont(L.StandardFonts.HelveticaBold), biasa = await doc.embedFont(L.StandardFonts.Helvetica), cache = new Map(), gagal = [];
    for (const b of bahagian) {
      const sedia = [];
      for (const it of b.item) {
        if (it.jenis !== "PDF" && it.jenis !== "WEB") { sedia.push(it); continue; }
        try {
          const asal = await L.PDFDocument.load(it.bait, { updateMetadata: false });
          const semua = await doc.copyPages(asal, it.jenis === "WEB" ? [0] : asal.getPageIndices());
          if (!semua.length) throw new Error("tiada halaman");
          sedia.push({ jenis: it.jenis, hal: semua });
        } catch (e) { gagal.push({ nama: it.nama, sebab: /encrypt/i.test(String(e && e.message)) ? "PDF dilindungi password" : "PDF tidak dapat dibaca" }); }
      }
      if (!sedia.length) continue;
      if (b.pembahagi && (!opsyen || opsyen.pembahagi !== false)) pembahagi(doc, font, b.pembahagi);
      for (const it of sedia) {
        if (it.jenis === "GAMBAR") await halGambar(doc, cache, it.hal);
        else if (it.jenis === "WEB_IMEJ") await halWebImej(doc, cache, biasa, it.img);
        else it.hal.forEach((h) => { const p = doc.addPage(h); muatA4(p, biasa, it.jenis === "WEB" ? "LAMAN WEB DBKL" : ""); });
      }
    }
    doc.setTitle((opsyen && opsyen.tajuk) || "Laporan Penuh"); doc.setProducer("SCE CENTRAL"); doc.setCreator("SCE CENTRAL");
    return { bait: doc.getPageCount() ? await doc.save() : null, halaman: doc.getPageCount(), gagal: gagal };
  }
  root.SCE_LAPORAN = { bina: bina, A4: A4 };
})(typeof window !== "undefined" ? window : globalThis);
