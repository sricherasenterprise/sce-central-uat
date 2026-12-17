/* SCE CENTRAL: pengimbas kertas (17/12/2026). Logik piksel sahaja, dimuat bila perlu, semuanya dalam pelayar.
 * Imej = { data: RGBA, w, h }. Sudut (quad) = [kiri atas, kanan atas, kanan bawah, kiri bawah], setiap satu [x, y]. */
(function (global) {
  "use strict";

  /** Cari kertas putih: garis tepi yang bahagian dalamnya lebih putih daripada luar. null = tidak pasti. Guna imej kecil (~320 px).
   * sempit = resit: kertas boleh jauh lebih sempit daripada bingkai. */
  function cariTepi(img, sempit, keratan) { // keratan = segi empat dalam halaman: empat sisi mesti sebenar
    const w = img.w, h = img.h, d = img.data, n = w * h;
    // "Keputihan" = saluran paling gelap: kertas putih tinggi, kain / meja berwarna rendah
    let p = new Float32Array(n); for (let i = 0; i < n; i++) p[i] = Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    for (let k = 0; k < 2; k++) {
      const q = new Float32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += p[Y * w + X]; c++; } }
        q[y * w + x] = s / c;
      }
      p = q;
    }
    const M = 25, CM = 12, SM = .04, cx = w / 2, cy = h / 2; // kecondongan garis: -0.48 hingga 0.48
    const A = { kiri: new Float32Array(M * w), kanan: new Float32Array(M * w), atas: new Float32Array(M * h), bawah: new Float32Array(M * h) };
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x, gx = p[i + 2] - p[i - 2], gy = p[i + 2 * w] - p[i - 2 * w], ax = Math.abs(gx), ay = Math.abs(gy);
      if (Math.max(ax, ay) < 6) continue;
      const tegak = ax >= ay, g = Math.min(tegak ? ax : ay, 40), T = tegak ? (gx > 0 ? A.kiri : A.kanan) : gy > 0 ? A.atas : A.bawah, had = tegak ? w : h;
      for (let m = 0; m < M; m++) { const r = Math.round(tegak ? x - (m - CM) * SM * (y - cy) : y - (m - CM) * SM * (x - cx)); if (r >= 0 && r < had) T[m * had + r] += g; }
    }
    const puncak = (T, had) => {
      const out = [], t = T.slice();
      for (let k = 0; k < 9; k++) {
        let b = 0, bi = -1; for (let i = 0; i < t.length; i++) if (t[i] > b) { b = t[i]; bi = i; }
        if (bi < 0) break;
        const m = Math.floor(bi / had), r = bi % had; out.push({ m: (m - CM) * SM, r });
        for (let a = Math.max(0, m - 3); a <= Math.min(M - 1, m + 3); a++) for (let c = Math.max(0, r - 5); c <= Math.min(had - 1, r + 5); c++) t[a * had + c] = 0;
      }
      return out;
    };
    const V1 = puncak(A.kiri, w), V2 = puncak(A.kanan, w), H1 = puncak(A.atas, h), H2 = puncak(A.bawah, h);
    // Kertas terkeluar dari bingkai: tepi gambar boleh menjadi SATU sisi (sokongan rendah, jadi tepi sebenar sentiasa diutamakan)
    const B = 0.3, hadB = keratan ? 0 : 1, bingkai = (r) => ({ m: 0, r, b: 1 }); V1.push(bingkai(0)); V2.push(bingkai(w)); H1.push(bingkai(0)); H2.push(bingkai(h));
    const silang = (v, g) => { const y = (g.r + g.m * (v.r - v.m * cy - cx)) / (1 - g.m * v.m); return [v.r + v.m * (y - cy), y]; };
    const nilai = (x, y) => (x < 0 || y < 0 || x >= w - .5 || y >= h - .5 ? -1 : p[Math.round(y) * w + Math.round(x)]);
    /** Median tiga titik di luar sisi: garis cetakan nipis (bingkai biru) tidak dikira sebagai tepi kertas. Titik di luar gambar diabaikan. */
    const luarSisi = (x, y, nx, ny) => { const a = nilai(x - nx * 3, y - ny * 3); if (a < 0) return a; const b = nilai(x - nx * 6, y - ny * 6), c = nilai(x - nx * 9, y - ny * 9); return b < 0 || c < 0 ? a : Math.max(Math.min(a, b), Math.min(Math.max(a, b), c)); };
    /** Sokongan satu sisi: purata beza dalam − luar (−0.5 hingga 1). Sisi di luar bingkai dikira lemah. */
    const sisi = (a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; let s = 0;
      for (let k = 1; k < 40; k++) { const x = a[0] + dx * k / 40, y = a[1] + dy * k / 40, i = nilai(x + nx * 3, y + ny * 3), o = luarSisi(x, y, nx, ny); s += i < 0 || o < 0 ? 0 : Math.max(-.5, Math.min(1, (i - o) / 16)); }
      return s / 39;
    };
    let best = null; const hadSkor = keratan ? .62 : .3;
    V1.forEach((l) => V2.forEach((r) => { if (r.r - l.r < w * (sempit ? .12 : .3)) return; H1.forEach((t) => H2.forEach((b) => {
      if (b.r - t.r < h * .25 || (l.b || 0) + (r.b || 0) + (t.b || 0) + (b.b || 0) > hadB) return;
      const q = [silang(l, t), silang(r, t), silang(r, b), silang(l, b)];
      if (q.some((c) => c[0] < -w * .04 || c[0] > w * 1.04 || c[1] < -h * .04 || c[1] > h * 1.04)) return;
      const luas = Math.abs(q.reduce((s, c, i) => { const e = q[(i + 1) % 4]; return s + c[0] * e[1] - e[0] * c[1]; }, 0)) / 2 / n; if (luas < (sempit ? .05 : .12)) return;
      // Henti awal: jika sisi yang tinggal sempurna pun tidak dapat mengatasi calon terbaik
      const berat = .6 + .4 * Math.sqrt(luas), sasar = best ? best.skor : hadSkor, tepi = [t.b, r.b, b.b, l.b]; let jum = 0, min = 1;
      for (let i = 0; i < 4; i++) { const v = tepi[i] ? B : sisi(q[i], q[(i + 1) % 4]); jum += v; if (v < min) min = v; if (((jum + 3 - i) / 4 + .6 * min) * berat <= sasar) return; }
      const skor = (jum / 4 + .6 * min) * berat;
      if (!best || skor > best.skor) best = { skor, q };
    })); }));
    if (!best) return null;
    return best.q.map((c) => [Math.max(0, Math.min(w, c[0])), Math.max(0, Math.min(h, c[1]))]);
  }

  /** Halusi empat sisi pada imej yang lebih besar (q dalam piksel imej itu, R = jarak carian). Sisi yang tidak jelas kekal, dan setiap sisi masuk sedikit ke dalam kertas. */
  function halusi(img, q, R) {
    const { data: d, w, h } = img, nilai = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return -1; const i = (y * w + x) * 4; return Math.min(d[i], d[i + 1], d[i + 2]); };
    const garis = q.map((a, s) => {
      const b = q[(s + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L; let P = [];
      for (let k = 3; k < 58; k++) {
        const u = k / 60, x = a[0] + dx * u, y = a[1] + dy * u, v = []; for (let t = -R - 4; t <= R + 4; t++) v.push(nilai(x + nx * t, y + ny * t));
        let best = 12, di = null;
        for (let t = 4; t < v.length - 4; t++) { let i = 0, o = 0, sah = true; for (let j = 1; j <= 4; j++) { if (v[t + j] < 0 || v[t - j] < 0) sah = false; i += v[t + j]; o += v[t - j]; } if (sah && (i - o) / 4 > best) { best = (i - o) / 4; di = t - R - 4; } }
        if (di !== null) P.push([u, di]);
      }
      let m = 0, c = 0;
      if (P.length >= 14) {
        c = P.map((z) => z[1]).sort((e, f) => e - f)[P.length >> 1];
        for (const had of [R * .5, R * .25, 3]) {
          const T = P.filter((z) => Math.abs(z[1] - m * z[0] - c) <= had); if (T.length < 10) break;
          const n = T.length, su = T.reduce((e, z) => e + z[0], 0) / n, st = T.reduce((e, z) => e + z[1], 0) / n, sv = T.reduce((e, z) => e + (z[0] - su) * (z[0] - su), 0);
          m = sv > .05 ? T.reduce((e, z) => e + (z[0] - su) * (z[1] - st), 0) / sv : 0; c = st - m * su;
        }
      }
      const e = c + 2.5, f = c + m + 2.5; return [[a[0] + nx * e, a[1] + ny * e], [b[0] + nx * f, b[1] + ny * f]];
    });
    return garis.map((g2, i) => { // sudut = persilangan sisi sebelumnya dengan sisi ini
      const [a, b] = garis[(i + 3) % 4], [c, e] = g2, x1 = b[0] - a[0], y1 = b[1] - a[1], x2 = e[0] - c[0], y2 = e[1] - c[1], D = x1 * y2 - y1 * x2; if (Math.abs(D) < 1e-6) return q[i];
      const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / D; return [Math.max(0, Math.min(w, a[0] + x1 * t)), Math.max(0, Math.min(h, a[1] + y1 * t))];
    });
  }

  /** Saiz hasil: purata sisi bertentangan; nisbah hampir A4 dijadikan A4 tepat. */
  function saizHasil(q, maks, bebas) {
    const j = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let W = (j(q[0], q[1]) + j(q[3], q[2])) / 2, H = (j(q[0], q[3]) + j(q[1], q[2])) / 2;
    const R = Math.SQRT2, n = Math.max(W, H) / Math.max(1, Math.min(W, H)), a4 = !bebas && n > R * .86 && n < R * 1.16; // bebas = kekalkan nisbah asal (resit)
    if (a4) { if (H >= W) W = H / R; else H = W / R; }
    const s = Math.min(1, maks / Math.max(W, H));
    return { w: Math.max(40, Math.round(W * s)), h: Math.max(40, Math.round(H * s)), a4 };
  }

  /** Potong ikut empat sudut dan luruskan (homografi, bilinear). Latar di luar sudut hilang. */
  function luruskan(img, q, maks, bebas) {
    const z = saizHasil(q, maks || 2000, bebas), W = z.w, H = z.h, o = new Uint8ClampedArray(W * H * 4), d = img.data, w = img.w, h = img.h;
    const [a, b, c, e] = q, dx1 = b[0] - c[0], dx2 = e[0] - c[0], dx3 = a[0] - b[0] + c[0] - e[0], dy1 = b[1] - c[1], dy2 = e[1] - c[1], dy3 = a[1] - b[1] + c[1] - e[1], det = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g = (dx3 * dy2 - dx2 * dy3) / det, k = (dx1 * dy3 - dx3 * dy1) / det;
    const A = b[0] - a[0] + g * b[0], B = e[0] - a[0] + k * e[0], D = b[1] - a[1] + g * b[1], E = e[1] - a[1] + k * e[1];
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const u = (x + .5) / W, v = (y + .5) / H, t = g * u + k * v + 1;
      const X = Math.max(0, Math.min(w - 1.001, (A * u + B * v + a[0]) / t - .5)), Y = Math.max(0, Math.min(h - 1.001, (D * u + E * v + a[1]) / t - .5));
      const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, p = (y0 * w + x0) * 4, r = p + (x0 < w - 1 ? 4 : 0), s = p + (y0 < h - 1 ? w * 4 : 0), f = s + (r - p);
      for (let m = 0; m < 3; m++) o[i + m] = (d[p + m] * (1 - fx) + d[r + m] * fx) * (1 - fy) + (d[s + m] * (1 - fx) + d[f + m] * fx) * fy;
      o[i + 3] = 255;
    }
    return { data: o, w: W, h: H, a4: z.a4 };
  }

  const N = 24;
  /** Warna kertas setiap petak (purata 20% piksel paling cerah). */
  function petak(img) {
    const { data: d, w, h } = img, out = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const x0 = Math.floor(c * w / N), x1 = Math.max(x0 + 1, Math.floor((c + 1) * w / N)), y0 = Math.floor(r * h / N), y1 = Math.max(y0 + 1, Math.floor((r + 1) * h / N)), l = [];
      const st = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 14));
      for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const i = (y * w + x) * 4; l.push([d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, d[i], d[i + 1], d[i + 2]]); }
      l.sort((a, b) => b[0] - a[0]); const t = l.slice(0, Math.max(1, Math.floor(l.length * .2))), s = [0, 0, 0, 0]; t.forEach((v) => v.forEach((z, i) => { s[i] += z; }));
      out.push({ u: (c + .5) / N, v: (r + .5) / N, L: s[0] / t.length, rgb: [s[1] / t.length, s[2] / t.length, s[3] / t.length] });
    }
    return out;
  }
  const asasKuad = (u, v) => [1, u, v, u * u, u * v, v * v];
  /** Kuasa dua terkecil berpemberat, 6 pekali. */
  function suai(P, berat, nilai) {
    const m = Array.from({ length: 6 }, () => new Float64Array(7));
    P.forEach((p, i) => { const f = asasKuad(p.u, p.v), b = berat[i], y = nilai(p); for (let r = 0; r < 6; r++) { for (let c = 0; c < 6; c++) m[r][c] += b * f[r] * f[c]; m[r][6] += b * f[r] * y; } });
    for (let i = 0; i < 6; i++) {
      m[i][i] += 1e-6; let k = i; for (let r = i + 1; r < 6; r++) if (Math.abs(m[r][i]) > Math.abs(m[k][i])) k = r; [m[i], m[k]] = [m[k], m[i]];
      for (let r = 0; r < 6; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c < 7; c++) m[r][c] -= f * m[i][c]; }
    }
    return m.map((r, i) => r[6] / r[i]);
  }

  /** "dokumen": kertas menjadi putih, warna keratan kekal. "hitam": teks hitam atas putih. "asal": tiada perubahan. */
  function tapis(img, jenis) {
    if (jenis === "asal") return img;
    const { data: d, w, h } = img, o = new Uint8ClampedArray(d.length), P = petak(img), hadL = (v, a, b) => (v < a ? a : v > b ? b : v);
    if (jenis === "hitam") {
      for (let y = 0, i = 0; y < h; y++) {
        const r = hadL(y / h * N - .5, 0, N - 1.001), r0 = r | 0, fr = r - r0;
        for (let x = 0; x < w; x++, i += 4) {
          const c = hadL(x / w * N - .5, 0, N - 1.001), c0 = c | 0, fc = c - c0, k = r0 * N + c0;
          const b = (P[k].L * (1 - fc) + P[k + 1].L * fc) * (1 - fr) + (P[k + N].L * (1 - fc) + P[k + N + 1].L * fc) * fr;
          o[i] = o[i + 1] = o[i + 2] = hadL(((d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / Math.max(30, b) - .4) / .45, 0, 1) * 255; o[i + 3] = 255;
        }
      }
      return { data: o, w, h, a4: img.a4 };
    }
    // Cahaya kertas = permukaan licin pada petak paling cerah; petak gelap (keratan, gambar) diabaikan
    const L = P.map((p) => p.L).sort((a, b) => b - a), ref = L[Math.floor(L.length * .25)]; let berat = P.map((p) => (p.L > ref * .85 ? 1 : .01));
    for (let k = 0; k < 4; k++) { const q = suai(P, berat, (p) => p.L); berat = P.map((p) => { const e = p.L - asasKuad(p.u, p.v).reduce((s, f, i) => s + f * q[i], 0); return e < -10 ? .005 : 1; }); }
    const K = [0, 1, 2].map((m) => suai(P, berat, (p) => p.rgb[m])), minBg = ref * .45;
    // Bayang: petak lebih gelap tetapi masih neutral (bukan kertas akhbar yang kekuningan) dicerahkan ikut petak itu sendiri
    const G = P.map((p) => { const f = asasKuad(p.u, p.v), b = K.map((q) => Math.max(minBg, f.reduce((s, z, i) => s + z * q[i], 0))), n = p.rgb.map((z, m) => z / b[m]), a = Math.min(...n), t = Math.max(...n); return t < .5 || (t - a) / t > .045 ? 1 : Math.min(1, t); });
    for (let y = 0, i = 0; y < h; y++) {
      const v = (y + .5) / h, B = K.map((q) => [q[0] + q[2] * v + q[5] * v * v, q[1] + q[4] * v, q[3]]), r = hadL(v * N - .5, 0, N - 1.001), r0 = r | 0, fr = r - r0;
      for (let x = 0; x < w; x++, i += 4) {
        const u = (x + .5) / w, c = hadL(u * N - .5, 0, N - 1.001), c0 = c | 0, fc = c - c0, k = r0 * N + c0, bayang = (G[k] * (1 - fc) + G[k + 1] * fc) * (1 - fr) + (G[k + N] * (1 - fc) + G[k + N + 1] * fc) * fr;
        for (let m = 0; m < 3; m++) { const b = Math.max(minBg, B[m][0] + B[m][1] * u + B[m][2] * u * u); o[i + m] = hadL((d[i + m] / (b * bayang) - .1) / .82, 0, 1) * 255; }
        o[i + 3] = 255;
      }
    }
    return { data: o, w, h, a4: img.a4 };
  }

  /** Kecilkan (purata kotak) kepada lebar w2. */
  function kecil(img, w2) {
    const { data: d, w, h } = img, s = w / w2, h2 = Math.max(1, Math.round(h / s)), o = new Uint8ClampedArray(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const x0 = Math.floor(x * s), x1 = Math.max(x0 + 1, Math.min(w, Math.floor((x + 1) * s))), y0 = Math.min(h - 1, Math.floor(y * s)), y1 = Math.max(y0 + 1, Math.min(h, Math.floor((y + 1) * s))); let a = 0, b = 0, c = 0, n = 0;
      for (let Y = y0; Y < y1; Y++) for (let X = x0; X < x1; X++) { const i = (Y * w + X) * 4; a += d[i]; b += d[i + 1]; c += d[i + 2]; n++; }
      const i = (y * w2 + x) * 4; o[i] = a / n; o[i + 1] = b / n; o[i + 2] = c / n; o[i + 3] = 255;
    }
    return { data: o, w: w2, h: h2 };
  }
  /** Sampai empat keratan (segi empat lebih gelap daripada kertas) dalam halaman yang sudah dicerahkan. Sudut 0–1. */
  function cariKeratan(cerah) {
    const k = kecil(cerah, Math.max(40, Math.round(cerah.w * 320 / Math.max(cerah.w, cerah.h)))), d = k.data, out = [];
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - Math.max(d[i], d[i + 1], d[i + 2]);
    for (let n = 0; n < 5; n++) {
      const q = cariTepi(k, true, true); if (!q) break;
      // Keratan gelap di sepanjang sisi dalamnya. Garis bingkai cetakan (dalamnya putih) dipadam sahaja dan carian diteruskan
      const t = []; q.forEach((a, i) => { const b = q[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let j = 4; j < 37; j++) { const x = Math.round(a[0] + dx * j / 40 - dy / l * 6), y = Math.round(a[1] + dy * j / 40 + dx / l * 6); if (x >= 0 && y >= 0 && x < k.w && y < k.h) t.push(d[(y * k.w + x) * 4]); } });
      t.sort((a, b) => a - b); const isi = t[Math.floor(t.length * .3)] > 14;
      if (isi) out.push(q.map((p) => [p[0] / k.w, p[1] / k.h]));
      for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) if (dalam(q, x, y, 4) && (isi || !dalam(q, x, y, -4))) { const i = (y * k.w + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0; }
    }
    return out;
  }
  const dalam = (q, x, y, lebih) => q.every((a, i) => { const b = q[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1]; return (dx * (y - a[1]) - dy * (x - a[0])) / (Math.hypot(dx, dy) || 1) >= -lebih; });
  /**
   * Buang bayang (18/12/2026, pemilik). Cahaya kertas dianggar setempat: tulisan dan garis nipis ditutup (dilate + erode), jadi yang tinggal hanya kertas dan bayang.
   * Di bawah keratan, cahaya diambil daripada kertas di sekelilingnya supaya warna surat khabar kekal. Tiada keratan dijumpai dan bukan `semua` = null (guna kaedah biasa).
   */
  function buangBayang(img, cerah, semua) {
    const Q = semua ? [] : cariKeratan(cerah); if (!semua && !Q.length) return null;
    const k = kecil(img, Math.min(img.w, 260)), w2 = k.w, h2 = k.h, n = w2 * h2, R = 4, mask = new Uint8Array(n), q2 = Q.map((q) => q.map((p) => [p[0] * w2, p[1] * h2]));
    if (q2.length) for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) if (q2.some((q) => dalam(q, x + .5, y + .5, 3))) mask[y * w2 + x] = 1;
    const geser = (a, r, maks) => { // penapis maks / min boleh pisah; piksel keratan diabaikan
      const t = new Float32Array(n), o = new Float32Array(n), kosong = maks ? -1 : 999, f = maks ? Math.max : Math.min;
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let v = kosong; for (let X = Math.max(0, x - r); X <= Math.min(w2 - 1, x + r); X++) if (!mask[y * w2 + X]) v = f(v, a[y * w2 + X]); t[y * w2 + x] = v; }
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let v = kosong; for (let Y = Math.max(0, y - r); Y <= Math.min(h2 - 1, y + r); Y++) { const z = t[Y * w2 + x]; if (z !== kosong) v = f(v, z); } o[y * w2 + x] = v; }
      return o;
    };
    const kabur = (a, r) => { for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(n); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { let s = 0, c = 0; for (let j = -r; j <= r; j++) { const X = x + dx * j, Y = y + dy * j; if (X >= 0 && Y >= 0 && X < w2 && Y < h2) { s += a[Y * w2 + X]; c++; } } o[y * w2 + x] = s / c; } a = o; } return a; };
    const L = [], BG = [0, 1, 2].map((m) => {
      let a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = k.data[i * 4 + m];
      a = geser(geser(a, R, true), R, false);
      if (q2.length) { // isi bawah keratan: purata berpemberat jarak daripada kertas di kiri, kanan, atas dan bawah
        const s = new Float32Array(n), b = new Float32Array(n);
        const lalu = (mula, langkah, kira) => { for (const arah of [1, -1]) { let v = -1, j = 0; for (let t = 0; t < kira; t++) { const i = mula + langkah * (arah > 0 ? t : kira - 1 - t); if (!mask[i]) { v = a[i]; j = 0; } else if (v >= 0) { j++; s[i] += v / j; b[i] += 1 / j; } } } };
        for (let y = 0; y < h2; y++) lalu(y * w2, 1, w2); for (let x = 0; x < w2; x++) lalu(x, w2, h2);
        for (let i = 0; i < n; i++) if (mask[i]) a[i] = b[i] ? s[i] / b[i] : 235;
        const licin = kabur(kabur(a, 5), 5); for (let i = 0; i < n; i++) if (mask[i]) a[i] = licin[i];
      }
      return kabur(a, 1);
    });
    for (let i = 0; i < n; i += 7) if (!mask[i]) L.push((BG[0][i] + BG[1][i] + BG[2][i]) / 3);
    L.sort((a, b) => b - a); const min = (L[Math.floor(L.length * .1)] || 200) * .15;
    if (semua) { // resit: kawasan sangat gelap ialah cetakan (logo hitam), bukan bayang
      const P = [0, 1, 2].map((m) => { const z = []; for (let i = 0; i < n; i += 7) z.push(BG[m][i]); z.sort((a, b) => b - a); return z[Math.floor(z.length * .1)] || 200; });
      for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, ((BG[0][i] / P[0] + BG[1][i] / P[1] + BG[2][i] / P[2]) / 3 - .3) / .1)); if (t < 1) for (let m = 0; m < 3; m++) BG[m][i] = BG[m][i] * t + P[m] * (1 - t); }
    }
    const { data: d, w, h } = img, o = new Uint8ClampedArray(d.length);
    for (let y = 0, i = 0; y < h; y++) {
      const r = Math.max(0, Math.min(h2 - 1.001, (y + .5) / h * h2 - .5)), r0 = r | 0, fr = r - r0;
      for (let x = 0; x < w; x++, i += 4) {
        const c = Math.max(0, Math.min(w2 - 1.001, (x + .5) / w * w2 - .5)), c0 = c | 0, fc = c - c0, j = r0 * w2 + c0;
        for (let m = 0; m < 3; m++) { const B = BG[m], b = (B[j] * (1 - fc) + B[j + 1] * fc) * (1 - fr) + (B[j + w2] * (1 - fc) + B[j + w2 + 1] * fc) * fr, v = (d[i + m] / Math.max(min, b) - .1) / .82; o[i + m] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255; }
        o[i + 3] = 255;
      }
    }
    return { data: o, w, h, a4: img.a4 };
  }

  /** Tajamkan (unsharp mask 3×3 pada kecerahan, warna kekal). Beza kecil diabaikan supaya bintik kertas tidak ditonjolkan. */
  function tajam(img, kuat) {
    const { data: d, w, h } = img, n = w * h, Y = new Float32Array(n), o = new Uint8ClampedArray(d);
    for (let i = 0; i < n; i++) Y[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, b = (Y[i - w - 1] + Y[i - w + 1] + Y[i + w - 1] + Y[i + w + 1] + 2 * (Y[i - w] + Y[i + w] + Y[i - 1] + Y[i + 1]) + 4 * Y[i]) / 16, e = Y[i] - b;
      if (e > -2 && e < 2) continue;
      const t = e * kuat; o[i * 4] = d[i * 4] + t; o[i * 4 + 1] = d[i * 4 + 1] + t; o[i * 4 + 2] = d[i * 4 + 2] + t;
    }
    return { data: o, w, h, a4: img.a4 };
  }

  global.SCE_IMBAS = { cariTepi, halusi, saizHasil, luruskan, tapis, tajam, cariKeratan, buangBayang };
  if (typeof module !== "undefined" && module.exports) module.exports = global.SCE_IMBAS;
})(typeof window !== "undefined" ? window : globalThis);
