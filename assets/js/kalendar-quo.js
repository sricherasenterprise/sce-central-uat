/* SCE CENTRAL: susunan calendar gerak kerja quotation Communication Strategy (18/12/2026).
 * Logik tulen tanpa DOM; diuji dengan backend-dev/test/uji-kalendar-quo.js.
 * Peraturan pemilik: kerja sebelum majlis diawalkan ke hari bekerja, kerja selepas majlis dilewatkan,
 * persiapan lokasi kekal sehari sebelum majlis, deraf laporan = hari bekerja ke-4 selepas majlis. */
(function (akar) {
  "use strict";
  const tambah = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const hari = (iso) => new Date(iso + "T00:00:00Z").getUTCDay();
  const sah = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || "") && !isNaN(new Date(iso + "T00:00:00Z")) && new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso;

  // Cuti umum Kuala Lumpur. TETAP = setiap tahun; IKUT_TAHUN = tarikh berubah + cuti ganti (Ahad → hari bekerja berikutnya).
  const TETAP = { "01-01": "Tahun Baharu", "02-01": "Hari Wilayah", "05-01": "Hari Pekerja", "08-31": "Hari Kebangsaan", "09-16": "Hari Malaysia", "12-25": "Krismas" };
  const IKUT_TAHUN = {
    2026: { "2026-11-08": "Deepavali", "2026-11-09": "Cuti ganti Deepavali" },
    2027: {
      "2027-01-22": "Thaipusam", "2027-02-06": "Tahun Baharu Cina", "2027-02-07": "Tahun Baharu Cina", "2027-02-08": "Cuti ganti Tahun Baharu Cina",
      "2027-02-24": "Nuzul Al-Quran", "2027-03-10": "Aidilfitri", "2027-03-11": "Aidilfitri", "2027-05-17": "Aidiladha", "2027-05-20": "Wesak",
      "2027-06-06": "Awal Muharam", "2027-06-07": "Keputeraan Agong", "2027-06-08": "Cuti ganti Awal Muharam", "2027-08-15": "Maulidur Rasul",
      "2027-08-16": "Cuti ganti Maulidur Rasul", "2027-10-28": "Deepavali"
    }
  };
  const cuti = (iso) => (IKUT_TAHUN[iso.slice(0, 4)] || {})[iso] || TETAP[iso.slice(5)] || "";
  const adaSenarai = (iso) => !!IKUT_TAHUN[iso.slice(0, 4)];
  const bekerja = (iso) => { const h = hari(iso); return h !== 0 && h !== 6 && !cuti(iso); };
  const geser = (iso, arah) => { while (!bekerja(iso)) iso = tambah(iso, arah); return iso; };
  const hariBekerja = (iso, n) => { while (n > 0) { iso = tambah(iso, 1); if (bekerja(iso)) n--; } return iso; };

  // Jarak hari daripada majlis (ikut dua contoh PDF pemilik)
  const SEBELUM = [
    [-14, "PEMAJU", "Bayaran kepada SCE (100% atau 80%)"],
    [-13, "SCE", "Deraf kain rentang, surat khabar & surat jemputan"],
    [-12, "SCE", "Bayaran dewan dan surat khabar"],
    [-11, "PEMAJU", "Serahan surat jemputan dari pemaju kepada SCE"],
    [-10, "PEMAJU", "Serahan surat jemputan dari pemaju kepada SCE"],
    [-9, "SCE", "Edaran surat jemputan"],
    [-6, "SCE", "Iklan akhbar Utusan Malaysia & The Sun"],
    [-4, "SCE", "Cetakan kain rentang & welcoming board"]
  ];
  const SELEPAS = [
    [8, "PEMAJU", "Laporan muktamad (disahkan oleh pemaju)"],
    [9, "SCE", "Cetakan laporan & binding"],
    [10, "SCE", "Serahan laporan kepada DBKL"],
    [11, "PEMAJU", "Bayaran kepada SCE (baki 20%, Opsyen B)"]
  ];

  /** Susun semua gerak kerja daripada tarikh majlis. Setiap kerja pada hari berlainan dan ikut turutan. */
  function susun(majlis) {
    if (!sah(majlis)) return [];
    const out = [{ siapa: "MAJLIS", perkara: "Majlis Sesi Penerangan", tarikh: majlis }, { siapa: "SCE", perkara: "Persiapan lokasi Majlis Sesi Penerangan", tarikh: tambah(majlis, -1) }];
    let had = tambah(majlis, -1);
    SEBELUM.slice().reverse().forEach(([n, siapa, perkara]) => {
      let t = geser(tambah(majlis, n), -1);
      if (t >= had) t = geser(tambah(had, -1), -1);
      had = t; out.push({ siapa, perkara, tarikh: t });
    });
    had = hariBekerja(majlis, 4);
    out.push({ siapa: "SCE", perkara: "Deraf laporan sesi penerangan (untuk semakan pemaju dan ulasan sekiranya ada perubahan)", tarikh: had });
    SELEPAS.forEach(([n, siapa, perkara]) => {
      let t = geser(tambah(majlis, n), 1);
      if (t <= had) t = geser(tambah(had, 1), 1);
      had = t; out.push({ siapa, perkara, tarikh: t });
    });
    return out.sort((a, b) => (a.tarikh < b.tarikh ? -1 : 1));
  }

  /** Bulan yang dicetak: dari kerja pertama hingga kerja terakhir. Setiap bulan = minggu (Ahad dahulu) berisi ISO atau "". */
  function bulan(senarai) {
    const t = senarai.map((x) => x.tarikh).filter(sah).sort();
    if (!t.length) return [];
    const out = [], akhir = t[t.length - 1].slice(0, 7);
    let b = t[0].slice(0, 7);
    while (b <= akhir && out.length < 12) {
      const hb = new Date(Date.UTC(+b.slice(0, 4), +b.slice(5, 7), 0)).getUTCDate(), sel = Array(hari(b + "-01")).fill("");
      for (let i = 1; i <= hb; i++) sel.push(b + "-" + String(i).padStart(2, "0"));
      while (sel.length % 7) sel.push("");
      const minggu = []; while (sel.length) minggu.push(sel.splice(0, 7));
      out.push({ bulan: b, minggu });
      b = tambah(b + "-28", 5).slice(0, 7);
    }
    return out;
  }
  akar.SCE_KAL = { susun, bulan, cuti, bekerja, hari, sah, adaSenarai, tambah };
  if (typeof module !== "undefined" && module.exports) module.exports = akar.SCE_KAL;
})(typeof window !== "undefined" ? window : globalThis);
