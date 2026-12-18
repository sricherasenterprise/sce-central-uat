/*
 * SCE CENTRAL: Business Operations Platform (build DEV)
 * Semua data ialah DATA CONTOH fiksyen. Fail ini tidak memanggil API, Google Sheets atau perkhidmatan luar.
 * Pemilih role ialah DEV DEMO ONLY dan bukan pengesahan sebenar.
 * Titik integrasi backend: objek DAL (lapisan data berskop) dan PERMISSIONS (kebenaran berpusat).
 */
(function () {
  "use strict";

  /* ========== Mod LIVE (P1-3): login sebenar ke backend DEV. ?demo=1 = pratonton data contoh sahaja ========== */
  const LIVE = window.SCE_LIVE ? Object.assign({}, window.SCE_LIVE) : null; // salinan: api() dibalut penanda sibuk di bawah
  const LIVE_USER = LIVE ? LIVE.user() : null;
  if (LIVE && !LIVE.demo && !LIVE_USER) { LIVE.renderLogin(); return; }
  if (LIVE_USER && LIVE.mustChange()) { LIVE.renderChangePassword(); return; }

  /* ========== Tarikh (ISO, GMT+8) ========== */
  const TZ = "Asia/Kuala_Lumpur";
  const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const YEAR = TODAY.slice(0, 4);
  const iso = (d) => d.toISOString().slice(0, 10);
  const plus = (n) => { const d = new Date(TODAY + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const stamp = (n, hm) => plus(n) + "T" + (hm || "09:00") + ":00+08:00";
  const nowIso = () => new Date().toISOString();
  const diffDays = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
  const MONTHS = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const MONTHS_FULL = ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"];
  const DAYS = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];
  const fmtDate = (s) => { const [y, m, d] = s.split("-"); return d + "/" + m + "/" + y; };
  const tzDay = (s) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(s));
  const fmtDateTime = (s) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(s)).replace(",", "");
  const lastMonths = (n) => {
    const [y, m] = TODAY.split("-").map(Number);
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
      return MONTHS[d.getUTCMonth()] + " " + String(d.getUTCFullYear()).slice(2);
    });
  };

  /* ========== KEBENARAN BERPUSAT: satu-satunya tempat kebenaran role ditakrifkan ========== */
  const ROLES = ["SUPER ADMIN", "MANAGEMENT", "PROJECT MANAGER", "STAFF", "VIEWER"];
  const COMPANY_ROUTES = ["dashboard", "workspace", "projects", "tasks", "programs", "dbkl", "documents", "analytics", "finance", "access", "staff", "notifications"];
  const PERMISSIONS = {
    "SUPER ADMIN": {
      scope: "company", dashboard: "executive", taskApprove: "if-reviewer", audit: "full",
      routes: COMPANY_ROUTES.concat("settings"),
      caps: ["finance.view", "finance.write", "finance.approve", "finance.export", "project.request", "project.edit", "project.archive", "task.assign", "task.respond", "program.manage", "dbkl.manage", "dbkl.contractors", "dbkl.work", "doc.view", "doc.upload", "analytics.company", "analytics.export", "users.manage", "superadmin.manage", "roles.view", "instruction.send", "notifications.receive", "workspace.projects", "workspace.documents"]
    },
    MANAGEMENT: {
      scope: "company", dashboard: "management", taskApprove: "all", audit: "restricted",
      routes: COMPANY_ROUTES,
      caps: ["finance.view", "finance.write", "finance.approve", "finance.export", "project.request", "project.approve", "project.edit", "project.archive", "task.assign", "task.respond", "program.manage", "dbkl.manage", "dbkl.contractors", "dbkl.work", "doc.view", "doc.upload", "analytics.company", "analytics.export", "instruction.send", "notifications.receive", "workspace.projects", "workspace.documents"]
    },
    "PROJECT MANAGER": {
      scope: "assigned", dashboard: "pm", taskApprove: "own-projects", audit: "none",
      routes: ["dashboard", "workspace", "projects", "tasks", "programs", "dbkl", "documents", "analytics", "staff", "notifications"],
      caps: ["project.request", "project.edit", "task.assign", "task.respond", "program.manage", "dbkl.manage", "dbkl.contractors", "dbkl.work", "doc.view", "doc.upload", "notifications.receive", "workspace.projects", "workspace.documents"]
    },
    STAFF: {
      scope: "self", dashboard: "staff", taskApprove: "none", audit: "none",
      routes: ["dashboard", "workspace", "projects", "tasks", "programs", "dbkl", "documents", "notifications"],
      caps: ["task.respond", "dbkl.work", "notifications.receive"]
    },
    VIEWER: { scope: "summary", dashboard: "viewer", taskApprove: "none", audit: "none", routes: ["dashboard"], caps: [] }
  };
  // Keperluan kebenaran bagi tindakan; disemak di satu tempat sebelum tindakan dijalankan.
  const ACTION_CAPS = {
    "new-project": "project.request", "resubmit-project": "project.request", "approve-project": "project.approve", "reject-project": "project.approve", "edit-project": "project.edit", "archive-project": "project.archive",
    "new-task": "task.assign", "accept-task": "task.respond", "reject-task": "task.respond", "task-progress": "task.respond", "submit-review": "task.respond",
    "new-event": "program.manage", "edit-event": "program.manage", "new-permit": "dbkl.manage", "update-wo": "dbkl.work", "new-evidence": "dbkl.work",
    "task-comment": "task.respond", "task-attach": "task.respond",
    "new-doc": "doc.upload", "doc-version": "doc.upload", "dl-doc": "doc.view", "open-doc": "doc.view",
    "new-expense": "finance.write", "new-income": "finance.write", "approve-tx": "finance.approve", "export-fin": "finance.export", "export-analytics": "analytics.export",
    "new-user": "users.manage", "toggle-user": "users.manage", "change-role": "users.manage", "appoint-sa": "superadmin.manage", "remove-sa": "superadmin.manage", "new-instruction": "instruction.send"
  };

  /* ========== Storan demo (sessionStorage tab ini) ========== */
  const KEY_OPS = "sce-demo-ops-v3", KEY_FIN = "sce-demo-fin-v2", KEY_PERSONA = "sce-demo-persona", KEY_LOGIN = "sce-demo-login";
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* tiada storan */ } }
  };
  const parseJson = (s) => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };

  /* ========== DATA OPERASI CONTOH ========== */
  const RM = (n) => Math.round(n * 100); // wang disimpan dalam sen (integer)
  const AMIR = "Amir", M1 = "Pengurus Contoh 1", M2 = "Pengurus Contoh 2", PM1 = "PM Contoh 1", PM2 = "PM Contoh 2", PM3 = "PM Contoh 3", V1 = "Pemerhati Contoh";
  const S = (n) => "Staf Contoh " + n;
  const projId = (n) => "SCE-PRJ-" + YEAR + "-" + String(n).padStart(4, "0");
  const PERSONAS = { amir: AMIR, mgmt: M1, pm: PM1, staff: S(1), viewer: V1 };

  function seedOps() {
    const seedHistory = (text, by, d) => [{ at: stamp(d), by, text }];
    const projects = [
      [1, "Projek Contoh Alfa", "ACTIVE", "ON TRACK", 62, PM1, [S(1), S(2)], -60, 40, "Tinggi"],
      [2, "Projek Contoh Bravo", "ACTIVE", "AT RISK", 38, PM1, [S(1)], -40, 12, "Tinggi"],
      [3, "Projek Contoh Charlie", "PLANNING", "ON TRACK", 10, PM2, [S(3)], -5, 90, "Sederhana"],
      [4, "Projek Contoh Delta", "ACTIVE", "ON TRACK", 74, PM1, [S(2)], -80, 25, "Tinggi"],
      [5, "Projek Contoh Echo", "COMPLETED", "ON TRACK", 100, PM3, [S(5)], -150, -14, "Rendah"],
      [6, "Projek Contoh Foxtrot", "ON HOLD", "DELAYED", 22, PM2, [], -90, 120, "Sederhana"],
      [7, "Projek Contoh Golf", "ACTIVE", "ON TRACK", 45, PM3, [S(3)], -35, 55, "Sederhana"],
      [8, "Projek Contoh Hotel", "ACTIVE", "DELAYED", 51, PM3, [S(3)], -70, 6, "Tinggi"],
      [9, "Projek Contoh India", "PLANNING", "ON TRACK", 5, PM1, [S(2)], -2, 110, "Rendah"],
      [10, "Projek Contoh Juliet", "COMPLETED", "ON TRACK", 100, PM1, [S(5)], -200, -30, "Sederhana"],
      [11, "Projek Contoh Kilo", "ACTIVE", "ON TRACK", 81, PM2, [S(2), S(3)], -100, 18, "Tinggi"],
      [12, "Projek Contoh Lima", "PLANNING", "ON TRACK", 15, PM3, [S(4)], -3, 75, "Rendah"],
      [13, "Permohonan Projek Contoh Mike", "PENDING APPROVAL", "ON TRACK", 0, PM1, [S(1)], 7, 150, "Sederhana"],
      [14, "Projek Contoh November (Arkib)", "ARCHIVED", "ON TRACK", 100, PM2, [], -300, -120, "Rendah"],
      [15, "Permohonan Projek Contoh Oscar", "REJECTED", "ON TRACK", 0, PM1, [S(2)], 14, 120, "Rendah"]
    ].map(([n, name, status, schedule, progress, pm, team, s, t, priority]) => ({
      id: projId(n), name, client: "Pemaju Contoh " + String.fromCharCode(64 + ((n % 4) + 1)), location: "Lokasi Contoh " + n,
      description: "Keterangan projek contoh untuk paparan DEV.", pm, team, start: plus(s), target: plus(t), priority, status, schedule, progress,
      approval: status === "PENDING APPROVAL" ? "PENDING" : status === "REJECTED" ? "REJECTED" : "APPROVED", requestedBy: pm, reason: "", requestLog: [],
      history: seedHistory(status === "PENDING APPROVAL" || status === "REJECTED" ? "Permohonan projek dihantar" : "Rekod projek contoh dicipta", pm, Math.min(s, -1, n >= 13 ? -4 : -1))
    }));
    // Rekod keputusan permohonan contoh (siapa, keputusan, masa, sebab).
    const reqLog = (action, by, role, d, hm, note) => ({ action, by, role, at: stamp(d, hm), note: note || "" });
    projects[12].requestLog = [reqLog("DIHANTAR", PM1, "PROJECT MANAGER", -1, "17:40")];
    const rejectNote = "Skop kerja dan sasaran siap perlu diperincikan (contoh).";
    projects[14].reason = rejectNote;
    projects[14].requestLog = [reqLog("DIHANTAR", PM1, "PROJECT MANAGER", -4, "10:00"), reqLog("DITOLAK", M1, "MANAGEMENT", -3, "15:20", rejectNote)];
    projects[14].history.unshift({ at: stamp(-3, "15:20"), by: M1, text: "Permohonan ditolak: " + rejectNote });

    const accepted = (names) => Object.fromEntries(names.map((n) => [n, { state: "ACCEPTED", reason: "" }]));
    const tasks = [
      ["TSK-101", "Semak draf laporan kemajuan", 2, "Laporan", PM1, S(1), [S(2)], "Tinggi", "IN PROGRESS", 60, -2],
      ["TSK-102", "Sahkan senarai ahli pasukan", 1, "Pentadbiran", PM1, S(1), [], "Sederhana", "TODO", 0, -1, "PENDING ACCEPTANCE"],
      ["TSK-103", "Kemas kini garis masa projek", 4, "Perancangan", M1, PM1, [], "Tinggi", "IN PROGRESS", 40, 0],
      ["TSK-104", "Sediakan minit mesyuarat", 1, "Pentadbiran", PM1, S(2), [S(1)], "Rendah", "TODO", 0, 1],
      ["TSK-105", "Semak permohonan permit contoh", 2, "DBKL", PM1, S(1), [], "Tinggi", "PENDING REVIEW", 100, 3],
      ["TSK-106", "Kumpul dokumen sokongan", 9, "Dokumentasi", PM1, S(2), [], "Sederhana", "TODO", 10, 3],
      ["TSK-107", "Hantar laporan bulanan", 4, "Laporan", M1, PM1, [], "Sederhana", "REVISION REQUIRED", 80, 9],
      ["TSK-108", "Tutup senarai semak akhir", 10, "Pentadbiran", PM1, S(5), [], "Rendah", "COMPLETED", 100, -8],
      ["TSK-109", "Jadualkan sesi libat urus", 7, "Program", PM3, S(3), [], "Sederhana", "IN PROGRESS", 30, 2],
      ["TSK-110", "Sediakan bahan taklimat", 3, "Program", PM2, S(3), [], "Rendah", "TODO", 0, 12],
      ["TSK-112", "Kemas kini daftar risiko", 8, "Perancangan", PM3, S(3), [], "Tinggi", "BLOCKED", 20, -3],
      ["TSK-113", "Lengkapkan laporan penutup", 5, "Laporan", PM3, S(5), [], "Sederhana", "COMPLETED", 100, -15],
      ["TSK-114", "Sediakan kertas cadangan", 12, "Dokumentasi", PM3, S(4), [], "Rendah", "TODO", 0, 20],
      ["TSK-115", "Sahkan lokasi pemasangan", 11, "DBKL", PM2, S(2), [], "Sederhana", "COMPLETED", 100, -5],
      ["TSK-116", "Semak arahan operasi contoh", null, "Pentadbiran", AMIR, S(5), [], "Sederhana", "PENDING REVIEW", 100, 4]
    ].map(([id, title, pn, category, assignedBy, primary, additional, priority, status, prog, d, primaryState]) => {
      const assign = accepted([primary].concat(additional));
      if (primaryState) assign[primary].state = primaryState;
      return { id, title, description: "Keterangan tugasan contoh.", project: pn ? projId(pn) : "", category, assignedBy, reviewer: assignedBy, primary, additional, start: plus(Math.min(d, 0) - 7), due: plus(d), priority, status, progress: prog, assign, notes: [], comments: [], attachments: [], history: seedHistory("Tugasan diberikan kepada " + primary, assignedBy, Math.min(d, 0) - 7) };
    });

    const events = [
      ["EVT-01", "Sesi Contoh COMSTRA 1", "COMSTRA", "Selesai", -41, 1, 1, [S(1)]],
      ["EVT-02", "Sesi Contoh SLU 1", "SLU", "Selesai", -33, 2, 2, [S(1)]],
      ["EVT-03", "Sesi Contoh SLU Parlimen 1", "SLU PARLIMEN", "Selesai", -27, 3, 7, [S(3)]],
      ["EVT-04", "Sesi Contoh COMSTRA 2", "COMSTRA", "Batal", -20, 1, 4, [S(2)]],
      ["EVT-05", "Sesi Contoh SLU 2", "SLU", "Selesai", -13, 4, 3, [S(3)]],
      ["EVT-06", "Sesi Contoh COMSTRA 3", "COMSTRA", "Dirancang", -4, 2, 1, [S(1)]],
      ["EVT-07", "Sesi Contoh SLU Parlimen 2", "SLU PARLIMEN", "Ditangguh", -2, 5, 8, [S(3)]],
      ["EVT-08", "Sesi Contoh SLU 3", "SLU", "Dirancang", 0, 3, 4, [S(1), S(2)]],
      ["EVT-09", "Sesi Contoh COMSTRA 4", "COMSTRA", "Dirancang", 2, 6, 11, [S(3)]],
      ["EVT-10", "Sesi Contoh SLU 4", "SLU", "Dirancang", 5, 1, 1, [S(1)]],
      ["EVT-11", "Sesi Contoh SLU Parlimen 3", "SLU PARLIMEN", "Dirancang", 11, 2, null, [S(2)]],
      ["EVT-12", "Sesi Contoh COMSTRA 5", "COMSTRA", "Dirancang", 19, 4, 9, [S(2)]],
      ["EVT-13", "Sesi Contoh SLU 5", "SLU", "Dirancang", 34, 5, 12, [S(4)]]
    ].map(([id, name, type, status, d, place, pn, assigned]) => ({ id, name, type, status, date: plus(d), place: "Lokasi Contoh " + place, project: pn ? projId(pn) : "", assigned }));

    const contractors = [["KTR-01", "Kontraktor Contoh A", "Aktif", 4], ["KTR-02", "Kontraktor Contoh B", "Aktif", 3], ["KTR-03", "Kontraktor Contoh C", "Aktif", 2], ["KTR-04", "Kontraktor Contoh D", "Tidak Aktif", 0], ["KTR-05", "Kontraktor Contoh E", "Aktif", 1]].map(([id, name, status, jobs]) => ({ id, name, status, jobs }));
    const permits = [
      ["PMT-201", "R3", "Kontraktor Contoh A", 1, 8, PM1, [S(2)]], ["PMT-202", "R5", "Kontraktor Contoh A", 2, 21, PM1, [S(2)]], ["PMT-203", "R7", "Kontraktor Contoh B", 3, -3, PM1, [S(1)]],
      ["PMT-204", "R3", "Kontraktor Contoh B", 4, 64, PM2, [S(3)]], ["PMT-205", "R3", "Kontraktor Contoh C", 5, 140, PM2, []], ["PMT-206", "R5", "Kontraktor Contoh C", 6, 92, PM3, []],
      ["PMT-207", "R7", "Kontraktor Contoh E", 7, 27, PM3, [S(2)]], ["PMT-208", "R5", "Kontraktor Contoh A", 8, 201, PM1, []], ["PMT-209", "R3", "Kontraktor Contoh B", 9, 76, PM2, []], ["PMT-210", "R5", "Kontraktor Contoh E", 10, 118, PM3, []]
    ].map(([id, category, contractor, place, d, pm, staff]) => ({ id, category, contractor, place: "Lokasi Contoh " + place, expiry: plus(d), pm, staff }));
    const workOrders = [
      ["WO-301", "PMT-201", "Pemasangan", "Dalam Proses", 4, PM1, [S(2)]], ["WO-302", "PMT-203", "Penurunan", "Belum Mula", 2, PM1, [S(1)]],
      ["WO-303", "PMT-205", "Penyelenggaraan", "Selesai", -6, PM2, []], ["WO-304", "PMT-207", "Pemasangan", "Semakan", 7, PM3, [S(2)]]
    ].map(([id, permit, work, status, d, pm, staff]) => ({ id, permit, contractor: permits.find((p) => p.id === permit).contractor, work, status, due: plus(d), pm, staff }));
    const displays = permits.map((p, i) => ({ id: "ADS-" + (401 + i), permit: p.id, category: p.category, contractor: p.contractor, place: p.place, status: diffDays(p.expiry, TODAY) < 0 ? "Tidak Aktif" : "Aktif", pm: p.pm, staff: p.staff }));
    const installations = [["INS-801", "WO-301", -2, "Dalam Proses"], ["INS-802", "WO-303", -6, "Selesai"], ["INS-803", "WO-304", -1, "Semakan"]].map(([id, wo, d, status]) => ({ id, wo, date: plus(d), status }));
    const evidence = [["EVD-851", "WO-301", "Foto Contoh Pemasangan 1.jpg", -2, S(2)], ["EVD-852", "WO-303", "Foto Contoh Penyelenggaraan.jpg", -6, PM2], ["EVD-853", "WO-304", "Foto Contoh Pemasangan 2.jpg", -1, S(2)]].map(([id, wo, file, d, by]) => ({ id, wo, file, date: plus(d), by }));

    const documents = [
      ["DOC-701", "Laporan Kemajuan Contoh.pdf", "Progress Reports", 1, PM1, 3, -1, "1.4 MB"], ["DOC-702", "Minit Mesyuarat Contoh.docx", "Meeting Minutes", 1, PM1, 1, -2, "86 KB"],
      ["DOC-703", "Kontrak Contoh A.pdf", "Contracts / Agreements", 3, PM2, 2, -7, "2.1 MB"], ["DOC-704", "Salinan Permit Contoh R3.pdf", "Other Documents", null, M1, 1, -9, "540 KB"],
      ["DOC-706", "Laporan Event Contoh.pdf", "Progress Reports", 7, PM3, 1, -13, "1.9 MB"], ["DOC-707", "Salinan Permit Contoh R5.pdf", "Other Documents", null, M1, 2, -16, "612 KB"],
      ["DOC-708", "Kertas Cadangan Contoh.docx", "Proposals / Working Papers", 12, PM3, 5, -21, "204 KB"], ["DOC-709", "Surat Lantikan Contoh.pdf", "Appointment / Instruction Letters", 4, M1, 1, -30, "120 KB"]
    ].map(([id, name, category, pn, owner, version, d, size]) => makeDoc(id, name, category, pn ? projId(pn) : "", owner, version, d, size));

    const users = [
      [AMIR, "Super Admin", "Pengurusan", "SUPER ADMIN", "Aktif"], [M1, "Pengurus", "Pengurusan", "MANAGEMENT", "Aktif"], [M2, "Pengurus", "Pengurusan", "MANAGEMENT", "Aktif"],
      [PM1, "Project Manager", "Operasi", "PROJECT MANAGER", "Aktif"], [PM2, "Project Manager", "Operasi", "PROJECT MANAGER", "Aktif"], [PM3, "Project Manager", "Operasi", "PROJECT MANAGER", "Aktif"],
      [S(1), "Pegawai Program", "Komunikasi", "STAFF", "Aktif"], [S(2), "Penyelaras Tapak", "Operasi", "STAFF", "Aktif"], [S(3), "Pegawai Program", "Komunikasi", "STAFF", "Aktif"],
      [S(4), "Eksekutif Pentadbiran", "Pentadbiran", "STAFF", "Tidak Aktif"], [S(5), "Eksekutif Pentadbiran", "Pentadbiran", "STAFF", "Aktif"], [V1, "Pemerhati", "Pentadbiran", "VIEWER", "Aktif"]
    ].map(([name, title, dept, role, status], i) => ({ name, title, dept, role, status, email: "pengguna" + (i + 1) + "@contoh.example" }));

    const seedNotif = (id, to, title, sub, route, ref, kind, d, hm) => ({ id, to, title, sub, route, ref, kind, at: stamp(d, hm), readBy: [], email: "NOT_CONFIGURED" });
    return {
      seq: 900, projectSeq: 15, projects, tasks, events, contractors, permits, workOrders, displays, installations, evidence, documents, users,
      tasksDone: [18, 22, 19, 25, 27, 24, 29, 31, 28, 33, 30, 35],
      updates: [{ text: "Contoh: Draf laporan kemajuan telah dihantar untuk semakan.", date: plus(-1), by: S(1) }],
      settings: { company: "Sri Cheras Enterprise", permitDays: 30, budgetWarn: 90, notifTasks: true, notifPermits: true, notifEvents: true },
      notifications: [
        seedNotif("n-seed-1", [S(1)], "Tugasan baharu: Sahkan senarai ahli pasukan", "Diberikan oleh " + PM1, "tasks", "TSK-102", "task", -8),
        seedNotif("n-seed-2", [PM1], "Tugasan dihantar untuk semakan: Semak permohonan permit contoh", "Daripada " + S(1), "tasks", "TSK-105", "task", -1),
        seedNotif("n-seed-3", [AMIR], "Tugasan dihantar untuk semakan: Semak arahan operasi contoh", "Daripada " + S(5), "tasks", "TSK-116", "task", -1),
        seedNotif("n-seed-4", [M1, M2], "Permohonan projek baharu: Permohonan Projek Contoh Mike", "Dihantar oleh " + PM1, "projects", projId(13), "project", 0, "08:30"),
        seedNotif("n-seed-5", [S(2)], "Kemas kini work order WO-301", "Status: Dalam Proses", "dbkl", "WO-301", "dbkl", -2)
      ],
      audit: [
        { id: "AUD-1003", at: stamp(-2, "16:10"), actor: AMIR, role: "SUPER ADMIN", action: "Tukar role pengguna", module: "Akses", ref: S(3), result: "BERJAYA", details: "STAFF dikekalkan selepas semakan (contoh)" },
        { id: "AUD-1002", at: stamp(-1, "11:20"), actor: PM1, role: "PROJECT MANAGER", action: "Kemas kini projek", module: "Projek", ref: projId(4), result: "BERJAYA", details: "Kemajuan 74% (contoh)" },
        { id: "AUD-1001", at: stamp(-1, "08:45"), actor: PM1, role: "PROJECT MANAGER", action: "Login (DEV demo)", module: "Sesi", ref: "—", result: "BERJAYA", details: "Rekod contoh" }
      ]
    };
  }
  function makeDoc(id, name, category, project, owner, version, d, size) {
    const versions = Array.from({ length: version }, (_, i) => ({ v: version - i, date: plus(d - i * 3), by: owner }));
    return { id, name, category, project, owner, version, date: plus(d), size, versions };
  }

  /* ========== Sesi: DEV DEMO ONLY, bukan pengesahan sebenar ========== */
  let D = parseJson(store.get(KEY_OPS));
  const firstSession = !D;
  if (!D) D = seedOps();
  function resolvePersona() {
    // Mod LIVE: role sebenar dari backend menentukan persona contoh yang sepadan (untuk modul yang masih data contoh).
    if (LIVE_USER) return { SUPER_ADMIN: "amir", MANAGEMENT: "mgmt", PROJECT_MANAGER: "pm", STAFF: "staff", VIEWER: "viewer" }[LIVE_USER.role] || "viewer";
    const key = store.get(KEY_PERSONA);
    const user = (k) => D.users.find((u) => u.name === PERSONAS[k] && u.status === "Aktif");
    if (key && PERSONAS[key] && user(key)) return key;
    return "amir";
  }
  const personaKey = resolvePersona();
  const sessionUser = D.users.find((u) => u.name === PERSONAS[personaKey]);
  // Role dibaca daripada rekod pengguna, jadi perubahan role berkuat kuasa selepas sesi dimuat semula.
  const SESSION = { persona: personaKey, name: sessionUser.name, title: sessionUser.title, role: sessionUser.role };
  const POLICY = PERMISSIONS[SESSION.role];
  // Fasa pertama (D1): kewangan ditangguh. Mod LIVE menafikan semua capability dan laluan kewangan.
  const LIVE_TIADA_CAP = ["finance.", "dbkl.", "program."]; // kewangan ditangguh; Program dan DBKL kini data sebenar baca sahaja
  const can = (cap) => POLICY.caps.includes(cap) && !(LIVE_USER && LIVE_TIADA_CAP.some((p) => cap.indexOf(p) === 0));
  Object.keys(PERMISSIONS).forEach((k) => { const r = PERMISSIONS[k].routes; if ((r.includes("programs") || r.includes("dbkl")) && !r.includes("operations")) r.push("operations"); });
  const canRoute = (r) => (r === "settings" && LIVE_USER ? false : r === "staff" && LIVE_USER ? true : r === "rujukan" || r === "planner" || r === "resit" ? !!(LIVE_USER && LIVE_USER.role !== "VIEWER") : r === "payroll" ? !!(LIVE_USER && LIVE_USER.payroll) : r === "quotation" ? !!(LIVE_USER && LIVE_USER.quotation) : POLICY.routes.includes(r) && !(LIVE_USER && r === "finance"));
  const me = SESSION.name;
  let F = null; // data kewangan: kekal null bagi role tanpa finance.view

  const state = {
    filters: { "finance.period": "6", "analytics.period": "6", "finance.tab": "Project Costing", "access.tab": "", "projects.status": "Semua", "tasks.view": "Semua", "documents.category": "Semua", "rs.kat": "Semua", "documents.mode": "Central", "documents.project": "", "staff.dept": "Semua", "programs.type": "Semua", "dbkl.tab": "", "audit.module": "Semua", "audit.user": "Semua", "audit.from": "", "audit.to": "", "audit.q": "", "notifications.view": "Semua" },
    cal: { y: +TODAY.slice(0, 4), m: +TODAY.slice(5, 7) - 1, sel: TODAY },
    pendingOpen: null
  };
  const f = (k) => state.filters[k] || "";
  const nextId = (p) => p + "-" + (++D.seq);
  const save = () => { store.set(KEY_OPS, JSON.stringify(D)); if (F) store.set(KEY_FIN, JSON.stringify(F)); };

  /* ========== Utiliti ========== */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (sen) => (sen < 0 ? "-" : "") + "RM " + (Math.abs(sen) / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const compact = (sen) => {
    const a = Math.abs(sen) / 100, s = sen < 0 ? "-" : "";
    if (a >= 1e6) return s + "RM " + (a / 1e6).toFixed(1) + "j";
    if (a >= 1e3) return s + "RM " + (a / 1e3).toFixed(1) + "k";
    return s + "RM " + a.toFixed(0);
  };
  const axisRM = (sen) => compact(sen).replace(".0k", "k").replace(".0j", "j");
  const sum = (a, g) => a.reduce((t, x) => t + (g ? g(x) : x), 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const unique = (a) => Array.from(new Set(a.filter(Boolean)));
  const projectById = (id) => D.projects.find((p) => p.id === id);
  const projectName = (id) => (projectById(id) || {}).name || "—";

  const TONE = {
    Selesai: "good", Aktif: "good", Dibayar: "good", Diluluskan: "good", "Dalam Had": "good", COMPLETED: "good", "ON TRACK": "good", ACCEPTED: "good", APPROVED: "good", BERJAYA: "good", DILULUSKAN: "good", Dibaca: "neutral",
    "Dalam Proses": "info", DIHANTAR: "info", "DIHANTAR SEMULA": "info", Semakan: "info", ACTIVE: "info", "IN PROGRESS": "info", "PENDING REVIEW": "info", PLANNING: "info",
    "Belum Mula": "neutral", Dirancang: "neutral", Rendah: "neutral", "Tidak Aktif": "neutral", DRAFT: "neutral", TODO: "neutral", ARCHIVED: "neutral", CANCELLED: "neutral",
    Ditangguh: "warn", "Hampir Tamat": "warn", Sederhana: "warn", "Menunggu Kelulusan": "warn", "Hampir Had": "warn", "ON HOLD": "warn", "AT RISK": "warn", PENDING: "warn", "PENDING ACCEPTANCE": "warn", "PENDING APPROVAL": "warn", "REVISION REQUIRED": "warn", "Belum Dibaca": "warn",
    Tamat: "bad", Batal: "bad", Tinggi: "bad", "Melebihi Had": "bad", DELAYED: "bad", BLOCKED: "bad", REJECTED: "bad", DITOLAK: "bad", GAGAL: "bad"
  };
  const badge = (t) => '<span class="badge ' + (TONE[t] || "neutral") + '">' + esc(t) + "</span>";
  const demoTag = '<span class="demo-tag">Data contoh</span>';
  const note = (t) => '<p class="note">' + esc(t) + "</p>";

  const ICON = {
    dashboard: '<rect x="3" y="3" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="6" rx="1.5"/><rect x="13" y="11" width="8" height="10" rx="1.5"/><rect x="3" y="15" width="8" height="6" rx="1.5"/>',
    workspace: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/>',
    projects: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    tasks: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="m3 6 1.500 1.500L7 5M3 12l1.500 1.500L7 11M3 18l1.500 1.500L7 17"/>',
    programs: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    dbkl: '<rect x="3" y="4" width="18" height="11" rx="1.500"/><path d="M8 15v6M16 15v6M7 9h10"/>',
    documents: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
    analytics: '<path d="M4 20V4M4 20h16"/><path d="m8 15 3.500-4 3 2.500L20 7"/>',
    finance: '<circle cx="12" cy="12" r="9"/><path d="M15 8.500c-.7-.9-1.800-1.500-3-1.500-1.900 0-3.200 1.100-3.200 2.500S10.100 12 12 12s3.300 1 3.300 2.500S13.900 17 12 17c-1.300 0-2.400-.6-3.100-1.500M12 5.500v13"/>',
    access: '<path d="M12 3 4 6v6c0 4.500 3.300 7.800 8 9 4.700-1.200 8-4.500 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    staff: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c1-3.500 3.500-5 6.500-5s5.500 1.500 6.500 5"/><path d="M16 5a3.500 3.500 0 0 1 0 6.500M18 15c1.800.7 3 2.300 3.500 5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900 7 7M17 17l2.100 2.100M19.100 4.900 17 7M7 17l-2.100 2.100"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    bell: '<path d="M6 10a6 6 0 1 1 12 0c0 5 2 6 2 7H4c0-1 2-2 2-7z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
  };
  ICON.resit = '<path d="M5 3v18l2.300-1.500L9.700 21l2.300-1.500 2.300 1.500 2.400-1.500L19 21V3l-2.300 1.500L14.300 3 12 4.500 9.700 3 7.300 4.500z"/><path d="M9 9.500h6M9 13.500h6"/>';
  ICON.kamera = '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>';
  ICON.muatnaik = '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>';
  ICON.planner = '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h2M14 14h2M8 17.5h2"/>';
  ICON.operations = ICON.dbkl || ICON.programs;
  ICON.payroll = ICON.finance;
  ICON.quotation = ICON.documents;
  ICON.rujukan = '<path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"/>';
  ICON.muat = '<path d="M20 11a8 8 0 0 0-14.500-4L3 9.500M3 4v5.500h5.500M4 13a8 8 0 0 0 14.500 4l2.500-2.500M21 20v-5.500h-5.500"/>';
  const icon = (n) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + "</svg>";

  function panelHead(title, sub, action, tag) {
    return '<div class="panel-head"><div><div class="panel-title"><h2>' + esc(title) + "</h2>" + (tag == null ? demoTag : tag) + "</div>" +
      (sub ? '<p class="panel-sub">' + esc(sub) + "</p>" : "") + "</div>" + (action || "") + "</div>";
  }
  function pageHead(title, desc, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + "</h1><p>" + esc(desc) + '</p></div><div class="page-actions">' + (actions || "") + "</div></div>";
  }
  /** Suis tema (26/11/2026): ikon di bar atas. Bulan = tukar ke mod malam; matahari = tukar ke mod siang. Lihat assets/js/tema.js. */
  const temaHtml = () => "";
  window.addEventListener("sce-tema", () => temaIkon()); // Auto: ikon ikut bila tetapan peranti berubah
  /** Suis bahasa BM / EN (26/11/2026): butang menunjuk bahasa yang akan ditukar. Lihat assets/js/bahasa.js + kamus-en.js. */
  function bahasaIkon() {
    const b = document.getElementById("bahasa-btn"); if (!b || !window.SCE_BAHASA) return;
    const en = SCE_BAHASA.semasa === "en";
    b.textContent = en ? "BM" : "EN"; b.setAttribute("data-no-tr", "");
    b.setAttribute("aria-label", en ? "Switch to Bahasa Melayu" : "Tukar ke English"); b.title = b.getAttribute("aria-label"); b.hidden = false;
  }
  function temaIkon() {
    const b = document.getElementById("tema-btn"); if (!b || !window.SCE_TEMA) return;
    const gelap = document.documentElement.getAttribute("data-theme") === "dark", label = gelap ? "Tukar ke mod siang (cerah)" : "Tukar ke mod malam (gelap)";
    b.innerHTML = icon(gelap ? "sun" : "moon"); b.setAttribute("aria-label", label); b.title = label; b.hidden = false;
  }
  const btn = (label, action, cls, extra) => '<button type="button" class="btn ' + (cls || "") + '" data-action="' + action + '"' + (extra || "") + ">" + esc(label) + "</button>";
  const capBtn = (cap, label, action, cls, extra) => (can(cap) ? btn(label, action, cls, extra) : "");
  const routeLink = (route, label) => (canRoute(route) ? '<a class="btn small" href="#' + route + '">' + esc(label) + "</a>" : "");
  const chips = (key, options) => '<div class="chips" role="group">' + options.map((o) => {
    const [val, label] = Array.isArray(o) ? o : [o, o];
    return '<button type="button" class="chip" id="chip-' + esc(key + "-" + val).replace(/[^a-zA-Z0-9-]/g, "") + '" data-action="filter" data-key="' + esc(key) + '" data-val="' + esc(val) + '" aria-pressed="' + (f(key) === String(val)) + '">' + esc(label) + "</button>";
  }).join("") + "</div>";
  const searchBox = (key, label) => '<div class="search"><label class="sr" for="q-' + key + '">' + esc(label) + '</label><input id="q-' + key + '" type="search" placeholder="' + esc(label) + '" data-input="search" data-key="' + key + '" value="' + esc(f(key)) + '"></div>';
  const filterSelect = (key, label, options) => '<label class="filter-field"><span>' + esc(label) + '</span><select id="fs-' + esc(key) + '" class="inline-select" data-change="filter" data-key="' + esc(key) + '">' + options.map(([v, l]) => '<option value="' + esc(v) + '"' + (f(key) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>").join("") + "</select></label>";
  const filterDate = (key, label) => '<label class="filter-field"><span>' + esc(label) + '</span><input id="fd-' + esc(key) + '" class="inline-select" type="date" data-change="filter" data-key="' + esc(key) + '" value="' + esc(f(key)) + '"></label>';
  const empty = (msg, action) => '<div class="empty"><p>' + esc(msg) + "</p>" + (action || "") + "</div>";
  const progress = (v, tone) => '<div class="mini-progress"><div class="progress ' + (tone || "") + '"><i style="width:' + Math.min(100, v) + '%"></i></div><span>' + v + "%</span></div>";
  const detailList = (rows) => '<dl class="detail-list">' + rows.map(([k, v]) => "<div><dt>" + esc(k) + "</dt><dd>" + v + "</dd></div>").join("") + "</dl>";
  const timeline = (items, emptyMsg) => (items.length ? '<ul class="timeline">' + items.map((i) => "<li><strong>" + esc(i.text) + "</strong><span>" + esc(i.meta) + "</span></li>").join("") + "</ul>" : '<p class="muted small">' + esc(emptyMsg || "Tiada rekod.") + "</p>");

  function table(cols, rows, emptyHtml) {
    if (!rows.length) return emptyHtml || empty("Tiada rekod sepadan dengan penapis ini.");
    return '<div class="tbl-wrap"><table class="tbl"><thead><tr>' +
      cols.map((c) => '<th scope="col" class="' + (c.num ? "num" : "") + '">' + esc(c.h) + "</th>").join("") + "</tr></thead><tbody>" +
      rows.map((r) => '<tr class="' + (r._total ? "total" : "") + '">' + cols.map((c) => '<td class="' + (c.num ? "num" : "") + '" data-label="' + esc(c.h) + '">' + c.r(r) + "</td>").join("") + "</tr>").join("") +
      "</tbody></table></div>";
  }
  function dueText(due, done) {
    if (done) return '<span class="muted tnum">' + fmtDate(due) + "</span>";
    const d = diffDays(due, TODAY);
    if (d < 0) return '<span class="txt-bad">▲ Lewat ' + -d + " hari</span>";
    if (d === 0) return '<span class="txt-warn">Hari ini</span>';
    if (d === 1) return '<span class="txt-warn">Esok</span>';
    return '<span class="muted tnum">' + fmtDate(due) + "</span>";
  }

  /* ========== Audit (append-only) dan notifikasi ========== */
  // Tiada fungsi untuk mengubah atau memadam rekod audit dalam aplikasi ini.
  function audit(action, module, ref, result, details, financial) {
    const rec = Object.freeze({ id: "AUD-" + (++D.seq), at: nowIso(), actor: me, role: SESSION.role, action, module, ref: ref || "—", result: result || "BERJAYA", details: details || "" });
    (financial && F ? F.audit : D.audit).unshift(rec);
    save();
  }
  function notify(to, title, sub, route, ref, kind, financial) {
    const list = unique(to).filter((n) => n !== me);
    if (!list.length) return;
    (financial && F ? F.notifications : D.notifications).unshift({ id: nextId("n"), to: list, title, sub, route, ref: ref || "", kind, at: nowIso(), readBy: [], email: "NOT_CONFIGURED" });
    save();
  }
  const managementUsers = () => D.users.filter((u) => u.role === "MANAGEMENT" && u.status === "Aktif").map((u) => u.name);
  function deadlineNotifications() {
    const open = ["TODO", "IN PROGRESS", "REVISION REQUIRED", "BLOCKED"];
    const add = (id, to, title, sub, route, ref, kind) => {
      if (D.notifications.some((n) => n.id === id)) return;
      D.notifications.unshift({ id, to: unique(to), title, sub, route, ref, kind, at: nowIso(), readBy: [], email: "NOT_CONFIGURED" });
    };
    D.tasks.filter((t) => open.includes(t.status)).forEach((t) => {
      const d = diffDays(t.due, TODAY), to = activeAssignees(t);
      if (d < 0) add("dl-" + t.id + "-over-" + t.due, to.concat(t.assignedBy), "Tugasan lewat: " + t.title, "Tarikh akhir " + fmtDate(t.due), "tasks", t.id, "task");
      else if (d === 0) add("dl-" + t.id + "-today-" + t.due, to, "Tarikh akhir hari ini: " + t.title, "Tarikh akhir " + fmtDate(t.due), "tasks", t.id, "task");
      else if (d === 3) add("dl-" + t.id + "-3d-" + t.due, to, "Peringatan 3 hari: " + t.title, "Tarikh akhir " + fmtDate(t.due), "tasks", t.id, "task");
      else if (d > 3 && d <= 7) add("dl-" + t.id + "-soon-" + t.due, to, "Tarikh akhir hampir: " + t.title, "Tarikh akhir " + fmtDate(t.due), "tasks", t.id, "task");
    });
    D.permits.forEach((p) => {
      const st = permitStatus(p);
      if (st !== "Aktif") add("pm-" + p.id + "-" + st, [p.pm].concat(p.staff, managementUsers()), "Permit " + p.id + " " + st.toLowerCase(), p.category + " · tamat " + fmtDate(p.expiry), "dbkl", p.id, "permit");
    });
    D.events.filter((e) => e.status === "Dirancang" && diffDays(e.date, TODAY) >= 0 && diffDays(e.date, TODAY) <= 3).forEach((e) => {
      const p = projectById(e.project);
      add("ev-" + e.id + "-" + e.date, e.assigned.concat(p ? [p.pm] : []), e.name, e.type + " · " + fmtDate(e.date), "programs", e.id, "event");
    });
  }

  /* ========== Peraturan domain ========== */
  const TASK_STATUS = ["TODO", "IN PROGRESS", "PENDING REVIEW", "REVISION REQUIRED", "COMPLETED", "BLOCKED", "CANCELLED"];
  // Permohonan projek: PENDING APPROVAL -> (MANAGEMENT) PLANNING atau REJECTED -> pembetulan -> PENDING APPROVAL.
  const PROJECT_STATUS = ["PENDING APPROVAL", "REJECTED", "PLANNING", "ACTIVE", "ON HOLD", "COMPLETED", "CANCELLED", "ARCHIVED"];
  const SCHEDULE = ["ON TRACK", "AT RISK", "DELAYED"];
  const PROGRAM_TYPES = ["COMSTRA", "SLU", "SLU PARLIMEN"];
  const DOC_BASE = ["Appointment / Instruction Letters", "Proposals / Working Papers", "Contracts / Agreements", "Meeting Minutes", "Progress Reports"];
  const FINANCIAL_DOC = "Financial Documents";
  const docCategories = () => DOC_BASE.concat(can("finance.view") ? [FINANCIAL_DOC] : [], ["Other Documents"]);
  const assignees = (t) => [t.primary].concat(t.additional);
  const activeAssignees = (t) => assignees(t).filter((n) => !t.assign[n] || t.assign[n].state !== "REJECTED");
  const myAssign = (t) => (t.assign[me] || {}).state;
  const isTaskClosed = (t) => ["COMPLETED", "CANCELLED"].includes(t.status);
  const isOverdue = (t) => !isTaskClosed(t) && t.due < TODAY;
  const isMine = (t) => assignees(t).includes(me);
  const ownsProject = (id) => { const p = projectById(id); return !!p && p.pm === me; };
  const canManageTask = (t) => POLICY.scope === "company" || (can("task.assign") && (ownsProject(t.project) || t.assignedBy === me));
  function canApproveTask(t) {
    if (t.status !== "PENDING REVIEW") return false;
    if (POLICY.taskApprove === "all") return true;
    if (POLICY.taskApprove === "own-projects") return ownsProject(t.project) && !isMine(t);
    if (POLICY.taskApprove === "if-reviewer") return t.reviewer === me || t.assignedBy === me;
    return false;
  }
  function taskMoves(t) {
    const moves = [];
    if (isMine(t) && myAssign(t) === "ACCEPTED") {
      if (t.status === "TODO") moves.push("IN PROGRESS");
      if (t.status === "IN PROGRESS") moves.push("TODO", "BLOCKED");
      if (t.status === "BLOCKED" || t.status === "REVISION REQUIRED") moves.push("IN PROGRESS");
    }
    if (canManageTask(t) && !isTaskClosed(t)) moves.push("CANCELLED");
    return moves;
  }
  const canWorkOnTask = (t) => isMine(t) && myAssign(t) === "ACCEPTED" && ["TODO", "IN PROGRESS", "REVISION REQUIRED", "BLOCKED"].includes(t.status);
  const canSubmitTask = (t) => t.primary === me && myAssign(t) === "ACCEPTED" && ["IN PROGRESS", "REVISION REQUIRED"].includes(t.status);
  // Hanya MANAGEMENT meluluskan; pemohon tidak boleh meluluskan permohonannya sendiri.
  const canDecideProject = (p) => can("project.approve") && p.approval === "PENDING" && p.requestedBy !== me;
  const canResubmitProject = (p) => can("project.request") && p.approval === "REJECTED" && p.requestedBy === me;
  const canEditProject = (p) => can("project.edit") && p.approval === "APPROVED" && p.status !== "ARCHIVED" && (POLICY.scope === "company" || p.pm === me);
  const canManageEvent = (e) => can("program.manage") && (POLICY.scope === "company" || ownsProject(e.project));
  const canUpdateWo = (w) => can("dbkl.work") && (POLICY.scope === "company" || w.pm === me || w.staff.includes(me));
  const permitStatus = (p) => { const d = diffDays(p.expiry, TODAY); return d < 0 ? "Tamat" : d <= D.settings.permitDays ? "Hampir Tamat" : "Aktif"; };
  const eventStatsFor = (list) => { const base = list.filter((e) => e.date <= TODAY && e.status !== "Batal" && e.status !== "Ditangguh"), done = base.filter((e) => e.status === "Selesai"); return { base: base.length, done: done.length, pct: pct(done.length, base.length) }; };
  const activeSuperAdmins = () => D.users.filter((u) => u.role === "SUPER ADMIN" && u.status === "Aktif");

  /* ========== DAL: semua paparan membaca data melalui sini. Gantikan kandungan dengan panggilan API backend. ========== */
  const inMyProjects = (id) => { const p = projectById(id); return !!p && (p.pm === me || p.team.includes(me)); };
  const myPermit = (p) => POLICY.scope === "company" || p.pm === me || p.staff.includes(me);
  const DAL = {
    projects() { return POLICY.scope === "company" ? D.projects : POLICY.scope === "assigned" ? D.projects.filter((p) => p.pm === me || p.team.includes(me)) : []; },
    tasks() {
      if (POLICY.scope === "company") return D.tasks.concat(F ? F.tasks : []);
      if (POLICY.scope === "assigned") return D.tasks.filter((t) => inMyProjects(t.project) || isMine(t) || t.assignedBy === me);
      if (POLICY.scope === "self") return D.tasks.filter(isMine);
      return [];
    },
    myOpenTasks() { return DAL.tasks().filter((t) => isMine(t) && !isTaskClosed(t) && myAssign(t) !== "REJECTED").sort((a, b) => a.due.localeCompare(b.due)); },
    events() {
      if (POLICY.scope === "company") return D.events;
      if (POLICY.scope === "assigned") return D.events.filter((e) => inMyProjects(e.project) || e.assigned.includes(me));
      if (POLICY.scope === "self") return D.events.filter((e) => e.assigned.includes(me));
      return [];
    },
    permits() { return POLICY.scope === "summary" ? [] : D.permits.filter(myPermit); },
    workOrders() { return POLICY.scope === "summary" ? [] : D.workOrders.filter(myPermit); },
    displays() { return POLICY.scope === "summary" ? [] : D.displays.filter(myPermit); },
    installations() { const ids = DAL.workOrders().map((w) => w.id); return D.installations.filter((i) => ids.includes(i.wo)); },
    evidence() { const ids = DAL.workOrders().map((w) => w.id); return D.evidence.filter((i) => ids.includes(i.wo)); },
    contractors() { if (!can("dbkl.contractors")) return []; if (POLICY.scope === "company") return D.contractors; const names = DAL.permits().map((p) => p.contractor); return D.contractors.filter((c) => names.includes(c.name)); },
    documents() {
      if (!can("doc.view")) return [];
      if (POLICY.scope === "company") return D.documents.concat(F ? F.documents : []);
      return D.documents.filter((d) => d.category !== FINANCIAL_DOC && (inMyProjects(d.project) || d.owner === me));
    },
    users() { return canRoute("staff") ? D.users : []; },
    notifications() {
      if (!can("notifications.receive")) return [];
      const s = D.settings, off = { task: !s.notifTasks, permit: !s.notifPermits, event: !s.notifEvents };
      return D.notifications.concat(F ? F.notifications : []).filter((n) => n.to.includes(me) && !off[n.kind]).sort((a, b) => b.at.localeCompare(a.at));
    },
    audit() {
      if (POLICY.audit === "none") return [];
      const all = D.audit.concat(F ? F.audit : []).slice().sort((a, b) => b.at.localeCompare(a.at));
      return POLICY.audit === "full" ? all : all.filter((a) => a.module !== "Akses" && a.module !== "Sesi");
    },
    // Agregat sahaja: satu-satunya sumber data dashboard VIEWER.
    summary() {
      const count = (list, key, keys) => keys.map((k) => ({ label: k, value: list.filter((x) => x[key] === k).length }));
      const projects = D.projects.filter((p) => p.status !== "ARCHIVED"), ev = eventStatsFor(D.events);
      return {
        projects: { total: projects.length, byStatus: count(projects, "status", PROJECT_STATUS.filter((s) => s !== "ARCHIVED")) },
        tasks: { total: D.tasks.length, overdue: D.tasks.filter(isOverdue).length, byStatus: count(D.tasks, "status", TASK_STATUS) },
        programs: { total: D.events.length, upcoming: D.events.filter((e) => e.date >= TODAY && e.status === "Dirancang").length, ev, byType: count(D.events, "type", PROGRAM_TYPES) },
        dbkl: { total: D.permits.length, byCategory: ["R3", "R5", "R7"].map((c) => ({ label: "Kategori " + c, value: D.permits.filter((p) => p.category === c).length })), soon: D.permits.filter((p) => permitStatus(p) === "Hampir Tamat").length, expired: D.permits.filter((p) => permitStatus(p) === "Tamat").length, openWo: D.workOrders.filter((w) => w.status !== "Selesai").length }
      };
    },
    finance() { return can("finance.view") ? F : null; }
  };

  /* ========== Pengiraan kewangan (hanya dipanggil oleh paparan role kewangan) ========== */
  const projFin = (p) => F.budgets[p.id] || { budget: 0, cost: 0 };
  const financeProjects = () => D.projects.filter((p) => p.status !== "ARCHIVED" && F.budgets[p.id]);
  const budget = () => { const list = financeProjects(), b = sum(list, (p) => projFin(p).budget), c = sum(list, (p) => projFin(p).cost); return { budget: b, cost: c, left: b - c, used: pct(c, b) }; };
  function finWindow(n) {
    const labels = lastMonths(n), off = 12 - n, m = F.months;
    return labels.map((label, i) => {
      const k = i + off, rev = m.rev[k], projek = m.projek[k], kontraktor = m.kontraktor[k], operasi = m.operasi[k], exp = projek + kontraktor + operasi;
      return { label, rev, projek, kontraktor, operasi, exp, profit: rev - exp };
    });
  }
  const budgetState = (p) => { const x = projFin(p), u = pct(x.cost, x.budget); return u > 100 ? "Melebihi Had" : u >= D.settings.budgetWarn ? "Hampir Had" : "Dalam Had"; };

  /* ========== Carta (HTML, tanpa pustaka luar) ========== */
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 1.2, 1.6, 2, 2.4, 2.8, 3.2, 4, 6, 8, 10]) if (v <= m * p) return m * p;
    return 10 * p;
  }
  function columnChart(opts) {
    const { labels, series, fmtAxis, fmtTip, ariaLabel } = opts;
    const max = niceMax(Math.max(...series.flatMap((s) => s.values)));
    const ticks = [0, 0.25, 0.5, 0.75, 1];
    const many = labels.length > 8;
    return (series.length > 1 ? '<div class="legend">' + series.map((s, i) => '<span><i class="s' + i + '"></i>' + esc(s.name) + "</span>").join("") + "</div>" : "") +
      '<div class="colchart" role="img" aria-label="' + esc(ariaLabel) + '"><div class="plot">' +
      ticks.map((t) => '<div class="gl' + (t === 0 ? " base" : "") + '" style="bottom:' + t * 100 + '%"><span>' + esc(fmtAxis(max * t)) + "</span></div>").join("") +
      '<div class="cols">' + labels.map((l, i) => {
        const tip = l + "\n" + series.map((s) => s.name + ": " + fmtTip(s.values[i])).join("\n");
        return '<div class="col" data-tip="' + esc(tip) + '">' + series.map((s, si) => '<span class="bar s' + si + '" style="height:' + (s.values[i] / max) * 100 + '%"></span>').join("") + "</div>";
      }).join("") + "</div></div>" +
      '<div class="col-labels' + (many ? " many" : "") + '">' + labels.map((l) => "<span>" + esc(l) + "</span>").join("") + "</div></div>" +
      '<details class="chart-table"><summary>Lihat data sebagai jadual</summary>' +
      table([{ h: "Bulan", r: (r) => esc(r.label) }].concat(series.map((s, i) => ({ h: s.name, num: true, r: (r) => esc(fmtTip(r.v[i])) }))),
        labels.map((label, i) => ({ label, v: series.map((s) => s.values[i]) }))) + "</details>";
  }
  function barList(items, ariaLabel) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return '<div class="barlist" role="list" aria-label="' + esc(ariaLabel) + '">' + items.map((i) => {
      const inner = "<span>" + esc(i.label) + '</span><span class="track"><span class="fill ' + (i.tone || "") + '" style="width:' + (i.value / max) * 100 + '%"></span></span><span class="val">' + esc(i.display != null ? i.display : i.value) + "</span>";
      return i.go && canRoute(i.go[0])
        ? '<button type="button" role="listitem" class="barrow" data-action="go" data-route="' + i.go[0] + '" data-key="' + esc(i.go[1]) + '" data-val="' + esc(i.go[2]) + '" data-tip="' + esc(i.label + ": " + (i.display != null ? i.display : i.value) + "\nKlik untuk tapis") + '">' + inner + "</button>"
        : '<div role="listitem" class="barrow">' + inner + "</div>";
    }).join("") + "</div>";
  }

  /* ========== Kalendar & baris senarai ========== */
  function calendar(large) {
    const { y, m, sel } = state.cal;
    const first = new Date(Date.UTC(y, m, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const typeFilter = f("programs.type");
    const events = DAL.events().filter((e) => !large || typeFilter === "Semua" || e.type === typeFilter);
    let cells = "";
    for (let i = 0; i < lead; i++) cells += '<span class="cal-day blank" aria-hidden="true"></span>';
    for (let d = 1; d <= count; d++) {
      const key = iso(new Date(Date.UTC(y, m, d)));
      const evs = events.filter((e) => e.date === key);
      cells += '<button type="button" id="cal-' + key + '" class="cal-day' + (key === TODAY ? " today" : "") + '" data-action="cal-day" data-date="' + key + '" aria-pressed="' + (key === sel) + '" aria-label="' + fmtDate(key) + ", " + evs.length + ' event"><span class="d">' + d + "</span>" +
        '<span class="dots">' + evs.slice(0, 3).map(() => "<i></i>").join("") + "</span>" +
        (large ? evs.slice(0, 2).map((e) => '<span class="ev-chip' + (e.status === "Batal" || e.status === "Ditangguh" ? " off" : "") + '">' + esc(e.type) + "</span>").join("") : "") + "</button>";
    }
    const dow = ["Isn", "Sel", "Rab", "Kha", "Jum", "Sab", "Ahd"].map((d) => '<span class="cal-dow">' + d + "</span>").join("");
    return '<div class="cal' + (large ? " cal-large" : "") + '"><div class="cal-grid">' + dow + cells + "</div></div>";
  }
  const calNav = () => '<div class="cal-head"><button type="button" id="cal-prev" class="icon-btn" data-action="cal-prev" aria-label="Bulan sebelum">' + icon("left") + '</button><span class="cal-title">' + MONTHS_FULL[state.cal.m] + " " + state.cal.y + '</span><button type="button" id="cal-next" class="icon-btn" data-action="cal-next" aria-label="Bulan seterusnya">' + icon("right") + "</button></div>";
  function eventRows(list, emptyMsg) {
    if (!list.length) return '<p class="muted small">' + esc(emptyMsg) + "</p>";
    return '<ul class="rows">' + list.map((e) => '<li class="event-row"><span class="event-date">' + fmtDate(e.date) + '</span><div><strong class="small">' + esc(e.name) + '</strong><div class="task-meta">' + esc(e.type) + " · " + esc(e.place) + "</div></div>" + badge(e.status) + "</li>").join("") + "</ul>";
  }
  const upcoming = (n) => DAL.events().filter((e) => e.date >= TODAY && e.status === "Dirancang").sort((a, b) => a.date.localeCompare(b.date)).slice(0, n);
  function taskRowActions(t) {
    if (isMine(t) && myAssign(t) === "PENDING ACCEPTANCE") return btn("Terima", "accept-task", "small primary", ' data-id="' + t.id + '"') + btn("Tolak", "reject-task", "small", ' data-id="' + t.id + '"');
    if (canSubmitTask(t)) return btn("Hantar Semakan", "submit-review", "small", ' data-id="' + t.id + '"');
    return "";
  }
  const taskRow = (t) => {
    const acts = taskRowActions(t);
    return '<li class="task task-plain"><div><button type="button" class="text-link task-title" data-action="open-task" data-id="' + t.id + '">' + esc(t.title) + '</button><div class="task-meta">' + t.id + (t.project ? " · " + esc(projectName(t.project)) : "") + " · " + esc(t.status) + "</div>" + (acts ? '<div class="row-actions">' + acts + "</div>" : "") + '</div><div class="task-side">' + dueText(t.due, isTaskClosed(t)) + badge(t.priority) + "</div></li>";
  };
  const permitRow = (p) => '<li class="event-row"><span class="event-date">' + fmtDate(p.expiry) + '</span><div><strong class="small">' + p.id + " · " + p.category + '</strong><div class="task-meta">' + esc(p.contractor) + "</div></div>" + badge(permitStatus(p)) + "</li>";
  const projectBtn = (p) => '<button type="button" id="open-' + p.id + '" class="text-link" data-action="open-project" data-id="' + p.id + '">' + esc(p.name) + "</button>";
  const projectTone = (p) => (p.schedule === "DELAYED" ? "bad" : p.schedule === "AT RISK" ? "warn" : "");

  /* ========== Dashboard: komponen dikongsi ========== */
  const kpi = (label, value, ctx, route) => {
    const inner = '<div class="kpi-top"><span class="kpi-label">' + esc(label) + "</span>" + demoTag + '</div><div class="kpi-value">' + esc(value) + '</div><div class="kpi-ctx">' + ctx + "</div>";
    return route && canRoute(route) ? '<a class="kpi" href="#' + route + '">' + inner + "</a>" : '<div class="kpi kpi-static">' + inner + "</div>";
  };
  const kpiRow = (cards, four) => '<div class="kpi-head"><h2>Petunjuk Utama</h2><span class="muted small">Semua angka ialah data contoh, bukan angka sebenar syarikat.</span></div><section class="kpis' + (four ? " kpis-4" : "") + '" aria-label="KPI">' + cards.join("") + "</section>";
  function banner(lead, roleLabel) {
    const hour = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date());
    const greet = hour < 12 ? "Selamat Pagi" : hour < 14 ? "Selamat Tengah Hari" : hour < 19 ? "Selamat Petang" : "Selamat Malam";
    const dayName = DAYS[new Date(TODAY + "T00:00:00Z").getUTCDay()];
    const quick = [["project.request", POLICY.scope === "company" ? "+ Projek Baharu" : "+ Mohon Projek", "new-project", "primary"], ["task.assign", "+ Tugasan Baharu", "new-task"], ["program.manage", "+ Event Baharu", "new-event"], ["doc.upload", "Muat Naik Dokumen", "new-doc"], ["dbkl.manage", "Daftar Permit DBKL", "new-permit"], ["instruction.send", "Arahan Pengurusan", "new-instruction"]].filter((q) => can(q[0]));
    return '<section class="banner" aria-labelledby="welcome"><p class="banner-eyebrow">' + dayName + ", " + fmtDate(TODAY) + " · " + esc(D.settings.company) + " · " + esc(roleLabel) + '</p><h1 id="welcome">' + greet + ", " + esc(me) + '</h1><p class="lead">' + lead + "</p>" +
      (quick.length ? '<div class="quick"><h2>Quick Actions</h2><div class="quick-row">' + quick.map((q) => btn(q[1], q[2], q[3])).join("") + "</div></div>" : "") + "</section>";
  }
  function panelProjectOverview() {
    const list = DAL.projects().filter((p) => p.status !== "ARCHIVED"), risky = list.filter((p) => ["AT RISK", "DELAYED"].includes(p.schedule) && p.status === "ACTIVE");
    const counts = PROJECT_STATUS.filter((s) => s !== "ARCHIVED").map((s) => ({ label: s, value: list.filter((p) => p.status === s).length, go: ["projects", "projects.status", s] }));
    return '<section class="panel c7">' + panelHead("Project Overview", list.length + " projek mengikut status", routeLink("projects", "Lihat semua")) + '<div class="split"><div><p class="sub-head">Status projek</p>' + barList(counts, "Bilangan projek mengikut status") + '</div><div><p class="sub-head">Perlu perhatian</p>' +
      (risky.length ? '<ul class="rows">' + risky.map((p) => '<li class="risk-row"><div class="top">' + projectBtn(p) + dueText(p.target) + '</div><div class="progress ' + projectTone(p) + '"><i style="width:' + p.progress + '%"></i></div><div class="task-meta">' + p.progress + "% siap · " + esc(p.pm) + " · " + esc(p.schedule) + "</div></li>").join("") + "</ul>" : '<p class="muted small">Tiada projek berisiko.</p>') + "</div></div></section>";
  }
  function panelTaskOverview() {
    const list = DAL.tasks(), late = list.filter(isOverdue), review = list.filter((t) => t.status === "PENDING REVIEW");
    return '<section class="panel c5">' + panelHead("Task Overview", list.length + " tugasan seluruh syarikat", routeLink("tasks", "Lihat semua")) + barList(TASK_STATUS.map((s) => ({ label: s, value: list.filter((t) => t.status === s).length, tone: s === "BLOCKED" ? "bad" : "" })), "Tugasan mengikut status") +
      '<p class="small muted" style="margin-top:12px"><span class="txt-bad">▲ ' + late.length + " lewat</span> · " + review.length + " menunggu semakan</p></section>";
  }
  function panelMyTasks(cls, limit) {
    const open = DAL.myOpenTasks(), n = limit || 5;
    return '<section class="panel ' + cls + '">' + panelHead("My Tasks", open.length + " tugasan terbuka", capBtn("task.assign", "+ Tambah", "new-task", "small")) + (open.length ? '<ul class="rows">' + open.slice(0, n).map(taskRow).join("") + "</ul>" : empty("Tiada tugasan terbuka.")) + (open.length > n ? '<p class="small" style="margin-top:12px"><a href="#workspace">Lihat ' + (open.length - n) + " lagi</a></p>" : "") + "</section>";
  }
  function panelCalendar(cls, title, sub) {
    const sel = DAL.events().filter((e) => e.date === state.cal.sel);
    return '<section class="panel ' + cls + '">' + panelHead(title, sub, calNav()) + '<div class="split"><div>' + calendar(false) + '</div><div><p class="sub-head">' + (sel.length ? "Event pada " + fmtDate(state.cal.sel) : "Akan datang") + "</p>" + eventRows(sel.length ? sel : upcoming(4), "Tiada event akan datang.") + "</div></div></section>";
  }
  function panelDbkl(cls, title) {
    const list = DAL.permits(), attention = list.filter((p) => permitStatus(p) !== "Aktif").sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 3);
    return '<section class="panel ' + cls + '">' + panelHead(title, list.length + " permit paparan iklan", routeLink("dbkl", "Buka modul")) + '<p class="sub-head">Permit mengikut kategori</p>' + barList(["R3", "R5", "R7"].map((c) => ({ label: "Kategori " + c, value: list.filter((p) => p.category === c).length })), "Permit mengikut kategori") + '<p class="sub-head" style="margin-top:16px">Tindakan segera</p>' + (attention.length ? '<ul class="rows">' + attention.map(permitRow).join("") + "</ul>" : '<p class="muted small">Tiada permit perlu tindakan.</p>') + "</section>";
  }
  function panelStaff(cls) {
    const users = DAL.users(), active = users.filter((u) => u.status === "Aktif"), depts = unique(users.map((u) => u.dept));
    return '<section class="panel ' + cls + '">' + panelHead("Staff", active.length + " pengguna aktif daripada " + users.length, routeLink("staff", "Direktori")) + barList(depts.map((d) => ({ label: d, value: active.filter((u) => u.dept === d).length })), "Staf aktif mengikut jabatan") + "</section>";
  }
  function financialOverview() {
    if (!DAL.finance()) return "";
    const fin = finWindow(6), revT = sum(fin, (r) => r.rev), expT = sum(fin, (r) => r.exp);
    return '<div class="grid"><section class="panel c12">' + panelHead("Financial Overview", "6 bulan terakhir", routeLink("finance", "Buka Financial Analytics")) +
      '<dl class="stats"><div class="stat"><dt>Pendapatan</dt><dd>' + money(revT) + '</dd></div><div class="stat"><dt>Perbelanjaan</dt><dd>' + money(expT) + '</dd></div><div class="stat"><dt>Untung bersih</dt><dd>' + money(revT - expT) + "</dd></div></dl>" +
      '<div style="margin-top:20px">' + columnChart({ labels: fin.map((r) => r.label), series: [{ name: "Pendapatan", values: fin.map((r) => r.rev) }, { name: "Perbelanjaan", values: fin.map((r) => r.exp) }], fmtAxis: axisRM, fmtTip: money, ariaLabel: "Pendapatan dan perbelanjaan bulanan, data contoh" }) + "</div></section></div>";
  }
  function companyKpis() {
    const list = DAL.projects(), active = list.filter((p) => p.status === "ACTIVE"), risky = active.filter((p) => p.schedule !== "ON TRACK"), tasks = DAL.tasks(), late = tasks.filter(isOverdue), ev = eventStatsFor(DAL.events());
    const permits = DAL.permits(), soon = permits.filter((p) => permitStatus(p) === "Hampir Tamat"), expired = permits.filter((p) => permitStatus(p) === "Tamat");
    const cards = [
      kpi("Projek Aktif", active.length, risky.length ? '<span class="txt-bad">▲ ' + risky.length + " berisiko</span>" : "Tiada projek berisiko", "projects"),
      kpi("Tugasan Lewat", late.length, "daripada " + tasks.filter((t) => !isTaskClosed(t)).length + " tugasan terbuka", "tasks"),
      kpi("Event Selesai", ev.pct + "%", ev.done + " daripada " + ev.base + " event layak", "programs"),
      kpi("Permit Hampir Tamat", soon.length, expired.length ? '<span class="txt-bad">▲ ' + expired.length + " sudah tamat</span>" : "Tiada permit tamat", "dbkl")
    ];
    if (DAL.finance()) { const bud = budget(); cards.push(kpi("Baki Belanjawan", compact(bud.left), bud.used + "% daripada " + compact(bud.budget) + " digunakan", "finance")); }
    return kpiRow(cards, cards.length === 4);
  }

  /* ========== Lima dashboard ========== */
  const companyLead = () => { const t = DAL.tasks(); return "Syarikat kini ada <b>" + DAL.projects().filter((p) => p.status === "ACTIVE").length + " projek aktif</b>, <b>" + t.filter(isOverdue).length + " tugasan lewat</b> dan <b>" + t.filter((x) => x.status === "PENDING REVIEW").length + " tugasan</b> menunggu semakan."; };
  function dashExecutive() {
    const admins = activeSuperAdmins(), inactive = D.users.filter((u) => u.status !== "Aktif").length, logs = DAL.audit().slice(0, 4);
    return banner(companyLead(), "Executive Overview") + companyKpis() +
      '<div class="grid">' + panelProjectOverview() + panelTaskOverview() + "</div>" +
      '<div class="grid">' + panelCalendar("c7", "Program & Event Calendar", "COMSTRA, SLU dan SLU Parlimen") + panelDbkl("c5", "DBKL Advertising") + "</div>" +
      financialOverview() +
      '<div class="grid">' + panelStaff("c6") + '<section class="panel c6">' + panelHead("Akses & Audit", admins.length + " Super Admin aktif · " + inactive + " akaun tidak aktif", routeLink("access", "Urus akses")) + timeline(logs.map((a) => ({ text: a.action + " · " + a.ref, meta: fmtDateTime(a.at) + " · " + a.actor }))) + "</section></div>";
  }
  function panelApprovals() {
    const req = D.projects.filter((p) => p.approval === "PENDING"), pay = F ? F.payments.filter((p) => p.status === "Menunggu Kelulusan") : [];
    return '<section class="panel c6">' + panelHead("Menunggu Kelulusan", req.length + " permohonan projek · " + pay.length + " bayaran", routeLink("projects", "Lihat projek")) +
      (req.length ? '<ul class="rows">' + req.map((p) => '<li class="risk-row"><div class="top">' + projectBtn(p) + badge(p.status) + '</div><div class="task-meta">Dimohon oleh ' + esc(p.requestedBy) + "</div></li>").join("") + "</ul>" : '<p class="muted small">Tiada permohonan projek menunggu.</p>') + "</section>";
  }
  function dashManagement() {
    return banner(companyLead(), "Management Overview") + companyKpis() +
      '<div class="grid">' + panelProjectOverview() + panelTaskOverview() + "</div>" +
      '<div class="grid">' + panelCalendar("c7", "Program & Event Calendar", "COMSTRA, SLU dan SLU Parlimen") + panelDbkl("c5", "DBKL Advertising") + "</div>" +
      financialOverview() + '<div class="grid">' + panelApprovals() + panelStaff("c6") + "</div>";
  }
  function panelDeadlines(cls) {
    const items = [];
    DAL.tasks().filter((t) => !isTaskClosed(t) && diffDays(t.due, TODAY) <= 7).forEach((t) => items.push({ date: t.due, html: '<button type="button" class="text-link small" data-action="open-task" data-id="' + t.id + '">' + esc(t.title) + "</button>", type: "Tugasan" }));
    DAL.projects().filter((p) => ["PLANNING", "ACTIVE", "ON HOLD"].includes(p.status) && diffDays(p.target, TODAY) <= 14).forEach((p) => items.push({ date: p.target, html: '<button type="button" class="text-link small" data-action="open-project" data-id="' + p.id + '">' + esc(p.name) + "</button>", type: "Sasaran projek" }));
    DAL.permits().filter((p) => permitStatus(p) !== "Aktif").forEach((p) => items.push({ date: p.expiry, html: '<strong class="small">Permit ' + p.id + "</strong>", type: "Permit " + permitStatus(p).toLowerCase() }));
    items.sort((a, b) => a.date.localeCompare(b.date));
    return '<section class="panel ' + cls + '">' + panelHead("Deadlines & Alerts", items.length + " perkara perlu perhatian") + (items.length ? '<ul class="rows">' + items.slice(0, 8).map((i) => '<li class="event-row"><span class="event-date">' + fmtDate(i.date) + "</span><div>" + i.html + '<div class="task-meta">' + esc(i.type) + "</div></div>" + (i.date < TODAY ? '<span class="txt-bad small">▲ Lewat</span>' : "<span></span>") + "</li>").join("") + "</ul>" : '<p class="muted small">Tiada perkara mendesak.</p>') + "</section>";
  }
  function dashPm() {
    const mine = DAL.projects().filter((p) => p.pm === me && p.status !== "ARCHIVED"), active = mine.filter((p) => p.status === "ACTIVE"), risky = active.filter((p) => p.schedule !== "ON TRACK");
    const open = DAL.myOpenTasks(), late = DAL.tasks().filter(isOverdue), review = DAL.tasks().filter(canApproveTask), coming = upcoming(99), permits = DAL.permits().filter((p) => permitStatus(p) !== "Aktif");
    return banner("Anda mengurus <b>" + active.length + " projek aktif</b>. <b>" + review.length + " tugasan</b> menunggu kelulusan anda dan <b>" + late.length + " tugasan</b> dalam projek anda lewat.", "Project Manager") +
      kpiRow([
        kpi("Projek Saya Aktif", active.length, risky.length ? '<span class="txt-bad">▲ ' + risky.length + " berisiko</span>" : "Tiada projek berisiko", "projects"),
        kpi("Tugasan Lewat", late.length, open.length + " tugasan saya terbuka", "tasks"),
        kpi("Program Akan Datang", coming.length, "Berkaitan projek anda", "programs"),
        kpi("Permit Perlu Tindakan", permits.length, "Ditugaskan kepada anda", "dbkl")
      ], true) +
      '<div class="grid"><section class="panel c7">' + panelHead("My Projects", mine.length + " projek", routeLink("projects", "Lihat semua")) + table([{ h: "Projek", r: projectBtn }, { h: "Status", r: (p) => badge(p.status) }, { h: "Jadual", r: (p) => badge(p.schedule) }, { h: "Kemajuan", r: (p) => progress(p.progress, projectTone(p)) }], mine) + "</section>" + panelMyTasks("c5") + "</div>" +
      '<div class="grid">' + panelCalendar("c7", "Programs", "Program berkaitan projek anda") + panelDeadlines("c5") + "</div>" +
      '<div class="grid">' + panelDbkl("c12", "DBKL Advertising Ditugaskan") + "</div>";
  }
  function panelNotifications(cls) {
    const list = DAL.notifications().slice(0, 5);
    return '<section class="panel ' + cls + '">' + panelHead("Notifications", DAL.notifications().filter((n) => !n.readBy.includes(me)).length + " belum dibaca", routeLink("notifications", "Semua")) + (list.length ? '<ul class="rows">' + list.map((n) => '<li><button type="button" class="text-link small" data-action="open-notif" data-id="' + esc(n.id) + '">' + esc(n.title) + '</button><div class="task-meta">' + esc(n.sub) + " · " + fmtDateTime(n.at) + "</div></li>").join("") + "</ul>" : '<p class="muted small">Tiada notifikasi.</p>') + "</section>";
  }
  function dashStaff() {
    const open = DAL.myOpenTasks(), pending = open.filter((t) => myAssign(t) === "PENDING ACCEPTANCE"), late = open.filter(isOverdue), programs = upcoming(99), wos = DAL.workOrders().filter((w) => w.status !== "Selesai");
    return banner("Anda ada <b>" + open.length + " tugasan terbuka</b>, <b>" + pending.length + " perlu diterima</b> dan <b>" + late.length + " lewat</b>.", "Staff") +
      kpiRow([kpi("Tugasan Terbuka", open.length, "Ditugaskan kepada anda", "tasks"), kpi("Perlu Diterima", pending.length, "Menunggu jawapan anda", "tasks"), kpi("Tugasan Lewat", late.length, "Melepasi tarikh akhir", "tasks"), kpi("Program Saya", programs.length, "Akan datang", "programs")], true) +
      '<div class="grid">' + panelMyTasks("c7", 6) + panelNotifications("c5") + "</div>" +
      '<div class="grid"><section class="panel c6">' + panelHead("My Programs", programs.length + " akan datang", routeLink("programs", "Kalendar")) + eventRows(programs.slice(0, 4), "Tiada program ditugaskan.") + "</section>" +
      '<section class="panel c6">' + panelHead("My DBKL Work", wos.length + " work order terbuka", routeLink("dbkl", "Buka")) + (wos.length ? '<ul class="rows">' + wos.map((w) => '<li class="event-row"><span class="event-date">' + w.id + '</span><div><strong class="small">' + esc(w.work) + '</strong><div class="task-meta">' + w.permit + " · " + fmtDate(w.due) + "</div></div>" + badge(w.status) + "</li>").join("") + "</ul>" : '<p class="muted small">Tiada kerja DBKL ditugaskan.</p>') + "</section></div>";
  }
  function dashViewer() {
    const s = DAL.summary();
    return banner("Ringkasan syarikat dalam mod <b>baca sahaja</b>. Butiran rekod tidak dipaparkan.", "Viewer · Baca sahaja") +
      kpiRow([kpi("Jumlah Projek", s.projects.total, "Tidak termasuk arkib"), kpi("Jumlah Tugasan", s.tasks.total, s.tasks.overdue + " lewat"), kpi("Program Akan Datang", s.programs.upcoming, "Daripada " + s.programs.total + " program"), kpi("Permit DBKL", s.dbkl.total, s.dbkl.soon + " hampir tamat · " + s.dbkl.expired + " tamat")], true) +
      '<div class="grid"><section class="panel c6">' + panelHead("Project Summary", s.projects.total + " projek") + barList(s.projects.byStatus, "Projek mengikut status") + "</section>" +
      '<section class="panel c6">' + panelHead("Task Summary", s.tasks.total + " tugasan") + barList(s.tasks.byStatus, "Tugasan mengikut status") + "</section></div>" +
      '<div class="grid"><section class="panel c6">' + panelHead("Program & Event Summary", "Event Selesai " + s.programs.ev.pct + "% (" + s.programs.ev.done + " daripada " + s.programs.ev.base + ")") + barList(s.programs.byType, "Program mengikut jenis") + "</section>" +
      '<section class="panel c6">' + panelHead("DBKL Operations Summary", s.dbkl.openWo + " work order terbuka") + barList(s.dbkl.byCategory, "Permit mengikut kategori") + "</section></div>";
  }
  /* P1-6: Ringkasan Operasi daripada data sebenar (dashboard.summary). Backend menapis ikut role:
   * VIEWER hanya menerima kiraan agregat (tiada Tetuan, No. Fail, lokasi). */
  function liveOpsSummary() {
    const head = '<div class="kpi-head"><h2>Ringkasan Operasi</h2>' + liveTag + "</div>";
    if (LD.err.ringkasan) return '<section class="live-summary">' + head + '<div class="panel"><div class="empty"><p>' + esc(LD.err.ringkasan) + '</p><button type="button" class="btn" data-action="live-reload" data-kind="ringkasan">Cuba lagi</button></div></div></section>';
    if (!LD.ringkasan) { liveLoad("ringkasan"); return '<section class="live-summary">' + head + '<div class="panel"><div class="empty" role="status"><p>Memuatkan ringkasan operasi…</p></div></div></section>'; }
    const r = LD.ringkasan, k = r.kategori || {};
    const aktif = r.jumlahProgram - (k.Batal || 0) - (k.Ditangguh || 0) - (k["Pertemuan Parlimen"] || 0);
    const tile = (label, val, sub, route) => '<article class="panel live-kpi">' + '<p class="small muted">' + esc(label) + '</p><p class="kpi-value">' + val + '</p><p class="small muted">' + esc(sub) + "</p>" + (route && canRoute(route) ? '<a class="text-link small" href="#' + route + '">Lihat</a>' : "") + "</article>";
    const j = r.ikutJenis || {};
    let html = '<section class="live-summary">' + head +
      '<div class="live-kpis">' +
        tile("Program direkod", r.jumlahProgram, "COMSTRA " + (j.COMSTRA || 0) + " · SLU " + (j.SLU || 0) + " · Parlimen " + (j["SLU PARLIMEN"] || 0), "programs") +
        tile("Event selesai", pct(k.Selesai || 0, aktif) + "%", (k.Selesai || 0) + " daripada " + aktif + " program aktif", "programs") +
        tile("Akan datang", k["Akan datang"] || 0, "Program bertarikh hari ini atau selepas", "programs") +
        tile("Perlu semak", k["Perlu semak"] || 0, "Tarikh lepas, event belum selesai", "programs") +
        tile("Order signboard aktif", r.orderAktif + " / " + r.orderJumlah, "Belum lengkap semua langkah", "dbkl") +
      "</div>";
    if (r.akanDatang) {
      const up = r.akanDatang.length ? '<ul class="live-list">' + r.akanDatang.map((p) => '<li><span class="tnum">' + fmtDate(p.tarikh) + "</span><span>" + esc(p.jenis) + " · " + esc(p.tetuan) + '</span><span class="muted small">' + esc(p.lokasi || "") + "</span></li>").join("") + "</ul>" : '<p class="muted small">Tiada program akan datang dalam rekod.</p>';
      const ord = r.orderTertunggak.length ? '<ul class="live-list">' + r.orderTertunggak.map((o) => '<li><span class="tnum">' + esc(o.id) + "</span><span>" + esc(o.tetuan) + " · Kaedah " + esc(o.kaedah) + "</span></li>").join("") + "</ul>" : '<p class="muted small">Tiada fail signboard aktif.</p>';
      html += '<div class="grid" style="margin-top:12px"><section class="panel c6">' + panelHead("Program Akan Datang", r.akanDatang.length + " terdekat", routeLink("programs", "Buka"), liveTag) + up + "</section>" +
        '<section class="panel c6">' + panelHead("Signboard Aktif", r.orderTertunggak.length + " fail", routeLink("dbkl", "Buka"), liveTagDev) + ord + "</section></div>";
    } else {
      html += note("Paparan ringkasan sahaja untuk role anda. Butiran rekod tidak dipaparkan.");
    }
    return html + "</section>";
  }
  /* ========== Dashboard Command Centre: komponen asas (peringkat 1, 01/12/2026) ==========
   * Fungsi paparan sahaja (pulang HTML, semua teks di-escape). Tiada panggilan API, tiada logik perniagaan baharu.
   * Data datang daripada pemanggil (API sedia ada). Navigasi KPI guna route + state.filters sedia ada. */
  const CC_NADA = ["aksen", "bad", "warn", "info", "good", "neutral"];
  const ccNada = (n) => "cc-nada-" + (CC_NADA.includes(n) ? n : "neutral");
  /** Kepala seksyen: tajuk + subtajuk (teks) + kanan (HTML dibina dengan btn/routeLink). */
  const ccSeksyen = (id, tajuk, sub, kanan) => '<div class="cc-seksyen-kepala"><div><h2 id="' + esc(id) + '">' + esc(tajuk) + "</h2>" + (sub ? '<p class="small">' + esc(sub) + "</p>" : "") + "</div>" + (kanan ? '<div class="cc-seksyen-kanan">' + kanan + "</div>" : "") + "</div>";
  /** Kad KPI. k = { label, nilai, sub, nada, route, penapis: { kunci: nilai } }. Boleh klik hanya jika canRoute(route). */
  function ccKpi(k) {
    const isi = '<span class="cc-kpi-label">' + esc(k.label) + '</span><span class="cc-kpi-nilai">' + esc(k.nilai == null ? "—" : String(k.nilai)) + "</span>" + (k.sub ? '<span class="cc-kpi-sub">' + esc(k.sub) + "</span>" : "");
    if (k.route && canRoute(k.route)) {
      const p = k.penapis || {}, kunci = Object.keys(p);
      return '<button type="button" class="cc-kpi ' + ccNada(k.nada) + '" data-action="cc-pergi" data-route="' + esc(k.route) + '" data-key="' + esc(kunci.join("|")) + '" data-val="' + esc(kunci.map((x) => p[x]).join("|")) + '" title="Lihat senarai">' + isi + '<span class="cc-kpi-pergi">' + icon("right") + "</span></button>";
    }
    return '<div class="cc-kpi ' + ccNada(k.nada) + '">' + isi + "</div>";
  }
  const ccKpiGrid = (senarai) => '<div class="cc-kpi-grid">' + senarai.join("") + "</div>";
  /** Satu amaran. a = { nada, tajuk, butiran, aksi (HTML butang sedia ada) }. */
  const ccAmaran = (a) => '<li class="cc-amaran ' + ccNada(a.nada) + '"><span class="cc-amaran-titik" aria-hidden="true"></span><div><div class="cc-amaran-tajuk">' + esc(a.tajuk) + "</div>" + (a.butiran ? '<div class="cc-amaran-butiran">' + esc(a.butiran) + "</div>" : "") + "</div>" + (a.aksi ? '<div class="cc-amaran-aksi">' + a.aksi + "</div>" : "") + "</li>";
  const ccSenaraiAmaran = (senarai, kosong) => (senarai.length ? '<ul class="cc-amaran-senarai">' + senarai.map(ccAmaran).join("") + "</ul>" : ccKosong(kosong));
  /** Kemajuan berperingkat. langkah = [{ label, siap }] daripada rekod sebenar sahaja (tiada peringkat rekaan). */
  function ccKemajuan(langkah) {
    const siap = langkah.filter((x) => x.siap).length;
    return '<ol class="cc-kemajuan" aria-label="' + siap + " daripada " + langkah.length + ' selesai">' + langkah.map((x) => '<li class="' + (x.siap ? "siap" : "") + '"><span class="cc-kemajuan-titik" aria-hidden="true"></span><span class="cc-kemajuan-label">' + esc(x.label) + "</span></li>").join("") + "</ol>";
  }
  /** Bar mendatar: bahagian = [{ nilai, nada }]; jumlah = asas 100%. */
  function ccBar(bahagian, jumlah, label) {
    const j = Math.max(1, jumlah || bahagian.reduce((s, b) => s + (b.nilai || 0), 0));
    return '<div class="cc-bar" role="img" aria-label="' + esc(label || "") + '">' + bahagian.filter((b) => b.nilai > 0).map((b) => '<span class="' + ccNada(b.nada) + '" style="width:' + Math.min(100, (b.nilai / j) * 100).toFixed(1) + '%"></span>').join("") + "</div>";
  }
  const ccKosong = (teks) => '<p class="cc-kosong">' + esc(teks || "Tiada rekod.") + "</p>";
  const ccRangka = (baris) => '<div class="cc-rangka" role="status" aria-label="Memuatkan…">' + "<span></span>".repeat(baris || 3) + "</div>";

  /* ---------- Peringkat 2 (01/12/2026): Quick Actions tambahan + 6 KPI eksekutif ----------
   * Data: API sedia ada sahaja (tasks.list, ops.programs.list, ops.signboard.list, projects.meta, dashboard.summary).
   * Kiraan sama dengan senarai destinasi (Projects "Aktif", Tasks "Lewat"/"Semakan Saya", DBKL "Aktif") supaya angka sepadan. */
  /** pjLoad() sedia ada hanya segar halaman Projects; tunggu di sini tanpa mengubah fungsi itu. */
  function ccPastikanPj() {
    if (PJ.meta !== null || PJ.busy) return;
    pjLoad();
    let n = 0; const ulang = () => { if (!PJ.busy) { if (currentRoute() === "dashboard") refresh(); return; } if (++n < 60) setTimeout(ulang, 400); };
    setTimeout(ulang, 400);
  }
  /** Butang tambahan (D3–D5 kekal dalam liveDashboard). Setiap satu guna tindakan sedia ada + kebenaran yang server pulangkan. */
  /** Kad Video SCE (16/12/2026, pemilik): dokumen kategori "Video" daripada docs.list. Semua role menonton; SA/MG menambah. */
  let ccVideoLama = null;
  function ccVideo() {
    if (!DK.list && !DK.err) dkLoad();
    const semua = DK.list || ccVideoLama; if (!semua || !dkKat().includes("Video")) return "";
    ccVideoLama = semua;
    const v = semua.filter((d) => d.kategori === "Video" && !d.tersembunyi).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)), urus = DK.bolehTambah && dkUrus(), HAD = 6; // susunan ikut masa ditambah
    if (!v.length && !urus) return "";
    const kad = (d) => '<button type="button" class="cc-video" data-action="dk-lihat" data-id="' + esc(d.doc_id) + '"><span class="cc-video-muka" aria-hidden="true"><i></i></span><span class="cc-video-tajuk">' + esc(d.tajuk) + "</span></button>";
    return '<section class="dash-cc cc-blok cc-seksyen" aria-labelledby="cc-video-t">' + ccSeksyen("cc-video-t", "Video SCE", "Klik untuk tonton.", (v.length > HAD ? ccPergiBtn("Lihat semua", "documents", { "dk.kat": "Video", "dk.q": "", "dk.ruj": "" }) : "") + (urus ? btn("+ Tambah video", "dk-video", "small") : "")) +
      (v.length ? '<div class="cc-video-grid">' + v.slice(0, HAD).map(kad).join("") + "</div>" : '<div class="cc-kad"><p class="small muted">Belum ada video. Muat naik video ke Google Drive, kemudian tambah pautannya di sini.</p></div>') + "</section>";
  }
  function ccQuickTambahan() {
    const q = [];
    if (PJ.bolehUrus && !PJ.tiada) q.push(btn("+ Projek Baharu", "pj-baru"));
    if (canRoute("dbkl")) q.push(btn("+ Fail Signboard", "sb-borang"));
    if (DK.bolehTambah) q.push(btn("+ Tambah Dokumen", "dk-tambah"));
    if (canRoute("quotation")) q.push('<a class="btn" href="#quotation">Buka Quotation</a>');
    return q;
  }
  function ccKpiEksekutif() {
    const me = LIVE_USER.emel, sMuat = (e) => (e ? "Gagal dimuatkan" : "Memuatkan…");
    if (!LD.ringkasan && !LD.err.ringkasan) liveLoad("ringkasan");
    const t = LD.tasks && LD.tasks.tasks, r = LD.ringkasan, o = LD.order;
    const buka = (x) => !["COMPLETED", "CANCELLED"].includes(x.status);
    const sasar = (x) => [x.primary_assignee].concat(String(x.team || "").split(",")).includes(me);
    const kad = [];
    // 1. Projek aktif: sama dengan Projects → Aktif (status bukan SELESAI / BATAL, termasuk projek manual & status PM)
    const pjSedia = LD.program && LD.order && PJ.meta !== null;
    const pa = pjSedia ? pjSemua().filter((p) => !["SELESAI", "BATAL"].includes(p.status)) : null;
    const nAsal = (a) => pa.filter((p) => p.asal === a).length;
    kad.push(ccKpi({ label: "Projek aktif", nilai: pa ? pa.length : null, nada: "aksen", route: "projects", penapis: { "pj.status": "Aktif", "pj.jenis": "Semua", "pj.q": "" },
      sub: pa ? "Program " + nAsal("program") + " · Signboard " + nAsal("order") + (nAsal("manual") ? " · Manual " + nAsal("manual") : "") : sMuat(LD.err.program || LD.err.order || PJ.err) }));
    // 2. Tugasan terbuka: sama dengan Tasks → Semua (skop role ditapis server)
    const tb = t ? t.filter(buka) : null;
    kad.push(ccKpi({ label: "Tugasan terbuka", nilai: tb ? tb.length : null, nada: "info", route: "tasks", penapis: { "lt.view": "Semua", "lt.q": "" },
      sub: tb ? "Untuk anda: " + tb.filter(sasar).length : sMuat(LD.err.tasks) }));
    // 3. Tugasan lewat: ltOverdue sedia ada (tarikh akhir kosong tidak dikira)
    const lw = t ? t.filter(ltOverdue) : null;
    const lama = lw && lw.length ? Math.max.apply(null, lw.map((x) => diffDays(TODAY, x.due_date))) : 0;
    kad.push(ccKpi({ label: "Tugasan lewat", nilai: lw ? lw.length : null, nada: lw ? (lw.length ? "bad" : "good") : "neutral", route: "tasks", penapis: { "lt.view": "Lewat", "lt.q": "" },
      sub: lw ? (lw.length ? "Paling lama " + lama + " hari" : "Tiada tugasan lewat") : sMuat(LD.err.tasks) }));
    // 4. Menunggu semakan anda: sama dengan Tasks → Semakan Saya
    const sm = t ? t.filter((x) => x.reviewer === me && x.status === "PENDING_REVIEW") : null;
    kad.push(ccKpi({ label: "Semakan anda", nilai: sm ? sm.length : null, nada: sm && sm.length ? "warn" : "neutral", route: "tasks", penapis: { "lt.view": "Semakan Saya", "lt.q": "" },
      sub: sm ? "Semua menunggu semakan: " + t.filter((x) => x.status === "PENDING_REVIEW").length : sMuat(LD.err.tasks) }));
    // 5. Event selesai: formula sama dengan Ringkasan Operasi (tolak Batal, Ditangguh, Pertemuan Parlimen)
    let ev = null, evSub = sMuat(LD.err.ringkasan);
    if (r) { const k = r.kategori || {}, aktif = r.jumlahProgram - (k.Batal || 0) - (k.Ditangguh || 0) - (k["Pertemuan Parlimen"] || 0); ev = pct(k.Selesai || 0, aktif) + "%"; evSub = (k.Selesai || 0) + " daripada " + aktif + " program aktif"; }
    kad.push(ccKpi({ label: "Event selesai", nilai: ev, nada: "good", route: "programs", sub: evSub }));
    // 6. Signboard aktif: sama dengan DBKL → Aktif (fail DEV, status bukan SELESAI)
    const sa = o ? o.filter((x) => x.status !== "SELESAI") : null;
    kad.push(ccKpi({ label: "Signboard aktif", nilai: sa ? sa.length : null, nada: "aksen", route: "dbkl", penapis: { "sb.st": "Aktif", "sb.q": "" },
      sub: sa ? "3A " + sa.filter((x) => x.kaedah === "3A").length + " · 3B " + sa.filter((x) => x.kaedah === "3B").length + " · daripada " + o.length + " fail" : sMuat(LD.err.order) }));
    return '<section class="dash-cc cc-blok" aria-labelledby="cc-kpi-tajuk">' + ccSeksyen("cc-kpi-tajuk", "Petunjuk Utama", "Data sebenar. Klik kad untuk buka senarai.") + ccKpiGrid(kad) + "</section>";
  }

  /* ---------- Peringkat 4 (01/12/2026): E Pemantauan Operasi (menggantikan liveOpsSummary di Dashboard; fungsi itu kekal) ----------
   * D12: 5 angka dashboard.summary (VIEWER: semua 5; role lain: Event selesai & Signboard aktif sudah dalam KPI B, jadi tidak diulang).
   * D13 / D14: senarai Program Akan Datang dan Signboard Aktif (markup sama). D15: Cuba lagi. D16: nota VIEWER.
   * Kelengkapan signboard (K1): kiraan sebenar Gambar / Laman Web / Akhbar daripada ops.signboard.list, bukan aliran rekaan. */
  function ccOperasi(viewer) {
    const kepala = (kanan) => ccSeksyen("cc-ops-tajuk", "Pemantauan Operasi", "Program & Event dan Fail Signboard Kaedah 3A / 3B.", kanan);
    const buka = (isi) => '<section class="dash-cc cc-blok" aria-labelledby="cc-ops-tajuk">' + isi + "</section>";
    if (LD.err.ringkasan) return buka(kepala(liveTag) + '<div class="cc-kad"><div class="empty"><p>' + esc(LD.err.ringkasan) + '</p><button type="button" class="btn" data-action="live-reload" data-kind="ringkasan">Cuba lagi</button></div></div>');
    if (!LD.ringkasan) { liveLoad("ringkasan"); return buka(kepala(liveTag) + '<div class="cc-grid-ops"><div class="cc-kad">' + ccRangka(4) + '</div><div class="cc-kad">' + ccRangka(4) + "</div></div>"); }
    const r = LD.ringkasan, k = r.kategori || {}, j = r.ikutJenis || {};
    const aktif = r.jumlahProgram - (k.Batal || 0) - (k.Ditangguh || 0) - (k["Pertemuan Parlimen"] || 0);
    const prg = (kat) => ({ "programs.type": "Semua", "live.kat": kat, "live.q": "" });
    // Kad 1: Program & Event
    const s1 = [ccKpi({ label: "Program direkod", nilai: r.jumlahProgram, sub: "COMSTRA " + (j.COMSTRA || 0) + " · SLU " + (j.SLU || 0) + " · Parlimen " + (j["SLU PARLIMEN"] || 0), nada: "aksen", route: "programs", penapis: prg("Semua") })];
    if (viewer) s1.push(ccKpi({ label: "Event selesai", nilai: pct(k.Selesai || 0, aktif) + "%", sub: (k.Selesai || 0) + " daripada " + aktif + " program aktif", nada: "good", route: "programs", penapis: prg("Selesai") }));
    s1.push(ccKpi({ label: "Akan datang", nilai: k["Akan datang"] || 0, sub: "Program bertarikh hari ini atau selepas", nada: "info", route: "programs", penapis: prg("Akan datang") }));
    s1.push(ccKpi({ label: "Perlu semak", nilai: k["Perlu semak"] || 0, sub: "Tarikh lepas, event belum selesai", nada: (k["Perlu semak"] || 0) ? "warn" : "neutral", route: "programs", penapis: prg("Perlu semak") }));
    const lain = r.jumlahProgram - (k.Selesai || 0) - (k["Akan datang"] || 0) - (k["Perlu semak"] || 0);
    const leg = [["Selesai", k.Selesai || 0, "good"], ["Akan datang", k["Akan datang"] || 0, "info"], ["Perlu semak", k["Perlu semak"] || 0, "warn"], ["Lain-lain", lain, "neutral"]];
    const pecahan = ccBar(leg.map(([, n, nd]) => ({ nilai: n, nada: nd })), r.jumlahProgram, "Program mengikut kategori") +
      '<ul class="cc-legenda">' + leg.map(([l, n, nd]) => '<li class="' + ccNada(nd) + '"><span class="cc-legenda-titik" aria-hidden="true"></span><span>' + esc(l) + '</span><b class="tnum">' + n + "</b></li>").join("") + "</ul>";
    const up = r.akanDatang ? (r.akanDatang.length ? '<ul class="live-list">' + r.akanDatang.map((p) => '<li><span class="tnum">' + fmtDate(p.tarikh) + "</span><span>" + esc(p.jenis) + " · " + esc(p.tetuan) + '</span><span class="muted small">' + esc(p.lokasi || "") + "</span></li>").join("") + "</ul>" : '<p class="muted small">Tiada program akan datang dalam rekod.</p>') : "";
    const kad1 = '<div class="cc-kad">' + ccKadKepala("Program & Event", "Comstra, SLU dan SLU Parlimen", routeLink("programs", "Buka")) + '<div class="cc-mini-grid cc-mini-' + s1.length + '">' + s1.join("") + "</div>" +
      '<div class="cc-ops-blok">' + pecahan + "</div>" + (r.akanDatang ? '<div class="cc-ops-blok">' + ccKadKepala("Program Akan Datang", r.akanDatang.length + " terdekat", liveTag) + up + "</div>" : "") + "</div>";
    // Kad 2: Signboard 3A / 3B
    const ord = viewer ? null : LD.order, sa = ord ? ord.filter((o) => o.status !== "SELESAI") : null;
    const sb = (penapis) => Object.assign({ "sb.q": "" }, penapis);
    const s2 = [];
    if (viewer || !sa) s2.push(ccKpi({ label: "Fail signboard aktif", nilai: r.orderAktif + " / " + r.orderJumlah, sub: "Status belum Selesai", nada: "aksen", route: "dbkl", penapis: sb({ "sb.st": "Aktif" }) }));
    if (sa) {
      // Tiada penapis Kaedah di DBKL; kad tidak boleh diklik supaya angka tidak bercanggah dengan senarai
      s2.push(ccKpi({ label: "Kaedah 3A aktif", nilai: sa.filter((o) => o.kaedah === "3A").length, sub: "Signboard + akhbar", nada: "aksen" }));
      s2.push(ccKpi({ label: "Kaedah 3B aktif", nilai: sa.filter((o) => o.kaedah === "3B").length, sub: "Signboard sahaja", nada: "aksen" }));
      const bl = ord.filter(ccSbBelumLengkap).length;
      s2.push(ccKpi({ label: "Belum lengkap", nilai: bl, sub: "Gambar, surat, deraf atau akhbar", nada: bl ? "warn" : "good", route: "dbkl", penapis: sb({ "sb.st": "Belum lengkap" }) }));
    }
    let lengkap = "";
    if (sa && sa.length) {
      const baris = (label, ada, asas) => '<li><span>' + esc(label) + '</span><span class="tnum small">' + ada + " daripada " + asas + " fail</span>" + ccBar([{ nilai: ada, nada: ada === asas ? "good" : "aksen" }], asas, label + ": " + ada + " daripada " + asas) + "</li>";
      lengkap = '<div class="cc-ops-blok">' + ccKadKepala("Kelengkapan fail aktif", "Bilangan fail yang sudah ada bahan") + '<ul class="cc-lengkap">' +
        SB_BAHAN.map((b) => { const perlu = sa.filter((o) => sbBahan(o).some((x) => x.k === b.k)); return perlu.length ? baris(b.nama, perlu.filter((o) => o.lengkap[b.k] > 0).length, perlu.length) : ""; }).join("") + "</ul></div>";
    }
    const ordList = r.orderTertunggak ? (r.orderTertunggak.length ? '<ul class="live-list">' + r.orderTertunggak.map((o) => '<li><span class="tnum">' + esc(o.id) + "</span><span>" + esc(o.tetuan) + " · Kaedah " + esc(o.kaedah) + "</span></li>").join("") + "</ul>" : '<p class="muted small">Tiada fail signboard aktif.</p>') : "";
    const kad2 = '<div class="cc-kad">' + ccKadKepala("Signboard Kaedah 3A / 3B", "Fail signboard dalam SCE CENTRAL", routeLink("dbkl", "Buka")) + '<div class="cc-mini-grid cc-mini-' + s2.length + '">' + s2.join("") + "</div>" + lengkap +
      (r.orderTertunggak ? '<div class="cc-ops-blok">' + ccKadKepala("Signboard Aktif", r.orderTertunggak.length + " fail", liveTagDev) + ordList + "</div>" : "") + "</div>";
    return buka(kepala(liveTag) + '<div class="cc-grid-ops">' + kad1 + kad2 + "</div>" + (r.akanDatang ? "" : note("Paparan ringkasan sahaja untuk role anda. Butiran rekod tidak dipaparkan.")));
  }

  /* ---------- Peringkat 5 (01/12/2026): F Team & Workload (SA / MG / PM sahaja) ----------
   * Data: tasks.list sedia ada (sudah ditapis server ikut role) + senarai `pengguna` yang server pulangkan kepada pemberi tugas.
   * SA / MG: semua pengguna aktif (bukan VIEWER). PM: dirinya + STAFF (skop BO-03). STAFF / VIEWER: tidak dipapar.
   * "Selesai 30 hari" = status COMPLETED dan updated_at dalam 30 hari (tiada lajur tarikh selesai berasingan). */
  /* ---------- Peringkat 6 (01/12/2026): G Aktiviti Terkini, versi tanpa backend (K3) ----------
   * Sumber: docs.list (dokumen ditambah / dikemas kini, oleh siapa) + tasks.list (updated_at + status semasa), kedua-duanya sudah ditapis server.
   * Tiada sejarah "dari → ke" atau nama pengubah tugasan: itu memerlukan API dashboard.aktiviti (Approval Gate K3, belum diluluskan).
   * STAFF: aktiviti tugasan sahaja (seksyen 4 audit). VIEWER: tidak dipapar. */
  const ccMasa = (iso) => {
    const t = new Date(iso); if (!iso || isNaN(t)) return "—";
    const jam = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0");
    const hari = String(t.getDate()).padStart(2, "0") + "/" + String(t.getMonth() + 1).padStart(2, "0") + "/" + t.getFullYear();
    return (isoKeHbt(TODAY) === hari ? "Hari ini" : hari) + ", " + jam;
  };
  function ccAktiviti() {
    const staf = LIVE_USER.role === "STAFF", d = LD.tasks;
    if (!staf && !DK.list && !DK.err) dkLoad();
    if (!f("cc.akt") || staf) state.filters["cc.akt"] = staf ? "Tugasan" : f("cc.akt") || "Semua";
    const jn = f("cc.akt"), item = [];
    if (d && jn !== "Dokumen") (d.tasks || []).forEach((x) => { if (x.updated_at) item.push({ masa: x.updated_at, jenis: "tugasan", nada: x.status === "COMPLETED" ? "good" : x.status === "CANCELLED" ? "neutral" : ltOverdue(x) ? "bad" : "info",
      tajuk: '<button type="button" class="text-link" data-action="lt-notif" data-id="' + esc(x.task_id) + '">' + esc(x.task_id + " · " + x.title) + "</button>",
      butiran: '<span class="cc-akt-label">Tugasan dikemas kini</span> · ' + ltBadge(x) + " · " + esc((x.nama && x.nama.primary) || x.primary_assignee || "") }); });
    if (!staf && DK.list && jn !== "Tugasan") DK.list.filter((x) => !x.tersembunyi).forEach((x) => {
      const m = x.updated_at || x.created_at, baru = !x.updated_at || Math.abs(Date.parse(x.updated_at) - Date.parse(x.created_at)) < 120000;
      if (m) item.push({ masa: m, jenis: "dokumen", nada: "aksen",
        tajuk: '<button type="button" class="text-link" data-action="dk-lihat" data-id="' + esc(x.doc_id) + '">' + esc(x.tajuk) + "</button>",
        butiran: '<span class="cc-akt-label">' + (baru ? "Dokumen ditambah" : "Dokumen dikemas kini") + "</span> · <span>" + esc(x.kategori || "") + "</span>" + (x.oleh ? " · <span>" + esc(namaPapar(x.oleh)) + "</span>" : "") });
    });
    item.sort((a, b) => (Date.parse(b.masa) || 0) - (Date.parse(a.masa) || 0));
    const sedia = d && (staf || DK.list || DK.err);
    const isi = !sedia ? ccRangka(5) : item.length ? '<ol class="cc-akt">' + item.slice(0, 15).map((x) => '<li class="' + ccNada(x.nada) + '"><span class="cc-akt-masa tnum">' + esc(ccMasa(x.masa)) + '</span><span class="cc-akt-titik" aria-hidden="true"></span><div class="cc-akt-isi"><div class="cc-akt-tajuk">' + x.tajuk + '</div><div class="cc-akt-butiran small">' + x.butiran + "</div></div></li>").join("") + "</ol>" : ccKosong("Tiada aktiviti untuk dipapar.");
    const kanan = (staf ? "" : chips("cc.akt", ["Semua", "Tugasan", "Dokumen"])) + liveTagDev;
    return '<section class="dash-cc cc-blok" aria-labelledby="cc-akt-tajuk">' + ccSeksyen("cc-akt-tajuk", "Aktiviti Terkini", staf ? "15 terkini daripada tugasan anda" : "15 terkini daripada tugasan dan dokumen yang anda boleh lihat", kanan) +
      '<div class="cc-kad">' + isi + (DK.err && !staf && jn !== "Tugasan" ? '<p class="small muted">' + esc(DK.err) + "</p>" : "") + "</div></section>";
  }

  /** Avatar ahli: gambar profil daripada staff.list (ST.list, sudah dimuat semasa app bermula) jika ada; klik = profil staf sedia ada (st-profil). */
  function ccAvatar(p) {
    const s = (ST.list || []).find((x) => x.emel === p.emel), ada = !!(s && s.foto);
    return '<button type="button" class="avatar avatar-btn' + (ada ? " ada-foto" : "") + '" data-action="st-profil" data-emel="' + esc(p.emel) + '" title="Lihat profil" aria-label="Lihat profil ' + esc(namaPapar(p.nama || p.emel)) + '">' + stFotoHtml(s || p, "avatar-foto") + "</button>";
  }
  function ccPasukan() {
    const u = LIVE_USER, d = LD.tasks;
    if (!["SUPER_ADMIN", "MANAGEMENT", "PROJECT_MANAGER"].includes(u.role)) return "";
    const kepala = (sub) => ccSeksyen("cc-pasukan-tajuk", "Pasukan & Beban Kerja", sub, routeLink("tasks", "Buka Tasks") + liveTagDev);
    const buka = (isi) => '<section class="dash-cc cc-blok" aria-labelledby="cc-pasukan-tajuk">' + isi + "</section>";
    if (LD.err.tasks) return buka(kepala("") + '<div class="cc-kad"><div class="empty"><p>' + esc(LD.err.tasks) + '</p><button type="button" class="btn" data-action="live-reload" data-kind="tasks">Cuba lagi</button></div></div>');
    if (!d) return buka(kepala("") + '<div class="cc-kad">' + ccRangka(4) + "</div>");
    const t = d.tasks || [], had = new Date(Date.parse(TODAY + "T00:00:00Z") - 30 * 864e5).toISOString().slice(0, 10);
    const ahli = (d.pengguna || []).filter((p) => u.role !== "PROJECT_MANAGER" || p.emel === u.emel || p.role === "STAFF");
    const sasar = (x, e) => [x.primary_assignee].concat(String(x.team || "").split(",").map((s) => s.trim())).includes(e);
    const baris = ahli.map((p) => {
      const milik = t.filter((x) => sasar(x, p.emel));
      const terbuka = milik.filter((x) => !["COMPLETED", "CANCELLED"].includes(x.status));
      return { p, terbuka: terbuka.length, lewat: terbuka.filter(ltOverdue).length, terima: terbuka.filter((x) => x.acceptance === "PENDING" && x.primary_assignee === p.emel).length,
        selesai: milik.filter((x) => x.status === "COMPLETED" && String(x.updated_at || "").slice(0, 10) >= had).length };
    }).sort((a, b) => b.terbuka - a.terbuka || b.lewat - a.lewat || String(a.p.nama).localeCompare(String(b.p.nama)));
    const maks = Math.max(1, ...baris.map((b) => b.terbuka));
    const sub = (u.role === "PROJECT_MANAGER" ? "Anda dan staf. " : "") + baris.length + " orang · ikut tugasan yang anda boleh lihat";
    if (!baris.length) return buka(kepala(sub) + '<div class="cc-kad">' + ccKosong("Tiada ahli pasukan untuk dipapar.") + "</div>");
    const sel = (n, nada, label) => '<span class="cc-pasukan-n' + (n && nada ? " " + ccNada(nada) : "") + '" title="' + esc(label) + '"><b class="tnum">' + n + '</b><span class="small">' + esc(label) + "</span></span>";
    const isi = '<ul class="cc-pasukan">' + baris.map((b) => '<li><div class="cc-pasukan-nama">' + ccAvatar(b.p) + "<div><strong>" + esc(namaPapar(b.p.nama || b.p.emel)) + (b.p.emel === u.emel ? ' <span class="badge info">Anda</span>' : "") + '</strong><span class="small">' + esc(LIVE.roleLabel(b.p.role)) + "</span></div></div>" +
      '<div class="cc-pasukan-bar">' + ccBar([{ nilai: b.lewat, nada: "bad" }, { nilai: b.terbuka - b.lewat, nada: "aksen" }], maks, b.terbuka + " tugasan terbuka, " + b.lewat + " lewat") + "</div>" +
      '<div class="cc-pasukan-angka">' + sel(b.terbuka, "", "Terbuka") + sel(b.lewat, "bad", "Lewat") + sel(b.terima, "warn", "Perlu diterima") + sel(b.selesai, "good", "Selesai 30 hari") + "</div></li>").join("") + "</ul>";
    return buka(kepala(sub) + '<div class="cc-kad">' + isi + "</div>");
  }

  /* ---------- Peringkat 3 (01/12/2026): C Priority Attention Centre + D Project Portfolio ----------
   * Amaran disusun ikut keutamaan audit (seksyen 3C). Setiap "Lihat senarai" membuka penapis sedia ada yang kiraannya sama. */
  const ccKadKepala = (tajuk, sub, kanan) => '<div class="cc-kad-kepala"><div><h3>' + esc(tajuk) + "</h3>" + (sub ? '<p class="small">' + esc(sub) + "</p>" : "") + "</div>" + (kanan ? '<div class="cc-seksyen-kanan">' + kanan + "</div>" : "") + "</div>";
  const ccPergiBtn = (label, route, penapis) => {
    if (!canRoute(route)) return "";
    const k = Object.keys(penapis);
    return '<button type="button" class="btn small" data-action="cc-pergi" data-route="' + esc(route) + '" data-key="' + esc(k.join("|")) + '" data-val="' + esc(k.map((x) => penapis[x]).join("|")) + '">' + esc(label) + "</button>";
  };
  const ccBila = (iso) => { const n = diffDays(iso, TODAY); return (n === 0 ? "Hari ini" : n === 1 ? "Esok" : "Dalam " + n + " hari") + " · " + isoKeHbt(iso); };
  const ccSbBelumLengkap = (o) => sbKurang(o); // sama dengan DBKL → Belum lengkap
  function ccAmaranSenarai() {
    const staf = LIVE_USER.role === "STAFF", t = (LD.tasks && LD.tasks.tasks) || [], out = [];
    // 1. Tugasan lewat, paling lama dahulu (skop role ditapis server)
    const lw = t.filter(ltOverdue).sort((a, b) => a.due_date.localeCompare(b.due_date));
    lw.slice(0, 3).forEach((x) => out.push({ nada: "bad", tajuk: x.task_id + " · " + x.title, butiran: "Lewat " + diffDays(TODAY, x.due_date) + " hari · " + ((x.nama && x.nama.primary) || x.primary_assignee || ""), aksi: btn("Buka", "lt-notif", "small", ' data-id="' + esc(x.task_id) + '"') }));
    if (lw.length > 3) out.push({ nada: "bad", tajuk: "+" + (lw.length - 3) + " lagi tugasan lewat", aksi: ccPergiBtn("Lihat senarai", "tasks", { "lt.view": "Lewat", "lt.q": "" }) });
    if (staf) return out; // STAFF: tugasan sahaja (seksyen 4 audit)
    const prg = LD.program || [], ord = LD.order || [];
    // 2. Program perlu semak (kategori sedia ada daripada backend)
    const ps = prg.filter((p) => p.kategori === "Perlu semak").length;
    if (ps) out.push({ nada: "warn", tajuk: ps + " program perlu semak", butiran: "Tarikh lepas, event belum selesai", aksi: ccPergiBtn("Lihat senarai", "programs", { "programs.type": "Semua", "live.kat": "Perlu semak", "live.q": "" }) });
    // 3. Laporan belum ada: event selesai, tahap Report belum, tiada dokumen Laporan
    if (LD.program && LD.order && DK.list && PJ.meta !== null) {
      const lp = pjSemua().filter((p) => p.asal === "program" && p.status !== "BATAL" && p.tahapEff.event === "siap" && p.tahapEff.report === "belum" && !pjAdaDok(p, "Laporan")).sort((a, b) => (b.tarikh || "").localeCompare(a.tarikh || ""));
      lp.slice(0, 2).forEach((p) => out.push({ nada: "warn", tajuk: "Laporan belum ada: " + p.nama, butiran: (PJ_JENIS[p.jenis] || p.jenis) + " · Event " + (isoKeHbt(p.tarikh) || "—"), aksi: (DK.bolehTambah ? btn("+ Laporan", "pj-laporan", "small", ' data-ref="' + esc(p.ref) + '"') : "") + btn("Buka", "pj-buka", "small", ' data-ref="' + esc(p.ref) + '"') }));
      if (lp.length > 2) out.push({ nada: "warn", tajuk: "+" + (lp.length - 2) + " lagi program tanpa laporan", butiran: "Event selesai, Report belum ditanda" });
    }
    // 4. Fail signboard belum lengkap
    const bl = ord.filter(ccSbBelumLengkap).length;
    if (bl) out.push({ nada: "warn", tajuk: bl + " fail signboard belum lengkap", butiran: "Ada gambar, surat, deraf atau akhbar yang belum dimuat naik", aksi: ccPergiBtn("Lihat senarai", "dbkl", { "sb.st": "Belum lengkap", "sb.q": "" }) });
    // 5. Program / pemasangan dalam 7 hari
    const dekat = [];
    prg.forEach((p) => { const d = pjTarikhIso(p.tarikh); if (d && d >= TODAY && diffDays(d, TODAY) <= 7 && !["Batal", "Ditangguh"].includes(p.kategori)) dekat.push({ d, tajuk: (PJ_JENIS[p.jenis] || p.jenis) + ": " + p.tetuan, butiran: p.lokasi || "" }); });
    ord.forEach((o) => { const d = pjTarikhIso(o.tarikhPasang); if (o.status !== "SELESAI" && d && d >= TODAY && diffDays(d, TODAY) <= 7) dekat.push({ d, tajuk: "Pemasangan signboard: " + (o.tetuan || o.id), butiran: o.id + " · Kaedah " + o.kaedah }); });
    dekat.sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3).forEach((x) => out.push({ nada: "info", tajuk: x.tajuk, butiran: ccBila(x.d) + (x.butiran ? " · " + x.butiran : "") }));
    return out;
  }
  /** C: amaran (kiri) + Tugasan Saya D6–D7 (kanan, isi sama seperti sebelum). */
  function ccPerhatian(tugasanIsi, nTugasan) {
    const a = LD.tasks ? ccAmaranSenarai() : null;
    const kiri = '<div class="cc-kad">' + ccKadKepala("Amaran", a ? a.length + " perkara" : "") + (a ? ccSenaraiAmaran(a, "Tiada perkara mendesak sekarang.") : ccRangka(3)) + "</div>";
    const kanan = '<div class="cc-kad cc-kad-fokus">' + ccKadKepala("Tugasan Saya", nTugasan + " perlu perhatian", routeLink("tasks", "Semua") + liveTagDev) + tugasanIsi + "</div>";
    return '<section class="dash-cc cc-blok" aria-labelledby="cc-perhatian-tajuk">' + ccSeksyen("cc-perhatian-tajuk", "Perlu Perhatian", "Disusun ikut keutamaan: lewat, semakan, laporan, kelengkapan, 7 hari akan datang.") + '<div class="cc-grid-2">' + kiri + kanan + "</div></section>";
  }
  /** D: Portfolio projek (D8–D11). Kemajuan daripada rekod sebenar sahaja: tahap program, kelengkapan signboard, tugasan projek manual. */
  function ccPortfolio() {
    if (!LD.program && !LD.err.program) liveLoad("program");
    if (!LD.order && !LD.err.order) liveLoad("order");
    if (!DK.list && !DK.err) dkLoad();
    if (!f("cc.pj.jenis")) state.filters["cc.pj.jenis"] = "Semua";
    if (!f("cc.pj.status")) state.filters["cc.pj.status"] = "Aktif";
    const sedia = LD.program && LD.order && DK.list, jn = f("cc.pj.jenis"), st = f("cc.pj.status");
    const padan = (p) => (jn === "Semua" || (jn === "Comstra" && p.jenis === "COMSTRA") || (jn === "SLU" && /^SLU/.test(p.jenis)) || (jn === "Signboard" && p.asal === "order") || (jn === "Lain-lain" && p.asal === "manual")) &&
      (st === "Semua" || (st === "Aktif" ? !["SELESAI", "BATAL"].includes(p.status) : p.status === "SELESAI"));
    const list = sedia ? pjSemua().filter(padan).sort((a, b) => (b.tarikh || "").localeCompare(a.tarikh || "")) : [];
    const kad = (p) => {
      let kemajuan = "";
      if (p.asal === "program") kemajuan = ccKemajuan([["event", "Event"], ["report", "Report"], ["submission", "Submission"]].filter(([t]) => p.tahapEff[t] !== "na").map(([t, n]) => ({ label: n, siap: p.tahapEff[t] === "siap" })));
      else if (p.asal === "order" && p.src.lengkap) { const sb = sbBahan(p.src), ada = sb.filter((x) => x.ada).length, t = ada + " daripada " + sb.length + " bahan lengkap"; kemajuan = ccBar([{ nilai: ada, nada: ada === sb.length ? "good" : "aksen" }], sb.length, t) + '<p class="small cc-pj-meta">' + t + "</p>"; }
      else if (p.asal === "manual") { const ak = p.tugasan.filter((x) => x.status !== "CANCELLED"), sp = ak.filter((x) => x.status === "COMPLETED").length; kemajuan = ak.length ? ccBar([{ nilai: sp, nada: "aksen" }], ak.length, sp + " daripada " + ak.length + " tugasan selesai") + '<p class="small cc-pj-meta">' + sp + " daripada " + ak.length + " tugasan selesai</p>" : '<p class="small cc-pj-meta">Belum ada tugasan</p>'; }
      const butang = p.asal === "program" ? pjButangDok(p) : "";
      return '<li class="cc-pj"><div class="cc-pj-kepala"><button type="button" class="text-link pj-nama" data-action="pj-buka" data-ref="' + esc(p.ref) + '">' + esc(p.nama) + "</button>" + pjBadge(p.status) + "</div>" +
        '<p class="small cc-pj-meta">' + esc([PJ_JENIS[p.jenis] || p.jenis, p.rujukan || (p.asal === "program" ? "Tiada No. Fail" : p.ref)].join(" · ")) + "</p>" +
        '<p class="small cc-pj-meta">' + esc([isoKeHbt(p.tarikh) || "Tarikh belum tetap", p.nota || "", "PM: " + (p.pm ? namaPapar(p.pm) : "—")].filter(Boolean).join(" · ")) + "</p>" +
        '<div class="cc-pj-kemajuan">' + kemajuan + "</div>" +
        (p.asal === "program" ? '<span class="pj-tanda-baris">' + pjTandaDok(p, "Laporan", "Laporan") + pjTandaDok(p, "Surat Jemputan", "Surat jemputan") + "</span>" : "") +
        (butang ? '<div class="cc-pj-butang">' + butang + "</div>" : "") + "</li>";
    };
    const isi = !sedia ? (LD.err.program || LD.err.order || DK.err ? '<p class="muted small">' + esc(LD.err.program || LD.err.order || DK.err) + "</p>" : ccRangka(4))
      : list.length ? '<ul class="cc-pj-grid">' + list.slice(0, 6).map(kad).join("") + "</ul>" : ccKosong("Tiada projek dalam penapis ini.");
    return '<section class="dash-cc cc-blok" aria-labelledby="cc-pj-tajuk">' + ccSeksyen("cc-pj-tajuk", "Portfolio Projek", sedia ? list.length + " projek" + (list.length > 6 ? ", 6 terkini dipapar" : "") : "", routeLink("projects", "Semua projek") + liveTag) +
      '<div class="toolbar cc-pj-toolbar">' + chips("cc.pj.jenis", ["Semua", "Comstra", "SLU", "Signboard", "Lain-lain"]) + '<span class="chips-sep" aria-hidden="true"></span>' + chips("cc.pj.status", ["Aktif", "Selesai", "Semua"]) + "</div>" + isi + "</section>";
  }

  /* UAT: dashboard mod LIVE hanya data sebenar (tiada persona atau panel contoh). */
  function liveDashboard() {
    const hour = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date());
    const greet = hour < 12 ? "Selamat Pagi" : hour < 14 ? "Selamat Tengah Hari" : hour < 19 ? "Selamat Petang" : "Selamat Malam";
    const dayName = DAYS[new Date(TODAY + "T00:00:00Z").getUTCDay()];
    const u = LIVE_USER, viewer = u.role === "VIEWER", me = u.emel;
    let lead = "Ringkasan operasi syarikat di bawah.", tugasanPanel = "", quick = [];
    if (!viewer) {
      if (!LD.tasks && !LD.err.tasks) liveLoad("tasks");
      const t = (LD.tasks && LD.tasks.tasks) || [];
      const buka = (x) => !["COMPLETED", "CANCELLED"].includes(x.status);
      const saya = t.filter((x) => buka(x) && [x.primary_assignee].concat(String(x.team || "").split(",")).includes(me));
      const terima = saya.filter((x) => x.acceptance === "PENDING" && x.primary_assignee === me);
      const lewat = saya.filter(ltOverdue);
      const semak = t.filter((x) => x.reviewer === me && x.status === "PENDING_REVIEW");
      lead = !LD.tasks ? "Memuatkan tugasan anda…" : "Anda ada <b>" + saya.length + " tugasan terbuka</b>, <b>" + terima.length + " perlu diterima</b>, <b>" + lewat.length + " lewat</b>" + (semak.length ? " dan <b>" + semak.length + " menunggu semakan anda</b>" : "") + ".";
      if (LD.tasks && LD.tasks.bolehCipta) quick.push(btn("+ Tugasan Baharu", "lt-new", "primary"));
      quick.push('<a class="btn" href="#tasks">Buka Tasks</a>');
      const senarai = semak.concat(saya.filter((x) => !semak.includes(x))).slice(0, 6);
      // D6 (isi sama seperti sebelum peringkat 3): semakan saya dahulu, kemudian tugasan saya; klik ID = lt-notif
      const tugasanIsi = !LD.tasks ? '<p class="muted small" role="status">Memuatkan…</p>' : senarai.length ? '<ul class="live-list">' + senarai.map((x) => '<li><button type="button" class="text-link tnum" data-action="lt-notif" data-id="' + esc(x.task_id) + '">' + esc(x.task_id) + "</button><span>" + esc(x.title) + " · " + ltBadge(x) + '</span><span class="muted small">' + (x.reviewer === me && x.status === "PENDING_REVIEW" ? "Menunggu semakan anda" : "Tarikh akhir " + (x.due_date ? fmtDate(x.due_date) : "—")) + "</span></li>").join("") + "</ul>" : '<p class="muted small">Tiada tugasan yang perlu perhatian. 👍</p>';
      tugasanPanel = () => ccPerhatian(tugasanIsi, senarai.length);
    }
    // Peringkat 2: butang tambahan ikut kebenaran sedia ada (selepas + Tugasan Baharu, sebelum pautan Buka …)
    let kpiCc = "";
    if (!viewer) {
      ccPastikanPj();
      const panel = ccPortfolio(); // D8–D11 (menggantikan pjPanelDashboard, yang kekal tersedia); memulakan muat Program / Order / Dokumen
      quick.splice(quick.length - 1, 0, ...ccQuickTambahan());
      kpiCc = ccKpiEksekutif();
      tugasanPanel = tugasanPanel() + panel;
    }
    const operasi = ccOperasi(viewer); // E (D12–D16); liveOpsSummary() kekal tersedia tetapi tidak lagi dipanggil di sini
    quick.push('<a class="btn" href="#operations">Buka Operations</a>');
    return '<section class="banner" aria-labelledby="welcome"><p class="banner-eyebrow">' + dayName + ", " + fmtDate(TODAY) + " · Sri Cheras Enterprise · " + esc(LIVE.roleLabel(u.role)) + (u.jawatan ? " · " + esc(u.jawatan) : "") + '</p><h1 id="welcome">' + greet + ", " + esc(namaPapar(u.nama || u.emel)) + '</h1><p class="lead">' + lead + "</p>" +
      '<div class="quick"><h2>Quick Actions</h2><div class="quick-row">' + quick.join("") + "</div></div></section>" + ccVideo() + kpiCc + tugasanPanel + operasi + (viewer ? "" : ccPasukan() + ccAktiviti());
  }
  const viewDashboard = () => (LIVE_USER ? liveDashboard() : ({ executive: dashExecutive, management: dashManagement, pm: dashPm, staff: dashStaff, viewer: dashViewer }[POLICY.dashboard])());

  /* ========== Paparan: My Workspace ========== */
  function viewWorkspace() {
    const u = sessionUser, mine = can("workspace.projects") ? DAL.projects().filter((p) => p.pm === me && p.status !== "ARCHIVED") : [], docs = can("workspace.documents") ? DAL.documents().filter((d) => d.owner === me) : [];
    const acts = D.audit.filter((a) => a.actor === me).slice(0, 5), updates = D.updates.filter((x) => x.by === me);
    return pageHead("My Workspace", "Tugasan dan aktiviti anda di satu tempat.", btn("Kemas Kini Kerja", "new-update", "primary")) +
      '<div class="grid"><section class="panel c4">' + panelHead("Staff Profile") + '<div class="profile-card"><span class="avatar" aria-hidden="true">' + esc(me.charAt(0)) + "</span><div><strong>" + esc(u.name) + '</strong><div class="task-meta">' + esc(u.title) + " · " + esc(u.dept) + '</div><div class="task-meta">' + esc(u.email) + "</div></div></div></section>" + panelMyTasks("c8", 20) + "</div>" +
      (can("workspace.projects") ? '<div class="grid"><section class="panel c12">' + panelHead("My Projects", mine.length + " projek") + table([{ h: "Projek", r: projectBtn }, { h: "Status", r: (p) => badge(p.status) }, { h: "Kemajuan", r: (p) => progress(p.progress, projectTone(p)) }, { h: "Sasaran", r: (p) => dueText(p.target, p.status === "COMPLETED") }], mine, empty("Tiada projek diuruskan oleh anda.")) + "</section></div>" : "") +
      '<div class="grid"><section class="panel c6">' + panelHead("Work Updates") + timeline(updates.map((x) => ({ text: x.text, meta: fmtDate(x.date) })), "Belum ada kemas kini.") + "</section>" +
      '<section class="panel c6">' + panelHead("My Activities") + timeline(acts.map((a) => ({ text: a.action + " · " + a.ref, meta: fmtDateTime(a.at) })), "Belum ada aktiviti.") + "</section></div>" +
      (can("workspace.documents") ? '<div class="grid"><section class="panel c12">' + panelHead("My Documents", docs.length + " dokumen", routeLink("documents", "Semua dokumen")) + table([{ h: "Nama", r: docBtn }, { h: "Kategori", r: (d) => esc(d.category) }, { h: "Versi", r: (d) => "v" + d.version }, { h: "Tarikh", r: (d) => fmtDate(d.date) }], docs, empty("Belum ada dokumen.", capBtn("doc.upload", "Muat Naik Dokumen", "new-doc", "small"))) + "</section></div>" : "");
  }

  /* ========== Paparan: Project Management ========== */
  function viewProjects() {
    if (LIVE_USER) return viewProjectsLive();
    const st = f("projects.status"), q = f("projects.q").toLowerCase(), all = DAL.projects();
    const rows = all.filter((p) => (st === "Semua" ? p.status !== "ARCHIVED" : p.status === st) && (!q || (p.name + p.id + p.pm + p.client).toLowerCase().includes(q)));
    const pending = can("project.approve") ? all.filter((p) => p.approval === "PENDING") : [];
    const mineReq = !can("project.approve") ? all.filter((p) => p.requestedBy === me && p.approval !== "APPROVED") : [];
    const addBtn = capBtn("project.request", POLICY.scope === "company" ? "+ Projek Baharu" : "+ Mohon Projek", "new-project", "primary");
    const decideCell = (p) => (canDecideProject(p) ? '<div class="row-actions">' + btn("Lulus", "approve-project", "small primary", ' data-id="' + p.id + '"') + btn("Tolak", "reject-project", "small", ' data-id="' + p.id + '"') + "</div>" : '<span class="muted small">Permohonan sendiri. Perlu MANAGEMENT lain.</span>');
    const myCell = (p) => (canResubmitProject(p) ? btn("Betulkan & Hantar Semula", "resubmit-project", "small", ' data-id="' + p.id + '"') : '<span class="muted small">Menunggu MANAGEMENT</span>');
    return pageHead("Project Management", "Permohonan, status, jadual dan kemajuan projek.", addBtn) +
      (pending.length ? '<section class="panel" style="margin-bottom:16px">' + panelHead("Permohonan Menunggu Kelulusan", pending.length + " permohonan · keputusan oleh MANAGEMENT") + table([{ h: "ID", r: (p) => '<span class="tnum muted">' + p.id + "</span>" }, { h: "Projek", r: projectBtn }, { h: "Pemohon", r: (p) => esc(p.requestedBy) }, { h: "Status", r: (p) => badge(p.status) }, { h: "Tindakan", r: decideCell }], pending) + "</section>" : "") +
      (mineReq.length ? '<section class="panel" style="margin-bottom:16px">' + panelHead("Permohonan Saya", mineReq.length + " permohonan belum diluluskan") + table([{ h: "ID", r: (p) => '<span class="tnum muted">' + p.id + "</span>" }, { h: "Projek", r: projectBtn }, { h: "Status", r: (p) => badge(p.status) }, { h: "Sebab penolakan", r: (p) => esc(p.reason || "—") }, { h: "Tindakan", r: myCell }], mineReq) + "</section>" : "") +
      '<section class="panel">' + panelHead("Senarai Projek", rows.length + " daripada " + all.length + " projek") + '<div class="toolbar">' + searchBox("projects.q", "Cari projek, pelanggan atau pengurus") + chips("projects.status", ["Semua"].concat(PROJECT_STATUS)) + "</div>" +
      table([
        { h: "ID", r: (p) => '<span class="tnum muted">' + p.id + "</span>" }, { h: "Projek", r: projectBtn }, { h: "Pengurus", r: (p) => esc(p.pm) },
        { h: "Status", r: (p) => badge(p.status) }, { h: "Jadual", r: (p) => badge(p.schedule) },
        { h: "Kemajuan", r: (p) => progress(p.progress, projectTone(p)) }, { h: "Sasaran", r: (p) => dueText(p.target, ["COMPLETED", "ARCHIVED", "CANCELLED"].includes(p.status)) }
      ], rows, empty("Tiada projek sepadan dengan penapis ini.", addBtn)) + "</section>";
  }
  function openProject(id) {
    const p = DAL.projects().find((x) => x.id === id);
    if (!p) { toast("Rekod ini tiada dalam skop akses anda."); return; }
    const tasks = DAL.tasks().filter((t) => t.project === p.id), events = DAL.events().filter((e) => e.project === p.id), docs = DAL.documents().filter((d) => d.project === p.id);
    const actions = [];
    if (canDecideProject(p)) actions.push(btn("Lulus", "approve-project", "primary", ' data-id="' + p.id + '"'), btn("Tolak", "reject-project", "", ' data-id="' + p.id + '"'));
    if (canResubmitProject(p)) actions.push(btn("Betulkan & Hantar Semula", "resubmit-project", "primary", ' data-id="' + p.id + '"'));
    const reqNote = p.approval === "PENDING" ? (can("project.approve") ? (p.requestedBy === me ? note("Ini permohonan anda sendiri. Keputusan mesti dibuat oleh pengguna MANAGEMENT lain.") : "") : note("Menunggu keputusan MANAGEMENT. Super Admin dan Project Manager tidak boleh meluluskan permohonan projek.")) : "";
    const log = p.requestLog || [];
    if (canEditProject(p)) actions.push(btn("Kemas Kini", "edit-project", "primary", ' data-id="' + p.id + '"'));
    if (can("project.archive") && p.status !== "ARCHIVED" && p.approval === "APPROVED") actions.push(btn("Arkib", "archive-project", "", ' data-id="' + p.id + '"'));
    if (can("doc.upload") && p.status !== "ARCHIVED") actions.push(btn("Muat Naik Dokumen", "new-doc", "", ' data-project="' + p.id + '"'));
    const docGroups = docCategories().map((c) => { const list = docs.filter((d) => d.category === c); return list.length ? '<p class="small"><strong>' + esc(c) + '</strong></p><ul class="doc-list">' + list.map((d) => "<li>" + docBtn(d) + ' <span class="muted small">v' + d.version + "</span></li>").join("") + "</ul>" : ""; }).join("");
    openInfo({ title: p.name, actions: actions.join(""), body: reqNote +
      detailList([["ID", p.id], ["Status", badge(p.status)], ["Jadual", badge(p.schedule)], ["Keutamaan", badge(p.priority)], ["Pelanggan / Pemaju", esc(p.client)], ["Lokasi", esc(p.location)], ["Pengurus Utama", esc(p.pm)], ["Ahli Pasukan", esc(p.team.join(", ") || "—")], ["Mula", fmtDate(p.start)], ["Sasaran Siap", fmtDate(p.target)], ["Kemajuan", p.progress + "%"]]) +
      '<p class="small" style="margin-bottom:12px">' + esc(p.description) + "</p>" + (p.approval === "REJECTED" && p.reason ? note("Sebab penolakan: " + p.reason) : "") +
      (log.length ? '<h3 class="sub-head">Rekod Permohonan</h3>' + table([{ h: "Masa", r: (l) => '<span class="tnum">' + fmtDateTime(l.at) + "</span>" }, { h: "Keputusan", r: (l) => badge(l.action) }, { h: "Oleh", r: (l) => esc(l.by) + ' <span class="muted small">' + esc(l.role) + "</span>" }, { h: "Catatan", r: (l) => esc(l.note || "—") }], log) : "") +
      '<h3 class="sub-head">Operasi Berkaitan</h3><p class="small muted" style="margin-bottom:12px">' + tasks.length + " tugasan · " + events.length + " program: " + esc(events.map((e) => e.name).join(", ") || "tiada") + "</p>" +
      '<h3 class="sub-head">Dokumen Projek</h3>' + (docGroups || '<p class="small muted" style="margin-bottom:12px">Belum ada dokumen.</p>') +
      '<h3 class="sub-head">Sejarah Aktiviti</h3>' + timeline(p.history.map((h) => ({ text: h.text, meta: fmtDateTime(h.at) + " · " + h.by })))
    });
  }

  /* ========== Paparan: Task Management ========== */
  /* ========== P2: Tasks SEBENAR (mod LIVE, SCE-DEV-TASKS) ========== */
  const LT_STATUS = (c) => String(c || "").replace(/_/g, " ");
  const LT_TINDAKAN = { accept: "Terima", reject: "Tolak", progress: "Kemas Kini Kemajuan", submit: "Hantar untuk Semakan", approve: "Luluskan", revise: "Minta Revisi", cancel: "Batalkan", comment: "Komen" };
  const LT_AKSI_SEJARAH = { CREATE: "Dicipta", ACCEPT: "Diterima", REJECT: "Ditolak", PROGRESS: "Kemajuan", STATUS: "Status", NOTE: "Nota", COMMENT: "Komen", LAMPIRAN: "Lampiran" };
  const ltBadge = (t) => (t.acceptance === "PENDING" && t.status === "TODO" ? badge("PENDING ACCEPTANCE") : t.acceptance === "REJECTED" ? badge("REJECTED") : badge(LT_STATUS(t.status)));
  const ltOverdue = (t) => !["COMPLETED", "CANCELLED"].includes(t.status) && t.due_date && t.due_date < TODAY;
  function ltReload() { LD.tasks = null; LD.err.tasks = null; liveLoad("tasks"); LD.notif = null; liveLoad("notif"); refresh(); }
  async function ltCall(action, body, ok) {
    try { await LIVE.api(action, body); toast(ok); }
    catch (e) { toast(e.message || "Ralat."); }
    ltReload();
  }
  function viewTasksLive() {
    const gate = liveGate("tasks"); if (gate) return pageHead("Tasks", "Tugasan staf dan kemajuan kerja.") + gate;
    const d = LD.tasks, all = d.tasks || [], me = LIVE_USER.emel;
    const views = ["Semua", "Saya", "Lewat", "Semakan Saya", "Selesai"];
    if (!views.includes(f("lt.view"))) state.filters["lt.view"] = "Semua";
    const v = f("lt.view"), q = f("lt.q").toLowerCase();
    const sasar = (t) => [t.primary_assignee].concat(String(t.team || "").split(",")).includes(me);
    const list = all.filter((t) => (v === "Semua" ? !["COMPLETED", "CANCELLED"].includes(t.status) : v === "Saya" ? sasar(t) : v === "Lewat" ? ltOverdue(t) : v === "Semakan Saya" ? t.reviewer === me && t.status === "PENDING_REVIEW" : t.status === "COMPLETED") &&
      (!q || [t.task_id, t.title, t.nama.primary, t.category].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => (a.due_date || "9").localeCompare(b.due_date || "9"));
    const kira = (fn) => all.filter(fn).length;
    return pageHead("Tasks", "Tugasan staf dan kemajuan kerja. Tiada kelulusan sendiri; 100% tidak bermaksud selesai.", (d.bolehCipta ? btn("+ Tugasan Baharu", "lt-new", "primary") : "") + " " + liveTagDev) +
      '<section class="panel"><dl class="stats">' +
        '<div class="stat"><dt>Terbuka</dt><dd>' + kira((t) => !["COMPLETED", "CANCELLED"].includes(t.status)) + "</dd></div>" +
        '<div class="stat"><dt>Menunggu jawapan</dt><dd>' + kira((t) => t.acceptance === "PENDING") + "</dd></div>" +
        '<div class="stat"><dt>Lewat</dt><dd>' + kira(ltOverdue) + "</dd></div>" +
        '<div class="stat"><dt>Menunggu semakan</dt><dd>' + kira((t) => t.status === "PENDING_REVIEW") + "</dd></div>" +
      "</dl></section>" +
      '<section class="panel" style="margin-top:16px">' + panelHead("Senarai Tugasan", list.length + " tugasan", "", liveTagDev) +
      '<div class="toolbar">' + chips("lt.view", views) + searchBox("lt.q", "Cari ID, tajuk, assignee") + "</div>" +
      table([
        { h: "ID", r: (t) => '<button type="button" class="text-link tnum" data-action="lt-open" data-id="' + esc(t.task_id) + '">' + esc(t.task_id) + "</button>" },
        { h: "Tajuk", r: (t) => esc(t.title) + (t.category ? '<br><span class="small muted">' + esc(t.category) + "</span>" : "") },
        { h: "Assignee", r: (t) => esc(t.nama.primary) },
        { h: "Penyemak", r: (t) => esc(t.nama.reviewer) },
        { h: "Tarikh mula", r: (t) => '<span class="tnum">' + esc(isoKeHbt(t.start_date) || "—") + "</span>" },
        { h: "Tarikh akhir", r: (t) => (t.due_date ? dueText(t.due_date, ["COMPLETED", "CANCELLED"].includes(t.status)) : "—") },
        { h: "Keutamaan", r: (t) => badge({ HIGH: "Tinggi", MEDIUM: "Sederhana", LOW: "Rendah" }[t.priority] || t.priority) },
        { h: "Status", r: ltBadge },
        { h: "Kemajuan", r: (t) => progress(Number(t.progress) || 0, t.status === "COMPLETED" ? "good" : "") }
      ], list, empty(all.length ? "Tiada tugasan sepadan dengan penapis ini." : "Belum ada tugasan. " + (d.bolehCipta ? "Klik + Tugasan Baharu untuk mula." : ""))) + "</section>";
  }
  function liveTaskNew(refProjek) {
    if (!LD.program) liveLoad("program"); if (!LD.order) liveLoad("order");
    const pj = refProjek ? pjCari(refProjek) : null;
    const p = (LD.tasks && LD.tasks.pengguna) || [];
    const opt = p.map((u) => [u.emel, u.nama + " (" + LIVE.roleLabel(u.role) + ")"]);
    openForm({ live: true, title: "Tugasan Baharu", submit: "Cipta Tugasan", intro: note("Penyemak tidak boleh menjadi assignee. Assignee utama perlu menerima tugasan sebelum mula."), fields: [
      { name: "projek", label: "Projek (pilihan)", full: true, maxlength: 250, value: pj ? pjLabel(pj) : "", help: "Pilihan. Cari dan klik projek untuk tugasan ini; biarkan kosong jika tiada." },
      { name: "no_rujukan", label: "No. Rujukan SCE (pilihan)", full: true, maxlength: 60, value: pj && pj.rujukanSce && pj.rujukanSce.length === 1 ? pj.rujukanSce[0].no_rujukan : "" },
      { name: "category", label: "Kategori tugasan", type: "select", required: true, full: true, value: pj ? PJ_KAT_TUGASAN[pj.jenis] || "Lain-lain" : "", options: [["", "Pilih kategori…"], "Signboard Kaedah 3A", "Signboard Kaedah 3B", "Communication Strategy", "Sesi Libat Urus (SLU)", "Lain-lain"] },
      { name: "title", label: "Tajuk", required: true, maxlength: 200, full: true },
      { name: "description", label: "Keterangan", type: "textarea", full: true, maxlength: 2000 },
      { name: "primary_assignee", label: "Assignee utama", type: "select", options: opt, required: true },
      { name: "team", label: "Ahli tambahan (pilihan)", type: "multiselect", options: opt },
      { name: "reviewer", label: "Penyemak", type: "select", options: opt, value: LIVE_USER.emel, required: true },
      { name: "priority", label: "Keutamaan", type: "select", options: [["MEDIUM", "Sederhana"], ["HIGH", "Tinggi"], ["LOW", "Rendah"]], value: "MEDIUM" },
      { name: "start_date", label: "Tarikh mula", type: "date", value: TODAY },
      { name: "due_date", label: "Tarikh akhir", type: "date", required: true }
    ], onSubmit: (dt) => {
      const teks = String(dt.projek || "").trim(); delete dt.projek;
      dt.project_id = teks ? pjRefDariTeks(teks) : "";
      if (teks && !dt.project_id) { toast("Projek tidak dikenali. Pilih projek dari senarai, atau kosongkan medan Projek."); return; }
      dt.team = (dt.team || []).join(","); ltCall("tasks.create", { data: dt }, "Tugasan dicipta.");
    } });
    const fm = modal.querySelector("form"), pjEl = fm.querySelector("[name=projek]"), katEl = fm.querySelector("[name=category]");
    pjPemilih(pjEl);
    const rjEl = fm.querySelector("[name=no_rujukan]");
    const rjP = rjPemilih(rjEl, () => { const x = pjCari(pjRefDariTeks(pjEl.value)); return { tetuan: x ? x.nama : "", no_fail: x && x.src ? x.src.noFail || "" : "", perkara: fm.querySelector("[name=title]").value, tarikh: TODAY, project_id: x ? x.ref : "", siri: x ? rjSiriProjek(x) : "CS" }; });
    pjEl.addEventListener("change", () => { const x = pjCari(pjRefDariTeks(pjEl.value)); if (x && PJ_KAT_TUGASAN[x.jenis]) katEl.value = PJ_KAT_TUGASAN[x.jenis]; if (x && !rjEl.value && x.rujukanSce && x.rujukanSce.length === 1) { rjEl.value = x.rujukanSce[0].no_rujukan; rjP.render(); } });
  }
  async function liveTaskOpen(id) {
    openInfo({ title: id, body: '<p class="muted" role="status">Memuatkan butiran…</p>' });
    let o;
    try { o = await LIVE.api("tasks.get", { task_id: id }); } catch (e) { openInfo({ title: id, body: note(e.message) }); return; }
    const t = o.task;
    const acts = t.tindakan.map((a) => btn(LT_TINDAKAN[a] || a, "lt-act", a === "approve" || a === "accept" || a === "submit" ? "primary" : "", ' data-id="' + esc(t.task_id) + '" data-t="' + esc(a) + '"')).join("");
    const pjNama = (ref) => { if (!ref) return "—"; const x = pjCari(ref); return x ? x.nama : ref; };
    const sej = o.sejarah.slice().reverse().map((h) => h.action === "PROJEK" ? { text: "Projek: " + pjNama(h.from_value) + " → " + (h.to_value ? pjNama(h.to_value) : "dibuang"), meta: h.nama + " · " + fmtDateTime(h.at) } : ({ text: (LT_AKSI_SEJARAH[h.action] || h.action) + (h.to_value ? ": " + LT_STATUS(h.from_value) + (h.from_value ? " → " : "") + LT_STATUS(h.to_value) : "") + (h.note ? " · " + h.note : ""), meta: h.nama + " · " + fmtDateTime(h.at) }));
    openInfo({ title: t.task_id + " · " + t.title, actions: acts, body: detailList([
      ["Status", ltBadge(t)], ["Kemajuan", progress(Number(t.progress) || 0)], ["Assignee utama", esc(t.nama.primary)], ["Ahli tambahan", esc(t.team || "—")],
      ["Pemberi tugas", esc(t.nama.assigned_by)], ["Penyemak", esc(t.nama.reviewer)], ["Tarikh mula", t.start_date ? '<span class="tnum">' + esc(isoKeHbt(t.start_date)) + "</span>" : "—"], ["Tarikh akhir", t.due_date ? dueText(t.due_date, ["COMPLETED", "CANCELLED"].includes(t.status)) : "—"],
      ["Projek", (t.project_id ? (() => { const x = pjCari(t.project_id); return '<button type="button" class="text-link" id="lt-pj-nama" data-action="pj-buka" data-ref="' + esc(t.project_id) + '">' + esc(x ? x.nama : t.project_id) + "</button>"; })() : "—") +
        (["SUPER_ADMIN", "MANAGEMENT"].includes(LIVE_USER.role) || t.assigned_by === LIVE_USER.emel ? " " + btn(t.project_id ? "Tukar" : "Pautkan ke projek", "lt-projek", "small", ' data-id="' + esc(t.task_id) + '"') : "")],
      ["No. Rujukan SCE", t.no_rujukan ? '<span class="tnum">' + esc(t.no_rujukan) + "</span>" : "—"], ["Kategori", esc(t.category || "—")], ["Keterangan", esc(t.description || "—")], ["Sebab tolak", esc(t.reject_reason || "—")]
    ]) + (t.project_id ? '<p class="sub-head pj-sub" style="margin-top:16px"><span>Dokumen projek</span><span id="dk-tugasan-butang"></span></p><div id="dk-tugasan" data-ref="' + esc(t.project_id) + '"><p class="small muted" role="status">Memuatkan dokumen projek…</p></div>' : "") +
      '<p class="sub-head" style="margin-top:16px">Lampiran / Bukti</p><div id="lampiran-tugasan" data-task="' + esc(t.task_id) + '"><p class="small muted" role="status">Memuatkan lampiran…</p></div>' +
      '<p class="sub-head" style="margin-top:16px">Sejarah</p>' + timeline(sej, "Tiada sejarah.") });
    state.ltTask = t;
    if (t.project_id) ltDokumenProjek(t.project_id);
    ltLampiranMuat(t.task_id);
    if (LD.notif && (LD.notif.notifikasi || []).some((n) => n.task_id === t.task_id && !n.dibaca)) ltTandaDibaca({ task_id: t.task_id });
  }
  /* ---------- Dokumen projek dalam butiran tugasan (contoh: laporan Canva untuk disemak) ---------- */
  function ltDokumenProjek(ref, cubaan) {
    const el = document.querySelector('#dk-tugasan[data-ref="' + ref + '"]'); if (!el) return;
    // Nama projek: muat data Program / Order jika belum ada, kemudian ganti kod dengan nama
    if (!LD.program) liveLoad("program"); if (!LD.order) liveLoad("order");
    const nm = document.getElementById("lt-pj-nama"), x = LD.program && LD.order ? pjCari(ref) : null;
    if (nm && x) nm.textContent = x.nama;
    if ((!LD.program || !LD.order) && (cubaan || 0) < 40) { setTimeout(() => ltDokumenProjek(ref, (cubaan || 0) + 1), 500); if (!DK.list) { if (!DK.err) dkLoad(); return; } }
    if (!DK.list) {
      if (DK.err) { el.innerHTML = '<p class="small muted">' + esc(DK.err) + "</p>"; return; }
      dkLoad(); if ((cubaan || 0) < 40) setTimeout(() => ltDokumenProjek(ref, (cubaan || 0) + 1), 500); return;
    }
    const docs = DK.list.filter((d) => d.rujukan_jenis === "PROJEK" && d.rujukan === ref && !d.tersembunyi);
    const b = document.getElementById("dk-tugasan-butang");
    if (b) b.innerHTML = DK.bolehTambah ? btn("+ Dokumen", "pj-dokumen", "small", ' data-ref="' + esc(ref) + '"') : "";
    el.innerHTML = docs.length ? '<ul class="live-list">' + docs.map((d) => '<li><button type="button" class="text-link" data-action="dk-lihat" data-id="' + esc(d.doc_id) + '">' + esc(d.tajuk) + "</button><span>" + esc(d.kategori) + " · " + esc((DK_JENIS[d.jenis] || DK_JENIS.LINK)[0]) + '</span><span class="muted small">' + esc(namaPapar(d.oleh || "")) + " · " + esc(dkTarikh(d.updated_at || d.created_at)) + "</span></li>").join("") + "</ul>"
      : '<p class="small muted">Belum ada dokumen untuk projek ini. Laporan (link Canva) atau PDF boleh ditambah melalui + Dokumen.</p>';
  }
  /* ---------- Lampiran / bukti tugasan ---------- */
  /** Tanda notifikasi dibaca (ikut notif_id atau task_id), kemudian segar semula loceng. */
  function ltTandaDibaca(penapis) {
    if (!penapis.notif_id && !penapis.task_id) return;
    if (LD.notif) LD.notif.notifikasi.forEach((n) => { if ((penapis.notif_id && n.notif_id === penapis.notif_id) || (penapis.task_id && n.task_id === penapis.task_id)) { if (!n.dibaca) LD.notif.belumDibaca = Math.max(0, LD.notif.belumDibaca - 1); n.dibaca = true; } });
    renderNotifs();
    LIVE.api("notifications.read", penapis).then(() => { LD.err.notif = null; liveLoad("notif"); }).catch(() => { /* cuba lagi pada semakan seterusnya */ });
  }
  const fmtSaiz = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
  async function ltLampiranMuat(taskId) {
    const el = () => document.querySelector('#lampiran-tugasan[data-task="' + taskId + '"]');
    try {
      const o = await LIVE.api("tasks.lampiran.list", { task_id: taskId });
      if (!el()) return;
      el().innerHTML = (o.lampiran.length ? '<div class="galeri">' + o.lampiran.map((l) =>
        '<figure class="galeri-item' + (l.tersembunyi ? " tersembunyi" : "") + '"><button type="button" class="galeri-thumb' + (l.mime === "application/pdf" ? " pdf" : "") + '" data-action="lmp-lihat" data-id="' + esc(l.lampiran_id) + '" aria-label="Buka ' + esc(l.nama) + '">' +
          (l.mime === "application/pdf" ? '<span class="pdf-tanda">PDF</span>' : '<img src="' + esc(THUMB_SAH.test(l.thumb) ? l.thumb : "") + '" alt="">') + "</button>" +
          "<figcaption><b>" + esc(l.nama) + "</b> · " + fmtSaiz(l.saiz_bait) + (l.catatan ? "<br>" + esc(l.catatan) : "") + '<br><span class="muted">' + esc(l.oleh) + " · " + fmtDateTime(l.uploaded_at) + (l.tersembunyi ? " · tersembunyi" : "") + "</span>" +
          (o.bolehSorok ? '<br><button type="button" class="link-btn" data-action="lmp-sorok" data-id="' + esc(l.lampiran_id) + '" data-task="' + esc(taskId) + '" data-papar="' + (l.tersembunyi ? "1" : "") + '">' + (l.tersembunyi ? "Papar semula" : "Sorok") + "</button>" : "") +
          "</figcaption></figure>").join("") + "</div>" : '<p class="small muted">Tiada lampiran.</p>') +
        (o.bolehTambah ? '<div style="margin-top:8px">' + btn("+ Tambah Lampiran", "lmp-tambah", "small", ' data-task="' + esc(taskId) + '"') + "</div>" : "");
    } catch (e) { if (el()) el().innerHTML = '<p class="small muted">' + esc(e.message) + "</p>"; }
  }
  function ltBacaBase64(g) { return new Promise((ok, gagal) => { const r = new FileReader(); r.onerror = () => gagal(new Error("Gagal membaca fail.")); r.onload = () => ok(String(r.result).split(",")[1]); r.readAsDataURL(g); }); }
  /** Muat naik senarai fail (gambar dimampatkan, PDF maks 2 MB). Pulangkan bilangan berjaya. */
  async function ltMuatNaikFail(taskId, senarai, catatan) {
    let ok = 0;
    for (const g of senarai) {
      try {
        if (g.type === "application/pdf" || /\.pdf$/i.test(g.name)) {
          if (g.size > 2 * 1024 * 1024) { toast(g.name + ": PDF melebihi 2 MB, dilangkau."); continue; }
          await LIVE.api("tasks.lampiran.upload", { task_id: taskId, nama: g.name, mime: "application/pdf", data: await ltBacaBase64(g), catatan: catatan || "" });
        } else if (/^image\//.test(g.type)) {
          const penuh = await fotoMampat(g, 1600, 0.82);
          let thumb = await fotoMampat(g, 320, 0.6); if (thumb.length > 44000) thumb = await fotoMampat(g, 240, 0.5);
          await LIVE.api("tasks.lampiran.upload", { task_id: taskId, nama: g.name.replace(/\.[A-Za-z0-9]+$/, "") + ".jpg", mime: "image/jpeg", data: penuh.split(",")[1], thumb: thumb, catatan: catatan || "" });
        } else { toast(g.name + ": jenis fail tidak disokong, dilangkau."); continue; }
        ok++;
      } catch (e) { toast(g.name + ": " + (e.message || "gagal")); }
    }
    return ok;
  }
  function ltLampiranTambah(taskId) {
    openForm({ live: true, title: "Tambah Lampiran: " + taskId, submit: "Muat Naik", intro: note("Gambar (dimampatkan automatik) atau PDF maks 2 MB. Boleh pilih beberapa fail."), fields: [
      { name: "fail", label: "Fail", type: "file", required: true, full: true },
      { name: "catatan", label: "Catatan (pilihan)", type: "textarea", full: true, maxlength: 300 }
    ], onSubmit: async (d) => {
      const fs2 = inp && inp.files ? [...inp.files] : [];
      if (!fs2.length) { toast("Sila pilih fail."); return; }
      toast("Memuat naik " + fs2.length + " fail…");
      const n = await ltMuatNaikFail(taskId, fs2, d.catatan);
      toast(n + " lampiran dimuat naik.");
      liveTaskOpen(taskId);
    } });
    const inp = modal.querySelector('input[type="file"]');
    if (inp) { inp.setAttribute("accept", "image/*,application/pdf"); inp.multiple = true; }
  }
  async function ltLampiranLihat(id) {
    openInfo({ title: "Lampiran " + id, body: '<p class="muted" role="status">Memuatkan…</p>' });
    try {
      const o = await LIVE.api("tasks.lampiran.get", { lampiran_id: id });
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(o.mime) || !/^[A-Za-z0-9+/=]+$/.test(o.data)) throw new Error("Data fail tidak sah.");
      if (o.mime === "application/pdf") {
        const bait = Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bait], { type: "application/pdf" }));
        openInfo({ title: o.nama, body: note("PDF sedia. Klik butang di bawah untuk membuka atau memuat turun."), actions: '<a class="btn primary" href="' + url + '" target="_blank" rel="noopener">Buka PDF</a> <a class="btn" href="' + url + '" download="' + esc(o.nama) + '">Muat Turun</a>' });
        modal.addEventListener("close", () => setTimeout(() => URL.revokeObjectURL(url), 60000), { once: true });
      } else {
        openInfo({ title: o.nama, body: '<img class="foto-penuh" src="data:' + o.mime + ";base64," + o.data + '" alt="' + esc(o.nama) + '">' });
        modal.classList.add("modal-slip"); modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true });
      }
    } catch (e) { openInfo({ title: "Lampiran " + id, body: note(e.message) }); }
  }
  function liveTaskAction(id, a) {
    const t = state.ltTask && state.ltTask.task_id === id ? state.ltTask : null; if (!t) return;
    const wajib = ["reject", "revise", "cancel", "comment"].includes(a);
    const fields = [];
    if (a === "progress") {
      fields.push({ name: "progress", label: "Kemajuan (%)", type: "number", min: 0, max: 100, step: 1, value: t.progress || 0, required: true });
      fields.push({ name: "status", label: "Status", type: "select", options: [["IN_PROGRESS", "IN PROGRESS"], ["BLOCKED", "BLOCKED"]], value: t.status === "BLOCKED" ? "BLOCKED" : "IN_PROGRESS" });
    }
    fields.push({ name: "note", label: { reject: "Sebab penolakan", revise: "Nota revisi", cancel: "Sebab pembatalan", comment: "Komen" }[a] || "Nota (pilihan)", type: "textarea", full: true, required: wajib, maxlength: 1000 });
    if (a === "submit") fields.push({ name: "bukti", label: "Lampiran bukti (pilihan): gambar atau PDF", type: "file", full: true, help: "Boleh pilih beberapa fail. PDF maks 2 MB setiap satu." });
    openForm({ live: true, title: (LT_TINDAKAN[a] || a) + ": " + t.task_id, submit: LT_TINDAKAN[a] || "Simpan", fields: fields,
      intro: a === "approve" ? note("Meluluskan menandakan tugasan COMPLETED.") : a === "progress" ? note("100% tidak menutup tugasan. Assignee utama perlu menghantar untuk semakan.") : "",
      onSubmit: async (dt) => {
        const bukti = inpBukti && inpBukti.files ? [...inpBukti.files] : [];
        if (bukti.length) { toast("Memuat naik " + bukti.length + " lampiran…"); const n = await ltMuatNaikFail(t.task_id, bukti, "Bukti semasa hantar semakan"); toast(n + " lampiran dimuat naik."); }
        ltCall("tasks.action", { task_id: t.task_id, tindakan: a, version: t.version, note: dt.note, progress: dt.progress != null ? Number(dt.progress) : undefined, status: dt.status }, (LT_TINDAKAN[a] || "Tindakan") + " berjaya.");
      } });
    const inpBukti = modal.querySelector('input[name="bukti"]');
    if (inpBukti) { inpBukti.setAttribute("accept", "image/*,application/pdf"); inpBukti.multiple = true; }
  }

  function viewTasks() {
    if (LIVE_USER) return viewTasksLive();
    const v = f("tasks.view"), all = DAL.tasks();
    const list = all.filter((t) => v === "Semua" || (v === "Saya" && isMine(t)) || (v === "Lewat" && isOverdue(t)) || (v === "Semakan Saya" && canApproveTask(t)));
    const views = ["Semua", "Saya", "Lewat"].concat(POLICY.taskApprove !== "none" ? ["Semakan Saya"] : []);
    return pageHead("Task Management", "Tugasan mengikut peringkat. Penyiapan memerlukan semakan dan kelulusan.", capBtn("task.assign", "+ Tugasan Baharu", "new-task", "primary")) +
      '<div class="toolbar">' + chips("tasks.view", views) + demoTag + '</div><div class="board">' + TASK_STATUS.map((s) => {
        const items = list.filter((t) => t.status === s).sort((a, b) => a.due.localeCompare(b.due));
        return '<section class="lane" aria-label="' + s + '"><div class="lane-head"><span>' + s + '</span><span class="tnum muted">' + items.length + '</span></div><div class="lane-list">' + (items.length ? items.map(taskCard).join("") : '<p class="lane-empty">Tiada tugasan</p>') + "</div></section>";
      }).join("") + "</div>";
  }
  function taskCard(t) {
    const moves = taskMoves(t), mineState = isMine(t) ? myAssign(t) : "";
    const actions = taskRowActions(t) + (canApproveTask(t) ? btn("Lulus", "approve-task", "small primary", ' data-id="' + t.id + '"') + btn("Pulangkan", "return-task", "small", ' data-id="' + t.id + '"') : "");
    return '<article class="tcard"><button type="button" class="text-link tcard-title" data-action="open-task" data-id="' + t.id + '">' + esc(t.title) + '</button><div class="task-meta">' + (t.project ? esc(projectName(t.project)) : "Tanpa projek") + '</div><div class="tcard-row">' + badge(t.priority) + dueText(t.due, isTaskClosed(t)) + '</div><div class="task-meta" style="margin-bottom:6px">' + esc(t.primary) + (t.additional.length ? " +" + t.additional.length : "") + " · " + t.progress + "%</div>" +
      (mineState && mineState !== "ACCEPTED" ? '<div style="margin-bottom:6px">' + badge(mineState) + "</div>" : "") + (actions ? '<div class="row-actions" style="margin-bottom:6px">' + actions + "</div>" : "") +
      (moves.length ? '<label class="sr" for="st-' + t.id + '">Status ' + esc(t.title) + '</label><select id="st-' + t.id + '" class="inline-select" data-change="task-status" data-id="' + t.id + '"><option value="">Tukar status…</option>' + moves.map((o) => "<option>" + o + "</option>").join("") + "</select>" : "") + "</article>";
  }
  const findTask = (id) => DAL.tasks().find((x) => x.id === id);
  function openTask(id) {
    const t = findTask(id);
    if (!t) { toast("Rekod ini tiada dalam skop akses anda."); return; }
    const a = [];
    if (isMine(t) && myAssign(t) === "PENDING ACCEPTANCE") a.push(btn("Terima", "accept-task", "primary", ' data-id="' + id + '"'), btn("Tolak", "reject-task", "", ' data-id="' + id + '"'));
    if (canWorkOnTask(t)) a.push(btn("Kemas Kini Kemajuan", "task-progress", "", ' data-id="' + id + '"'));
    if (canSubmitTask(t)) a.push(btn("Hantar Semakan", "submit-review", "primary", ' data-id="' + id + '"'));
    if (canApproveTask(t)) a.push(btn("Lulus", "approve-task", "primary", ' data-id="' + id + '"'), btn("Pulangkan", "return-task", "", ' data-id="' + id + '"'));
    if (isMine(t) || canManageTask(t)) a.push(btn("Tambah Komen", "task-comment", "", ' data-id="' + id + '"'), btn("Lampiran", "task-attach", "", ' data-id="' + id + '"'));
    openInfo({ title: t.title, actions: a.join(""), body:
      (t.status === "PENDING REVIEW" && !canApproveTask(t) && POLICY.taskApprove === "if-reviewer" ? note("Super Admin hanya boleh meluluskan tugasan apabila dilantik sebagai pemberi tugas atau penyemak.") : "") +
      detailList([["ID", t.id], ["Status", badge(t.status)], ["Projek", esc(t.project ? projectName(t.project) : "Tiada")], ["Kategori", esc(t.category)], ["Diberikan Oleh", esc(t.assignedBy)], ["Penyemak", esc(t.reviewer)], ["Mula", fmtDate(t.start)], ["Tarikh Akhir", fmtDate(t.due)], ["Keutamaan", badge(t.priority)], ["Kemajuan", t.progress + "%"]]) +
      '<p class="small" style="margin-bottom:12px">' + esc(t.description) + "</p>" +
      '<h3 class="sub-head">Penerima Tugas</h3><ul class="doc-list">' + assignees(t).map((n) => "<li>" + esc(n) + (n === t.primary ? ' <span class="muted small">(Utama)</span> ' : " ") + badge((t.assign[n] || {}).state || "PENDING ACCEPTANCE") + (t.assign[n] && t.assign[n].reason ? ' <span class="small muted">' + esc(t.assign[n].reason) + "</span>" : "") + "</li>").join("") + "</ul>" +
      '<h3 class="sub-head">Nota Kerja</h3>' + timeline(t.notes.map((n) => ({ text: n.text, meta: fmtDateTime(n.at) + " · " + n.by })), "Belum ada nota.") +
      '<h3 class="sub-head" style="margin-top:12px">Komen</h3>' + timeline(t.comments.map((n) => ({ text: n.text, meta: fmtDateTime(n.at) + " · " + n.by })), "Belum ada komen.") +
      '<h3 class="sub-head" style="margin-top:12px">Lampiran</h3>' + (t.attachments.length ? '<ul class="doc-list">' + t.attachments.map((n) => "<li>" + esc(n.name) + ' <span class="muted small">' + esc(n.by) + "</span></li>").join("") + "</ul>" : '<p class="muted small">Belum ada lampiran.</p>') +
      '<h3 class="sub-head" style="margin-top:12px">Sejarah Aktiviti</h3>' + timeline(t.history.map((h) => ({ text: h.text, meta: fmtDateTime(h.at) + " · " + h.by })))
    });
  }

  /* ========== Paparan: Program & Event ========== */
  /* ========== Data SEBENAR (mod LIVE, baca sahaja) ========== */
  const LD = { program: null, order: null, ringkasan: null, tasks: null, notif: null, planner: null, resit: null, err: {}, busy: {}, at: {} };
  function liveLoad(kind) {
    if (!LIVE_USER || LD.busy[kind]) return;
    LD.busy[kind] = true;
    const SUMBER = { program: ["ops.programs.list", "program"], order: ["ops.signboard.list", "order"], ringkasan: ["dashboard.summary", "ringkasan"], tasks: ["tasks.list", null], notif: ["notifications.list", null], planner: ["planner.list", null], resit: ["resit.list", null] };
    LIVE.api(SUMBER[kind][0])
      .then((o) => { if (kind === "order") LD.sbPadam = !!o.bolehPadam; LD[kind] = SUMBER[kind][1] ? o[SUMBER[kind][1]] : o; LD.at[kind] = o.dikemasKini; LD.err[kind] = null; })
      .catch((e) => { LD.err[kind] = e.code === "TIADA_KEBENARAN" ? "Akaun anda tiada kebenaran untuk data ini." : (e.message || "Ralat memuatkan data."); })
      .finally(() => { LD.busy[kind] = false; if (kind === "notif") renderNotifs(); else if (["programs", "dbkl", "operations", "dashboard", "tasks", "payroll", "quotation", "projects", "staff", "planner", "resit"].includes(currentRoute())) refresh(); });
  }
  // Label sumber data ("Data sebenar · baca sahaja" / "Data sebenar DEV") dibuang atas permintaan pemilik (03/12/2026).
  // Dikekalkan sebagai rentetan kosong supaya semua pemanggil sedia ada (panelHead, pageHead, Dashboard) tidak perlu diubah.
  const liveTag = "";
  const liveTagDev = "";
  // Pulangkan HTML keadaan memuat/ralat, atau null jika data sedia.
  function liveGate(kind) {
    if (LD.err[kind]) return '<section class="panel"><div class="empty"><p>' + esc(LD.err[kind]) + '</p><button type="button" class="btn" data-action="live-reload" data-kind="' + kind + '">Cuba lagi</button></div></section>';
    if (!LD[kind]) { liveLoad(kind); return '<section class="panel"><div class="empty" role="status"><p>Memuatkan rekod sebenar…</p></div></section>'; }
    return null;
  }
  const LIVE_KAT = ["Semua", "Selesai", "Akan datang", "Tarikh belum tetap", "Perlu semak", "Ditangguh", "Batal", "Pertemuan Parlimen"];
  const KAT_TONE = { Selesai: "good", "Akan datang": "info", "Tarikh belum tetap": "neutral", "Perlu semak": "bad", Ditangguh: "warn", Batal: "bad", "Pertemuan Parlimen": "info" };
  const katBadge = (k) => '<span class="badge ' + (KAT_TONE[k] || "neutral") + '">' + esc(k) + "</span>";
  const TAHAP_LABEL = { siap: "Siap", pending: "Belum", na: "N/A", tiada: "—" };
  const tahapPill = (nama, v) => '<span class="tahap tahap-' + esc(v) + '" title="' + esc(nama + ": " + (TAHAP_LABEL[v] || v)) + '">' + esc(nama.charAt(0)) + "</span>";
  const liveDate = (p) => (p.tarikh ? '<span class="tnum">' + fmtDate(p.tarikh) + "</span>" : '<span class="muted">' + esc(p.tarikhAsal || "—") + "</span>");
  const liveStamp = (k) => (LD.at[k] ? "Dikemas kini " + fmtDateTime(LD.at[k]) : "");

  function viewProgramsLive() {
    const gate = liveGate("program"); if (gate) return pageHead("Program & Event", "Rekod sebenar Communication Strategy, Sesi Libat Urus dan SLU Parlimen.") + gate;
    const t = f("programs.type") || "Semua", k = f("live.kat") || "Semua", q = f("live.q").toLowerCase();
    const all = LD.program;
    const list = all.filter((p) => (t === "Semua" || p.jenis === t) && (k === "Semua" || p.kategori === k) &&
      (!q || [p.tetuan, p.noFail, p.lokasi, p.penjelasan].join(" ").toLowerCase().includes(q)))
      .sort((a, b) => (b.tarikh || "0").localeCompare(a.tarikh || "0"));
    const count = (fn) => all.filter(fn).length;
    const aktif = all.filter((p) => !["Batal", "Ditangguh", "Pertemuan Parlimen"].includes(p.kategori));
    const ev = aktif.filter((p) => p.tahap.event === "siap").length;
    const stat = (label, val, sub) => '<div class="stat"><dt>' + esc(label) + "</dt><dd>" + val + '</dd><span class="small muted">' + esc(sub) + "</span></div>";
    return pageHead("Program & Event", "Rekod sebenar Communication Strategy, Sesi Libat Urus dan SLU Parlimen daripada Sheet operasi. " + liveStamp("program"), liveTag) +
      '<section class="panel"><dl class="stats">' +
        stat("Jumlah rekod", all.length, "COMSTRA " + count((p) => p.jenis === "COMSTRA") + " · SLU " + count((p) => p.jenis === "SLU") + " · Parlimen " + count((p) => p.jenis === "SLU PARLIMEN")) +
        stat("Event selesai", pct(ev, aktif.length) + "%", ev + " daripada " + aktif.length + " program aktif") +
        stat("Akan datang", count((p) => p.kategori === "Akan datang"), "tarikh hari ini atau selepas") +
        stat("Perlu semak", count((p) => p.kategori === "Perlu semak"), "tarikh lepas, event belum selesai") +
      "</dl></section>" +
      '<section class="panel" style="margin-top:16px">' + panelHead("Senarai Program", list.length + " daripada " + all.length + " rekod", "", liveTag) +
      '<div class="toolbar">' + chips("programs.type", ["Semua"].concat(PROGRAM_TYPES)) + searchBox("live.q", "Cari Tetuan, No. Fail, lokasi") +
        filterSelect("live.kat", "Kategori", LIVE_KAT.map((x) => [x, x])) + "</div>" +
      '<p class="small muted" style="margin:8px 0">Tahap: E = Event, R = Report, S = Submission.</p>' +
      table([
        { h: "Tarikh", r: liveDate },
        { h: "Jenis", r: (p) => esc(p.jenis) },
        { h: "Tetuan", r: (p) => '<button type="button" class="text-link" data-action="live-detail" data-kunci="' + esc(p.kunci) + '">' + esc(p.tetuan) + "</button>" },
        { h: "No. Fail DBKL", r: (p) => '<span class="tnum">' + esc(p.noFail || "—") + "</span>" },
        { h: "Lokasi", r: (p) => esc(p.lokasi || "—") },
        { h: "Kategori", r: (p) => katBadge(p.kategori) },
        { h: "Tahap", r: (p) => '<span class="tahap-row">' + tahapPill("Event", p.tahap.event) + tahapPill("Report", p.tahap.report) + tahapPill("Submission", p.tahap.submission) + "</span>" },
        { h: "Laporan", r: (p) => (p.linkReport ? '<a href="' + esc(p.linkReport) + '" target="_blank" rel="noopener noreferrer">Buka</a>' : '<span class="muted small">—</span>') }
      ], list, empty("Tiada rekod sepadan dengan penapis ini.")) + "</section>";
  }
  function openLiveDetail(kunci) {
    const p = (LD.program || []).find((x) => x.kunci === kunci); if (!p) return;
    openInfo({ title: p.jenis + " · " + p.tetuan, body: detailList([
      ["Tarikh", liveDate(p)], ["Jenis", esc(p.jenis)], ["No. Fail DBKL", esc(p.noFail || "—")], ["Tetuan", esc(p.tetuan)],
      ["Penjelasan", esc(p.penjelasan || "—")], ["Lokasi", esc(p.lokasi || "—")], ["Kategori", katBadge(p.kategori)],
      ["Status asal", esc(p.statusAsal || "—")], ["Laporan", p.linkReport ? '<a href="' + esc(p.linkReport) + '" target="_blank" rel="noopener noreferrer">' + esc(p.linkReport) + "</a>" : "—"],
      ["Sumber", esc((p.sumber === "COMSTRA" ? "COMMUNICATION STRATEGY" : "SESI LIBAT URUS") + ", baris " + p.baris)]
    ]) + note("Rekod sebenar, baca sahaja. Kemas kini dibuat dalam dashboard operasi sedia ada.") });
  }

  /* ========== Fail Signboard DEV (24/11/2026): ganti ORDER SIGNBOARD produksi + checklist 10 langkah ========== */
  /* 25/11/2026: kelengkapan (Gambar / Laman Web DBKL / Keratan Akhbar), dokumen dalam fail, Jana Laporan Gambar (ganti pptx). */
  const SB_TONE = { AKTIF: "warn", SELESAI: "good" };
  const sbBadge = (o) => '<span class="badge ' + (SB_TONE[o.status] || "warn") + '">' + (o.status === "SELESAI" ? "Selesai" : "Aktif") + "</span>"; // Aktif kuning, Selesai hijau
  const sbRef = (o) => "ORD-" + pjSlug(o.id);
  /** Bahan kelengkapan (16/12/2026, pemilik): [kunci order.lengkap, nama, kategori Documents]. Kunci yang tiada dalam data diabaikan. */
  const SB_BAHAN = [["gambar", "Gambar Tapak", ""], ["suratArahan", "Surat Arahan Kaedah 3 DBKL"], ["submitDeraf", "Surat Submit Deraf + Acknowledgement"], ["deraf", "Deraf"],
    ["tapak", "Signboard Tapak Cadangan DBKL"], ["lamanWeb", "Signboard Laman Web DBKL", "Signboard Laman Web"], ["suratJawapan", "Surat Jawapan Kaedah 3 DBKL"],
    ["submitLaporan", "Surat Submit Laporan + Acknowledgement"], ["akhbarSoftcopy", "Iklan Akhbar Softcopy"], ["akhbar", "Keratan Akhbar"]].map(([k, nama, kat]) => ({ k, nama, kat: kat === undefined ? nama : kat }));
  /** Iklan Akhbar Softcopy: satu kategori, tiga medan PDF ikut bahasa (16/12/2026, pemilik). Bahasa dicatat dalam tajuk dokumen. */
  const AKHBAR_BAHASA = ["Bahasa Melayu", "Bahasa Inggeris", "Bahasa Cina"], KAT_SOFTCOPY = "Iklan Akhbar Softcopy";
  /** Dokumen yang sempat dimuat naik dengan kategori lama "Keratan Akhbar (Bahasa …)" dipapar di bawah Keratan Akhbar. */
  const katDok = (d) => (/^Keratan Akhbar \(/.test(d.kategori) ? "Keratan Akhbar" : d.kategori);
  const sbBahan = (o) => SB_BAHAN.filter((b) => o.lengkap && o.lengkap[b.k] !== undefined && o.lengkap[b.k] !== null).map((b) => Object.assign({ ada: o.lengkap[b.k] }, b));
  const sbBelum = (o) => sbBahan(o).filter((b) => !b.ada);
  const sbKurang = (o) => sbBelum(o).length > 0;
  /** Ringkasan kelengkapan: kiraan + nama bahan yang belum ada. */
  function sbTanda(o, panjang) {
    const semua = sbBahan(o); if (!semua.length) return '<span class="muted small">—</span>';
    const belum = sbBelum(o), n = semua.length - belum.length, had = panjang ? 0 : 2;
    return '<span class="sb-ringkas"><span class="sb-tanda ' + (belum.length ? "belum" : "ok") + ' tnum">' + (belum.length ? "○ " : "✓ ") + n + " / " + semua.length + "</span>" +
      (had && belum.length ? '<span class="small muted sb-belum" title="' + esc("Belum ada: " + belum.map((b) => b.nama).join(", ")) + '">' + belum.slice(0, had).map((b) => "<span>" + esc(b.nama) + "</span>").join(", ") + (belum.length > had ? " +" + (belum.length - had) : "") + "</span>" : "") + "</span>";
  }
  const sbIkon = (ada) => '<span class="sb-tanda ' + (ada ? "ok" : "belum") + '" role="img" aria-label="' + (ada ? "Ada" : "Belum ada") + '">' + (ada ? "✓" : "○") + "</span>";
  /** Senarai semak dalam fail: satu baris setiap bahan, dengan fail dan butang muat naik. PDF boleh dilepaskan terus pada baris. */
  function sbSenaraiHtml(o) {
    return '<ul class="sb-senarai" id="sb-dok" data-id="' + esc(o.id) + '" data-ref="' + esc(sbRef(o)) + '">' + sbBahan(o).filter((b) => b.kat).map((b) =>
      '<li data-sb-kat="' + esc(b.kat) + '"><span data-sb-ikon="' + b.k + '">' + sbIkon(b.ada) + '</span><div class="sb-bahan"><b>' + esc(b.nama) + "</b>" +
      '<div class="sb-fail small muted" data-kat="' + esc(b.kat) + '" role="status">Memuatkan dokumen…</div>' +
      '<div class="sb-tp" data-sb-tp="' + b.k + '">' + sbTpHtml(o, b) + "</div></div>" +
      '<div class="sb-btns">' + (b.k === "akhbar" ? btn("Imbas", "imbas-mula", "small", ' data-id="' + esc(o.id) + '" aria-label="Imbas keratan akhbar"') : "") +
      btn("+ PDF", "sb-dok", "small", ' data-id="' + esc(o.id) + '" data-kat="' + esc(b.kat) + '" aria-label="' + esc("Tambah PDF " + b.nama) + '"') + "</div></li>").join("") +
      '<li class="sb-lain" hidden><span></span><div class="sb-bahan"><b>Dokumen lain</b><div class="sb-fail small muted" data-kat="*"></div></div></li></ul>';
  }
  function sbSenaraiSedia(id) {
    const ul = document.getElementById("sb-dok"); if (!ul) return;
    const baris = (ev) => ev.target.closest && ev.target.closest("li[data-sb-kat]");
    ul.addEventListener("dragover", (ev) => { if (!adaFail(ev)) return; ev.preventDefault(); ul.querySelectorAll(".lepas").forEach((x) => x.classList.remove("lepas")); const li = baris(ev); if (li) li.classList.add("lepas"); });
    ul.addEventListener("dragleave", (ev) => { if (!ul.contains(ev.relatedTarget)) ul.querySelectorAll(".lepas").forEach((x) => x.classList.remove("lepas")); });
    ul.addEventListener("drop", (ev) => { const li = baris(ev); if (!li || !adaFail(ev)) return; ev.preventDefault(); li.classList.remove("lepas"); sbDokTambah(id, li.dataset.sbKat, 0, [...ev.dataTransfer.files]); });
  }
  /** Kemas kini tanda dan status dalam fail yang sedang dibuka. */
  function sbKemasTanda(o) {
    sbBahan(o).forEach((b) => { const x = modal.querySelector('[data-sb-ikon="' + b.k + '"]'); if (x) x.innerHTML = sbIkon(b.ada); });
    const t = modal.querySelector(".sb-ringkas"); if (t) t.outerHTML = sbTanda(o, true);
    const s = document.getElementById("sb-status-fail"); if (s) s.innerHTML = sbBadge(o);
    sbBahan(o).forEach((b) => { const x = modal.querySelector('[data-sb-tp="' + b.k + '"]'); if (x) x.innerHTML = sbTpHtml(o, b); });
  }
  /** 17/12/2026 (pemilik): bahan yang tidak perlukan PDF boleh ditanda dan dikira lengkap. Hilang bila PDF dimuat naik. Hanya jika backend menyokong (o.tanda). */
  function sbTpHtml(o, b) {
    const k = o.tanda && o.tanda[b.k]; if (!o.tanda || (b.ada && !k)) return "";
    return '<label class="check-row"><input type="checkbox" class="sb-tp-cek" data-k="' + b.k + '"' + (k ? " checked" : "") + "> <span>" + (b.k === "akhbar" ? "Keratan akhbar selesai (tanpa muat naik PDF)" : "Tidak perlu PDF (kira sebagai lengkap)") + "</span></label>" +
      (k ? '<p class="small muted"><span>Ditanda oleh</span> <span data-no-tr>' + esc(namaPapar(k.oleh || "—")) + (k.pada ? " · " + esc(dkTarikh(k.pada)) : "") + "</span></p>" : "");
  }
  function sbTpSedia(id) {
    const ul = document.getElementById("sb-dok"); if (!ul) return;
    ul.addEventListener("change", (ev) => {
      const c = ev.target; if (!c.matches(".sb-tp-cek")) return;
      const siap = c.checked; ul.querySelectorAll(".sb-tp-cek").forEach((x) => { x.disabled = true; });
      LIVE.api("signboard.tanda", { sb_id: id, bahan: c.dataset.k, siap: siap }).then(() => {
        toast(siap ? "Ditanda lengkap tanpa PDF." : "Tanda dibatalkan.");
        return LIVE.api("ops.signboard.list").then((r) => {
          LD.order = r.order; LD.sbPadam = !!r.bolehPadam; LD.at.order = r.dikemasKini;
          if (["dbkl", "operations"].includes(currentRoute())) refresh();
          const o = LD.order.find((x) => x.id === id); if (!o || !ul.isConnected) return;
          sbKemasTanda(o); sbDokMuat(ul.dataset.ref);
        }).catch((e) => toast(e.message || "Gagal memuat semula."));
      }, (e) => { c.checked = !siap; toast(e.message || "Gagal menyimpan tanda."); })
        .finally(() => ul.querySelectorAll(".sb-tp-cek").forEach((x) => { x.disabled = false; }));
    });
  }
  /** Muat semula senarai fail tanpa mengosongkan paparan, kemudian jalankan `lepas`. */
  function sbSegar(lepas) {
    LIVE.api("ops.signboard.list").then((o) => { LD.order = o.order; LD.sbPadam = !!o.bolehPadam; LD.at.order = o.dikemasKini; if (["dbkl", "operations"].includes(currentRoute())) refresh(); if (lepas) lepas(); })
      .catch((e) => toast(e.message || "Gagal memuat semula."));
  }
  function viewDbklLive() {
    const gate = liveGate("order"); if (gate) return pageHead("DBKL Signboard", "Fail signboard Kaedah 3A dan 3B.") + gate;
    if (!f("sb.st")) state.filters["sb.st"] = "Semua";
    const kata = f("sb.q").toLowerCase().split(/\s+/).filter(Boolean), st = f("sb.st");
    const belumLengkap = sbKurang;
    const all = LD.order.filter((o) => (st === "Semua" || (st === "Aktif" ? o.status !== "SELESAI" : st === "Selesai" ? o.status === "SELESAI" : belumLengkap(o))) &&
      kata.every((w) => [o.id, o.tetuan, o.rujukanJprb, o.kaedah, o.lokasi, o.tajuk].join(" ").toLowerCase().includes(w)));
    return pageHead("DBKL Signboard", "Satu fail untuk setiap signboard: gambar, surat, deraf, signboard dan akhbar di satu tempat. " + liveStamp("order"),
      btn("Jana Gambar Signboard", "gsb-mula") + " " + btn("Keratan Akhbar", "akh-borang") + " " + btn("+ Fail Signboard", "sb-borang", "primary")) +
      '<div class="toolbar">' + searchBox("sb.q", "Cari Tetuan, JPRB, tajuk") + chips("sb.st", ["Semua", "Aktif", "Selesai", "Belum lengkap"]) + "</div>" +
      '<section class="panel">' + panelHead("Fail Signboard", all.length + " daripada " + LD.order.length + " fail", "", liveTagDev) + table([
        { h: "ID", r: (o) => '<button type="button" class="text-link tnum" data-action="live-order" data-id="' + esc(o.id) + '">' + esc(o.id) + "</button>" },
        { h: "Tarikh pasang", r: (o) => '<span class="tnum">' + esc(o.tarikhOrder || "—") + "</span>" },
        { h: "Tetuan", r: (o) => esc(o.tetuan || "—") },
        { h: "JPRB", r: (o) => esc(o.rujukanJprb || "—") },
        { h: "Kaedah", r: (o) => esc(o.kaedah || "—") },
        { h: "Kelengkapan", r: (o) => sbTanda(o) },
        { h: "Status", r: (o) => sbBadge(o) }
      ].concat(LD.sbPadam ? [{ h: "", r: (o) => '<button type="button" class="btn btn-bahaya small" data-action="sb-padam" data-id="' + esc(o.id) + '" aria-label="Buang fail ' + esc(o.id) + '" title="Buang fail signboard">' + icon("trash") + "</button>" }] : []), all, empty(LD.order.length ? "Tiada fail sepadan." : "Belum ada fail signboard. Klik + Fail Signboard untuk mula.")) + "</section>";
  }
  function openLiveOrder(id) {
    const o = (LD.order || []).find((x) => x.id === id); if (!o) return;
    if (!LD.program && !LD.err.program) liveLoad("program"); // perlu untuk pautan dokumen ke projek
    openInfo({ title: o.id + " · " + (o.tetuan || ""), body: detailList([["Tetuan", esc(o.tetuan || "—")], ["No. Rujukan JPRB", esc(o.rujukanJprb || "—")], ["Kaedah", esc(o.kaedah || "—")],
        ["Tarikh pasang", esc(o.tarikhOrder || "—")], ["Lokasi", esc(o.lokasi || "—")], ["Status", '<span id="sb-status-fail" data-id="' + esc(o.id) + '">' + sbBadge(o) + "</span>"], ["Kelengkapan", sbTanda(o, true)], ["Didaftar oleh", esc(o.staf || "—")]]) +
      (o.tajuk ? '<p class="sub-head" style="margin-top:12px">Tajuk projek</p><p class="small" style="white-space:pre-line">' + esc(o.tajuk) + "</p>" : "") +
      (o.catatan ? '<p class="sub-head" style="margin-top:12px">Catatan</p><p class="small" style="white-space:pre-line">' + esc(o.catatan) + "</p>" : "") +
      '<p class="small" style="margin-top:12px">' + btn("Sunting", "sb-borang", "", ' data-id="' + esc(o.id) + '"') + " " + btn("Buka projek (tugasan)", "sb-projek", "", ' data-ref="' + esc(sbRef(o)) + '"') +
      (LD.sbPadam ? " " + btn("Padam fail", "sb-padam", "danger", ' data-id="' + esc(o.id) + '"') : "") + "</p>" +
      '<h3 class="sub-head" style="margin-top:16px">Dokumen (PDF)</h3><p class="small muted">Seret PDF ke baris yang betul, atau tekan + PDF. Jika bahan itu tidak perlukan PDF, tandakan kotaknya.</p>' + sbSenaraiHtml(o) +
      '<h3 class="sub-head" style="margin-top:16px">' + (o.lengkap ? '<span data-sb-ikon="gambar">' + sbIkon(o.lengkap.gambar) + "</span> " : "") + 'Gambar Signboard</h3><div id="galeri-foto" data-order="' + esc(o.id) + '"><p class="small muted" role="status">Memuatkan gambar…</p></div>',
      actions: btn("Laporan Penuh (PDF)", "sb-penuh", "", ' data-id="' + esc(o.id) + '"') + " " + btn("Jana Gambar (PPTX / PDF)", "sb-laporan", "", ' data-id="' + esc(o.id) + '"') + " " + (o.kaedah === "3B" ? "" : btn("Keratan Akhbar", "akh-borang", "", ' data-tetuan="' + esc(o.tetuan || "") + '" data-jprb="' + esc(o.rujukanJprb || "") + '" data-tarikh="' + esc(o.tarikhPasang || "") + '"') + " ") +
        btn("+ Tambah Gambar", "foto-tambah", "primary", ' data-id="' + esc(o.id) + '"') });
    fotoMuat(o.id);
    sbDokMuat(sbRef(o)); sbTpSedia(o.id); sbSenaraiSedia(o.id);
  }
  /** Senarai dokumen fail (Documents, rujukan PROJEK = ORD-<id>). Tunggu DK.list jika belum dimuat. */
  function sbDokMuat(ref, cubaan) {
    const el = document.querySelector('#sb-dok[data-ref="' + ref + '"]'); if (!el) return;
    const tempat = [...el.querySelectorAll(".sb-fail")];
    if (DK.err) { tempat.forEach((t) => { t.textContent = t.dataset.kat === "*" ? "" : DK.err; }); return; }
    if (!DK.list) { dkLoad(); if ((cubaan || 0) < 40) setTimeout(() => sbDokMuat(ref, (cubaan || 0) + 1), 500); return; }
    const docs = DK.list.filter((d) => d.rujukan_jenis === "PROJEK" && d.rujukan === ref && !d.tersembunyi).sort(sbSusunDok), dikenali = tempat.map((t) => t.dataset.kat);
    tempat.forEach((t) => {
      const milik = docs.filter((d) => (t.dataset.kat === "*" ? !dikenali.includes(katDok(d)) : katDok(d) === t.dataset.kat));
      if (t.dataset.kat === "*") t.closest("li").hidden = !milik.length;
      t.innerHTML = milik.length ? milik.map((d) => '<div class="sb-dok-baris">' + (d.bolehUbah ? '<input type="checkbox" class="sb-dok-cek" value="' + esc(d.doc_id) + '"' + (sbSalinan(milik).includes(d.doc_id) ? " data-salinan" : "") + ' aria-label="' + esc("Pilih " + d.tajuk) + '">' : "") + '<div><button type="button" class="text-link" data-action="dk-lihat" data-id="' + esc(d.doc_id) + '">' + esc(d.tajuk) + "</button> <span>" + (t.dataset.kat === "*" ? esc(d.kategori) + " · " : "") + (d.jenis === "PDF" && d.saiz_bait ? esc(dkSaiz(d.saiz_bait)) : "Pautan") + " · " + esc(namaPapar(d.oleh || "")) + " · " + esc(dkTarikh(d.updated_at || d.created_at)) + "</span></div></div>").join("") + sbPilihHtml(milik)
        : t.parentElement.querySelector(".sb-tp-cek:checked") ? "" : "Belum ada PDF";
    });
  }
  /** Salinan berulang: tajuk dan saiz (bait) sama. Yang pertama dimuat naik dikekalkan. */
  function sbSalinan(docs) {
    const ada = {}, out = [];
    docs.forEach((d) => { if (d.jenis !== "PDF" || !d.saiz_bait) return; const k = [d.kategori, d.tajuk, d.saiz_bait].join("|"); if (ada[k]) out.push(d.doc_id); else ada[k] = 1; });
    return out;
  }
  /** Bar tindakan di bawah senarai fail: muncul apabila ada fail dipilih, atau ada salinan berulang. */
  function sbPilihHtml(docs) {
    const boleh = docs.filter((d) => d.bolehUbah); if (!boleh.length) return "";
    const n = sbSalinan(docs).filter((id) => boleh.some((d) => d.doc_id === id)).length;
    return '<div class="sb-pilih">' + (n ? btn("Pilih " + n + " salinan berulang", "sb-dok-salinan", "small") : "") + '<button type="button" class="btn small danger" data-action="sb-dok-buang" hidden></button></div>';
  }
  function sbPilihKemas(t) {
    const n = t.querySelectorAll(".sb-dok-cek:checked").length, b = t.querySelector('[data-action="sb-dok-buang"]');
    if (b) { b.hidden = !n; b.textContent = "Buang " + n + " fail dipilih"; }
  }
  document.addEventListener("change", (ev) => { if (ev.target.matches && ev.target.matches(".sb-dok-cek")) sbPilihKemas(ev.target.closest(".sb-fail")); });
  /** Buang = docs.hide sedia ada (disorok, direkod dalam audit; SUPER ADMIN boleh papar semula melalui Documents). */
  async function sbDokBuang(t) {
    const ul = t.closest("#sb-dok"), ref = ul.dataset.ref, id = ul.dataset.id, pilih = [...t.querySelectorAll(".sb-dok-cek:checked")].map((x) => (DK.list || []).find((d) => d.doc_id === x.value)).filter(Boolean);
    if (!pilih.length || !window.confirm("Buang " + pilih.length + " fail ini?\n\n" + pilih.map((d) => "• " + d.tajuk).join("\n") + "\n\nSUPER ADMIN boleh memaparkannya semula melalui Documents.")) return;
    t.querySelectorAll("input, button").forEach((x) => { x.disabled = true; });
    let ok = 0, ralat = "";
    for (const d of pilih) { try { await LIVE.api("docs.hide", { doc_id: d.doc_id, sebab: "Dibuang dari fail signboard " + id, papar: false }); d.tersembunyi = true; ok++; } catch (e) { ralat = e.message || "Ralat."; } }
    toast(ok === pilih.length ? ok + " fail dibuang." : ok + " daripada " + pilih.length + " fail dibuang. " + ralat);
    sbDokMuat(ref);
    if (ok) sbSegar(() => { const o = LD.order.find((x) => x.id === id); if (o && document.querySelector('#sb-dok[data-ref="' + ref + '"]')) sbKemasTanda(o); });
  }
  const sbSusunDok = (a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.doc_id).localeCompare(String(b.doc_id));
  const sbTajukDok = (o, kat) => ((kat === "Keratan Akhbar" ? "THE SUN, UM DAN NANYANG " : kat === "Signboard Laman Web" ? "SIGNBOARD LAMAN WEB DBKL " : kat.toUpperCase() + " ") + gsbTetuan(o) + (kat === "Keratan Akhbar" && o.tarikhOrder ? " " + o.tarikhOrder.replace(/\//g, ".") : "")).slice(0, 150);
  /** Muat naik PDF ke Documents, dipaut ke projek fail ini. Tunggu senarai Program (untuk pemilih projek). */
  function sbDokTambah(id, kat, cubaan, fail) {
    const o = (LD.order || []).find((x) => x.id === id); if (!o) return;
    if (!LD.program && !LD.err.program && (cubaan || 0) < 30) { if ((cubaan || 0) === 0) toast("Menyediakan…"); liveLoad("program"); setTimeout(() => sbDokTambah(id, kat, (cubaan || 0) + 1, fail), 500); return; }
    dkBorang(null, sbRef(o), kat, () => sbSegar(() => openLiveOrder(id)));
    const tj = modal.querySelector("[name=tajuk]");
    if (tj && !tj.value) tj.value = sbTajukDok(o, kat);
    if (fail && fail.length) { if (kat === KAT_SOFTCOPY) toast("Lepaskan PDF ke ruang bahasa yang betul dalam borang ini."); else isiFail(modal.querySelector("[name=fail]"), fail); }
  }
  /* ========== Imbas keratan akhbar (17/12/2026, pemilik) ==========
   * Gambar → potong empat sudut kertas (dicari automatik, boleh dilaras) → luruskan + cerahkan → halaman PDF A4 → Documents "Keratan Akhbar".
   * Semua pemprosesan dalam pelayar (imbas.js, pdf-lib). IM kekal jika tetingkap tertutup, supaya halaman yang sudah diimbas tidak hilang. */
  const IM_MAKS = 15, IM_GAYA = [["dokumen", "Dokumen"], ["hitam", "Hitam putih"], ["asal", "Asal"]];
  let IM = null; // { id, banyak, hal: [{ jpg, kecil, w, h, a4, g, q, gaya, semak }], giliran: [File], kini: { kanvas, img, q, gaya, hasil }, resit: imbasan resit, siap() }
  const imPilihHtml = () => (rsTelefon() ? '<label class="btn primary">' + icon("kamera") + '<b>Ambil gambar</b><input type="file" class="sr" data-rs-fail accept="image/*" capture="environment"></label>' : "") +
    '<label class="btn">' + icon("muatnaik") + '<b>Pilih gambar</b><input type="file" class="sr" data-rs-fail accept="image/*"' + (IM.banyak ? " multiple" : "") + "></label>";
  function imModal(tajuk, body, actions) { openInfo({ title: tajuk, body: body, actions: actions }); modal.querySelector(".modal-body").classList.add("im");
    const r = IM; if (r && r.resit) setTimeout(() => modal.addEventListener("close", () => setTimeout(() => { if (IM === r && !modal.open) r.siap(true); }, 0), { once: true }), 0); // ditutup di tengah jalan: isian resit tidak hilang
  }
  const imKlik = (sel, fn) => { const x = modal.querySelector(sel); if (x) x.addEventListener("click", fn); };
  async function imMula(id) {
    if (!LD.order || !LD.order.some((x) => x.id === id)) return;
    try { await muatSkrip("imbas.js"); } catch (e) { toast(e.message); return; }
    if (!IM || IM.resit || IM.id !== id) IM = { id: id, banyak: true, hal: [], giliran: [], kini: null };
    IM.sunting = null; if (!IM.sibuk) { IM.kini = null; if (!IM.banyak) IM.giliran = []; }
    imSenarai(); if (IM.giliran.length && !IM.sibuk) imAuto(); // sambung giliran yang tergendala
  }
  const imHalHtml = () => IM.hal.map((h, i) => '<li class="rs-hal"><button type="button" class="im-hal" data-im-laras="' + i + '" aria-label="Laras halaman ' + (i + 1) + '"><img src="' + h.kecil + '" alt="Halaman ' + (i + 1) + '"><span class="im-no">' + (i + 1) + "</span>" + (h.semak ? '<span class="im-semak">Semak tepi</span>' : "") + '</button><button type="button" class="icon-btn" data-im-buang="' + i + '" aria-label="Buang halaman ' + (i + 1) + '">' + icon("close") + "</button></li>").join("");
  const imStatus = () => (IM.sibuk ? "Memproses gambar… tinggal " + (IM.giliran.length + 1) : "");
  /** Langkah 1 dan 4: pilihan Satu / Banyak, halaman yang sudah diimbas, tajuk dan simpan. */
  function imSenarai() {
    const o = LD.order.find((x) => x.id === IM.id), n = IM.hal.length, b = IM.banyak, kunci = IM.sibuk ? " disabled" : "";
    imModal("Imbas Keratan Akhbar", '<div class="im-alat"><div class="suara-bahasa" role="group" aria-label="Cara imbas">' + [["", "Satu halaman"], ["1", "Banyak halaman"]].map(([k, t]) => '<button type="button" data-im-cara="' + k + '" aria-pressed="' + (!!k === !!b) + '"' + (IM.sibuk || (!k && n > 1) ? " disabled" : "") + "><span>" + t + "</span></button>").join("") + "</div>" + (b ? '<span class="small muted tnum im-kira">' + n + " / " + IM_MAKS + "</span>" : "") + "</div>" +
      '<p class="small muted">' + (n ? (b ? "Semua halaman disimpan sebagai satu PDF. Tekan gambar untuk laras tepi atau rupa." : "Halaman sedia untuk disimpan sebagai PDF. Tekan gambar untuk laras semula.") : b ? "Pilih semua gambar sekali gus, atau ambil satu demi satu. Latar dibuang automatik dan semuanya menjadi satu PDF." : "Ambil satu gambar, laras tepinya, kemudian simpan sebagai PDF.") + "</p>" +
      '<p class="rs-baca sibuk im-status" role="status"' + (IM.sibuk ? "" : " hidden") + ">" + imStatus() + "</p>" + '<ul class="rs-halaman">' + imHalHtml() + "</ul>" +
      (IM.sibuk || n >= (b ? IM_MAKS : 1) ? "" : '<div class="rs-tambah">' + imPilihHtml() + "</div>") +
      (n && !IM.sibuk ? '<div class="field" style="margin-top:16px"><label for="im-tajuk">Tajuk dokumen</label><input id="im-tajuk" type="text" maxlength="150" value="' + esc(IM.tajuk || sbTajukDok(o, "Keratan Akhbar")) + '"></div>' : ""),
      '<button type="button" class="btn" id="im-kembali">Kembali ke fail</button> ' + (n ? '<button type="button" class="btn primary" id="im-simpan"' + kunci + ">Simpan PDF</button> " : ""));
    const body = modal.querySelector(".im");
    rsDengarFail(body, (l) => {
      if (IM.sibuk) return;
      const g = l.filter((x) => !/pdf/i.test(x.type)), muat = (IM.banyak ? IM_MAKS : 1) - IM.hal.length; if (g.length < l.length) toast("Untuk fail PDF, guna butang + PDF dalam fail signboard.");
      if (g.length > muat) toast(IM.banyak ? "Maksimum " + IM_MAKS + " halaman untuk satu PDF." : "Pilih Banyak halaman untuk lebih daripada satu gambar.");
      IM.giliran = g.slice(0, Math.max(0, muat)); if (!IM.giliran.length) return;
      if (IM.banyak) imAuto(); else imSeterusnya();
    });
    const t = modal.querySelector("#im-tajuk"); if (t) t.addEventListener("input", () => { IM.tajuk = t.value; });
    body.addEventListener("click", (ev) => {
      const c = ev.target.closest("[data-im-cara]"); if (c) { IM.banyak = !!c.dataset.imCara; imSenarai(); return; }
      if (IM.sibuk) return;
      const x = ev.target.closest("[data-im-buang]"), l = ev.target.closest("[data-im-laras]");
      if (x) { if (window.confirm("Buang halaman ini?")) { IM.hal.splice(+x.dataset.imBuang, 1); imSenarai(); } } else if (l) imLaras(+l.dataset.imLaras);
    });
    imKlik("#im-kembali", () => openLiveOrder(IM.id)); imKlik("#im-simpan", (ev) => imSimpan(ev.currentTarget));
  }
  async function imMuat(g) {
    const url = await fotoMampat(g, 2800, .93), im = await new Promise((ok, x) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => x(new Error("Fail bukan gambar yang boleh dibaca.")); i.src = url; });
    const k = document.createElement("canvas"); k.width = im.width; k.height = im.height; const c = k.getContext("2d", { willReadFrequently: true }); c.drawImage(im, 0, 0);
    return { g: g, kanvas: k, img: { data: c.getImageData(0, 0, k.width, k.height).data, w: k.width, h: k.height }, q: null, gaya: "dokumen", putar: 0 };
  }
  function imKanvas(h) { const k = document.createElement("canvas"); k.width = h.w; k.height = h.h; k.getContext("2d").putImageData(new ImageData(h.data, h.w, h.h), 0, 0); return k; }
  /** Kanvas siap → JPEG (bawah ~0.8 MB) + gambar kecil untuk senarai. Gambar asal (g) dan sudut disimpan supaya halaman boleh dilaras semula. */
  function imHalaman(x, k) {
    let jpg = ""; for (const m of [.85, .75, .65, .55, .45]) { jpg = k.toDataURL("image/jpeg", m); if (jpg.length * .75 < 8e5) break; }
    const s = Math.min(1, 420 / k.height), t = document.createElement("canvas"); t.width = Math.max(1, Math.round(k.width * s)); t.height = Math.round(k.height * s); const c = t.getContext("2d"); c.imageSmoothingQuality = "high"; c.drawImage(k, 0, 0, t.width, t.height);
    return { jpg: jpg, kecil: t.toDataURL("image/jpeg", .8), w: k.width, h: k.height, a4: x.lurus.a4, g: x.g, q: x.q, gaya: x.gaya };
  }
  /** Banyak halaman: setiap gambar dipotong dan dicerahkan sendiri. Tepi tidak jelas = seluruh gambar dikekalkan dan ditanda "Semak tepi". */
  async function imAuto() {
    const r = IM; r.sibuk = true; imSenarai();
    while (r.giliran.length) {
      const g = r.giliran.shift();
      const st = IM === r && modal.querySelector(".im-status"); if (st) st.textContent = imStatus();
      try {
        const x = await imMuat(g); await new Promise((ok) => setTimeout(ok, 20)); // beri peluang skrin dikemas kini
        if (IM !== r) { r.giliran.unshift(g); break; } // imbasan lain dibuka; disambung bila skrin ini dibuka semula
        r.kini = x; imCari(); if (!x.jumpa) x.q = imPenuh(x.kanvas);
        x.lurus = imLurus(x.q); const k = imKanvas(imRupa(x.lurus, x.gaya)), h = imHalaman(x, k); h.semak = !x.jumpa; r.hal.push(h); r.kini = null;
        x.kanvas.width = k.width = 0; // lepaskan memori telefon
        const ul = modal.querySelector(".im .rs-halaman"), n = modal.querySelector(".im-kira"); if (ul && n) { ul.innerHTML = imHalHtml(); n.textContent = r.hal.length + " / " + IM_MAKS; }
      } catch (e) { toast(e.message || "Gambar tidak dapat dibaca."); }
    }
    r.sibuk = false; if (IM === r && modal.open && modal.querySelector(".im-status")) imSenarai();
  }
  async function imLaras(i) {
    const r = IM, h = r.hal[i]; if (!h || r.memuat) return; r.memuat = true;
    try { const x = await imMuat(h.g); if (IM !== r || !modal.open || !modal.querySelector(".im-status")) return; x.q = h.q; x.gaya = h.gaya; x.jumpa = !h.semak; r.kini = x; r.sunting = i; imPotong(); } catch (e) { toast(e.message); } finally { r.memuat = false; }
  }
  async function imSeterusnya() {
    const g = IM.giliran.shift(); if (!g) { IM.kini = null; if (IM.resit) IM.siap(); else imSenarai(); return; }
    try {
      const r = IM, x = await imMuat(g); if (IM !== r) return; r.kini = x;
      imCari(); imPotong();
    } catch (e) { toast(e.message || "Gambar tidak dapat dibaca."); imSeterusnya(); }
  }
  const imPenuh = (k) => [[0, 0], [k.width, 0], [k.width, k.height], [0, k.height]];
  function imCari() {
    const x = IM.kini, K = x.kanvas, s = Math.min(1, 320 / Math.max(K.width, K.height));
    let a = K; // kecilkan berperingkat supaya corak halus tidak menjadi bunyi
    while (a.width * .5 > K.width * s) { const t = document.createElement("canvas"); t.width = Math.round(a.width / 2); t.height = Math.round(a.height / 2); t.getContext("2d").drawImage(a, 0, 0, t.width, t.height); a = t; }
    const k = document.createElement("canvas"); k.width = Math.round(K.width * s); k.height = Math.round(K.height * s);
    const c = k.getContext("2d"); c.drawImage(a, 0, 0, k.width, k.height);
    const q = window.SCE_IMBAS.cariTepi({ data: c.getImageData(0, 0, k.width, k.height).data, w: k.width, h: k.height }, !!IM.resit);
    x.jumpa = !!q; x.putar = 0;
    const s2 = Math.min(1, 1400 / Math.max(K.width, K.height)); // tepi dihaluskan pada imej lebih besar supaya latar tidak tertinggal
    if (q) { k.width = Math.round(K.width * s2); k.height = Math.round(K.height * s2); c.drawImage(K, 0, 0, k.width, k.height); }
    x.q = q ? window.SCE_IMBAS.halusi({ data: c.getImageData(0, 0, k.width, k.height).data, w: k.width, h: k.height }, q.map((p) => [p[0] / s * s2, p[1] / s * s2]), Math.max(6, Math.round(3 * s2 / s))).map((p) => [Math.min(K.width, p[0] / s2), Math.min(K.height, p[1] / s2)]) : imPenuh(K).map((p) => [p[0] + (p[0] ? -.08 : .08) * K.width, p[1] + (p[1] ? -.08 : .08) * K.height]);
  }
  /** Langkah 2: laras empat sudut (atau tengah sisi) pada kertas. */
  function imPotong() {
    const x = IM.kini, K = x.kanvas, edit = IM.sunting != null, nama = ["Sudut kiri atas", "Sudut kanan atas", "Sudut kanan bawah", "Sudut kiri bawah"];
    imModal("Laras tepi kertas", '<p class="small muted" role="status">' + (x.jumpa ? "Tepi kertas dijumpai. Laras bulatan jika belum tepat." : "Tepi kertas tidak jelas. Seret bulatan ke empat sudut kertas.") + '</p><div class="im-potong"><div class="im-bingkai"><svg viewBox="0 0 ' + K.width + " " + K.height + '" preserveAspectRatio="none" aria-hidden="true"><path class="im-luar"></path><polygon></polygon></svg>' +
      nama.map((n, i) => '<span class="im-sisi" data-s="' + i + '"></span>').join("") + nama.map((n, i) => '<button type="button" class="im-sudut" data-i="' + i + '" aria-label="' + n + '"></button>').join("") +
      '<canvas class="im-kanta" width="120" height="120" hidden></canvas></div></div><div class="im-alat"><button type="button" class="btn small" id="im-auto">Cari tepi semula</button><button type="button" class="btn small" id="im-penuh">Seluruh gambar</button></div>',
      '<button type="button" class="btn" id="im-batal">' + (edit ? "Batal" : "Batal gambar ini") + '</button> <button type="button" class="btn primary" id="im-terus">Seterusnya</button> ');
    const b = modal.querySelector(".im-bingkai"), poli = b.querySelector("polygon"), luar = b.querySelector(".im-luar"), kanta = b.querySelector(".im-kanta");
    K.className = "im-gambar"; b.prepend(K); b.style.aspectRatio = K.width + " / " + K.height; b.style.setProperty("--n", K.width / K.height);
    const had = (v, m) => Math.max(0, Math.min(m, v));
    const lukis = () => {
      const t = x.q.map((p) => p.map(Math.round).join(",")); poli.setAttribute("points", t.join(" ")); luar.setAttribute("d", "M0,0H" + K.width + "V" + K.height + "H0ZM" + t.join("L") + "Z");
      const letak = (el, p) => { el.style.left = p[0] / K.width * 100 + "%"; el.style.top = p[1] / K.height * 100 + "%"; };
      b.querySelectorAll(".im-sudut").forEach((el) => letak(el, x.q[+el.dataset.i]));
      b.querySelectorAll(".im-sisi").forEach((el) => { const i = +el.dataset.s, a = x.q[i], c = x.q[(i + 1) % 4]; letak(el, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]); });
    };
    const cembung = (q) => q.every((p, i) => { const r = q[(i + 1) % 4], s = q[(i + 2) % 4]; return (r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0]) > 0; });
    const gerak = (idx, dx, dy) => { const q = x.q.map((p, i) => (idx.includes(i) ? [had(p[0] + dx, K.width), had(p[1] + dy, K.height)] : p)); if (cembung(q)) { x.q = q; lukis(); } };
    const kantaPapar = (i) => { // pembesar: jari menutup sudut
      const p = x.q[i], r = K.width / b.clientWidth * 30, c = kanta.getContext("2d"); kanta.hidden = false; kanta.classList.toggle("kanan", p[0] < K.width / 2);
      c.fillStyle = "#000"; c.fillRect(0, 0, 120, 120); c.drawImage(K, p[0] - r, p[1] - r, 2 * r, 2 * r, 0, 0, 120, 120);
      c.strokeStyle = "#12A996"; c.lineWidth = 2; c.beginPath(); c.moveTo(60, 40); c.lineTo(60, 80); c.moveTo(40, 60); c.lineTo(80, 60); c.stroke();
    };
    let seret = null;
    b.addEventListener("pointerdown", (ev) => {
      const a = ev.target.closest(".im-sudut, .im-sisi"); if (!a) return; ev.preventDefault();
      const sudut = a.matches(".im-sudut"), i = +(sudut ? a.dataset.i : a.dataset.s); seret = { idx: sudut ? [i] : [i, (i + 1) % 4], x: ev.clientX, y: ev.clientY };
      try { b.setPointerCapture(ev.pointerId); } catch (e) { /* penuding sudah tamat */ }
      if (sudut) { a.focus({ preventScroll: true }); kantaPapar(i); }
    });
    b.addEventListener("pointermove", (ev) => { if (!seret) return; const s = K.width / b.clientWidth; gerak(seret.idx, (ev.clientX - seret.x) * s, (ev.clientY - seret.y) * s); seret.x = ev.clientX; seret.y = ev.clientY; if (seret.idx.length === 1) kantaPapar(seret.idx[0]); });
    const lepas = () => { seret = null; kanta.hidden = true; }; b.addEventListener("pointerup", lepas); b.addEventListener("pointercancel", lepas);
    b.addEventListener("keydown", (ev) => {
      const a = ev.target.closest(".im-sudut"), v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!a || !v) return;
      ev.preventDefault(); const n = K.width / 200 * (ev.shiftKey ? 5 : 1); gerak([+a.dataset.i], v[0] * n, v[1] * n);
    });
    imKlik("#im-auto", () => { imCari(); if (!x.jumpa) toast("Tepi kertas tidak jelas. Seret bulatan ke empat sudut kertas."); lukis(); });
    imKlik("#im-penuh", () => { x.q = imPenuh(K); lukis(); });
    imKlik("#im-batal", () => { if (edit) { IM.sunting = null; IM.kini = null; imSenarai(); } else imSeterusnya(); });
    imKlik("#im-terus", (ev) => { const t = ev.currentTarget; t.disabled = true; t.textContent = "Memproses…"; setTimeout(() => { x.lurus = imLurus(x.q); if (t.isConnected) imHasil(); }, 30); });
    lukis();
  }
  /** Rupa halaman: cerahkan, buang bayang (gagal kenal keratan = kaedah biasa), kemudian tajamkan resit. */
  function imRupa(lurus, gaya) {
    const I = window.SCE_IMBAS; if (gaya === "asal") return lurus;
    const cerah = I.tapis(lurus, "dokumen"), b = I.buangBayang(lurus, cerah, !!IM.resit), t = gaya === "hitam" ? I.tapis(b || lurus, "hitam") : b || cerah;
    return IM.resit ? I.tajam(t, 1.1) : t;
  }
  const imLurus = (q) => (IM.resit ? window.SCE_IMBAS.luruskan(IM.kini.img, q, 2600, true) : window.SCE_IMBAS.luruskan(IM.kini.img, q, 2000));
  /** Langkah 3: pilih rupa (Dokumen / Hitam putih / Asal), putar, kemudian guna halaman. */
  function imHasil() {
    const x = IM.kini, sudut = () => { const n = x.putar % 4; return x.q.map((p, i) => x.q[(i - n + 4) % 4]); }; // putar 90° = sudut digilir
    imModal("Semak halaman", '<div class="im-alat"><div class="suara-bahasa" role="group" aria-label="Rupa halaman">' + IM_GAYA.map(([k, n]) => '<button type="button" data-im-gaya="' + k + '"><span>' + n + "</span></button>").join("") + '</div><button type="button" class="btn small" id="im-putar">Putar</button></div><div class="im-hasil"></div>',
      '<button type="button" class="btn" id="im-undur">Laras semula</button> <button type="button" class="btn primary" id="im-guna">Guna halaman ini</button> ');
    const tempat = modal.querySelector(".im-hasil");
    const papar = () => {
      const k = imKanvas(imRupa(x.lurus, x.gaya)); k.setAttribute("role", "img"); k.setAttribute("aria-label", "Pratonton halaman"); tempat.replaceChildren(k); x.hasil = k;
      modal.querySelectorAll("[data-im-gaya]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.imGaya === x.gaya)));
    };
    modal.querySelectorAll("[data-im-gaya]").forEach((b) => b.addEventListener("click", () => { x.gaya = b.dataset.imGaya; papar(); }));
    imKlik("#im-putar", () => { x.putar++; x.lurus = imLurus(sudut()); papar(); });
    imKlik("#im-undur", () => { x.putar = 0; imPotong(); });
    imKlik("#im-guna", () => {
      const h = imHalaman(x, x.hasil); if (IM.sunting != null) { IM.hal[IM.sunting] = h; IM.sunting = null; IM.kini = null; imSenarai(); return; }
      IM.hal.push(h); imSeterusnya();
    });
    papar();
  }
  /** Jumlah halaman mesti muat dalam 5 MB: halaman yang berat dimampatkan semula ikut bahagian masing-masing. */
  async function imMuatSaiz(hal) {
    const had = 46e5, berat = (j) => j.length * .75; if (hal.reduce((n, h) => n + berat(h.jpg), 0) <= had) return hal;
    const out = [];
    for (const h of hal) {
      if (berat(h.jpg) <= had / hal.length) { out.push(h); continue; }
      const i = new Image(); await new Promise((ok, x) => { i.onload = ok; i.onerror = () => x(new Error("Halaman tidak dapat dibaca.")); i.src = h.jpg; });
      let jpg = h.jpg; for (const [s, m] of [[1, .65], [1, .5], [.85, .5], [.7, .5], [.6, .45]]) { const k = document.createElement("canvas"); k.width = Math.round(h.w * s); k.height = Math.round(h.h * s); k.getContext("2d").drawImage(i, 0, 0, k.width, k.height); jpg = k.toDataURL("image/jpeg", m); k.width = 0; if (berat(jpg) <= had / hal.length) break; }
      out.push(Object.assign({}, h, { jpg: jpg }));
    }
    return out;
  }
  async function imPdf(hal, tajuk) {
    await muatSkrip("pdf-lib.min.js");
    const pdf = await window.PDFLib.PDFDocument.create(); pdf.setTitle(tajuk); pdf.setProducer("SCE CENTRAL");
    for (const h of hal) {
      const g = await pdf.embedJpg(h.jpg), tegak = h.h >= h.w, P = 841.89, L = h.a4 ? 595.28 : P * Math.min(h.w, h.h) / Math.max(h.w, h.h), W = tegak ? L : P, H = tegak ? P : L;
      pdf.addPage([W, H]).drawImage(g, { x: 0, y: 0, width: W, height: H });
    }
    return pdf.saveAsBase64();
  }
  async function imSimpan(b) {
    const id = IM.id, o = LD.order.find((x) => x.id === id), tajuk = modal.querySelector("#im-tajuk").value.trim(); if (tajuk.length < 3) { toast("Tajuk wajib (min 3 aksara)."); return; }
    modal.querySelectorAll(".im button, .im input, .modal-foot button").forEach((x) => { x.disabled = true; }); b.textContent = "Menyimpan PDF…";
    try {
      const data = await imPdf(await imMuatSaiz(IM.hal), tajuk); if (data.length * .75 > DK_MAKS_PDF) throw new Error("PDF melebihi 5 MB. Buang satu halaman dan cuba lagi.");
      await LIVE.api("docs.save", { doc_id: "", cara: "PDF", tajuk: tajuk, kategori: "Keratan Akhbar", url: "", rujukan_jenis: "PROJEK", rujukan: sbRef(o), catatan: "", no_rujukan: "", data: data, mime: "application/pdf", nama_fail: tajuk + ".pdf" });
    } catch (e) { toast(e.message || "Gagal menyimpan PDF."); if (modal.open && b.isConnected) imSenarai(); return; }
    IM = null; toast("Keratan akhbar disimpan sebagai PDF."); DK.list = null; DK.err = null; dkLoad(); sbSegar(() => openLiveOrder(id));
  }
  function sbBorang(id, selepas) {
    const o = id ? (LD.order || []).find((x) => x.id === id) : null;
    openForm({ live: true, liveNota: "Disimpan dalam SCE CENTRAL. Status automatik: Selesai apabila semua bahan dalam senarai semak lengkap (3B tanpa akhbar), selainnya Aktif.", title: o ? "Sunting " + o.id : "Fail Signboard Baharu", submit: o ? "Simpan" : "Cipta fail", fields: [
      { name: "tetuan", label: "Tetuan", required: true, full: true, maxlength: 150, value: o ? o.tetuan : "" },
      { name: "kaedah", label: "Kaedah", type: "select", required: true, options: [["3A", "Kaedah 3A (signboard + akhbar)"], ["3B", "Kaedah 3B (signboard sahaja)"]], value: o ? o.kaedah : "3A" },
      { name: "jprb", label: "No. Rujukan JPRB (contoh 5327/2026)", maxlength: 60, value: o ? o.rujukanJprb : "" },
      { name: "tarikh_pasang", label: "Tarikh pasang", type: "date", value: o ? o.tarikhPasang : "" },
      { name: "lokasi", label: "Lokasi", full: true, maxlength: 200, value: o ? o.lokasi : "" },
      { name: "tajuk", label: "Tajuk projek (cadangan pembangunan)", type: "textarea", full: true, maxlength: 2000, value: o ? o.tajuk : "" },
      { name: "catatan", label: "Catatan", type: "textarea", full: true, maxlength: 1000, value: o ? o.catatan : "" }
    ], onSubmit: (v) => LIVE.api("signboard.save", Object.assign({ sb_id: o ? o.id : "" }, v)).then((r) => {
      toast(o ? "Fail dikemas kini." : "Fail " + r.sb_id + " dicipta."); sbSegar(() => (typeof selepas === "function" ? selepas(r.sb_id) : openLiveOrder(r.sb_id)));
    }) });
  }
  function sbPadam(id) {
    const o = (LD.order || []).find((x) => x.id === id); if (!o) return;
    openForm({ live: true, liveNota: "Fail ditanda DIPADAM dan disorok. Gambar dan dokumen dalam Drive tidak dibuang.", title: "Padam " + o.id + "?", submit: "Padam", fields: [
      { name: "sebab", label: "Sebab (pilihan)", full: true, maxlength: 300 },
      { name: "sah", label: "Saya pasti mahu padam fail " + o.id + " (" + (o.tetuan || "") + ").", type: "confirm", required: true }
    ], onSubmit: (v) => LIVE.api("signboard.padam", { sb_id: o.id, sebab: v.sebab || "" }).then(() => { toast("Fail " + o.id + " dipadam."); LD.order = (LD.order || []).filter((y) => y.id !== o.id); if (["dbkl", "operations"].includes(currentRoute())) refresh(); sbSegar(); }) });
  }
  /* ========== Penjana Gambar Signboard (PPTX + PDF), 26/11/2026 ========== */
  /* Ikut template pemilik "GAMBAR <tarikh>.pptx": setiap gambar tapak = 2 halaman (penuh; potongan papan tanda + gambar kecil),
   * diikuti halaman LAMAN WEB DBKL (imej halaman 1 PDF, diputar). Gambar & PDF disimpan terus dalam Fail Signboard. */
  const GSB = { id: null, gambar: [], web: null, sedia: false };
  const asetVer = () => ((document.querySelector('script[src*="app.js"]') || {}).src || "").split("?")[1] || "";
  function muatSkrip(nama) {
    return new Promise((ok, gagal) => {
      if (document.querySelector('script[data-aset="' + nama + '"]')) return ok();
      const s = document.createElement("script"); s.src = "assets/js/" + nama + "?" + asetVer(); s.dataset.aset = nama;
      s.onload = () => ok(); s.onerror = () => gagal(new Error("Gagal memuat " + nama)); document.head.appendChild(s);
    });
  }
  const gsbTetuan = (o) => (/^TETUAN\b/i.test(o.tetuan || "") ? "" : "TETUAN ") + String(o.tetuan || "").toUpperCase();
  /** Langkah 1: pilih / cipta fail, tambah gambar tapak dan PDF laman web (semua disimpan dalam fail). */
  function gsbMula(idPra) {
    const senarai = LD.order || [];
    let pilihan = [];
    openForm({ live: true, liveNota: "Gambar dan PDF disimpan terus dalam Fail Signboard yang dipilih.", title: "Jana Gambar Signboard (PPTX + PDF)", submit: "Seterusnya", fields: [
      { name: "fail_sb", label: "Fail signboard (Tetuan)", type: "select", required: true, full: true, options: [["", "— Pilih fail —"]].concat(senarai.map((o) => [o.id, o.id + " · " + o.tetuan + (o.tarikhOrder ? " · " + o.tarikhOrder : "")]), [["__BARU", "+ Cipta fail baharu…"]]), value: idPra || "" },
      { name: "gambar", label: "Gambar tapak baharu (pilihan; pilih 2 jika ada 2 papan tanda, 3 jika 3)", type: "file", full: true },
      { name: "tarikh", label: "Tarikh gambar", type: "date", value: TODAY, max: TODAY },
      { name: "pdf", label: "PDF laman web DBKL (pilihan jika sudah ada dalam fail)", type: "file", full: true }
    ], onSubmit: async (v) => {
      const id = v.fail_sb;
      if (!id || id === "__BARU") { toast("Sila pilih fail, atau cipta fail baharu."); return; }
      const o = senarai.find((x) => x.id === id); if (!o) return;
      let ok = 0;
      for (let i = 0; i < pilihan.length; i++) {
        toast("Menyimpan gambar " + (i + 1) + " / " + pilihan.length + "…");
        try {
          const penuh = await fotoMampat(pilihan[i], 2000, 0.85);
          let thumb = await fotoMampat(pilihan[i], 320, 0.6); if (thumb.length > 44000) thumb = await fotoMampat(pilihan[i], 240, 0.5);
          await LIVE.api("foto.upload", { order_id: id, peringkat: "DIPASANG", diambil_pada: v.tarikh || TODAY, catatan: "", mime: "image/jpeg", data: penuh.split(",")[1], thumb: thumb }); ok++;
        } catch (e) { toast((pilihan[i].name || "Gambar") + ": " + (e.message || "gagal disimpan")); }
      }
      const pdf = v.pdf && v.pdf.size ? v.pdf : null;
      if (pdf) {
        if (pdf.type !== "application/pdf" && !/\.pdf$/i.test(pdf.name)) { toast("Fail laman web mesti PDF."); return; }
        if (pdf.size > DK_MAKS_PDF) { toast("PDF terlalu besar (maks 5 MB)."); return; }
        const bait = new Uint8Array(await pdf.arrayBuffer());
        if (String.fromCharCode.apply(null, bait.slice(0, 5)) !== "%PDF-") { toast("Kandungan fail bukan PDF."); return; }
        let bin = ""; for (let i = 0; i < bait.length; i += 32768) bin += String.fromCharCode.apply(null, bait.subarray(i, i + 32768));
        toast("Menyimpan PDF laman web…");
        try {
          await LIVE.api("docs.save", { doc_id: "", cara: "PDF", tajuk: "SIGNBOARD LAMAN WEB DBKL " + gsbTetuan(o), kategori: "Signboard Laman Web", url: "", rujukan_jenis: "PROJEK", rujukan: sbRef(o), catatan: "", akses: "SEMUA", no_rujukan: "", data: btoa(bin), mime: "application/pdf", nama_fail: pdf.name });
          DK.list = null; DK.err = null;
        } catch (e) { toast("PDF: " + e.message); }
      }
      if (ok) toast(ok + " gambar disimpan dalam " + id + ".");
      sbSegar();
      gsbSedia(id);
    } });
    const inp = modal.querySelector("[name=gambar]");
    if (inp) { inp.setAttribute("accept", "image/*"); inp.multiple = true; inp.addEventListener("change", () => { pilihan = [...inp.files]; }); }
    const pdfEl = modal.querySelector("[name=pdf]"); if (pdfEl) pdfEl.setAttribute("accept", "application/pdf,.pdf");
    const sel = modal.querySelector("[name=fail_sb]");
    if (sel) sel.addEventListener("change", () => { if (sel.value === "__BARU") sbBorang("", (idBaru) => gsbMula(idBaru)); });
  }
  const gsbImej = (mime, data) => new Promise((ok, gagal) => { const im = new Image(); im.onload = () => ok({ src: im.src, w: im.naturalWidth, h: im.naturalHeight, ext: /png/.test(mime) ? "png" : "jpeg", b64: data }); im.onerror = () => gagal(new Error("Imej tidak dapat dibaca.")); im.src = "data:" + mime + ";base64," + data; });
  /** Isi GSB.gambar daripada fail. kekal = guna semula susunan, pilihan dan zoom jika gambar dalam fail masih sama. Pulangkan senarai gambar fail. */
  async function gsbMuatFoto(id, status, kekal) {
    const foto = (await LIVE.api("foto.list", { order_id: id })).foto.filter((x) => !x.tersembunyi);
    const tapak = foto.filter((x) => x.peringkat !== "LAMAN_WEB").sort((a, b) => String(a.diambil_pada).localeCompare(String(b.diambil_pada)) || String(a.uploaded_at).localeCompare(String(b.uploaded_at)));
    const kunci = (l) => l.map((x) => x.foto_id).sort().join();
    if (kekal && GSB.id === id && GSB.gambar.length && kunci(GSB.gambar) === kunci(tapak)) return foto;
    GSB.id = id; GSB.gambar = []; GSB.web = null;
    for (let i = 0; i < tapak.length; i++) {
      status("Memuatkan gambar " + (i + 1) + " / " + tapak.length + "…");
      const g = await LIVE.api("foto.get", { foto_id: tapak[i].foto_id });
      if (!/^image\/(jpeg|png|webp)$/.test(g.mime) || !/^[A-Za-z0-9+/=]+$/.test(g.data)) continue;
      GSB.gambar.push({ foto_id: tapak[i].foto_id, img: await gsbImej(g.mime === "image/png" ? "image/png" : "image/jpeg", g.data), pilih: true, potong: 0, zum: {}, tarikh: tapak[i].diambil_pada });
    }
    return foto;
  }
  /** Muat gambar penuh dan imej laman web fail, kemudian papar pratonton. */
  async function gsbSedia(id) {
    const o = (LD.order || []).find((x) => x.id === id); if (!o) return;
    openInfo({ title: "Gambar Signboard · " + id, body: '<p class="muted" role="status" id="gsb-status">Menyediakan gambar…</p>' });
    const status = (t) => { const el = document.getElementById("gsb-status"); if (el) el.textContent = t; };
    try {
      await muatSkrip("pptx-sce.js");
      const imej = gsbImej, foto = await gsbMuatFoto(id, status);
      status("Memuatkan laman web DBKL…");
      const docs = (await LIVE.api("docs.list")).dokumen || [];
      const web = docs.filter((d) => d.rujukan_jenis === "PROJEK" && d.rujukan === sbRef(o) && d.kategori === "Signboard Laman Web" && d.jenis === "PDF" && !d.tersembunyi)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
      let webRalat = "";
      if (web) {
        try { const w = await LIVE.api("docs.imej", { doc_id: web.doc_id }); if (/^[A-Za-z0-9+/=]+$/.test(w.data)) GSB.web = await imej(w.mime, w.data); }
        catch (e) { webRalat = e.message; }
      }
      if (!GSB.web) {
        const ss = foto.filter((x) => x.peringkat === "LAMAN_WEB").pop();
        if (ss) { const g = await LIVE.api("foto.get", { foto_id: ss.foto_id }); GSB.web = await imej(g.mime === "image/png" ? "image/png" : "image/jpeg", g.data); webRalat = ""; }
      }
      GSB.webRalat = webRalat || (!web && !GSB.web ? "Belum ada PDF laman web DBKL dalam fail ini. Halaman LAMAN WEB DBKL tidak dimasukkan." : "");
      gsbPratonton();
    } catch (e) { status(e.message || "Gagal menyediakan gambar."); }
  }
  /** Halaman HTML (pratonton + PDF) daripada geometri yang sama dengan PPTX. */
  const gsbPc = (a, b) => (a / b * 100).toFixed(4) + "%";
  const gsbKotakGaya = (f) => { const P = SCE_PPTX.SLAID; return "left:" + gsbPc(f.x, P.w) + ";top:" + gsbPc(f.y, P.h) + ";width:" + gsbPc(f.w, P.w) + ";height:" + gsbPc(f.h, P.h); };
  const gsbImejGaya = (c) => { const lw = 1 - c.l - c.r, lh = 1 - c.t - c.b; return "width:" + (100 / lw).toFixed(4) + "%;height:" + (100 / lh).toFixed(4) + "%;left:" + (-c.l / lw * 100).toFixed(4) + "%;top:" + (-c.t / lh * 100).toFixed(4) + "%"; };
  /** Kawalan zoom di atas bingkai gambar (pratonton sahaja, tidak dicetak). */
  function gsbAlatHtml(g, k) {
    const i = GSB.gambar.indexOf(g), z = SCE_PPTX.zum(g.img, k, g.potong, g.zum[k]);
    const b = (aksi, teks, label, mati) => '<button type="button" class="btn small" data-gsb-zum="' + aksi + '" aria-label="' + label + '" title="' + label + '"' + (mati ? " disabled" : "") + ">" + teks + "</button>";
    return '<div class="gsb-alat' + (z.z !== 1 ? " dizum" : "") + '" data-gsb-g="' + i + '" data-gsb-k="' + k + '" style="' + gsbKotakGaya(SCE_PPTX.G[k]) + '"><div class="gsb-zum">' +
      b("-", "−", "Zoom out", z.z <= z.min + 0.001) + '<span class="gsb-zum-nilai tnum">' + Math.round(z.z * 100) + "%</span>" + b("+", "+", "Zoom in", z.z >= 3.999) + b("0", "⟲", "Set semula zoom") + "</div></div>";
  }
  function gsbHalHtml(h, sunting) {
    return '<section class="gsb-hal">' + SCE_PPTX.susun(h).map((e) => {
      const kotak = gsbKotakGaya(e.f) + (e.rot ? ";transform:rotate(" + e.rot + "deg)" : "");
      if (e.teks) return '<div class="gsb-teks" style="' + kotak + '">' + esc(e.teks) + "</div>";
      return '<div class="gsb-kotak' + (e.garis ? " garis" : "") + '" style="' + kotak + '"><img alt="" src="' + e.img.src + '" style="' + gsbImejGaya(e.c) + '"></div>' + (sunting && e.k ? gsbAlatHtml(h.g, e.k) : "");
    }).join("") + "</section>";
  }
  const gsbSunting = (hal) => hal.map((h) => gsbHalHtml(h, true)).join("");
  /** Zoom (butang − + ⟲) dan seret gambar dalam pratonton. Hanya bingkai berkenaan dikemas kini (gambar besar tidak dilukis semula). */
  function gsbZumSedia(p) {
    const ambil = (alat) => ({ g: GSB.gambar[+alat.dataset.gsbG], k: alat.dataset.gsbK });
    const pasang = (alat, z) => {
      const { g, k } = ambil(alat), n = SCE_PPTX.zum(g.img, k, g.potong, z);
      g.zum[k] = { z: n.z, dx: n.dx, dy: n.dy };
      const kotak = alat.previousElementSibling; kotak.style.cssText = gsbKotakGaya(n.f); kotak.firstElementChild.style.cssText = gsbImejGaya(n.c);
      alat.classList.toggle("dizum", n.z !== 1);
      alat.querySelector(".gsb-zum-nilai").textContent = Math.round(n.z * 100) + "%";
      alat.querySelector('[data-gsb-zum="-"]').disabled = n.z <= n.min + 0.001; alat.querySelector('[data-gsb-zum="+"]').disabled = n.z >= 3.999;
    };
    p.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-gsb-zum]"); if (!b) return;
      const alat = b.closest(".gsb-alat"), { g, k } = ambil(alat), z = g.zum[k] || { z: 1, dx: 0, dy: 0 }, a = b.dataset.gsbZum;
      if (a === "0") { pasang(alat, { z: 1, dx: 0, dy: 0 }); return; }
      let baru = a === "+" ? z.z * 1.2 : z.z / 1.2; if (Math.abs(baru - 1) < 0.05) baru = 1;
      pasang(alat, { z: baru, dx: z.dx, dy: z.dy });
    });
    let tarik = null;
    p.addEventListener("pointerdown", (ev) => {
      const alat = ev.target.closest(".gsb-alat"); if (!alat || ev.button || ev.target.closest(".gsb-zum")) return;
      const { g, k } = ambil(alat), z = g.zum[k] || { z: 1, dx: 0, dy: 0 }, r = alat.getBoundingClientRect(), n = SCE_PPTX.zum(g.img, k, g.potong, z);
      if (ev.pointerType !== "mouse" && n.z === 1) return; // skrin sentuh: sentuhan biasa kekal untuk skrol
      ev.preventDefault(); tarik = { alat, id: ev.pointerId, x: ev.clientX, y: ev.clientY, z: n.z, dx: n.dx, dy: n.dy, sx: n.w / r.width, sy: n.h / r.height };
      alat.setPointerCapture(ev.pointerId); alat.classList.add("ditarik");
    });
    p.addEventListener("pointermove", (ev) => { if (tarik && ev.pointerId === tarik.id) pasang(tarik.alat, { z: tarik.z, dx: tarik.dx - (ev.clientX - tarik.x) * tarik.sx, dy: tarik.dy - (ev.clientY - tarik.y) * tarik.sy }); });
    const lepas = () => { if (tarik) tarik.alat.classList.remove("ditarik"); tarik = null; };
    p.addEventListener("pointerup", lepas); p.addEventListener("pointercancel", lepas);
  }
  function gsbHalaman() {
    const hal = [];
    GSB.gambar.filter((g) => g.pilih).forEach((g) => { hal.push({ jenis: "PENUH", img: g.img, zum: g.zum, g: g }, { jenis: "DUA", img: g.img, potong: g.potong, zum: g.zum, g: g }); });
    if (GSB.web) hal.push({ jenis: "WEB", img: GSB.web });
    return hal;
  }
  function gsbNamaFail() {
    const o = (LD.order || []).find((x) => x.id === GSB.id) || {};
    const t = GSB.gambar.filter((g) => g.pilih && g.tarikh).map((g) => g.tarikh).sort()[0] || o.tarikhPasang || TODAY; // tarikh terawal, tidak berubah bila susunan ditukar
    return "GAMBAR " + isoKeHbt(t).replace(/\//g, ".") + " " + gsbTetuan(o);
  }
  /* 15/12/2026 (pemilik): kawalan di kiri, pratonton di kanan (tidak perlu skrol ke bawah); susunan gambar boleh ditukar
   * dengan butang ↑ ↓ atau seret. Susunan hanya untuk penjanaan ini (gambar dalam fail tidak berubah). */
  function gsbKawalanHtml() {
    const n = GSB.gambar.length;
    return GSB.gambar.map((g, i) => '<div class="gsb-kawal" draggable="true" data-gsb-seret="' + i + '"><span class="gsb-pegang" aria-hidden="true" title="Seret untuk susun">⋮⋮</span><img alt="" src="' + g.img.src + '"><div class="gsb-kawal-isi"><label class="check-row"><input type="checkbox" data-gsb-pilih="' + i + '"' + (g.pilih ? " checked" : "") + "> Gambar " + (i + 1) + (g.tarikh ? " · " + esc(fmtDate(g.tarikh)) : "") + "</label>" +
      '<label class="small">Potongan papan tanda (halaman 2): <input type="range" min="0" max="100" step="1" value="' + Math.round(g.potong * 100) + '" data-gsb-potong="' + i + '"></label></div>' +
      '<div class="gsb-susun"><button type="button" class="btn small" data-gsb-alih="' + i + '" data-arah="-1" aria-label="Naikkan Gambar ' + (i + 1) + '" title="Naikkan"' + (i === 0 ? " disabled" : "") + ">↑</button>" +
      '<button type="button" class="btn small" data-gsb-alih="' + i + '" data-arah="1" aria-label="Turunkan Gambar ' + (i + 1) + '" title="Turunkan"' + (i === n - 1 ? " disabled" : "") + ">↓</button></div></div>").join("");
  }
  function gsbPratonton() {
    const o = (LD.order || []).find((x) => x.id === GSB.id) || {};
    const hal = gsbHalaman();
    openInfo({ title: "Gambar Signboard · " + gsbTetuan(o), body:
      '<div class="gsb-grid"><div class="gsb-kiri">' +
      (GSB.gambar.length ? '<p class="small muted">Tanda gambar yang mahu dimasukkan. Tekan ↑ ↓ atau seret ⋮⋮ untuk tukar susunan.</p><p class="small muted">Dalam pratonton: tekan − atau + untuk zoom, seret gambar untuk alih. PPTX dan PDF ikut sama.</p><div class="gsb-kawalan" id="gsb-kawalan">' + gsbKawalanHtml() + "</div>" : note("Belum ada gambar tapak dalam fail ini. Tambah gambar dahulu.")) +
      (GSB.webRalat ? note(GSB.webRalat) : "") +
      note("PPTX untuk disunting dalam PowerPoint; PDF (Cetak → Save as PDF) jika format PowerPoint lari. Nama fail cadangan: " + gsbNamaFail()) +
      '</div><div class="slip-pratonton gsb-pratonton" id="gsb-pratonton">' + gsbSunting(hal) + "</div></div>",
      actions: btn("Muat turun PPTX", "gsb-pptx", "", hal.length ? "" : " disabled") + " " + btn("Cetak / Simpan PDF", "gsb-cetak", "primary", hal.length ? "" : " disabled") });
    modal.classList.add("modal-slip", "modal-gsb"); setTimeout(() => modal.addEventListener("close", () => modal.classList.remove("modal-slip", "modal-gsb"), { once: true }), 0);
    const kemas = () => { const p = document.getElementById("gsb-pratonton"); if (p) p.innerHTML = gsbSunting(gsbHalaman()); };
    const praton = document.getElementById("gsb-pratonton"); if (praton) gsbZumSedia(praton);
    const kotak = document.getElementById("gsb-kawalan");
    if (!kotak) return;
    const alih = (dari, ke) => {
      if (ke < 0 || ke >= GSB.gambar.length || dari === ke) return;
      const [x] = GSB.gambar.splice(dari, 1); GSB.gambar.splice(ke, 0, x);
      kotak.innerHTML = gsbKawalanHtml(); kemas();
      const b = kotak.querySelector('[data-gsb-seret="' + ke + '"]'); if (b) b.scrollIntoView({ block: "nearest" });
    };
    kotak.addEventListener("change", (ev) => { const c = ev.target.closest("[data-gsb-pilih]"); if (c) { GSB.gambar[+c.dataset.gsbPilih].pilih = c.checked; kemas(); } });
    kotak.addEventListener("input", (ev) => { const r = ev.target.closest("[data-gsb-potong]"); if (r) { GSB.gambar[+r.dataset.gsbPotong].potong = r.value / 100; kemas(); } });
    kotak.addEventListener("click", (ev) => { const b = ev.target.closest("[data-gsb-alih]"); if (b) { const i = +b.dataset.gsbAlih; alih(i, i + Number(b.dataset.arah)); } });
    let seret = -1;
    kotak.addEventListener("dragstart", (ev) => { const k = ev.target.closest && ev.target.closest("[data-gsb-seret]"); if (!k || ev.target.matches("input")) { ev.preventDefault(); return; } seret = +k.dataset.gsbSeret; k.classList.add("diseret"); ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", String(seret)); });
    kotak.addEventListener("dragover", (ev) => { if (seret < 0) return; ev.preventDefault(); kotak.querySelectorAll(".sasar").forEach((x) => x.classList.remove("sasar")); const k = ev.target.closest("[data-gsb-seret]"); if (k) k.classList.add("sasar"); });
    kotak.addEventListener("drop", (ev) => { if (seret < 0) return; ev.preventDefault(); const k = ev.target.closest("[data-gsb-seret]"); const dari = seret; seret = -1; if (k) alih(dari, +k.dataset.gsbSeret); });
    kotak.addEventListener("dragend", () => { seret = -1; kotak.querySelectorAll(".diseret,.sasar").forEach((x) => x.classList.remove("diseret", "sasar")); });
  }
  async function gsbPptx() {
    const hal = gsbHalaman(); if (!hal.length) { toast("Tiada halaman untuk dijana."); return; }
    try {
      toast("Menjana PPTX…");
      await muatSkrip("pptx-asas.js"); await muatSkrip("pptx-sce.js");
      const keBait = (b64) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
      const cache = new Map();
      const imgP = (im) => { if (!cache.has(im)) cache.set(im, { bait: keBait(im.b64), ext: im.ext, w: im.w, h: im.h }); return cache.get(im); };
      const blob = new Blob(SCE_PPTX.bina(hal.map((h) => Object.assign({}, h, { img: imgP(h.img) })), { tajuk: gsbNamaFail() }), { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = gsbNamaFail() + ".pptx";
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast("PPTX dimuat turun.");
    } catch (e) { toast(e.message || "Gagal menjana PPTX."); }
  }
  function gsbCetak() {
    const hal = gsbHalaman(); if (!hal.length) return;
    let area = document.getElementById("print-area");
    if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
    area.innerHTML = '<div class="gsb">' + hal.map((h) => gsbHalHtml(h)).join("") + "</div>";
    A["gj-print"]();
  }

  /* ========== Laporan Penuh Signboard (gabung PDF), 16/12/2026 ========== */
  /* Susunan ikut arahan pemilik; muka pembahagi ikut contoh LAPORAN PENUH KAEDAH 3A. Dijana dalam pelayar (laporan-penuh.js + pdf-lib). */
  const LP_SUSUN = (o) => { const K = o.kaedah === "3B" ? "3B" : "3A"; return [
    ["SURAT HANTAR LAPORAN", [["Surat Submit Laporan", "Surat Submit Laporan + Acknowledgement"]]],
    ["GAMBAR PEMASANGAN & LAMAN WEB", [["Gambar Tapak", "GAMBAR"], ["Gambar Laman Web", "WEB"]]],
    ["IKLAN SURAT KHABAR", K === "3B" ? [] : [["Iklan Akhbar Softcopy (3 hari)", "Iklan Akhbar Softcopy"]]],
    ["SURAT JAWAPAN KAEDAH " + K, [["Surat Jawapan Kaedah 3 DBKL", "Surat Jawapan Kaedah 3 DBKL"]]],
    ["SURAT HANTAR DERAF", [["Surat Submit Deraf", "Surat Submit Deraf + Acknowledgement"]]],
    ["SURAT ARAHAN KAEDAH " + K, [["Surat Arahan Kaedah 3 DBKL", "Surat Arahan Kaedah 3 DBKL"]]],
    ["DERAF", [["Deraf", "Deraf"], ["Signboard Tapak Cadangan DBKL", "Signboard Tapak Cadangan DBKL"], ["Signboard Laman Web DBKL", "Signboard Laman Web"]]]
  ].filter((x) => x[1].length); };
  const lpNama = (o) => ("LAPORAN PENUH KAEDAH " + (o.kaedah === "3B" ? "3B" : "3A") + " " + gsbTetuan(o)).replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim();
  const LP = { url: "", nama: "" };
  async function lpMula(id) {
    const o = (LD.order || []).find((x) => x.id === id); if (!o) return;
    const tajuk = "Laporan Penuh · " + gsbTetuan(o);
    openInfo({ title: tajuk, body: '<p class="muted" role="status">Memuatkan senarai dokumen…</p>' });
    let docs;
    try { docs = ((await LIVE.api("docs.list")).dokumen || []).filter((d) => d.rujukan_jenis === "PROJEK" && d.rujukan === sbRef(o) && !d.tersembunyi).sort(sbSusunDok); }
    catch (e) { openInfo({ title: tajuk, body: note(e.message) }); return; }
    const pdf = (kat) => docs.filter((d) => katDok(d) === kat && d.jenis === "PDF"), nG = o.lengkap ? o.lengkap.gambar : 0;
    let no = 0, kurang = 0;
    const cek = (nilai, label, kecil) => '<label class="check-row"><input type="checkbox" data-lp="' + esc(nilai) + '" checked> <span>' + esc(label) + (kecil ? ' <span class="muted small">' + esc(kecil) + "</span>" : "") + "</span></label>";
    const senarai = LP_SUSUN(o).map(([, isi], bi) => isi.map(([nama, kat], ii) => {
      no++;
      const web = kat === "WEB" ? pdf("Signboard Laman Web").slice(-1) : [], ada = kat === "GAMBAR" ? nG > 0 : kat === "WEB" ? web.length > 0 || ((o.lengkap || {}).lamanWeb > 0 && !(o.tanda || {}).lamanWeb) : pdf(kat).length > 0;
      const paut = docs.filter((d) => katDok(d) === kat && d.jenis !== "PDF").length;
      if (!ada) kurang++;
      return "<li>" + sbIkon(ada) + '<div class="sb-bahan"><b>' + no + ". <span>" + esc(nama) + "</span></b>" +
        (!ada ? '<div class="small muted">Belum ada, akan dilangkau</div>' : kat === "GAMBAR" ? cek(bi + "|" + ii + "|GAMBAR", "Gambar tapak", nG + " gambar") : kat === "WEB" ? cek(bi + "|" + ii + "|WEB", web.length ? web[0].tajuk : "Screenshot laman web") :
          pdf(kat).map((d) => cek(bi + "|" + ii + "|" + d.doc_id, d.tajuk, dkSaiz(d.saiz_bait))).join("")) +
        (paut ? '<div class="small muted">' + paut + " pautan tidak boleh digabung. Muat naik sebagai PDF.</div>" : "") + "</div></li>";
    }).join("")).join("");
    openInfo({ title: tajuk, body: (kurang ? note(kurang + " bahagian belum ada fail. Laporan masih boleh dijana; bahagian itu dilangkau.") : "") +
      '<p class="small muted">Buang tanda pada fail yang tidak mahu dimasukkan. Gambar tapak ikut susunan dan zoom terakhir dalam Jana Gambar.</p><ul class="sb-senarai" id="lp-senarai">' + senarai + "</ul>" +
      '<label class="check-row" style="margin-top:12px"><input type="checkbox" id="lp-bahagi" checked> Masukkan muka pembahagi (contoh: SURAT HANTAR LAPORAN)</label><p class="small" role="status" id="lp-status"></p>',
      actions: btn("Kembali ke fail", "live-order", "", ' data-id="' + esc(id) + '"') + " " + btn("Jana Laporan PDF", "lp-jana", "primary", ' data-id="' + esc(id) + '"') + " " });
    modal.classList.add("modal-lp"); setTimeout(() => modal.addEventListener("close", () => modal.classList.remove("modal-lp"), { once: true }), 0);
    LP.docs = docs; LP.oid = id;
  }
  async function lpJana(id) {
    const o = (LD.order || []).find((x) => x.id === id), kotak = document.getElementById("lp-senarai"); if (!o || !kotak || LP.oid !== id) return;
    const pilih = [...kotak.querySelectorAll("[data-lp]:checked")].map((c) => c.dataset.lp.split("|")), bahagi = document.getElementById("lp-bahagi").checked;
    const st = document.getElementById("lp-status"), status = (t) => { st.textContent = t; }, butang = modal.querySelector('[data-action="lp-jana"]');
    if (!pilih.length) { status("Pilih sekurang-kurangnya satu fail."); return; }
    butang.disabled = true;
    try {
      status("Menyediakan penjana PDF…");
      await muatSkrip("pptx-sce.js"); await muatSkrip("pdf-lib.min.js"); await muatSkrip("laporan-penuh.js");
      const simpan = new Map(), gagal = [], perluPdf = new Set(pilih.map((p) => p[2]).filter((x) => /^DOK-/.test(x)));
      const web = LP.docs.filter((d) => d.kategori === "Signboard Laman Web" && d.jenis === "PDF").slice(-1)[0], mahuWeb = pilih.some((p) => p[2] === "WEB");
      if (mahuWeb && web) perluPdf.add(web.doc_id);
      let i = 0;
      for (const doc of perluPdf) {
        status("Memuatkan PDF " + (++i) + " / " + perluPdf.size + "…");
        const d = LP.docs.find((x) => x.doc_id === doc);
        for (let cuba = 0; cuba < 2 && !simpan.has(doc); cuba++) {
          try { const f = await LIVE.api("docs.file", { doc_id: doc }); if (!/^[A-Za-z0-9+/=]+$/.test(f.data)) throw new Error("data tidak sah"); simpan.set(doc, Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))); }
          catch (e) { if (cuba) gagal.push({ nama: d ? d.tajuk : doc, sebab: e.message }); else await new Promise((r) => setTimeout(r, 1500)); }
        }
        if (!st.isConnected) return; // tetingkap ditutup: berhenti
      }
      let foto = [];
      if (pilih.some((p) => p[2] === "GAMBAR") || (mahuWeb && !web)) foto = await gsbMuatFoto(id, status, true);
      const item = async (kod) => {
        if (kod === "GAMBAR") return gsbHalaman().filter((h) => h.jenis !== "WEB").map((h) => ({ jenis: "GAMBAR", hal: h }));
        if (kod === "WEB" && !web) { const ss = foto.filter((x) => x.peringkat === "LAMAN_WEB").pop(); if (!ss) return []; const g = await LIVE.api("foto.get", { foto_id: ss.foto_id }); return [{ jenis: "WEB_IMEJ", img: await gsbImej(g.mime === "image/png" ? "image/png" : "image/jpeg", g.data) }]; }
        const doc = kod === "WEB" ? web.doc_id : kod, d = LP.docs.find((x) => x.doc_id === doc);
        return simpan.has(doc) ? [{ jenis: kod === "WEB" ? "WEB" : "PDF", bait: simpan.get(doc), nama: d ? d.tajuk : doc }] : [];
      };
      const bahagian = [];
      for (const [bi, [teks]] of LP_SUSUN(o).entries()) { const b = { pembahagi: teks, item: [] }; for (const p of pilih) if (+p[0] === bi) b.item.push(...await item(p[2])); bahagian.push(b); }
      if (!st.isConnected) return;
      status("Menggabungkan PDF…"); await new Promise((r) => setTimeout(r, 30));
      const h = await SCE_LAPORAN.bina(bahagian, { tajuk: lpNama(o), pembahagi: bahagi });
      if (!st.isConnected) return;
      gagal.push(...h.gagal);
      if (!h.bait) { status("Tiada halaman dapat dijana. " + gagal.map((g) => g.nama + ": " + g.sebab).join("; ")); butang.disabled = false; return; }
      const blob = new Blob([h.bait], { type: "application/pdf" }), url = URL.createObjectURL(blob);
      openInfo({ title: "Laporan Penuh · " + h.halaman + " halaman · " + dkSaiz(blob.size), body: (gagal.length ? '<div class="lp-gagal" role="alert"><b>Laporan ini tidak lengkap. Fail berikut tidak dapat dimasukkan:</b><ul>' + gagal.map((g) => "<li>" + esc(g.nama) + ": " + esc(g.sebab) + "</li>").join("") + "</ul></div>" : "") +
        pdfBingkai(url, "Laporan Penuh") + '<p class="small muted">Nama fail: ' + esc(lpNama(o)) + ".pdf</p>",
        actions: btn("Kembali", "sb-penuh", "", ' data-id="' + esc(id) + '"') + " " + btn("Muat turun PDF", "lp-turun", "primary") + " " });
      LP.url = url; LP.nama = lpNama(o) + ".pdf";
      modal.classList.add("modal-slip"); setTimeout(() => { modal.addEventListener("close", () => { modal.classList.remove("modal-slip"); setTimeout(() => URL.revokeObjectURL(url), 3000); if (LP.url === url) LP.url = ""; }, { once: true }); pdfTelefon(blob); }, 0);
    } catch (e) { if (st.isConnected) { status(e.message || "Gagal menjana laporan."); butang.disabled = false; } else toast(e.message || "Gagal menjana laporan."); }
  }
  function lpTurun() {
    if (!LP.url) return;
    const a = document.createElement("a"); a.href = LP.url; a.download = LP.nama; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ========== Gambar signboard (sejarah per order) ========== */
  const FOTO_PERINGKAT = [["DIPASANG", "Dipasang"], ["LAMAN_WEB", "Laman Web DBKL (screenshot)"], ["SAMPEL", "Draf / Sampel"], ["PENURUNAN", "Penurunan"], ["PEMINDAHAN", "Pemindahan"], ["BUKTI", "Bukti lain"]];
  const fotoLabel = (k) => (FOTO_PERINGKAT.find(([v]) => v === k) || [k, k])[1];
  const THUMB_SAH = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
  async function fotoMuat(orderId) {
    const el = () => document.querySelector('#galeri-foto[data-order="' + orderId + '"]');
    try {
      const o = await LIVE.api("foto.list", { order_id: orderId });
      if (!el()) return;
      el().innerHTML = o.foto.length ? '<div class="galeri">' + o.foto.map((f) =>
        '<figure class="galeri-item' + (f.tersembunyi ? " tersembunyi" : "") + '">' +
          '<button type="button" class="galeri-thumb" data-action="foto-lihat" data-id="' + esc(f.foto_id) + '" aria-label="Lihat gambar ' + esc(fotoLabel(f.peringkat)) + '"><img src="' + esc(THUMB_SAH.test(f.thumb) ? f.thumb : "") + '" alt=""></button>' +
          "<figcaption><b>" + esc(fotoLabel(f.peringkat)) + "</b> · " + esc(f.diambil_pada ? fmtDate(f.diambil_pada) : "") + (f.catatan ? "<br>" + esc(f.catatan) : "") +
          '<br><span class="muted">' + esc(f.oleh) + (f.tersembunyi ? " · tersembunyi" : "") + "</span>" +
          (o.bolehSorok ? '<br><button type="button" class="link-btn" data-action="foto-sorok" data-id="' + esc(f.foto_id) + '" data-order="' + esc(orderId) + '" data-papar="' + (f.tersembunyi ? "1" : "") + '">' + (f.tersembunyi ? "Papar semula" : "Sorok") + "</button>" : "") +
          "</figcaption></figure>").join("") + "</div>"
        : '<p class="small muted">Belum ada gambar dalam fail ini.</p>';
    } catch (e) { if (el()) el().innerHTML = '<p class="small muted">' + esc(e.message) + "</p>"; }
  }
  // Mampatkan gambar dalam pelayar: sisi terpanjang maks `maks` px, JPEG.
  function fotoMampat(failGambar, maks, kualiti) {
    return new Promise((ok, gagal) => {
      const r = new FileReader();
      r.onerror = () => gagal(new Error("Gagal membaca fail."));
      r.onload = () => {
        const img = new Image();
        img.onerror = () => gagal(new Error(/\.(heic|heif)$/i.test(failGambar.name || "") || /hei[cf]/i.test(failGambar.type || "") ? "Fail HEIC (gambar iPhone) tidak dapat dibaca di komputer ini. Muat naik terus dari iPhone (iPhone menukarnya ke JPG secara automatik), atau tukar ke JPG dahulu." : "Fail bukan gambar yang boleh dibaca."));
        img.onload = () => {
          const sk = Math.min(1, maks / Math.max(img.width, img.height));
          const c = document.createElement("canvas"); c.width = Math.round(img.width * sk); c.height = Math.round(img.height * sk);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL("image/jpeg", kualiti));
        };
        img.src = r.result;
      };
      r.readAsDataURL(failGambar);
    });
  }
  function fotoTambah(orderId) {
    let pilihan = [];
    openForm({ live: true, title: "Tambah Gambar: " + orderId, submit: "Muat Naik", intro: note("Boleh pilih beberapa gambar sekali gus (dari galeri atau kamera). Gambar dimampatkan automatik sebelum dihantar."), fields: [
      { name: "foto", label: "Gambar", type: "file", required: true, full: true },
      { name: "peringkat", label: "Jenis gambar", type: "select", options: FOTO_PERINGKAT, value: "DIPASANG" },
      { name: "diambil_pada", label: "Tarikh gambar", type: "date", value: TODAY, max: TODAY },
      { name: "catatan", label: "Catatan (pilihan)", type: "textarea", full: true, maxlength: 300 }
    ], onSubmit: async (d) => {
      const fail = pilihan.length ? pilihan : d.foto && d.foto.size ? [d.foto] : [];
      if (!fail.length) { toast("Sila pilih gambar."); return; }
      if (fail.some((g) => !/^image\//.test(g.type))) { toast("Semua fail mesti gambar."); return; }
      let ok = 0;
      for (let i = 0; i < fail.length; i++) {
        const g = fail[i];
        toast("Memuat naik gambar " + (i + 1) + " / " + fail.length + "…");
        try {
          const penuh = await fotoMampat(g, 1600, 0.82);
          let thumb = await fotoMampat(g, 320, 0.6);
          if (thumb.length > 44000) thumb = await fotoMampat(g, 240, 0.5);
          await LIVE.api("foto.upload", { order_id: orderId, peringkat: d.peringkat, diambil_pada: d.diambil_pada, catatan: d.catatan, mime: "image/jpeg", data: penuh.split(",")[1], thumb: thumb });
          ok++;
        } catch (e) { toast((g.name || "Gambar") + ": " + (e.message || "gagal dimuat naik.")); }
      }
      if (ok) toast(ok + " gambar dimuat naik.");
      sbSegar(() => openLiveOrder(orderId));
    } });
    const inp = modal.querySelector('input[type="file"]');
    if (inp) { inp.setAttribute("accept", "image/*"); inp.multiple = true; inp.addEventListener("change", () => { pilihan = [...inp.files]; }); }
  }
  async function fotoLihat(id) {
    openInfo({ title: "Gambar " + id, body: '<p class="muted" role="status">Memuatkan gambar penuh…</p>' });
    try {
      const o = await LIVE.api("foto.get", { foto_id: id });
      if (!/^image\/(jpeg|png|webp)$/.test(o.mime) || !/^[A-Za-z0-9+/=]+$/.test(o.data)) throw new Error("Data gambar tidak sah.");
      openInfo({ title: "Gambar " + id, body: '<img class="foto-penuh" src="data:' + o.mime + ";base64," + o.data + '" alt="Gambar signboard ' + esc(id) + '">' });
      modal.classList.add("modal-slip"); modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true });
    } catch (e) { openInfo({ title: "Gambar " + id, body: note(e.message) }); }
  }

  function viewPrograms() {
    if (LIVE_USER) return viewProgramsLive();
    const t = f("programs.type"), all = DAL.events(), ev = eventStatsFor(all);
    const list = all.filter((e) => t === "Semua" || e.type === t).sort((a, b) => b.date.localeCompare(a.date));
    const sel = list.filter((e) => e.date === state.cal.sel);
    return pageHead("Program & Event", "Kalendar dan status program COMSTRA, SLU dan SLU Parlimen.", capBtn("program.manage", "+ Event Baharu", "new-event", "primary")) +
      '<div class="toolbar">' + chips("programs.type", ["Semua"].concat(PROGRAM_TYPES)) + "</div>" +
      '<div class="grid"><section class="panel c8">' + panelHead("Program Calendar", "Klik tarikh untuk lihat butiran", calNav()) + calendar(true) + "</section>" +
      '<section class="panel c4">' + panelHead("Tarikh Dipilih", fmtDate(state.cal.sel)) + eventRows(sel, "Tiada event pada tarikh ini.") + '<div style="margin-top:20px"><p class="sub-head">Event Selesai</p><p class="kpi-value">' + ev.pct + '%</p><p class="small muted">' + ev.done + " selesai daripada " + ev.base + " event yang tarikhnya sudah tiba. Program Batal, Ditangguh dan belum tiba tidak dikira.</p></div></section></div>" +
      '<div class="grid"><section class="panel c12">' + panelHead("Senarai Program", list.length + " program") + table([
        { h: "Tarikh", r: (e) => '<span class="tnum">' + fmtDate(e.date) + "</span>" }, { h: "Program", r: (e) => esc(e.name) }, { h: "Jenis", r: (e) => esc(e.type) }, { h: "Projek", r: (e) => esc(e.project ? projectName(e.project) : "Tiada") }, { h: "Lokasi", r: (e) => esc(e.place) }, { h: "Status", r: (e) => badge(e.status) },
        { h: "Tindakan", r: (e) => (canManageEvent(e) ? btn("Kemas Kini", "edit-event", "small", ' id="ev-' + e.id + '" data-id="' + e.id + '"') : '<span class="muted small">—</span>') }
      ], list, empty("Tiada program dalam skop anda.")) + "</section></div>";
  }

  /* ========== Paparan: DBKL Advertising ========== */
  function viewDbkl() {
    if (LIVE_USER) return viewDbklLive();
    const tabs = ["Permit", "Paparan Iklan", "Work Order", "Pemasangan", "Bukti"].concat(can("dbkl.contractors") ? ["Kontraktor"] : []);
    if (POLICY.scope === "self") tabs.sort((a, b) => (a === "Work Order" ? -1 : b === "Work Order" ? 1 : 0));
    if (!tabs.includes(f("dbkl.tab"))) state.filters["dbkl.tab"] = tabs[0];
    const tab = f("dbkl.tab"), permits = DAL.permits();
    const tile = (c) => '<div class="cat-tile"><strong>' + c + "</strong><span>" + permits.filter((p) => p.category === c).length + " permit · definisi kategori belum disahkan</span></div>";
    let body;
    if (tab === "Permit") body = table([{ h: "Permit", r: (p) => '<span class="tnum">' + p.id + "</span>" }, { h: "Kategori", r: (p) => p.category }, { h: "Kontraktor", r: (p) => esc(p.contractor) }, { h: "Lokasi", r: (p) => esc(p.place) }, { h: "Tamat", r: (p) => '<span class="tnum">' + fmtDate(p.expiry) + "</span>" }, { h: "Status", r: (p) => badge(permitStatus(p)) }], permits.slice().sort((a, b) => a.expiry.localeCompare(b.expiry)), empty("Tiada permit ditugaskan kepada anda."));
    else if (tab === "Paparan Iklan") body = table([{ h: "Paparan", r: (d) => d.id }, { h: "Permit", r: (d) => d.permit }, { h: "Kategori", r: (d) => d.category }, { h: "Kontraktor", r: (d) => esc(d.contractor) }, { h: "Lokasi", r: (d) => esc(d.place) }, { h: "Status Operasi", r: (d) => badge(d.status) }], DAL.displays(), empty("Tiada paparan ditugaskan kepada anda."));
    else if (tab === "Kontraktor") body = table([{ h: "ID", r: (c) => c.id }, { h: "Kontraktor", r: (c) => esc(c.name) }, { h: "Permit", num: true, r: (c) => permits.filter((p) => p.contractor === c.name).length }, { h: "Kerja Aktif", num: true, r: (c) => c.jobs }, { h: "Status", r: (c) => badge(c.status) }], DAL.contractors());
    else if (tab === "Pemasangan") body = table([{ h: "Rekod", r: (i) => i.id }, { h: "Work Order", r: (i) => i.wo }, { h: "Tarikh", r: (i) => fmtDate(i.date) }, { h: "Status", r: (i) => badge(i.status) }], DAL.installations(), empty("Tiada rekod pemasangan dalam skop anda."));
    else if (tab === "Bukti") body = note("Pratonton foto belum tersedia. Storan Google Drive belum disambung; hanya nama fail direkod.") + table([{ h: "Rekod", r: (i) => i.id }, { h: "Work Order", r: (i) => i.wo }, { h: "Fail", r: (i) => esc(i.file) }, { h: "Tarikh", r: (i) => fmtDate(i.date) }, { h: "Oleh", r: (i) => esc(i.by) }], DAL.evidence(), empty("Tiada bukti dalam skop anda."));
    else body = table([{ h: "Work Order", r: (w) => '<span class="tnum">' + w.id + "</span>" }, { h: "Permit", r: (w) => w.permit }, { h: "Kontraktor", r: (w) => esc(w.contractor) }, { h: "Kerja", r: (w) => esc(w.work) }, { h: "Tarikh", r: (w) => dueText(w.due, w.status === "Selesai") }, { h: "Status", r: (w) => badge(w.status) },
      { h: "Tindakan", r: (w) => (canUpdateWo(w) ? '<div class="row-actions">' + btn("Kemas Kini", "update-wo", "small", ' data-id="' + w.id + '"') + btn("Bukti", "new-evidence", "small", ' data-id="' + w.id + '"') + "</div>" : '<span class="muted small">—</span>') }], DAL.workOrders(), empty("Tiada work order ditugaskan kepada anda."));
    return pageHead("DBKL Advertising", "Modul operasi berasingan untuk kontraktor, permit, paparan iklan dan work order.", capBtn("dbkl.manage", "Daftar Permit DBKL", "new-permit", "primary")) +
      '<section class="panel">' + panelHead("Kategori Paparan") + '<div class="cat-tiles">' + ["R3", "R5", "R7"].map(tile).join("") + "</div></section>" +
      '<div class="grid" style="margin-top:16px"><section class="panel c12">' + panelHead(tab) + '<div class="toolbar">' + chips("dbkl.tab", tabs) + "</div>" + body + "</section></div>";
  }

  /* ========== Projects (automatik daripada Program + Order Signboard) ========== */
  /* Keputusan pemilik 16/11/2026: projek dicipta automatik. Rujukan stabil: PRG-<kod>-<No. Fail> / ORD-<ID Order> / PRJ-YYYY-NNNN (manual).
   * Maklumat tambahan (PM, sasaran, catatan, status ganti) + projek manual: projects.meta / projects.save (tab PROJEK). */
  const PJ = { meta: null, bolehUrus: false, pm: [], tiada: false, err: null, busy: false };
  const PJ_JENIS = { COMSTRA: "Comm. Strategy", SLU: "SLU", "SLU PARLIMEN": "SLU Parlimen", "SIGNBOARD 3A": "Signboard 3A", "SIGNBOARD 3B": "Signboard 3B", SIGNBOARD: "Signboard", "LAIN-LAIN": "Lain-lain" };
  const PJ_STATUS = { BARU: ["Baharu", "info"], BERJALAN: ["Berjalan", "warn"], MENUNGGU: ["Menunggu", "neutral"], SELESAI: ["Selesai", "good"], DITANGGUH: ["Ditangguh", "neutral"], BATAL: ["Batal", "bad"] };
  const PJ_KOD = { COMSTRA: "CS", SLU: "SLU", "SLU PARLIMEN": "SLUP" };
  const PJ_KAT_TUGASAN = { COMSTRA: "Communication Strategy", SLU: "Sesi Libat Urus (SLU)", "SLU PARLIMEN": "Sesi Libat Urus (SLU)", "SIGNBOARD 3A": "Signboard Kaedah 3A", "SIGNBOARD 3B": "Signboard Kaedah 3B", "LAIN-LAIN": "Lain-lain" };
  const pjSlug = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const pjTarikhIso = (s) => { const t = String(s || "").trim(); return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : hbtKeIso(t) || ""; };
  const pjBadge = (st) => { const x = PJ_STATUS[st] || [st || "—", "neutral"]; return '<span class="badge ' + x[1] + '">' + esc(x[0]) + "</span>"; };
  const pjLabel = (p) => p.nama + (p.rujukan ? " · " + p.rujukan : "") + " [" + p.ref + "]";
  const pjRefDariTeks = (t) => { const m = /\[((?:PRG|ORD|PRJ)-[A-Z0-9-]+)\]\s*$/.exec(String(t || "").trim()); return m ? m[1] : ""; };

  function pjLoad() {
    if (PJ.busy || !LIVE_USER) return;
    PJ.busy = true;
    LIVE.api("projects.meta")
      .then((o) => { PJ.meta = o.meta || []; PJ.tahap = o.tahap || {}; PJ.bolehTanda = !!o.bolehTandaTahap; PJ.bolehUrus = !!o.bolehUrus; PJ.pm = o.pm || []; PJ.tiada = false; PJ.err = null; })
      .catch((e) => { PJ.meta = []; if (e.code === "TINDAKAN_TAK_SAH") PJ.tiada = true; else PJ.err = e.message; })
      .finally(() => { PJ.busy = false; if (["projects", "planner", "resit"].includes(currentRoute())) refresh(); });
  }
  function pjReload() { PJ.meta = null; pjLoad(); }

  /** Bina senarai projek: automatik (Program + Order) + manual, digabung dengan maklumat tambahan, tugasan dan dokumen. */
  function pjSemua() {
    const meta = {}; (PJ.meta || []).forEach((m) => { meta[m.project_id] = m; });
    const guna = {}, out = [];
    const unik = (base) => { let r = base.slice(0, 60).replace(/-+$/, ""), n = 2; while (guna[r]) r = base.slice(0, 56).replace(/-+$/, "") + "-" + n++; guna[r] = 1; return r; };
    // Rujukan program: No. Fail sah (ada digit, tiada "*" pemegang tempat); jika tiada → nama tetuan.
    // No. Fail yang sama digunakan oleh lebih satu program (jenis sama) → tambah tarikh program supaya unik dan stabil.
    const noFailSah = (v) => (v && !/\*/.test(v) && /\d/.test(v) ? v : "");
    const asasPrg = (p) => "PRG-" + (PJ_KOD[p.jenis] || "P") + "-" + (noFailSah(p.noFail) ? pjSlug(p.noFail) : pjSlug(p.tetuan).replace(/^TETUAN-/, "").slice(0, 40));
    const kiraAsas = {}; (LD.program || []).forEach((p) => { const a = asasPrg(p); kiraAsas[a] = (kiraAsas[a] || 0) + 1; });
    (LD.program || []).forEach((p) => {
      const asas = asasPrg(p);
      const ref = unik(kiraAsas[asas] > 1 && p.tarikh ? asas.slice(0, 50) + "-" + String(p.tarikh).replace(/-/g, "") : asas);
      // Tahap berkesan: tanda dalam SCE CENTRAL (DEV) mengatasi Sheet; "na" dari Sheet kekal N/A
      const ov = (PJ.tahap || {})[ref] || {};
      const tahapEff = {}; ["event", "report", "submission"].forEach((t) => { tahapEff[t] = p.tahap[t] === "na" ? "na" : ov[t] ? (ov[t].siap ? "siap" : "belum") : p.tahap[t]; });
      const perlu = ["event", "report", "submission"].filter((t) => tahapEff[t] !== "na"), siap = perlu.filter((t) => tahapEff[t] === "siap").length;
      let st = { Selesai: "SELESAI", Batal: "BATAL", Ditangguh: "DITANGGUH", "Akan datang": "BARU", "Tarikh belum tetap": "BARU" }[p.kategori] || "BERJALAN";
      if (perlu.length && siap === perlu.length && st !== "BATAL") st = "SELESAI";
      out.push({ ref, sumber: "AUTO", asal: "program", src: p, jenis: PJ_JENIS[p.jenis] ? p.jenis : "LAIN-LAIN", nama: p.tetuan, rujukan: p.noFail, lokasi: p.lokasi, tarikh: pjTarikhIso(p.tarikh), statusSheet: st, nota: p.kategori,
        kemajuan: st === "SELESAI" ? 100 : pct(siap, perlu.length || 3), pmAsal: "", tahapEff, tahapOv: ov });
    });
    (LD.order || []).forEach((o) => {
      const ref = unik("ORD-" + pjSlug(o.id));
      const st = o.status === "SELESAI" ? "SELESAI" : "BERJALAN";
      out.push({ ref, sumber: "AUTO", asal: "order", src: o, jenis: o.kaedah === "3A" || o.kaedah === "3B" ? "SIGNBOARD " + o.kaedah : "SIGNBOARD", nama: o.tetuan || o.id, rujukan: o.id + (o.rujukanJprb ? " · JPRB " + o.rujukanJprb : ""), lokasi: o.lokasi, tarikh: pjTarikhIso(o.tarikhOrder), statusSheet: st,
        nota: st === "SELESAI" ? "Selesai" : "Fail signboard aktif", kemajuan: pct(o.siap, o.perlu), pmAsal: o.staf || "" });
    });
    (PJ.meta || []).filter((m) => m.sumber === "MANUAL").forEach((m) => {
      out.push({ ref: m.project_id, sumber: "MANUAL", asal: "manual", src: m, jenis: m.jenis || "LAIN-LAIN", nama: m.nama, pelanggan: m.pelanggan, rujukan: m.rujukan, lokasi: m.lokasi, tarikh: m.tarikh_mula || String(m.created_at || "").slice(0, 10), statusSheet: m.status || "BARU", nota: "Projek manual", kemajuan: null, pmAsal: "" });
    });
    const tugasan = (LD.tasks && LD.tasks.tasks) || [], dok = DK.list || [];
    out.forEach((p) => {
      const m = meta[p.ref] || {};
      p.status = (p.sumber === "AUTO" && m.status) || p.statusSheet;
      p.pm = m.pm_nama || p.pmAsal; p.pmEmel = m.pm || ""; p.sasaran = m.tarikh_sasaran || ""; p.catatan = m.catatan || "";
      p.tugasan = tugasan.filter((t) => t.project_id === p.ref);
      p.dokumen = dok.filter((d) => d.rujukan_jenis === "PROJEK" && d.rujukan === p.ref);
      if (p.kemajuan === null) { const aktif = p.tugasan.filter((t) => t.status !== "CANCELLED"); p.kemajuan = p.status === "SELESAI" ? 100 : pct(aktif.filter((t) => t.status === "COMPLETED").length, aktif.length); }
      p.rujukanSce = RJ.list ? rjUntukProjek(p) : [];
      p.cari = [p.nama, p.pelanggan, p.rujukan, p.lokasi, p.ref, p.pm, PJ_JENIS[p.jenis], p.nota, rjTeks(p.rujukanSce)].join(" ").toLowerCase();
    });
    return out;
  }
  const pjCari = (ref) => pjSemua().find((p) => p.ref === ref);
  /**
   * Pemilih projek (untuk borang tugasan / pautan / dokumen): kotak carian + kad pendek; projek terpilih dipapar jelas.
   * Nilai disimpan dalam `input` (disorok) sebagai pjLabel(p), jadi pjRefDariTeks() kekal berfungsi.
   * Pulangkan { papar(bool) } untuk menunjuk / menyorok pemilih (contoh Documents bila "Dipaut kepada" bukan Projek).
   */
  function pjPemilih(input) {
    const wrap = document.createElement("div"); wrap.className = "pj-pilih";
    wrap.innerHTML = '<div class="pj-pilih-terpilih"></div><input type="search" class="pj-pilih-cari" placeholder="Cari nama tetuan, no. fail atau ID order…" autocomplete="off" aria-label="Cari projek"><div class="pj-pilih-senarai" role="list"></div>';
    const terpilih = wrap.querySelector(".pj-pilih-terpilih"), cari = wrap.querySelector(".pj-pilih-cari"), senarai = wrap.querySelector(".pj-pilih-senarai");
    input.hidden = true; input.insertAdjacentElement("afterend", wrap);
    const kad = (p) => '<span class="pj-pilih-nama">' + esc(p.nama) + '</span><span class="pj-pilih-info"><span class="badge neutral">' + esc(PJ_JENIS[p.jenis] || p.jenis) + "</span> " + pjBadge(p.status) + ' <span class="small muted">' + esc(p.rujukan || (p.asal === "program" ? "Tiada No. Fail" : p.ref)) + (p.tarikh ? " · " + esc(isoKeHbt(p.tarikh)) : "") + "</span></span>";
    const sedia = () => LD.program && LD.order && PJ.meta !== null;
    function render() {
      const ref = pjRefDariTeks(input.value), p = ref ? pjCari(ref) : null;
      if (p) {
        terpilih.innerHTML = '<div class="pj-pilih-kad dipilih"><span class="pj-pilih-tanda" aria-hidden="true">✓</span><span class="pj-pilih-isi">' + kad(p) + '</span><button type="button" class="btn small pj-pilih-tukar">Tukar</button></div>';
        cari.hidden = true; senarai.hidden = true; return;
      }
      terpilih.innerHTML = ref ? '<p class="small muted">Projek ' + esc(ref) + " sedang dimuatkan…</p>" : "";
      cari.hidden = false; senarai.hidden = false;
      if (!sedia()) { senarai.innerHTML = '<p class="small muted" role="status">Memuatkan senarai projek…</p>'; return; }
      const kata = cari.value.toLowerCase().split(/\s+/).filter(Boolean);
      const aktif = (x) => !["SELESAI", "BATAL"].includes(x.status);
      const list = pjSemua().filter((x) => x.status !== "BATAL" && kata.every((w) => x.cari.includes(w)))
        .sort((a, b) => (aktif(b) - aktif(a)) || (b.tarikh || "").localeCompare(a.tarikh || ""));
      senarai.innerHTML = (list.length ? list.slice(0, 6).map((x) => '<button type="button" class="pj-pilih-kad" data-pjref="' + esc(x.ref) + '">' + kad(x) + "</button>").join("") : '<p class="small muted">Tiada projek sepadan dengan "' + esc(cari.value) + '".</p>') +
        (list.length > 6 ? '<p class="small muted">+ ' + (list.length - 6) + " projek lagi. Taip untuk menapis.</p>" : "") +
        '<p class="small muted">' + (kata.length ? "" : "Projek aktif dipapar dahulu. ") + "Tiada dalam senarai? Cipta di Projects → + Projek Baharu, kemudian pilih di sini.</p>";
    }
    const set = (v) => { input.value = v; input.dispatchEvent(new Event("change", { bubbles: true })); render(); };
    wrap.addEventListener("click", (ev) => {
      const k = ev.target.closest("[data-pjref]");
      if (k) { const x = pjCari(k.dataset.pjref); if (x) set(pjLabel(x)); return; }
      if (ev.target.closest(".pj-pilih-tukar")) { set(""); cari.value = ""; render(); cari.focus(); }
    });
    cari.addEventListener("input", render);
    cari.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); const k = senarai.querySelector("[data-pjref]"); if (k) k.click(); } });
    render();
    // Data Program / Order / projek manual belum sampai: papar semula bila tiba (maks ~20 s)
    if (!sedia()) {
      if (!LD.program) liveLoad("program"); if (!LD.order) liveLoad("order"); if (PJ.meta === null) pjLoad();
      let n = 0; const ulang = () => { if (!wrap.isConnected) return; if (sedia()) { render(); return; } if (++n < 40) setTimeout(ulang, 500); };
      setTimeout(ulang, 500);
    }
    return { papar(ya) { wrap.hidden = !ya; input.hidden = ya; if (ya) render(); } };
  }

  /** Butang pintas dokumen projek program: + Laporan (link Canva) dan + Surat Jemputan (PDF). */
  const pjButangDok = (p) => (DK.bolehTambah ? btn("+ Laporan", "pj-laporan", "small", ' data-ref="' + esc(p.ref) + '"') + btn("+ Surat Jemputan", "pj-surat", "small", ' data-ref="' + esc(p.ref) + '"') : "");
  const pjAdaDok = (p, kat) => p.dokumen.some((d) => d.kategori === kat);
  const pjTandaDok = (p, kat, label) => '<span class="pj-tanda-dok ' + (pjAdaDok(p, kat) ? "ada" : "tiada") + '">' + (pjAdaDok(p, kat) ? "✓ " : "○ ") + esc(label) + "</span>";
  /** Panel Dashboard: projek Comstra / SLU aktif terkini dengan butang pintas + Laporan / + Surat Jemputan (17/11/2026). */
  function pjPanelDashboard() {
    if (!LD.program && !LD.err.program) liveLoad("program");
    if (!LD.order && !LD.err.order) liveLoad("order");
    if (!DK.list && !DK.err) dkLoad();
    const sedia = LD.program && LD.order && DK.list;
    const senarai = sedia ? pjSemua().filter((p) => p.asal === "program" && !["SELESAI", "BATAL"].includes(p.status)).sort((a, b) => (b.tarikh || "").localeCompare(a.tarikh || "")).slice(0, 6) : [];
    return '<section class="panel" style="margin-top:16px">' + panelHead("Projek Comstra / SLU Aktif", sedia ? senarai.length + " projek terkini" : "", routeLink("projects", "Semua projek"), liveTag) +
      (!sedia ? '<p class="muted small" role="status">' + (LD.err.program || DK.err ? esc(LD.err.program || DK.err) : "Memuatkan projek…") + "</p>"
        : senarai.length ? '<ul class="pj-pintas">' + senarai.map((p) => '<li><div class="pj-pintas-info"><button type="button" class="text-link pj-nama" data-action="pj-buka" data-ref="' + esc(p.ref) + '">' + esc(p.nama) + "</button>" +
          '<span class="small muted">' + esc(PJ_JENIS[p.jenis] || p.jenis) + " · " + esc(isoKeHbt(p.tarikh) || "Tarikh belum tetap") + " · " + esc(p.nota || "") + "</span>" +
          '<span class="pj-tanda-baris">' + pjTandaDok(p, "Laporan", "Laporan") + pjTandaDok(p, "Surat Jemputan", "Surat jemputan") + "</span></div>" +
          '<div class="pj-pintas-butang">' + pjButangDok(p) + "</div></li>").join("") + "</ul>"
        : '<p class="muted small">Tiada projek Comstra / SLU aktif sekarang.</p>') + "</section>";
  }

  function viewProjectsLive() {
    const head = (x) => pageHead("Projects", "Semua projek SCE di satu tempat: dicipta automatik daripada rekod Program dan Order Signboard, lengkap dengan tugasan dan dokumen. " + liveStamp("program"), (x || "") + " " + liveTag);
    const gate = liveGate("program") || liveGate("order");
    if (gate) return head() + gate;
    if (!LD.tasks && !LD.err.tasks && LIVE_USER.role !== "VIEWER") liveLoad("tasks");
    if (!DK.list && !DK.err) dkLoad();
    if (PJ.meta === null) pjLoad();
    if (!RJ.list && !RJ.busy) rjLoad();
    ["pj.status:Aktif", "pj.jenis:Semua", "pj.susun:baru"].forEach((x) => { const [k, v] = x.split(":"); if (!f(k)) state.filters[k] = v; });
    const semua = pjSemua(), st = f("pj.status"), jn = f("pj.jenis"), kata = f("pj.q").toLowerCase().split(/\s+/).filter(Boolean);
    const aktif = (p) => !["SELESAI", "BATAL"].includes(p.status);
    let list = semua.filter((p) => (st === "Semua" || (st === "Aktif" ? aktif(p) : p.status === "SELESAI")) && (jn === "Semua" || PJ_JENIS[p.jenis] === jn || (jn === "Signboard" && p.jenis.indexOf("SIGNBOARD") === 0)) && kata.every((w) => p.cari.includes(w)));
    const susun = f("pj.susun");
    list.sort(susun === "nama" ? (a, b) => a.nama.localeCompare(b.nama) : susun === "sasaran" ? (a, b) => (a.sasaran || "9999").localeCompare(b.sasaran || "9999") : (a, b) => (b.tarikh || "").localeCompare(a.tarikh || ""));
    const stat = (label, val, sub, tapis) => '<button type="button" class="stat stat-btn" data-action="pj-tapis" data-tapis="' + tapis + '"><dt>' + esc(label) + "</dt><dd>" + val + '</dd><span class="small muted">' + esc(sub) + "</span></button>";
    const sb = semua.filter((p) => p.asal === "order" && aktif(p)).length, prg = semua.filter((p) => p.asal === "program" && aktif(p)).length;
    const tambah = PJ.bolehUrus && !PJ.tiada ? btn("+ Projek Baharu", "pj-baru", "primary") : "";
    return head(tambah) +
      (PJ.tiada ? note("PM, tarikh sasaran dan projek manual akan aktif selepas backend dikemas kini. Senarai projek di bawah sudah menggunakan rekod sebenar.") : "") +
      (PJ.err ? note("Maklumat tambahan projek tidak dapat dimuatkan: " + PJ.err) : "") +
      '<section class="panel"><dl class="stats">' + stat("Projek aktif", semua.filter(aktif).length, "daripada " + semua.length + " projek", "Aktif") + stat("Signboard dalam proses", sb, "Order Kaedah 3A / 3B", "Signboard") + stat("Program aktif", prg, "Comstra / SLU", "Program") + stat("Selesai", semua.filter((p) => p.status === "SELESAI").length, "projek ditutup", "Selesai") + "</dl></section>" +
      '<section class="panel" style="margin-top:16px">' + panelHead("Senarai Projek", list.length + " projek", "", liveTag) +
      '<div class="toolbar pj-cari">' + searchBox("pj.q", "Cari tetuan, no. fail, ID order, lokasi, PM…") + filterSelect("pj.susun", "Susun", [["baru", "Terbaru"], ["sasaran", "Tarikh sasaran"], ["nama", "Nama A–Z"]]) + "</div>" +
      '<div class="toolbar">' + chips("pj.status", ["Aktif", "Selesai", "Semua"]) + '<span class="chips-sep" aria-hidden="true"></span>' + chips("pj.jenis", ["Semua", "Comm. Strategy", "SLU", "SLU Parlimen", "Signboard", "Lain-lain"]) + "</div>" +
      table([
        { h: "Projek", r: (p) => '<button type="button" class="text-link pj-nama" data-action="pj-buka" data-ref="' + esc(p.ref) + '">' + esc(p.nama) + '</button><br><span class="small muted">' + (p.rujukanSce.length ? '<b class="tnum">' + esc(rjTeks(p.rujukanSce)) + "</b> · " : "") + esc(p.rujukan || (p.asal === "program" ? "Tiada No. Fail" : p.ref)) + "</span>" },
        { h: "Jenis", r: (p) => '<span class="badge neutral">' + esc(PJ_JENIS[p.jenis] || p.jenis) + "</span>" },
        { h: "Tarikh", r: (p) => '<span class="tnum">' + esc(isoKeHbt(p.tarikh) || "—") + "</span>" },
        { h: "PM", r: (p) => esc(p.pm ? namaPapar(p.pm) : "—") },
        { h: "Kemajuan", r: (p) => progress(p.kemajuan || 0, p.status === "SELESAI" ? "good" : "") },
        { h: "Tugasan", num: true, r: (p) => (p.tugasan.length ? '<span class="tnum">' + p.tugasan.filter((t) => t.status === "COMPLETED").length + "/" + p.tugasan.length + "</span>" : '<span class="muted">—</span>') },
        { h: "Dokumen", num: true, r: (p) => (p.dokumen.length ? '<span class="tnum">' + p.dokumen.length + "</span>" : '<span class="muted">—</span>') },
        { h: "Status", r: (p) => pjBadge(p.status) + '<br><span class="small muted">' + esc(p.nota || "") + "</span>" }
      ], list, empty(kata.length ? "Tiada projek sepadan dengan carian \"" + f("pj.q") + "\"." : "Tiada projek dalam penapis ini.")) + "</section>";
  }

  function pjBuka(ref) {
    const p = pjCari(ref);
    if (!p) { toast("Projek tidak dijumpai. Rekod mungkin belum dimuatkan."); return; }
    const s = p.src, bolehTugas = LD.tasks && LD.tasks.bolehCipta;
    const tunggu = (!LD.tasks && !LD.err.tasks && LIVE_USER.role !== "VIEWER") || (!DK.list && !DK.err);
    if (!LD.tasks && !LD.err.tasks && LIVE_USER.role !== "VIEWER") liveLoad("tasks");
    if (!DK.list && !DK.err) dkLoad();
    let langkah = "";
    if (p.asal === "order" && s.langkah && s.langkah.length) langkah = '<p class="sub-head" style="margin-top:16px">Checklist DBKL (' + s.siap + "/" + s.perlu + ')</p><ol class="pj-langkah">' + s.langkah.map((l) => '<li class="' + l.status + '"><span class="pj-tanda">' + (l.status === "siap" ? "✓" : l.status === "na" ? "N/A" : "") + "</span>" + esc(l.nama) + (l.tarikh ? ' <span class="small muted">' + esc(l.tarikh) + "</span>" : "") + "</li>").join("") + "</ol>";
    if (p.asal === "program") {
      const boleh = PJ.bolehTanda && !PJ.tiada;
      langkah = '<p class="sub-head" style="margin-top:16px">Tahap program</p><ol class="pj-langkah">' + [["event", "Event"], ["report", "Report"], ["submission", "Submission"]].map(([t, n]) => {
        const v = p.tahapEff[t], o = p.tahapOv[t], sheet = s.tahap[t];
        // Klik seterusnya: nilai sama dengan Sheet → kembali ikut Sheet (null); jika tidak → ganti (true / false)
        const seterusnya = v === "siap" ? (sheet === "siap" ? "0" : "null") : (sheet === "siap" ? "null" : "1");
        const asal = o ? "Ditanda dalam SCE CENTRAL oleh " + namaPapar(o.oleh || "") + " · " + dkTarikh(o.pada) : v === "siap" ? "Dari rekod Sheet" : "";
        if (v === "na") return '<li class="na"><span class="pj-tanda">N/A</span>' + n + "</li>";
        const tanda = '<span class="pj-tanda">' + (v === "siap" ? "✓" : "") + "</span>";
        return '<li class="' + (v === "siap" ? "siap" : "belum") + '">' + (boleh ? '<button type="button" class="pj-tahap-btn" data-action="pj-tahap" data-ref="' + esc(p.ref) + '" data-t="' + t + '" data-siap="' + seterusnya + '" aria-pressed="' + (v === "siap") + '" title="' + (v === "siap" ? "Klik untuk nyahtanda" : "Klik untuk tanda selesai") + '">' + tanda + n + "</button>" : tanda + n) +
          (asal ? ' <span class="small muted">' + esc(asal) + "</span>" : "") + "</li>";
      }).join("") + "</ol>" + (boleh ? '<p class="small muted">Klik untuk tanda / nyahtanda. Disimpan dalam SCE CENTRAL sahaja. Rekod syarikat (Sheet) tidak berubah, jadi kemas kini juga dalam dashboard lama sehingga pindahan penuh.</p>' : "") +
      (s.linkReport && /^https?:\/\//i.test(s.linkReport) ? '<p class="small"><a href="' + esc(s.linkReport) + '" target="_blank" rel="noopener noreferrer">Buka laporan ↗</a></p>' : "");
    }
    const tugasan = '<p class="sub-head pj-sub" style="margin-top:16px"><span>Tugasan (' + p.tugasan.length + ")</span>" + (bolehTugas ? btn("+ Tugasan", "pj-tugasan", "small", ' data-ref="' + esc(p.ref) + '"') : "") + "</p>" +
      (p.tugasan.length ? '<ul class="live-list">' + p.tugasan.map((t) => '<li><button type="button" class="text-link tnum" data-action="lt-open" data-id="' + esc(t.task_id) + '">' + esc(t.task_id) + "</button><span>" + esc(t.title) + " · " + ltBadge(t) + '</span><span class="muted small">' + (t.due_date ? "Tarikh akhir " + esc(isoKeHbt(t.due_date)) : "") + "</span></li>").join("") + "</ul>" : '<p class="small muted">' + (LD.tasks ? "Belum ada tugasan untuk projek ini." : "Memuatkan tugasan…") + "</p>");
    const dokumen = '<p class="sub-head pj-sub" style="margin-top:16px"><span>Dokumen (' + p.dokumen.length + ")</span><span class=\"pj-pintas-butang\">" + (p.asal === "program" ? pjButangDok(p) : "") + (DK.bolehTambah ? btn("+ Dokumen", "pj-dokumen", "small", ' data-ref="' + esc(p.ref) + '"') : "") + "</span></p>" +
      (p.asal === "program" && DK.list ? '<p class="pj-tanda-baris">' + pjTandaDok(p, "Laporan", "Laporan") + pjTandaDok(p, "Surat Jemputan", "Surat jemputan") + "</p>" : "") +
      (p.dokumen.length ? '<ul class="live-list">' + p.dokumen.map((d) => '<li><button type="button" class="text-link" data-action="dk-lihat" data-id="' + esc(d.doc_id) + '">' + esc(d.tajuk) + "</button><span>" + esc(d.kategori) + " · " + esc((DK_JENIS[d.jenis] || DK_JENIS.LINK)[0]) + "</span></li>").join("") + "</ul>" : '<p class="small muted">' + (DK.list ? "Belum ada dokumen untuk projek ini." : "Memuatkan dokumen…") + "</p>");
    const ubah = PJ.bolehUrus && !PJ.tiada ? btn("Ubah maklumat", "pj-ubah", "", ' data-ref="' + esc(p.ref) + '"') + " " : "";
    const ops = p.asal === "order" ? btn("Buka fail signboard (gambar)", "live-order", "", ' data-id="' + esc(s.id) + '"') + " " : p.asal === "program" ? btn("Buka rekod program", "live-detail", "", ' data-kunci="' + esc(s.kunci) + '"') + " " : "";
    openInfo({ title: p.nama, actions: ubah + ops, body: detailList([
      ["Status", pjBadge(p.status) + (p.nota ? ' <span class="small muted">' + esc(p.nota) + "</span>" : "")], ["Kemajuan", progress(p.kemajuan || 0, p.status === "SELESAI" ? "good" : "")],
      ["Jenis", esc(PJ_JENIS[p.jenis] || p.jenis)], ["Rujukan", esc(p.rujukan || "—")], ["Pelanggan", esc(p.pelanggan || (p.asal !== "manual" ? p.nama : "") || "—")], ["Lokasi", esc(p.lokasi || "—")],
      ["Tarikh", esc(isoKeHbt(p.tarikh) || "—")], ["PM", esc(p.pm ? namaPapar(p.pm) : "—")], ["Tarikh sasaran", esc(isoKeHbt(p.sasaran) || "—")], ["Catatan", p.catatan ? esc(p.catatan).replace(/\n/g, "<br>") : "—"],
      ["No. Rujukan SCE", (p.rujukanSce.length ? p.rujukanSce.map((r) => '<button type="button" class="text-link tnum" data-action="rj-buka" data-id="' + esc(r.ruj_id) + '">' + esc(r.no_rujukan) + "</button>").join(", ") : '<span class="muted">—</span>') +
        (RJ.bolehJana && !RJ.err ? " " + btn("+ Jana", "pj-ruj", "small", ' data-ref="' + esc(p.ref) + '"') : "")],
      ["ID projek", '<span class="tnum small">' + esc(p.ref) + "</span>"]
    ]) + langkah + tugasan + dokumen });
    modal.classList.add("modal-slip"); setTimeout(() => modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true }), 0);
    // Tugasan / dokumen belum sampai: papar semula projek yang sama bila data tiba
    if (tunggu) { const tajuk = p.nama; setTimeout(() => { const h = modal.querySelector("#modal-title"); if (modal.open && h && h.textContent === tajuk && modal.querySelector(".pj-sub")) pjBuka(ref); }, 900); }
  }

  /** Paut / tukar / buang projek untuk tugasan sedia ada (tasks.setProject). */
  function pjPautTugasan(id) {
    const t = state.ltTask && state.ltTask.task_id === id ? state.ltTask : null; if (!t) return;
    if (!LD.program) liveLoad("program"); if (!LD.order) liveLoad("order");
    const kini = t.project_id ? pjCari(t.project_id) : null;
    openForm({ live: true, title: (t.project_id ? "Tukar projek: " : "Pautkan ke projek: ") + t.task_id, submit: "Simpan", fields: [
      { name: "projek", label: "Projek", full: true, maxlength: 250, value: kini ? pjLabel(kini) : "", help: "Cari dan klik projek. Tekan Tukar kemudian Simpan tanpa memilih untuk membuang pautan." }
    ], intro: note("Tugasan: " + t.title + ". Perubahan direkod dalam sejarah tugasan."),
      onSubmit: async (v) => {
        const teks = String(v.projek || "").trim(), ref = teks ? pjRefDariTeks(teks) : "";
        if (teks && !ref) { toast("Projek tidak dikenali. Pilih dari senarai."); return; }
        try { await LIVE.api("tasks.setProject", { task_id: t.task_id, project_id: ref, version: t.version }); toast(ref ? "Tugasan dipautkan ke projek." : "Pautan projek dibuang."); }
        catch (e) { toast(e.message); }
        LD.tasks = null; liveLoad("tasks"); liveTaskOpen(t.task_id);
      } });
    const fm = modal.querySelector("form"); pjPemilih(fm.querySelector("[name=projek]"));
  }

  function pjBorang(ref) {
    const p = ref ? pjCari(ref) : null, auto = p && p.sumber === "AUTO", m = p ? (PJ.meta || []).find((x) => x.project_id === p.ref) || {} : {};
    const pmOpt = [["", "— Tiada —"]].concat(PJ.pm.map((u) => [u.emel, namaPapar(u.nama)]));
    const stOpt = Object.entries(PJ_STATUS).map(([k, v]) => [k, v[0]]);
    const fields = auto ? [
      { name: "pm", label: "PM bertanggungjawab", type: "select", options: pmOpt, value: m.pm || "" },
      { name: "tarikh_sasaran", label: "Tarikh sasaran siap", type: "date", value: m.tarikh_sasaran || "" },
      { name: "status", label: "Status", type: "select", options: [["", "Ikut rekod Sheet (" + (PJ_STATUS[p.statusSheet] || [p.statusSheet])[0] + ")"]].concat(stOpt), value: m.status || "" },
      { name: "catatan", label: "Catatan", type: "textarea", full: true, maxlength: 1000, value: m.catatan || "" }
    ] : [
      { name: "nama", label: "Nama projek", required: true, full: true, maxlength: 150, value: m.nama || "" },
      { name: "jenis", label: "Jenis", type: "select", options: Object.keys(PJ_KOD).concat(["SIGNBOARD 3A", "SIGNBOARD 3B", "LAIN-LAIN"]).map((k) => [k, PJ_JENIS[k]]), value: m.jenis || "LAIN-LAIN" },
      { name: "pelanggan", label: "Pelanggan", maxlength: 150, value: m.pelanggan || "" },
      { name: "rujukan", label: "No. rujukan (pilihan)", maxlength: 80, value: m.rujukan || "" },
      { name: "lokasi", label: "Lokasi", maxlength: 200, value: m.lokasi || "" },
      { name: "pm", label: "PM bertanggungjawab", type: "select", options: pmOpt, value: m.pm || "" },
      { name: "status", label: "Status", type: "select", options: stOpt, value: m.status || "BARU" },
      { name: "tarikh_mula", label: "Tarikh mula", type: "date", value: m.tarikh_mula || "" },
      { name: "tarikh_sasaran", label: "Tarikh sasaran siap", type: "date", value: m.tarikh_sasaran || "" },
      { name: "catatan", label: "Catatan", type: "textarea", full: true, maxlength: 1000, value: m.catatan || "" }
    ];
    openForm({ live: true, title: p ? "Ubah: " + p.nama : "Projek Baharu", submit: p ? "Simpan" : "Cipta Projek", fields,
      intro: auto ? note("Maklumat asal (tetuan, no. fail, tarikh, checklist) datang dari Sheet operasi dan tidak diubah di sini.") : p ? "" : note("Gunakan hanya untuk kerja yang tiada dalam rekod Program atau Order Signboard. Projek Comstra / SLU / Signboard dicipta automatik."),
      onSubmit: async (v) => {
        try {
          const o = await LIVE.api("projects.save", Object.assign({ sumber: auto ? "AUTO" : "MANUAL", project_id: p ? p.ref : "" }, v));
          toast(p ? "Disimpan." : "Projek dicipta: " + o.project_id);
          PJ.meta = null; PJ.busy = false;
          await LIVE.api("projects.meta").then((x) => { PJ.meta = x.meta || []; PJ.tahap = x.tahap || {}; PJ.bolehTanda = !!x.bolehTandaTahap; PJ.bolehUrus = !!x.bolehUrus; PJ.pm = x.pm || []; });
          refresh(); pjBuka(o.project_id);
        } catch (e) { toast(e.message); }
      } });
  }

  /* ========== No. Rujukan SCE (daftar running number, 18/11/2026) ========== */
  /* Rekod diimport dari fail "Running Number - Sri Cheras Enterprise"; nombor baharu dijana oleh SCE CENTRAL (rujukan.jana). */
  const RJ = { list: null, bolehJana: false, bolehUbah: false, bolehBuang: false, err: null, busy: false };
  const RJ_SIRI = { CS: "Comm. Strategy (BIL./CS)", LU: "SLU (BIL./LU)", SURAT: "Surat (L-0000)", R3A: "Kaedah 3A (SCE/R3A)", R3B: "Kaedah 3B (SCE/R3B)", SLU: "Quotation SLU (SCE/SLU)", INV: "Invois" };
  const RJ_SIRI_PENDEK = { CS: "CS", LU: "SLU", SURAT: "Surat", R3A: "Kaedah 3A", R3B: "Kaedah 3B", SLU: "Quo. SLU", INV: "Invois" };
  const rjNormalFail = (v) => { const s = String(v || "").toUpperCase().replace(/\s+/g, "").replace(/[.]/g, ""); return /\*/.test(s) || !/\d/.test(s) ? "" : s; };
  function rjLoad() {
    if (RJ.busy || !LIVE_USER || LIVE_USER.role === "VIEWER") return;
    RJ.busy = true;
    LIVE.api("rujukan.list")
      .then((o) => { RJ.list = o.rujukan || []; RJ.bolehJana = !!o.bolehJana; RJ.bolehUbah = !!o.bolehUbah; RJ.bolehBuang = !!o.bolehBuang; RJ.err = null; })
      .catch((e) => { RJ.list = RJ.list || []; RJ.err = e.code === "TINDAKAN_TAK_SAH" ? "Daftar No. Rujukan belum aktif (backend belum dikemas kini)." : e.message; })
      .finally(() => { RJ.busy = false; if (["rujukan", "projects"].includes(currentRoute())) refresh(); });
  }
  function rjReload() { RJ.list = null; rjLoad(); refresh(); }
  /** Rekod rujukan bagi projek: dipaut terus (project_id) atau padanan No. Fail (program CS ↔ Comstra, LU ↔ SLU). */
  function rjUntukProjek(p) {
    const semua = RJ.list || [];
    const terus = semua.filter((r) => r.project_id === p.ref);
    if (p.asal !== "program") return terus;
    const nf = rjNormalFail(p.src && p.src.noFail), siri = p.jenis === "COMSTRA" ? "CS" : "LU";
    // Padanan: No. Fail sah; jika tiada / tiada padanan → nama tetuan (tanpa "TETUAN", tanda baca). Lebih satu → tapis ikut tarikh.
    const nama = (v) => String(v || "").toUpperCase().replace(/^TETUAN\s+/, "").replace(/[^A-Z0-9]+/g, "");
    let cocok = nf ? semua.filter((r) => !r.project_id && r.siri === siri && rjNormalFail(r.no_fail) === nf) : [];
    if (!cocok.length) cocok = semua.filter((r) => !r.project_id && r.siri === siri && nama(r.tetuan) && nama(r.tetuan) === nama(p.nama));
    if (cocok.length > 1 && p.tarikh) { const t = cocok.filter((r) => r.tarikh === p.tarikh); if (t.length) cocok = t; }
    return terus.concat(cocok.filter((r) => !terus.includes(r)));
  }
  const rjSiriProjek = (p) => (p.jenis === "COMSTRA" ? "CS" : /SLU/.test(p.jenis) ? "LU" : p.jenis === "SIGNBOARD 3B" ? "R3B" : p.jenis === "SIGNBOARD 3A" ? "R3A" : "SURAT");
  const rjTeks = (senarai) => senarai.map((r) => r.no_rujukan).join(", ");
  const rjBendera = (r) => (r.bendera || "").split(",").filter(Boolean).map((b) => '<span class="badge ' + (b === "BERTINDIH" ? "bad" : "warn") + '">' + (b === "BERTINDIH" ? "Bertindih – perlu semak" : "Format luar biasa") + "</span>").join(" ");
  /** Pratonton nombor seterusnya (sama logik dengan rujukanSeterusnya_ di backend; nombor muktamad diberi oleh server). */
  function rjSeterusnya(siri, o) {
    const aktif = (RJ.list || []).filter((r) => r.siri === siri), tahun = String(o.tahun || TODAY.slice(0, 4));
    const maks = (arr) => arr.reduce((a, r) => Math.max(a, Number(r.nombor) || 0), 0);
    if (siri === "CS" || siri === "LU") return "BIL." + (maks(aktif.filter((r) => String(r.tahun) === tahun)) + 1) + "/" + siri + "/" + tahun;
    if (siri === "SURAT") { const k = String(o.kod_tengah || "").toUpperCase().replace(/\s+/g, ""); return k ? "SCE/" + k + "/L-" + String(maks(aktif) + 1).padStart(4, "0") : "SCE/<kod>/L-" + String(maks(aktif) + 1).padStart(4, "0"); }
    if (siri === "R3B" || siri === "R3A" || siri === "SLU") { const k = String(o.kod || "").toUpperCase().replace(/[^A-Z]/g, ""), m = /^(\d{4})-(\d{2})/.exec(o.tarikh || TODAY); const aw = "SCE/" + siri + "/" + m[2] + "/" + m[1].slice(2) + "/" + (k || "<KOD>"); return aw + String(maks(aktif.filter((r) => String(r.no_rujukan).toUpperCase().indexOf(aw) === 0)) + 1).padStart(2, "0"); }
    return "";
  }

  /**
   * Pemilih No. Rujukan SCE dalam borang: cari nombor sedia ada atau jana nombor baharu tanpa meninggalkan borang.
   * `input` (disorok) menyimpan teks No. Rujukan. `konteks()` → { tetuan, no_fail, perkara, tarikh, project_id, siri }.
   */
  function rjPemilih(input, konteks) {
    if (!RJ.list && !RJ.busy) rjLoad();
    const wrap = document.createElement("div"); wrap.className = "pj-pilih rj-pilih";
    wrap.innerHTML = '<div class="pj-pilih-terpilih"></div><input type="search" class="pj-pilih-cari" placeholder="Cari No. Rujukan, tetuan atau No. Fail…" autocomplete="off" aria-label="Cari No. Rujukan SCE"><div class="pj-pilih-senarai" role="list"></div>' +
      '<div class="rj-jana" hidden><div class="rj-jana-baris"><select class="inline-select" data-rj="siri" aria-label="Siri"><option value="CS">Comm. Strategy (BIL./CS)</option><option value="LU">SLU (BIL./LU)</option><option value="SURAT">Surat (L-0000)</option><option value="R3A">Kaedah 3A (SCE/R3A)</option><option value="R3B">Kaedah 3B (SCE/R3B)</option><option value="SLU">Quotation SLU (SCE/SLU)</option></select>' +
      '<input data-rj="kod_tengah" placeholder="Kod tengah, cth AIA/ET" maxlength="20" hidden><input data-rj="kod" placeholder="Kod pelanggan, cth TTII" maxlength="10" hidden></div><p class="small rj-pratonton"></p><div class="rj-jana-baris">' +
      '<button type="button" class="btn small primary" data-rj="jana">Jana nombor ini</button><button type="button" class="btn small" data-rj="batal">Batal</button></div></div>';
    const terpilih = wrap.querySelector(".pj-pilih-terpilih"), cari = wrap.querySelector(".pj-pilih-cari"), senarai = wrap.querySelector(".pj-pilih-senarai"), jana = wrap.querySelector(".rj-jana");
    const q = (k) => wrap.querySelector('[data-rj="' + k + '"]');
    input.hidden = true; input.insertAdjacentElement("afterend", wrap);
    const kad = (r) => '<span class="pj-pilih-nama tnum">' + esc(r.no_rujukan) + '</span><span class="pj-pilih-info"><span class="badge neutral">' + esc(RJ_SIRI_PENDEK[r.siri] || r.siri) + "</span> " + rjBendera(r) +
      ' <span class="small muted">' + esc((r.tetuan || r.perkara || "").slice(0, 60)) + (r.tarikh ? " · " + esc(isoKeHbt(r.tarikh)) : "") + "</span></span>";
    function render() {
      const no = input.value.trim();
      if (no) {
        const r = (RJ.list || []).find((x) => x.no_rujukan === no);
        terpilih.innerHTML = '<div class="pj-pilih-kad dipilih"><span class="pj-pilih-tanda" aria-hidden="true">✓</span><span class="pj-pilih-isi">' + (r ? kad(r) : '<span class="pj-pilih-nama tnum">' + esc(no) + "</span>") + '</span><button type="button" class="btn small" data-rj="tukar">Tukar</button></div>';
        cari.hidden = senarai.hidden = true; jana.hidden = true; return;
      }
      terpilih.innerHTML = ""; cari.hidden = false; senarai.hidden = !jana.hidden;
      if (!RJ.list) { senarai.innerHTML = '<p class="small muted" role="status">' + (RJ.err ? esc(RJ.err) : "Memuatkan No. Rujukan…") + "</p>"; return; }
      const k = konteks ? konteks() : {}, nf = rjNormalFail(k.no_fail), kata = cari.value.toLowerCase().split(/\s+/).filter(Boolean);
      const skor = (r) => (k.project_id && r.project_id === k.project_id ? 3 : 0) + (nf && rjNormalFail(r.no_fail) === nf ? 2 : 0);
      const list = RJ.list.filter((r) => kata.every((w) => [r.no_rujukan, r.tetuan, r.no_fail, r.perkara, r.jenis].join(" ").toLowerCase().includes(w)))
        .sort((a, b) => skor(b) - skor(a) || (b.tarikh || b.created_at || "").localeCompare(a.tarikh || a.created_at || ""));
      senarai.innerHTML = (list.length ? list.slice(0, 5).map((r) => '<button type="button" class="pj-pilih-kad" data-rjno="' + esc(r.no_rujukan) + '">' + kad(r) + "</button>").join("") : '<p class="small muted">Tiada No. Rujukan sepadan.</p>') +
        (RJ.bolehJana && !RJ.err ? '<button type="button" class="btn small" data-rj="buka-jana">+ Jana nombor baharu</button>' : "");
    }
    function pratonton() {
      const siri = q("siri").value, k = konteks ? konteks() : {};
      q("kod_tengah").hidden = siri !== "SURAT"; q("kod").hidden = siri !== "R3B" && siri !== "R3A" && siri !== "SLU";
      wrap.querySelector(".rj-pratonton").innerHTML = "Nombor seterusnya: <b class=\"tnum\">" + esc(rjSeterusnya(siri, { tahun: (k.tarikh || TODAY).slice(0, 4), tarikh: k.tarikh || TODAY, kod_tengah: q("kod_tengah").value, kod: q("kod").value })) + "</b>" +
        (k.tetuan || k.perkara ? '<br><span class="muted">Untuk: ' + esc((k.tetuan || k.perkara).slice(0, 80)) + "</span>" : '<br><span class="muted">Pilih projek atau isi tajuk dahulu supaya rekod rujukan lengkap.</span>');
    }
    const set = (v) => { input.value = v; input.dispatchEvent(new Event("change", { bubbles: true })); render(); };
    wrap.addEventListener("click", async (ev) => {
      const pilih = ev.target.closest("[data-rjno]"); if (pilih) { set(pilih.dataset.rjno); return; }
      const t = ev.target.closest("[data-rj]"); if (!t) return;
      const a = t.dataset.rj;
      if (a === "tukar") { set(""); cari.value = ""; render(); cari.focus(); }
      else if (a === "buka-jana") { const k = konteks ? konteks() : {}; if (k.siri) q("siri").value = k.siri; jana.hidden = false; senarai.hidden = true; pratonton(); }
      else if (a === "batal") { jana.hidden = true; render(); }
      else if (a === "jana") {
        const k = konteks ? konteks() : {};
        if (!k.tetuan && !k.perkara) { toast("Pilih projek atau isi tajuk dahulu."); return; }
        t.disabled = true;
        try {
          const o = await LIVE.api("rujukan.jana", { siri: q("siri").value, tarikh: k.tarikh || TODAY, tetuan: k.tetuan || "", perkara: k.perkara || "", no_fail: k.no_fail || "", project_id: k.project_id || "", kod_tengah: q("kod_tengah").value, kod: q("kod").value });
          toast("No. Rujukan baharu: " + o.no_rujukan);
          RJ.list = null; rjLoad(); jana.hidden = true; set(o.no_rujukan);
        } catch (e) { toast(e.message); }
        t.disabled = false;
      }
    });
    wrap.addEventListener("input", (ev) => { if (ev.target === cari) render(); else if (ev.target.closest(".rj-jana")) pratonton(); });
    wrap.addEventListener("change", (ev) => { if (ev.target.closest(".rj-jana")) pratonton(); });
    cari.addEventListener("keydown", (ev) => { if (ev.key === "Enter") ev.preventDefault(); });
    render();
    if (!RJ.list) { let n = 0; const ulang = () => { if (!wrap.isConnected) return; if (RJ.list) { render(); return; } if (++n < 40) setTimeout(ulang, 500); }; setTimeout(ulang, 500); }
    return { render };
  }

  /* ---------- Halaman daftar No. Rujukan ---------- */
  function viewRujukan() {
    const head = (x) => pageHead("No. Rujukan SCE", "Daftar running number syarikat: Comm. Strategy, SLU, surat dan Kaedah 3B. Nombor baharu dijana di sini atau terus dalam borang kerja.", (x || "") + " " + liveTagDev);
    if (!RJ.list) { rjLoad(); return head() + '<section class="panel"><div class="empty" role="status"><p>Memuatkan…</p></div></section>'; }
    if (RJ.err && !RJ.list.length) return head() + '<section class="panel"><div class="empty"><p>' + esc(RJ.err) + '</p><button type="button" class="btn" data-action="rj-reload">Cuba lagi</button></div></section>';
    if (!LD.program && !LD.err.program) liveLoad("program"); if (!LD.order && !LD.err.order) liveLoad("order");
    ["rj.siri:Semua", "rj.tahun:" + TODAY.slice(0, 4)].forEach((x) => { const [k, v] = x.split(":"); if (!f(k)) state.filters[k] = v; });
    const siri = f("rj.siri"), tahun = f("rj.tahun"), kata = f("rj.q").toLowerCase().split(/\s+/).filter(Boolean);
    const tahunAda = unique(RJ.list.map((r) => r.tahun).filter(Boolean)).sort().reverse();
    const list = RJ.list.filter((r) => (siri === "Semua" || (siri === "Perlu semak" ? r.bendera : RJ_SIRI_PENDEK[r.siri] === siri)) && (tahun === "Semua" || String(r.tahun) === tahun) &&
      kata.every((w) => [r.no_rujukan, r.tetuan, r.no_fail, r.perkara, r.jenis, r.lokasi].join(" ").toLowerCase().includes(w)))
      .sort((a, b) => a.siri === b.siri ? (Number(b.nombor) || 0) - (Number(a.nombor) || 0) : a.siri.localeCompare(b.siri));
    const projekNama = (r) => { if (!r.project_id || !LD.program) return ""; const p = pjCari(r.project_id); return p ? p.nama : r.project_id; };
    const semak = RJ.list.filter((r) => r.bendera).length;
    const seterusnya = ["CS", "LU", "SURAT"].map((s) => '<div class="stat"><dt>' + esc(RJ_SIRI_PENDEK[s]) + ' seterusnya</dt><dd class="tnum">' + esc(rjSeterusnya(s, { tahun: TODAY.slice(0, 4), kod_tengah: s === "SURAT" ? "…" : "" })) + "</dd></div>").join("");
    return head(RJ.bolehJana && !RJ.err ? btn("+ Jana Nombor", "rj-jana", "primary") : "") +
      (RJ.err ? note(RJ.err) : "") +
      '<section class="panel"><dl class="stats">' + seterusnya + '<div class="stat"><dt>Perlu semak</dt><dd>' + semak + '</dd></div></dl></section>' +
      '<section class="panel" style="margin-top:16px">' + panelHead("Daftar", list.length + " daripada " + RJ.list.length + " rekod", "", liveTagDev) +
      '<div class="toolbar pj-cari">' + searchBox("rj.q", "Cari No. Rujukan, tetuan, No. Fail…") + filterSelect("rj.tahun", "Tahun", [["Semua", "Semua tahun"]].concat(tahunAda.map((t) => [t, t]))) + "</div>" +
      '<div class="toolbar">' + chips("rj.siri", ["Semua", "CS", "SLU", "Surat", "Kaedah 3A", "Kaedah 3B", "Quo. SLU", "Perlu semak"]) + "</div>" +
      table([
        { h: "No. Rujukan", r: (r) => '<button type="button" class="text-link tnum pj-nama" data-action="rj-buka" data-id="' + esc(r.ruj_id) + '">' + esc(r.no_rujukan) + "</button>" + (r.bendera ? "<br>" + rjBendera(r) : "") },
        { h: "Tarikh", r: (r) => '<span class="tnum">' + esc(isoKeHbt(r.tarikh) || r.tarikh_teks || "—") + "</span>" },
        { h: "Jenis", r: (r) => esc(r.jenis || RJ_SIRI_PENDEK[r.siri]) },
        { h: "Tetuan / Perkara", r: (r) => esc((r.tetuan || r.perkara || "—").slice(0, 90)) },
        { h: "No. Fail DBKL", r: (r) => '<span class="small">' + esc(r.no_fail || "—") + "</span>" },
        { h: "Projek", r: (r) => (r.project_id ? '<button type="button" class="text-link" data-action="pj-buka" data-ref="' + esc(r.project_id) + '">' + esc(projekNama(r) || r.project_id) + "</button>" : '<span class="muted">—</span>') },
        { h: "Sumber", r: (r) => '<span class="small muted">' + (r.sumber === "IMPORT" ? "Fail lama" : esc(namaPapar(r.oleh || ""))) + "</span>" }
      ].concat(RJ.bolehBuang ? [{ h: "", r: (r) => rjButangBuang(r) }] : []), list, empty("Tiada rekod sepadan.")) + "</section>";
  }

  /** Borang jana nombor dari halaman daftar (pilih projek atau isi tetuan / perkara). */
  function rjJanaBorang(refProjek) {
    const pj = refProjek ? pjCari(refProjek) : null;
    openForm({ live: true, liveNota: "Disimpan dalam daftar No. Rujukan SCE CENTRAL. Nombor muktamad diberi oleh sistem.", title: "+ Jana No. Rujukan SCE", submit: "Jana Nombor", fields: [
      { name: "siri", label: "Siri", type: "select", full: true, options: [["CS", "Comm. Strategy (BIL./CS)"], ["LU", "SLU (BIL./LU)"], ["SURAT", "Surat (L-0000)"], ["R3A", "Kaedah 3A (SCE/R3A)"], ["R3B", "Kaedah 3B (SCE/R3B)"], ["SLU", "Quotation SLU (SCE/SLU)"]], value: pj ? (pj.jenis === "COMSTRA" ? "CS" : /SLU/.test(pj.jenis) ? "LU" : /SIGNBOARD 3B/.test(pj.jenis) ? "R3B" : /SIGNBOARD 3A/.test(pj.jenis) ? "R3A" : "CS") : "CS" },
      { name: "kod_tengah", label: "Kod tengah surat (contoh AIA/ET)", maxlength: 20 },
      { name: "kod", label: "Kod pelanggan Kaedah 3B (contoh TTII)", maxlength: 10 },
      { name: "projek", label: "Projek (pilihan)", full: true, maxlength: 250, value: pj ? pjLabel(pj) : "" },
      { name: "tetuan", label: "Tetuan / Pelanggan", full: true, maxlength: 200, value: pj ? pj.nama : "" },
      { name: "perkara", label: "Perkara / Keterangan", type: "textarea", full: true, maxlength: 500 },
      { name: "no_fail", label: "No. Fail DBKL (pilihan)", maxlength: 80, value: pj && pj.src && pj.src.noFail ? pj.src.noFail : "" },
      { name: "tarikh", label: "Tarikh", type: "date", value: (pj && pj.tarikh) || TODAY }
    ], onSubmit: async (v) => {
      const ref = pjRefDariTeks(v.projek || "");
      try {
        const o = await LIVE.api("rujukan.jana", { siri: v.siri, kod_tengah: v.kod_tengah, kod: v.kod, project_id: ref, tetuan: v.tetuan, perkara: v.perkara, no_fail: v.no_fail, tarikh: v.tarikh || TODAY });
        openInfo({ title: "No. Rujukan baharu", body: '<p class="rj-besar tnum">' + esc(o.no_rujukan) + '</p><p class="small muted">Disimpan dalam daftar No. Rujukan SCE' + (ref ? " dan dipaut ke projek." : ".") + "</p>" });
      } catch (e) { toast(e.message); }
      rjReload();
    } });
    const fm = modal.querySelector("form"), siriEl = fm.querySelector("[name=siri]"), pjEl = fm.querySelector("[name=projek]");
    pjPemilih(pjEl);
    const kemas = () => { fm.querySelector("[name=kod_tengah]").closest(".field").hidden = siriEl.value !== "SURAT"; fm.querySelector("[name=kod]").closest(".field").hidden = siriEl.value !== "R3B" && siriEl.value !== "R3A" && siriEl.value !== "SLU"; };
    siriEl.addEventListener("change", kemas); kemas();
    pjEl.addEventListener("change", () => { const x = pjCari(pjRefDariTeks(pjEl.value)); if (!x) return; fm.querySelector("[name=tetuan]").value = x.nama; if (x.src && x.src.noFail) fm.querySelector("[name=no_fail]").value = x.src.noFail; });
  }

  /* Padam No. Rujukan (14/12/2026): semua yang boleh jana. Rekod ditanda DIBUANG (baris kekal dalam Sheet), sebab wajib, audit.
   * Nombor yang dipadam boleh dijana semula. */
  const rjButangBuang = (r, berlabel) => '<button type="button" class="btn btn-bahaya' + (berlabel ? "" : " small") + '" data-action="rj-buang" data-id="' + esc(r.ruj_id) + '" aria-label="Padam No. Rujukan ' + esc(r.no_rujukan) + '" title="Padam No. Rujukan">' + icon("trash") + (berlabel ? "<span>Padam</span>" : "") + "</button>";
  function rjBuang(id) {
    const r = (RJ.list || []).find((x) => x.ruj_id === id); if (!r) return;
    openForm({ live: true, liveNota: "Tindakan ini direkod dalam audit.", title: "Padam No. Rujukan " + r.no_rujukan + "?", submit: "Ya, padam",
      intro: '<div class="buang-amaran"><span class="buang-ikon" aria-hidden="true">' + icon("trash") + "</span><div><strong data-no-tr>" + esc(r.no_rujukan + " · " + (r.tetuan || r.perkara || "—").slice(0, 90)) + "</strong>" +
        '<p class="small">Rekod ini akan dibuang dari daftar. Jika ia nombor terakhir dalam sirinya, nombor yang sama akan diberi semula pada jana seterusnya. Rekod asal masih disimpan dan boleh dipulihkan oleh SUPER ADMIN jika perlu.</p></div></div>',
      fields: [
        { name: "sebab", label: "Sebab padam", type: "textarea", required: true, full: true, maxlength: 300 },
        { name: "sah", label: "Saya pasti mahu memadam No. Rujukan ini", type: "confirm", required: true }
      ],
      onSubmit: async (d) => {
        if (String(d.sebab || "").trim().length < 3) { toast("Sebab wajib diisi."); return; }
        try { await LIVE.api("rujukan.buang", { ruj_id: id, sebab: d.sebab }); toast("No. Rujukan " + r.no_rujukan + " dipadam."); } catch (e) { toast(e.message); return; }
        rjReload();
      } });
    const s = modal.querySelector('button[type="submit"]'); if (s) { s.classList.remove("primary"); s.classList.add("btn-bahaya"); }
  }

  /** Butiran satu rekod rujukan + paut projek (SA/MG/PM). */
  function rjBuka(id) {
    const r = (RJ.list || []).find((x) => x.ruj_id === id); if (!r) return;
    const p = r.project_id && LD.program ? pjCari(r.project_id) : null;
    openInfo({ title: r.no_rujukan, actions: (RJ.bolehBuang ? rjButangBuang(r, true) + " " : "") + (RJ.bolehUbah ? btn(r.project_id ? "Tukar projek" : "Pautkan ke projek", "rj-paut", "", ' data-id="' + esc(r.ruj_id) + '"') + " " : ""), body: (r.bendera ? '<p>' + rjBendera(r) + "</p>" : "") + detailList([
      ["Siri", esc(RJ_SIRI[r.siri] || r.siri)], ["Tarikh", esc(isoKeHbt(r.tarikh) || r.tarikh_teks || "—")], ["Jenis", esc(r.jenis || "—")], ["Tetuan / Pelanggan", esc(r.tetuan || "—")],
      ["No. Fail DBKL", esc(r.no_fail || "—")], ["Perkara", esc(r.perkara || "—")], ["Lokasi", esc(r.lokasi || "—")], ["No. Quo.", esc(r.no_quo || "—")], ["Status (fail lama)", esc(r.status_asal || "—")],
      ["Pautan", r.pautan && /^https?:\/\//i.test(r.pautan) ? '<a href="' + esc(r.pautan) + '" target="_blank" rel="noopener noreferrer">Buka ↗</a>' : "—"],
      ["Projek", r.project_id ? '<button type="button" class="text-link" data-action="pj-buka" data-ref="' + esc(r.project_id) + '">' + esc(p ? p.nama : r.project_id) + "</button>" : "—"],
      ["Sumber", r.sumber === "IMPORT" ? "Import fail lama" : "Dijana dalam SCE CENTRAL oleh " + esc(namaPapar(r.oleh || ""))]
    ]) });
  }
  function rjPaut(id) {
    const r = (RJ.list || []).find((x) => x.ruj_id === id); if (!r) return;
    const kini = r.project_id ? pjCari(r.project_id) : null;
    openForm({ live: true, liveNota: "Disimpan dalam daftar No. Rujukan SCE CENTRAL.", title: "Pautkan " + r.no_rujukan + " ke projek", submit: "Simpan", fields: [
      { name: "projek", label: "Projek", full: true, maxlength: 250, value: kini ? pjLabel(kini) : "", help: "Tekan Tukar kemudian Simpan tanpa memilih untuk membuang pautan." }
    ], onSubmit: async (v) => {
      const teks = String(v.projek || "").trim(), ref = teks ? pjRefDariTeks(teks) : "";
      if (teks && !ref) { toast("Pilih projek dari senarai."); return; }
      try { await LIVE.api("rujukan.kemas", { ruj_id: r.ruj_id, project_id: ref }); toast(ref ? "Dipautkan ke projek." : "Pautan dibuang."); } catch (e) { toast(e.message); }
      rjReload();
    } });
    pjPemilih(modal.querySelector("[name=projek]"));
  }

  /* ========== Halaman Keratan Akhbar (The Sun, Utusan, Nanyang), 24/11/2026 ========== */
  /* Ikut template "THE SUN, UM DAN NANYANG …docx": satu halaman A4 bagi setiap akhbar × hari; kepala 4 baris + kotak biru untuk tampal keratan.
   * Hari Ahad: THE SUN → THE SUN ON SUNDAY, UTUSAN MALAYSIA → MINGGUAN MALAYSIA. The Sun guna tarikh Inggeris (03RD OCTOBER 2026). */
  const AKH_BULAN_EN = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
  const AKHBAR = {
    SUN: { nama: (ahad) => (ahad ? "THE SUN ON SUNDAY" : "THE SUN"), label: "DATE", en: true },
    UM: { nama: (ahad) => (ahad ? "MINGGUAN MALAYSIA" : "UTUSAN MALAYSIA"), label: "TARIKH", en: false },
    NSP: { nama: () => "NANYANG SIANG PAU", label: "TARIKH", en: false }
  };
  const akhAkhiran = (h) => (h % 100 >= 11 && h % 100 <= 13 ? "TH" : ["TH", "ST", "ND", "RD"][h % 10] || "TH");
  function akhTarikh(iso, en) {
    const [y, m, d] = iso.split("-").map(Number);
    return en ? String(d).padStart(2, "0") + "<sup>" + akhAkhiran(d) + "</sup> " + AKH_BULAN_EN[m - 1] + " " + y : String(d).padStart(2, "0") + " " + MONTHS_FULL[m - 1].toUpperCase() + " " + y;
  }
  function akhHalaman(v) {
    const hari = Math.max(1, Math.min(7, Number(v.hari) || 3)), tarikh = [];
    for (let i = 0; i < hari; i++) { const d = new Date(v.tarikh + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + i); tarikh.push(d.toISOString().slice(0, 10)); }
    const tetuan = String(v.tetuan || "").trim().toUpperCase(), ruj = String(v.jprb || "").trim().toUpperCase();
    const halaman = [];
    (v.akhbar || []).forEach((k) => {
      const a = AKHBAR[k]; if (!a) return;
      tarikh.forEach((t) => {
        const ahad = new Date(t + "T00:00:00Z").getUTCDay() === 0;
        halaman.push('<section class="akh-hal"><div class="akh-kepala">' + esc(a.nama(ahad)) + "<br>NO RUJUKAN JPRB : " + esc(ruj) + "<br>" + a.label + " : " + akhTarikh(t, a.en) +
          "<br>" + esc(/^TETUAN\b/.test(tetuan) ? tetuan : "TETUAN " + tetuan) + '</div><div class="akh-kotak"></div></section>');
      });
    });
    return '<div class="akh">' + halaman.join("") + "</div>";
  }
  /** Borang keratan akhbar. pra: { tetuan, jprb } (dari order / projek). */
  function akhBorang(pra) {
    pra = pra || {};
    const jprb = String(pra.jprb || "").replace(/^DBKL[.\s]*JPRB[.\s]*/i, "").trim();
    // 25/11/2026: pilih daripada Fail Signboard (Kaedah 3A) supaya nama sama dengan fail; boleh juga taip sendiri.
    const failSb = (LD.order || []).filter((o) => o.kaedah !== "3B");
    const dipilih = failSb.find((o) => o.tetuan && String(pra.tetuan || "").replace(/^TETUAN\s+/i, "").toUpperCase() === o.tetuan.toUpperCase());
    openForm({ live: true, liveNota: "Tiada apa disimpan. Halaman dijana untuk dicetak / Save as PDF sahaja.", title: "Halaman Keratan Akhbar", submit: "Jana halaman", fields: [
      ...(failSb.length ? [{ name: "fail_sb", label: "Pilih fail signboard", type: "select", full: true, options: [["", "— Taip sendiri —"]].concat(failSb.map((o) => [o.id, o.id + " · " + o.tetuan + (o.tarikhOrder ? " · " + o.tarikhOrder : "")])), value: dipilih ? dipilih.id : "" }] : []),
      { name: "tetuan", label: "Tetuan", required: true, full: true, maxlength: 150, value: pra.tetuan || "" },
      { name: "jprb", label: "No. Rujukan JPRB (contoh 5327/2026)", required: true, maxlength: 60, value: jprb },
      { name: "tarikh", label: "Tarikh iklan pertama", type: "date", required: true, value: pra.tarikh || "" },
      { name: "hari", label: "Bilangan hari berturut-turut", type: "select", options: [["3", "3 hari"], ["2", "2 hari"], ["1", "1 hari"]], value: "3" },
      { name: "akhbar", label: "Akhbar", type: "multiselect", full: true, options: [["SUN", "The Sun (BI)"], ["UM", "Utusan Malaysia (BM)"], ["NSP", "Nanyang Siang Pau (BC)"]] }
    ], onSubmit: (v) => {
      if (!v.tarikh) { toast("Sila isi tarikh iklan pertama."); return; }
      if (!v.akhbar || !v.akhbar.length) v.akhbar = ["SUN", "UM", "NSP"];
      const html = akhHalaman(v);
      let area = document.getElementById("print-area");
      if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
      area.innerHTML = html;
      const n = (html.match(/akh-hal/g) || []).length;
      const namaFail = "THE SUN, UM DAN NANYANG " + String(v.tetuan || "").toUpperCase().replace(/^TETUAN\s+/, "") + " " + isoKeHbt(v.tarikh).replace(/\//g, ".");
      openInfo({ title: "Keratan Akhbar · " + n + " halaman", body: '<div class="slip-pratonton akh-pratonton">' + html + "</div>" + note("Klik Cetak, kemudian pilih 'Save as PDF' atau pencetak. Nama fail cadangan: " + namaFail),
        actions: btn("Cetak / Simpan PDF", "gj-print", "primary") });
      modal.classList.add("modal-slip"); setTimeout(() => modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true }), 0);
    } });
    const sel = modal.querySelector("[name=akhbar]"); if (sel) [...sel.options].forEach((o) => { o.selected = true; });
    const tt = modal.querySelector("[name=tetuan]"); if (tt) tt.setAttribute("autocomplete", "off");
    const pf = modal.querySelector("[name=fail_sb]");
    if (pf) pf.addEventListener("change", () => {
      const o = failSb.find((x) => x.id === pf.value); if (!o) return;
      const isi = (n, v) => { const el = modal.querySelector("[name=" + n + "]"); if (el) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); } };
      isi("tetuan", o.tetuan || ""); isi("jprb", String(o.rujukanJprb || "").replace(/^DBKL[.\s]*JPRB[.\s]*/i, ""));
      if (o.tarikhPasang) { const t = modal.querySelector("[name=tarikh]"); if (t) isi("tarikh", t.type === "date" ? o.tarikhPasang : isoKeHbt(o.tarikhPasang)); }
    });
  }

  /* ========== Pusat Dokumen (pautan Canva / Google Drive / lain) ========== */
  /* Mod LIVE: docs.list / docs.save / docs.hide (tab DOKUMEN, SCE-DEV-TASKS).
   * Tanpa login (?demo=1): PRATONTON sahaja, rekod dalam memori tab ini, tiada apa disimpan. */
  const DK = { list: null, kategori: null, bolehTambah: false, bolehPaparSemula: false, err: null, busy: false };
  const DK_KAT = ["Surat Jemputan", "Surat", "Laporan", "Quotation / Invois", "Signboard Laman Web", "Keratan Akhbar",
    "Surat Arahan Kaedah 3 DBKL", "Surat Submit Deraf + Acknowledgement", "Deraf", "Signboard Tapak Cadangan DBKL", "Surat Jawapan Kaedah 3 DBKL", "Surat Submit Laporan + Acknowledgement", "Iklan Akhbar Softcopy", "Video"]; // 16/12/2026: 7 bahan Fail Signboard. 24/11/2026: Lukisan, Gambar, Kontrak, Lain-lain dibuang; 25/11/2026: 2 kategori Fail Signboard
  const dkKat = () => (DK.kategori || DK_KAT).filter((k) => DK_KAT.includes(k));
  const DK_MAKS_PDF = 5 * 1024 * 1024;
  const dkCaraLalai = (kat) => (kat === "Laporan" || kat === "Video" ? "PAUTAN" : "PDF"); // Keputusan pemilik: Laporan guna pautan Canva; surat jemputan dll. PDF
  const DK_RUJ = { UMUM: "Umum (syarikat)", PROJEK: "Projek", PROGRAM: "Program / Sesi", SIGNBOARD: "Order Signboard", TUGASAN: "Tugasan" };
  const dkRujTeks = (d) => { if (d.rujukan_jenis === "PROJEK") { const x = typeof pjCari === "function" && LD.program ? pjCari(d.rujukan) : null; return "Projek · " + (x ? x.nama : d.rujukan); } return (DK_RUJ[d.rujukan_jenis] || "Umum") + (d.rujukan ? " · " + d.rujukan : ""); };
  const DK_JENIS = { CANVA_EMBED: ["Canva", "Preview dalam app"], CANVA: ["Canva", "Buka di Canva"], DRIVE: ["Google Drive", "Preview dalam app"], DRIVE_FOLDER: ["Folder Drive", "Preview dalam app"], GOOGLE_DOC: ["Google Docs", "Preview dalam app"], LINK: ["Pautan", "Buka pautan"], PDF: ["PDF", "Preview dalam app"], QUOTATION: ["Quotation", "Buka quotation"] };
  const dkSaiz = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
  const dkDemo = () => !LIVE_USER;
  const dkTarikh = (iso) => { const t = new Date(iso); return iso && !isNaN(t) ? String(t.getDate()).padStart(2, "0") + "/" + String(t.getMonth() + 1).padStart(2, "0") + "/" + t.getFullYear() : ""; };
  const dkUrus = () => (LIVE_USER ? ["SUPER_ADMIN", "MANAGEMENT"].includes(LIVE_USER.role) : true);
  /** Sama dengan kenalPautan_ di backend (Dokumen.js). URL iframe dibina semula daripada ID yang disahkan. */
  function dkKenal(url) {
    const u = String(url || "").trim();
    if (!u || u.length > 1000 || /[\s<>"'`\\]/.test(u)) return null;
    let m = /^https:\/\/(?:www\.)?canva\.com\/design\/([A-Za-z0-9_-]{6,40})\/([A-Za-z0-9_-]{6,60})\/(?:view|edit|watch)(\?[^#]*)?(#.*)?$/.exec(u);
    if (m) { const e = /[?&]embed(?:=|&|$)/.test(m[3] || ""); return { jenis: e ? "CANVA_EMBED" : "CANVA", embed: e ? "https://www.canva.com/design/" + m[1] + "/" + m[2] + "/view?embed" : "" }; }
    if (/^https:\/\/(?:www\.)?canva\.(?:com|link)\/[^#]*$/.test(u)) return { jenis: "CANVA", embed: "" };
    m = /^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,100})(?:[/?#].*)?$/.exec(u);
    if (m) return { jenis: "DRIVE", embed: "https://drive.google.com/file/d/" + m[1] + "/preview" };
    m = /^https:\/\/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([A-Za-z0-9_-]{10,100})(?:[&#].*)?$/.exec(u);
    if (m) return { jenis: "DRIVE", embed: "https://drive.google.com/file/d/" + m[1] + "/preview" };
    m = /^https:\/\/drive\.google\.com\/drive\/(?:u\/\d\/)?folders\/([A-Za-z0-9_-]{10,100})(?:[/?#].*)?$/.exec(u);
    if (m) return { jenis: "DRIVE_FOLDER", embed: "https://drive.google.com/embeddedfolderview?id=" + m[1] + "#grid" };
    m = /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]{10,100})(?:[/?#].*)?$/.exec(u);
    if (m) return { jenis: "GOOGLE_DOC", embed: "https://docs.google.com/" + m[1] + "/d/" + m[2] + "/preview" };
    if (/^https?:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d{2,5})?(?:[/?#].*)?$/.test(u)) return { jenis: "LINK", embed: "" };
    return null;
  }
  const dkPetunjuk = (url) => {
    if (!String(url || "").trim()) return "Tampal pautan Canva, Google Drive / Docs, atau pautan lain (https://).";
    const p = dkKenal(url);
    if (!p) return "⚠ Pautan tidak sah. Mesti bermula dengan https:// dan tanpa ruang.";
    if (p.jenis === "CANVA_EMBED") return "✓ Canva (embed): boleh dipreview dalam app. Design ini boleh dilihat oleh sesiapa yang ada pautan.";
    if (p.jenis === "CANVA") return "Canva (pautan biasa): dipapar sebagai kad, dibuka di Canva. Untuk preview: Canva → Share → More → Embed → salin Smart embed link.";
    if (p.jenis === "LINK") return "Pautan biasa: dipapar sebagai kad dengan butang Buka.";
    return "✓ " + DK_JENIS[p.jenis][0] + ": boleh dipreview dalam app (pelihat mesti ada akses ke fail itu dalam akaun Google).";
  };
  function dkLoad() {
    if (DK.busy) return;
    if (dkDemo()) { DK.list = DK.list || []; DK.kategori = DK_KAT; DK.bolehTambah = true; DK.bolehPaparSemula = true; return; }
    DK.busy = true;
    LIVE.api("docs.list")
      .then((o) => { DK.list = o.dokumen; DK.kategori = o.kategori; DK.bolehTambah = o.bolehTambah; DK.bolehPaparSemula = o.bolehPaparSemula; DK.err = null; })
      .catch((e) => { DK.err = e.message; })
      .finally(() => { DK.busy = false; if (["documents", "projects", "dashboard"].includes(currentRoute())) refresh(); });
  }
  function dkReload() { DK.list = null; DK.err = null; dkLoad(); refresh(); }

  function viewDokumen() {
    const tag = dkDemo() ? '<span class="live-tag">Pratonton · tiada simpanan</span>' : liveTagDev;
    const head = (x) => pageHead("Documents", "Pusat dokumen SCE: simpan pautan Canva, Google Drive dan lain-lain mengikut program, order signboard atau tugasan.", (x || "") + " " + tag);
    if (DK.err) return head() + '<section class="panel"><div class="empty"><p>' + esc(DK.err) + '</p><button type="button" class="btn" data-action="dk-reload">Cuba lagi</button></div></section>';
    if (!DK.list) { dkLoad(); if (!DK.list) return head() + '<section class="panel"><div class="empty" role="status"><p>Memuatkan…</p></div></section>'; }
    const tambah = DK.bolehTambah ? btn("+ Tambah Dokumen", "dk-tambah", "primary") : "";
    if (!f("dk.kat")) state.filters["dk.kat"] = "Semua";
    const k = f("dk.kat"), rj = f("dk.ruj"), q = f("dk.q").toLowerCase();
    const list = DK.list.filter((d) => (k === "Semua" || d.kategori === k) && (!rj || d.rujukan_jenis === rj) && (!q || [d.tajuk, d.rujukan, d.catatan, d.oleh].join(" ").toLowerCase().includes(q)));
    const kad = (d) => {
      const j = DK_JENIS[d.jenis] || DK_JENIS.LINK, p = dkKenal(d.url), boleh = (p && p.embed) || d.jenis === "PDF";
      return '<article class="dk-kad' + (d.tersembunyi ? " tersembunyi" : "") + '">' +
        '<button type="button" class="dk-muka dk-' + esc((d.jenis || "LINK").toLowerCase()) + '" data-action="dk-lihat" data-id="' + esc(d.doc_id) + '" aria-label="Lihat ' + esc(d.tajuk) + '"><span class="dk-logo">' + esc(j[0]) + '</span><span class="dk-mod">' + (boleh ? "▶ Preview" : "↗ " + esc(j[1])) + "</span></button>" +
        '<div class="dk-isi"><h3 class="dk-tajuk">' + esc(d.tajuk) + "</h3>" +
          '<p class="small"><span class="badge neutral">' + esc(d.kategori) + "</span>" + (d.tersembunyi ? ' <span class="badge bad">Tersembunyi</span>' : "") + "</p>" +
          (d.auto ? '<p class="small muted">' + (d.rujukan ? "No. Ruj. " + esc(d.rujukan) : "Quotation muktamad") + "</p>" : '<p class="small muted">' + esc(dkRujTeks(d)) + "</p>") +
          (d.no_rujukan ? '<p class="small tnum"><b>' + esc(d.no_rujukan) + "</b></p>" : "") +
          (d.jenis === "PDF" && d.nama_fail ? '<p class="small muted dk-url">' + esc(d.nama_fail) + (d.saiz_bait ? " · " + dkSaiz(d.saiz_bait) : "") + "</p>" : "") +
          '<p class="small muted">' + esc(namaPapar(d.oleh || "")) + " · " + esc(dkTarikh(d.updated_at || d.created_at)) + "</p></div></article>";
    };
    return head(tambah) +
      (dkDemo() ? note("Pratonton: dokumen yang ditambah di sini hanya dalam tab ini dan hilang bila dimuat semula. Tiada apa-apa dihantar ke server. Dalam mod sebenar, quotation yang MUKTAMAD juga muncul di sini secara automatik (kategori Quotation / Invois).") : "") +
      '<section class="panel">' + panelHead("Semua Dokumen", list.length + " daripada " + DK.list.length + " dokumen", "", tag) +
      '<div class="toolbar">' + searchBox("dk.q", "Cari tajuk, rujukan, catatan") + filterSelect("dk.ruj", "Dipaut kepada", [["", "Semua"]].concat(Object.entries(DK_RUJ))) + "</div>" +
      '<div class="toolbar">' + chips("dk.kat", ["Semua"].concat(dkKat())) + "</div>" +
      (list.length ? '<div class="dk-grid">' + list.map(kad).join("") + "</div>" : empty(DK.list.length ? "Tiada dokumen sepadan dengan penapis ini." : "Belum ada dokumen. Tambah pautan Canva atau Google Drive yang pertama.", tambah)) +
      "</section>";
  }

  function dkBorang(d, refProjek, katPra, selepas) {
    const ada = !!d, opsRuj = [];
    const pjPra = refProjek ? pjCari(refProjek) : ada && d.rujukan_jenis === "PROJEK" ? pjCari(d.rujukan) : null;
    (LD.order || []).forEach((o) => opsRuj.push(o.id + (o.tetuan ? " · " + o.tetuan : "")));
    (LD.program || []).forEach((p) => opsRuj.push([p.noFail, p.tetuan].filter(Boolean).join(" · ")));
    ((LD.tasks && LD.tasks.tasks) || []).forEach((t) => opsRuj.push(t.task_id + " · " + t.title));
    const fields = [
      { name: "kategori", label: "Kategori", type: "select", required: true, options: [["", "Pilih kategori…"]].concat(dkKat().filter((k) => k !== "Video" || dkUrus()), ada && !DK_KAT.includes(d.kategori) ? [d.kategori] : []), value: ada ? d.kategori : katPra || "" },
      { name: "tajuk", label: "Tajuk dokumen", required: true, maxlength: 150, value: ada ? d.tajuk : "" },
      { name: "cara", label: "Cara simpan", type: "select", full: true, options: [["PDF", "Muat naik fail PDF (maks 5 MB)"], ["PAUTAN", "Pautan Canva / Google Drive"]], value: ada ? (d.jenis === "PDF" ? "PDF" : "PAUTAN") : katPra ? dkCaraLalai(katPra) : "PDF" },
      { name: "fail", label: ada && d.jenis === "PDF" ? "Fail PDF (pilih hanya jika mahu ganti)" : "Fail PDF", type: "file", full: true, help: ada && d.nama_fail ? "Fail semasa: " + d.nama_fail : ada ? "" : "Boleh pilih beberapa PDF sekali gus. Maks 5 MB setiap satu." },
      ...(ada ? [] : AKHBAR_BAHASA.map((b, i) => ({ name: "fail_bahasa" + i, label: "Fail PDF " + b, type: "file", full: true, help: "Boleh pilih beberapa PDF sekali gus. Maks 5 MB setiap satu." }))),
      { name: "url", label: "Pautan", type: "url", full: true, maxlength: 1000, value: ada ? d.url : "", help: dkPetunjuk(ada ? d.url : "") },
      { name: "rujukan_jenis", label: "Dipaut kepada", type: "select", options: Object.entries(DK_RUJ), value: refProjek ? "PROJEK" : ada ? d.rujukan_jenis : "UMUM" },
      { name: "rujukan", label: "Projek / rujukan", maxlength: 250, value: pjPra ? pjLabel(pjPra) : ada ? d.rujukan : "", help: "Untuk Projek: cari dan klik projek. Untuk pilihan lain: taip rujukan." },
      { name: "no_rujukan", label: "No. Rujukan SCE (pilihan)", full: true, maxlength: 60, value: ada ? d.no_rujukan || "" : pjPra && pjPra.rujukanSce && pjPra.rujukanSce.length === 1 ? pjPra.rujukanSce[0].no_rujukan : "" },
      { name: "catatan", label: "Catatan", type: "textarea", full: true, maxlength: 500, value: ada ? d.catatan : "" }
    ];
    // Keputusan pemilik 17/11/2026: tiada lagi pilihan "Pengurusan sahaja"; semua dokumen aktif dilihat semua pengguna.
    openForm({ live: !dkDemo(), title: ada ? "Ubah " + d.doc_id : katPra ? "+ " + katPra : "Tambah Dokumen", submit: ada ? "Simpan" : "Tambah", fields: fields,
      intro: dkDemo() ? note("Pratonton sahaja: tiada apa disimpan.") : "",
      onSubmit: async (v) => {
        const cara = v.cara === "PAUTAN" ? "PAUTAN" : "PDF";
        const isi = { doc_id: ada ? d.doc_id : "", cara: cara, tajuk: v.tajuk, kategori: v.kategori, url: cara === "PAUTAN" ? v.url : "", rujukan_jenis: v.rujukan_jenis, rujukan: v.rujukan_jenis === "UMUM" ? "" : v.rujukan, catatan: v.catatan, akses: v.akses || (ada ? d.akses : "SEMUA"), no_rujukan: v.no_rujukan || "" };
        if (isi.rujukan_jenis === "PROJEK") { isi.rujukan = pjRefDariTeks(isi.rujukan) || (ada && d.rujukan_jenis === "PROJEK" && isi.rujukan === d.rujukan ? d.rujukan : ""); if (!isi.rujukan) { toast("Pilih projek dari senarai."); return; } }
        const p = cara === "PAUTAN" ? dkKenal(isi.url) : { jenis: "PDF" };
        if (!p) { toast("Pautan tidak sah. Mesti bermula dengan https://."); return; }
        // 16/12/2026: dokumen baharu boleh terima beberapa PDF sekali (setiap satu menjadi rekod sendiri)
        const bahasa = !ada && cara === "PDF" && isi.kategori === KAT_SOFTCOPY;
        const senarai = cara !== "PDF" ? [] : (bahasa ? bahasaEl : [failEl]).flatMap((el, i) => [...el.files].filter((x) => x.size).map((x, j, l) => ({ x: x, akhir: (bahasa ? " · " + AKHBAR_BAHASA[i].toUpperCase() : "") + (l.length > 1 ? " (" + (j + 1) + ")" : "") })));
        const semuaFail = senarai.map((y) => y.x), fail = semuaFail[0] || null;
        if (cara === "PDF" && !fail && !(ada && d.jenis === "PDF")) { toast("Sila pilih fail PDF."); return; }
        const bukan = semuaFail.find((x) => x.type !== "application/pdf" && !/\.pdf$/i.test(x.name)), besar = semuaFail.find((x) => x.size > DK_MAKS_PDF);
        if (bukan) { toast("Fail mesti PDF: " + bukan.name); return; }
        if (besar) { toast("Fail terlalu besar (" + dkSaiz(besar.size) + "): " + besar.name + ". Maks 5 MB setiap satu."); return; }
        if (isi.rujukan_jenis !== "UMUM" && !isi.rujukan) { toast("Sila isi rujukan, atau pilih Umum."); return; }
        let bait = null;
        const bacaPdf = async (x) => {
          const u8 = new Uint8Array(await x.arrayBuffer());
          if (String.fromCharCode.apply(null, u8.slice(0, 5)) !== "%PDF-") throw new Error("Kandungan fail bukan PDF: " + x.name);
          let bin = ""; for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
          bait = u8; return { data: btoa(bin), mime: "application/pdf", nama_fail: x.name };
        };
        if ((semuaFail.length > 1 || (bahasa && fail)) && !dkDemo()) {
          let siap = 0;
          for (let i = 0; i < semuaFail.length; i++) {
            toast("Memuat naik PDF " + (i + 1) + " / " + semuaFail.length + "…");
            const no = senarai[i].akhir;
            try { await LIVE.api("docs.save", Object.assign({}, isi, await bacaPdf(semuaFail[i]), { tajuk: isi.tajuk.slice(0, 150 - no.length) + no })); siap++; } catch (e) { toast(semuaFail[i].name + ": " + e.message); }
          }
          toast(siap + " daripada " + semuaFail.length + " PDF disimpan.");
          dkReload();
          if (typeof selepas === "function") selepas(); else if (LD.order) sbSegar();
          return;
        }
        if (fail) { try { Object.assign(isi, await bacaPdf(fail)); } catch (e) { toast(e.message); return; } }
        if (dkDemo()) {
          const kini = new Date().toISOString(), tambahan = { jenis: p.jenis, updated_at: kini };
          if (fail) Object.assign(tambahan, { _blob: URL.createObjectURL(new Blob([bait], { type: "application/pdf" })), nama_fail: fail.name, saiz_bait: fail.size });
          delete isi.data;
          if (ada) Object.assign(d, isi, tambahan);
          else DK.list.unshift(Object.assign(isi, tambahan, { doc_id: "DOK-PRATONTON-" + String(DK.list.length + 1).padStart(3, "0"), oleh: "Pratonton", created_at: kini, bolehUbah: true }));
          toast(ada ? "Dikemas kini (pratonton)." : "Ditambah (pratonton, tidak disimpan)."); refresh(); return;
        }
        if (fail) toast("Memuat naik " + fail.name + "…");
        try { const o = await LIVE.api("docs.save", isi); toast((ada ? "Dikemas kini: " : "Disimpan: ") + o.doc_id); } catch (e) { toast(e.message); }
        dkReload();
        if (typeof selepas === "function") selepas(); else if (LD.order) sbSegar(); // status signboard ikut dokumen
      } });
    const u = modal.querySelector("[name=url]"), help = u && u.closest(".field").querySelector(".field-help");
    if (u && help) u.addEventListener("input", () => { help.textContent = dkPetunjuk(u.value); });
    const caraEl = modal.querySelector("[name=cara]"), failEl = modal.querySelector("[name=fail]"), katEl = modal.querySelector("[name=kategori]");
    const bahasaEl = ada ? [] : AKHBAR_BAHASA.map((b, i) => modal.querySelector("[name=fail_bahasa" + i + "]"));
    bahasaEl.forEach((el) => { el.setAttribute("accept", "application/pdf,.pdf"); el.multiple = true; });
    if (failEl) { failEl.setAttribute("accept", "application/pdf,.pdf"); failEl.multiple = !ada; }
    const kemasCara = () => {
      const video = katEl.value === "Video"; if (video) caraEl.value = "PAUTAN"; // video: pautan sahaja (fail terlalu besar)
      caraEl.closest(".field").hidden = video;
      const pdf = caraEl.value === "PDF";
      const tiga = pdf && !ada && katEl.value === KAT_SOFTCOPY; // medan tersembunyi tidak dibaca semasa simpan
      failEl.closest(".field").hidden = !pdf || tiga; bahasaEl.forEach((el) => { el.closest(".field").hidden = !tiga; }); u.closest(".field").hidden = pdf; u.required = !pdf;
    };
    caraEl.addEventListener("change", kemasCara);
    if (!ada) katEl.addEventListener("change", () => { if (katEl.value) { caraEl.value = dkCaraLalai(katEl.value); kemasCara(); } });
    else katEl.addEventListener("change", kemasCara);
    kemasCara();
    const rjEl = modal.querySelector("[name=rujukan_jenis]"), rEl = modal.querySelector("[name=rujukan]");
    if (rEl && opsRuj.length) {
      const dl = document.createElement("datalist"); dl.id = "dk-ruj-senarai";
      opsRuj.slice(0, 400).forEach((x) => { const o = document.createElement("option"); o.value = x; dl.appendChild(o); });
      modal.querySelector("form").appendChild(dl);
    }
    const pemilih = rEl && LIVE_USER ? pjPemilih(rEl) : null;
    if (rEl) rEl.setAttribute("list", "dk-ruj-senarai");
    const rjDk = modal.querySelector("[name=no_rujukan]");
    if (rjDk && LIVE_USER) rjPemilih(rjDk, () => { const x = rjEl && rjEl.value === "PROJEK" ? pjCari(pjRefDariTeks(rEl.value)) : null, kat = modal.querySelector("[name=kategori]").value;
      return { tetuan: x ? x.nama : "", no_fail: x && x.src ? x.src.noFail || "" : "", perkara: modal.querySelector("[name=tajuk]").value, tarikh: TODAY, project_id: x ? x.ref : "", siri: /Surat/.test(kat) ? "SURAT" : x ? rjSiriProjek(x) : "SURAT" }; });
    const kemasRuj = () => { if (!rEl) return; const pj = rjEl.value === "PROJEK"; rEl.disabled = rjEl.value === "UMUM"; if (rEl.disabled || (!pj && pjRefDariTeks(rEl.value))) rEl.value = ""; if (pemilih) pemilih.papar(pj); };
    if (rjEl) { rjEl.addEventListener("change", kemasRuj); kemasRuj(); }
  }

  function dkLihat(id) {
    const d = (DK.list || []).find((x) => x.doc_id === id); if (!d) return;
    if (d.jenis === "QUOTATION") {
      openInfo({ title: d.tajuk, body: note(d.bolehBuka === false ? "Quotation ini telah MUKTAMAD. Untuk membuka butiran penuh (harga, cetak), akaun anda perlukan akses Quotation. Hubungi SUPER ADMIN jika perlu." : "Quotation ini telah MUKTAMAD dan disimpan secara automatik dalam Documents. Klik Buka Quotation untuk melihat, mencetak atau memuat turun (Save as PDF).") +
        '<dl class="dk-info"><dt>No. Rujukan</dt><dd>' + esc(d.rujukan || "—") + "</dd><dt>Dimuktamadkan</dt><dd>" + esc(dkTarikh(d.updated_at)) + "</dd></dl>",
        actions: d.bolehBuka === false ? "" : btn("Buka Quotation", "dk-quo", "primary", ' data-id="' + esc(d.quo_id) + '"') + " " });
      return;
    }
    if (d.jenis === "PDF") { dkLihatPdf(d); return; }
    const p = dkKenal(d.url), j = DK_JENIS[d.jenis] || DK_JENIS.LINK;
    const buka = p ? '<a class="btn primary" href="' + esc(d.url) + '" target="_blank" rel="noopener noreferrer">' + (d.jenis && d.jenis.indexOf("CANVA") === 0 ? "Buka di Canva ↗" : "Buka di tab baharu ↗") + "</a> " : "";
    const ubah = d.bolehUbah ? btn("Ubah", "dk-ubah", "", ' data-id="' + esc(d.doc_id) + '"') + " " + (d.tersembunyi ? "" : btn("Sorok", "dk-sorok", "", ' data-id="' + esc(d.doc_id) + '"')) + " " : "";
    const video = d.kategori === "Video", salin = video ? btn("Salin pautan", "dk-salin", "", ' data-id="' + esc(d.doc_id) + '"') + " " : "";
    const papar = d.tersembunyi && DK.bolehPaparSemula ? btn("Papar semula", "dk-sorok", "", ' data-id="' + esc(d.doc_id) + '" data-papar="1"') + " " : "";
    let badan;
    if (p && p.embed) {
      badan = '<div class="dk-bingkai' + (video ? " dk-video" : d.jenis === "CANVA_EMBED" ? " dk-canva" : "") + '"><iframe src="' + esc(p.embed) + '" title="' + esc(d.tajuk) + '" loading="lazy" allow="fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"></iframe></div>' +
        '<p class="small muted" style="margin-top:8px">' + (d.jenis === "CANVA_EMBED" ? "Preview Canva (embed). Design ini boleh dilihat oleh sesiapa yang ada pautan." : "Jika preview kosong atau minta log masuk: log masuk Google dengan akaun yang ada akses ke fail ini, atau minta pemilik fail berkongsi dengan emel anda.") + "</p>";
    } else {
      badan = '<div class="dk-pautan-kad"><span class="dk-logo">' + esc(j[0]) + "</span><div><strong>" + esc(d.tajuk) + '</strong><p class="small muted dk-url">' + esc(d.url) + "</p>" +
        (d.jenis === "CANVA" ? '<p class="small">Preview dalam app belum aktif untuk design ini. Untuk aktifkan: buka design di Canva → <b>Share</b> → <b>More</b> → <b>Embed</b> → salin <b>Smart embed link</b>, kemudian Ubah dokumen ini dan tampal pautan itu.</p>' : "") + "</div></div>";
    }
    const info = '<dl class="dk-info"><dt>Kategori</dt><dd>' + esc(d.kategori) + "</dd><dt>Dipaut kepada</dt><dd>" + esc(dkRujTeks(d)) + "</dd><dt>Ditambah oleh</dt><dd>" + esc(namaPapar(d.oleh || "—")) + " · " + esc(dkTarikh(d.created_at)) + "</dd>" + (d.catatan ? "<dt>Catatan</dt><dd>" + esc(d.catatan).replace(/\n/g, "<br>") + "</dd>" : "") + "</dl>";
    openInfo({ title: video ? d.tajuk : d.doc_id + " · " + d.tajuk, body: badan + info, actions: papar + ubah + salin + buka });
    modal.classList.add("modal-slip"); modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true });
  }

  const dkButangUrus = (d) => (d.bolehUbah ? btn("Ubah", "dk-ubah", "", ' data-id="' + esc(d.doc_id) + '"') + " " + (d.tersembunyi ? "" : btn("Sorok", "dk-sorok", "", ' data-id="' + esc(d.doc_id) + '"')) + " " : "") +
    (d.tersembunyi && DK.bolehPaparSemula ? btn("Papar semula", "dk-sorok", "", ' data-id="' + esc(d.doc_id) + '" data-papar="1"') + " " : "");
  const dkInfo = (d) => '<dl class="dk-info"><dt>Kategori</dt><dd>' + esc(d.kategori) + "</dd><dt>Dipaut kepada</dt><dd>" + esc(dkRujTeks(d)) + "</dd>" + (d.nama_fail ? "<dt>Fail</dt><dd>" + esc(d.nama_fail) + (d.saiz_bait ? " · " + dkSaiz(d.saiz_bait) : "") + "</dd>" : "") + "<dt>Ditambah oleh</dt><dd>" + esc(namaPapar(d.oleh || "—")) + " · " + esc(dkTarikh(d.created_at)) + "</dd>" + (d.catatan ? "<dt>Catatan</dt><dd>" + esc(d.catatan).replace(/\n/g, "<br>") + "</dd>" : "") + "</dl>";
  /* PDF di telefon (18/12/2026, pemilik): Safari iPhone hanya memaparkan halaman 1 dalam iframe (Android langsung tidak), jadi halaman dilukis dengan PDF.js.
   * Komputer kekal guna pelihat PDF pelayar. Halaman dilukis bila hampir kelihatan dan dilepaskan bila jauh, supaya PDF panjang tidak memenuhi memori telefon. */
  const pdfBingkai = (url, tajuk) => (rsTelefon() ? '<div class="pdf-telefon" data-url="' + esc(url) + '" data-tajuk="' + esc(tajuk) + '"><p class="muted" role="status">Memuatkan PDF…</p></div>' : '<div class="dk-bingkai"><iframe src="' + esc(url) + '" title="' + esc(tajuk) + '"></iframe></div>');
  async function pdfTelefon(blob) {
    const el = modal.querySelector(".pdf-telefon"); if (!el) return;
    let pdf = null, tugas = null;
    try {
      const L = await import("./pdfjs/pdf.min.mjs"); L.GlobalWorkerOptions.workerSrc = "assets/js/pdfjs/pdf.worker.min.mjs";
      tugas = L.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false, useSystemFonts: true }); pdf = await tugas.promise;
      const p1 = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (!el.isConnected) { tugas.destroy(); return; }
      el.innerHTML = Array.from({ length: pdf.numPages }, (_, i) => '<div class="pdf-hal" data-hal="' + (i + 1) + '" role="img" aria-label="Halaman ' + (i + 1) + '" style="aspect-ratio:' + p1.width + " / " + p1.height + '"><span class="im-no tnum">' + (i + 1) + " / " + pdf.numPages + "</span></div>").join("");
    } catch (e) { // pelayar lama: kembali kepada pelihat pelayar
      if (tugas) tugas.destroy(); if (el.isConnected) el.outerHTML = '<div class="dk-bingkai"><iframe src="' + esc(el.dataset.url) + '" title="' + esc(el.dataset.tajuk) + '"></iframe></div>'; return;
    }
    const lukis = async (h) => {
      if (h._sibuk || h.querySelector("canvas")) return; h._sibuk = true;
      const k = document.createElement("canvas");
      try {
        const p = await pdf.getPage(+h.dataset.hal), a = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: h.clientWidth * Math.min(3, Math.max(2, window.devicePixelRatio || 1)) / a.width });
        h.style.aspectRatio = a.width + " / " + a.height; k.width = Math.round(v.width); k.height = Math.round(v.height);
        await p.render({ canvasContext: k.getContext("2d"), viewport: v }).promise; p.cleanup();
        if (h._nampak) h.prepend(k); else k.width = 0;
      } catch (e) { if (h.isConnected && !h.querySelector(".pdf-ralat")) h.insertAdjacentHTML("beforeend", '<p class="pdf-ralat small muted">Halaman ini tidak dapat dipapar. Guna Buka di tab baharu.</p>'); } finally { h._sibuk = false; }
    };
    const io = new IntersectionObserver((l) => l.forEach((x) => { const h = x.target; h._nampak = x.isIntersecting; if (h._nampak) lukis(h); else { const k = h.querySelector("canvas"); if (k) { k.width = 0; k.remove(); } } }), { root: el, rootMargin: "900px 0px" });
    el.querySelectorAll(".pdf-hal").forEach((h) => io.observe(h));
    modal.addEventListener("close", () => { if (el.isConnected && modal.open) return; io.disconnect(); tugas.destroy(); }, { once: true });
  }
  /** PDF: dimuat dari Drive app (mod sebenar) atau dari memori (pratonton), dipapar dalam pelihat PDF pelayar. */
  async function dkLihatPdf(d) {
    const tajuk = d.doc_id + " · " + d.tajuk;
    openInfo({ title: tajuk, body: '<p class="muted" role="status">Memuatkan PDF…</p>' });
    let url = d._blob || "", bebas = false, blob = null;
    if (!url) {
      try {
        const o = await LIVE.api("docs.file", { doc_id: d.doc_id });
        if (o.mime !== "application/pdf" || !/^[A-Za-z0-9+/=]+$/.test(o.data)) throw new Error("Data fail tidak sah.");
        blob = new Blob([Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0))], { type: "application/pdf" }); url = URL.createObjectURL(blob); bebas = true;
      } catch (e) { openInfo({ title: tajuk, body: note(e.message), actions: dkButangUrus(d) }); return; }
    }
    if (!modal.open) { if (bebas) URL.revokeObjectURL(url); return; }
    const nama = d.nama_fail || "dokumen.pdf";
    openInfo({ title: tajuk, body: (blob ? pdfBingkai(url, d.tajuk) : '<div class="dk-bingkai"><iframe src="' + esc(url) + '" title="' + esc(d.tajuk) + '"></iframe></div>') + dkInfo(d),
      actions: dkButangUrus(d) + '<a class="btn" href="' + esc(url) + '" download="' + esc(nama) + '">Muat turun</a> <a class="btn primary" href="' + esc(url) + '" target="_blank" rel="noopener">Buka di tab baharu ↗</a> ' });
    modal.classList.add("modal-slip");
    setTimeout(() => { modal.addEventListener("close", () => { modal.classList.remove("modal-slip"); if (bebas) setTimeout(() => URL.revokeObjectURL(url), 60000); }, { once: true }); if (blob) pdfTelefon(blob); }, 0); // selepas acara close daripada modal "Memuatkan"
  }

  function dkSorok(id, papar) {
    const d = (DK.list || []).find((x) => x.doc_id === id); if (!d) return;
    openForm({ live: !dkDemo(), title: (papar ? "Papar semula " : "Sorok ") + id, submit: papar ? "Papar" : "Sorok", fields: [{ name: "sebab", label: "Sebab", type: "textarea", required: true, full: true, maxlength: 200 }],
      intro: papar ? "" : note("Dokumen tidak dipadam. Hanya SUPER ADMIN boleh melihat dan memaparkannya semula. Fail asal di Canva / Drive tidak terjejas."),
      onSubmit: async (v) => {
        if (String(v.sebab || "").length < 5) { toast("Sebab wajib (min 5 aksara)."); return; }
        if (dkDemo()) { d.tersembunyi = !papar; toast("Dikemas kini (pratonton)."); refresh(); return; }
        try { await LIVE.api("docs.hide", { doc_id: id, sebab: v.sebab, papar: !!papar }); toast("Dikemas kini."); } catch (e) { toast(e.message); }
        dkReload(); if (LD.order) sbSegar();
      } });
  }

  /* ========== Paparan: Documents & Reports ========== */
  function docBtn(d) { return '<button type="button" class="text-link" data-action="open-doc" data-id="' + d.id + '">' + esc(d.name) + "</button>"; }
  function viewDocuments() {
    return viewDokumen(); // Pusat dokumen sebenar (16/11/2026); kod contoh lama di bawah tidak digunakan lagi oleh laluan ini.
    const all = DAL.documents(), mode = f("documents.mode"), projects = DAL.projects().filter((p) => all.some((d) => d.project === p.id));
    const uploadBtn = capBtn("doc.upload", "Muat Naik Dokumen", "new-doc", "primary");
    const cols = [{ h: "Nama", r: docBtn }, { h: "Kategori", r: (d) => esc(d.category) }, { h: "Projek", r: (d) => esc(d.project ? projectName(d.project) : "Syarikat") }, { h: "Pemilik", r: (d) => esc(d.owner) }, { h: "Versi", r: (d) => "v" + d.version }, { h: "Tarikh", r: (d) => '<span class="tnum">' + fmtDate(d.date) + "</span>" }, { h: "Saiz", num: true, r: (d) => esc(d.size) }, { h: "Tindakan", r: (d) => btn("Muat turun", "dl-doc", "small", ' data-id="' + d.id + '"') }];
    const head = pageHead("Documents & Reports", "Dokumen projek dan pusat dokumen syarikat, dengan versi dan akses mengikut kebenaran.", uploadBtn) + '<div class="toolbar">' + chips("documents.mode", [["Central", "Central Document Centre"], ["Project", "Project Documents"]]) + "</div>";
    if (mode === "Project") {
      const pid = f("documents.project") || (projects[0] || {}).id || "";
      const list = all.filter((d) => d.project === pid);
      return head + '<section class="panel">' + panelHead("Project Documents", pid ? projectName(pid) : "Tiada projek") + '<div class="toolbar">' + filterSelect("documents.project", "Projek", projects.map((p) => [p.id, p.name])) + "</div>" +
        (pid ? docCategories().map((c) => { const items = list.filter((d) => d.category === c); return '<h3 class="sub-head" style="margin-top:12px">' + esc(c) + ' <span class="muted">(' + items.length + ")</span></h3>" + (items.length ? table(cols.filter((x) => x.h !== "Kategori" && x.h !== "Projek"), items) : '<p class="small muted">Tiada dokumen.</p>'); }).join("") : empty("Tiada projek dengan dokumen dalam skop anda.")) + "</section>";
    }
    const c = f("documents.category"), q = f("documents.q").toLowerCase(), proj = f("documents.projectFilter"), from = f("documents.from"), to = f("documents.to");
    const rows = all.filter((d) => (c === "Semua" || d.category === c) && (!q || d.name.toLowerCase().includes(q)) && (!proj || d.project === proj) && (!from || d.date >= from) && (!to || d.date <= to));
    return head + '<section class="panel">' + panelHead("Central Document Centre", rows.length + " daripada " + all.length + " dokumen") + note("Sampel DEV. Storan Google Drive belum disambung dan tiada pautan Drive sebenar digunakan.") +
      '<div class="toolbar">' + searchBox("documents.q", "Cari nama dokumen") + filterSelect("documents.projectFilter", "Projek", [["", "Semua projek"]].concat(DAL.projects().map((p) => [p.id, p.name]))) + filterDate("documents.from", "Dari") + filterDate("documents.to", "Hingga") + "</div>" +
      '<div class="toolbar">' + chips("documents.category", ["Semua"].concat(docCategories())) + "</div>" + table(cols, rows, empty("Tiada dokumen sepadan dengan penapis ini.", uploadBtn)) + "</section>";
  }
  function openDoc(id) {
    const d = DAL.documents().find((x) => x.id === id);
    if (!d) { toast("Dokumen ini tiada dalam skop akses anda."); return; }
    audit("Akses dokumen", "Dokumen", d.id, "BERJAYA", d.category === FINANCIAL_DOC ? "Dokumen kewangan" : d.category, d.category === FINANCIAL_DOC);
    openInfo({ title: d.name, actions: btn("Muat turun", "dl-doc", "primary", ' data-id="' + d.id + '"') + capBtn("doc.upload", "Versi Baharu", "doc-version", "", ' data-id="' + d.id + '"'), body:
      detailList([["ID", d.id], ["Kategori", esc(d.category)], ["Projek", esc(d.project ? projectName(d.project) : "Syarikat")], ["Pemilik", esc(d.owner)], ["Versi Semasa", "v" + d.version], ["Saiz", esc(d.size)]]) + '<h3 class="sub-head">Sejarah Versi</h3>' + timeline(d.versions.map((v) => ({ text: "Versi " + v.v, meta: fmtDate(v.date) + " · " + v.by })))
    });
  }

  /* ========== Paparan: Business Analytics ========== */
  function viewAnalytics() {
    // PM: hanya rekod yang dipautkan kepada projek dalam skopnya. Tiada angka kewangan atau analitik seluruh syarikat.
    const company = can("analytics.company"), projectIds = DAL.projects().map((p) => p.id);
    const tasks = company ? DAL.tasks() : DAL.tasks().filter((t) => projectIds.includes(t.project)), events = company ? DAL.events() : DAL.events().filter((e) => projectIds.includes(e.project));
    const n = +f("analytics.period"), labels = lastMonths(n), done = company ? D.tasksDone.slice(-n) : [];
    const byType = PROGRAM_TYPES.map((t) => ({ label: t, value: events.filter((e) => e.type === t).length }));
    const whoOpen = {}; tasks.filter((t) => !isTaskClosed(t)).forEach((t) => { whoOpen[t.primary] = (whoOpen[t.primary] || 0) + 1; });
    const load = Object.keys(whoOpen).map((k) => ({ label: k, value: whoOpen[k] })).sort((a, b) => b.value - a.value);
    const active = DAL.projects().filter((p) => p.status === "ACTIVE"), avg = Math.round(sum(active, (p) => p.progress) / (active.length || 1));
    return pageHead("Business Analytics", company ? "Trend prestasi tugasan, program dan projek." : "Prestasi operasi bagi projek anda sahaja.", capBtn("analytics.export", "Export CSV", "export-analytics", "primary")) +
      (company ? '<div class="toolbar">' + chips("analytics.period", [["6", "6 bulan"], ["12", "12 bulan"]]) + '</div><div class="grid"><section class="panel c8">' + panelHead("Tugasan Diselesaikan", "Bilangan sebulan") + columnChart({ labels, series: [{ name: "Tugasan selesai", values: done }], fmtAxis: (v) => String(Math.round(v)), fmtTip: (v) => v + " tugasan", ariaLabel: "Tugasan diselesaikan sebulan, data contoh" }) + "</section>" +
      '<section class="panel c4">' + panelHead("Ringkasan") + '<p class="sub-head">Purata kemajuan projek aktif</p><p class="kpi-value">' + avg + '%</p><p class="sub-head" style="margin-top:16px">Jumlah tugasan selesai</p><p class="kpi-value">' + sum(done) + '</p><p class="small muted">Dalam ' + n + " bulan terakhir.</p></section></div>" : note("Analitik operasi bagi " + projectIds.length + " projek dalam skop anda sahaja. Tiada angka kewangan atau analitik seluruh syarikat.") +
        '<div class="grid"><section class="panel c4">' + panelHead("Ringkasan Projek Saya") + '<p class="sub-head">Purata kemajuan projek aktif</p><p class="kpi-value">' + avg + '%</p><p class="small muted">' + active.length + " projek aktif</p></section>" +
        '<section class="panel c4">' + panelHead("Status Jadual", "Projek aktif") + barList(SCHEDULE.map((s) => ({ label: s, value: active.filter((p) => p.schedule === s).length, tone: s === "DELAYED" ? "bad" : s === "AT RISK" ? "warn" : "" })), "Projek aktif mengikut status jadual") + "</section>" +
        '<section class="panel c4">' + panelHead("Tugasan Projek", tasks.length + " tugasan") + barList(TASK_STATUS.map((s) => ({ label: s, value: tasks.filter((t) => t.status === s).length, tone: s === "BLOCKED" ? "bad" : "" })), "Tugasan projek mengikut status") + "</section></div>") +
      '<div class="grid"><section class="panel c6">' + panelHead("Program Mengikut Jenis") + barList(byType, "Program mengikut jenis") + "</section>" +
      '<section class="panel c6">' + panelHead("Beban Tugasan Terbuka", "Mengikut penerima utama") + barList(load, "Tugasan terbuka mengikut staf") + "</section></div>";
  }

  /* ========== Paparan: Financial Analytics ========== */
  const FIN_TABS = ["Project Costing", "Income & Revenue", "Expenses", "Contractor Payments", "Profit & Loss", "Financial Reports", "Budget Monitoring"];
  // Maker-Checker: pencipta transaksi tidak boleh meluluskan transaksinya sendiri.
  function txAction(kind, tx) {
    if (tx.status !== "Menunggu Kelulusan") return '<span class="muted small">Selesai</span>';
    if (!can("finance.approve")) return '<span class="muted small">—</span>';
    if (tx.maker === me) return '<span class="muted small">Pencipta tidak boleh lulus</span>';
    return btn("Lulus", "approve-tx", "small primary", ' id="tx-' + tx.id + '" data-kind="' + kind + '" data-id="' + tx.id + '"');
  }
  function viewFinance() {
    if (!DAL.finance()) return pageHead("Financial Analytics", "", "") + empty("Data kewangan tidak dapat dimuatkan.");
    const tab = f("finance.tab"), n = +f("finance.period"), w = finWindow(n);
    const rev = sum(w, (r) => r.rev), exp = sum(w, (r) => r.exp), bud = budget(), projects = financeProjects();
    const totalRow = (o) => Object.assign({ _total: true }, o);
    let body = "";
    if (tab === "Project Costing") {
      body = table([{ h: "Projek", r: (p) => esc(p.name) }, { h: "Belanjawan", num: true, r: (p) => money(p._total ? p.budget : projFin(p).budget) }, { h: "Kos Semasa", num: true, r: (p) => money(p._total ? p.cost : projFin(p).cost) }, { h: "Baki", num: true, r: (p) => money(p._total ? p.budget - p.cost : projFin(p).budget - projFin(p).cost) }], projects.concat([totalRow({ name: "Jumlah", budget: bud.budget, cost: bud.cost })]));
    } else if (tab === "Income & Revenue") {
      body = '<div class="toolbar">' + capBtn("finance.write", "+ Rekod Pendapatan", "new-income", "primary") + "</div>" + columnChart({ labels: w.map((r) => r.label), series: [{ name: "Pendapatan", values: w.map((r) => r.rev) }], fmtAxis: axisRM, fmtTip: money, ariaLabel: "Pendapatan bulanan, data contoh" }) +
        '<p class="sub-head" style="margin-top:20px">Transaksi terkini</p>' + table([{ h: "ID", r: (e) => e.id }, { h: "Tarikh", r: (e) => fmtDate(e.date) }, { h: "Keterangan", r: (e) => esc(e.desc) }, { h: "Pencipta", r: (e) => esc(e.maker) }, { h: "Amaun", num: true, r: (e) => money(e.amount) }, { h: "Status", r: (e) => badge(e.status) }, { h: "Tindakan", r: (e) => txAction("income", e) }], F.incomes);
    } else if (tab === "Expenses") {
      body = '<div class="toolbar">' + capBtn("finance.write", "+ Rekod Perbelanjaan", "new-expense", "primary") + "</div>" + table([{ h: "Bulan", r: (r) => esc(r.label) }, { h: "Kos Projek", num: true, r: (r) => money(r.projek) }, { h: "Kontraktor", num: true, r: (r) => money(r.kontraktor) }, { h: "Operasi", num: true, r: (r) => money(r.operasi) }, { h: "Jumlah", num: true, r: (r) => money(r.exp) }],
        w.concat([totalRow({ label: "Jumlah", projek: sum(w, (r) => r.projek), kontraktor: sum(w, (r) => r.kontraktor), operasi: sum(w, (r) => r.operasi), exp })])) +
        '<p class="sub-head" style="margin-top:20px">Transaksi terkini</p>' + table([{ h: "ID", r: (e) => e.id }, { h: "Tarikh", r: (e) => fmtDate(e.date) }, { h: "Kategori", r: (e) => esc(e.category) }, { h: "Keterangan", r: (e) => esc(e.desc) }, { h: "Pencipta", r: (e) => esc(e.maker) }, { h: "Amaun", num: true, r: (e) => money(e.amount) }, { h: "Status", r: (e) => badge(e.status) }, { h: "Tindakan", r: (e) => txAction("expense", e) }], F.expenses);
    } else if (tab === "Contractor Payments") {
      body = table([{ h: "ID", r: (p) => p.id }, { h: "Kontraktor", r: (p) => esc(p.contractor) }, { h: "Work Order", r: (p) => p.wo }, { h: "Bank (bertopeng)", r: (p) => esc(p.bank) }, { h: "Tarikh", r: (p) => fmtDate(p.date) }, { h: "Pencipta", r: (p) => esc(p.maker) }, { h: "Amaun", num: true, r: (p) => money(p.amount) }, { h: "Status", r: (p) => badge(p.status) }, { h: "Tindakan", r: (p) => txAction("payment", p) }], F.payments);
    } else if (tab === "Profit & Loss") {
      body = table([{ h: "Bulan", r: (r) => esc(r.label) }, { h: "Pendapatan", num: true, r: (r) => money(r.rev) }, { h: "Perbelanjaan", num: true, r: (r) => money(r.exp) }, { h: "Untung Bersih", num: true, r: (r) => money(r.rev - r.exp) }, { h: "Margin", num: true, r: (r) => pct(r.rev - r.exp, r.rev) + "%" }], w.concat([totalRow({ label: "Jumlah", rev, exp })]));
    } else if (tab === "Financial Reports") {
      body = table([{ h: "Laporan", r: (r) => esc(r[0]) }, { h: "Tempoh", r: () => n + " bulan terakhir" }, { h: "Format", r: () => "CSV" }, { h: "Tindakan", r: (r) => capBtn("finance.export", "Muat turun", "export-fin", "small", ' data-id="' + r[1] + '"') }], [["Penyata Untung Rugi", "pl"], ["Kos Projek", "cost"], ["Perbelanjaan Bulanan", "exp"], ["Bayaran Kontraktor", "pay"]]);
    } else {
      body = '<dl class="stats" style="margin-bottom:20px"><div class="stat"><dt>Belanjawan</dt><dd>' + money(bud.budget) + '</dd></div><div class="stat"><dt>Kos semasa</dt><dd>' + money(bud.cost) + '</dd></div><div class="stat"><dt>Baki</dt><dd>' + money(bud.left) + "</dd></div></dl>" +
        table([{ h: "Projek", r: (p) => esc(p.name) }, { h: "Penggunaan", r: (p) => { const st = budgetState(p), x = projFin(p); return progress(pct(x.cost, x.budget), st === "Dalam Had" ? "" : st === "Hampir Had" ? "warn" : "bad"); } }, { h: "Baki", num: true, r: (p) => money(projFin(p).budget - projFin(p).cost) }, { h: "Status", r: (p) => badge(budgetState(p)) }], projects.slice().sort((a, b) => projFin(b).cost / (projFin(b).budget || 1) - projFin(a).cost / (projFin(a).budget || 1)));
    }
    return pageHead("Financial Analytics", "Kos projek, pendapatan, perbelanjaan, bayaran kontraktor dan belanjawan.", "") +
      '<section class="panel">' + panelHead("Ringkasan Kewangan", n + " bulan terakhir", chips("finance.period", [["6", "6 bulan"], ["12", "12 bulan"]])) +
      '<dl class="stats"><div class="stat"><dt>Pendapatan</dt><dd>' + money(rev) + '</dd></div><div class="stat"><dt>Perbelanjaan</dt><dd>' + money(exp) + '</dd></div><div class="stat"><dt>Untung bersih</dt><dd>' + money(rev - exp) + '</dd></div><div class="stat"><dt>Baki belanjawan</dt><dd>' + money(bud.left) + "</dd></div></dl></section>" +
      '<div class="grid" style="margin-top:16px"><section class="panel c12">' + panelHead(tab) + '<div class="toolbar">' + chips("finance.tab", FIN_TABS) + "</div>" + body + "</section></div>";
  }

  /* ========== Paparan: User & Access Management ========== */
  // Setiap baris dikira terus daripada PERMISSIONS, jadi matriks sentiasa sepadan dengan konfigurasi sebenar frontend.
  const has = (p, c) => p.caps.includes(c);
  const routeLabels = { dashboard: "Dashboard", workspace: "Workspace", projects: "Projek", tasks: "Tugasan", programs: "Program", dbkl: "DBKL", documents: "Dokumen", analytics: "Analytics", finance: "Kewangan", access: "Akses & Audit", staff: "Direktori Staf", notifications: "Notifikasi", settings: "Settings" };
  const MATRIX_ROWS = [
    ["Mod akses", (p) => (p.caps.length ? "Baca & tulis ikut kebenaran" : "Baca sahaja, ringkasan agregat")],
    ["Halaman dibenarkan", (p) => p.routes.map((r) => routeLabels[r]).join(", ")],
    ["Dashboard", (p) => ({ executive: "Executive", management: "Management", pm: "Project Manager", staff: "Staff", viewer: "Ringkasan" }[p.dashboard])],
    ["Skop data", (p) => ({ company: "Seluruh syarikat", assigned: "Projek ditugaskan", self: "Ditugaskan sendiri", summary: "Ringkasan agregat" }[p.scope])],
    ["Lihat data kewangan", (p) => (has(p, "finance.view") ? "Ya" : "Tidak (data tidak dimuatkan)")],
    ["Rekod / lulus transaksi kewangan", (p) => (has(p, "finance.approve") ? "Ya, kecuali transaksi sendiri" : has(p, "finance.write") ? "Rekod sahaja" : "—")],
    ["Export kewangan", (p) => (has(p, "finance.export") ? "Ya" : "—")],
    ["Business Analytics", (p) => (has(p, "analytics.company") ? "Seluruh syarikat" : p.routes.includes("analytics") ? "Operasi projek sendiri, tanpa kewangan" : "—")],
    ["Mohon projek", (p) => (has(p, "project.request") ? "Ya (PENDING APPROVAL)" : "—")],
    ["Lulus / tolak permohonan projek", (p) => (has(p, "project.approve") ? "Ya, kecuali permohonan sendiri" : "—")],
    ["Lulus tugasan", (p) => ({ all: "Semua", "own-projects": "Projek sendiri", "if-reviewer": "Hanya jika pemberi / penyemak", none: "—" }[p.taskApprove])],
    ["Beri tugasan", (p) => (has(p, "task.assign") ? "Ya" : "—")],
    ["Terima / tolak tugasan", (p) => (has(p, "task.respond") ? "Ya, tolak wajib bersebab" : "—")],
    ["Dokumen", (p) => (has(p, "doc.upload") ? "Lihat & muat naik" + (has(p, "finance.view") ? ", termasuk kewangan" : ", tanpa kewangan") : "—")],
    ["Urus pengguna & tukar role", (p) => (has(p, "users.manage") ? "Ya" : "—")],
    ["Lantik / gugur Super Admin", (p) => (has(p, "superadmin.manage") ? "Ya, seorang demi seorang, sebab wajib" : "—")],
    ["Log Audit", (p) => ({ full: "Penuh", restricted: "Terhad (tanpa sesi & akses)", none: "—" }[p.audit])],
    ["Company Settings", (p) => (p.routes.includes("settings") ? "Ya" : "—")]
  ];
  // Status sebenar penguatkuasaan dalam build DEV ini. Tiada backend disambung.
  const ENFORCEMENT_ROWS = [
    ["Menu dan halaman ikut role", "Simulasi frontend", "Pengawal laluan menolak navigasi terus dan merekod audit. Boleh dipintas melalui DevTools."],
    ["Butang dan tindakan ikut role", "Simulasi frontend", "ACTION_CAPS disemak sebelum setiap tindakan dalam browser."],
    ["Skop data (DAL)", "Simulasi frontend", "Data operasi contoh masih ada dalam app.js untuk semua role; hanya paparan ditapis."],
    ["Data kewangan", "Simulasi frontend", "Fail data kewangan hanya diminta untuk SUPER ADMIN dan MANAGEMENT, tetapi fail itu masih boleh dibuka terus melalui laluannya."],
    ["Maker-Checker kewangan", "Simulasi frontend", "Pencipta tidak boleh meluluskan transaksinya sendiri dalam UI ini."],
    ["Kelulusan projek", "Simulasi frontend", "Hanya MANAGEMENT, dan bukan pemohon sendiri."],
    ["Audit append-only", "Simulasi frontend", "Rekod dibekukan dan tiada kawalan ubah atau padam, tetapi disimpan dalam sessionStorage tab."],
    ["Login dan sesi", "Belum wujud", "Pemilih DEV DEMO ONLY sahaja. Tiada pengesahan identiti."],
    ["Penguatkuasaan backend", "Belum disambung", "Semua kawalan di atas mesti dilaksanakan semula di API / Apps Script sebelum data sebenar digunakan."]
  ];
  /* ========== Slip Gaji (mod LIVE; SA, MG, kebenaran PAYROLL) ========== */
  const GJ = { cfg: null, slip: null, err: null, busy: false, edit: null };
  const GJ_BAHAGIAN = [["elaun", "Gaji dan Elaun"], ["bonus", "Bonus Pengendalian Majlis"], ["tuntutan", "Tuntutan"], ["potongan", "Potongan"]];
  const gjSen = (v) => { const s = String(v == null ? "" : v).replace(/[,\s]|RM/gi, ""); if (!s || s === "-") return 0; if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN; const [r, p] = s.split("."); return Number(r) * 100 + Number(((p || "") + "00").slice(0, 2)); };
  const gjRM = (sen) => { if (!sen) return "-"; const n = Math.abs(sen); return (sen < 0 ? "-" : "") + String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + String(n % 100).padStart(2, "0"); };
  const gjBulanLabel = (b) => { const [y, m] = String(b || "").split("-"); return m ? MONTHS_FULL[+m - 1] + " " + y : "—"; };
  function gjLoad() {
    if (GJ.busy) return; GJ.busy = true;
    Promise.all([LIVE.api("payroll.config"), LIVE.api("payroll.slip.list")])
      .then(([c, l]) => { GJ.cfg = c; GJ.slip = l.slip; GJ.err = null; })
      .catch((e) => { GJ.err = e.message; })
      .finally(() => { GJ.busy = false; if (currentRoute() === "payroll") refresh(); });
  }
  function gjReload() { GJ.cfg = null; GJ.slip = null; gjLoad(); refresh(); }

  function viewPayroll() {
    const head = (extra) => pageHead("Slip Gaji", "Sediakan dan cetak slip gaji mengikut format Sri Cheras Enterprise. Data sulit: hanya pengguna dibenarkan.", (extra || "") + " " + liveTagDev);
    if (GJ.err) return head() + '<section class="panel"><div class="empty"><p>' + esc(GJ.err) + '</p><button type="button" class="btn" data-action="gj-reload">Cuba lagi</button></div></section>';
    if (!GJ.cfg || (!GJ.slip && !GJ.edit)) { gjLoad(); return head() + '<section class="panel"><div class="empty" role="status"><p>Memuatkan…</p></div></section>'; }
    if (GJ.edit) return gjEditor();
    const tabs = [["slip", "Slip"], ["pekerja", "Pekerja"]];
    if (!tabs.some(([v]) => v === f("gj.tab"))) state.filters["gj.tab"] = "slip";
    if (f("gj.tab") === "pekerja") {
      const p = GJ.cfg.pekerja;
      return head(btn("+ Pekerja Baharu", "gj-pekerja", "primary")) + '<div class="toolbar">' + chips("gj.tab", tabs) + "</div>" +
        '<section class="panel">' + panelHead("Pekerja", p.length + " aktif", "", liveTagDev) + table([
          { h: "ID", r: (x) => '<span class="tnum">' + esc(x.pekerja_id) + "</span>" }, { h: "Nama", r: (x) => esc(x.nama) }, { h: "Jawatan", r: (x) => esc(x.jawatan || "—") },
          { h: "No. KP", r: (x) => '<span class="tnum">' + esc(x.no_kp ? "********" + x.no_kp.slice(-4) : "—") + "</span>" },
          { h: "Bank", r: (x) => esc((x.bank || "—") + (x.no_akaun ? " · ****" + x.no_akaun.slice(-4) : "")) },
          { h: "Tindakan", r: (x) => btn("Kemas Kini", "gj-pekerja", "small", ' data-id="' + esc(x.pekerja_id) + '"') }
        ], p, empty("Belum ada pekerja. Tambah pekerja dahulu sebelum menyediakan slip.")) + "</section>";
    }
    const b = f("gj.bulan");
    const list = GJ.slip.filter((x) => !b || x.bulan === b);
    const bulanSedia = unique(GJ.slip.map((x) => x.bulan)).sort().reverse();
    return head(GJ.cfg.pekerja.length ? btn("+ Slip Baharu", "gj-baru", "primary") : "") + '<div class="toolbar">' + chips("gj.tab", tabs) +
      filterSelect("gj.bulan", "Bulan", [["", "Semua bulan"]].concat(bulanSedia.map((x) => [x, gjBulanLabel(x)]))) + "</div>" +
      '<section class="panel">' + panelHead("Slip Gaji", list.length + " slip", "", liveTagDev) + table([
        { h: "ID", r: (x) => '<span class="tnum">' + esc(x.slip_id) + "</span>" }, { h: "Pekerja", r: (x) => esc(x.nama) }, { h: "Bulan", r: (x) => esc(gjBulanLabel(x.bulan)) },
        { h: "Gaji Kasar", num: true, r: (x) => "RM " + gjRM(x.gaji_kasar_sen) }, { h: "Gaji Bersih", num: true, r: (x) => "<b>RM " + gjRM(x.gaji_bersih_sen) + "</b>" },
        { h: "Status", r: (x) => '<span class="badge ' + (x.status === "MUKTAMAD" ? "good" : "warn") + '">' + esc(x.status === "MUKTAMAD" ? "Muktamad" : "Draf") + "</span>" },
        { h: "Tindakan", r: (x) => '<div class="qt-tindakan">' + btn("Buka", "gj-buka", "small primary qt-buka", ' data-id="' + esc(x.slip_id) + '"') + (gjBolehBuang(x) ? gjButangBuang(x.slip_id) : "") + "</div>" }
      ], list, empty(GJ.cfg.pekerja.length ? "Belum ada slip. Klik + Slip Baharu." : "Tambah pekerja dahulu (tab Pekerja).")) + "</section>";
  }

  function gjPekerjaForm(id) {
    const p = id ? GJ.cfg.pekerja.find((x) => x.pekerja_id === id) : {};
    openForm({ live: true, title: id ? "Kemas Kini Pekerja: " + p.nama : "Pekerja Baharu", submit: "Simpan", intro: note("Maklumat sulit. Digunakan untuk slip gaji sahaja."), fields: [
      { name: "nama", label: "Nama penuh", required: true, maxlength: 150, full: true, value: p.nama },
      { name: "alamat", label: "Alamat", type: "textarea", full: true, maxlength: 400, value: p.alamat },
      { name: "jantina", label: "Jantina", type: "select", options: ["Lelaki", "Perempuan"], value: p.jantina || "Lelaki" },
      { name: "no_kp", label: "No. Kad Pengenalan", maxlength: 14, value: p.no_kp, help: "12 digit, tanpa sengkang" },
      { name: "jawatan", label: "Jawatan", maxlength: 100, value: p.jawatan },
      { name: "bank", label: "Bank", maxlength: 60, value: p.bank },
      { name: "no_akaun", label: "No. Akaun", maxlength: 24, value: p.no_akaun }
    ], onSubmit: async (d) => { try { await LIVE.api("payroll.pekerja.save", { pekerja_id: id || "", data: d }); toast("Pekerja disimpan."); } catch (e) { toast(e.message); } gjReload(); } });
  }

  function gjTarikhLalai(bulan) {
    const [y, m] = bulan.split("-").map(Number);
    const akhir = new Date(Date.UTC(y, m, 0)).getUTCDate(), nx = new Date(Date.UTC(y, m, 1));
    return { tempoh_mula: bulan + "-01", tempoh_tamat: bulan + "-" + String(akhir).padStart(2, "0"), tarikh_gaji: nx.toISOString().slice(0, 10) };
  }
  function gjBaru() {
    const d = new Date(TODAY + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 1);
    const bulan = d.toISOString().slice(0, 7), L = GJ.cfg.itemLalai;
    GJ.edit = Object.assign({ slip_id: "", version: "", pekerja_id: GJ.cfg.pekerja[0].pekerja_id, bulan: bulan, status: "DRAF",
      item: { elaun: L.elaun.map((l) => ({ label: l, amaun: "" })), bonus: [], tuntutan: L.tuntutan.map((l) => ({ label: l, amaun: "" })), potongan: L.potongan.map((l) => ({ label: l, amaun: "" })) } }, gjTarikhLalai(bulan));
    refresh();
  }
  /* ---------- Resit / bukti slip (Tuntutan dan Potongan), 17/11/2026 ---------- */
  const GJ_RESIT_LABEL = { tuntutan: ["Resit tuntutan", "Muat naik resit"], potongan: ["Bukti potongan", "Muat naik bukti"] };
  function gjResitIsi(k, kunci) {
    const R = GJ.resit, senarai = R.list.filter((x) => x.bahagian === k), ubah = R.bolehUbah && !kunci;
    return '<div class="gj-resit-head"><span>📎 ' + esc(GJ_RESIT_LABEL[k][0]) + " (" + senarai.length + ")</span>" + (ubah ? btn("+ " + GJ_RESIT_LABEL[k][1], "gj-resit-tambah", "small", ' data-k="' + k + '"') : "") + "</div>" +
      (senarai.length ? '<div class="gj-resit-senarai">' + senarai.map((x) => '<div class="gj-resit-item"><button type="button" class="gj-resit-muka" data-action="gj-resit-lihat" data-id="' + esc(x.resit_id) + '" aria-label="Lihat ' + esc(x.nama) + '">' +
        (x.thumb && /^data:image\/jpeg;base64,/.test(x.thumb) ? '<img src="' + esc(x.thumb) + '" alt="">' : '<span class="gj-resit-pdf">PDF</span>') + "</button>" +
        '<div class="gj-resit-info"><strong>' + esc(x.item_label || "Umum") + '</strong><span class="small muted">' + esc(x.nama) + (x.catatan ? " · " + esc(x.catatan) : "") + "</span></div>" +
        (ubah ? '<button type="button" class="icon-btn btn-buang" data-action="gj-resit-buang" data-id="' + esc(x.resit_id) + '" aria-label="Buang resit ' + esc(x.nama) + '" title="Buang">' + icon("trash") + "</button>" : "") + "</div>").join("") + "</div>"
        : '<p class="small muted">' + (k === "tuntutan" ? "Tiada resit lagi. Contoh: resit langganan, resit minyak." : "Tiada bukti lagi. Contoh: resit barang peribadi yang dibeli guna duit syarikat.") + "</p>");
  }
  function gjResitHtml(k, e, kunci) {
    if (!e.slip_id) return '<p class="small muted gj-resit-nota">📎 Simpan draf dahulu untuk memuat naik ' + (k === "tuntutan" ? "resit tuntutan" : "bukti potongan") + ".</p>";
    if (!GJ.resit || GJ.resit.slip_id !== e.slip_id) { gjResitMuat(e.slip_id); return '<div class="gj-resit" data-k="' + k + '"><p class="small muted" role="status">Memuatkan resit…</p></div>'; }
    return '<div class="gj-resit" data-k="' + k + '">' + gjResitIsi(k, kunci) + "</div>";
  }
  async function gjResitMuat(id) {
    if (GJ.resitBusy === id) return; GJ.resitBusy = id;
    try { const o = await LIVE.api("payroll.resit.list", { slip_id: id }); GJ.resit = { slip_id: id, list: o.resit || [], bolehUbah: !!o.bolehUbah }; }
    catch (x) { GJ.resit = { slip_id: id, list: [], bolehUbah: false }; toast("Resit: " + x.message); }
    GJ.resitBusy = null;
    // Kemas kini bahagian resit sahaja (tanpa refresh) supaya input yang sedang ditaip tidak hilang
    const kunci = GJ.edit && GJ.edit.status === "MUKTAMAD";
    document.querySelectorAll(".gj-resit[data-k]").forEach((el) => { if (GJ.edit && GJ.edit.slip_id === id) el.innerHTML = gjResitIsi(el.dataset.k, kunci); });
  }
  function gjResitTambah(k) {
    gjBacaBorang();
    const e = GJ.edit; if (!e || !e.slip_id) return;
    const label = (e.item[k] || []).map((x) => String(x.label || "").trim()).filter(Boolean);
    openForm({ live: true, liveNota: "Resit disimpan dalam folder Drive SCE CENTRAL. Direkod dalam audit.", title: "+ " + GJ_RESIT_LABEL[k][1] + " · " + e.slip_id, submit: "Muat Naik",
      intro: note("Gambar (dimampatkan automatik) atau PDF maks 2 MB. Boleh pilih beberapa fail."), fields: [
        { name: "fail", label: "Fail resit / bukti", type: "file", required: true, full: true },
        { name: "item_label", label: "Untuk baris", type: "select", full: true, options: [["", "Umum (tiada baris khusus)"]].concat(label.map((x) => [x, x])) },
        { name: "catatan", label: "Catatan (pilihan)", type: "textarea", full: true, maxlength: 300 }
      ], onSubmit: async (d) => {
        const fs2 = inp && inp.files ? [...inp.files] : [];
        if (!fs2.length) { toast("Sila pilih fail."); return; }
        toast("Memuat naik " + fs2.length + " fail…");
        let ok = 0;
        for (const g of fs2) {
          try {
            const asas = { slip_id: e.slip_id, bahagian: k, item_label: d.item_label || "", catatan: d.catatan || "" };
            if (g.type === "application/pdf" || /\.pdf$/i.test(g.name)) {
              if (g.size > 2 * 1024 * 1024) { toast(g.name + ": PDF melebihi 2 MB, dilangkau."); continue; }
              await LIVE.api("payroll.resit.upload", Object.assign(asas, { nama: g.name, mime: "application/pdf", data: await ltBacaBase64(g) }));
            } else if (/^image\//.test(g.type)) {
              const penuh = await fotoMampat(g, 1600, 0.82);
              let thumb = await fotoMampat(g, 320, 0.6); if (thumb.length > 44000) thumb = await fotoMampat(g, 240, 0.5);
              await LIVE.api("payroll.resit.upload", Object.assign(asas, { nama: g.name.replace(/\.[A-Za-z0-9]+$/, "") + ".jpg", mime: "image/jpeg", data: penuh.split(",")[1], thumb: thumb }));
            } else { toast(g.name + ": jenis fail tidak disokong, dilangkau."); continue; }
            ok++;
          } catch (x) { toast(g.name + ": " + (x.message || "gagal")); }
        }
        if (ok) toast(ok + " fail dimuat naik.");
        GJ.resit = null; gjResitMuat(e.slip_id);
      } });
    const inp = modal.querySelector('input[type="file"]');
    if (inp) { inp.setAttribute("accept", "image/*,application/pdf"); inp.multiple = true; }
  }
  async function gjResitLihat(id) {
    const x = GJ.resit && GJ.resit.list.find((r) => r.resit_id === id);
    const tajuk = (x && (x.item_label || x.nama)) || id;
    openInfo({ title: tajuk, body: '<p class="muted" role="status">Memuatkan…</p>' });
    try {
      const o = await LIVE.api("payroll.resit.get", { resit_id: id });
      if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(o.mime) || !/^[A-Za-z0-9+/=]+$/.test(o.data)) throw new Error("Data fail tidak sah.");
      if (!modal.open) return;
      if (o.mime === "application/pdf") {
        const blob = new Blob([Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0))], { type: "application/pdf" }), url = URL.createObjectURL(blob);
        openInfo({ title: tajuk, body: pdfBingkai(url, o.nama), actions: '<a class="btn" href="' + esc(url) + '" download="' + esc(o.nama) + '">Muat turun</a> ' });
        modal.classList.add("modal-slip");
        setTimeout(() => { modal.addEventListener("close", () => { modal.classList.remove("modal-slip"); setTimeout(() => URL.revokeObjectURL(url), 60000); }, { once: true }); pdfTelefon(blob); }, 0);
      } else {
        openInfo({ title: tajuk, body: '<img class="foto-penuh" src="data:' + o.mime + ";base64," + o.data + '" alt="' + esc(o.nama) + '">' + (x && x.catatan ? '<p class="small muted">' + esc(x.catatan) + "</p>" : "") });
        modal.classList.add("modal-slip"); setTimeout(() => modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true }), 0);
      }
    } catch (e) { openInfo({ title: tajuk, body: note(e.message) }); }
  }
  function gjResitBuang(id) {
    const x = GJ.resit && GJ.resit.list.find((r) => r.resit_id === id); if (!x) return;
    gjBacaBorang();
    openForm({ live: true, liveNota: "Disimpan dalam SCE CENTRAL. Tindakan ini direkod dalam audit.", title: "Buang resit?", submit: "Ya, buang resit",
      intro: '<div class="buang-amaran"><span class="buang-ikon" aria-hidden="true">' + icon("trash") + "</span><div><strong>" + esc(x.item_label || "Umum") + '</strong><p class="small">' + esc(x.nama) + "</p></div></div>",
      fields: [{ name: "sah", label: "Saya pasti mahu membuang resit ini", type: "confirm", required: true }],
      onSubmit: async () => {
        try { await LIVE.api("payroll.resit.buang", { resit_id: id }); toast("Resit dibuang."); } catch (e) { toast(e.message); }
        const sid = GJ.resit.slip_id; GJ.resit = null; gjResitMuat(sid);
      } });
    const hantar = modal.querySelector('button[type="submit"]'); if (hantar) { hantar.classList.remove("primary"); hantar.classList.add("btn-bahaya"); }
  }

  async function gjBuka(id) {
    try {
      const o = await LIVE.api("payroll.slip.get", { slip_id: id });
      const s = o.slip, item = {};
      GJ_BAHAGIAN.forEach(([k]) => { item[k] = (s.item[k] || []).map((x) => { const o = { label: x.label, unit: x.unit, kadar: x.kadar, program: x.program, amaun: x.amaun_sen ? (x.amaun_sen / 100).toFixed(2) : "" }; return k === "bonus" ? gjKomisenDari(x, o) : o; }); });
      GJ.edit = { slip_id: s.slip_id, version: s.version, status: s.status, pekerja_id: s.pekerja_id, bulan: s.bulan, tempoh_mula: s.tempoh_mula, tempoh_tamat: s.tempoh_tamat, tarikh_gaji: s.tarikh_gaji, item: item, pekerjaSnap: s.pekerja };
      refresh();
    } catch (e) { toast(e.message); }
  }
  // Baca nilai borang editor ke dalam GJ.edit (tanpa refresh, supaya fokus tidak hilang semasa menaip).
  function gjBacaBorang() {
    const el = document.getElementById("slip-editor"); if (!el || !GJ.edit) return;
    ["pekerja_id", "bulan", "tempoh_mula", "tempoh_tamat", "tarikh_gaji"].forEach((k) => { const i = el.querySelector('[name="' + k + '"]'); if (i) GJ.edit[k] = nilaiTarikh(i); });
    GJ_BAHAGIAN.forEach(([k]) => {
      GJ.edit.item[k] = [...el.querySelectorAll('[data-bahagian="' + k + '"] .gj-baris')].map((r) => {
        const v = (f) => (r.querySelector('[data-f="' + f + '"]') || {}).value || "";
        if (k === "bonus") {
          const o = { tarikh: nilaiTarikh(r.querySelector('[data-f="tarikh"]')) || "", jenis: v("jenis"), tetuan: v("tetuan"), quotation: v("quotation"), peratus: v("peratus"), amaun: v("amaun"), program: r.dataset.program || "" };
          const kira = gjKomisenKira(o.quotation, o.peratus);
          const a = r.querySelector('[data-f="amaun"]');
          if (kira !== null) { o.amaun = (kira / 100).toFixed(2); if (a && a.value !== o.amaun) a.value = o.amaun; }
          if (a && !a.disabled) a.readOnly = kira !== null;
          o.label = o.tetuan || o.tarikh ? "" : (r.dataset.label || ""); // label dibina oleh server daripada medan; rekod lama kekal label asal
          return o;
        }
        return { label: v("label"), unit: v("unit"), kadar: v("kadar"), amaun: v("amaun"), program: r.dataset.program || "" };
      });
    });
  }
  /* ---------- Komisen event (Bonus Pengendalian Majlis), 27/11/2026: amaun = quotation × % ---------- */
  const GJ_JENIS_KOMISEN = ["Communication Strategy", "Sesi Libat Urus", "SLU Parlimen", "Lain-lain"];
  const GJ_JENIS_PROGRAM = { COMSTRA: "Communication Strategy", SLU: "Sesi Libat Urus", "SLU PARLIMEN": "SLU Parlimen" };
  /** Pulangkan amaun komisen dalam sen, atau null jika quotation / % belum lengkap. Sama dengan semakKomisen_ di backend. */
  function gjKomisenKira(q, p) {
    const sen = gjSen(q), pc = String(p == null ? "" : p).replace(/[%\s]/g, "");
    if (isNaN(sen) || sen <= 0 || !/^\d{1,3}(\.\d{1,2})?$/.test(pc) || Number(pc) > 100) return null;
    return Math.round(sen * Number(pc) / 100);
  }
  /** Satu baris komisen: tarikh, jenis event, tetuan, amaun quotation, %, amaun komisen (dikira). */
  function gjBarisKomisen(x, i, dis, kunci) {
    const kira = gjKomisenKira(x.quotation, x.peratus), amaun = kira !== null ? (kira / 100).toFixed(2) : x.amaun || "";
    const lama = !x.tarikh && !x.tetuan && x.label;
    return '<div class="gj-baris gj-komisen" data-program="' + esc(x.program || "") + '" data-label="' + esc(lama ? x.label : x.labelAsal || "") + '">' +
      '<span class="gj-k-tarikh">' + tarikhHtml('data-f="tarikh" aria-label="Tarikh event"', x.tarikh || "", dis) + "</span>" +
      '<select data-f="jenis" class="inline-select" aria-label="Jenis event"' + dis + '><option value="">Jenis event…</option>' + GJ_JENIS_KOMISEN.map((j) => '<option value="' + esc(j) + '"' + (j === x.jenis ? " selected" : "") + ">" + esc(j) + "</option>").join("") + "</select>" +
      '<input data-f="tetuan" placeholder="' + (lama ? esc(x.label) : "Nama tetuan") + '" value="' + esc(x.tetuan || "") + '"' + dis + ' aria-label="Nama tetuan">' +
      '<input data-f="quotation" class="gj-amaun" inputmode="decimal" placeholder="Quotation" value="' + esc(x.quotation || "") + '"' + dis + ' aria-label="Amaun quotation (RM)">' +
      '<input data-f="peratus" class="gj-kecil" inputmode="decimal" placeholder="%" value="' + esc(x.peratus || "") + '"' + dis + ' aria-label="% komisen">' +
      '<input data-f="amaun" class="gj-amaun" inputmode="decimal" placeholder="0.00" value="' + esc(amaun) + '"' + dis + (kira !== null ? " readonly" : "") + ' aria-label="Amaun komisen (RM)" title="Dikira automatik: amaun quotation × % komisen">' +
      (kunci ? "" : '<button type="button" class="icon-btn" data-action="gj-buang" data-k="bonus" data-i="' + i + '" aria-label="Buang baris">✕</button>') + "</div>";
  }
  /** Rekod dari server → medan editor. Rekod lama (label sahaja) dipecahkan: "12/11/2026 - CS TETUAN X". */
  function gjKomisenDari(x, o) {
    const r = Object.assign(o, { tarikh: x.tarikh || "", jenis: x.jenis || "", tetuan: x.tetuan || "", quotation: x.quotation_sen ? (x.quotation_sen / 100).toFixed(2) : "", peratus: x.peratus || "", labelAsal: x.label || "" });
    if (!r.tarikh && !r.tetuan && x.label) {
      const m = /^(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(SLU PARLIMEN|CS|SLU)?\s*(?:TETUAN\s+)?(.*)$/i.exec(x.label);
      if (m) { r.tarikh = m[3] + "-" + m[2] + "-" + m[1]; r.jenis = ({ CS: "Communication Strategy", SLU: "Sesi Libat Urus", "SLU PARLIMEN": "SLU Parlimen" })[(m[4] || "").toUpperCase()] || ""; r.tetuan = m[5].trim(); }
    }
    return r;
  }
  function gjJumlah(e) {
    const j = {}; let sah = true;
    GJ_BAHAGIAN.forEach(([k]) => { j[k] = e.item[k].reduce((t, x) => { const v = gjSen(x.amaun); if (isNaN(v)) { sah = false; return t; } return t + v; }, 0); });
    return { j: j, kasar: j.elaun, bersih: j.elaun + j.bonus + j.tuntutan - j.potongan, sah: sah };
  }
  function gjKemasJumlah() {
    gjBacaBorang(); const t = gjJumlah(GJ.edit), el = document.getElementById("slip-editor"); if (!el) return;
    GJ_BAHAGIAN.forEach(([k]) => { const s = el.querySelector('[data-jumlah="' + k + '"]'); if (s) s.textContent = "RM " + gjRM(t.j[k]); });
    el.querySelector("[data-jumlah=kasar]").textContent = "RM " + gjRM(t.kasar);
    el.querySelector("[data-jumlah=bersih]").textContent = "RM " + gjRM(t.bersih);
    el.querySelector("[data-jumlah=amaran]").hidden = t.sah;
  }
  function gjEditor() {
    const e = GJ.edit, kunci = e.status === "MUKTAMAD", dis = kunci ? " disabled" : "", t = gjJumlah(e);
    const pek = GJ.cfg.pekerja.map((p) => [p.pekerja_id, p.nama]);
    if (e.pekerja_id && !pek.some(([v]) => v === e.pekerja_id) && e.pekerjaSnap) pek.push([e.pekerja_id, e.pekerjaSnap.nama + " (tidak aktif)"]);
    const inp = (n, l, type, v, extra) => type === "date" ? '<label class="field"><span>' + esc(l) + "</span>" + tarikhHtml('name="' + n + '"', v, dis) + "</label>" : '<label class="field"><span>' + esc(l) + '</span><input name="' + n + '" type="' + type + '" value="' + esc(v || "") + '"' + dis + (extra || "") + "></label>";
    const program = (LD.program || []).filter((p) => p.tarikh && p.tarikh.slice(0, 7) === e.bulan && p.tahap.event === "siap");
    if (!LD.program && !LD.err.program) liveLoad("program");
    const bahagian = GJ_BAHAGIAN.map(([k, label]) => '<div class="gj-bahagian" data-bahagian="' + k + '"><div class="gj-bahagian-head"><h3>' + esc(label) + "</h3><span data-jumlah=\"" + k + '">RM ' + gjRM(t.j[k]) + "</span></div>" +
      (k === "bonus" && e.item[k].length ? '<div class="gj-komisen-kepala" aria-hidden="true"><span>Tarikh</span><span>Jenis event</span><span>Nama tetuan</span><span>Amaun quotation (RM)</span><span>% komisen</span><span>Amaun komisen (RM)</span><span></span></div>' : "") +
      e.item[k].map((x, i) => k === "bonus" ? gjBarisKomisen(x, i, dis, kunci) : '<div class="gj-baris" data-program="' + esc(x.program || "") + '"><input data-f="label" placeholder="Keterangan" value="' + esc(x.label) + '"' + dis + ' aria-label="Keterangan">' +
        (k === "tuntutan" || k === "elaun" ? '<input data-f="unit" class="gj-kecil" placeholder="Jam/Unit" value="' + esc(x.unit || "") + '"' + dis + ' aria-label="Jam atau unit"><input data-f="kadar" class="gj-kecil" placeholder="Kadar" value="' + esc(x.kadar || "") + '"' + dis + ' aria-label="Kadar">' : "") +
        '<input data-f="amaun" class="gj-amaun" inputmode="decimal" placeholder="0.00" value="' + esc(x.amaun) + '"' + dis + ' aria-label="Amaun (RM)">' +
        (kunci ? "" : '<button type="button" class="icon-btn" data-action="gj-buang" data-k="' + k + '" data-i="' + i + '" aria-label="Buang baris">✕</button>') + "</div>").join("") +
      (kunci ? "" : '<div class="gj-tambah">' + btn("+ Baris", "gj-tambah", "small", ' data-k="' + k + '"') +
        (k === "bonus" ? (program.length ? '<select class="inline-select" data-gj-program aria-label="Tambah dari program"><option value="">+ Tambah dari program ' + esc(gjBulanLabel(e.bulan)) + "…</option>" + program.map((p) => '<option value="' + esc(p.kunci) + '">' + esc(fmtDate(p.tarikh) + " · " + p.jenis + " · " + p.tetuan) + "</option>").join("") + "</select>" : '<span class="small muted">Tiada program selesai pada ' + esc(gjBulanLabel(e.bulan)) + " dalam rekod.</span>") : "") + "</div>") +
      (k === "tuntutan" || k === "potongan" ? gjResitHtml(k, e, kunci) : "") + "</div>").join("");
    return pageHead(e.slip_id ? "Slip " + e.slip_id : "Slip Gaji Baharu", kunci ? "Slip ini sudah dimuktamadkan dan dikunci." : "Isi amaun dalam RM. Biarkan kosong untuk paparan '-'.", liveTagDev) +
      '<section class="panel" id="slip-editor">' +
        '<div class="form-grid">' +
          '<label class="field"><span>Pekerja</span><select name="pekerja_id" class="inline-select"' + dis + ">" + pek.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === e.pekerja_id ? " selected" : "") + ">" + esc(l) + "</option>").join("") + "</select></label>" +
          inp("bulan", "Bulan gaji", "month", e.bulan, ' data-gj-bulan') + inp("tempoh_mula", "Tempoh mula", "date", e.tempoh_mula) + inp("tempoh_tamat", "Tempoh tamat", "date", e.tempoh_tamat) + inp("tarikh_gaji", "Tarikh gaji", "date", e.tarikh_gaji) +
        "</div>" + bahagian +
        '<div class="gj-ringkasan"><div><span>Gaji Kasar</span><b data-jumlah="kasar">RM ' + gjRM(t.kasar) + '</b></div><div><span>Gaji Bersih</span><b data-jumlah="bersih">RM ' + gjRM(t.bersih) + "</b></div>" +
          '<p class="small" data-jumlah="amaran" style="color:var(--bad)"' + (t.sah ? " hidden" : "") + ">Ada amaun tidak sah (guna format 1234.50).</p></div>" +
        '<div class="row-actions" style="margin-top:16px">' + btn("← Kembali", "gj-tutup") + (kunci ? "" : btn("Simpan Draf", "gj-simpan", "primary")) +
          (e.slip_id ? btn("Pratonton & Cetak", "gj-cetak") : "") + (e.slip_id && !kunci ? btn("Muktamadkan", "gj-muktamad") : "") +
          (e.slip_id && kunci ? btn("Buka Semula", "gj-bukasemula") : "") /* 02/12/2026 (S1): semua pengguna Slip Gaji; server semak + audit */ +
          (e.slip_id && gjBolehBuang(e) ? '<span class="row-actions-ruang"></span>' + gjButangBuang(e.slip_id, true) : "") + "</div>" +
      "</section>";
  }
  async function gjSimpan() {
    gjBacaBorang(); const e = GJ.edit;
    const data = { pekerja_id: e.pekerja_id, bulan: e.bulan, tempoh_mula: e.tempoh_mula, tempoh_tamat: e.tempoh_tamat, tarikh_gaji: e.tarikh_gaji, item: e.item };
    try { const o = await LIVE.api("payroll.slip.save", { slip_id: e.slip_id, version: e.version, data: data }); toast("Slip disimpan."); GJ.slip = null; await gjBuka(o.slip_id); gjLoad(); }
    catch (x) { toast(x.message); }
  }
  /** Buang slip: semua pengguna Slip Gaji; MUKTAMAD perlu sebab (server juga menyemak). */
  const gjBolehBuang = (x) => !!(x && x.slip_id); // Keputusan pemilik 17/11/2026: semua pengguna Slip Gaji (MUKTAMAD perlu sebab)
  const gjButangBuang = (id, berlabel) => '<button type="button" class="btn btn-bahaya qt-buang' + (berlabel ? "" : " small") + '" data-action="gj-padam-slip" data-id="' + esc(id) + '" aria-label="Buang slip ' + esc(id) + '" title="Buang slip">' + icon("trash") + (berlabel ? "<span>Buang</span>" : "") + "</button>";
  function gjBuang(id) {
    const x = GJ.edit && GJ.edit.slip_id === id ? GJ.edit : (GJ.slip || []).find((r) => r.slip_id === id);
    if (!x) return;
    const ringkas = (GJ.slip || []).find((r) => r.slip_id === id) || {};
    const muktamad = x.status === "MUKTAMAD";
    const nama = ringkas.nama || (x.pekerja && x.pekerja.nama) || x.pekerja_id || "";
    openForm({ live: true, liveNota: "Slip Gaji disimpan dalam SCE CENTRAL. Tindakan ini direkod dalam audit.", title: "Buang slip " + id + "?", submit: "Ya, buang slip",
      intro: '<div class="buang-amaran"><span class="buang-ikon" aria-hidden="true">' + icon("trash") + "</span><div><strong>" + esc(nama) + " · " + esc(gjBulanLabel(x.bulan)) + "</strong>" +
        '<p class="small">Gaji bersih RM ' + gjRM(ringkas.gaji_bersih_sen != null ? ringkas.gaji_bersih_sen : x.gaji_bersih_sen) + " · " + (muktamad ? "Muktamad" : "Draf") + "</p>" +
        '<p class="small">Slip ini akan dibuang dari senarai Slip Gaji. Rekod asal disimpan dalam audit dan boleh dipulihkan oleh SUPER ADMIN jika perlu.</p></div></div>',
      fields: [
        { name: "sebab", label: muktamad ? "Sebab (wajib untuk slip muktamad)" : "Sebab (pilihan)", type: "textarea", required: muktamad, full: true, maxlength: 300 },
        { name: "sah", label: "Saya pasti mahu membuang slip ini", type: "confirm", required: true }
      ],
      onSubmit: async (d) => {
        if (muktamad && String(d.sebab || "").trim().length < 5) { toast("Sebab wajib (min 5 aksara)."); return; }
        try {
          await LIVE.api("payroll.slip.buang", { slip_id: id, version: x.version, sebab: d.sebab || "" });
          toast("Slip " + id + " dibuang.");
          if (GJ.edit && GJ.edit.slip_id === id) GJ.edit = null;
          GJ.slip = null; gjLoad(); refresh();
        } catch (e) { toast(e.message); }
      } });
    const hantar = modal.querySelector('button[type="submit"]'); if (hantar) { hantar.classList.remove("primary"); hantar.classList.add("btn-bahaya"); }
  }
  async function gjStatus(ke, sebab) {
    const e = GJ.edit;
    try { await LIVE.api("payroll.slip.status", { slip_id: e.slip_id, version: e.version, status: ke, sebab: sebab || "" }); toast(ke === "MUKTAMAD" ? "Slip dimuktamadkan." : "Slip dibuka semula."); await gjBuka(e.slip_id); GJ.slip = null; gjLoad(); }
    catch (x) { toast(x.message); }
  }
  async function gjCetak() {
    let o; try { o = await LIVE.api("payroll.slip.get", { slip_id: GJ.edit.slip_id }); } catch (x) { toast(x.message); return; }
    const s = o.slip, c = o.syarikat, p = s.pekerja || {}, fd = (d) => (d ? fmtDate(d) : "—");
    const rows = GJ_BAHAGIAN.map(([k, label]) => {
      const it = s.item[k] || [];
      const isi = k === "bonus" ? (it.length ? '<tr><td>Communication Strategy / Sesi Libat Urus:</td>' + (it.some((x) => x.quotation_sen) ? '<td class="c"><i>Quotation</i></td><td class="c"><i>% Komisen</i></td><td></td>' : '<td colspan="3"></td>') + "</tr>" + it.map((x, i) => '<tr><td>' + (i + 1) + ". " + esc(x.label) + '</td><td class="c">' + (x.quotation_sen ? "RM " + gjRM(x.quotation_sen) : "") + '</td><td class="c">' + (x.peratus ? esc(x.peratus) + "%" : "") + '</td><td class="rm"><span>RM</span>' + gjRM(x.amaun_sen) + "</td></tr>").join("") : "")
        : it.map((x, i) => "<tr><td>" + (k === "tuntutan" ? (i + 1) + ". " : "") + esc(x.label) + '</td><td class="c">' + esc(x.unit || "") + '</td><td class="c">' + esc(x.kadar || "") + '</td><td class="rm"><span>RM</span>' + gjRM(x.amaun_sen) + "</td></tr>").join("");
      return '<tr class="sec"><td colspan="4"><u><b>' + esc(label) + "</b></u></td></tr>" + isi + '<tr class="sub"><td colspan="3"></td><td class="rm"><span>RM</span>' + gjRM((s.jumlah || {})[k] || 0) + "</td></tr>";
    }).join("");
    const html = '<div class="slip">' +
      '<div class="slip-kepala"><div><h1>' + esc(c.nama) + '</h1></div><div class="slip-daftar">' + esc(c.noDaftar) + "<br>" + esc(c.tin) + "</div></div>" +
      '<p class="slip-alamat"><b>Alamat:</b> ' + esc(c.alamat) + "<br><b>" + esc(c.telefon.split(",")[0]) + "</b>" + esc(c.telefon.indexOf(",") > 0 ? "," + c.telefon.split(",").slice(1).join(",") : "") + " &nbsp;|&nbsp; <b>Emel:</b> " + esc(c.emel) + "</p>" +
      '<div class="slip-pekerja"><div><b>' + esc(p.nama) + '</b><p>' + esc(p.alamat || "").replace(/\n/g, "<br>") + '</p></div><table class="slip-info">' +
        [["Tempoh mula", fd(s.tempoh_mula)], ["Tempoh tamat", fd(s.tempoh_tamat)], ["Tarikh gaji", fd(s.tarikh_gaji)], ["Jantina", p.jantina], ["No.Kad Pengenalan", p.no_kp]].map(([k, v]) => '<tr class="hl"><td>' + esc(k) + "</td><td>:</td><td>" + esc(v || "—") + "</td></tr>").join("") +
        [["Jawatan", p.jawatan], ["Gaji Kasar", "RM " + gjRM(s.gaji_kasar_sen)], ["Gaji Bersih", "RM " + gjRM(s.gaji_bersih_sen)]].map(([k, v]) => "<tr><td>" + esc(k) + "</td><td>:</td><td>" + esc(v || "—") + "</td></tr>").join("") +
      "</table></div>" +
      '<table class="slip-komponen"><thead><tr><th>KOMPONEN SLIP GAJI</th><th>JAM/UNIT</th><th>KADAR</th><th>BAYARAN</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<table class="slip-bank"><tr><th>Maklumat Bank</th><th>No. Akaun</th><th>Bayaran Gaji</th></tr><tr><td>' + esc(p.nama) + (p.bank ? " (" + esc(p.bank) + ")" : "") + "</td><td>" + esc(p.no_akaun || "—") + "</td><td>RM " + gjRM(s.gaji_bersih_sen) + "</td></tr></table>" +
      (s.status !== "MUKTAMAD" ? '<p class="slip-draf">DRAF: belum dimuktamadkan</p>' : "") +
    "</div>";
    let area = document.getElementById("print-area");
    if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
    area.innerHTML = html;
    openInfo({ title: "Pratonton: " + s.slip_id, body: '<div class="slip-pratonton">' + html + "</div>" + note("Klik Cetak, kemudian pilih 'Save as PDF' sebagai pencetak untuk simpan PDF. Nama fail cadangan: SLIP GAJI " + gjBulanLabel(s.bulan).toUpperCase() + " - " + String(p.nama || "").toUpperCase()), actions: btn("Cetak / Simpan PDF", "gj-print", "primary") });
    modal.classList.add("modal-slip");
    modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true });
  }

  document.addEventListener("input", (ev) => { if (GJ.edit && ev.target.closest("#slip-editor")) gjKemasJumlah(); });
  document.addEventListener("change", (ev) => {
    if (!GJ.edit) return;
    if (ev.target.matches("[data-gj-bulan]") && /^[0-9]{4}-[0-9]{2}$/.test(ev.target.value)) { gjBacaBorang(); Object.assign(GJ.edit, gjTarikhLalai(ev.target.value)); refresh(); return; }
    if (ev.target.matches("[data-gj-program]") && ev.target.value) {
      const p = (LD.program || []).find((x) => x.kunci === ev.target.value);
      gjBacaBorang();
      if (p && !GJ.edit.item.bonus.some((x) => x.program === p.kunci)) GJ.edit.item.bonus.push({ label: "", tarikh: p.tarikh || "", jenis: GJ_JENIS_PROGRAM[p.jenis] || "", tetuan: String(p.tetuan || "").replace(/^TETUAN\s+/i, ""), quotation: "", peratus: "", amaun: "", program: p.kunci });
      refresh();
    }
  });

  /* Penanda sibuk (09/12/2026): butang yang ditekan berputar dan tidak boleh ditekan lagi sehingga server menjawab.
   * Simpanan (bukan bacaan) turut memaparkan bar status "Sedang menyimpan…". */
  const SIBUK = new Map();
  let klikKini = "", klikHalaman = "", klikMasa = 0, simpanKini = 0;
  const sbKunci = (el) => [el.dataset.action, el.dataset.id, el.dataset.emel, el.dataset.b, el.dataset.i].map((x) => x || "").join("|");
  function sibukTanda() {
    document.querySelectorAll("button[data-action]").forEach((b) => {
      const on = SIBUK.has(sbKunci(b));
      if (on === b.classList.contains("sibuk")) return;
      b.classList.toggle("sibuk", on);
      if (on) b.setAttribute("aria-busy", "true"); else b.removeAttribute("aria-busy");
    });
  }
  function sbJaga(p, kunci) {
    if (!kunci || !p || typeof p.then !== "function") return;
    SIBUK.set(kunci, (SIBUK.get(kunci) || 0) + 1); sibukTanda();
    const lepas = () => { const n = SIBUK.get(kunci) - 1; if (n > 0) SIBUK.set(kunci, n); else SIBUK.delete(kunci); sibukTanda(); };
    p.then(lepas, lepas);
  }
  function sbStatus(n) {
    simpanKini += n;
    let el = document.getElementById("sb-status");
    if (!el) { el = document.createElement("div"); el.id = "sb-status"; el.className = "sb-status"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.classList.toggle("papar", simpanKini > 0);
    const t = simpanKini > 0 ? "Sedang menyimpan… Sila tunggu." : "";
    if (el.textContent !== t) el.textContent = t;
  }
  if (LIVE && !LIVE.demo) {
    const asal = LIVE.api, BUKAN_SIMPAN = /(\.list|\.get|\.summary|\.meta|\.config|\.besar|\.imej|\.file|^auth\.me|^notifications\.read)$/;
    LIVE.api = (action, extra) => {
      const p = asal(action, extra), simpan = !BUKAN_SIMPAN.test(action);
      sbJaga(p, klikKini || (simpan && Date.now() - klikMasa < 15000 ? klikHalaman : ""));
      if (simpan) { sbStatus(1); const siap = () => sbStatus(-1); p.then(siap, siap); }
      return p;
    };
  }

  /* ========== Quotation (mod LIVE; SA, MG, PM, kebenaran QUOTATION) ========== */
  const QT = { cfg: null, list: null, err: null, busy: false, edit: null, plHantar: new Set() };
  let QT_INV = null; // { tarikh } semasa menjana cetakan invois (19/12/2026)
  const qtKotakTajuk = (t) => (QT_INV ? "INVOICE" : t);
  const qtKotakTarikh = (q) => (QT_INV ? QT_INV.tarikh : q.tarikh);
  /** Tajuk projek dalam cetakan: sentiasa HURUF BESAR (semua templat). Tebal / condong / garis bawah ikut pilihan butang B I U pengguna. */
  const qtTajukProjek = (s) => '<span class="qt-tajuk-projek">' + qtKaya(s) + "</span>";
  const qtSen = (v) => gjSen(v);
  const qtQtyX100 = (v) => { const s = String(v == null ? "" : v).replace(/[,\s]/g, ""); if (!s) return 0; if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN; const [r, p] = s.split("."); return Number(r) * 100 + Number(((p || "") + "00").slice(0, 2)); };
  const qtRM = (sen) => { const n = Math.abs(sen || 0); return (sen < 0 ? "-" : "") + String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + String(n % 100).padStart(2, "0"); };
  const qtTarikhDot = (d) => (d ? d.slice(8, 10) + "." + d.slice(5, 7) + "." + d.slice(0, 4) : "");
  const qtNl = (s) => esc(s || "").replace(/\n/g, "<br>");
  /* Format teks (09/12/2026): disimpan sebagai tanda [b] [i] [u] dalam teks biasa, di-escape dahulu semasa papar (tiada HTML disimpan). */
  function qtKaya(s) {
    const buka = []; let out = "";
    String(s || "").split(/(\[\/?[biu]\])/).forEach((p) => {
      const m = /^\[(\/?)([biu])\]$/.exec(p);
      if (!m) { out += qtNl(p); return; }
      if (!m[1]) { buka.push(m[2]); out += "<" + m[2] + ">"; return; }
      if (!buka.includes(m[2])) return;
      const semula = []; let t;
      while ((t = buka.pop()) !== m[2]) { out += "</" + t + ">"; semula.unshift(t); }
      out += "</" + t + ">";
      semula.forEach((x) => { buka.push(x); out += "<" + x + ">"; });
    });
    while (buka.length) out += "</" + buka.pop() + ">";
    return out;
  }
  /** Medan yang asalnya dicetak tebal: kekal tebal, kecuali pengguna sendiri menanda bahagian yang tebal. */
  const qtTebal = (s) => (/\[b\]/.test(s || "") ? qtKaya(s) : "<b>" + qtKaya(s) + "</b>");
  const qtTanpaFormat = (s) => String(s || "").replace(/\[\/?[biu]\]/g, "");
  /** Baca kotak berformat kepada teks bertanda. Hanya teks, baris baharu, tebal, condong dan garis bawah diambil. */
  function qtKayaBaca(el) {
    const larian = [];
    const tolak = (t, k) => { const z = larian[larian.length - 1]; if (z && z.k === k) z.t += t; else larian.push({ t: t, k: k }); };
    (function jalan(n, b, i, u) {
      n.childNodes.forEach((c) => {
        if (c.nodeType === 3) { tolak(c.data.replace(/\u00a0/g, " "), (b ? "b" : "") + (i ? "i" : "") + (u ? "u" : "")); return; }
        if (c.nodeType !== 1) return;
        if (c.tagName === "BR") { tolak("\n", larian.length ? larian[larian.length - 1].k : ""); return; }
        if (/^(DIV|P)$/.test(c.tagName) && larian.length && !/\n$/.test(larian[larian.length - 1].t)) tolak("\n", larian[larian.length - 1].k);
        const w = c.style.fontWeight, d = c.style.textDecorationLine || c.style.textDecoration || "";
        jalan(c, w ? w === "bold" || +w >= 600 : b || /^(B|STRONG)$/.test(c.tagName), c.style.fontStyle ? c.style.fontStyle === "italic" : i || /^(I|EM)$/.test(c.tagName), u || c.tagName === "U" || /underline/.test(d));
      });
    })(el, false, false, false);
    const s = larian.map((r) => (r.k && r.t.trim() ? r.k.split("").map((x) => "[" + x + "]").join("") + r.t + r.k.split("").reverse().map((x) => "[/" + x + "]").join("") : r.t)).join("");
    return el.hasAttribute("data-satu") ? s.replace(/\s*\n\s*/g, " ").trim() : s.replace(/\s+$/, "");
  }
  const QT_FMT = [["besar", "AA", "HURUF BESAR"], ["kata", "Aa", "Huruf Besar Setiap Perkataan"], ["bold", "B", "Tebal (bold)"], ["italic", "I", "Condong (italic)"], ["underline", "U", "Garis bawah (underline)"]];
  function qtMedanKaya(q, label, v, kunci, satu) {
    const id = "qt-k-" + q.replace(".", "-");
    return '<div class="field full qt-kaya-medan"><span class="qt-kaya-label" id="' + id + '-l">' + esc(label) + "</span>" +
      (kunci ? "" : '<div class="qt-fmt" role="toolbar" aria-label="Format teks">' + QT_FMT.map(([f, t, nama]) => '<button type="button" class="qt-fmt-btn f-' + f + '" data-action="qt-fmt" data-f="' + f + '" data-sasar="' + id + '" title="' + nama + '" aria-label="' + nama + '" data-no-tr>' + t + "</button>").join("") + "</div>") +
      '<div id="' + id + '" class="qt-kaya' + (satu ? " satu" : "") + '" data-q="' + q + '" data-kaya' + (satu ? " data-satu" : "") + ' data-no-tr role="textbox" aria-multiline="' + !satu + '" aria-labelledby="' + id + '-l" ' + (kunci ? 'aria-readonly="true"' : 'contenteditable="true"') + ">" + qtKaya(v) + "</div></div>";
  }
  /** Guna format pada teks yang dipilih; tiada pilihan = seluruh medan. */
  /** Keterangan / alamat item (format CS baharu): kotak berformat dengan butang B / I / U. */
  function qtKetKaya(v, id, kunci) {
    return '<div class="qt-ket-kaya">' + (kunci ? "" : '<div class="qt-fmt" role="toolbar" aria-label="Format teks">' + QT_FMT.map(([f, t, nama]) => '<button type="button" class="qt-fmt-btn f-' + f + '" data-action="qt-fmt" data-f="' + f + '" data-sasar="' + id + '" title="' + nama + '" aria-label="' + nama + '" data-no-tr>' + t + "</button>").join("") + "</div>") +
      '<div id="' + id + '" class="qt-kaya" data-f="keterangan" data-kaya data-no-tr role="textbox" aria-multiline="true" aria-label="Keterangan / alamat" data-kosong="Keterangan / alamat (pilihan)" ' + (kunci ? 'aria-readonly="true"' : 'contenteditable="true"') + ">" + qtKaya(v) + "</div></div>";
  }
  function qtFormat(btnEl) {
    const el = document.getElementById(btnEl.dataset.sasar), f = btnEl.dataset.f, sel = window.getSelection(); if (!el || !el.textContent) return;
    let r = sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!r || r.collapsed || !el.contains(r.commonAncestorContainer)) { r = document.createRange(); r.selectNodeContents(el); el.focus(); sel.removeAllRanges(); sel.addRange(r); }
    if (f === "besar" || f === "kata") {
      const a = [r.startContainer, r.startOffset, r.endContainer, r.endOffset], nod = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) if (r.intersectsNode(w.currentNode)) nod.push(w.currentNode);
      let sebelum = " ", akhir = null;
      nod.forEach((n) => {
        const x = n === a[0] ? a[1] : 0, y = n === a[2] ? a[3] : n.data.length;
        if (x > 0) sebelum = n.data.charAt(x - 1); else if (akhir && n.previousSibling && n.previousSibling.nodeName === "BR") sebelum = " ";
        const t = n.data.slice(x, y);
        const baru = f === "besar" ? t.toUpperCase() : t.toLowerCase().replace(/\p{L}/gu, (c, k) => (/[\s(\[\/“"–-]/.test(k ? t.charAt(k - 1) : sebelum) ? c.toUpperCase() : c));
        if (t) sebelum = t.charAt(t.length - 1);
        akhir = n; n.data = n.data.slice(0, x) + baru + n.data.slice(y);
      });
      sel.setBaseAndExtent(a[0], a[1], a[2], a[3]);
    } else { document.execCommand("styleWithCSS", false, false); document.execCommand(f, false, null); }
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  document.addEventListener("mousedown", (ev) => { if (ev.target.closest && ev.target.closest(".qt-fmt-btn")) ev.preventDefault(); }); // kekalkan pilihan teks
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || ev.isComposing || !ev.target.matches || !ev.target.matches("[data-kaya]")) return;
    ev.preventDefault(); if (!ev.target.hasAttribute("data-satu")) document.execCommand("insertLineBreak");
  });
  document.addEventListener("paste", (ev) => {
    const el = ev.target.closest ? ev.target.closest("[data-kaya]") : null; if (!el) return;
    ev.preventDefault();
    const t = ev.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
    document.execCommand("insertHTML", false, qtNl(el.hasAttribute("data-satu") ? t.replace(/\s*\n\s*/g, " ") : t));
  });

  /* Akaun dalam Terma & Syarat (09/12/2026): ayat "… di akaun CIMB - 8001297645 (…)" mesti sama dengan Akaun Bank yang dipilih. */
  const QT_RE_AKAUN = /\bakaun\s+([^\n()]*?\d[\d -]{6,}\d)(\s*\([^)\n]*\))?/i;
  const qtDigit = (s) => String(s || "").replace(/\D/g, "");
  const qtAyatAkaun = (b) => "akaun " + b.bank.replace(/\s*–\s*/g, " - ") + (b.namaAkaun ? " (" + b.namaAkaun + ")" : "");
  const QT_MEDAN_AKAUN = [["syarat", (e) => e, "syarat"], ["nota", (e) => e, "nota"], ["terma.lain", (e) => e.terma || {}, "lain"]];
  /** Ayat akaun yang tidak sepadan dengan bank dipilih: [{ lama, baru }]. */
  function qtAkaunBeza(e) {
    const b = qtBankBerkesan(e, QT.cfg.syarikat);
    return QT_MEDAN_AKAUN.map(([, o, k]) => QT_RE_AKAUN.exec(o(e)[k] || "")).filter((m) => m && qtDigit(m[1]) !== qtDigit(b.bank)).map((m) => ({ lama: m[0], baru: qtAyatAkaun(b) }));
  }
  function qtAkaunGanti(e) {
    const b = qtBankBerkesan(e, QT.cfg.syarikat);
    QT_MEDAN_AKAUN.forEach(([, o, k]) => { const m = QT_RE_AKAUN.exec(o(e)[k] || ""); if (m && qtDigit(m[1]) !== qtDigit(b.bank)) o(e)[k] = o(e)[k].replace(m[0], () => qtAyatAkaun(b)); });
  }
  function qtAkaunTanya() {
    const x = qtAkaunBeza(QT.edit)[0]; if (!x) return;
    openInfo({ title: "Tukar akaun dalam Terma & Syarat?", body: "<p>Akaun Bank sudah ditukar, tetapi Terma & Syarat masih menyebut akaun lama.</p>" +
      '<dl class="qt-banding"><dt>Sekarang</dt><dd data-no-tr>…' + esc(x.lama) + '</dd><dt>Akan jadi</dt><dd data-no-tr><b>…' + esc(x.baru) + "</b></dd></dl>", actions: btn("Ya, tukar ayat ini", "qt-akaun-ganti", "primary") });
  }
  const qtPerkara = (q) => (String(q.perkaraSah || "").trim() + (String(q.pihakBerkuasa || "").trim() ? " – " + String(q.pihakBerkuasa).trim() : "")).toUpperCase();

  /** Communication Strategy format baharu (18/12/2026). Quotation CS lama tiada medan `format` dan kekal dengan rupa asal. */
  const qtCs2 = (e) => e.jenis === "COMSTRA" && Number(e.format) === 2;
  /** Nama ruang caj quotation CS baharu: Cukai, Fi Penyeteman Sekuriti (LHDN) atau ditulis sendiri (Lain-lain). */
  const QT_CAJ = [["CUKAI", "Cukai"], ["FI_SETEM", "Fi Penyeteman Sekuriti (LHDN)"], ["LAIN", "Lain-lain (tulis sendiri)"]];
  const qtCukaiNama = (e) => (!qtCs2(e) || !e.cukaiLabel || e.cukaiLabel === "CUKAI" ? "Cukai" : e.cukaiLabel === "FI_SETEM" ? "Fi Penyeteman Sekuriti (LHDN)" : String(e.cukaiNama || "").trim() || "Lain-lain");
  const qtCukaiPilih = (e, dis) => '<label class="field"><span>Jenis caj</span><select data-q="cukaiLabel" class="inline-select"' + dis + ">" + QT_CAJ.map(([k, l]) => '<option value="' + k + '"' + ((e.cukaiLabel || "CUKAI") === k ? " selected" : "") + ">" + l + "</option>").join("") + "</select></label>" +
    '<label class="field" data-cukai-nama' + (e.cukaiLabel === "LAIN" ? "" : " hidden") + '><span>Nama bayaran / caj</span><input data-q="cukaiNama" maxlength="60" placeholder="cth Caj perkhidmatan" value="' + esc(e.cukaiNama || "") + '"' + dis + "></label>";
  /* Perubahan belum disimpan: banding dengan keadaan semasa quotation dibuka. */
  const qtData = (e) => ({ jenis: e.jenis, tarikh: e.tarikh, no_quo: e.no_quo, no_ruj: e.no_ruj, pelanggan: e.pelanggan, pengenalan: e.pengenalan, untuk: e.untuk, rujukanDbkl: e.rujukanDbkl, bahagian: e.bahagian, untungPeratus: e.untungPeratus, untungKeterangan: e.untungKeterangan, garisMasa: e.garisMasa || [], acara: e.acara || [], kerja: e.kerja || "", format: e.format, kalendar: qtCs2(e) ? e.kalendar || [] : undefined, syarat: e.syarat || "", nota: e.nota || "", potongan: e.potongan, cukai: e.cukai, cukaiLabel: qtCs2(e) ? e.cukaiLabel || "CUKAI" : undefined, cukaiNama: qtCs2(e) && e.cukaiLabel === "LAIN" ? e.cukaiNama || "" : undefined, lainLain: e.lainLain, terma: e.terma, bank: e.bank || null, perkaraSah: e.perkaraSah || "", pihakBerkuasa: e.pihakBerkuasa || "" });
  const qtSnap = () => { qtBaca(); QT.asal = JSON.stringify(qtData(QT.edit)); };
  const qtBerubah = () => { if (!QT.edit || QT.edit.status === "MUKTAMAD") return false; qtBaca(); return JSON.stringify(qtData(QT.edit)) !== QT.asal; };
  const qtBorangKunci = (on) => { QT.kunci = on; const el = document.getElementById("quo-editor"); if (el) el.inert = on; };
  const QT_ROLE_URUS = ["SUPER_ADMIN", "MANAGEMENT", "PROJECT_MANAGER"];
  const qtBolehUrus = () => QT_ROLE_URUS.includes(LIVE_USER.role);
  const qtButangBuang = (x, berlabel) => (x.quo_id && qtBolehUrus() ? '<button type="button" class="btn btn-bahaya qt-buang' + (berlabel ? "" : " small") + '" data-action="qt-buang" data-id="' + esc(x.quo_id) + '" aria-label="Buang quotation ' + esc(x.no_quo) + '" title="Buang quotation">' + icon("trash") + (berlabel ? "<span>Buang</span>" : "") + "</button>" : "");
  function qtBuang(id) {
    const x = QT.edit && QT.edit.quo_id === id ? QT.edit : (QT.list || []).find((r) => r.quo_id === id); if (!x) return;
    const muktamad = x.status === "MUKTAMAD", nama = qtTanpaFormat(x.pelanggan && x.pelanggan.nama != null ? x.pelanggan.nama : x.pelanggan);
    const besar = x.jumlah ? x.jumlah.besar_sen : x.jumlah_besar_sen;
    openForm({ live: true, liveNota: "Tindakan ini direkod dalam audit.", title: "Buang quotation " + x.no_quo + "?", submit: "Ya, buang quotation",
      intro: '<div class="buang-amaran"><span class="buang-ikon" aria-hidden="true">' + icon("trash") + "</span><div><strong data-no-tr>" + esc(x.no_quo + " · " + nama) + "</strong>" +
        '<p class="small">RM ' + qtRM(besar) + " · " + (muktamad ? "Muktamad" : "Draf") + '</p><p class="small">Quotation ini akan dibuang dari senarai dan nombornya boleh digunakan semula. Rekod asal masih disimpan dan boleh dipulihkan oleh SUPER ADMIN jika perlu.</p></div></div>',
      fields: [
        { name: "sebab", label: muktamad ? "Sebab (wajib untuk quotation muktamad)" : "Sebab (pilihan)", type: "textarea", required: muktamad, full: true, maxlength: 300 },
        { name: "sah", label: "Saya pasti mahu membuang quotation ini", type: "confirm", required: true }
      ],
      onSubmit: async (d) => {
        if (muktamad && String(d.sebab || "").trim().length < 5) { toast("Sebab wajib (min 5 aksara)."); return; }
        try {
          await LIVE.api("quo.buang", { quo_id: id, version: x.version, sebab: d.sebab || "" });
          toast("Quotation " + x.no_quo + " dibuang.");
          if (QT.edit && QT.edit.quo_id === id) QT.edit = null;
          QT.list = null; qtLoad(); refresh();
        } catch (e) { toast(e.message); }
      } });
    const s = modal.querySelector('button[type="submit"]'); if (s) { s.classList.remove("primary"); s.classList.add("btn-bahaya"); }
  }

  function qtLoad() {
    if (QT.busy) return; QT.busy = true;
    Promise.all([LIVE.api("quo.config"), LIVE.api("quo.list")])
      .then(([c, l]) => { QT.cfg = c; QT.list = l.quotation; QT.err = null; })
      .catch((e) => { QT.err = e.message; })
      .finally(() => { QT.busy = false; if (currentRoute() === "quotation") refresh(); });
  }
  function qtReload() { QT.cfg = null; QT.list = null; qtLoad(); refresh(); }

  function viewQuotation() {
    const head = (extra) => pageHead("Quotation", "Sediakan dan cetak quotation mengikut format Sri Cheras Enterprise.", (extra || "") + " " + liveTagDev);
    if (QT.err) return head() + '<section class="panel"><div class="empty"><p>' + esc(QT.err) + '</p><button type="button" class="btn" data-action="qt-reload">Cuba lagi</button></div></section>';
    if (!QT.cfg || (!QT.list && !QT.edit)) { qtLoad(); return head() + '<section class="panel"><div class="empty" role="status"><p>Memuatkan…</p></div></section>'; }
    if (QT.edit) return qtEditor();
    const q = f("qt.q").toLowerCase();
    const list = QT.list.filter((x) => !q || [x.no_quo, x.no_ruj, x.pelanggan].join(" ").toLowerCase().includes(q));
    const tt = LIVE_USER.role === "SUPER_ADMIN" ? btn(QT.cfg.adaTandatangan ? "Tukar Imej Tandatangan" : "Muat Naik Imej Tandatangan", "qt-tt") + " " : "";
    return head(tt + btn("+ Quotation Baharu", "qt-baru", "primary")) +
      (QT.cfg.adaTandatangan ? "" : note("Imej tandatangan + cop belum dimuat naik. Quotation muktamad akan dicetak dengan ruang tandatangan kosong.")) +
      '<section class="panel">' + panelHead("Senarai Quotation", list.length + " quotation", "", liveTagDev) + '<div class="toolbar">' + searchBox("qt.q", "Cari no., rujukan, pelanggan") + "</div>" + table([
        { h: "No. Quo", r: (x) => '<button type="button" class="link-btn tnum qt-no-link" data-action="qt-buka" data-id="' + esc(x.quo_id) + '" title="Buka quotation">' + esc(x.no_quo) + "</button>" }, { h: "No. Ruj.", r: (x) => esc(x.no_ruj || "—") }, { h: "Tarikh", r: (x) => '<span class="tnum">' + esc(qtTarikhDot(x.tarikh)) + "</span>" },
        { h: "Pelanggan", r: (x) => esc(x.pelanggan) }, { h: "Jumlah Besar", num: true, r: (x) => "<b>RM " + qtRM(x.jumlah_besar_sen) + "</b>" },
        { h: "Status", r: (x) => '<span class="badge ' + (x.status === "MUKTAMAD" ? "good" : "warn") + '">' + (x.status === "MUKTAMAD" ? "Muktamad" : "Draf") + "</span>" },
        { h: "Oleh", r: (x) => '<span class="small">' + esc(x.oleh) + "</span>" },
        { h: "Tindakan", r: (x) => '<div class="qt-tindakan">' + btn("Buka", "qt-buka", "small primary qt-buka", ' data-id="' + esc(x.quo_id) + '"') + qtButangBuang(x) + "</div>" }
      ], list, empty("Belum ada quotation. Klik + Quotation Baharu (templat Communication Strategy).")) + "</section>";
  }

  /* ---------- Templat quotation Kaedah 3A / 3B (19/11/2026) ---------- */
  const QT_JENIS = { COMSTRA: "Communication Strategy", KAEDAH_3A: "Pemasangan Signboard Kaedah 3A", KAEDAH_3B: "Pemasangan Signboard Kaedah 3B", SLU_PARLIMEN: "Sesi Libat Urus dengan Parlimen", SLU_PEMBANTAH: "Sesi Libat Urus dengan Pembantah", LAIN_LAIN: "Lain-lain (MPAJ, MPS dan projek lain)" };
  // Bahagian editor ikut templat (selain Comstra): untung %, garis masa, kerja, terma, nota, sesi acara
  const QT_GAYA = {
    KAEDAH_3A: { untung: false, garisMasa: true, kerja: true, syarat: true, nota: true, acara: false },
    KAEDAH_3B: { untung: false, garisMasa: true, kerja: true, syarat: true, nota: true, acara: false },
    SLU_PARLIMEN: { untung: false, garisMasa: false, kerja: true, syarat: true, nota: true, acara: false },
    SLU_PEMBANTAH: { untung: true, garisMasa: false, kerja: false, syarat: true, nota: false, acara: true },
    LAIN_LAIN: { untung: false, garisMasa: true, kerja: true, syarat: true, nota: true, acara: false }
  };
  const qtKaedah = (e) => !!QT_GAYA[e.jenis || ""];
  const qtTanpaUntung = (e) => qtKaedah(e) && !QT_GAYA[e.jenis].untung;
  const QT_ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
  function qtPilihTemplat() {
    openForm({ live: true, liveNota: "Quotation disimpan dalam SCE CENTRAL bila anda tekan Simpan Draf.", title: "Quotation Baharu", submit: "Mula", fields: [
      { name: "jenis", label: "Templat", type: "select", full: true, options: Object.keys(QT_JENIS).filter((k) => QT.cfg.templat[k]).map((k) => [k, QT_JENIS[k]]) }
    ], onSubmit: (v) => { QT.edit = qtKosong(v.jenis === "COMSTRA" ? QT.cfg.templat.COMSTRA_2 || QT.cfg.templat.COMSTRA : QT.cfg.templat[v.jenis] || QT.cfg.templat.COMSTRA); refresh(); qtSnap(); } });
  }
  /** Tarikh garis masa automatik daripada tarikh pemasangan (D). 3A: h.b.tttt; 3B: hh/bb/tttt. Boleh diubah selepas itu. */
  function qtKiraTarikh(e, D) {
    const tambah = (n) => { const d = new Date(D + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const f = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return e.jenis === "KAEDAH_3A" ? d + "." + m + "." + y : d + "/" + m + "/" + y; };
    const julat = (a, b) => f(tambah(a)) + (e.jenis === "KAEDAH_3A" ? " – " : " - ") + f(tambah(b));
    const peraturan = e.jenis === "KAEDAH_3A" ? [
      [/akhbar|surat khabar/i, () => [0, 1, 2].map((n) => f(tambah(n))).join(", ")],
      [/surat/i, () => f(tambah(0))], [/tanggal/i, () => f(tambah(16))], [/quotation|sebut/i, () => f(e.tarikh)],
      [/hand over|report|laporan/i, () => f(tambah(12))], [/laman web|pasang|masang/i, () => julat(0, 15)]
    ] : [
      [/sebut|quotation/i, () => f(e.tarikh)], [/surat/i, () => f(tambah(-2))], [/bongkar|tanggal/i, () => f(tambah(14))],
      [/laman web|paparan/i, () => julat(0, 13)], [/laporan|report/i, () => f(tambah(8))], [/pasang|masang/i, () => f(tambah(0))]
    ];
    (e.garisMasa || []).forEach((g) => { const p = peraturan.find(([re]) => re.test(g.perkara || "")); if (p) g.tarikh = p[1](); });
  }
  function qtEditorKaedah(e, kunci, dis, ta) {
    const gm = (e.garisMasa || []).map((g, i) => '<div class="qt-gm"><input data-g="perkara" value="' + esc(g.perkara) + '" placeholder="Perkara"' + dis + ' aria-label="Perkara"><input data-g="tarikh" value="' + esc(g.tarikh) + '" placeholder="Tarikh / julat"' + dis + ' aria-label="Tarikh">' +
      '<span class="qt-kal-akhir">' + qtPlButang(e, "gm", i, g.perkara, g.tarikh) + (kunci ? "" : '<button type="button" class="icon-btn" data-action="qt-gm-buang" data-i="' + i + '" aria-label="Buang baris">✕</button>') + "</span></div>").join("");
    const g = QT_GAYA[e.jenis] || {};
    const acara = (e.acara || []).map((a, i) => '<div class="qt-acara"><input data-a="tajuk" value="' + esc(a.tajuk) + '" placeholder="Contoh: Sesi Libat Urus Pertama"' + dis + ' aria-label="Nama sesi">' +
      tarikhHtml('data-a="tarikh"', a.tarikh || "", dis) + '<input data-a="masa" value="' + esc(a.masa) + '" placeholder="Masa, cth 2.00 petang"' + dis + ' aria-label="Masa">' +
      '<input data-a="tempat" value="' + esc(a.tempat) + '" placeholder="Tempat"' + dis + ' aria-label="Tempat">' + (kunci ? "" : '<button type="button" class="icon-btn" data-action="qt-acara-buang" data-i="' + i + '" aria-label="Buang sesi">✕</button>') + "</div>").join("");
    return (g.garisMasa ? '<h3 class="sub-head" style="margin-top:16px">Garis Masa / Tarikh Penting</h3>' +
      (kunci || e.jenis === "LAIN_LAIN" ? "" : '<div class="qt-gm-kira"><label class="field"><span>Tarikh pemasangan signboard</span>' + tarikhHtml('data-gm-pasang', e._tarikhPasang || "", "") + "</label>" + btn("Kira semua tarikh", "qt-gm-kira", "small") + '<span class="small muted">Dikira mengikut contoh quotation. Boleh diubah selepas itu.</span></div>') +
      '<div class="qt-gm-senarai">' + gm + "</div>" + (kunci ? "" : btn("+ Baris tarikh", "qt-gm-tambah", "small")) : "") +
      (g.acara ? '<h3 class="sub-head" style="margin-top:16px">Tarikh Acara (Sesi)</h3><p class="small muted">Hari dikira automatik daripada tarikh semasa cetak.</p><div class="qt-acara-senarai">' + acara + "</div>" + (kunci ? "" : btn("+ Sesi", "qt-acara-tambah", "small")) : "") +
      '<h3 class="sub-head" style="margin-top:16px">' + (g.kerja ? "Kerja-kerja, " : "") + "Terma" + (g.nota ? " dan Nota" : "") + '</h3><div class="form-grid">' +
      (g.kerja ? ta("kerja", e.jenis === "KAEDAH_3A" ? "Antara kerja-kerja yang dijalankan" : "Kerja-kerja yang dijalankan turut merangkumi", e.kerja, 5) : "") +
      ta("syarat", e.jenis === "KAEDAH_3A" ? "Terma (a, b…)" : e.jenis === "SLU_PEMBANTAH" ? "Terma dan Syarat" : "Terma & Syarat", e.syarat, 5) + (g.nota ? ta("nota", "Nota", e.nota, 3) : "") + "</div>";
  }

  /* ---------- Cetakan SLU dengan Pembantah (gaya Comstra) ---------- */
  function qtHtmlLU(q, c, j, ttImg) {
    const rm = (sen) => qtRM(sen);
    const hari = (d) => (d ? DAYS[new Date(d + "T00:00:00Z").getUTCDay()] : "");
    const tPanjang = (d) => (d ? d.slice(8, 10) + " " + MONTHS_FULL[+d.slice(5, 7) - 1] + " " + d.slice(0, 4) : "");
    let n = 0;
    const baris = q.bahagian.map((b) => (b.tajuk ? '<tr><td></td><td class="lu-tajuk"><b><u>' + qtNl(b.tajuk) + "</u></b></td><td></td><td></td><td></td></tr>" : "") +
      b.item.map((i) => '<tr><td></td><td><div class="q3-baris"><span>' + ++n + '.</span><span>' + qtNl(i.perkara) + (i.keterangan ? '<div class="lu-ket">' + qtNl(i.keterangan) + "</div>" : "") + "</span></div></td>" +
        '<td class="c"><b>' + (i.kuantiti && i.kuantiti !== "1" ? esc(i.kuantiti) + (i.unit ? " " + esc(i.unit) : "") : "") + '</b></td><td class="r"><b>' + (i.kuantiti && i.kuantiti !== "1" ? rm(i.harga_sen).replace(/\.00$/, "") : "") + '</b></td><td class="r"><b>' + rm(i.jumlah_sen).replace(/\.00$/, "") + "</b></td></tr>").join("")).join("");
    const untung = j.untung_sen ? '<tr><td></td><td></td><td></td><td></td><td class="r lu-kotak"><b>' + rm(j.kasar_sen) + "</b></td></tr>" +
      '<tr><td></td><td><div class="q3-baris"><span>' + ++n + ".</span><span>" + esc(q.untungPeratus) + ' % dari nilai harga besar sebagai profit syarikat.</span></div></td><td></td><td></td><td class="r lu-kotak"><b>' + rm(j.untung_sen) + "</b></td></tr>" : "";
    const acara = (q.acara || []).map((a) => '<tr><td></td><td><div class="q3-baris"><span>' + ++n + ".</span><span>Tarikh Acara Yang Telah Ditetapkan Untuk " + esc(a.tajuk || "Sesi Libat Urus") + " Iaitu Pada" +
      '<table class="lu-acara"><tr><td>TARIKH:</td><td>' + esc(tPanjang(a.tarikh) || "—") + "</td></tr><tr><td>HARI:</td><td>" + esc(hari(a.tarikh) || "—") + "</td></tr>" + (a.masa ? "<tr><td>MASA:</td><td>" + esc(a.masa) + "</td></tr>" : "") +
      (a.tempat ? "<tr><td>TEMPAT:</td><td>" + qtNl(a.tempat) + "</td></tr>" : "") + "</table></span></div></td><td></td><td></td><td></td></tr>").join("");
    const syarat = q.syarat ? '<tr><td></td><td><div class="q3-baris"><span>' + ++n + ".</span><span><b>Terma Dan Syarat:</b><br>" + qtNl(q.syarat) + "</span></div></td><td></td><td></td><td></td></tr>" : "";
    const pengenalan = '<tr><td></td><td>Berikut Adalah Perkara – Perkara Untuk Disertakan Berkaitan Dengan <b>“Sesi Libat Urus”.</b><br>Sesi Ini Adalah Seperti Berikut:<br><br><b>Tajuk Projek:</b><br><br>' + qtTajukProjek(q.pengenalan) +
      (q.untuk ? "<br><b>Untuk:</b><br><br>" + qtTebal(q.untuk) : "") + (q.rujukanDbkl ? "<br><br><b>NO RUJUKAN DBKL: <mark>" + esc(q.rujukanDbkl) + "</mark></b>" : "") + "</td><td></td><td></td><td></td></tr>";
    return '<div class="quo">' +
      '<div class="quo-kepala"><div><div class="quo-nama">' + esc(c.nama) + " <small>" + esc(c.noDaftar) + '</small></div><div class="quo-hq"><b>HEAD OFFICE:</b><br>' + c.alamat.map(esc).join("<br>") + "</div></div></div>" +
      '<div class="q3-kontak"><div class="quo-contact"><b>CONTACT:</b><br>Tel: ' + esc(c.tel) + "<br>Email: " + c.emel.map(esc).join("<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + "</div>" +
        '<table class="quo-kotak q3-kotak"><tr><th colspan="2">' + qtKotakTajuk("QUOTATION") + '</th></tr><tr><td>Tarikh</td><td>' + esc(qtTarikhDot(qtKotakTarikh(q))) + "</td></tr><tr><td>No.Quo. Invoice</td><td>" + esc(q.no_quo) + "</td></tr><tr><td>No. Ruj. Syarikat</td><td>" + esc(q.no_ruj) + "</td></tr></table></div>" +
      '<table class="quo-pihak q3-pihak"><tr><th>Kepada</th><th>Hantar kepada</th><th>No. Akaun Syarikat</th></tr><tr><td>' + qtTebal(q.pelanggan.nama) + "<br>" + qtTebal(q.pelanggan.alamat) + "</td><td>" + qtKaya(q.pelanggan.hantarKepada) + '</td><td class="c"><b>' + esc(c.bank) + "<br>" + esc(c.namaAkaun) + "</b></td></tr></table>" +
      '<table class="quo-item q3-item"><thead><tr><th>Item</th><th>Perkara</th><th>Kuantiti</th><th>Harga/ Unit</th><th>Jumlah</th></tr></thead><tbody>' + pengenalan + baris + untung + acara + syarat + '</tbody><tfoot class="quo-tutup"><tr><td colspan="5"></td></tr></tfoot></table>' +
      '<table class="quo-ringkas q3-ringkas"><tr><td>POTONGAN HARGA</td><td>CUKAI</td><td>LAIN-LAIN PERKARA</td><td>JUMLAH</td><td class="r"><b>RM<br>' + rm(j.jumlah_sen) + "</b></td></tr>" +
        "<tr><td><b>" + (j.potongan_sen ? "RM " + rm(j.potongan_sen) : "NIL") + "</b></td><td>" + (j.cukai_sen ? "RM " + rm(j.cukai_sen) : "") + '</td><td class="q3-besar" colspan="2"><b>JUMLAH BESAR</b></td><td class="r q3-besar"><b>RM<br>' + rm(j.besar_sen) + "</b></td></tr></table>" +
      '<div class="q3-akhir">Sekian, terima kasih.<br>Hubungi Sri Cheras Enterprise untuk perkhidmatan terbaik<br>' + ttImg + "<b>(" + esc(c.penandatangan) + ")</b><br><b>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;" + esc(c.jawatan) + "</b>" + (QT_INV ? "" : "<br><br><br>Nota:<br><br>" +
        "Saya ………………………………………… mewakili <b>" + esc(qtTanpaFormat(q.pelanggan.nama)) + "</b> bersetuju untuk membenarkan pihak <b>SRI CHERAS ENTERPRISE</b> sebagai perunding / kontraktor dalam perkara berkaitan dengan <b>LIBAT URUS.</b>" +
        "<br><br>NAMA:<br><br>JAWATAN:<br><br>SIGN:<br><br>COP SYARIKAT:<br><br>TARIKH:") + "</div>" +
      (q.status !== "MUKTAMAD" ? '<p class="slip-draf">DRAF: belum dimuktamadkan (tiada tandatangan)</p>' : "") + "</div>";
  }

  /* ---------- Cetakan Communication Strategy (09/12/2026: dibina semula ikut dokumen Triterra 04.11.2026) ----------
   * Bahagian = I, II, III…; item = a, b, c… (tidak ditambah jika pengguna sudah menaip nombornya sendiri). */
  function qtHtmlComstra(q, c, j, ttImg) {
    const rm = (sen) => qtRM(sen).replace(/\.00$/, ""), t = q.terma || {}, kosong = "<td></td><td></td><td></td></tr>";
    const adaNo = (s) => /^\s*([a-z]|[ivx]{1,5}|\d{1,2})[.)]\s/i.test(s || "");
    const barisNo = (no, isi, cls) => '<div class="q3-baris ' + (cls || "") + '"><b>' + no + "</b><div>" + isi + "</div></div>";
    const tajuk = (s) => (s && s === s.toUpperCase() ? "<mark><b>" + qtNl(s) + "</b></mark>" : "<b>" + qtNl(s) + "</b>");
    let r = 0;
    const rom = () => (QT_ROMAN[r++] || String(r)).toUpperCase() + ".";
    const baris = q.bahagian.map((b) => {
      const no = adaNo(b.tajuk) ? "" : rom(), huruf = b.item.length > 1 && !b.item.some((i) => adaNo(i.perkara));
      const kepala = b.tajuk ? '<tr class="cs-tajuk"><td></td><td>' + (no ? barisNo(no, tajuk(b.tajuk)) : tajuk(b.tajuk)) + "</td>" + kosong : "";
      return kepala + b.item.map((i, n) => {
        const isi = "<b>" + qtNl(i.perkara) + "</b>" + (i.keterangan ? "<div>" + qtNl(i.keterangan) + "</div>" : "");
        return "<tr><td></td><td>" + barisNo(b.tajuk ? (huruf && n < 26 ? "abcdefghijklmnopqrstuvwxyz"[n] + "." : "") : n ? "" : no, isi, b.tajuk ? "cs-sub" : "") + '</td><td class="c">' + esc(i.kuantiti) + (i.unit ? " " + esc(i.unit) : "") + '</td><td class="c"><b>' + rm(i.harga_sen) + '</b></td><td class="c"><b>' + rm(i.jumlah_sen) + "</b></td></tr>";
      }).join("");
    }).join("");
    const kos = String(q.untungKeterangan || "").split("\n").map((s) => s.trim()).filter(Boolean), kosNo = kos.slice(1).some(adaNo);
    const pct = esc(q.untungPeratus) + " % dari nilai harga besar sebagai profit syarikat.";
    const pentadbiran = kos.length || j.untung_sen ? '<tr class="cs-tajuk"><td></td><td>' + barisNo(rom(), "<b>" + esc(kos[0] || "Kos Pentadbiran") + "</b>" + kos.slice(1).map((s, n) => barisNo(kosNo ? "" : n + 1 + ".", "<b>" + esc(s) + "</b>")).join("")) + "</td>" + kosong : "";
    const untung = j.untung_sen ? '<tr><td></td><td></td><td></td><td></td><td class="c lu-kotak"><b>' + qtRM(j.kasar_sen) + "</b></td></tr>" +
      "<tr><td></td><td>" + barisNo(kosNo ? "" : Math.max(kos.length, 1) + ".", "<b>" + pct + "</b>", "cs-sub") + '</td><td></td><td></td><td class="c lu-kotak"><b>' + qtRM(j.untung_sen) + "</b></td></tr>" : "";
    const d = t.tarikhAcara, hari = d ? DAYS[new Date(d + "T00:00:00Z").getUTCDay()].toUpperCase() : "", tarikh = d ? +d.slice(8, 10) + " " + MONTHS_FULL[+d.slice(5, 7) - 1].toUpperCase() + " " + d.slice(0, 4) : "";
    const syarat = [esc(t.bayaranPeratus || "100") + " %<br><mark>RM " + qtRM(j.besar_sen) + "</mark>"];
    if (t.tempohHari) syarat.push("Jangkamasa tempoh kerja dalam " + esc(t.tempohHari) + " hari bekerja.");
    if (d) syarat.push('Tarikh Acara Yang Telah Ditetapkan iaitu pada<table class="lu-acara"><tr><td>TARIKH:</td><td>' + esc(tarikh) + "</td></tr><tr><td>HARI:</td><td>" + esc(hari) + "</td></tr>" + (t.masa ? "<tr><td>MASA:</td><td>" + esc(t.masa) + "</td></tr>" : "") + (t.tempat ? "<tr><td>TEMPAT:</td><td>" + qtNl(t.tempat) + "</td></tr>" : "") + "</table>");
    const terma = '<tr class="cs-tajuk"><td></td><td class="cs-terma"><mark><b>Terma Dan Syarat :</b></mark><br><b>Bayaran adalah seperti berikut ;</b>' + syarat.map((s, n) => barisNo(n + 1 + ".", "<b>" + s + "</b>")).join("") + (t.lain ? "<b>" + qtNl(t.lain) + "</b>" : "") + "</td>" + kosong;
    // Ikut dokumen asal: ayat pembuka biasa, tajuk projek tebal. Jika pengguna menanda sendiri bahagian tebal, ikut tandaan itu.
    const p = String(q.pengenalan || ""), pisah = /\n\s*\n/.exec(p), pembuka = /^\s*berikut adalah/i.test(p);
    const tajukProjek = /\[b\]/.test(p) ? (pembuka ? qtKaya(p) : qtTajukProjek(p)) : !pembuka ? qtTajukProjek(p) : pisah ? qtKaya(p.slice(0, pisah.index)) + "<br><br>" + qtTajukProjek(p.slice(pisah.index + pisah[0].length)) : qtKaya(p);
    const pengenalan = "<tr><td></td><td>" + tajukProjek + (q.untuk ? "<br><br><b>UNTUK:</b><br>" + qtTebal(q.untuk) : "") + (q.rujukanDbkl ? "<br><b>NO RUJUKAN DBKL : " + esc(q.rujukanDbkl) + "</b>" : "") + "</td>" + kosong;
    return '<div class="quo quo-cs">' +
      '<div class="quo-kepala"><div><div class="quo-nama">' + esc(c.nama) + " <small>" + esc(c.noDaftar) + '</small></div><div class="quo-hq"><b>HEAD OFFICE:</b><br>' + c.alamat.map(esc).join("<br>") + "</div></div></div>" +
      '<div class="q3-kontak"><div class="quo-contact"><b>CONTACT:</b><br>Tel: ' + esc(c.tel).replace(/\d[\d-]{7,}\d/g, "<b>$&</b>") + "<br>Email: " + c.emel.map((x) => '<span class="cs-emel">' + esc(x) + "</span>").join("<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + "</div>" +
        '<table class="quo-kotak q3-kotak"><tr><th colspan="2">' + qtKotakTajuk("QUOTATION") + '</th></tr><tr><td>Tarikh</td><td>' + esc(qtTarikhDot(qtKotakTarikh(q))) + "</td></tr><tr><td>No.Quo. Invoice</td><td>" + esc(q.no_quo) + "</td></tr><tr><td>No. Ruj. Syarikat</td><td>" + esc(q.no_ruj) + "</td></tr></table></div>" +
      '<table class="quo-pihak q3-pihak"><tr><th>Kepada</th><th>Hantar kepada</th><th>No. Akaun Syarikat</th></tr><tr><td>' + qtTebal(q.pelanggan.nama) + "<br>" + qtTebal(q.pelanggan.alamat) + "</td><td>" + qtKaya(q.pelanggan.hantarKepada) + '</td><td class="c"><b>' + esc(c.bank) + "<br>" + esc(c.namaAkaun) + "</b></td></tr></table>" +
      '<table class="quo-item q3-item"><thead><tr><th>Item</th><th>Perkara</th><th>Kuantiti</th><th>Harga/ Unit</th><th>Jumlah</th></tr></thead><tbody>' + pengenalan + baris + pentadbiran + untung + terma + '</tbody><tfoot class="quo-tutup"><tr><td colspan="5"></td></tr></tfoot></table>' +
      '<table class="quo-ringkas q3-ringkas"><tr><td>POTONGAN HARGA</td><td>CUKAI</td><td>LAIN-LAIN PERKARA</td><td>JUMLAH</td><td><b>RM ' + qtRM(j.jumlah_sen) + "</b></td></tr>" +
        "<tr><td><b>" + (j.potongan_sen ? "RM " + qtRM(j.potongan_sen) : "NIL") + "</b></td><td>" + (j.cukai_sen ? "RM " + qtRM(j.cukai_sen) : "") + "</td>" + (j.lain_sen ? "<td>RM " + qtRM(j.lain_sen) + '</td><td class="q3-besar">' : '<td class="q3-besar" colspan="2">') + '<b>JUMLAH BESAR</b></td><td class="q3-besar"><b>RM ' + qtRM(j.besar_sen) + "</b></td></tr></table>" +
      '<div class="q3-akhir">Sekian, terima kasih.<br>Hubungi Sri Cheras Enterprise untuk perkhidmatan terbaik<br>' + ttImg + "<b>(" + esc(c.penandatangan) + ")</b><br><b>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;" + esc(c.jawatan) + "</b>" + (QT_INV ? "" : "<br><br>Nota:<br><br>" +
        "Saya ………………………………………… mewakili <b>" + esc(qtTanpaFormat(q.pelanggan.nama)) + "</b> bersetuju untuk membenarkan pihak <b>SRI CHERAS ENTERPRISE</b> sebagai perunding / kontraktor dalam perkara berkaitan dengan <b>" + (q.jenis === "COMSTRA" ? "COMMUNICATION STRATEGY" : esc(q.jenis)) + ".</b>" +
        "<br><br>NAMA:<br><br>JAWATAN:<br><br>SIGN:<br><br>COP SYARIKAT:<br><br>TARIKH:") + "</div>" +
      (q.status !== "MUKTAMAD" ? '<p class="slip-draf">DRAF: belum dimuktamadkan (tiada tandatangan)</p>' : "") + "</div>";
  }

  /* ---------- Communication Strategy format baharu (18/12/2026, ikut dua PDF contoh pemilik) ----------
   * Susunan tarikh dalam kalendar-quo.js. Cetakan dibahagi kepada halaman A4 sebenar di sini (kepala surat + nombor halaman). */
  const QT_SIAPA = [["SCE", "Tindakan SCE"], ["PEMAJU", "Tindakan pemaju"], ["MAJLIS", "Majlis Sesi Penerangan"]];
  /** Ayat lalai yang bergantung pada isi quotation: makanan (N/A atau tidak) dan peratus Opsyen B. Ayat yang diubah sendiri tidak disentuh. */
  function qtKalTeks(e, s) {
    const makan = e.bahagian.some((b) => b.item.some((i) => /makanan/i.test(i.perkara) && !QT_NA.test(i.harga) && qtSen(i.harga) > 0)), p = Number((e.terma || {}).bayaranPeratus) || 80;
    if (/^Bayaran dewan(, makanan)? dan surat khabar$/.test(s)) return makan ? "Bayaran dewan, makanan dan surat khabar" : "Bayaran dewan dan surat khabar";
    if (/^Bayaran kepada SCE \(100% atau \d+%\)$/.test(s)) return "Bayaran kepada SCE (100% atau " + p + "%)";
    if (/^Bayaran kepada SCE \(baki \d+%, Opsyen B\)$/.test(s)) return "Bayaran kepada SCE (baki " + (100 - p) + "%, Opsyen B)";
    return s;
  }
  const qtKalJana = (majlis) => window.SCE_KAL.susun(majlis).map((k) => ({ siapa: k.siapa, perkara: qtKalTeks(QT.edit, k.perkara), tarikh: k.tarikh }));
  const qtKalDiubah = (e, majlis) => (e.kalendar || []).length > 0 && JSON.stringify((e.kalendar || []).map((k) => [k.siapa, k.perkara, k.tarikh])) !== JSON.stringify(qtKalJana(majlis).map((k) => [k.siapa, k.perkara, k.tarikh]));
  function qtKalSusun(majlis) { QT.edit.kalendar = qtKalJana(majlis); QT.edit._majlis = majlis; qtKalLukis(); }
  function qtKalBaca(el, e) {
    if (!el.querySelector("#qt-kal")) return;
    e.kalendar = [...el.querySelectorAll(".qt-kal")].map((r) => {
      const p = r.querySelector("[data-k=perkara]"), t = qtKalTeks(e, p.value.trim());
      if (p !== document.activeElement && p.value !== t) p.value = t;
      return { siapa: r.querySelector("[data-k=siapa]").value, perkara: t, tarikh: nilaiTarikh(r.querySelector("[data-tarikh]")) };
    });
  }
  function qtKalBaris(e, dis) {
    return (e.kalendar || []).map((k, i) => '<div class="qt-kal s-' + esc(k.siapa) + '"><select data-k="siapa" aria-label="Tindakan oleh"' + dis + ">" + QT_SIAPA.map(([v, t]) => '<option value="' + v + '"' + (v === k.siapa ? " selected" : "") + ">" + t + "</option>").join("") + '</select><input data-k="perkara" maxlength="160" value="' + esc(k.perkara) + '" placeholder="Gerak kerja" aria-label="Gerak kerja"' + dis + ">" +
      tarikhHtml('data-k="tarikh" aria-label="Tarikh gerak kerja"', k.tarikh, dis) + '<span class="qt-kal-hari small" data-hari></span><span class="qt-kal-akhir">' + qtPlButang(e, "kal", i, k.perkara, k.tarikh) + (dis ? "" : '<button type="button" class="icon-btn" data-action="qt-kal-buang" data-i="' + i + '" aria-label="Buang gerak kerja">✕</button>') + "</span></div>").join("") || '<p class="small muted">Isi tarikh majlis. Calendar akan disusun secara automatik.</p>';
  }
  function qtKalLukis() { const x = document.getElementById("qt-kal"); if (x) { x.innerHTML = qtKalBaris(QT.edit, ""); qtKalAmaran(document.getElementById("quo-editor")); } }
  /** Nama hari di sebelah setiap tarikh, dan amaran jika majlis terlalu dekat. */
  function qtKalAmaran(el) {
    const K = window.SCE_KAL, e = QT.edit;
    el.querySelectorAll(".qt-kal").forEach((r) => {
      const t = nilaiTarikh(r.querySelector("[data-tarikh]")), h = r.querySelector("[data-hari]"), c = t && K.cuti(t);
      r.className = "qt-kal s-" + r.querySelector("[data-k=siapa]").value;
      h.textContent = t ? DAYS[K.hari(t)] + (c ? " · " + c : "") : "Tiada tarikh"; h.classList.toggle("cuti", !t || !K.bekerja(t));
    });
    const a = el.querySelector("[data-kal-amaran]"); if (!a) return;
    const t = (e.terma || {}).tarikhAcara, lepas = (e.kalendar || []).filter((k) => k.tarikh && k.tarikh < TODAY).length, m = [];
    if (e.status !== "MUKTAMAD" && t && t < TODAY) m.push("Tarikh majlis sudah lepas.");
    else if (e.status !== "MUKTAMAD" && t && lepas) m.push("Majlis terlalu dekat: " + lepas + " gerak kerja jatuh sebelum hari ini. Ubah tarikhnya atau pilih tarikh majlis yang lebih lewat.");
    const th = [...new Set((e.kalendar || []).map((k) => k.tarikh).filter(Boolean).map((x) => x.slice(0, 4)))].filter((x) => !K.adaSenarai(x + "-01-01"));
    if (th.length) m.push("Cuti umum " + th.join(", ") + " yang berubah setiap tahun belum ada dalam sistem. Semak sendiri.");
    a.textContent = m.join(" "); a.hidden = !m.length;
  }
  /** Tarikh majlis berubah: susun semula. Jika pengguna sudah mengubah calendar sendiri, tanya dahulu. */
  function qtKalIkutMajlis() {
    const e = QT.edit; if (!e || !qtCs2(e) || e.status === "MUKTAMAD") return;
    const t = (e.terma || {}).tarikhAcara || "", lama = e._majlis || "";
    if (!t || t === lama || !window.SCE_KAL.sah(t)) return;
    e._majlis = t;
    if (qtKalDiubah(e, lama) && !window.confirm("Calendar ini telah diubah sendiri. Susun semula semua tarikh ikut tarikh majlis baharu?")) return;
    qtKalSusun(t);
  }
  ["input", "change"].forEach((jenis) => document.addEventListener(jenis, (ev) => { if (QT.edit && ev.target.matches && ev.target.matches('#quo-editor [data-q="terma.tarikhAcara"]')) { qtBaca(); qtKalIkutMajlis(); } }));
  document.addEventListener("change", (ev) => { if (QT.edit && ev.target.matches && ev.target.matches("#quo-editor .qt-kal select")) qtKemasJumlah(); });

  function qtEditorCs2(e, kunci, dis, h) {
    const t = e.terma || {};
    setTimeout(() => { const el = document.getElementById("quo-editor"); if (el && QT.edit === e && el.querySelector("#qt-kal")) qtKalAmaran(el); }, 0);
    return '<h3 class="sub-head" style="margin-top:16px">Majlis Sesi Penerangan</h3><div class="form-grid">' + h.tq("terma.tarikhAcara", "Tarikh majlis", t.tarikhAcara) + h.inp("terma.masa", "Masa", t.masa) + h.ta("terma.tempat", "Tempat majlis", t.tempat, 3) + "</div>" +
      '<h3 class="sub-head" style="margin-top:16px">Calendar Gerak Kerja</h3><p class="small muted">Disusun automatik daripada tarikh majlis, mengelak hujung minggu dan cuti umum Kuala Lumpur. Setiap baris boleh diubah.</p>' +
      '<p class="small qt-kal-amaran" data-kal-amaran role="status" hidden></p><div id="qt-kal">' + qtKalBaris(e, dis) + "</div>" +
      (kunci ? "" : '<div class="qt-kal-butang">' + btn("+ Gerak kerja", "qt-kal-tambah", "small") + btn("Susun semula ikut tarikh majlis", "qt-kal-susun", "small") + "</div>") +
      '<h3 class="sub-head" style="margin-top:16px">Terma dan Syarat</h3><div class="form-grid">' + h.inp("terma.bayaranPeratus", "Opsyen B: bayaran pertama (%)", t.bayaranPeratus, ' inputmode="numeric" maxlength="2"') +
      h.kaya("syarat", "Terma (satu baris = satu terma)", e.syarat) + '<p class="field full small muted">Jadual Opsyen A dan B serta akaun bank dicetak secara automatik selepas baris “Pilihan terma bayaran”.</p></div>';
  }

  /** Halaman calendar: maksimum dua bulan satu halaman. */
  function qtCs2Kalendar(q) {
    const s = (q.kalendar || []).filter((k) => k.tarikh && k.perkara); if (!s.length || !(q.terma || {}).tarikhAcara) return [];
    const b = window.SCE_KAL.bulan(s), kump = []; for (let i = 0; i < b.length; i += 2) kump.push(b.slice(i, i + 2));
    const petunjuk = '<div class="qb-petunjuk">' + QT_SIAPA.map(([k, t]) => '<span><i class="s-' + k + '"></i>– ' + t + "</span>").join("") + "</div>";
    return kump.map((g) => {
      const brs = g.reduce((n, m) => n + m.minggu.length, 0), tinggi = Math.min(21, (226 - g.length * 17) / brs).toFixed(2);
      return petunjuk + g.map((m) => '<div class="qb-bulan">' + MONTHS_FULL[+m.bulan.slice(5) - 1].toUpperCase() + " " + m.bulan.slice(0, 4) + '</div><table class="qb-kal"><thead><tr>' + DAYS.map((d) => "<th>" + d.toUpperCase() + "</th>").join("") + "</tr></thead><tbody>" +
        m.minggu.map((w) => "<tr>" + w.map((iso) => {
          const kerja = iso ? s.filter((k) => k.tarikh === iso) : [];
          return '<td class="' + (kerja.length ? "s-" + (kerja.find((k) => k.siapa === "MAJLIS") || kerja[0]).siapa : "") + '"><div class="qb-sel" style="height:' + tinggi + 'mm"><b>' + (iso ? +iso.slice(8) : "") + "</b>" + (kerja.length ? "<span>" + kerja.map((k) => esc(k.perkara)).join("<hr>") + "</span>" : "") + "</div></td>";
        }).join("") + "</tr>").join("") + "</tbody></table>").join("");
    });
  }

  function qtHtmlCs2(q, c, j, ttImg) {
    const rm = qtRM, t = q.terma || {}, K = window.SCE_KAL;
    const nama = qtTanpaFormat(q.pelanggan.nama).replace(/^\s*TETUAN\s*:?\s*/i, "").trim(), tetuan = "TETUAN " + nama.toUpperCase();
    const huruf = (n) => (n >= 26 ? "abcdefghijklmnopqrstuvwxyz"[Math.floor(n / 26) - 1] : "") + "abcdefghijklmnopqrstuvwxyz"[n % 26] + ".";
    const tr = (cls, no, isi, k, h, jum) => '<tr class="' + cls + '"><td class="c">' + no + "</td><td>" + isi + '</td><td class="c">' + (k || "") + '</td><td class="r">' + (h || "") + '</td><td class="r">' + (jum || "") + "</td></tr>";
    const sub = (no, isi) => '<div class="qb-sub"><span>' + no + "</span><div>" + isi + "</div></div>";
    const angka = (i) => { const ls = /^\s*ls\s*$/i.test(i.kuantiti || ""), kosong = !String(i.kuantiti || "").trim() && !i.harga_sen; return [ls ? "LS" : esc(i.kuantiti || "") + (i.unit ? " " + esc(i.unit) : ""), i.na || kosong || ls ? "" : rm(i.harga_sen), i.na ? "N/A" : kosong ? "" : rm(i.jumlah_sen)]; };
    // Setiap unit = baris yang mesti kekal bersama (tajuk bahagian + item pertama)
    const unit = []; let no = 0;
    q.bahagian.forEach((b) => {
      no++;
      const tebal = /PENDUDUK/i.test(b.tajuk || "");
      const brs = b.item.map((i, n) => {
        const isi = !b.tajuk ? qtNl(i.perkara) + (i.keterangan ? "<br>" + qtKaya(i.keterangan) : "") : sub((tebal ? "<b>" : "") + huruf(n) + (tebal ? "</b>" : ""), (tebal ? "<b>" + qtNl(i.perkara) + "</b>" : qtNl(i.perkara)) + (i.keterangan ? '<div class="qb-ket">' + qtKaya(i.keterangan) + "</div>" : ""));
        return tr((!b.tajuk && !n ? "mula" : "") + (tebal ? " jarak" : "") + (n === b.item.length - 1 ? " akhir" : ""), !b.tajuk && !n ? no : "", isi, ...angka(i));
      });
      if (b.tajuk) brs[0] = tr("mula kepala", no, qtNl(b.tajuk) + (b.keterangan ? '<div class="qb-rata">' + qtNl(b.keterangan) + "</div>" : "")) + (brs[0] || "");
      unit.push(...brs);
    });
    const kos = String(q.untungKeterangan || "").split("\n").map((s) => s.trim()).filter(Boolean);
    unit.push('<tr class="mula akhir qb-awal"><td colspan="2" class="r"><b>JUMLAH AWAL</b></td><td></td><td></td><td class="r"><b>' + rm(j.kasar_sen) + "</b></td></tr>");
    if (kos.length || j.untung_sen) {
      const isi = kos.slice(1).concat(j.untung_sen ? ["Profit syarikat sebanyak " + q.untungPeratus + "% dari nilai jumlah awal"] : []);
      unit.push('<tr class="mula akhir"><td class="c">' + ++no + "</td><td>" + esc(kos[0] || "KOS PENTADBIRAN") + isi.map((s, n) => sub(huruf(n), esc(s))).join("") + '</td><td></td><td></td><td class="r bawah"><b>' + (j.untung_sen ? rm(j.untung_sen) : "") + "</b></td></tr>");
    }
    const d = t.tarikhAcara, info = [["Tarikh", d ? isoKeHbt(d) : "Akan dimaklumkan"], ["Hari", d ? DAYS[K.hari(d)] : ""], ["Masa", t.masa], ["Tempat", t.tempat]].filter((x) => x[1]);
    unit.push(tr("mula akhir", ++no, "TETAPAN MASA, TARIKH & LOKASI" + '<table class="qb-info">' + info.map((x) => "<tr><td>" + x[0] + "</td><td>:</td><td>" + qtNl(x[1]) + "</td></tr>").join("") + "</table>"));

    /* Pembahagi halaman: ukur dalam bekas A4 tersembunyi */
    const bekas = document.createElement("div"); bekas.className = "qb qb-ukur"; bekas.setAttribute("data-no-tr", ""); document.body.appendChild(bekas);
    let isi, badan;
    const hal = () => { const h = document.createElement("section"); h.className = "qb-hal"; h.innerHTML = '<img class="qb-kop" src="assets/img/kepala-surat.png" alt="Sri Cheras Enterprise"><div class="qb-isi"></div><div class="qb-no"></div>'; bekas.appendChild(h); isi = h.querySelector(".qb-isi"); badan = null; };
    const lebih = () => isi.scrollHeight > isi.clientHeight + 1;
    const blok = (html) => {
      badan = null;
      const x = document.createElement("div"); x.innerHTML = html; isi.appendChild(x);
      if (lebih() && isi.children.length > 1) { x.remove(); hal(); isi.appendChild(x); }
    };
    const jadual = () => { isi.insertAdjacentHTML("beforeend", '<table class="qb-item"><thead><tr><th>ITEM</th><th>PERKARA</th><th>KUANTITI</th><th>HARGA/UNIT<br>(RM)</th><th>JUMLAH<br>(RM)</th></tr></thead><tbody></tbody></table>'); badan = isi.lastElementChild.tBodies[0]; };
    const baris = (html) => {
      if (!badan) jadual();
      const n = badan.rows.length; badan.insertAdjacentHTML("beforeend", html);
      if (!lebih() || (!n && isi.children.length === 1)) return;
      while (badan.rows.length > n) badan.deleteRow(n);
      if (!n) badan.parentNode.remove();
      hal(); jadual(); badan.insertAdjacentHTML("beforeend", html);
    };
    try {
      hal();
      blok('<div class="qb-atas"><table class="qb-pihak"><tr><th>TETUAN</th></tr><tr><td>' + esc(nama) + "</td></tr><tr><th>ALAMAT</th></tr><tr><td>" + qtKaya(q.pelanggan.alamat) + '</td></tr></table><table class="qb-quo"><tr><th colspan="2">' + qtKotakTajuk("QUOTATION") + '</th></tr>' +
        [["Tarikh", isoKeHbt(qtKotakTarikh(q))], ["Perkara", "Communication Strategy"], ["No. Quo. / Inv.", q.no_quo], ["No. Ruj. SCE", q.no_ruj]].map((x) => "<tr><td><b>" + x[0] + "</b></td><td>" + esc(x[1] || "") + "</td></tr>").join("") + "</table></div>");
      blok('<div class="qb-projek"><u><b>TAJUK PROJEK:</b></u><br>' + qtTajukProjek(q.pengenalan) + (q.untuk ? "<br><b>UNTUK:</b><br>" + qtTebal(q.untuk) : "") + (q.rujukanDbkl ? "<br><b>NO RUJUKAN DBKL: " + esc(q.rujukanDbkl) + "</b>" : "") + "</div>");
      unit.forEach(baris);
      const ada = (v) => (v ? rm(v) : "N/A");
      blok('<table class="qb-ringkas"><tr><td>POTONGAN HARGA</td><td>' + esc(qtCukaiNama(q).toUpperCase()) + '</td><td class="r">LAIN-LAIN PERKARA</td><td class="r">' + ada(j.lain_sen) + "</td></tr><tr><td>" + ada(j.potongan_sen) + "</td><td>" + ada(j.cukai_sen) + '</td><td class="r k"><b>JUMLAH BESAR</b></td><td class="r k"><b>' + rm(j.besar_sen) + "</b></td></tr></table>");
      blok('<div class="qb-tutup">Sekian, terima kasih.<br>Hubungi Sri Cheras Enterprise untuk perkhidmatan terbaik.' + ttImg + (q.status !== "MUKTAMAD" ? '<div class="qb-draf">DRAF: belum dimuktamadkan (tiada tandatangan)</div>' : "") + "<b>" + esc(c.penandatangan) + "<br>" + esc(c.jawatan) + "</b></div>");
      qtCs2Kalendar(q).forEach((h) => { hal(); blok(h); });

      hal();
      const p = Number(t.bayaranPeratus) || 80, satu = Math.round(j.besar_sen * p / 100), T = (s) => '<div class="qb-terma"><span>•</span><div>' + s + "</div></div>";
      const opsyen = (tajuk, brs, jum) => '<div class="qb-opsyen"><div>[&nbsp;&nbsp;&nbsp;] ' + tajuk + "</div><table><tr><th>Kadar</th><th>Butiran Pembayaran</th><th>Jumlah</th></tr>" + brs.map((x) => '<tr><td class="c">' + x[0] + "%</td><td>" + x[1] + '</td><td class="r"><b>RM' + rm(x[2]) + "</b></td></tr>").join("") + (jum ? '<tr><td colspan="2" class="r"><b>Jumlah Keseluruhan</b></td><td class="r"><b>RM' + rm(j.besar_sen) + "</b></td></tr>" : "") + "</table></div>";
      const bayar = [opsyen("Opsyen A: Bayaran 100%", [[100, "Pembayaran persediaan sebelum acara bermula", j.besar_sen]]), opsyen("Opsyen B: Bayaran " + p + "% dan " + (100 - p) + "%", [[p, "Bayaran iklan akhbar dan persediaan sebelum sesi penerangan", satu], [100 - p, "Baki bayaran setelah laporan diterima", j.besar_sen - satu]], true), T("Pembayaran dibuat pada akaun berikut: <b>" + esc(c.bank) + (c.namaAkaun ? " (" + esc(c.namaAkaun) + ")" : "") + "</b>")];
      const syarat = String(q.syarat || "").split("\n").map((s) => s.trim()).filter(Boolean), ix = syarat.findIndex((s) => /pilihan terma bayaran/i.test(s)), kaya = syarat.map((s) => T(qtKaya(s)));
      if (ix < 0) kaya.push(...bayar); else kaya.splice(ix + 1, 0, ...bayar);
      blok('<div class="qb-tajuk-terma"><u><b>TERMA & SYARAT:</b></u></div>'); kaya.forEach(blok);
      if (!QT_INV) blok('<table class="qb-sah"><tr><th>PENGESAHAN PENERIMA SEBUT HARGA & PELANTIKAN</th></tr><tr><td>Saya _________________________________________ mewakili <b>' + esc(tetuan) + "</b> bersetuju untuk membenarkan pihak <b>SRI CHERAS ENTERPRISE</b> sebagai perunding / kontraktor dalam perkara berkaitan dengan <b>COMMUNICATION STRATEGY</b>." +
        '<table class="qb-isi-sah">' + [["NAMA", ""], ["JAWATAN", ""], ["TANDATANGAN", "t"], ["COP SYARIKAT", "t"], ["TARIKH", ""]].map((x) => '<tr class="' + x[1] + '"><td>' + x[0] + "</td><td>:</td><td></td></tr>").join("") + "</table></td></tr></table>");
      const semua = bekas.querySelectorAll(".qb-hal"); semua.forEach((h, n) => { h.querySelector(".qb-no").textContent = n + 1 + "/ " + semua.length; });
      return '<div class="qb" data-no-tr>' + bekas.innerHTML + "</div>";
    } finally { bekas.remove(); }
  }

  /* ---------- Cetakan Kaedah 3A (gaya sama dengan Comstra) ---------- */
  function qtHtml3A(q, c, j, ttImg) {
    const rm = (sen) => qtRM(sen);
    const kuantiti = (i) => esc(i.kuantiti) + (i.unit ? " " + esc(i.unit) : "");
    let r = 0;
    const baris = q.bahagian.map((b) => {
      const no = QT_ROMAN[r++] || String(r);
      if (!b.tajuk && b.item.length === 1) { const i = b.item[0]; return '<tr><td></td><td><div class="q3-baris"><span class="q3-rom">' + no + '.</span><b>' + qtNl(i.perkara) + "</b></div>" + (i.keterangan ? '<div class="quo-ket">' + qtNl(i.keterangan) + "</div>" : "") + '</td><td class="c"><b>' + kuantiti(i) + '</b></td><td class="r"><b>' + rm(i.harga_sen) + '</b></td><td class="r"><b>RM ' + rm(i.jumlah_sen) + "</b></td></tr>"; }
      return '<tr><td></td><td><div class="q3-baris"><span class="q3-rom">' + no + '.</span><b>' + qtNl(b.tajuk) + "</b></div></td><td></td><td></td><td></td></tr>" +
        b.item.map((i) => '<tr><td></td><td class="q3-sub"><b>' + qtNl(i.perkara) + "</b>" + (i.keterangan ? '<div class="quo-ket">' + qtNl(i.keterangan) + "</div>" : "") + '</td><td class="c"><b>' + kuantiti(i) + '</b></td><td class="r"><b>' + rm(i.harga_sen) + '</b></td><td class="r"><b>RM ' + rm(i.jumlah_sen) + "</b></td></tr>").join("");
    }).join("");
    const gm = q.garisMasa || [], pelaksanaan = gm.filter((g) => /^tarikh\s/i.test(g.perkara));
    // Tarikh Tarikh Penting (ikut PDF): Quotation, Urusan surat, Iklan surat khabar, Pemasangan signboard, kemudian yang lain
    const lain = gm.filter((g) => !/^tarikh\s/i.test(g.perkara)), iklan = pelaksanaan.find((g) => /akhbar|surat khabar/i.test(g.perkara)), pasang = pelaksanaan.find((g) => /pasang/i.test(g.perkara));
    const awal = lain.filter((g) => /quotation|sebut|surat/i.test(g.perkara)), akhir = lain.filter((g) => !/quotation|sebut|surat/i.test(g.perkara));
    const penting = awal.concat(iklan ? [{ perkara: "Iklan Surat Khabar", tarikh: iklan.tarikh }] : [], pasang ? [{ perkara: "Pemasangan Signboard", tarikh: String(pasang.tarikh || "").split(/\s[–-]\s/)[0] }] : [], akhir);
    const huruf = "abcdefghij";
    const pecah = "</td><td></td><td></td><td></td></tr><tr><td></td><td class=\"q3-blok\">";
    const blok = '<tr><td></td><td class="q3-blok"><b>Tajuk Permohonan Bagi Cadangan Pemasangan Paparan Iklan Di Tapak Projek Dan Akhbar-Akhbar Ini Adalah Seperti Berikut:</b><br><br>' + qtTajukProjek(q.pengenalan) +
      (q.untuk ? "<br><br><b>UNTUK:</b><br>" + qtTebal(q.untuk) : "") + (q.rujukanDbkl ? "<br><b>NO RUJUKAN DBKL: " + esc(q.rujukanDbkl) + "</b>" : "") +
      (q.syarat ? pecah + '<div class="q3-syarat"><b>' + qtNl(q.syarat) + "</b></div>" : "") +
      (pelaksanaan.length ? pecah + '<div class="q3-syarat">' + pelaksanaan.map((g, i) => "<b>" + huruf[i] + ". " + esc(g.perkara) + ";</b><br><mark><b>" + esc(g.tarikh || "—") + "</b></mark>").join("<br>") + "</div>" : "") +
      (q.kerja ? pecah + '<div class="q3-syarat"><b>ANTARA KERJA KERJA YANG DI JALANKAN ADALAH SEPERTI BERIKUT:<br>' + qtNl(q.kerja) + "</b></div>" : "") +
      (q.nota ? pecah + '<div class="q3-syarat">NOTA;<br>' + qtNl(q.nota) + "</div>" : "") +
      (penting.length ? pecah + '<div class="q3-syarat"><b>Tarikh Tarikh Penting ;</b>' + penting.map((g, i) => "<br><i>" + (i + 1) + ". " + esc(g.perkara) + "</i><br><mark><b>" + qtNl(String(g.tarikh || "—").replace(/,\s*/g, "\n")) + "</b></mark>").join("") + "</div>" : "") +
      "</td><td></td><td></td><td></td></tr>";
    return '<div class="quo">' +
      '<div class="quo-kepala"><div><div class="quo-nama">' + esc(c.nama) + " <small>" + esc(c.noDaftar) + " &nbsp; " + esc(c.tin || "") + '</small></div><div class="q3-alamat"><div class="quo-hq"><b>HEAD OFFICE:</b><br>' + c.alamat.map(esc).join("<br>") + '</div><div class="quo-hq"><b>MANUFACTURE:</b><br>' + (c.manufacture || c.alamat).map(esc).join("<br>") + "</div></div></div></div>" +
      '<div class="q3-kontak"><div class="quo-contact"><b>CONTACT:</b><br>Tel: ' + esc(c.tel) + "<br>Email: " + (c.emelKaedah || c.emel).map(esc).join("<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + "</div>" +
        '<table class="quo-kotak q3-kotak"><tr><th colspan="2">' + qtKotakTajuk("QUOTATION") + '</th></tr><tr><td>Tarikh</td><td>' + esc(qtTarikhDot(qtKotakTarikh(q))) + "</td></tr><tr><td>No.Quo. Invoice</td><td>" + esc(q.no_quo) + "</td></tr><tr><td>No. Ruj. Syarikat</td><td>" + esc(q.no_ruj) + "</td></tr></table></div>" +
      '<table class="quo-pihak q3-pihak"><tr><th>Kepada</th><th>Hantar kepada</th><th>No. Akaun Syarikat</th></tr><tr><td>' + qtTebal(q.pelanggan.nama) + "<br>" + qtTebal(q.pelanggan.alamat) + "</td><td>" + qtKaya(q.pelanggan.hantarKepada) + '</td><td class="c"><b>' + esc(c.bank) + "<br>" + esc(c.namaAkaun) + "</b></td></tr></table>" +
      '<table class="quo-item q3-item"><thead><tr><th>Item</th><th>Perkara</th><th>Kuantiti</th><th>Harga/ Unit</th><th>Jumlah</th></tr></thead><tbody>' + baris + blok + '</tbody><tfoot class="quo-tutup"><tr><td colspan="5"></td></tr></tfoot></table>' +
      '<table class="quo-ringkas q3-ringkas"><tr><td>POTONGAN HARGA</td><td>CUKAI</td><td>LAIN-LAIN PERKARA</td><td>JUMLAH</td><td class="r"><b>RM ' + rm(j.jumlah_sen) + "</b></td></tr>" +
        "<tr><td><b>" + (j.potongan_sen ? "RM" + rm(j.potongan_sen).replace(/\.00$/, "") : "") + "</b></td><td>" + (j.cukai_sen ? "RM " + rm(j.cukai_sen) : "") + '</td><td class="q3-besar" colspan="2"><b>JUMLAH BESAR</b></td><td class="r q3-besar"><b>RM ' + rm(j.besar_sen) + "</b></td></tr></table>" +
      '<div class="q3-akhir">Sekian, terima kasih.<br>Hubungi Sri Cheras Enterprise untuk perkhidmatan terbaik<br>' + ttImg + "<b>(" + esc(c.penandatangan) + ")</b><br><b>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;" + esc(c.jawatan) + "</b>" + (QT_INV ? "" : "<br><br>Nota :<br><br>" +
        "Saya ………………………………………………… mewakili <b>" + esc(qtTanpaFormat(q.pelanggan.nama)) + "</b> bersetuju untuk membenarkan pihak <b>SRI CHERAS ENTERPRISE</b> sebagai perunding / kontraktor dalam perkara berkaitan dengan <b>NOTIS PANDANGAN PENDUDUK SEKITAR (KAEDAH 3).</b>" +
        "<br><br>NAMA :<br><br>JAWATAN :<br><br>SIGN :<br><br>COP SYARIKAT :<br><br><br><br>TARIKH :") + "</div>" +
      (q.status !== "MUKTAMAD" ? '<p class="slip-draf">DRAF: belum dimuktamadkan (tiada tandatangan)</p>' : "") + "</div>";
  }

  /* ---------- Cetakan Kaedah 3B (gaya ringkas) ---------- */
  function qtHtml3B(q, c, j, ttImg, o) {
    o = o || {}; // SLU Parlimen: { tajukKotak, perkara, tanpaTajukPermohonan, tanpaPecah, tanpaTarikh }
    const rm = (sen) => qtRM(sen);
    const tsl = (iso) => (iso ? +iso.slice(8, 10) + "/" + iso.slice(5, 7) + "/" + iso.slice(0, 4) : "");
    let r = 0;
    const semua = [];
    q.bahagian.forEach((b) => { if (b.tajuk) semua.push({ tajuk: b.tajuk }); b.item.forEach((i) => semua.push({ item: i, sub: !!b.tajuk })); });
    const baris = semua.map((x) => {
      if (x.tajuk) return '<tr><td class="c">' + (QT_ROMAN[r++] || "") + "</td><td>" + qtNl(x.tajuk) + "</td><td></td><td></td><td></td></tr>";
      const i = x.item;
      return '<tr><td class="c">' + (x.sub ? "" : QT_ROMAN[r++] || "") + "</td><td>" + qtNl(i.perkara) + (i.keterangan ? '<div class="quo-ket">' + qtNl(i.keterangan) + "</div>" : "") + '</td><td class="c">' + esc(i.kuantiti) + (i.unit ? " " + esc(i.unit) : "") +
        '</td><td class="q3b-rm"><span>RM</span><span>' + rm(i.harga_sen) + '</span></td><td class="q3b-rm"><span>RM</span><span>' + rm(i.jumlah_sen) + "</span></td></tr>";
    }).join("");
    const blokTajuk = '<tr><td></td><td>' + (o.tanpaTajukPermohonan ? "" : "Tajuk permohonan bagi cadangan pemasangan paparan iklan di tapak projek adalah seperti berikut:<br><br>") + qtTajukProjek(q.pengenalan) +
      (q.untuk ? "<br><br><b>Untuk:</b><br>" + qtTebal(q.untuk) : "") + (o.pihak ? "<br><br><b>PIHAK BERKUASA: &nbsp;&nbsp; " + esc(o.pihak) + "</b>" : "") + (q.rujukanDbkl ? "<br><b>NO. RUJUKAN: &nbsp;&nbsp; " + esc(q.rujukanDbkl) + "</b>" : "") + "</td><td></td><td></td><td></td></tr>";
    const kerja = q.kerja ? '<tr><td class="c">' + (QT_ROMAN[r++] || "") + "</td><td>Kerja-kerja yang dijalankan turut merangkumi:<br>" + qtNl(q.kerja) + "</td><td></td><td></td><td></td></tr>" : "";
    const gm = (q.garisMasa || []).length ? '<tr><td class="c">' + (QT_ROMAN[r++] || "") + '</td><td>Garis masa projek adalah seperti berikut:<table class="q3b-gm"><tr><th>Perkara</th><th>Tarikh</th></tr>' +
      q.garisMasa.map((g) => "<tr><td>" + esc(g.perkara) + '</td><td class="c">' + esc(g.tarikh) + "</td></tr>").join("") + "</table></td><td></td><td></td><td></td></tr>" : "";
    return '<div class="quo q3b">' +
      '<div class="q3b-kepala"><div class="q3b-nama">' + esc(c.nama) + '</div><div class="q3b-daftar">' + esc(c.noDaftar) + "<br>" + esc(c.tin || "") + "</div></div>" +
      '<div class="q3b-alamat"><b>Alamat:</b> ' + esc(c.alamatSebaris || c.alamat.join(" ")) + "<br><b>Tel. Pej.:</b> " + esc(c.telSebaris || c.tel) + " , <b>H/P:</b> " + esc(c.hpSebaris || "") + " &nbsp;|&nbsp; <b>Emel:</b> " + (c.emelKaedah || c.emel).map(esc).join(", ") + "</div>" +
      '<div class="q3b-pihak"><table class="q3b-kepada"><tr><td colspan="3"><u>Kepada</u></td></tr><tr><td>Nama</td><td>:</td><td>' + qtKaya(q.pelanggan.nama) + "</td></tr><tr><td>Alamat</td><td>:</td><td>" + qtKaya(q.pelanggan.alamat) + "</td></tr></table>" +
        '<table class="q3b-kotak"><tr><th colspan="3">' + esc(qtKotakTajuk(o.tajukKotak || "QUOTATION")) + '</th></tr><tr><td>Tarikh</td><td>:</td><td><b>' + esc(tsl(qtKotakTarikh(q))) + "</b></td></tr><tr><td>No. Quo.</td><td>:</td><td><b>" + esc(q.no_quo) + "</b></td></tr><tr><td>Ruj. SCE</td><td>:</td><td><b>" + esc(q.no_ruj) + "</b></td></tr></table></div>" +
      '<table class="q3b-item"><thead><tr><th>ITEM</th><th>PERKARA</th><th>KUANTITI</th><th>HARGA/UNIT</th><th>JUMLAH</th></tr></thead><tbody>' + baris + blokTajuk + kerja + gm + '</tbody><tfoot class="quo-tutup"><tr><td colspan="5"></td></tr></tfoot></table>' +
      '<table class="q3b-ringkas"><tr><td>Potongan Harga</td><td>Cukai</td><td>Lain-lain perkara</td><td class="r">Jumlah</td><td class="q3b-rm"><b>RM</b><b>' + rm(j.jumlah_sen) + "</b></td></tr>" +
        '<tr><td class="c">' + (j.potongan_sen ? rm(j.potongan_sen) : "-") + '</td><td class="r">' + (j.cukai_sen ? rm(j.cukai_sen) : "-") + '</td><td class="r">' + (j.lain_sen ? rm(j.lain_sen) : "-") + '</td><td class="r"><b>Jumlah Besar</b></td><td class="q3b-rm"><b>RM</b><b>' + rm(j.besar_sen) + "</b></td></tr></table>" +
      '<div class="q3b-terma' + (o.tanpaPecah ? " q3b-sambung" : "") + '"><b><u>Terma &amp; Syarat:</u></b><br><i>' + qtNl(q.syarat) + "</i>" + (q.nota ? "<br><br><i>" + qtNl(q.nota) + "</i>" : "") + "</div>" +
      '<div class="q3b-akhir">Sekian, terima kasih.<br>' + ttImg + "(" + esc(c.penandatangan) + ")<br>" + esc(c.jawatan) + "</div>" +
      (QT_INV ? "" : '<div class="q3b-sah">PENGESAHAN SEBUT HARGA SERTA TERMA &amp; SYARAT</div>' +
      '<div class="q3b-setuju">Saya ......................................................... mewakili <b>' + esc(qtTanpaFormat(q.pelanggan.nama)) + "</b> bersetuju untuk membenarkan pihak <b>SRI CHERAS ENTERPRISE</b> sebagai perunding / kontraktor dalam perkara berkaitan dengan <b>" + esc(o.perkara || "NOTIS PANDANGAN PENDUDUK SEKITAR (KAEDAH 3)") + ".</b>" +
        '<table class="q3b-isi"><tr><td>Nama</td><td>:</td></tr><tr><td>Jawatan</td><td>:</td></tr><tr><td>Tandatangan</td><td>:</td></tr><tr><td>Cop Syarikat</td><td>:</td></tr>' + (o.tanpaTarikh ? "" : "<tr><td>&nbsp;</td><td></td></tr><tr><td>Tarikh</td><td>:</td></tr>") + "</table></div>") +
      (q.status !== "MUKTAMAD" ? '<p class="slip-draf">DRAF: belum dimuktamadkan (tiada tandatangan)</p>' : "") + "</div>";
  }

  /* Akaun bank yang dicetak (02/12/2026): pilihan per quotation; lalai ikut templat (QT.cfg.syarikat.bankLalai). */
  function qtBankLalai(jenis) {
    const s = (QT.cfg && QT.cfg.syarikat) || {}, l = s.akaunBank || [], kod = (s.bankLalai || {})[jenis];
    const a = l.find((x) => x.kod === kod) || l[0];
    return a ? { bank: a.bank, namaAkaun: a.namaAkaun } : null;
  }
  /** Bank yang akan dicetak: pilihan quotation, atau akaun lalai syarikat (quotation lama). */
  const qtBankBerkesan = (q, c) => (q.bank && q.bank.bank ? { bank: q.bank.bank, namaAkaun: q.bank.namaAkaun || c.namaAkaun } : { bank: c.bank, namaAkaun: c.namaAkaun });
  function qtBankSunting() {
    qtBaca();
    const e = QT.edit; if (!e) return;
    const b = qtBankBerkesan(e, QT.cfg.syarikat);
    openForm({ live: true, liveNota: "Akaun bank disimpan dalam quotation ini bila anda tekan Simpan Draf.", title: "Sunting Akaun Bank", submit: "Guna akaun ini", fields: [
      { name: "bank", label: "Bank dan no. akaun (contoh OCBC – 1234567890)", required: true, full: true, maxlength: 100, value: b.bank },
      { name: "namaAkaun", label: "Nama akaun", full: true, maxlength: 100, value: b.namaAkaun }
    ], onSubmit: (v) => { QT.edit.bank = { bank: v.bank.trim(), namaAkaun: (v.namaAkaun || "").trim() }; toast("Akaun bank dikemas kini. Tekan Simpan Draf."); qtAkaunTanya(); } });
  }
  /** Bahagian editor: akaun bank yang dicetak + pilihan akaun tersimpan + butang Sunting. */
  function qtEditorBank(e, kunci) {
    const s = QT.cfg.syarikat, b = qtBankBerkesan(e, s), akaun = s.akaunBank || [], kod = (s.bankLalai || {})[e.jenis];
    const pilih = !kunci && akaun.length > 1 ? '<select class="inline-select qt-bank-pilih" aria-label="Pilih akaun bank"><option value="">Tukar akaun…</option>' + akaun.map((a, i) => '<option value="' + i + '">' + esc(a.kod + " · " + a.bank) + "</option>").join("") + "</select>" : "";
    const tiada = !kunci && kod && !akaun.some((a) => a.kod === kod) ? '<p class="small muted">Akaun ' + esc(kod) + " untuk templat ini belum disediakan dalam sistem. Tekan Sunting untuk isi butiran bank.</p>" : "";
    return '<h3 class="sub-head" style="margin-top:16px">Akaun Bank (dicetak dalam quotation)</h3><div class="qt-bank"><div class="qt-bank-isi"><b>' + esc(b.bank) + '</b><span class="small muted">' + esc(b.namaAkaun || "") + "</span></div>" +
      (kunci ? "" : '<div class="qt-bank-butang">' + pilih + btn("Sunting", "qt-bank", "small") + "</div>") + "</div>" + tiada +
      qtAkaunBeza(e).slice(0, 1).map((x) => '<div class="qt-akaun-beza" role="alert"><span>Terma & Syarat masih menyebut akaun lain:</span> <b data-no-tr>' + esc(x.lama) + "</b>" + (kunci ? "" : btn("Tukar ikut akaun dipilih", "qt-akaun-ganti", "small primary")) + "</div>").join("");
  }
  /* No. Quotation terakhir + cadangan (09/12/2026): daripada senarai quotation tahun semasa. Terima 8 digit (20260038)
   * dan 9 digit (202600048); cadangan ikut bilangan digit nombor terakhir. Server tetap menolak nombor berganda. */
  /* Mulai tahun 2027 (keputusan pemilik 14/12/2026): No. Quotation = YYYY + 4 digit + "-" + kod jenis projek
   * (20270001-K3A). Kod ikut templat dan nombor berjalan berasingan bagi setiap kod. Tahun 2026 kekal tanpa kod. */
  const QT_TAHUN_KOD = 2027;
  const QT_KOD = { KAEDAH_3A: "K3A", KAEDAH_3B: "K3B", SLU_PARLIMEN: "SLU", SLU_PEMBANTAH: "SLU", COMSTRA: "CS", LAIN_LAIN: "LL" };
  const qtKodNo = (jenis, th) => (Number(th) >= QT_TAHUN_KOD ? QT_KOD[jenis] || "LL" : "");
  const qtNoSiri = (no) => String(no).slice(4).split("-")[0];
  function qtNoTerakhir(kecuali, jenis) {
    const th = TODAY.slice(0, 4), kod = qtKodNo(jenis, th);
    const re = kod ? new RegExp("^\\d{8,10}-" + kod + "$") : /^\d{8,10}$/;
    return (QT.list || []).filter((x) => x.quo_id !== kecuali && re.test(x.no_quo) && x.no_quo.slice(0, 4) === th)
      .reduce((m, x) => (!m || Number(qtNoSiri(x.no_quo)) > Number(qtNoSiri(m.no_quo)) ? x : m), null);
  }
  function qtNoCadangan(jenis) {
    const th = TODAY.slice(0, 4), kod = qtKodNo(jenis, th), t = qtNoTerakhir("", jenis);
    if (kod) { const n = t ? qtNoSiri(t.no_quo) : "0000"; return th + String(Number(n) + 1).padStart(Math.max(4, n.length), "0") + "-" + kod; }
    return t ? t.no_quo.slice(0, 4) + String(Number(t.no_quo.slice(4)) + 1).padStart(t.no_quo.length - 4, "0") : QT.cfg.cadanganNo;
  }
  /** Medan No. Quo. dengan panduan di bawahnya: rekod lepas, pelanggan dan cadangan nombor seterusnya. */
  function qtMedanNo(e, kunci, dis) {
    const t = kunci ? null : qtNoTerakhir(e.quo_id, e.jenis), c = qtNoCadangan(e.jenis);
    return '<div class="field"><label for="qt-no-quo">No. Quo. / Invoice</label><input id="qt-no-quo" data-q="no_quo" value="' + esc(e.no_quo || "") + '"' + dis + (t ? ' aria-describedby="qt-no-bantu"' : "") + ">" +
      (t ? '<div class="field-help qt-no-bantu" id="qt-no-bantu"><span>Rekod lepas: ' + esc(t.no_quo) + (isoKeHbt(t.tarikh) ? " (" + esc(isoKeHbt(t.tarikh)) + ")" : "") + '</span><b data-no-tr>' + esc(t.pelanggan || "") + "</b>" +
        (e.quo_id ? "" : '<button type="button" class="link-btn" data-action="qt-no-guna" data-no="' + esc(c) + '">Guna nombor seterusnya: ' + esc(c) + "</button>") + "</div>" : "") + "</div>";
  }
  function qtKosong(tpl) {
    const t = qtKosongAsas(tpl); qtAkaunGanti(t); return t; // ayat akaun dalam terma ikut bank lalai templat
  }
  function qtKosongAsas(tpl) {
    const t = JSON.parse(JSON.stringify(tpl));
    t.bahagian.forEach((b) => b.item.forEach((i) => { i.kuantiti = String(i.kuantiti); i.harga = String(i.harga); }));
    return Object.assign(t, { quo_id: "", version: "", status: "DRAF", tarikh: TODAY, no_quo: qtNoCadangan(tpl.jenis), no_ruj: tpl.jenis === "SLU_PARLIMEN" || tpl.jenis === "SLU_PEMBANTAH" ? "SCE/SLU/" + TODAY.slice(5, 7) + "/" + TODAY.slice(2, 4) + "/" : tpl.jenis === "KAEDAH_3A" || tpl.jenis === "KAEDAH_3B" ? "SCE/" + (tpl.jenis === "KAEDAH_3A" ? "R3A" : "R3B") + "/" + TODAY.slice(5, 7) + "/" + TODAY.slice(2, 4) + "/" : tpl.jenis === "LAIN_LAIN" ? "" : "SCE/CS/" + TODAY.slice(5, 7) + "/", pelanggan: { nama: "", alamat: "", hantarKepada: "" }, untuk: "", rujukanDbkl: "", bank: qtBankLalai(tpl.jenis) });
  }
  async function qtBuka(id, salin) {
    try {
      const o = await LIVE.api("quo.get", { quo_id: id });
      const q = o.quo;
      q.bahagian.forEach((b) => b.item.forEach((i) => { i.harga = i.na ? "N/A" : i.harga_sen ? (i.harga_sen / 100).toFixed(2).replace(/\.00$/, "") : ""; }));
      ["potongan", "cukai", "lainLain"].forEach((k, n) => { const v = q.jumlah[["potongan_sen", "cukai_sen", "lain_sen"][n]]; q[k] = v ? (v / 100).toFixed(2) : ""; });
      if (salin) Object.assign(q, { quo_id: "", version: "", status: "DRAF", no_quo: qtNoCadangan(q.jenis), tarikh: TODAY });
      q._majlis = (q.terma || {}).tarikhAcara || "";
      QT.edit = q; refresh(); qtSnap(); if (salin) QT.asal = "";
    } catch (e) { toast(e.message); }
  }
  /** Pilih atau jana No. Rujukan SCE untuk quotation (diisi ke medan No. Ruj. Syarikat). */
  function qtRujukan() {
    qtBaca();
    const e = QT.edit; if (!e) return;
    openForm({ live: true, liveNota: "No. Rujukan disimpan dalam quotation bila anda tekan Simpan Draf.", title: "No. Rujukan SCE · Quotation", submit: "Guna nombor ini", fields: [
      { name: "no_ruj", label: "No. Rujukan SCE", full: true, maxlength: 60, value: e.no_ruj || "" }
    ], onSubmit: (v) => { QT.edit.no_ruj = v.no_ruj || ""; toast(v.no_ruj ? "No. Ruj. diisi: " + v.no_ruj + ". Tekan Simpan Draf." : "No. Ruj. dikosongkan."); refresh(); } });
    rjPemilih(modal.querySelector("[name=no_ruj]"), () => ({ tetuan: qtTanpaFormat(e.pelanggan && e.pelanggan.nama), perkara: "Quotation " + (e.no_quo || ""), tarikh: e.tarikh || TODAY, siri: /^SLU_/.test(e.jenis) ? "SLU" : e.jenis === "KAEDAH_3A" ? "R3A" : e.jenis === "KAEDAH_3B" ? "R3B" : "CS" }));
  }
  function qtBaca() {
    const el = document.getElementById("quo-editor"); if (!el || !QT.edit) return;
    const e = QT.edit;
    el.querySelectorAll("[data-q]").forEach((i) => { const p = i.dataset.q.split("."); let o = e; for (let k = 0; k < p.length - 1; k++) { o[p[k]] = o[p[k]] || {}; o = o[p[k]]; } o[p[p.length - 1]] = i.hasAttribute("data-kaya") ? qtKayaBaca(i) : nilaiTarikh(i); });
    e.bahagian = [...el.querySelectorAll(".qt-bahagian")].map((b) => ({ tajuk: b.querySelector("[data-bf=tajuk]").value, keterangan: (b.querySelector("[data-bf=keterangan]") || {}).value || undefined,
      item: [...b.querySelectorAll(".qt-item")].map((r) => ({ perkara: r.querySelector("[data-f=perkara]").value, keterangan: ((x) => (x.hasAttribute("data-kaya") ? qtKayaBaca(x) : x.value))(r.querySelector("[data-f=keterangan]")), kuantiti: r.querySelector("[data-f=kuantiti]").value, harga: r.querySelector("[data-f=harga]").value, unit: (r.querySelector("[data-f=unit]") || {}).value || "" })) }));
    if (qtCs2(e)) qtKalBaca(el, e);
    if (qtKaedah(e)) {
      e.garisMasa = [...el.querySelectorAll(".qt-gm")].map((g) => ({ perkara: g.querySelector("[data-g=perkara]").value, tarikh: g.querySelector("[data-g=tarikh]").value }));
      const tp = el.querySelector("[data-gm-pasang]"); if (tp) e._tarikhPasang = nilaiTarikh(tp);
      if (el.querySelector(".qt-acara-senarai")) e.acara = [...el.querySelectorAll(".qt-acara")].map((a) => ({ tajuk: a.querySelector("[data-a=tajuk]").value, tarikh: nilaiTarikh(a.querySelector("[data-tarikh]")), masa: a.querySelector("[data-a=masa]").value, tempat: a.querySelector("[data-a=tempat]").value }));
    }
  }
  const QT_NA = /^\s*n\/?a\s*$/i;
  function qtKira(e) {
    let kasar = 0, sah = true;
    const baris = e.bahagian.map((b) => b.item.map((i) => { const c2 = qtCs2(e), q = c2 && /^\s*ls\s*$/i.test(i.kuantiti) ? 100 : qtQtyX100(i.kuantiti), h = c2 && QT_NA.test(i.harga) ? 0 : qtSen(i.harga); if (isNaN(q) || isNaN(h)) { sah = false; return 0; } const j = Math.round(q * h / 100); kasar += j; return j; }));
    const pct = Number(e.untungPeratus || 0); if (isNaN(pct)) sah = false;
    const untung = Math.round(kasar * (pct || 0) / 100), pot = qtSen(e.potongan), cuk = qtSen(e.cukai), lain = qtSen(e.lainLain);
    if ([pot, cuk, lain].some(isNaN)) sah = false;
    return { baris, kasar, untung, pct: pct || 0, pot: pot || 0, cuk: cuk || 0, lain: lain || 0, jumlah: kasar + untung, besar: kasar + untung - (pot || 0) + (cuk || 0) + (lain || 0), sah };
  }
  function qtKemasJumlah() {
    qtBaca(); const k = qtKira(QT.edit), el = document.getElementById("quo-editor"); if (!el) return;
    el.querySelectorAll(".qt-bahagian").forEach((b, bi) => b.querySelectorAll(".qt-item").forEach((r, ii) => { r.querySelector("[data-jumlah]").textContent = qtRM(k.baris[bi][ii]); }));
    [["kasar", k.kasar], ["untung", k.untung], ["jumlah", k.jumlah], ["pot", k.pot], ["cuk", k.cuk], ["lain", k.lain], ["besar", k.besar]].forEach(([n, v]) => { const x = el.querySelector('[data-t="' + n + '"]'); if (x) { x.textContent = "RM " + qtRM(v); x.closest(".qt-r").classList.toggle("sifar", !v && ["pot", "cuk", "lain"].includes(n)); } });
    const p = el.querySelector('[data-t="pct"]'); if (p) p.textContent = String(k.pct);
    const cl = el.querySelector('[data-t="cukLbl"]'); if (cl) cl.textContent = qtCukaiNama(QT.edit);
    const cn = el.querySelector("[data-cukai-nama]"); if (cn) cn.hidden = QT.edit.cukaiLabel !== "LAIN";
    el.querySelector("[data-t=amaran]").hidden = k.sah;
    if (qtCs2(QT.edit)) qtKalAmaran(el);
    const s = el.querySelector("[data-t=perkara]"); if (s) s.textContent = qtPerkara(QT.edit) || "…";
  }
  const qtNorm = (t) => String(t || "").replace(/\s+/g, " ").trim().toLowerCase();
  const qtTemplat = (e) => (QT.cfg && QT.cfg.templat && QT.cfg.templat[qtCs2(e) ? "COMSTRA_2" : e.jenis || "COMSTRA"]) || { bahagian: [] };
  /** Nama bahagian; dalam format baharu CS, bahagian tanpa tajuk dikenal pasti melalui perkara pertamanya. */
  const qtNamaB = (b) => b.tajuk || (qtCs2(QT.edit) && b.item && b.item[0] ? b.item[0].perkara : "");
  function qtBahagianTiada(e) {
    const ada = e.bahagian.map((b) => qtNorm(qtNamaB(b)));
    return qtTemplat(e).bahagian.map((b, i) => ({ i: i, tajuk: qtNamaB(b) })).filter((b) => ada.indexOf(qtNorm(b.tajuk)) < 0);
  }
  function qtItemTiada(e, bi) {
    const tb = qtTemplat(e).bahagian.find((b) => qtNorm(qtNamaB(b)) === qtNorm(qtNamaB(e.bahagian[bi])));
    if (!tb) return [];
    const ada = e.bahagian[bi].item.map((x) => qtNorm(x.perkara));
    return tb.item.map((x, i) => ({ i: i, perkara: x.perkara })).filter((x) => ada.indexOf(qtNorm(x.perkara)) < 0);
  }
  // Satu baris resit: tanda, label, nilai (diselaraskan kanan).
  const qtR = (op, label, key, v, kelas) => '<div class="qt-r' + (kelas ? " " + kelas : "") + (!v && ["pot", "cuk", "lain"].includes(key) ? " sifar" : "") + '"><span class="qt-op">' + op + '</span><span class="qt-lbl">' + label + '</span><b data-t="' + key + '">RM ' + qtRM(v) + "</b></div>";
  function qtEditor() {
    const e = QT.edit, kunci = e.status === "MUKTAMAD", dis = kunci ? " disabled" : "", mod = qtCs2(e) ? "text" : "decimal", k = qtKira(e), role = LIVE_USER.role;
    const inp = (q, label, v, extra) => '<label class="field"><span>' + esc(label) + '</span><input data-q="' + q + '" value="' + esc(v || "") + '"' + dis + (extra || "") + "></label>";
    const tq = (q, label, v) => '<label class="field"><span>' + esc(label) + "</span>" + tarikhHtml('data-q="' + q + '"', v, dis) + "</label>";
    const ta = (q, label, v, rows) => '<label class="field full"><span>' + esc(label) + '</span><textarea data-q="' + q + '" rows="' + (rows || 3) + '"' + dis + ">" + esc(v || "") + "</textarea></label>";
    const t = e.terma || {};
    const bahagian = e.bahagian.map((b, bi) => '<div class="qt-bahagian"><div class="qt-bahagian-head"><span class="qt-no">' + (bi + 1) + '</span><input data-bf="tajuk" value="' + esc(b.tajuk) + '" placeholder="' + (qtKaedah(e) ? "Tajuk kumpulan (pilihan, cth iklan akhbar)" : "Tajuk bahagian") + '"' + dis + ' aria-label="Tajuk bahagian">' +
      (kunci ? "" : '<button type="button" class="icon-btn" data-action="qt-buang-b" data-b="' + bi + '" aria-label="Buang bahagian">✕</button>') + "</div>" +
      (qtCs2(e) && b.tajuk ? '<textarea class="qt-bket" data-bf="keterangan" rows="2" placeholder="Ayat pengenalan bahagian (pilihan)"' + dis + ' aria-label="Ayat pengenalan bahagian">' + esc(b.keterangan || "") + "</textarea>" : "") +
      b.item.map((i, ii) => '<div class="qt-item"><textarea data-f="perkara" rows="2" placeholder="Perkara"' + dis + ' aria-label="Perkara">' + esc(i.perkara) + '</textarea>' + (qtCs2(e) ? qtKetKaya(i.keterangan, "qt-ket-" + bi + "-" + ii, kunci) : '<textarea data-f="keterangan" rows="2" placeholder="Keterangan / alamat (pilihan)"' + dis + ' aria-label="Keterangan">' + esc(i.keterangan || "") + "</textarea>") +
        '<div class="qt-angka"><label><span>Kuantiti</span><input data-f="kuantiti" inputmode="' + mod + '" value="' + esc(i.kuantiti) + '"' + dis + '></label><label><span>Unit</span><input data-f="unit" class="qt-unit" placeholder="cth Hari" maxlength="12" value="' + esc(i.unit || "") + '"' + dis + '></label><label><span>Harga/Unit (RM)</span><input data-f="harga" inputmode="' + mod + '" value="' + esc(i.harga) + '"' + dis + '></label><div class="qt-jumlah"><span>Jumlah</span><b data-jumlah>' + qtRM(k.baris[bi][ii]) + "</b></div>" +
        (kunci ? "" : '<button type="button" class="icon-btn" data-action="qt-buang-i" data-b="' + bi + '" data-i="' + ii + '" aria-label="Buang item">✕</button>') + "</div></div>").join("") +
      (kunci ? "" : '<select class="inline-select qt-pilih" data-qt-item="' + bi + '" aria-label="Tambah item"><option value="">+ Tambah item…</option>' + qtItemTiada(e, bi).map((x) => '<option value="t' + x.i + '">' + esc(x.perkara.length > 80 ? x.perkara.slice(0, 80) + "…" : x.perkara) + "</option>").join("") + '<option value="kosong">Item kosong (tulis sendiri)</option></select>') + "</div>").join("");
    const kaya = (q, label, v, satu) => qtMedanKaya(q, label, v, kunci, satu);
    const sunting = e.quo_id && kunci && qtBolehUrus() ? btn("Sunting", "qt-bukasemula", "primary") : "";
    const lain = e.jenis !== "LAIN_LAIN" ? "" : '<h3 class="sub-head" style="margin-top:16px">Jenis Kerja</h3><div class="form-grid">' + inp("perkaraSah", "Perkara / jenis kerja", e.perkaraSah, ' maxlength="300" placeholder="cth Pemasangan papan tanda projek"') +
      inp("pihakBerkuasa", "Pihak berkuasa", e.pihakBerkuasa, ' maxlength="200" list="qt-pihak" placeholder="Pilih atau taip sendiri"') + '<datalist id="qt-pihak"><option value="Majlis Perbandaran Ampang Jaya (MPAJ)"><option value="Majlis Perbandaran Selayang (MPS)"></datalist>' +
      '<p class="field full small qt-ayat"><span>Ayat pengesahan di bahagian bawah quotation:</span> <span data-no-tr>“…sebagai perunding / kontraktor dalam perkara berkaitan dengan <b data-t="perkara">' + esc(qtPerkara(e) || "…") + "</b>.”</span></p></div>";
    return pageHead(e.quo_id ? "Quotation " + e.no_quo : "Quotation Baharu", kunci ? (qtBolehUrus() ? "Quotation ini sudah dimuktamadkan. Tekan Sunting untuk mengubahnya dengan nombor yang sama." : "Quotation ini sudah dimuktamadkan dan dikunci.") : "Templat " + (QT_JENIS[e.jenis] || e.jenis) + ". Ubah item, kuantiti dan harga mengikut projek.", liveTagDev) +
      '<section class="panel" id="quo-editor"' + (QT.kunci ? " inert" : "") + '>' +
        '<div class="qt-atas">' + btn("← Kembali", "qt-tutup") + '<span class="row-actions-ruang"></span>' + sunting + qtButangBuang(e, true) + "</div>" +
        (e.jenis === "COMSTRA" && !e.format && !kunci && QT.cfg.templat.COMSTRA_2 ? '<div class="qt-format-lama"><span>Quotation ini menggunakan format lama.</span>' + btn("Guna format baharu", "qt-format-baharu", "small") + "</div>" : "") +
        '<h3 class="sub-head">Maklumat Quotation</h3><div class="form-grid">' + qtMedanNo(e, kunci, dis) + inp("no_ruj", "No. Ruj. Syarikat", e.no_ruj) + (kunci ? "" : '<div class="field"><span>&nbsp;</span>' + btn("Pilih / Jana No. Rujukan SCE", "qt-ruj", "small") + "</div>") + tq("tarikh", "Tarikh", e.tarikh) + "</div>" + lain +
        '<h3 class="sub-head" style="margin-top:16px">Pelanggan</h3><div class="form-grid">' + kaya("pelanggan.nama", "Kepada (nama syarikat + no. pendaftaran)", e.pelanggan.nama, true) + kaya("pelanggan.alamat", "Alamat", e.pelanggan.alamat) + (qtCs2(e) ? "" : kaya("pelanggan.hantarKepada", "Hantar kepada (pilihan)", e.pelanggan.hantarKepada)) + "</div>" +
        '<h3 class="sub-head" style="margin-top:16px">Butiran Projek</h3><div class="form-grid">' + kaya("pengenalan", /^SLU_|^LAIN_/.test(e.jenis) ? "Tajuk projek / permohonan" : qtKaedah(e) ? "Tajuk permohonan (cadangan pembangunan)" : qtCs2(e) ? "Tajuk projek" : "Pengenalan / cadangan pembangunan", e.pengenalan) + kaya("untuk", "UNTUK (Tetuan)", e.untuk, true) + inp("rujukanDbkl", e.jenis === "LAIN_LAIN" ? "No. Rujukan pihak berkuasa" : "No. Rujukan DBKL", e.rujukanDbkl) + "</div>" +
        '<h3 class="sub-head" style="margin-top:16px">Item</h3>' + (qtCs2(e) && !kunci ? '<p class="small muted">Kuantiti boleh ditulis LS. Harga boleh ditulis N/A jika tiada caj.</p>' : "") + bahagian + (kunci ? "" : '<div style="margin-top:8px"><select class="inline-select qt-pilih" data-qt-bahagian aria-label="Tambah bahagian"><option value="">+ Tambah bahagian…</option>' + qtBahagianTiada(e).map((b) => '<option value="t' + b.i + '">' + esc(b.tajuk) + "</option>").join("") + '<option value="kosong">Bahagian kosong (tulis sendiri)</option></select></div>') +
        (qtTanpaUntung(e) ? "" : '<h3 class="sub-head" style="margin-top:16px">Kos Pentadbiran (Untung)</h3><div class="form-grid">' + inp("untungPeratus", "Peratus daripada jumlah kasar (%)", e.untungPeratus, ' inputmode="decimal"') + ta("untungKeterangan", "Keterangan", e.untungKeterangan, 4) + "</div>") +
        '<h3 class="sub-head" style="margin-top:16px">Pelarasan</h3><div class="form-grid">' + inp("potongan", "Potongan harga (RM)", e.potongan, ' inputmode="decimal"') + (qtCs2(e) ? qtCukaiPilih(e, dis) : "") + inp("cukai", qtCs2(e) ? "Amaun caj (RM)" : "Cukai (RM)", e.cukai, ' inputmode="decimal"') + inp("lainLain", "Lain-lain perkara (RM)", e.lainLain, ' inputmode="decimal"') + "</div>" +
        qtEditorBank(e, kunci) +
        (qtCs2(e) ? qtEditorCs2(e, kunci, dis, { inp, tq, ta, kaya }) :
          (qtKaedah(e) ? qtEditorKaedah(e, kunci, dis, ta) + '<div hidden>' : "") + '<h3 class="sub-head" style="margin-top:16px">Terma dan Syarat</h3><div class="form-grid">' + inp("terma.bayaranPeratus", "Bayaran (%)", t.bayaranPeratus) + inp("terma.tempohHari", "Tempoh kerja (hari bekerja)", t.tempohHari) + tq("terma.tarikhAcara", "Tarikh acara", t.tarikhAcara) + inp("terma.masa", "Masa", t.masa) + ta("terma.tempat", "Tempat acara", t.tempat, 2) + ta("terma.lain", "Terma lain (pilihan)", t.lain, 2) + "</div>" + (qtKaedah(e) ? "</div>" : "")) +
        '<div class="qt-resit" aria-label="Ringkasan jumlah">' +
          qtR("", "Jumlah kasar (semua item)", "kasar", k.kasar) +
          (qtTanpaUntung(e) ? "" : qtR("+", 'Kos pentadbiran (<span data-t="pct">' + esc(String(k.pct)) + "</span>%)", "untung", k.untung)) +
          qtR("=", "Jumlah", "jumlah", k.jumlah, "sub") +
          qtR("−", "Potongan harga", "pot", k.pot) +
          qtR("+", '<span data-t="cukLbl">' + esc(qtCukaiNama(e)) + "</span>", "cuk", k.cuk) +
          qtR("+", "Lain-lain perkara", "lain", k.lain) +
          qtR("=", "JUMLAH BESAR", "besar", k.besar, "besar") +
        "</div>" + '<p class="small" data-t="amaran" style="color:var(--bad)"' + (k.sah ? " hidden" : "") + ">Ada nilai tidak sah (guna format 1234.50).</p>" +
        '<div class="row-actions" style="margin-top:16px">' + btn("← Kembali", "qt-tutup") + (kunci ? "" : btn("Simpan Draf", "qt-simpan", "primary")) +
          btn(e.quo_id ? "Pratonton & Cetak" : "Pratonton (belum disimpan)", "qt-cetak") + (e.quo_id ? btn("Cetak Invois", "qt-invois") : "") + (e.quo_id && !kunci && ["SUPER_ADMIN", "MANAGEMENT", "PROJECT_MANAGER"].includes(role) ? btn("Muktamadkan", "qt-muktamad") : "") +
          sunting + (e.quo_id ? btn("Salin sebagai Baharu", "qt-salin") : "") + "</div>" +
      "</section>";
  }
  async function qtSimpan() {
    qtBaca(); const e = QT.edit; qtBorangKunci(true);
    try { const o = await LIVE.api("quo.save", { quo_id: e.quo_id, version: e.version, data: qtData(e) }); toast("Quotation disimpan."); QT.list = null; await qtBuka(o.quo_id); qtLoad(); return true; }
    catch (x) { toast(x.message); return false; }
    finally { qtBorangKunci(false); }
  }
  async function qtStatus(ke, sebab) {
    if (ke === "MUKTAMAD" && qtBerubah() && !(await qtSimpan())) return; // perubahan terakhir disimpan dahulu
    const e = QT.edit; qtBorangKunci(true);
    try { await LIVE.api("quo.status", { quo_id: e.quo_id, version: e.version, status: ke, sebab: sebab || "" }); toast(ke === "MUKTAMAD" ? "Quotation dimuktamadkan." : "Quotation boleh disunting sekarang. Nombor kekal sama."); await qtBuka(e.quo_id); QT.list = null; qtLoad(); }
    catch (x) { toast(x.message); }
    finally { qtBorangKunci(false); }
  }
  /** Pratonton tanpa simpan: kira daripada borang (sama formula dengan server). Tiada tandatangan (draf). */
  function qtDrafUntukCetak() {
    qtBaca(); const e = QT.edit, k = qtKira(e);
    const q = Object.assign({}, e, { status: "DRAF", terma: e.terma || {}, garisMasa: (e.garisMasa || []).filter((g) => g.perkara || g.tarikh),
      bahagian: e.bahagian.map((b, bi) => ({ tajuk: b.tajuk, keterangan: b.keterangan, item: b.item.map((i, ii) => ({ na: QT_NA.test(i.harga), perkara: i.perkara, keterangan: i.keterangan, kuantiti: i.kuantiti, unit: i.unit || "", harga_sen: qtSen(i.harga) || 0, jumlah_sen: k.baris[bi][ii] })) })),
      jumlah: { kasar_sen: k.kasar, untung_sen: k.untung, jumlah_sen: k.jumlah, potongan_sen: k.pot, cukai_sen: k.cuk, lain_sen: k.lain, besar_sen: k.besar } });
    return { quo: q, syarikat: QT.cfg.syarikat };
  }
  async function qtCetak(inv) {
    let o;
    if (QT.edit.status !== "MUKTAMAD") o = qtDrafUntukCetak(); // draf: apa yang ada dalam borang sekarang, disimpan atau belum
    else { try { o = await LIVE.api("quo.get", { quo_id: QT.edit.quo_id, cetak: true }); } catch (x) { toast(x.message); return; } }
    const q = o.quo, c = Object.assign({}, o.syarikat, qtBankBerkesan(o.quo, o.syarikat)), j = q.jumlah;
    const ttSah = o.tandatangan && /^image\/(png|jpeg)$/.test(o.tandatangan.mime) && /^[A-Za-z0-9+/=]+$/.test(o.tandatangan.data);
    const ttImg = q.status === "MUKTAMAD" && ttSah ? '<img class="quo-tt" src="data:' + o.tandatangan.mime + ";base64," + o.tandatangan.data + '" alt="Tandatangan dan cop">' : '<div class="quo-tt-kosong"></div>';
    let html; QT_INV = inv || null;
    try {
    const htmlKaedah = q.jenis === "KAEDAH_3A" ? qtHtml3A(q, c, j, ttImg) : q.jenis === "KAEDAH_3B" ? qtHtml3B(q, c, j, ttImg) :
      q.jenis === "SLU_PARLIMEN" ? qtHtml3B(q, c, j, ttImg, { tajukKotak: "QUOTATION & INVOICE", perkara: "SESI LIBAT URUS", tanpaTajukPermohonan: true, tanpaPecah: true, tanpaTarikh: true }) :
      q.jenis === "LAIN_LAIN" ? qtHtml3B(q, c, j, ttImg, { perkara: qtPerkara(q) || "……………………………", pihak: q.pihakBerkuasa, tanpaTajukPermohonan: true, tanpaPecah: true }) :
      q.jenis === "SLU_PEMBANTAH" ? qtHtmlLU(q, c, j, ttImg) : "";
    html = htmlKaedah || (qtCs2(q) ? qtHtmlCs2(q, c, j, ttImg) : qtHtmlComstra(q, c, j, ttImg));
    } finally { QT_INV = null; }
    let area = document.getElementById("print-area");
    if (!area) { area = document.createElement("div"); area.id = "print-area"; document.body.appendChild(area); }
    area.innerHTML = html;
    openInfo({ title: (inv ? "Pratonton Invois: " : "Pratonton: ") + q.no_quo, body: '<div class="slip-pratonton">' + html + "</div>" + (o.tandatanganRalat ? note(o.tandatanganRalat) : "") + note("Klik Cetak, kemudian pilih 'Save as PDF'. Nama fail cadangan: " + (inv ? "INVOICE " : "QUOTATION ") + (q.jenis === "COMSTRA" ? "COMM. STRATEGY" : q.jenis === "KAEDAH_3A" ? "KAEDAH 3A" : q.jenis === "KAEDAH_3B" ? "KAEDAH 3B" : q.jenis === "SLU_PARLIMEN" ? "SESI LIBAT URUS DENGAN PARLIMEN" : q.jenis === "SLU_PEMBANTAH" ? "SESI LIBAT URUS DENGAN PEMBANTAH" : q.jenis === "LAIN_LAIN" ? qtPerkara(q) : q.jenis) + " " + (/^TETUAN\b/i.test(qtTanpaFormat(q.pelanggan.nama)) ? "" : "TETUAN ") + qtTanpaFormat(q.pelanggan.nama).toUpperCase()), actions: btn("Cetak / Simpan PDF", "gj-print", "primary") });
    modal.classList.add("modal-slip"); modal.addEventListener("close", () => modal.classList.remove("modal-slip"), { once: true });
    // Format baharu: muatkan halaman A4 pada lebar skrin (telefon)
    const pr = modal.querySelector(".slip-pratonton .qb"); if (pr) { const l = pr.parentNode.clientWidth - 32; if (l > 0 && l < 794) pr.style.zoom = String(l / 794); }
  }
  /** Invois (19/12/2026): cetakan sama dengan quotation, tajuk INVOICE, tanpa ruang pengesahan, tarikh dipilih (tidak disimpan). */
  function qtInvois() {
    openForm({ live: true, title: "Cetak Invois", submit: "Pratonton Invois", intro: note("Invois menggunakan isi quotation ini. Perkataan QUOTATION ditukar kepada INVOICE, ruang pengesahan dibuang, dan tarikh di kotak atas ikut tarikh yang dipilih. Tarikh ini tidak disimpan."),
      fields: [{ name: "tarikh", label: "Tarikh invois", type: "date", required: true, value: TODAY }],
      onSubmit: (d) => qtCetak({ tarikh: d.tarikh || TODAY }) });
  }
  /** Jadual gerak kerja quotation → Planner (19/12/2026). Sumber: calendar CS (kal) atau Tarikh Penting 3A/3B (gm). */
  const qtPlKunci = (e, perkara, tarikh) => (e.quo_id || "baru") + "|" + perkara + "|" + tarikh;
  function qtPlAda(e, perkara, tarikh) {
    if (QT.plHantar.has(qtPlKunci(e, perkara, tarikh))) return true;
    const l = LD.planner && LD.planner.aktiviti; if (!l || !e.no_quo) return false;
    return l.some((a) => a.status !== "DIBUANG" && String(a.keterangan || "").indexOf(e.no_quo) >= 0 && String(a.tajuk || "").indexOf(perkara) === 0);
  }
  const qtPlButang = (e, sumber, i, perkara, tarikh) => {
    if (!e.quo_id || !String(perkara || "").trim()) return "";
    const ada = qtPlAda(e, perkara, tarikh);
    return '<button type="button" class="btn small qt-pl' + (ada ? " sudah" : "") + '" data-action="qt-planner" data-sumber="' + sumber + '" data-i="' + i + '" title="' + (ada ? "Sudah dimasukkan ke Planner" : "Masukkan gerak kerja ini ke Planner") + '">' + (ada ? "✓ Planner" : "+ Planner") + "</button>";
  };
  function qtTarikhTeks(t) {
    const iso = []; String(t || "").replace(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/g, (m, d, b, y) => { iso.push(y + "-" + ("0" + b).slice(-2) + "-" + ("0" + d).slice(-2)); return m; });
    iso.sort(); return { mula: iso[0] || "", akhir: iso.length > 1 ? iso[iso.length - 1] : "" };
  }
  function qtKePlanner(sumber, i) {
    qtBaca(); const e = QT.edit; if (!e) return;
    const r = sumber === "kal" ? (e.kalendar || [])[i] : (e.garisMasa || [])[i]; if (!r) return;
    const perkara = String(r.perkara || "").trim(), t = sumber === "kal" ? { mula: r.tarikh || "", akhir: "" } : qtTarikhTeks(r.tarikh);
    if (qtPlAda(e, perkara, r.tarikh) && !confirm("Gerak kerja ini sudah dimasukkan ke Planner. Masukkan sekali lagi?")) return;
    const tetuan = qtTanpaFormat(e.pelanggan && e.pelanggan.nama).replace(/\s+/g, " ").trim();
    const prog = e.jenis === "COMSTRA" ? "CS" : e.jenis === "KAEDAH_3A" ? "3A" : e.jenis === "KAEDAH_3B" ? "3B" : /^SLU_/.test(e.jenis) ? "SLU" : "LAIN";
    openForm({ live: true, title: "Masuk Planner", submit: "Simpan ke Planner", intro: note("Aktiviti dicipta dalam Planner atas nama anda (status Dirancang). Boleh disunting atau dipadam kemudian dalam Planner."), fields: [
      { name: "tajuk", label: "Tajuk", required: true, full: true, maxlength: 200, value: (perkara + (tetuan ? " – " + tetuan : "")).slice(0, 200) },
      { name: "tarikh_mula", label: "Tarikh mula", type: "date", required: true, value: t.mula || TODAY },
      { name: "tarikh_akhir", label: "Tarikh akhir (pilihan)", type: "date", value: t.akhir, help: "Kosong = sama dengan tarikh mula." },
      { name: "masa_mula", label: "Masa (pilihan)", type: "time", value: "" },
      { name: "kategori", label: "Kategori", type: "select", required: true, options: PL_KAT_CIPTA.map((k) => [k, PL_KAT[k]]), value: sumber === "kal" ? "PROGRAM" : "DBKL" },
      { name: "keterangan", label: "Keterangan", type: "textarea", full: true, maxlength: 2000, value: "Daripada quotation " + (e.no_quo || "") + (e.no_ruj ? " (" + e.no_ruj + ")" : "") + (tetuan ? "\n" + tetuan : "") + (sumber === "gm" && r.tarikh ? "\nTarikh dalam quotation: " + String(r.tarikh).replace(/\s+/g, " ") : "") }
    ], onSubmit: async (d) => {
      try {
        const o = await LIVE.api("planner.save", Object.assign(d, { penerima: LIVE_USER.emel, status: "DIRANCANG", jenis_program: prog }));
        if (LD.planner && LD.planner.aktiviti && o.aktiviti) plGanti(o.aktiviti);
        QT.plHantar.add(qtPlKunci(e, perkara, r.tarikh));
        toast("Dimasukkan ke Planner (" + plJulat(d.tarikh_mula, d.tarikh_akhir || d.tarikh_mula) + ").");
      } catch (x) { toast(x.message); }
      refresh();
    } });
  }
  function qtTandatangan() {
    openForm({ live: true, title: "Imej Tandatangan + Cop", submit: "Muat Naik", intro: note("Imej ini dicetak pada quotation yang telah dimuktamadkan sahaja. Gunakan PNG berlatar putih/lutsinar."), fields: [{ name: "imej", label: "Imej (PNG/JPEG)", type: "file", required: true, full: true }],
      onSubmit: async (d) => {
        const g = d.imej; if (!g || !g.size) { toast("Sila pilih imej."); return; }
        try {
          const png = await new Promise((ok, gagal) => { const r = new FileReader(); r.onerror = () => gagal(new Error("Gagal membaca fail.")); r.onload = () => { const img = new Image(); img.onerror = () => gagal(new Error("Fail bukan gambar.")); img.onload = () => { const sk = Math.min(1, 700 / img.width); const cv = document.createElement("canvas"); cv.width = Math.round(img.width * sk); cv.height = Math.round(img.height * sk); const g2 = cv.getContext("2d"); g2.fillStyle = "#fff"; g2.fillRect(0, 0, cv.width, cv.height); g2.drawImage(img, 0, 0, cv.width, cv.height); const png = cv.toDataURL("image/png"); ok(png.length * 0.75 <= 290000 ? png : cv.toDataURL("image/jpeg", 0.9)); }; img.src = r.result; }; r.readAsDataURL(g); });
          await LIVE.api("quo.tandatangan", { mime: png.indexOf("data:image/jpeg") === 0 ? "image/jpeg" : "image/png", data: png.split(",")[1] });
          toast("Imej tandatangan disimpan."); qtReload();
        } catch (e) { toast(e.message); }
      } });
    const inp = modal.querySelector('input[type="file"]'); if (inp) inp.setAttribute("accept", "image/png,image/jpeg");
  }
  document.addEventListener("input", (ev) => { if (QT.edit && ev.target.closest("#quo-editor") && !ev.target.matches(".qt-pilih, .qt-bank-pilih")) qtKemasJumlah(); });
  document.addEventListener("change", (ev) => {
    if (!QT.edit || !ev.target.matches(".qt-bank-pilih") || ev.target.value === "") return;
    const a = (QT.cfg.syarikat.akaunBank || [])[+ev.target.value]; if (!a) return;
    qtBaca(); QT.edit.bank = { bank: a.bank, namaAkaun: a.namaAkaun }; toast("Akaun " + a.kod + " dipilih. Tekan Simpan Draf."); refresh(); qtAkaunTanya();
  });
  document.addEventListener("change", (ev) => {
    if (!QT.edit || !ev.target.matches(".qt-pilih") || !ev.target.value) return;
    const v = ev.target.value, salin = (o) => JSON.parse(JSON.stringify(o));
    qtBaca();
    const tpl = qtTemplat(QT.edit);
    if (ev.target.hasAttribute("data-qt-bahagian")) {
      if (v === "kosong") QT.edit.bahagian.push({ tajuk: "", item: [{ perkara: "", keterangan: "", kuantiti: "1", harga: "" }] });
      else {
        const ti = +v.slice(1), b = salin(tpl.bahagian[ti]); b.item.forEach((x) => { x.kuantiti = String(x.kuantiti); x.harga = String(x.harga); });
        // Letak semula di kedudukan asal: sebelum bahagian pertama yang datang selepasnya dalam templat.
        const idxT = (t) => tpl.bahagian.findIndex((y) => qtNorm(qtNamaB(y)) === qtNorm(t));
        let pos = QT.edit.bahagian.findIndex((y) => { const k = idxT(qtNamaB(y)); return k > ti; });
        if (pos < 0) pos = QT.edit.bahagian.length;
        QT.edit.bahagian.splice(pos, 0, b);
      }
    } else {
      const bi = +ev.target.getAttribute("data-qt-item"), sasar = QT.edit.bahagian[bi];
      if (!sasar) return;
      if (v === "kosong") sasar.item.push({ perkara: "", keterangan: "", kuantiti: "1", harga: "" });
      else {
        const tb = tpl.bahagian.find((b) => qtNorm(qtNamaB(b)) === qtNorm(qtNamaB(sasar)));
        const x = tb && salin(tb.item[+v.slice(1)]);
        if (x) {
          const ti = +v.slice(1), idxI = (p) => tb.item.findIndex((y) => qtNorm(y.perkara) === qtNorm(p));
          let pos = sasar.item.findIndex((y) => idxI(y.perkara) > ti);
          if (pos < 0) pos = sasar.item.length;
          sasar.item.splice(pos, 0, { perkara: x.perkara, keterangan: x.keterangan || "", kuantiti: String(x.kuantiti), harga: String(x.harga) });
        }
      }
    }
    refresh();
  });

  /* ========== Pengguna & password (mod LIVE) ========== */
  function liveChangePassword() {
    openForm({ live: true, title: "Tukar Password", submit: "Tukar Password", intro: note("Minimum 10 aksara, dengan huruf dan nombor. Sesi lain akan dilog keluar."), fields: [
      { name: "lama", label: "Password semasa", type: "password", required: true, maxlength: 200, full: true },
      { name: "baru", label: "Password baharu", type: "password", required: true, maxlength: 200, full: true },
      { name: "sah", label: "Sahkan password baharu", type: "password", required: true, maxlength: 200, full: true }
    ], onSubmit: async (d) => {
      if (d.baru !== d.sah) { toast("Pengesahan password tidak sepadan."); return; }
      try { await LIVE.api("auth.changePassword", { lama: d.lama, baru: d.baru }); toast("Password berjaya ditukar."); }
      catch (e) { toast(e.message || "Gagal menukar password."); }
    } });
  }
  function liveResetPassword(emel, nama) {
    openForm({ live: true, title: "Reset Password: " + nama, submit: "Reset Password", intro: note("Password sementara akan dijana. Pengguna wajib menukarnya semasa log masuk seterusnya, dan sesi mereka sekarang akan ditamatkan."), fields: [
      { name: "sahkan", label: "Saya akan menyampaikan password sementara kepada " + nama + " secara peribadi", type: "confirm", required: true }
    ], onSubmit: async () => {
      try {
        const o = await LIVE.api("users.resetPassword", { emel: emel });
        openInfo({ title: "Password sementara: " + o.nama, body: '<p class="small muted">Sampaikan secara peribadi (bukan dalam group). Paparan ini tidak akan ditunjukkan semula.</p><p class="temp-pw tnum">' + esc(o.passwordSementara) + "</p>" + note("Pengguna akan diminta menukar password ini semasa log masuk.") });
        LD.users = null; liveLoadUsers();
      } catch (e) { toast(e.message || "Gagal reset password."); }
    } });
  }
  function liveLoadUsers() {
    if (LD.busyUsers) return; LD.busyUsers = true;
    LIVE.api("users.list").then((o) => { LD.users = o; LD.errUsers = null; }).catch((e) => { LD.errUsers = e.message; }).finally(() => { LD.busyUsers = false; if (currentRoute() === "access") refresh(); });
  }
  function viewAccessLive() {
    const head = pageHead("Pengguna & Akses", "Senarai pengguna SCE CENTRAL. Pendaftaran akaun baharu masih dibuat oleh SUPER ADMIN.", liveTagDev);
    if (LIVE_USER.role !== "SUPER_ADMIN") return head + note("Hanya SUPER ADMIN boleh mengurus pengguna dan reset password.");
    if (LD.errUsers) return head + '<section class="panel"><div class="empty"><p>' + esc(LD.errUsers) + "</p></div></section>";
    if (!LD.users) { liveLoadUsers(); return head + '<section class="panel"><div class="empty" role="status"><p>Memuatkan pengguna…</p></div></section>'; }
    const d = LD.users;
    return head + (d.sedia ? "" : note("Reset password belum disediakan.")) +
      '<section class="panel">' + panelHead("Pengguna", d.pengguna.length + " akaun", "", liveTagDev) + table([
        { h: "Nama", r: (u) => esc(u.nama) }, { h: "Emel", r: (u) => esc(u.emel) }, { h: "Role", r: (u) => esc(LIVE.roleLabel(u.role)) }, { h: "Jawatan", r: (u) => esc(u.jawatan || "—") },
        { h: "Status", r: (u) => badge(u.status === "AKTIF" ? "Aktif" : "Tidak Aktif") },
        { h: "Password", r: (u) => (u.mestiTukar ? '<span class="badge warn">Mesti tukar</span>' : u.passwordDikemaskini ? '<span class="small muted">Ditukar ' + fmtDateTime(u.passwordDikemaskini) + "</span>" : '<span class="small muted">Asal</span>') },
        { h: "Tindakan", r: (u) => (u.emel === d.saya ? '<button type="button" class="btn small" data-action="lt-pw">Tukar password</button>' : d.sedia && u.status === "AKTIF" ? '<button type="button" class="btn small" data-action="lt-reset" data-emel="' + esc(u.emel) + '" data-nama="' + esc(u.nama) + '">Reset password</button>' : "—") }
      ], d.pengguna) + "</section>";
  }

  function viewAccess() {
    if (LIVE_USER) return viewAccessLive();
    const tabs = [].concat(can("users.manage") ? ["Pengguna"] : [], can("roles.view") ? ["Role & Permission"] : [], POLICY.audit !== "none" ? ["Audit Log"] : []);
    if (!tabs.includes(f("access.tab"))) state.filters["access.tab"] = tabs[0];
    const tab = f("access.tab");
    let body;
    if (tab === "Pengguna") {
      const lastSa = activeSuperAdmins().length <= 1;
      body = note("Perubahan role berkuat kuasa selepas sesi dimuat semula. Super Admin terakhir yang aktif dilindungi.") + table([{ h: "Nama", r: (u) => esc(u.name) + (u.name === me ? ' <span class="muted small">(anda)</span>' : "") }, { h: "Jawatan", r: (u) => esc(u.title) }, { h: "Role", r: (u) => esc(u.role) }, { h: "Status", r: (u) => badge(u.status) },
        { h: "Tindakan", r: (u) => {
          const i = D.users.indexOf(u), acts = [];
          const protectedSa = u.role === "SUPER ADMIN" && u.status === "Aktif" && lastSa;
          if (can("superadmin.manage") && u.role === "MANAGEMENT" && u.status === "Aktif") acts.push(btn("Lantik Super Admin", "appoint-sa", "small", ' id="sa-' + i + '" data-i="' + i + '"'));
          if (can("superadmin.manage") && u.role === "SUPER ADMIN" && !protectedSa) acts.push(btn("Gugur Super Admin", "remove-sa", "small", ' id="rsa-' + i + '" data-i="' + i + '"'));
          if (u.role !== "SUPER ADMIN") acts.push(btn("Tukar Role", "change-role", "small", ' id="cr-' + i + '" data-i="' + i + '"'));
          if (u.name !== me && !protectedSa) acts.push(btn(u.status === "Aktif" ? "Nyahaktif" : "Aktifkan", "toggle-user", "small", ' id="usr-' + i + '" data-i="' + i + '"'));
          if (protectedSa) acts.push('<span class="muted small">Super Admin terakhir dilindungi</span>');
          return '<div class="row-actions">' + acts.join("") + "</div>";
        } }], D.users);
    } else if (tab === "Role & Permission") {
      body = '<p class="small muted" style="margin-bottom:12px">Dijana terus daripada konfigurasi kebenaran berpusat (PERMISSIONS) yang digunakan oleh menu, laluan dan butang. MANAGEMENT tidak mewarisi kebenaran Super Admin.</p>' + table([{ h: "Kebenaran", r: (r) => esc(r[0]) }].concat(ROLES.map((role) => ({ h: role, r: (r) => esc(r[1](PERMISSIONS[role])) }))), MATRIX_ROWS) +
        '<h3 class="sub-head" style="margin-top:20px">Status Penguatkuasaan</h3>' + note("Build DEV ini tiada backend. Semua kawalan ialah simulasi frontend dan belum dikuatkuasakan oleh pelayan.") +
        table([{ h: "Kawalan", r: (r) => esc(r[0]) }, { h: "Status", r: (r) => '<span class="badge ' + (r[1] === "Simulasi frontend" ? "warn" : "bad") + '">' + esc(r[1]) + "</span>" }, { h: "Catatan", r: (r) => esc(r[2]) }], ENFORCEMENT_ROWS);
    } else {
      const all = DAL.audit(), mod = f("audit.module"), who = f("audit.user"), from = f("audit.from"), to = f("audit.to"), q = f("audit.q").toLowerCase();
      const modules = unique(all.map((a) => a.module)).sort(), actors = unique(all.map((a) => a.actor)).sort();
      const badRange = from && to && from > to;
      const rows = badRange ? [] : all.filter((a) => { const day = tzDay(a.at); return (mod === "Semua" || a.module === mod) && (who === "Semua" || a.actor === who) && (!from || day >= from) && (!to || day <= to) && (!q || (a.action + " " + a.ref + " " + a.actor + " " + a.details).toLowerCase().includes(q)); });
      const active = mod !== "Semua" || who !== "Semua" || from || to || q;
      body = note(POLICY.audit === "full" ? "Log audit ialah append-only. Tiada kawalan untuk mengubah atau memadam rekod dalam aplikasi." : "Akses terhad: rekod sesi dan pengurusan akses tidak dipaparkan. Log ialah append-only dan tidak boleh diubah atau dipadam.") +
        '<div class="toolbar audit-filters">' + searchBox("audit.q", "Cari tindakan, rujukan atau pengguna") + filterSelect("audit.module", "Modul", [["Semua", "Semua modul"]].concat(modules.map((m) => [m, m]))) + filterSelect("audit.user", "Pengguna", [["Semua", "Semua pengguna"]].concat(actors.map((m) => [m, m]))) + filterDate("audit.from", "Dari") + filterDate("audit.to", "Hingga") +
        (active ? btn("Kosongkan penapis", "audit-clear", "small") : "") + "</div>" +
        (badRange ? '<p class="field-err" role="alert">Tarikh "Dari" mesti sebelum atau sama dengan tarikh "Hingga".</p>' : '<p class="small muted" style="margin-bottom:8px">' + rows.length + " daripada " + all.length + " rekod · masa dalam GMT+8</p>") +
        table([{ h: "Masa", r: (a) => '<span class="tnum">' + fmtDateTime(a.at) + "</span>" }, { h: "Pengguna", r: (a) => esc(a.actor) + '<div class="task-meta">' + esc(a.role || "") + "</div>" }, { h: "Tindakan", r: (a) => esc(a.action) }, { h: "Modul", r: (a) => esc(a.module) }, { h: "Rujukan", r: (a) => '<span class="tnum">' + esc(a.ref) + "</span>" }, { h: "Keputusan", r: (a) => badge(a.result) }, { h: "Butiran", r: (a) => esc(a.details || "—") }], rows);
    }
    return pageHead("User & Access Management", "Akaun pengguna, role, kebenaran dan log audit.", capBtn("users.manage", "+ Pengguna Baharu", "new-user", "primary")) +
      '<section class="panel">' + panelHead(tab) + '<div class="toolbar">' + chips("access.tab", tabs) + "</div>" + body + "</section>";
  }

  /* ========== Paparan: Staff Directory ========== */
  /* ---------- Direktori Staf: pengguna sebenar (SCE-DEV-AUTH, aktif sahaja), 23/11/2026 ---------- */
  const ST = { list: null, err: null, busy: false, besar: {} };
  function stLoad() {
    if (ST.busy) return; ST.busy = true;
    LIVE.api("staff.list").then((o) => { ST.list = o.staf || []; ST.err = null; stAvatarSaya(); })
      .catch((e) => { ST.err = e.code === "TINDAKAN_TAK_SAH" ? "Direktori Staf belum aktif (backend belum dikemas kini)." : e.message; })
      .finally(() => { ST.busy = false; if (currentRoute() === "staff") refresh(); });
  }
  const stFotoHtml = (u, kelas) => (u.foto && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u.foto) ? '<img class="' + kelas + '" src="' + esc(u.foto) + '" alt="">' : esc(namaPapar(u.nama || u.emel).charAt(0).toUpperCase()));
  function stAvatarSaya() {
    const saya = (ST.list || []).find((u) => u.emel === LIVE_USER.emel), el = document.getElementById("profile-avatar");
    if (el && saya && saya.foto) { el.innerHTML = stFotoHtml(saya, "avatar-foto"); el.classList.add("ada-foto"); }
  }
  /** Baca fail gambar sebagai elemen Image. */
  function fotoImej(fail) {
    return new Promise((ok, gagal) => {
      const r = new FileReader(); r.onerror = () => gagal(new Error("Gagal membaca fail."));
      r.onload = () => { const img = new Image(); img.onerror = () => gagal(new Error("Fail bukan gambar yang boleh dibaca.")); img.onload = () => ok(img); img.src = r.result; };
      r.readAsDataURL(fail);
    });
  }
  /** Lukis potongan segi empat: k = { x, y (0..1, kedudukan), zum (1..4) }. */
  function fotoLukis(img, c, k) {
    const saiz = c.width, zum = Math.max(1, k.zum || 1), sisi = Math.min(img.width, img.height) / zum;
    const sx = (img.width - sisi) * (k.x == null ? 0.5 : k.x), sy = (img.height - sisi) * (k.y == null ? 0.5 : k.y);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, saiz, saiz); g.drawImage(img, sx, sy, sisi, sisi, 0, 0, saiz, saiz);
  }
  /** Potong segi empat (ikut laras pengguna, asal = tengah) dan mampat ke JPEG (avatar). */
  async function fotoSegi(fail, saiz, kualiti, k) {
    const img = fail instanceof Image ? fail : await fotoImej(fail), c = document.createElement("canvas"); c.width = c.height = saiz;
    fotoLukis(img, c, k || {}); return c.toDataURL("image/jpeg", kualiti);
  }
  function stFotoTukar(emel) {
    const u = (ST.list || []).find((x) => x.emel === emel); if (!u) return;
    openForm({ live: true, liveNota: "Gambar disimpan dalam SCE CENTRAL sebagai gambar kecil. Dilihat oleh semua pengguna SCE CENTRAL.", title: "Gambar profil: " + namaPapar(u.nama), submit: "Simpan gambar",
      intro: note("Pilih gambar (JPEG / PNG), kemudian laras kedudukan: seret gambar dalam bulatan atau guna gelangsar Atas/Bawah, Kiri/Kanan dan Zum."), fields: [{ name: "fail", label: "Gambar", type: "file", required: true, full: true }],
      onSubmit: async (d) => {
        const g = d.fail; if (!g || !g.size) { toast("Sila pilih gambar."); return; }
        if (!/^image\//.test(g.type)) { toast("Fail mesti gambar."); return; }
        try {
          const src = laras.img || await fotoImej(g);
          // Kecil (kad & avatar) ≤ 49,000 aksara; besar (paparan profil, ≈480px) ≤ 135,000 aksara (dipecah 3 sel di server)
          let foto = await fotoSegi(src, 240, 0.85, laras); if (foto.length > 49000) foto = await fotoSegi(src, 200, 0.7, laras);
          let besar = "";
          for (const [sz, q] of [[480, 0.88], [420, 0.8], [360, 0.72]]) { besar = await fotoSegi(src, sz, q, laras); if (besar.length <= 135000) break; besar = ""; }
          await LIVE.api("profil.foto", { emel: emel, foto: foto, foto_besar: besar }); delete ST.besar[emel]; toast("Gambar profil disimpan.");
        } catch (e) { toast(e.message); }
        ST.list = null; stLoad();
      } });
    const laras = { x: 0.5, y: 0.5, zum: 1, img: null };
    const inp = modal.querySelector('input[type="file"]'); if (!inp) return;
    inp.setAttribute("accept", "image/*");
    const kotak = document.createElement("div"); kotak.className = "foto-laras"; kotak.hidden = true;
    kotak.innerHTML = '<canvas class="foto-laras-kanvas" width="320" height="320" title="Seret untuk laras kedudukan"></canvas>' +
      '<div class="foto-laras-kawalan">' +
      '<label>Atas / Bawah<input type="range" data-k="y" min="0" max="1" step="0.01" value="0.5"></label>' +
      '<label>Kiri / Kanan<input type="range" data-k="x" min="0" max="1" step="0.01" value="0.5"></label>' +
      '<label>Zum<input type="range" data-k="zum" min="1" max="4" step="0.05" value="1"></label>' +
      '<button type="button" class="btn small foto-laras-reset">Set semula</button></div>';
    (inp.closest(".field") || inp.parentElement).after(kotak);
    const kanvas = kotak.querySelector("canvas"), gel = kotak.querySelectorAll("input[type=range]");
    const lukis = () => { if (laras.img) fotoLukis(laras.img, kanvas, laras); };
    const segerak = () => gel.forEach((r) => { r.value = laras[r.dataset.k]; });
    gel.forEach((r) => r.addEventListener("input", () => { laras[r.dataset.k] = Number(r.value); lukis(); }));
    kotak.querySelector(".foto-laras-reset").addEventListener("click", () => { laras.x = 0.5; laras.y = 0.5; laras.zum = 1; segerak(); lukis(); });
    inp.addEventListener("change", async () => {
      const f = inp.files && inp.files[0]; laras.img = null; kotak.hidden = true;
      if (!f || !/^image\//.test(f.type)) return;
      try { laras.img = await fotoImej(f); laras.x = 0.5; laras.y = 0.5; laras.zum = 1; segerak(); kotak.hidden = false; lukis(); } catch (e) { toast(e.message); }
    });
    // Seret dalam bulatan: gerak gambar ikut jari / tetikus
    let seret = null;
    kanvas.addEventListener("pointerdown", (e) => { if (!laras.img) return; seret = { px: e.clientX, py: e.clientY, x: laras.x, y: laras.y }; kanvas.setPointerCapture(e.pointerId); e.preventDefault(); });
    kanvas.addEventListener("pointermove", (e) => {
      if (!seret) return;
      const img = laras.img, sisi = Math.min(img.width, img.height) / laras.zum, skala = sisi / kanvas.getBoundingClientRect().width;
      const lebihX = img.width - sisi, lebihY = img.height - sisi;
      if (lebihX > 0) laras.x = Math.min(1, Math.max(0, seret.x - (e.clientX - seret.px) * skala / lebihX));
      if (lebihY > 0) laras.y = Math.min(1, Math.max(0, seret.y - (e.clientY - seret.py) * skala / lebihY));
      segerak(); lukis();
    });
    const tamat = () => { seret = null; };
    kanvas.addEventListener("pointerup", tamat); kanvas.addEventListener("pointercancel", tamat);
  }
  function stFotoBuang(emel) {
    const u = (ST.list || []).find((x) => x.emel === emel); if (!u) return;
    openForm({ live: true, liveNota: "Tindakan ini direkod dalam audit.", title: "Buang gambar profil?", submit: "Ya, buang gambar", fields: [{ name: "sah", label: "Saya pasti mahu membuang gambar " + namaPapar(u.nama), type: "confirm", required: true }],
      onSubmit: async () => { try { await LIVE.api("profil.foto", { emel: emel, foto: "" }); toast("Gambar dibuang."); } catch (e) { toast(e.message); } ST.list = null; stLoad(); } });
    const hantar = modal.querySelector('button[type="submit"]'); if (hantar) { hantar.classList.remove("primary"); hantar.classList.add("btn-bahaya"); }
  }
  /** Tugasan aktif seseorang (dalam skop akses pengguna semasa). */
  const stTugasanAktif = (emel) => ((LD.tasks && LD.tasks.tasks) || []).filter((t) => !["COMPLETED", "CANCELLED"].includes(t.status) && [t.primary_assignee].concat(String(t.team || "").split(",")).map((x) => x.trim().toLowerCase()).includes(emel));
  /** Profil staf: gambar besar + maklumat ringkas. */
  function stProfil(emel) {
    const u = (ST.list || []).find((x) => x.emel === emel); if (!u) return;
    const nama = namaPapar(u.nama || u.emel), sendiri = u.emel === LIVE_USER.emel;
    openInfo({ title: "Profil staf", body: '<div class="profil-staf"><div class="profil-foto' + (u.foto ? " ada-foto" : "") + '">' + stFotoHtml(u, "profil-foto-img") + "</div>" +
      '<h2 class="profil-nama">' + esc(nama) + (sendiri ? ' <span class="badge info">Anda</span>' : "") + "</h2>" +
      '<p class="profil-jawatan">' + esc(u.jawatan || "—") + "</p>" +
      '<p><span class="badge">' + esc(LIVE.roleLabel(u.role)) + "</span></p>" +
      '<p class="small"><a href="mailto:' + esc(u.emel) + '">' + esc(u.emel) + "</a></p></div>",
      actions: sendiri || LIVE_USER.role === "SUPER_ADMIN" ? btn(u.foto ? "Tukar gambar" : "+ Gambar", "st-foto", "", ' data-emel="' + esc(u.emel) + '"') : "" });
    if (!u.foto) return;
    // Gambar besar (lebih tajam) dimuat selepas modal dibuka; jika tiada (gambar lama), kekal gambar kecil
    const tukar = (src) => { const img = modal.querySelector(".profil-foto-img"); if (src && img && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)) img.src = src; };
    if (ST.besar[emel] !== undefined) { tukar(ST.besar[emel]); return; }
    LIVE.api("profil.foto.besar", { emel: emel }).then((o) => { ST.besar[emel] = (o && o.foto) || ""; tukar(ST.besar[emel]); }).catch(() => { /* kekal gambar kecil */ });
  }
  function viewStaffLive() {
    const head = pageHead("Direktori Staf", "Kakitangan Sri Cheras Enterprise yang mempunyai akaun SCE CENTRAL.", liveTagDev);
    if (ST.err) return head + '<section class="panel"><div class="empty"><p>' + esc(ST.err) + "</p></div></section>";
    if (!ST.list) { stLoad(); return head + '<section class="panel"><div class="empty" role="status"><p>Memuatkan…</p></div></section>'; }
    if (!LD.tasks && !LD.err.tasks && LIVE_USER.role !== "VIEWER") liveLoad("tasks");
    const ROLE_URUT = ["SUPER_ADMIN", "MANAGEMENT", "PROJECT_MANAGER", "STAFF", "VIEWER"];
    const roleAda = ROLE_URUT.filter((r) => ST.list.some((u) => u.role === r));
    if (!f("staff.role")) state.filters["staff.role"] = "Semua";
    const pilih = f("staff.role"), kata = f("staff.q").toLowerCase().split(/\s+/).filter(Boolean);
    const list = ST.list.filter((u) => (pilih === "Semua" || LIVE.roleLabel(u.role) === pilih) && kata.every((w) => [u.nama, u.jawatan, u.emel, LIVE.roleLabel(u.role)].join(" ").toLowerCase().includes(w)))
      .sort((a, b) => ROLE_URUT.indexOf(a.role) - ROLE_URUT.indexOf(b.role) || a.nama.localeCompare(b.nama));
    const aktif = (emel) => stTugasanAktif(emel).length;
    const nama = (u) => namaPapar(u.nama || u.emel);
    return head + '<div class="toolbar">' + searchBox("staff.q", "Cari nama, jawatan atau emel") + chips("staff.role", ["Semua"].concat(roleAda.map((r) => LIVE.roleLabel(r)))) + "</div>" +
      (list.length ? '<div class="people">' + list.map((u) => '<article class="person"><button type="button" class="avatar avatar-btn' + (u.foto ? " ada-foto" : "") + '" data-action="st-profil" data-emel="' + esc(u.emel) + '" title="Lihat profil" aria-label="Lihat profil ' + esc(nama(u)) + '">' + stFotoHtml(u, "avatar-foto") + '</button><div><h3><button type="button" class="person-nama" data-action="st-profil" data-emel="' + esc(u.emel) + '" title="Lihat profil">' + esc(nama(u)) + "</button>" +
        (u.emel === LIVE_USER.emel ? ' <span class="badge info">Anda</span>' : "") + "</h3><p>" + esc(u.jawatan || "—") + " · " + esc(LIVE.roleLabel(u.role)) + '</p><p class="small"><a href="mailto:' + esc(u.emel) + '">' + esc(u.emel) + "</a></p>" +
        (LD.tasks && u.role !== "VIEWER" ? '<p class="small muted">' + aktif(u.emel) + " tugasan aktif</p>" : "") +
        (u.emel === LIVE_USER.emel || LIVE_USER.role === "SUPER_ADMIN" ? '<p class="person-aksi">' + btn(u.foto ? "Tukar gambar" : "+ Gambar", "st-foto", "small", ' data-emel="' + esc(u.emel) + '"') + (u.foto ? btn("Buang", "st-foto-buang", "small btn-buang", ' data-emel="' + esc(u.emel) + '"') : "") + "</p>" : "") + "</div></article>").join("") + "</div>"
        : empty("Tiada kakitangan sepadan."));
  }
  function viewStaff() {
    if (LIVE_USER) return viewStaffLive();
    const dp = f("staff.dept"), q = f("staff.q").toLowerCase(), users = DAL.users();
    const rows = users.filter((s) => (dp === "Semua" || s.dept === dp) && (!q || (s.name + s.title).toLowerCase().includes(q)));
    return pageHead("Staff Directory", "Direktori kakitangan mengikut jabatan.", "") +
      '<div class="toolbar">' + searchBox("staff.q", "Cari nama atau jawatan") + chips("staff.dept", ["Semua"].concat(unique(users.map((u) => u.dept)))) + demoTag + "</div>" +
      (rows.length ? '<div class="people">' + rows.map((s) => '<article class="person"><span class="avatar" aria-hidden="true">' + esc(s.name.charAt(0)) + "</span><div><h3>" + esc(s.name) + "</h3><p>" + esc(s.title) + " · " + esc(s.dept) + "</p><p>" + esc(s.email) + "</p></div></article>").join("") + "</div>" : '<section class="panel">' + empty("Tiada staf sepadan dengan carian ini.") + "</section>");
  }

  /* ========== Paparan: Notification Centre ========== */
  function viewNotifications() {
    const all = DAL.notifications(), v = f("notifications.view"), rows = all.filter((n) => v === "Semua" || !n.readBy.includes(me));
    return pageHead("Notification Centre", "Notifikasi yang ditujukan kepada anda sahaja.", btn("Tandai semua dibaca", "read-all")) +
      '<section class="panel">' + panelHead("Notifikasi", all.filter((n) => !n.readBy.includes(me)).length + " belum dibaca") + note("Saluran emel ialah placeholder DEV dan belum disambung. Tiada emel dihantar.") + '<div class="toolbar">' + chips("notifications.view", ["Semua", "Belum Dibaca"]) + "</div>" +
      table([{ h: "Masa", r: (n) => '<span class="tnum">' + fmtDateTime(n.at) + "</span>" }, { h: "Notifikasi", r: (n) => '<button type="button" class="text-link" data-action="open-notif" data-id="' + esc(n.id) + '">' + esc(n.title) + '</button><div class="task-meta">' + esc(n.sub) + "</div>" }, { h: "Saluran", r: () => 'In-App · <span class="muted">Emel belum disambung</span>' }, { h: "Status", r: (n) => badge(n.readBy.includes(me) ? "Dibaca" : "Belum Dibaca") }], rows, empty("Tiada notifikasi.")) + "</section>";
  }

  /* ========== Paparan: Company Settings ========== */
  function viewSettings() {
    const s = D.settings;
    const check = (name, label) => '<label class="check-row"><input type="checkbox" name="' + name + '"' + (s[name] ? " checked" : "") + "> " + esc(label) + "</label>";
    return pageHead("Company Settings", "Tetapan paparan dan ambang amaran untuk build DEV ini.", "") +
      '<section class="panel">' + panelHead("Tetapan Umum", "Disimpan dalam sesi tab ini sahaja") +
      '<form id="settings-form" data-submit="settings" novalidate><div class="form-grid">' +
      '<div class="field full"><label for="set-company">Nama syarikat <span class="req">*</span></label><input id="set-company" name="company" required maxlength="80" value="' + esc(s.company) + '"><span class="field-err" hidden></span></div>' +
      '<div class="field"><label for="set-permit">Amaran permit (hari sebelum tamat) <span class="req">*</span></label><input id="set-permit" name="permitDays" type="number" required min="1" max="365" value="' + s.permitDays + '"><span class="field-err" hidden></span></div>' +
      (can("finance.view") ? '<div class="field"><label for="set-budget">Amaran belanjawan (% digunakan) <span class="req">*</span></label><input id="set-budget" name="budgetWarn" type="number" required min="1" max="100" value="' + s.budgetWarn + '"><span class="field-err" hidden></span></div>' : "") +
      '<div class="field"><label for="set-tz">Zon waktu</label><input id="set-tz" value="GMT+8 (Asia/Kuala_Lumpur)" disabled></div>' +
      '<div class="field"><label for="set-cur">Mata wang</label><input id="set-cur" value="Ringgit Malaysia (RM)" disabled></div>' +
      '<div class="field full"><span class="field-label">Notifikasi dalam aplikasi</span>' + check("notifTasks", "Tugasan dan tarikh akhir") + check("notifPermits", "Permit hampir tamat") + check("notifEvents", "Event dalam 3 hari") + "</div>" +
      '<div class="field full"><span class="field-label">Saluran emel</span><span class="field-help">Belum disambung. Placeholder DEV sahaja; tiada emel dihantar. WhatsApp tidak dilaksanakan.</span></div>' +
      '</div><div style="margin-top:20px"><button type="submit" class="btn primary">Simpan Tetapan</button></div></form></section>';
  }

  /* ========== Tarikh hh/bb/tttt (tidak bergantung pada bahasa Windows) ========== */
  const isoKeHbt = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; };
  function hbtKeIso(s) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(s || "").trim());
    if (!m) return "";
    const h = +m[1], b = +m[2], t = +m[3], d = new Date(Date.UTC(t, b - 1, h));
    if (d.getUTCFullYear() !== t || d.getUTCMonth() !== b - 1 || d.getUTCDate() !== h) return "";
    return t + "-" + String(b).padStart(2, "0") + "-" + String(h).padStart(2, "0");
  }
  const nilaiTarikh = (el) => (el && el.hasAttribute("data-tarikh") ? hbtKeIso(el.value) : el ? el.value : "");
  /** Kotak tarikh: teks hh/bb/tttt + pemilih kalendar tersembunyi. `attrs` mengandungi name / data-q. */
  const tarikhHtml = (attrs, iso, dis) => '<span class="tarikh-wrap"><input type="text" ' + attrs + ' data-tarikh inputmode="numeric" placeholder="hh/bb/tttt" maxlength="10" autocomplete="off" value="' + esc(isoKeHbt(iso)) + '"' + (dis || "") + '>' +
    '<input type="date" class="tarikh-pick" tabindex="-1" aria-hidden="true" value="' + esc(iso || "") + '"' + (dis || "") + '><button type="button" class="tarikh-btn" data-tarikh-btn aria-label="Pilih tarikh dari kalendar"' + (dis || "") + ">📅</button></span>";
  // Taip "21112026" → "21/11/2026" secara automatik
  document.addEventListener("input", (ev) => {
    const el = ev.target;
    if (!el.matches || !el.matches("[data-tarikh]") || ev.inputType === "deleteContentBackward") return;
    const d = el.value.replace(/\D/g, "").slice(0, 8);
    const f = d.length > 4 ? d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4) : d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2) : d;
    if (f !== el.value) el.value = f;
  }, true);
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest && ev.target.closest("[data-tarikh-btn]"); if (!b) return;
    const p = b.parentNode.querySelector(".tarikh-pick"), t = b.parentNode.querySelector("[data-tarikh]");
    if (!p) return;
    p.value = hbtKeIso(t.value) || "";
    try { p.showPicker(); } catch (e) { p.focus(); p.click(); }
  });
  document.addEventListener("change", (ev) => {
    if (!ev.target.matches || !ev.target.matches(".tarikh-pick")) return;
    const t = ev.target.parentNode.querySelector("[data-tarikh]");
    if (t && ev.target.value) { t.value = isoKeHbt(ev.target.value); t.dispatchEvent(new Event("input", { bubbles: true })); t.dispatchEvent(new Event("change", { bubbles: true })); }
  });
  /** "AMIRAH AININ BINTI AMRAN" → "Amirah Ainin binti Amran"; "DR. AMIR" → "Dr. Amir". */
  function namaPapar(nama) {
    const s = String(nama || "").trim();
    if (!s || s.indexOf("@") >= 0) return s;
    const kecil = ["bin", "binti", "bt", "bte", "a/l", "a/p", "van", "de", "dan"];
    return s.toLowerCase().split(/\s+/).map((w) => (kecil.indexOf(w) >= 0 ? w : w.replace(/(^|[-'(./])([a-z])/g, (m, a, b) => a + b.toUpperCase()))).join(" ");
  }

  /* ========== Planner (16/12/2026): Overview, Calendar, Tasks & Activities, Project Timeline ==========
   * Projek, tugasan, program dan signboard dibaca daripada sumber sedia ada (pjSemua, tasks.list); tidak disalin.
   * Hanya aktiviti sendiri (mesyuarat, lawatan tapak…) disimpan melalui planner.save (tab PLANNER). Butiran: docs/AUDIT-PLANNER.md */
  const PL_KAT = { MESYUARAT: "Mesyuarat", LAWATAN: "Lawatan Tapak", PROGRAM: "Program", DBKL: "DBKL", SUBMISSION: "Submission", TUGASAN: "Tugasan", PROJEK: "Sasaran Projek", LAIN: "Lain-lain" };
  const PL_KAT_CIPTA = ["MESYUARAT", "LAWATAN", "PROGRAM", "DBKL", "SUBMISSION", "LAIN"];
  const PL_STATUS = { DIRANCANG: ["Dirancang", "pl-st pl-s-DIRANCANG"], BERJALAN: ["Berjalan", "pl-st pl-s-BERJALAN"], SELESAI: ["Selesai", "pl-st pl-s-SELESAI"], DITANGGUH: ["Ditangguh", "pl-st pl-s-DITANGGUH"], BATAL: ["Batal", "pl-st pl-s-BATAL"] };
  /** Kategori program (16/12/2026, pemilik). Aktiviti: dipilih dalam borang; jika kosong, ikut jenis projek yang dipautkan. */
  const PL_PROG = { CS: "Communication Strategy", "3A": "Kaedah 3A", "3B": "Kaedah 3B", SLU: "SLU", LAIN: "Lain-lain projek" };
  const PL_PROG_PJ = { COMSTRA: "CS", SLU: "SLU", "SLU PARLIMEN": "SLU", "SIGNBOARD 3A": "3A", "SIGNBOARD 3B": "3B" };
  const PL_TAB = ["Overview", "Calendar", "Tasks & Activities", "Project Timeline"];
  const PL_HARI = ["Isn", "Sel", "Rab", "Kha", "Jum", "Sab", "Ahd"];
  const PL = { item: {}, projek: [], seret: "", dari: "" };
  const plTambah = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const plTambahBulan = (s, n) => { const d = new Date(s.slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return iso(d); };
  const plIsnin = (s) => plTambah(s, -((new Date(s + "T00:00:00Z").getUTCDay() + 6) % 7));
  const plNamaHari = (s) => DAYS[new Date(s + "T00:00:00Z").getUTCDay()];
  const plTarikhPendek = (s) => +s.slice(8, 10) + " " + MONTHS[+s.slice(5, 7) - 1];
  const plBadge = (x) => '<span class="badge ' + x[1] + '">' + esc(x[0]) + "</span>";
  const plKat = (k) => '<span class="pl-kat pl-k-' + k + '"><i aria-hidden="true"></i><span>' + esc(PL_KAT[k]) + "</span></span>";
  const plJulat = (a, b) => (a === b ? isoKeHbt(a) : isoKeHbt(a) + " – " + isoKeHbt(b));
  const plEmel = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

  function plMuat() {
    ["program", "order", "tasks", "planner"].forEach((k) => { if (!LD[k] && !LD.err[k]) liveLoad(k); });
    if (PJ.meta === null && !PJ.busy) pjLoad();
  }
  const plSedia = () => ["program", "order", "tasks", "planner"].every((k) => LD[k] || LD.err[k]) && PJ.meta !== null;
  const plRalat = (kinds) => kinds.filter((k) => LD.err[k]).map((k) => '<div class="pl-ralat" role="alert"><span><span>' + esc({ program: "Program", order: "Signboard", tasks: "Tugasan", planner: "Aktiviti" }[k]) + "</span>: <span>" + esc(LD.err[k]) + "</span></span>" + btn("Cuba lagi", "live-reload", "small", ' data-kind="' + k + '"') + "</div>").join("");

  /** Satu bentuk untuk semua sumber. lewat = tarikh akhir sudah lepas dan belum selesai (tugasan, aktiviti, sasaran projek sahaja). */
  function plItem() {
    const out = [], pj = pjSemua(), nama = {}, jenis = {}; pj.forEach((p) => { nama[p.ref] = p.nama; jenis[p.ref] = PL_PROG_PJ[p.jenis] || "LAIN"; });
    const tambah = (x) => { x.batal = !!x.batal; x.siap = !!x.siap; x.terbuka = !x.siap && !x.batal; x.lewat = !!x.adaHad && x.terbuka && x.akhir < TODAY; x.projekNama = x.projek ? nama[x.projek] || x.projek : ""; x.prog = (x.src && x.src.jenis_program) || jenis[x.projek] || ""; out.push(x); };
    ((LD.planner && LD.planner.aktiviti) || []).forEach((a) => tambah({ key: a.aktiviti_id, sumber: "aktiviti", kat: PL_KAT[a.kategori] ? a.kategori : "LAIN", tajuk: a.tajuk, mula: a.tarikh_mula, akhir: a.tarikh_akhir || a.tarikh_mula, masa: a.masa_mula, masaTamat: a.masa_tamat,
      lokasi: a.lokasi, orang: [a.penerima], orangNama: a.nama.penerima, projek: a.project_id, statusHtml: plBadge(PL_STATUS[a.status] || [a.status, "neutral"]), siap: a.status === "SELESAI", batal: ["BATAL", "DITANGGUH"].includes(a.status), adaHad: true, src: a }));
    ((LD.tasks && LD.tasks.tasks) || []).filter((t) => t.due_date && t.status !== "CANCELLED").forEach((t) => tambah({ key: t.task_id, sumber: "tugasan", kat: "TUGASAN", tajuk: t.title, mula: t.due_date, akhir: t.due_date, mulaAsal: t.start_date,
      orang: [t.primary_assignee].concat(plEmel(t.team)), orangNama: t.nama.primary, projek: t.project_id, statusHtml: ltBadge(t), siap: t.status === "COMPLETED", adaHad: true }));
    pj.forEach((p) => {
      const asas = { sumber: "projek", orang: [p.pmEmel], orangNama: p.pm, projek: p.ref };
      if (p.asal === "program" && p.tarikh) tambah(Object.assign({}, asas, { key: "E:" + p.ref, kat: "PROGRAM", tajuk: p.nama, sub: PJ_JENIS[p.jenis] || p.jenis, mula: p.tarikh, akhir: p.tarikh, lokasi: p.lokasi, statusHtml: katBadge(p.src.kategori), siap: p.tahapEff.event === "siap", batal: ["Batal", "Ditangguh"].includes(p.src.kategori) || p.status === "BATAL" }));
      if (p.asal === "order" && p.tarikh) tambah(Object.assign({}, asas, { key: "E:" + p.ref, kat: "DBKL", tajuk: "Pemasangan signboard: " + p.nama, mula: p.tarikh, akhir: p.tarikh, lokasi: p.lokasi, statusHtml: pjBadge(p.status), siap: p.status === "SELESAI", batal: p.status === "BATAL" }));
      if (p.sasaran) tambah(Object.assign({}, asas, { key: "S:" + p.ref, kat: "PROJEK", tajuk: "Sasaran siap: " + p.nama, mula: p.sasaran, akhir: p.sasaran, statusHtml: pjBadge(p.status), siap: p.status === "SELESAI", batal: ["BATAL", "DITANGGUH"].includes(p.status), adaHad: true }));
    });
    out.sort((a, b) => a.mula.localeCompare(b.mula) || (a.masa || "").localeCompare(b.masa || "") || a.tajuk.localeCompare(b.tajuk));
    PL.item = {}; out.forEach((x) => { PL.item[x.key] = x; }); PL.projek = pj;
    return out;
  }
  const plPada = (list, d) => list.filter((x) => x.mula <= d && x.akhir >= d);
  const plAkan = (x, n) => x.terbuka && x.mula > TODAY && x.mula <= plus(n);
  const plTapis = (list) => { const k = f("pl.kat") || "Semua", o = f("pl.orang"), g = f("pl.prog"); return list.filter((x) => (k === "Semua" || x.kat === k) && (!g || x.prog === g) && (!o || x.orang.includes(o))); };
  const plBoleh = () => !!(LD.planner && LD.planner.bolehCipta);
  /** Penapis orang. Nama: senarai pengguna (SA/MG/PM) atau rekod yang boleh dilihat. Angka = tugasan + aktiviti terbuka (beban kerja). */
  function plOrangPilihan(list) {
    const n = {}; ((LD.planner && LD.planner.pengguna) || []).forEach((u) => { n[u.emel] = u.nama; });
    list.forEach((x) => { if (x.orang[0] && !n[x.orang[0]]) n[x.orang[0]] = x.orangNama || x.orang[0]; });
    const kira = (e) => list.filter((x) => x.terbuka && x.sumber !== "projek" && x.orang.includes(e)).length;
    return [["", "Semua orang"]].concat(Object.keys(n).map((e) => [e, namaPapar(n[e]), kira(e)]).sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1])).map(([e, l, k]) => [e, l + " · " + k + " terbuka"]));
  }
  const plPenapis = (list) => { if (!f("pl.kat")) state.filters["pl.kat"] = "Semua"; return '<div class="toolbar">' + chips("pl.kat", [["Semua", "Semua"]].concat(Object.keys(PL_KAT).map((k) => [k, PL_KAT[k]]))) + filterSelect("pl.prog", "Kategori program", [["", "Semua program"]].concat(Object.entries(PL_PROG))) + filterSelect("pl.orang", "Orang", plOrangPilihan(list)) + "</div>"; };

  function viewPlanner() {
    if (!LIVE_USER) return viewDenied();
    plMuat();
    if (!PL_TAB.includes(f("pl.tab"))) state.filters["pl.tab"] = PL_TAB[0];
    const tab = f("pl.tab"), list = plItem(), tiada = /^Tindakan/i.test(LD.err.planner || "");
    const tabs = '<div class="pl-tabs" role="group" aria-label="Paparan Planner">' + PL_TAB.map((t, i) => '<button type="button" id="pl-tab-' + i + '" class="pl-tab" data-action="pl-tab" data-id="' + esc(t) + '" aria-pressed="' + (t === tab) + '">' + esc(t) + "</button>").join("") + "</div>";
    return '<div class="pl">' + pageHead("Planner", "Jadual, tugasan dan projek SCE di satu tempat.", plBoleh() ? btn("+ Aktiviti Baharu", "pl-baru", "primary") : "") + tabs +
      (tiada ? note("Aktiviti Planner akan aktif selepas backend dikemas kini. Projek, tugasan dan program di bawah ialah rekod sebenar.") : "") + plRalat(["program", "order", "tasks"].concat(tiada ? [] : ["planner"])) +
      (PJ.err ? note("Maklumat tambahan projek tidak dapat dimuatkan: " + PJ.err) : "") + (plSedia() ? "" : '<p class="pl-muat small" role="status">Memuatkan rekod…</p>') +
      ({ Overview: plOverview, Calendar: plKalendar, "Tasks & Activities": plSenarai, "Project Timeline": plTimeline }[tab])(list) + "</div>";
  }

  /* ---------- Overview ---------- */
  const plMasa = (x) => (x.masa ? esc(x.masa) + (x.masaTamat ? "<small>" + esc(x.masaTamat) + "</small>" : "") : "<small>Sepanjang hari</small>");
  const plBaris = (x, kiri, kanan) => '<li class="pl-baris pl-k-' + x.kat + '"><span class="pl-baris-kiri tnum">' + kiri + '</span><i class="pl-garis" aria-hidden="true"></i><div class="pl-baris-isi"><button type="button" class="pl-tajuk" data-action="pl-buka" data-id="' + esc(x.key) + '">' + esc(x.tajuk) + '</button><span class="small muted pl-sub"><span>' + esc(PL_KAT[x.kat]) + "</span>" + (x.prog && !x.sub ? "<span>" + esc(PL_PROG[x.prog]) + "</span>" : "") +
    [x.sub, x.lokasi, x.sumber === "projek" ? "" : x.projekNama, x.orangNama ? namaPapar(x.orangNama) : ""].filter(Boolean).map((s) => "<span>" + esc(s) + "</span>").join("") + "</span></div>" + (kanan || "") + "</li>";
  /** Kemajuan projek. Signboard: bahan lengkap (sama dengan Dashboard); lain-lain: kemajuan modul Projects. */
  function plKemajuan(p) {
    if (p.asal === "order" && p.src.lengkap) { const b = sbBahan(p.src); return pct(b.filter((x) => x.ada).length, b.length); }
    return p.kemajuan || 0;
  }
  function plOverview(list) {
    const sedia = plSedia(), hari = [7, 14, 30].includes(+f("pl.hari")) ? +f("pl.hari") : 7;
    const pjAktif = PL.projek.filter((p) => !["SELESAI", "BATAL"].includes(p.status)), tb = ((LD.tasks && LD.tasks.tasks) || []).filter((t) => !["COMPLETED", "CANCELLED"].includes(t.status));
    const hariIni = plPada(list, TODAY).filter((x) => !x.batal), tujuh = list.filter((x) => plAkan(x, 7)), akan = list.filter((x) => plAkan(x, hari)), lewat = list.filter((x) => x.lewat);
    const asal = { "pl.tab": "Tasks & Activities", "pl.kat": "Semua", "pl.orang": "", "pl.q": "" }, n = (v, ok) => (ok ? v : null);
    const kpi = '<div class="pl-kpi">' +
      ccKpi({ label: "Projek aktif", nilai: n(pjAktif.length, LD.program && LD.order && PJ.meta !== null), nada: "aksen", route: "projects", penapis: { "pj.status": "Aktif", "pj.jenis": "Semua", "pj.q": "" }, sub: "Program, signboard dan manual" }) +
      ccKpi({ label: "7 hari akan datang", nilai: n(tujuh.length, sedia), nada: "info", route: "planner", penapis: Object.assign({}, asal, { "pl.st": "Akan datang" }), sub: "Aktiviti, program dan tarikh akhir" }) +
      ccKpi({ label: "Tugasan terbuka", nilai: n(tb.length, LD.tasks), nada: "warn", route: "tasks", penapis: { "lt.view": "Semua", "lt.q": "" }, sub: "Belum selesai" }) +
      ccKpi({ label: "Lewat", nilai: n(lewat.length, sedia), nada: lewat.length ? "bad" : "good", route: "planner", penapis: Object.assign({}, asal, { "pl.st": "Lewat" }), sub: "Tugasan, aktiviti dan sasaran projek" }) + "</div>";
    const kad = (id, tajuk, kanan, isi) => '<section class="cc-kad" aria-labelledby="' + id + '"><div class="pl-kad-kepala"><h2 id="' + id + '">' + esc(tajuk) + "</h2>" + (kanan || "") + "</div>" + isi + "</section>";
    const muat = (isi) => (sedia ? isi : ccRangka(4)), pergi = (tab, st, label) => '<button type="button" class="text-link small" data-action="pl-pergi" data-id="' + esc(tab) + '" data-b="' + esc(st) + '">' + esc(label) + "</button>";
    const had = list.filter((x) => x.adaHad && x.terbuka && (x.lewat || (x.akhir <= plus(14) && (x.sumber !== "aktiviti" || x.kat === "SUBMISSION")))).sort((a, b) => a.akhir.localeCompare(b.akhir));
    const beza = (x) => { const d = diffDays(x.akhir, TODAY); return d < 0 ? ["Lewat " + -d + " hari", "bad"] : d === 0 ? ["Hari ini", "warn"] : d === 1 ? ["Esok", "warn"] : [d + " hari lagi", d <= 3 ? "warn" : "neutral"]; };
    const hour = +new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date());
    const projek = pjAktif.slice().sort((a, b) => (a.sasaran || "9").localeCompare(b.sasaran || "9") || (b.tarikh || "").localeCompare(a.tarikh || "")), c = plCur();
    const tempoh = '<select id="pl-hari-pilih" class="inline-select pl-kecil" aria-label="Tempoh akan datang" data-change="filter" data-key="pl.hari">' + [7, 14, 30].map((d) => '<option value="' + d + '"' + (d === hari ? " selected" : "") + ">" + d + " hari</option>").join("") + "</select>";
    return '<div class="dash-cc"><p class="pl-salam"><b>' + (hour < 12 ? "Selamat Pagi" : hour < 14 ? "Selamat Tengah Hari" : hour < 19 ? "Selamat Petang" : "Selamat Malam") + ", " + esc(namaPapar(LIVE_USER.nama || LIVE_USER.emel)) + '</b><span class="muted">' + plNamaHari(TODAY) + ", " + fmtDate(TODAY) + "</span></p>" + kpi +
      '<div class="pl-tiga">' +
      kad("pl-h1", "Hari Ini", "", muat(hariIni.length ? '<ul class="pl-senarai">' + hariIni.slice(0, 6).map((x) => plBaris(x, plMasa(x))).join("") + "</ul>" + (hariIni.length > 6 ? '<button type="button" class="pl-lagi" data-action="pl-hari" data-id="' + TODAY + '">+' + (hariIni.length - 6) + " lagi</button>" : "") : ccKosong("Tiada jadual hari ini."))) +
      kad("pl-h2", MONTHS_FULL[+c.slice(5, 7) - 1] + " " + c.slice(0, 4), plNav("Bulan"), plBulan(list, true)) +
      kad("pl-h3", "Akan Datang", tempoh, muat(akan.length ? '<ul class="pl-senarai">' + akan.slice(0, 6).map((x) => plBaris(x, "<b>" + +x.mula.slice(8, 10) + "</b><small>" + MONTHS[+x.mula.slice(5, 7) - 1] + "</small>")).join("") + "</ul>" + (akan.length > 6 ? pergi("Calendar", "Agenda", "+" + (akan.length - 6) + " lagi dalam Agenda") : "") : ccKosong("Tiada jadual dalam tempoh ini."))) + "</div>" +
      '<div class="pl-dua">' +
      kad("pl-h4", "Projek Aktif", pergi("Project Timeline", "", "Lihat timeline"), muat(projek.length ? '<ul class="pl-projek">' + projek.slice(0, 5).map((p) => '<li><button type="button" class="pl-tajuk" data-action="pj-buka" data-ref="' + esc(p.ref) + '">' + esc(p.nama) + '</button><span class="small muted">' + esc(PJ_JENIS[p.jenis] || p.jenis) + "</span>" + progress(plKemajuan(p), "") + "</li>").join("") + "</ul>" : ccKosong("Tiada projek aktif."))) +
      kad("pl-h5", "Tarikh Akhir Terdekat", lewat.length ? pergi("Tasks & Activities", "Lewat", "Lihat yang lewat") : "", muat(had.length ? '<ul class="pl-had">' + had.slice(0, 5).map((x) => '<li class="pl-k-' + x.kat + '"><div><button type="button" class="pl-tajuk" data-action="pl-buka" data-id="' + esc(x.key) + '">' + esc(x.tajuk) + '</button><span class="small muted">' + esc(isoKeHbt(x.akhir)) + (x.orangNama ? " · " + esc(namaPapar(x.orangNama)) : "") + "</span></div>" + plBadge(beza(x)) + "</li>").join("") + "</ul>" : ccKosong("Tiada tarikh akhir dalam 14 hari."))) + "</div></div>";
  }

  /* ---------- Calendar ---------- */
  const plCur = () => f("pl.cur") || TODAY;
  const plNav = (v) => '<div class="pl-nav"><button type="button" class="icon-btn" id="pl-prev" data-action="pl-gerak" data-id="-1" data-b="' + v + '" aria-label="Sebelum">' + icon("left") + '</button><button type="button" class="icon-btn" id="pl-next" data-action="pl-gerak" data-id="1" data-b="' + v + '" aria-label="Selepas">' + icon("right") + "</button></div>";
  const plCip = (x) => '<button type="button" class="pl-cip pl-k-' + x.kat + (x.batal ? " batal" : x.siap ? " siap" : "") + '" data-action="pl-buka" data-id="' + esc(x.key) + '"' + (x.src && x.src.bolehSunting ? ' draggable="true"' : "") + ' title="' + esc((x.masa ? x.masa + " " : "") + x.tajuk) + '">' + (x.masa ? '<span class="tnum">' + esc(x.masa) + "</span> " : "") + esc(x.tajuk) + "</button>";
  function plBulan(list, mini) {
    const c = plCur(), bulan = c.slice(0, 7), akhir = plTambah(plTambahBulan(c, 1), -1), hujung = plTambah(plIsnin(akhir), 6);
    let h = '<div class="pl-bulan' + (mini ? " mini" : "") + '">' + PL_HARI.map((d) => '<div class="pl-dow">' + d + "</div>").join("");
    for (let d = plIsnin(bulan + "-01"); d <= hujung; d = plTambah(d, 1)) {
      const it = plPada(list, d), kat = unique(it.filter((x) => !x.batal).map((x) => x.kat));
      h += '<div class="pl-sel' + (d.slice(0, 7) !== bulan ? " luar" : "") + (d === TODAY ? " kini" : "") + '" data-pl-hari="' + d + '"><button type="button" class="pl-no" data-action="pl-hari" data-id="' + d + '" aria-label="' + esc(plNamaHari(d) + ", " + fmtDate(d) + " · " + it.length + " jadual") + '"><span>' + +d.slice(8) + "</span></button>" +
        '<span class="pl-titik" aria-hidden="true">' + kat.slice(0, 4).map((k) => '<i class="pl-k-' + k + '"></i>').join("") + "</span>" +
        (mini ? "" : it.slice(0, 3).map(plCip).join("") + (it.length > 3 ? '<button type="button" class="pl-lagi" data-action="pl-hari" data-id="' + d + '" data-b="lagi">+' + (it.length - 3) + " lagi</button>" : "")) + "</div>";
    }
    return h + "</div>";
  }
  function plKalendar(semua) {
    if (!["Bulan", "Minggu", "Agenda"].includes(f("pl.view"))) state.filters["pl.view"] = "Bulan";
    const v = f("pl.view"), c = plCur(), list = plTapis(semua), a = v === "Minggu" ? plIsnin(c) : c, b = plTambah(a, v === "Minggu" ? 6 : 29);
    const tajuk = v === "Bulan" ? MONTHS_FULL[+c.slice(5, 7) - 1] + " " + c.slice(0, 4) : plTarikhPendek(a) + " – " + plTarikhPendek(b) + " " + b.slice(0, 4);
    let isi = "";
    if (v === "Bulan") isi = plBulan(list, false);
    else if (v === "Minggu") {
      isi = '<div class="pl-minggu">';
      for (let i = 0; i < 7; i++) { const d = plTambah(a, i), it = plPada(list, d); isi += '<div class="pl-sel' + (d === TODAY ? " kini" : "") + '" data-pl-hari="' + d + '"><button type="button" class="pl-no" data-action="pl-hari" data-id="' + d + '" aria-label="' + esc(plNamaHari(d) + ", " + fmtDate(d) + " · " + it.length + " jadual") + '"><small>' + PL_HARI[i] + "</small><span>" + +d.slice(8) + "</span></button>" + (it.map(plCip).join("") || '<span class="small muted pl-tiada" aria-hidden="true">—</span>') + "</div>"; }
      isi += "</div>";
    } else {
      for (let d = a; d <= b; d = plTambah(d, 1)) { const it = plPada(list, d); if (it.length) isi += '<section class="pl-agenda-hari' + (d === TODAY ? " kini" : "") + '"><h3>' + plNamaHari(d) + ", " + fmtDate(d) + '</h3><ul class="pl-senarai">' + it.map((x) => plBaris(x, plMasa(x), x.statusHtml)).join("") + "</ul></section>"; }
      if (!isi) isi = plSedia() ? empty("Tiada jadual dalam 30 hari ini untuk penapis yang dipilih.") : ccRangka(5);
    }
    return '<section class="panel dash-cc"><div class="pl-kal-kepala">' + plNav(v) + '<h2 class="pl-kal-tajuk" aria-live="polite">' + esc(tajuk) + "</h2>" + btn("Hari Ini", "pl-kini", "small") + '<span class="pl-jarak"></span>' + chips("pl.view", ["Bulan", "Minggu", "Agenda"]) + "</div>" + plPenapis(semua) + isi +
      (v !== "Agenda" && plBoleh() ? '<p class="small muted pl-petua">Klik nombor tarikh untuk lihat atau tambah aktiviti. Aktiviti Planner boleh diseret ke tarikh lain.</p>' : "") + "</section>";
  }
  function plHariBuka(d) {
    const it = plPada(plItem(), d);
    openInfo({ title: plNamaHari(d) + ", " + fmtDate(d), actions: plBoleh() ? btn("+ Aktiviti", "pl-baru", "primary", ' data-b="' + d + '"') + " " : "",
      body: '<div class="dash-cc">' + (it.length ? '<ul class="pl-senarai">' + it.map((x) => plBaris(x, plMasa(x), x.statusHtml)).join("") + "</ul>" : ccKosong("Tiada jadual pada hari ini.")) + "</div>" });
  }

  /* ---------- Tasks & Activities ---------- */
  function plSenarai(semua) {
    const pilihan = ["Terbuka", "Hari ini", "Akan datang", "Lewat", "Selesai", "Semua"]; if (!pilihan.includes(f("pl.st"))) state.filters["pl.st"] = "Terbuka";
    const st = f("pl.st"), kata = f("pl.q").toLowerCase().split(/\s+/).filter(Boolean);
    const padan = { Semua: () => true, Terbuka: (x) => x.terbuka, "Hari ini": (x) => !x.batal && x.mula <= TODAY && x.akhir >= TODAY, "Akan datang": (x) => plAkan(x, 7), Lewat: (x) => x.lewat, Selesai: (x) => x.siap }[st];
    const list = plTapis(semua).filter((x) => padan(x) && kata.every((w) => [x.key, x.tajuk, x.projekNama, x.orangNama, x.lokasi, PL_KAT[x.kat], PL_PROG[x.prog], x.src && x.src.pic_nama].concat(((x.src && x.src.hadir) || []).map((h) => h.nama)).join(" ").toLowerCase().includes(w)));
    list.sort((a, b) => (["Selesai", "Semua"].includes(st) ? b.akhir.localeCompare(a.akhir) : a.akhir.localeCompare(b.akhir)));
    const tarikh = (d) => '<span class="tnum">' + esc(isoKeHbt(d) || "—") + "</span>";
    return '<section class="panel dash-cc">' + panelHead("Tasks & Activities", plSedia() ? list.length + " rekod" : "", "", "") + '<div class="toolbar">' + chips("pl.st", pilihan.map((x) => [x, x === "Akan datang" ? "7 hari akan datang" : x])) + searchBox("pl.q", "Cari tajuk, projek, orang, lokasi") + "</div>" + plPenapis(semua) +
      table([
        { h: "Aktiviti", r: (x) => '<button type="button" class="text-link" data-action="pl-buka" data-id="' + esc(x.key) + '">' + esc(x.tajuk) + "</button>" + (x.masa || x.lokasi ? '<br><span class="small muted">' + esc([x.masa, x.lokasi].filter(Boolean).join(" · ")) + "</span>" : "") },
        { h: "Kategori", r: (x) => plKat(x.kat) + (x.prog ? '<br><span class="small muted">' + esc(PL_PROG[x.prog]) + "</span>" : "") },
        { h: "Projek", r: (x) => (x.projek ? '<button type="button" class="text-link" data-action="pj-buka" data-ref="' + esc(x.projek) + '">' + esc(x.projekNama) + "</button>" : '<span class="muted">—</span>') },
        { h: "Tarikh mula", r: (x) => tarikh(x.sumber === "tugasan" ? x.mulaAsal : x.mula) },
        { h: "Tarikh akhir", r: (x) => (x.adaHad ? dueText(x.akhir, !x.terbuka) : tarikh(x.akhir)) },
        { h: "Orang", r: (x) => esc(x.orangNama ? namaPapar(x.orangNama) : "—") },
        { h: "Status", r: (x) => x.statusHtml }
      ], list, plSedia() ? empty("Tiada rekod sepadan dengan penapis ini.") : ccRangka(5)) + "</section>";
  }

  /* ---------- Project Timeline ---------- */
  const plTlMula = () => f("pl.pj.mula") || plTambahBulan(TODAY, -1);
  function plTimeline(semua) {
    ["pl.pj.st:Aktif", "pl.pj.jenis:Semua", "pl.pj.bulan:6"].forEach((x) => { const [k, v] = x.split(":"); if (!f(k)) state.filters[k] = v; });
    const mula = plTlMula(), tamat = plTambah(plTambahBulan(mula, +f("pl.pj.bulan")), -1), jumlah = diffDays(tamat, mula) + 1, st = f("pl.pj.st"), jn = f("pl.pj.jenis"), sedia = plSedia();
    const pos = (d) => Math.max(0, Math.min(100, (diffDays(d, mula) / jumlah) * 100)), dalam = (d) => d >= mula && d <= tamat, kiri = (d) => ' style="left:' + pos(d).toFixed(2) + '%"';
    const baris = PL.projek.filter((p) => (st === "Semua" || (st === "Aktif" ? !["SELESAI", "BATAL"].includes(p.status) : p.status === "SELESAI")) && (jn === "Semua" || p.asal === { Program: "program", Signboard: "order", Manual: "manual" }[jn])).map((p) => {
      const t = [p.tarikh, p.sasaran].filter(Boolean).sort();
      return { p, a: t[0] || "", b: t[t.length - 1] || "", batu: semua.filter((x) => x.projek === p.ref && x.sumber !== "projek" && !x.batal) };
    });
    const nampak = baris.filter((x) => (x.a && x.a <= tamat && x.b >= mula) || x.batu.some((m) => dalam(m.akhir))).sort((x, y) => (x.a || "9").localeCompare(y.a || "9"));
    const tanpa = baris.filter((x) => !x.a && !x.batu.length).length, luar = baris.length - tanpa - nampak.length;
    let kepala = ""; for (let m = mula; m <= tamat; m = plTambahBulan(m, 1)) kepala += "<span" + kiri(m) + ">" + MONTHS[+m.slice(5, 7) - 1] + (m.slice(5, 7) === "01" || m === mula ? "<small> " + m.slice(0, 4) + "</small>" : "") + "</span>";
    const label = { program: "Tarikh program", order: "Tarikh pasang", manual: "Tarikh mula" };
    const satu = ({ p, a, b, batu }) => {
      const k = plKemajuan(p), siap = p.status === "SELESAI", tempoh = a && a !== b;
      const trek = tempoh && a <= tamat && b >= mula ? '<span class="pl-bar' + (siap ? " siap" : p.sasaran < TODAY && p.status !== "BATAL" ? " lewat" : "") + '" style="left:' + pos(a).toFixed(2) + "%;width:" + Math.max(1, pos(plTambah(b, 1)) - pos(a)).toFixed(2) + '%" title="' + esc(plJulat(a, b)) + '"><i style="width:' + Math.min(100, k) + '%"></i></span>'
        : a && !tempoh && dalam(a) ? '<span class="pl-titik-besar"' + kiri(a) + ' title="' + esc((p.tarikh ? label[p.asal] : "Sasaran") + ": " + isoKeHbt(a)) + '"></span>' : "";
      return '<li class="pl-tl"><div><button type="button" class="pl-tajuk" data-action="pj-buka" data-ref="' + esc(p.ref) + '">' + esc(p.nama) + '</button><span class="small muted pl-sub"><span>' + esc(PJ_JENIS[p.jenis] || p.jenis) + "</span><span><span>" + label[p.asal] + '</span>: <span class="tnum">' + esc(isoKeHbt(p.tarikh) || "—") + "</span></span><span><span>Sasaran</span>: " +
        (p.sasaran ? '<span class="tnum">' + esc(isoKeHbt(p.sasaran)) + "</span>" : "<span>belum ditetapkan</span>") + '</span></span><div class="pl-tl-status">' + pjBadge(p.status) + progress(k, siap ? "good" : "") + '</div></div><div class="pl-tl-trek">' + (dalam(TODAY) ? '<i class="pl-kini"' + kiri(TODAY) + ' aria-hidden="true"></i>' : "") + trek +
        batu.filter((m) => dalam(m.akhir)).map((m) => '<button type="button" class="pl-batu pl-k-' + m.kat + (m.siap ? " siap" : "") + '" data-action="pl-buka" data-id="' + esc(m.key) + '"' + kiri(m.akhir) + ' title="' + esc(PL_KAT[m.kat] + ": " + m.tajuk + " · " + isoKeHbt(m.akhir)) + '" aria-label="' + esc(PL_KAT[m.kat] + ": " + m.tajuk + ", " + isoKeHbt(m.akhir)) + '"></button>').join("") + "</div></li>";
    };
    const nav = '<div class="pl-nav"><button type="button" class="icon-btn" id="pl-tl-prev" data-action="pl-tl" data-id="-1" aria-label="Sebelum">' + icon("left") + '</button><button type="button" class="icon-btn" id="pl-tl-next" data-action="pl-tl" data-id="1" aria-label="Selepas">' + icon("right") + "</button></div>", bt = (d) => MONTHS[+d.slice(5, 7) - 1] + " " + d.slice(0, 4);
    return '<section class="panel dash-cc"><div class="pl-kal-kepala">' + nav + '<h2 class="pl-kal-tajuk" aria-live="polite">' + esc(bt(mula) + " – " + bt(tamat)) + "</h2>" + btn("Hari Ini", "pl-tl", "small", ' data-id="0"') + '<span class="pl-jarak"></span>' + filterSelect("pl.pj.bulan", "Tempoh", [["3", "3 bulan"], ["6", "6 bulan"], ["12", "12 bulan"]]) + "</div>" +
      '<div class="toolbar">' + chips("pl.pj.st", ["Aktif", "Selesai", "Semua"]) + '<span class="chips-sep" aria-hidden="true"></span>' + chips("pl.pj.jenis", ["Semua", "Program", "Signboard", "Manual"]) + "</div>" +
      (!sedia ? ccRangka(6) : nampak.length ? '<div class="pl-tl-kepala" aria-hidden="true"><span></span><div>' + kepala + "</div></div><ul>" + nampak.map(satu).join("") + "</ul>" : empty("Tiada projek dalam tempoh dan penapis ini.")) +
      (sedia ? '<p class="small muted pl-petua"><span>' + nampak.length + " projek dipapar</span>" + (luar ? " · <span>" + luar + " di luar tempoh ini</span>" : "") + (tanpa ? " · <span>" + tanpa + " tiada tarikh</span>" : "") + '</p><p class="small muted pl-legenda"><span><i class="pl-bar-c"></i><span>Tarikh hingga sasaran</span></span><span><i class="pl-titik-c"></i><span>Satu tarikh sahaja</span></span><span><i class="pl-batu-c"></i><span>Milestone: tugasan atau aktiviti projek</span></span></p>' : "") + "</section>";
  }

  /* ---------- Butiran, borang dan status aktiviti ---------- */
  const plAktiviti = (id) => ((LD.planner && LD.planner.aktiviti) || []).find((a) => a.aktiviti_id === id);
  function plGanti(a) { const l = LD.planner.aktiviti, i = l.findIndex((x) => x.aktiviti_id === a.aktiviti_id); if (i >= 0) l[i] = a; else l.push(a); }
  function plMuatSemula() { LD.planner = null; LD.err.planner = null; liveLoad("planner"); }
  function plBuka(key) {
    const x = PL.item[key]; if (!x) { toast("Rekod tidak dijumpai. Muat semula dan cuba lagi."); return; }
    return x.sumber === "tugasan" ? liveTaskOpen(key) : x.sumber === "projek" ? pjBuka(x.projek) : plButiran(key);
  }
  const plTel = (t) => { const s = String(t || "").replace(/\D/g, ""); return /^60\d{9,10}$/.test(s) ? "0" + s.slice(2) : s; };
  const plTelPapar = (t) => plTel(t).replace(/^(0\d{2})(\d{3,4})(\d{4})$/, "$1-$2 $3");
  /** PIC: nama, telefon (klik = panggil) dan WhatsApp. */
  function plPic(a) {
    const t = plTel(a.pic_telefon); if (!a.pic_nama && !t) return "—";
    return "<span data-no-tr>" + esc(a.pic_nama || "") + "</span>" + (t ? (a.pic_nama ? "<br>" : "") + '<a class="tnum" href="tel:' + esc(t) + '">' + esc(plTelPapar(t)) + "</a>" + (/^01\d{8,9}$/.test(t) ? ' · <a href="https://wa.me/6' + esc(t) + '" target="_blank" rel="noopener noreferrer">WhatsApp</a>' : "") : "");
  }
  function plButiran(id) {
    const a = plAktiviti(id); if (!a) return;
    const pj = a.project_id ? pjCari(a.project_id) : null, boleh = a.statusBoleh || [];
    openInfo({ title: a.tajuk, actions: a.bolehSunting ? '<button type="button" class="btn btn-bahaya" data-action="pl-buang" data-id="' + esc(id) + '">' + icon("trash") + " <span>Buang</span></button> " + btn("Sunting", "pl-sunting", "", ' data-id="' + esc(id) + '"') + " " : "",
      body: detailList([["Status", plBadge(PL_STATUS[a.status] || [a.status, "neutral"])], ["Kategori", plKat(PL_KAT[a.kategori] ? a.kategori : "LAIN")], ["Kategori program", a.jenis_program || pj ? "<span>" + esc(PL_PROG[a.jenis_program || PL_PROG_PJ[pj.jenis] || "LAIN"]) + "</span>" : "—"],
        ["Tarikh", '<span class="tnum">' + esc(plJulat(a.tarikh_mula, a.tarikh_akhir)) + "</span>"], ["Masa", a.masa_mula ? '<span class="tnum">' + esc(a.masa_mula + (a.masa_tamat ? " – " + a.masa_tamat : "")) + "</span>" : "Sepanjang hari"],
        ["Orang bertanggungjawab", esc(namaPapar(a.nama.penerima))], ["Lokasi", esc(a.lokasi || "—")], ["PIC untuk dihubungi", plPic(a)],
        ["Projek", a.project_id ? '<button type="button" class="text-link" data-action="pj-buka" data-ref="' + esc(a.project_id) + '">' + esc(pj ? pj.nama : a.project_id) + "</button>" : "—"], ["Dicipta oleh", esc(namaPapar(a.nama.pencipta))],
        ["Keterangan", a.keterangan ? esc(a.keterangan).replace(/\n/g, "<br>") : "—"], ["ID", '<span class="tnum small" id="pl-butiran-id">' + esc(id) + "</span>"]]) +
        ((a.hadir || []).length ? '<p class="sub-head" style="margin-top:16px"><span>Orang hadir</span> (' + a.hadir.length + ')</p><ul class="pl-hadir-papar">' + a.hadir.map((x) => "<li><b data-no-tr>" + esc(x.nama) + "</b>" + (x.elaun ? '<span data-no-tr>' + esc(x.elaun) + "</span>" : '<span class="muted">Tiada catatan elaun</span>') + "</li>").join("") + "</ul>" : "") +
        (boleh.length ? '<p class="sub-head" style="margin-top:16px">Tukar status</p><div class="pl-pilih-status" role="group" aria-label="Tukar status">' + boleh.map((s) => '<button type="button" class="pl-s-btn pl-s-' + s + '" data-action="pl-status" data-id="' + esc(id) + '" data-b="' + s + '" aria-pressed="' + (s === a.status) + '"><i aria-hidden="true"></i><span>' + esc(PL_STATUS[s][0]) + "</span></button>").join("") + "</div>" : "") });
  }
  /** Buang aktiviti yang tidak akan berlangsung: hilang daripada semua paparan Planner (rekod kekal dalam audit). */
  async function plBuang(id) {
    const a = plAktiviti(id); if (!a) return;
    if (!window.confirm("Buang aktiviti ini?\n\n" + a.tajuk + "\n" + plJulat(a.tarikh_mula, a.tarikh_akhir) + "\n\nAktiviti akan hilang daripada Planner untuk semua orang. Tindakan ini tidak boleh dibatalkan.")) return;
    try { await LIVE.api("planner.buang", { aktiviti_id: id, version: a.version }); LD.planner.aktiviti = LD.planner.aktiviti.filter((x) => x.aktiviti_id !== id); closeModal(); toast("Aktiviti dibuang."); }
    catch (e) { toast(e.message); if (["KONFLIK", "TIDAK_DIJUMPAI"].includes(e.code)) { closeModal(); plMuatSemula(); } }
    refresh();
  }
  async function plTukarStatus(id, status) {
    const a = plAktiviti(id); if (!a || a.status === status) return;
    let konflik = false;
    try { const o = await LIVE.api("planner.status", { aktiviti_id: id, version: a.version, status }); plGanti(o.aktiviti); toast("Status disimpan."); }
    catch (e) { toast(e.message); konflik = e.code === "KONFLIK"; }
    const el = $("#pl-butiran-id"), dibuka = modal.open && el && el.textContent === id;
    if (konflik) { if (dibuka) closeModal(); plMuatSemula(); } else if (dibuka) plButiran(id);
    refresh();
  }
  const PL_MEDAN = ["tajuk", "kategori", "project_id", "tarikh_mula", "tarikh_akhir", "masa_mula", "masa_tamat", "lokasi", "penerima", "status", "keterangan", "hadir", "jenis_program", "pic_nama", "pic_telefon"];
  /** Orang hadir + catatan elaun: baris nama (staf dicadangkan, orang luar ditaip) di atas medan tersembunyi (JSON). */
  function plHadirPasang(input) {
    const wrap = document.createElement("div"), mula = JSON.parse(input.value || "[]"); wrap.className = "pl-hadir";
    wrap.innerHTML = '<datalist id="pl-staf">' + (LD.planner.pengguna || []).map((u) => '<option value="' + esc(namaPapar(u.nama)) + '"></option>').join("") + '</datalist><div class="pl-hadir-senarai"></div><button type="button" class="btn small">+ Tambah orang</button>';
    input.type = "hidden"; input.insertAdjacentElement("afterend", wrap);
    const senarai = wrap.querySelector(".pl-hadir-senarai");
    const simpan = () => { input.value = JSON.stringify([...senarai.children].map((b) => { const [n, e] = b.querySelectorAll("input"); return { nama: n.value.trim(), elaun: e.value.trim() }; }).filter((x) => x.nama || x.elaun)); };
    const tambah = (x, fokus) => {
      const b = document.createElement("div"); b.className = "pl-hadir-baris";
      b.innerHTML = '<input type="text" list="pl-staf" maxlength="100" autocomplete="off" placeholder="Nama (staf atau orang luar)" aria-label="Nama orang hadir" value="' + esc(x.nama) + '"><input type="text" maxlength="100" autocomplete="off" placeholder="Catatan elaun (contoh RM50)" aria-label="Catatan elaun" value="' + esc(x.elaun) + '"><button type="button" class="icon-btn" aria-label="Buang orang ini">' + icon("close") + "</button>";
      b.querySelector("button").addEventListener("click", () => { b.remove(); if (!senarai.children.length) tambah({ nama: "", elaun: "" }); simpan(); });
      senarai.appendChild(b); if (fokus) b.querySelector("input").focus();
    };
    (mula.length ? mula : [{ nama: "", elaun: "" }]).forEach((x) => tambah(x));
    wrap.querySelector(":scope > button").addEventListener("click", () => tambah({ nama: "", elaun: "" }, true));
    wrap.addEventListener("input", simpan);
    wrap.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.matches("input")) { ev.preventDefault(); tambah({ nama: "", elaun: "" }, true); } });
  }
  /** Taip dengan suara (16/12/2026, pemilik): Web Speech API pelayar, Bahasa Melayu atau English. Audio tidak melalui server SCE. */
  let suaraAktif = null; // satu medan mendengar pada satu masa
  function suaraPasang(ta) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, kotak = document.createElement("div"); kotak.className = "suara";
    ta.insertAdjacentElement("afterend", kotak);
    if (!SR) { kotak.innerHTML = '<span class="small muted">Taip dengan suara tidak disokong oleh pelayar ini. Guna Chrome, Edge atau Safari.</span>'; return; }
    const BHS = [["ms-MY", "Bahasa Melayu"], ["en-US", "English"]], MESEJ = { "not-allowed": "Mikrofon disekat. Benarkan mikrofon untuk laman ini dalam tetapan pelayar.", "service-not-allowed": "Mikrofon disekat. Benarkan mikrofon untuk laman ini dalam tetapan pelayar.", "audio-capture": "Mikrofon tidak dijumpai.", network: "Bacaan suara perlukan sambungan internet.", "language-not-supported": "Bahasa ini tidak disokong oleh pelayar ini." };
    let bhs = "ms-MY", aktif = false, r = null, asas = ""; try { if (localStorage.getItem("sce.suara") === "en-US") bhs = "en-US"; } catch (e) { /* storan disekat */ }
    kotak.addEventListener("suara-bahasa", (ev) => { bhs = ev.detail; papar(); });
    kotak.innerHTML = '<button type="button" class="btn small suara-mula" aria-pressed="false"><i aria-hidden="true"></i><span>Cakap</span></button><span class="suara-bahasa" role="group" aria-label="Bahasa suara">' + BHS.map(([k, n]) => '<button type="button" data-b="' + k + '" data-no-tr>' + n + "</button>").join("") + '</span><span class="small muted suara-status" role="status"></span>';
    const mula = kotak.querySelector(".suara-mula"), status = kotak.querySelector(".suara-status");
    const papar = (m) => {
      mula.classList.toggle("aktif", aktif); mula.setAttribute("aria-pressed", String(aktif)); mula.querySelector("span").textContent = aktif ? "Berhenti" : "Cakap"; ta.readOnly = aktif;
      kotak.querySelectorAll("[data-b]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.b === bhs)));
      status.textContent = m || (aktif ? "Sedang mendengar…" : "Semak tulisan sebelum simpan.");
    };
    const henti = (m) => { aktif = false; if (suaraAktif === henti) suaraAktif = null; const x = r; r = null; if (x) { x.onend = x.onresult = x.onerror = null; try { x.abort(); } catch (e) { /* sudah tamat */ } } papar(m); };
    const sesi = () => {
      const x = r = new SR(); asas = ta.value.replace(/\s+$/, ""); if (asas) asas += /\n$/.test(ta.value) ? "\n" : " ";
      x.lang = bhs; x.interimResults = true; x.continuous = !window.matchMedia("(pointer: coarse)").matches; // telefon: sesi pendek disambung semula (Android mengulang teks jika continuous)
      x.onresult = (ev) => { if (!ta.isConnected) return henti(); const t = [...ev.results].map((y) => y[0].transcript.trim()).filter(Boolean).join(" "); ta.value = (asas + t).slice(0, ta.maxLength > 0 ? ta.maxLength : undefined); ta.scrollTop = ta.scrollHeight; };
      x.onerror = (ev) => { if (ev.error !== "no-speech" && ev.error !== "aborted") henti(MESEJ[ev.error] || "Suara tidak dapat dibaca. Cuba lagi."); };
      x.onend = () => { if (r !== x) return; if (!aktif || !ta.isConnected || !modal.open) return henti(); try { sesi(); } catch (e) { henti("Suara tidak dapat dibaca. Cuba lagi."); } };
      x.start();
    };
    mula.addEventListener("click", () => { if (aktif) { henti(); ta.focus(); return; } if (suaraAktif) suaraAktif(); suaraAktif = henti; aktif = true; try { sesi(); papar(); } catch (e) { henti("Suara tidak dapat dibaca. Cuba lagi."); } });
    kotak.addEventListener("click", (ev) => { const b = ev.target.closest("[data-b]"); if (!b) return; bhs = b.dataset.b; try { localStorage.setItem("sce.suara", bhs); } catch (e) { /* storan disekat */ } if (aktif) { henti(); suaraAktif = henti; aktif = true; sesi(); } papar(); modal.querySelectorAll(".suara").forEach((k) => { if (k !== kotak) k.dispatchEvent(new CustomEvent("suara-bahasa", { detail: bhs })); }); });
    ta.form.addEventListener("submit", () => henti(), true); modal.addEventListener("close", () => { if (!ta.isConnected || !modal.open) henti(); }, { once: true });
    papar();
  }
  /** v = nilai awal (aktiviti sedia ada, atau isian yang gagal disimpan); ralat = mesej kegagalan tadi. */
  function plBorang(v, ralat) {
    if (!plBoleh()) return;
    v = v || {};
    const id = v.aktiviti_id || "", pj = v.project_id ? pjCari(v.project_id) : null;
    const opt = (LD.planner.pengguna || []).map((u) => [u.emel, namaPapar(u.nama) + " (" + LIVE.roleLabel(u.role) + ")"]);
    if (v.penerima && !opt.some((o) => o[0] === v.penerima)) opt.push([v.penerima, (v.nama && namaPapar(v.nama.penerima)) || v.penerima]);
    openForm({ live: true, title: id ? "Sunting Aktiviti" : "Aktiviti Baharu", submit: id ? "Simpan" : "Cipta Aktiviti", intro: ralat ? '<p class="pl-ralat" role="alert">' + esc(ralat) + "</p>" : "", fields: [
      { name: "tajuk", label: "Tajuk", required: true, full: true, maxlength: 200, value: v.tajuk || "" },
      { name: "kategori", label: "Kategori", type: "select", required: true, options: [["", "Pilih kategori…"]].concat(PL_KAT_CIPTA.map((k) => [k, PL_KAT[k]])), value: v.kategori || "" },
      { name: "jenis_program", label: "Kategori program", type: "select", options: [["", "Tidak berkaitan program"]].concat(Object.entries(PL_PROG)), value: v.jenis_program || "" },
      { name: "penerima", label: "Orang bertanggungjawab", type: "select", required: true, options: opt, value: v.penerima || LIVE_USER.emel },
      { name: "tarikh_mula", label: "Tarikh mula", type: "date", required: true, value: v.tarikh_mula || TODAY },
      { name: "tarikh_akhir", label: "Tarikh akhir", type: "date", value: v.tarikh_akhir || "", help: "Kosong = sama dengan tarikh mula." },
      { name: "masa_mula", label: "Masa mula (pilihan)", type: "time", value: v.masa_mula || "" },
      { name: "masa_tamat", label: "Masa tamat (pilihan)", type: "time", value: v.masa_tamat || "" },
      { name: "lokasi", label: "Lokasi (pilihan)", maxlength: 200, value: v.lokasi || "" },
      { name: "status", label: "Status", type: "select", options: Object.keys(PL_STATUS).map((k) => [k, PL_STATUS[k][0]]), value: v.status || "DIRANCANG" },
      { name: "pic_nama", label: "Nama PIC untuk dihubungi (pilihan)", maxlength: 100, value: v.pic_nama || "" },
      { name: "pic_telefon", label: "Nombor telefon PIC (pilihan)", type: "tel", maxlength: 30, value: plTelPapar(v.pic_telefon), help: "Contoh 012-345 6789" },
      { name: "projek", label: "Projek (pilihan)", full: true, maxlength: 250, value: pj ? pjLabel(pj) : v.project_id ? "[" + v.project_id + "]" : "" },
      { name: "hadir", label: "Orang hadir dan catatan elaun (pilihan)", full: true, value: JSON.stringify(v.hadir || []) },
      { name: "keterangan", label: "Keterangan", type: "textarea", full: true, maxlength: 2000, value: v.keterangan || "" }
    ], onSubmit: async (d) => {
      d.hadir = JSON.parse(d.hadir || "[]");
      d.project_id = pjRefDariTeks(d.projek); delete d.projek;
      if (id) { d.aktiviti_id = id; d.version = v.version; }
      try { const o = await LIVE.api("planner.save", d); plGanti(o.aktiviti); toast(id ? "Aktiviti dikemas kini." : "Aktiviti dicipta."); refresh(); }
      catch (e) {
        if (e.code === "KONFLIK") { toast(e.message); plMuatSemula(); refresh(); }
        else if (modal.open) toast(e.message); else plBorang(Object.assign({}, v, d), e.message || "Ralat."); // isian tidak hilang
      }
    } });
    pjPemilih(modal.querySelector("[name=projek]")); plHadirPasang(modal.querySelector("[name=hadir]")); suaraPasang(modal.querySelector("[name=tajuk]")); suaraPasang(modal.querySelector("[name=keterangan]"));
  }
  /** Seret aktiviti Planner ke tarikh lain: bilangan hari kekal. */
  async function plPindah(id, ke) {
    const a = plAktiviti(id), beza = diffDays(ke, PL.dari); if (!a || !a.bolehSunting || !beza) return;
    const x = { aktiviti_id: id, version: a.version }; PL_MEDAN.forEach((k) => { x[k] = a[k]; });
    x.tarikh_mula = plTambah(a.tarikh_mula, beza); x.tarikh_akhir = plTambah(a.tarikh_akhir, beza);
    try { const o = await LIVE.api("planner.save", x); plGanti(o.aktiviti); toast("Dipindahkan ke " + plJulat(x.tarikh_mula, x.tarikh_akhir) + "."); }
    catch (e) { toast(e.message); if (e.code === "KONFLIK") plMuatSemula(); }
    refresh();
  }
  {
    const sel = (ev) => ev.target.closest && ev.target.closest("[data-pl-hari]"), padam = (x) => document.querySelectorAll(".pl-sel.lepas").forEach((s) => { if (s !== x) s.classList.remove("lepas"); });
    document.addEventListener("dragstart", (ev) => { const c = ev.target.closest && ev.target.closest(".pl-cip[draggable]"); if (!c) return; PL.seret = c.dataset.id; PL.dari = sel(ev).dataset.plHari; ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", c.dataset.id); });
    document.addEventListener("dragend", () => { PL.seret = ""; padam(); });
    document.addEventListener("dragover", (ev) => { if (!PL.seret) return; const s = sel(ev); padam(s); if (s) { ev.preventDefault(); s.classList.add("lepas"); } });
    document.addEventListener("drop", (ev) => { const s = PL.seret && sel(ev); if (!s) return; ev.preventDefault(); const id = PL.seret; PL.seret = ""; padam(); plPindah(id, s.dataset.plHari); });
  }

  /* ========== Router ========== */
  /* Core Scope v1.0 (P1-4): enam modul utama + Tetapan berasingan.
   * Laluan lama (workspace, programs, dbkl, analytics, notifications) dikekalkan tetapi tidak dipaparkan dalam sidebar.
   * Finance disorok dari sidebar dalam fasa pertama (keputusan pemilik D1); dalam mod LIVE laluannya ditolak. */
  function viewOperations() {
    const tabs = [["programs", "Program & Sesi"], ["dbkl", "DBKL Signboard"]].filter(([r]) => canRoute(r));
    if (!tabs.length) return viewDenied();
    if (!tabs.some(([r]) => r === f("ops.tab"))) state.filters["ops.tab"] = tabs[0][0];
    return '<div class="toolbar ops-tabs" aria-label="Kategori operasi">' + chips("ops.tab", tabs) + "</div>" + (f("ops.tab") === "dbkl" ? viewDbkl() : viewPrograms());
  }
  /* ========== Paparan: Resit (16/12/2026) ==========
   * Resit fizikal: kamera telefon atau muat naik. BERASINGAN daripada resit tuntutan Slip Gaji (payroll.resit.*).
   * Bacaan automatik (resit.baca) hanya mengisi medan yang belum disentuh; pengguna menyemak sebelum simpan. */
  const RS_KAT = { MINYAK: "Minyak", TOL: "Tol", MAINTENANCE: "Maintenance", SAGUHATI: "Elaun Saguhati", ALUMINIUM: "Aluminium", KOMISEN: "Komisen", ENTERTAINMENT: "Entertainment", BESI: "Besi", HARDWARE: "Hardware", TRANSPORT: "Transport", STATIONERY: "Stationery", LAIN: "Lain-lain" };
  const RS_KAT_LAMA = { MAKAN: "Makan", BAHAN: "Bahan", CETAKAN: "Cetakan" }; // sebelum 16/12/2026: dipapar hanya jika ada resit lama
  const rsKat = (k) => RS_KAT[k] || RS_KAT_LAMA[k] || k, RS_MAKS = 5, RS_BAIT = 5 * 1024 * 1024;
  const rsTelefon = () => window.matchMedia("(pointer: coarse)").matches;
  const rsSemua = () => (LD.resit && LD.resit.resit) || [];
  const rsCari = (id) => rsSemua().find((x) => x.resit_id === id);
  const rsBulanNama = (ym) => ["Januari", "Februari", "Mac", "April", "Mei", "Jun", "Julai", "Ogos", "September", "Oktober", "November", "Disember"][+ym.slice(5, 7) - 1] + " " + ym.slice(0, 4);
  const rsJumlah = (l) => money(l.reduce((n, x) => n + x.jumlah_sen, 0));
  function viewResit() {
    const gate = liveGate("resit"), kepala = pageHead("Resit", "Simpan resit fizikal dalam sistem.", LD.resit ? btn("+ Resit Baharu", "rs-baru", "primary") : "");
    if (gate) return kepala + gate;
    const semua = rsSemua();
    if (semua.some((x) => x.project_id)) { ["program", "order"].forEach((k) => { if (!LD[k] && !LD.err[k]) liveLoad(k); }); if (PJ.meta === null) pjLoad(); } // nama projek
    const kat = f("rs.kat") || "Semua", bulan = f("rs.bulan"), kata = f("rs.q").toLowerCase().split(/\s+/).filter(Boolean), kini = TODAY.slice(0, 7);
    const nama = (x) => { const p = x.project_id ? pjCari(x.project_id) : null; return p ? p.nama : x.project_id || ""; };
    const list = semua.filter((x) => (kat === "Semua" || x.kategori === kat) && (!bulan || x.tarikh.slice(0, 7) === bulan) && kata.every((w) => [x.kedai, x.catatan, x.resit_id, x.oleh, nama(x), (x.jumlah_sen / 100).toFixed(2)].join(" ").toLowerCase().includes(w)))
      .sort((a, b) => b.tarikh.localeCompare(a.tarikh) || b.resit_id.localeCompare(a.resit_id));
    const bulanIni = semua.filter((x) => x.tarikh.slice(0, 7) === kini), bln = [...new Set(semua.map((x) => x.tarikh.slice(0, 7)).concat(bulan || []))].sort().reverse();
    return kepala + '<div class="rs-kira"><div class="panel"><span class="small muted"><span>Jumlah</span> <span>' + rsBulanNama(kini) + '</span></span><b class="tnum">' + rsJumlah(bulanIni) + '</b></div><div class="panel"><span class="small muted">Jumlah dalam senarai</span><b class="tnum">' + rsJumlah(list) + '</b><span class="small muted">' + list.length + " resit</span></div></div>" +
      '<section class="panel"><div class="toolbar">' + searchBox("rs.q", "Cari kedai, projek, catatan atau jumlah") + filterSelect("rs.bulan", "Bulan", [["", "Semua bulan"]].concat(bln.map((b) => [b, rsBulanNama(b)]))) + '</div><div class="toolbar">' + chips("rs.kat", [["Semua", "Semua"]].concat(Object.entries(RS_KAT), Object.entries(RS_KAT_LAMA).filter(([k]) => k === kat || semua.some((x) => x.kategori === k)))) + "</div>" +
      (list.length ? '<ul class="rs-senarai">' + list.map((x) => '<li><button type="button" class="rs-baris" data-action="rs-buka" data-id="' + esc(x.resit_id) + '"><span class="rs-thumb">' + rsThumb(x) + '</span><span class="rs-isi"><b data-no-tr>' + esc(x.kedai) + '</b><span class="small muted"><span class="tnum">' + esc(fmtDate(x.tarikh)) + "</span> · <span>" + esc(rsKat(x.kategori)) + "</span> · <span data-no-tr>" + esc(namaPapar(x.oleh)) + (nama(x) ? " · " + esc(nama(x)) : "") + '</span></span></span><b class="tnum">' + money(x.jumlah_sen) + "</b></button></li>").join("") + "</ul>"
        : empty(semua.length ? "Tiada resit sepadan dengan tapisan ini." : "Belum ada resit. Tekan + Resit Baharu untuk mula.")) + "</section>";
  }
  const rsThumb = (x) => (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.thumb || "") ? '<img src="' + x.thumb + '" alt="">' : icon("documents"));

  /** Dua cara: kamera (telefon sahaja) atau fail. Beberapa fail = halaman untuk satu resit. */
  const rsPilihHtml = (kecil) => (rsTelefon() ? '<label class="' + (kecil ? "btn" : "rs-cara utama") + '">' + icon("kamera") + "<b>Ambil gambar</b>" + (kecil ? "" : "<span>Terus buka kamera</span>") + '<input type="file" class="sr" data-rs-fail accept="image/*" capture="environment"></label>' : "") +
    '<label class="' + (kecil ? "btn" : "rs-cara") + '">' + icon("muatnaik") + "<b>Muat naik fail</b>" + (kecil ? "" : "<span>" + (rsTelefon() ? "Gambar dari galeri atau PDF" : "Gambar atau PDF. Klik di sini, atau seret dan lepaskan fail.") + "</span>") + '<input type="file" class="sr" data-rs-fail accept="image/*,application/pdf,.pdf" multiple></label>';
  function rsDengarFail(bekas, terima) {
    bekas.addEventListener("change", (ev) => { if (!ev.target.matches("[data-rs-fail]")) return; ev.stopPropagation(); const l = [...ev.target.files]; ev.target.value = ""; if (l.length) terima(l); });
    bekas.addEventListener("dragover", (ev) => { if (!adaFail(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; bekas.classList.add("lepas"); });
    bekas.addEventListener("dragleave", (ev) => { if (!bekas.contains(ev.relatedTarget)) bekas.classList.remove("lepas"); });
    bekas.addEventListener("drop", (ev) => { if (!adaFail(ev)) return; ev.preventDefault(); bekas.classList.remove("lepas"); const l = [...ev.dataTransfer.files]; if (l.length) terima(l); });
  }
  /** 17/12/2026 (pemilik): gambar resit melalui skrin imbasan (potong latar, luruskan, tajamkan) sebelum masuk borang. PDF terus masuk. v = isian borang setakat ini. */
  async function rsImbas(l, v) {
    const pdf = l.filter((x) => x.type === "application/pdf" || /\.pdf$/i.test(x.name)), had = RS_MAKS - v.halaman.length - pdf.length; let gambar = l.filter((x) => !pdf.includes(x));
    const borang = (f) => { rsBorang(v); if (f.length) rsTambahFail(f); };
    if (!gambar.length || had <= 0) { borang(l); return; } // rsTambahFail memaparkan had halaman
    if (gambar.length > had) { toast("Maksimum 5 halaman untuk satu resit."); gambar = gambar.slice(0, had); }
    try { await muatSkrip("imbas.js"); } catch (e) { borang(l); return; }
    const lama = IM && !IM.resit ? IM : null, laluan = currentRoute(); // imbasan akhbar yang belum disimpan dikekalkan
    IM = { resit: true, hal: [], giliran: gambar, kini: null, siap: (tutup) => {
      const f = pdf.concat(IM.hal.map((h, i) => ({ name: "resit-" + (v.halaman.length + i + 1) + ".jpg", type: "image/jpeg", imbas: h.jpg }))); IM = lama;
      if (tutup && currentRoute() !== laluan) return;
      if (f.length || v.halaman.length) borang(f); else if (v.b) rsBorang(v); else if (!tutup) rsBaru();
    } };
    imSeterusnya();
  }
  function rsBaru() {
    openInfo({ title: "Resit Baharu", body: '<div class="rs-pilih">' + rsPilihHtml(false) + '</div><p class="small muted" style="margin-top:12px">Resit panjang? Pilih sehingga 5 gambar untuk satu resit.</p>' });
    rsDengarFail(modal.querySelector(".rs-pilih"), (l) => rsImbas(l, { halaman: [] }));
  }

  let RSB = null; // borang resit baharu yang sedang dibuka: { halaman: [{ nama, mime, data, thumb, url }], bacaan }
  async function rsTambahFail(senarai) {
    const b = RSB; if (!b) return;
    for (const g of senarai) {
      if (b.halaman.length >= RS_MAKS) { toast("Maksimum 5 halaman untuk satu resit."); break; }
      try {
        let h;
        if (g.type === "application/pdf" || /\.pdf$/i.test(g.name)) {
          if (g.size > RS_BAIT) throw new Error(g.name + ": maks 5 MB.");
          h = { nama: g.name, mime: "application/pdf", data: await ltBacaBase64(g), thumb: "" };
        } else {
          const url = g.imbas || await fotoMampat(g, 2000, .8);
          h = { nama: (g.name || "resit").replace(/\.[A-Za-z0-9]{1,5}$/, "") + ".jpg", mime: "image/jpeg", data: url.split(",")[1], thumb: await fotoMampat(g.imbas ? new Blob([Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0))], { type: "image/jpeg" }) : g, 160, .6), url };
        }
        if (b.halaman.concat(h).reduce((n, x) => n + x.data.length * .75, 0) > RS_BAIT) throw new Error("Fail terlalu besar (maks 5 MB untuk satu resit).");
        b.halaman.push(h); rsHalamanPapar(b); rsBaca(b, h);
      } catch (e) { toast(e.message); }
    }
  }
  function rsHalamanPapar(b) {
    const el = b === RSB && modal.querySelector(".rs-halaman"); if (!el) return;
    el.innerHTML = b.halaman.map((h, i) => '<li class="rs-hal">' + (h.url ? '<img src="' + h.url + '" alt="Halaman ' + (i + 1) + '">' : '<span class="rs-pdf">' + icon("documents") + '<span class="small" data-no-tr>' + esc(h.nama) + "</span></span>") + '<button type="button" class="icon-btn" data-rs-buang="' + i + '" aria-label="Buang halaman ' + (i + 1) + '">' + icon("close") + "</button></li>").join("");
    modal.querySelector(".rs-tiada").hidden = !!b.halaman.length;
  }
  /** Isi medan yang belum disentuh pengguna sahaja. Bacaan "yakin" (ada perkataan JUMLAH / TOTAL) mengatasi bacaan halaman lain yang tidak pasti. */
  async function rsBaca(b, h) {
    const papar = (t, nada) => { const s = b === RSB && modal.querySelector(".rs-baca"); if (s) { s.textContent = t; s.className = "rs-baca " + (nada || ""); } };
    b.sibuk = (b.sibuk || 0) + 1; papar("Membaca resit… Anda boleh terus mengisi.", "sibuk");
    let o = null;
    try { o = (await LIVE.api("resit.baca", { fail: { nama: h.nama, mime: h.mime, data: h.data } })).bacaan; } catch (e) { /* pengguna mengisi sendiri */ }
    b.sibuk--;
    if (!b.halaman.includes(h)) return;
    const form = b === RSB && modal.open && modal.querySelector("form.rs-borang"); if (!form) { b.tunggu.push(o); return; } // skrin imbasan sedang dibuka: diisi bila borang kembali
    rsIsi(b, form, o);
  }
  function rsIsi(b, form, o) {
    const papar = (t, nada) => { const s = form.querySelector(".rs-baca"); if (s) { s.textContent = t; s.className = "rs-baca " + nada; } };
    const isi = (n, v, tulis) => { const el = form.querySelector('[name="' + n + '"]'); if (!v || !el || b.sentuh[n] || (el.value && !tulis)) return; el.value = n === "tarikh" ? isoKeHbt(v) : v; el.closest(".field").classList.add("rs-auto"); b.auto[n] = 1; b.dibaca = true; };
    if (o) { isi("jumlah", o.jumlah, o.yakin && !b.yakin); if (o.yakin) b.yakin = true; isi("tarikh", o.tarikh); isi("kedai", o.kedai); isi("kategori", o.kategori); }
    if (b.sibuk) return;
    if (b.dibaca) papar("Medan bertanda hijau dibaca automatik. Semak dengan resit sebelum simpan.", "siap");
    else papar("Resit tidak dapat dibaca. Sila isi sendiri.", "gagal");
  }
  /** v = { halaman } untuk resit baharu, atau rekod sedia ada (butiran sahaja; gambar tidak berubah). ralat = mesej kegagalan simpan tadi. */
  function rsBorang(v, ralat) {
    const id = v.resit_id || "", pj = v.project_id ? pjCari(v.project_id) : null;
    const b = id ? null : v.b || { halaman: v.halaman || [], sentuh: v.sentuh || {}, yakin: !!v.yakin, dibaca: false, auto: {}, tunggu: [] };
    openForm({ live: true, title: id ? "Sunting Resit" : "Resit Baharu", submit: "Simpan Resit", intro: ralat ? '<p class="pl-ralat" role="alert">' + esc(ralat) + "</p>" : "", fields: [
      { name: "jumlah", label: "Jumlah (RM)", required: true, maxlength: 14, value: v.jumlah != null ? v.jumlah : v.jumlah_sen ? (v.jumlah_sen / 100).toFixed(2) : "" },
      { name: "tarikh", label: "Tarikh resit", type: "date", required: true, value: v.tarikh || "", max: TODAY },
      { name: "kedai", label: "Kedai", required: true, maxlength: 150, value: v.kedai || "" },
      { name: "kategori", label: "Kategori", type: "select", required: true, options: [["", "Pilih kategori…"]].concat(Object.entries(RS_KAT), RS_KAT_LAMA[v.kategori] ? [[v.kategori, RS_KAT_LAMA[v.kategori]]] : []), value: v.kategori || "" },
      { name: "projek", label: "Projek (pilihan)", full: true, maxlength: 250, value: pj ? pjLabel(pj) : v.project_id ? "[" + v.project_id + "]" : "" },
      { name: "catatan", label: "Catatan (pilihan)", type: "textarea", full: true, maxlength: 500, value: v.catatan || "" }
    ], onSubmit: async (d) => {
      d.project_id = pjRefDariTeks(d.projek); delete d.projek;
      const semula = (m) => { if (modal.open) toast(m); else rsBorang(Object.assign({}, v, d, b ? { b: null, halaman: b.halaman, sentuh: { jumlah: 1, tarikh: 1, kedai: 1, kategori: 1 } } : {}), m); }; // gambar dan isian tidak hilang
      if (b && !b.halaman.length) return semula("Tambah gambar atau PDF resit.");
      toast("Menyimpan resit…");
      try {
        const o = await LIVE.api("resit.save", Object.assign(d, id ? { resit_id: id, version: v.version } : { fail: b.halaman.map((h) => ({ nama: h.nama, mime: h.mime, data: h.data })), thumb: (b.halaman.find((h) => h.thumb) || {}).thumb || "" }));
        rsGanti(o.resit); toast(id ? "Resit dikemas kini." : "Resit disimpan."); if (currentRoute() === "resit") { refresh(); if (!modal.open) rsButiran(o.resit.resit_id, !id); }
      } catch (e) { if (e.code === "KONFLIK") { toast(e.message); rsMuatSemula(); } else semula(e.message || "Ralat."); }
    } });
    const form = modal.querySelector("form"); form.classList.add("rs-borang");
    form.querySelector("[name=jumlah]").setAttribute("inputmode", "decimal"); form.querySelector("[name=jumlah]").placeholder = "0.00";
    pjPemilih(form.querySelector("[name=projek]"));
    RSB = b; if (!b) return;
    const atas = document.createElement("div"); atas.className = "rs-atas";
    atas.innerHTML = '<ul class="rs-halaman"></ul><p class="rs-tiada small muted">Belum ada gambar resit.</p><div class="rs-tambah">' + rsPilihHtml(true) + '</div><p class="rs-baca" role="status"></p>';
    form.querySelector(".form-grid").insertAdjacentElement("beforebegin", atas);
    const nilai = (n) => form.querySelector('[name="' + n + '"]').value;
    rsDengarFail(atas, (l) => rsImbas(l, { b, halaman: b.halaman, jumlah: nilai("jumlah"), tarikh: hbtKeIso(nilai("tarikh")) || "", kedai: nilai("kedai"), kategori: nilai("kategori"), project_id: pjRefDariTeks(nilai("projek")) || "", catatan: nilai("catatan") })); rsHalamanPapar(b);
    Object.keys(b.auto).forEach((n) => { if (!b.sentuh[n]) form.querySelector('[name="' + n + '"]').closest(".field").classList.add("rs-auto"); });
    if (b.tunggu.length) { b.tunggu.splice(0).forEach((o) => rsIsi(b, form, o)); } else if (b.dibaca && !b.sibuk) rsIsi(b, form, null);
    atas.addEventListener("click", (ev) => { const x = ev.target.closest("[data-rs-buang]"); if (x) { b.halaman.splice(+x.dataset.rsBuang, 1); rsHalamanPapar(b); } });
    const sentuh = (ev) => { const n = ev.target.name || (ev.target.closest(".tarikh-wrap") ? "tarikh" : ""); if (!n) return; b.sentuh[n] = 1; const w = ev.target.closest(".field"); if (w) w.classList.remove("rs-auto"); };
    form.addEventListener("input", sentuh); form.addEventListener("change", sentuh);
    const tutup = () => { if (modal.open && form.isConnected) return; if (RSB === b) RSB = null; modal.removeEventListener("close", tutup); }; // abaikan acara close daripada modal sebelumnya
    modal.addEventListener("close", tutup);
  }
  function rsGanti(x) { if (!LD.resit) return; const l = LD.resit.resit, i = l.findIndex((y) => y.resit_id === x.resit_id); if (i >= 0) l[i] = x; else l.push(x); }
  function rsMuatSemula() { LD.resit = null; LD.err.resit = null; refresh(); }

  const RS_FAIL = new Map(); // halaman yang sudah dimuat (kekal sehingga halaman dimuat semula)
  async function rsButiran(id, baharu) {
    const x = rsCari(id); if (!x) { toast("Resit tidak dijumpai. Muat semula dan cuba lagi."); return; }
    const pj = x.project_id ? pjCari(x.project_id) : null, di = ' data-id="' + esc(id) + '"';
    openInfo({ title: x.kedai, actions: (x.bolehUrus ? '<button type="button" class="btn btn-bahaya" data-action="rs-buang"' + di + ">" + icon("trash") + " <span>Buang</span></button> " + btn("Sunting", "rs-sunting", "", di) + " " : "") + (baharu ? btn("+ Resit seterusnya", "rs-baru", "primary") + " " : ""),
      body: (baharu ? '<p class="rs-baca siap" role="status">Resit disimpan.</p>' : "") + '<div class="rs-lihat" data-resit="' + esc(id) + '">' + x.halaman.map((h, i) => '<figure data-hal="' + i + '"><p class="muted" role="status">Memuatkan gambar…</p></figure>').join("") + "</div>" +
        detailList([["Jumlah", '<b class="tnum">' + money(x.jumlah_sen) + "</b>"], ["Tarikh resit", '<span class="tnum">' + esc(fmtDate(x.tarikh)) + "</span>"], ["Kategori", "<span>" + esc(rsKat(x.kategori)) + "</span>"],
          ["Projek", x.project_id ? '<span data-no-tr>' + esc(pj ? pj.nama : x.project_id) + "</span>" : "—"], ["Disimpan oleh", esc(namaPapar(x.oleh)) + ' · <span class="tnum">' + esc(fmtDateTime(x.created_at)) + "</span>"], ["ID", '<span class="tnum small">' + esc(id) + "</span>"],
          ["Catatan", x.catatan ? '<span data-no-tr>' + esc(x.catatan).replace(/\n/g, "<br>") + "</span>" : "—"]]) });
    for (let i = 0; i < x.halaman.length; i++) {
      const tempat = () => modal.open && modal.querySelector('.rs-lihat[data-resit="' + id + '"] [data-hal="' + i + '"]');
      if (!tempat()) return;
      try {
        const k = id + "#" + i; let o = RS_FAIL.get(k);
        if (!o) { o = await LIVE.api("resit.fail", { resit_id: id, halaman: i }); if (!/^(image\/(jpeg|png)|application\/pdf)$/.test(o.mime) || !/^[A-Za-z0-9+/=]+$/.test(o.data)) throw new Error("Data fail tidak sah."); RS_FAIL.set(k, o); }
        const el = tempat(); if (!el) return;
        const pdf = o.mime === "application/pdf", url = URL.createObjectURL(new Blob([Uint8Array.from(atob(o.data), (c) => c.charCodeAt(0))], { type: o.mime }));
        modal.addEventListener("close", () => setTimeout(() => URL.revokeObjectURL(url), 60000), { once: true });
        el.innerHTML = (pdf ? '<div class="rs-pdf">' + icon("documents") + '<span class="small" data-no-tr>' + esc(o.nama) + "</span></div>" : '<img class="foto-penuh" src="data:' + o.mime + ";base64," + o.data + '" alt="Resit halaman ' + (i + 1) + '">') +
          '<figcaption><a class="btn small" href="' + esc(url) + '" target="_blank" rel="noopener">Buka penuh ↗</a> <a class="btn small" href="' + esc(url) + '" download="' + esc(o.nama) + '">Muat turun</a></figcaption>';
      } catch (e) { const el = tempat(); if (el) el.innerHTML = note(e.message); }
    }
  }
  async function rsBuang(id) {
    const x = rsCari(id); if (!x) return;
    if (!window.confirm("Buang resit ini?\n\n" + x.kedai + "\n" + fmtDate(x.tarikh) + " · " + money(x.jumlah_sen) + "\n\nResit akan hilang daripada senarai untuk semua orang. Rekodnya kekal disimpan.")) return;
    try { await LIVE.api("resit.buang", { resit_id: id, version: x.version }); LD.resit.resit = rsSemua().filter((y) => y.resit_id !== id); closeModal(); toast("Resit dibuang."); refresh(); }
    catch (e) { toast(e.message); if (["KONFLIK", "TIDAK_DIJUMPAI"].includes(e.code)) { closeModal(); rsMuatSemula(); } }
  }

  const NAV = [
    ["Modul", [["dashboard", "Dashboard", viewDashboard], ["planner", "Planner", viewPlanner], ["projects", "Projects", viewProjects], ["tasks", "Tasks", viewTasks], ["operations", "Operations", viewOperations], ["finance", "Finance", viewFinance], ["documents", "Documents", viewDocuments], ["resit", "Resit", viewResit], ["rujukan", "No. Rujukan", viewRujukan], ["payroll", "Slip Gaji", viewPayroll], ["quotation", "Quotation", viewQuotation]]],
    ["Tetapan", [["access", "Pengguna & Akses", viewAccess], ["staff", "Direktori Staf", viewStaff], ["settings", "Tetapan Sistem", viewSettings]]]
  ];
  const NAV_SOROK = ["finance"];
  const ROUTES = {
    notifications: { label: "Notification Centre", view: viewNotifications },
    workspace: { label: "My Workspace", view: viewWorkspace },
    programs: { label: "Operations · Program & Sesi", view: viewPrograms },
    dbkl: { label: "Operations · DBKL Signboard", view: viewDbkl },
    analytics: { label: "Business Analytics", view: viewAnalytics }
  };
  NAV.forEach(([, items]) => items.forEach(([id, label, view]) => { ROUTES[id] = { label, view }; }));
  const navRouteOf = (r) => (["programs", "dbkl"].includes(r) ? "operations" : r === "workspace" ? "dashboard" : r);

  const content = $("#content");
  const currentRoute = () => { const r = location.hash.replace("#", ""); return ROUTES[r] ? r : "dashboard"; };
  const viewDenied = () => '<section class="panel denied"><h1>Akses Ditolak</h1><p>Akaun anda tidak mempunyai kebenaran untuk membuka halaman ini.</p><a class="btn primary" href="#dashboard">Kembali ke Dashboard</a></section>';

  function renderChrome(route, label) {
    $("#nav").querySelectorAll("a").forEach((a) => {
      if (a.dataset.route === navRouteOf(route)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    $("#crumb-page").textContent = label;
    $("#brand-company").textContent = D.settings.company;
    document.title = label + " · SCE CENTRAL";
    renderNotifs();
    temaIkon();
    bahasaIkon();
  }
  function render(isNav) {
    const route = currentRoute();
    if (!canRoute(route)) {
      if (isNav) audit("Akses halaman ditolak", "Akses", route, "DITOLAK", "Navigasi terus ke halaman tanpa kebenaran");
      content.innerHTML = viewDenied();
      renderChrome(null, "Akses Ditolak");
      return;
    }
    if (isNav && route === "finance") audit("Akses data sensitif", "Kewangan", "Financial Analytics", "BERJAYA", "Membuka modul kewangan", true);
    content.innerHTML = ROUTES[route].view();
    renderChrome(route, ROUTES[route].label);
    if (state.pendingOpen) {
      const p = state.pendingOpen; state.pendingOpen = null;
      if (p.type === "tasks") openTask(p.ref); else if (p.type === "projects") openProject(p.ref);
    }
  }
  // Lukis semula tanpa hilang kedudukan skrol atau fokus.
  function refresh() {
    const active = document.activeElement, id = active && active.id, caret = active && active.selectionStart;
    const y = window.scrollY;
    save();
    render(false);
    if (SIBUK.size) sibukTanda();
    window.scrollTo(0, y);
    const next = id && document.getElementById(id);
    if (next && next !== document.body) {
      next.focus({ preventScroll: true });
      if (caret != null && next.setSelectionRange && next.type === "search") { try { next.setSelectionRange(caret, caret); } catch (e) { /* input tanpa caret */ } }
    }
  }
  function navigate(route) {
    if (currentRoute() === route && location.hash) refresh(); else location.hash = route;
  }

  /* ========== Modal & borang ========== */
  const modal = $("#modal");
  const closeModal = () => { if (modal.open) modal.close(); };
  const modalHead = (title) => '<div class="modal-head"><h2 id="modal-title">' + esc(title) + '</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Tutup">' + icon("close") + "</button></div>";
  function openInfo(cfg) {
    closeModal();
    modal.innerHTML = modalHead(cfg.title) + '<div class="modal-body">' + cfg.body + '</div><div class="modal-foot">' + (cfg.actions || "") + '<button type="button" class="btn" data-action="close-modal">Tutup</button></div>';
    modal.showModal();
  }
  /* 16/12/2026 (pemilik): semua medan fail dalam borang menerima seret dan lepas. Semakan jenis / saiz sedia ada tidak berubah. */
  const adaFail = (ev) => !!ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes("Files");
  function isiFail(inp, senarai) {
    if (!inp || !senarai.length) return;
    const terima = (inp.accept || "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
    const sah = senarai.filter((g) => !terima.length || terima.some((t) => (t[0] === "." ? g.name.toLowerCase().endsWith(t) : t.endsWith("/*") ? g.type.indexOf(t.slice(0, -1)) === 0 || (t === "image/*" && /\.hei[cf]$/i.test(g.name)) : g.type === t)));
    if (sah.length < senarai.length) toast(sah.length ? "Fail yang bukan jenis dibenarkan tidak dimasukkan." : "Jenis fail ini tidak diterima di sini.");
    if (!sah.length) return;
    if (!inp.multiple && sah.length > 1) toast("Satu fail sahaja di sini. Fail pertama digunakan.");
    const dt = new DataTransfer(); (inp.multiple ? sah : sah.slice(0, 1)).forEach((g) => dt.items.add(g));
    inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function dropSedia(inp) {
    const z = document.createElement("div"); z.className = "drop-fail";
    inp.replaceWith(z); z.appendChild(inp);
    const petua = document.createElement("span"); petua.className = "drop-petua small"; petua.textContent = "atau seret dan lepaskan fail di sini"; z.appendChild(petua);
    const nama = document.createElement("ul"); nama.className = "drop-nama small"; nama.setAttribute("data-no-tr", ""); nama.hidden = true; z.appendChild(nama);
    let kumpul = []; // medan berbilang: pilihan baharu ditambah pada pilihan tadi, bukan menggantikannya
    const isi = (l) => { const dt = new DataTransfer(); l.forEach((g) => dt.items.add(g)); inp.files = dt.files; };
    inp.addEventListener("change", () => {
      if (!inp.multiple) { nama.hidden = true; return; }
      const id = (g) => g.name + "|" + g.size + "|" + g.lastModified, baharu = [...inp.files], ada = kumpul.map(id);
      kumpul = kumpul.concat(baharu.filter((g) => !ada.includes(id(g)))); isi(kumpul);
      nama.hidden = !kumpul.length; nama.innerHTML = kumpul.map((g, i) => "<li><span>" + esc(g.name) + '</span><button type="button" class="icon-btn" data-buang="' + i + '" aria-label="' + esc("Buang " + g.name) + '">' + icon("close") + "</button></li>").join("");
    });
    nama.addEventListener("click", (ev) => { const b = ev.target.closest("[data-buang]"); if (!b) return; kumpul.splice(+b.dataset.buang, 1); isi(kumpul); inp.dispatchEvent(new Event("change", { bubbles: true })); });
    z.addEventListener("dragover", (ev) => { if (!adaFail(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = "copy"; z.classList.add("lepas"); });
    z.addEventListener("dragleave", (ev) => { if (!z.contains(ev.relatedTarget)) z.classList.remove("lepas"); });
    z.addEventListener("drop", (ev) => { if (!adaFail(ev)) return; ev.preventDefault(); z.classList.remove("lepas"); isiFail(inp, [...ev.dataTransfer.files]); });
  }
  // Fail yang terlepas di luar kotak tidak boleh membuka fail itu dan menutup SCE CENTRAL.
  ["dragover", "drop"].forEach((n) => document.addEventListener(n, (ev) => { if (adaFail(ev) && !ev.defaultPrevented) { ev.preventDefault(); ev.dataTransfer.dropEffect = "none"; } }));
  function openForm(cfg) {
    closeModal();
    const dariButang = klikHalaman;
    const fields = cfg.fields.map((fd, i) => {
      const id = "fld-" + i, req = fd.required ? " required" : "", full = fd.full ? " full" : "";
      const attrs = id + '" name="' + fd.name + '"' + req + (fd.min != null ? ' min="' + fd.min + '"' : "") + (fd.max != null ? ' max="' + fd.max + '"' : "") + (fd.step ? ' step="' + fd.step + '"' : "") + (fd.maxlength ? ' maxlength="' + fd.maxlength + '"' : "");
      let ctl;
      if (fd.type === "confirm") return '<div class="field full"><label class="check-row" for="' + id + '"><input id="' + id + '" name="' + fd.name + '" type="checkbox"' + req + "> " + esc(fd.label) + (fd.required ? ' <span class="req">*</span>' : "") + '</label><span class="field-err" hidden></span></div>';
      if (fd.type === "select" || fd.type === "multiselect") ctl = '<select id="' + attrs + (fd.type === "multiselect" ? " multiple" : "") + ">" + (fd.options || []).map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(v) + '"' + (String(fd.value) === String(v) ? " selected" : "") + ">" + esc(l) + "</option>"; }).join("") + "</select>";
      else if (fd.type === "textarea") ctl = '<textarea id="' + attrs + ">" + esc(fd.value || "") + "</textarea>";
      else if (fd.type === "date") ctl = tarikhHtml('id="' + attrs, fd.value || "", "");
      else ctl = '<input id="' + attrs + ' type="' + (fd.type || "text") + '"' + (fd.type === "file" ? "" : ' value="' + esc(fd.value == null ? "" : fd.value) + '"') + ">";
      return '<div class="field' + full + '"><label for="' + id + '">' + esc(fd.label) + (fd.required ? ' <span class="req">*</span>' : "") + "</label>" + ctl + (fd.help ? '<span class="field-help">' + esc(fd.help) + "</span>" : "") + '<span class="field-err" hidden></span></div>';
    }).join("");
    modal.innerHTML = "<form novalidate>" + modalHead(cfg.title) + '<div class="modal-body">' + (cfg.intro || "") + (cfg.live ? note(cfg.liveNota || "Disimpan dalam SCE CENTRAL dan direkod dalam audit.") : note("Data contoh. Rekod disimpan dalam sesi tab ini sahaja.")) + '<div class="form-grid">' + fields + '</div></div><div class="modal-foot"><button type="button" class="btn" data-action="close-modal">Batal</button><button type="submit" class="btn primary">' + esc(cfg.submit || "Simpan") + "</button></div></form>";
    const form = modal.querySelector("form");
    form.querySelectorAll('input[type="file"]').forEach(dropSedia);
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (!validate(form)) return;
      const data = {}, fd = new FormData(form);
      fd.forEach((v, k) => { data[k] = typeof v === "string" ? v.trim() : v; });
      let tarikhRosak = "";
      form.querySelectorAll("input[data-tarikh][name]").forEach((el) => { if (el.value.trim() && !hbtKeIso(el.value)) tarikhRosak = el.value; data[el.name] = hbtKeIso(el.value); });
      if (tarikhRosak) { toast("Tarikh \"" + tarikhRosak + "\" tidak sah. Guna format hh/bb/tttt."); return; }
      cfg.fields.filter((x) => x.type === "multiselect").forEach((x) => { data[x.name] = fd.getAll(x.name); });
      closeModal();
      klikMasa = Date.now(); klikKini = dariButang;
      try { sbJaga(cfg.onSubmit(data), dariButang); } finally { klikKini = ""; }
      refresh();
    });
    modal.showModal();
  }
  function validate(form) {
    let firstBad = null;
    form.querySelectorAll("input[name],select[name],textarea[name]").forEach((el) => {
      const wrap = el.closest(".field"), err = wrap && wrap.querySelector(".field-err");
      if (el.type === "checkbox") {
        if (!el.required) return;
        const bad = !el.checked;
        if (wrap) wrap.classList.toggle("invalid", bad);
        if (err) { err.textContent = bad ? "Sila sahkan sebelum meneruskan." : ""; err.hidden = !bad; }
        if (bad && !firstBad) firstBad = el;
        return;
      }
      if (el.type !== "file" && typeof el.value === "string" && el.required && !el.value.trim()) el.value = "";
      let msg = "";
      if (el.validity.valueMissing) msg = "Medan ini wajib diisi.";
      else if (el.validity.rangeUnderflow) msg = "Nilai minimum ialah " + el.min + ".";
      else if (el.validity.rangeOverflow) msg = "Nilai maksimum ialah " + el.max + ".";
      else if (el.validity.badInput || el.validity.typeMismatch || el.validity.stepMismatch) msg = "Format nilai tidak sah.";
      if (wrap) wrap.classList.toggle("invalid", !!msg);
      if (err) { err.textContent = msg; err.hidden = !msg; }
      if (msg && !firstBad) firstBad = el;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }
  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast"; el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }
  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Fail contoh dimuat turun: " + name);
  }
  const csvCell = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = (title, rows) => "﻿" + ["# DATA CONTOH - " + title].concat(rows.map((r) => r.map(csvCell).join(","))).join("\r\n");
  const rm = (sen) => (sen / 100).toFixed(2);
  const addHistory = (rec, text) => rec.history.unshift({ at: nowIso(), by: me, text });
  const fileSize = (file) => (file.size >= 1048576 ? (file.size / 1048576).toFixed(1) + " MB" : Math.ceil(file.size / 1024) + " KB");

  /* ========== Tindakan ========== */
  const activeNames = (role) => D.users.filter((u) => u.status === "Aktif" && (!role || u.role === role)).map((u) => u.name);
  const assignableNames = () => D.users.filter((u) => u.status === "Aktif" && ["PROJECT MANAGER", "STAFF", "MANAGEMENT"].includes(u.role)).map((u) => u.name);
  const projectOptions = () => DAL.projects().filter((p) => p.approval === "APPROVED" && p.status !== "ARCHIVED").map((p) => [p.id, p.name]);
  const reasonField = (label) => [{ name: "reason", label, type: "textarea", required: true, full: true, maxlength: 300 }];
  const fileField = (label, help) => ({ name: "file", label, type: "file", required: true, full: true, help });
  function respondTask(t, answer, reason) {
    t.assign[me] = { state: answer, reason: reason || "" };
    addHistory(t, answer === "ACCEPTED" ? "Menerima tugasan" : "Menolak tugasan: " + reason);
    audit(answer === "ACCEPTED" ? "Terima tugasan" : "Tolak tugasan", "Tugasan", t.id, "BERJAYA", reason || "");
    notify([t.assignedBy], (answer === "ACCEPTED" ? "Tugasan diterima: " : "Tugasan ditolak: ") + t.title, "Oleh " + me + (reason ? " · " + reason : ""), "tasks", t.id, "task");
  }
  function setProjectStatus(p, status, text) {
    p.status = status; addHistory(p, text);
    notify([p.pm].concat(p.team), "Status projek berubah: " + p.name, status, "projects", p.id, "project");
  }
  const scopedProject = (id) => DAL.projects().find((x) => x.id === id);
  const logRequest = (p, action, noteText) => { (p.requestLog = p.requestLog || []).push({ action, by: me, role: SESSION.role, at: nowIso(), note: noteText || "" }); };
  const A = {
    skip() { content.focus(); },
    "menu-open"() { setDrawer(true); },
    "menu-close"() { setDrawer(false); },
    "close-modal"() { closeModal(); },
    go(el) { if (el.dataset.key) state.filters[el.dataset.key] = el.dataset.val; navigate(el.dataset.route); },
    filter(el) { state.filters[el.dataset.key] = el.dataset.val; refresh(); },
    "audit-clear"() { Object.assign(state.filters, { "audit.module": "Semua", "audit.user": "Semua", "audit.from": "", "audit.to": "", "audit.q": "" }); refresh(); },
    "cal-prev"() { moveMonth(-1); },
    "cal-next"() { moveMonth(1); },
    "cal-day"(el) { state.cal.sel = el.dataset.date; refresh(); },
    "notif-toggle"() { togglePop("notif"); },
    "profile-toggle"() { togglePop("profile"); },
    "bahasa-tukar"() { if (window.SCE_BAHASA) SCE_BAHASA.tetap(SCE_BAHASA.semasa === "en" ? "bm" : "en"); },
    /* Muat Terkini (09/12/2026): ganti Ctrl+Shift+R. Alamat unik (?kini=) memaksa pelayar mengambil index.html baharu; CSS/JS ikut ?v=. */
    "muat-terkini"() {
      if (simpanKini > 0) { toast("Masih menyimpan. Tunggu sekejap, kemudian tekan Muat Terkini semula."); return; }
      if (navigator.onLine === false) { toast("Tiada sambungan internet. Cuba semula bila talian ada."); return; }
      if ((qtBerubah() || (GJ.edit && GJ.edit.status !== "MUKTAMAD")) && !window.confirm("Borang yang sedang dibuka akan ditutup. Perubahan yang belum disimpan akan hilang. Muat terkini sekarang?")) return;
      const u = new URL(location.href); u.searchParams.set("kini", Date.now()); location.replace(u.href);
      return new Promise((ok) => setTimeout(ok, 15000)); // butang berputar sehingga halaman dimuat semula
    },
    "tema-tukar"() { if (!window.SCE_TEMA) return; SCE_TEMA.tetap(document.documentElement.getAttribute("data-theme") === "dark" ? "cerah" : "gelap"); temaIkon(); },
    "read-all"() { DAL.notifications().forEach((n) => { if (!n.readBy.includes(me)) n.readBy.push(me); }); refresh(); },
    "open-notif"(el) {
      const n = DAL.notifications().find((x) => x.id === el.dataset.id); if (!n) return;
      if (!n.readBy.includes(me)) n.readBy.push(me);
      closePops(); save();
      if (!canRoute(n.route)) { refresh(); return; }
      if (n.ref && (n.route === "tasks" || n.route === "projects")) state.pendingOpen = { type: n.route, ref: n.ref };
      navigate(n.route);
    },
    "demo-reset"() {
      [KEY_OPS, KEY_FIN, KEY_PERSONA, KEY_LOGIN].forEach(store.del);
      location.hash = "#dashboard"; location.reload();
    },
    "live-reload"(el) { const k = el.dataset.kind; LD[k] = null; LD.err[k] = null; liveLoad(k); refresh(); },
    "pl-tab"(el) { state.filters["pl.tab"] = el.dataset.id; refresh(); },
    "pl-pergi"(el) {
      const t = el.dataset.id, st = el.dataset.b;
      Object.assign(state.filters, { "pl.tab": t, "pl.kat": "Semua", "pl.orang": "", "pl.q": "" });
      if (t === "Calendar") Object.assign(state.filters, { "pl.view": st, "pl.cur": TODAY }); else if (st) state.filters["pl.st"] = st;
      refresh(); window.scrollTo(0, 0);
    },
    "pl-gerak"(el) { const n = +el.dataset.id, v = el.dataset.b, c = plCur(); state.filters["pl.cur"] = v === "Bulan" ? plTambahBulan(c, n) : plTambah(c, n * (v === "Minggu" ? 7 : 30)); refresh(); },
    "pl-kini"() { state.filters["pl.cur"] = TODAY; refresh(); },
    "pl-tl"(el) { const n = +el.dataset.id; state.filters["pl.pj.mula"] = n ? plTambahBulan(plTlMula(), n * Math.round(+f("pl.pj.bulan") / 2)) : ""; refresh(); },
    "pl-hari"(el) { plHariBuka(el.dataset.id); },
    "pl-buka"(el) { return plBuka(el.dataset.id); },
    "pl-baru"(el) { plBorang(el.dataset.b ? { tarikh_mula: el.dataset.b } : null); },
    "pl-sunting"(el) { plBorang(plAktiviti(el.dataset.id)); },
    "rs-baru"() { rsBaru(); },
    "rs-buka"(el) { rsButiran(el.dataset.id); },
    "rs-sunting"(el) { const x = rsCari(el.dataset.id); if (x) rsBorang(x); },
    "rs-buang"(el) { return rsBuang(el.dataset.id); },
    "pl-buang"(el) { return plBuang(el.dataset.id); },
    "pl-status"(el) { return plTukarStatus(el.dataset.id, el.dataset.b); },
    "live-detail"(el) { openLiveDetail(el.dataset.kunci); },
    "live-order"(el) { openLiveOrder(el.dataset.id); },
    "sb-borang"(el) { sbBorang(el.dataset.id || ""); },
    "imbas-mula"(el) { return imMula(el.dataset.id); },
    "sb-padam"(el) { sbPadam(el.dataset.id); },
    "sb-dok-salinan"(el) { const t = el.closest(".sb-fail"); t.querySelectorAll(".sb-dok-cek").forEach((x) => { x.checked = x.hasAttribute("data-salinan"); }); sbPilihKemas(t); },
    "sb-dok-buang"(el) { return sbDokBuang(el.closest(".sb-fail")); },
    "sb-dok"(el) { sbDokTambah(el.dataset.id, el.dataset.kat); },
    "sb-laporan"(el) { gsbMula(el.dataset.id); },
    "sb-penuh"(el) { return lpMula(el.dataset.id); },
    "lp-jana"(el) { return lpJana(el.dataset.id); },
    "lp-turun"() { lpTurun(); },
    "gsb-mula"() { gsbMula(""); },
    "gsb-pptx"() { gsbPptx(); },
    "gsb-cetak"() { gsbCetak(); },
    "sb-projek"(el) { const ref = el.dataset.ref; modal.close(); location.hash = "#projects"; const cuba = (n) => { if (LD.program && LD.order && PJ.meta !== null) pjBuka(ref); else if (n > 0) setTimeout(() => cuba(n - 1), 600); }; setTimeout(() => cuba(30), 300); },
    "lt-new"() { liveTaskNew(); },
    "lmp-tambah"(el) { ltLampiranTambah(el.dataset.task); },
    "lmp-lihat"(el) { ltLampiranLihat(el.dataset.id); },
    "lmp-sorok"(el) {
      const papar = !!el.dataset.papar, task = el.dataset.task, id = el.dataset.id;
      openForm({ live: true, title: (papar ? "Papar semula " : "Sorok ") + id, submit: papar ? "Papar" : "Sorok", fields: [{ name: "sebab", label: "Sebab", type: "textarea", required: true, full: true, maxlength: 200 }],
        onSubmit: async (d) => { try { await LIVE.api("tasks.lampiran.hide", { lampiran_id: id, sebab: d.sebab, papar: papar }); toast("Dikemas kini."); } catch (e) { toast(e.message); } liveTaskOpen(task); } });
    },
    "pj-buka"(el) { pjBuka(el.dataset.ref); },
    "pj-baru"() { pjBorang(null); },
    "pj-ubah"(el) { pjBorang(el.dataset.ref); },
    "pj-tugasan"(el) { liveTaskNew(el.dataset.ref); },
    "pj-dokumen"(el) { dkBorang(null, el.dataset.ref); },
    async "pj-tahap"(el) {
      const ref = el.dataset.ref, t = el.dataset.t, siap = el.dataset.siap === "null" ? null : el.dataset.siap === "1", jadiSiap = el.getAttribute("aria-pressed") !== "true";
      el.disabled = true;
      try {
        const o = await LIVE.api("projects.tahap", { project_id: ref, tahap: t, siap: siap });
        PJ.tahap = PJ.tahap || {}; PJ.tahap[ref] = PJ.tahap[ref] || {};
        if (siap === null) delete PJ.tahap[ref][t]; else PJ.tahap[ref][t] = { siap: siap, oleh: LIVE_USER.nama || LIVE_USER.emel, pada: o.pada };
        toast((jadiSiap ? "Ditanda selesai: " : "Dinyahtanda: ") + t.charAt(0).toUpperCase() + t.slice(1));
      } catch (e) { toast(e.message); }
      refresh(); pjBuka(ref);
    },
    "pj-laporan"(el) { dkBorang(null, el.dataset.ref, "Laporan"); },
    "pj-surat"(el) { dkBorang(null, el.dataset.ref, "Surat Jemputan"); },
    "pj-tapis"(el) { const t = el.dataset.tapis; state.filters["pj.status"] = t === "Selesai" ? "Selesai" : "Aktif"; state.filters["pj.jenis"] = t === "Signboard" ? "Signboard" : "Semua"; refresh(); },
    "st-foto"(el) { stFotoTukar(el.dataset.emel); },
    "st-foto-saya"() {
      closePops();
      if (ST.list) { stFotoTukar(LIVE_USER.emel); return; }
      return LIVE.api("staff.list").then((o) => { ST.list = o.staf || []; stAvatarSaya(); stFotoTukar(LIVE_USER.emel); }).catch((e) => toast(e.message));
    },
    "st-foto-buang"(el) { stFotoBuang(el.dataset.emel); },
    "st-profil"(el) { stProfil(el.dataset.emel); },
    // KPI Dashboard: set penapis sedia ada modul sasaran, kemudian navigasi (route tetap disemak oleh canRoute + server)
    "cc-pergi"(el) {
      const r = el.dataset.route; if (!r || !canRoute(r)) return;
      const k = (el.dataset.key || "").split("|"), v = (el.dataset.val || "").split("|");
      k.forEach((x, i) => { if (x) state.filters[x] = v[i] || ""; });
      navigate(r); // laluan sama (Planner): lukis semula terus
    },
    "akh-borang"(el) { akhBorang({ tetuan: el.dataset.tetuan || "", jprb: el.dataset.jprb || "", tarikh: el.dataset.tarikh || "" }); },
    "rj-reload"() { rjReload(); },
    "rj-jana"() { rjJanaBorang(null); },
    "rj-buka"(el) { rjBuka(el.dataset.id); },
    "rj-paut"(el) { rjPaut(el.dataset.id); },
    "rj-buang"(el) { rjBuang(el.dataset.id); },
    "pj-ruj"(el) { rjJanaBorang(el.dataset.ref); },
    "qt-ruj"() { qtRujukan(); },
    "qt-bank"() { qtBankSunting(); },
    "qt-no-guna"(el) { qtBaca(); QT.edit.no_quo = el.dataset.no; refresh(); },
    "dk-reload"() { dkReload(); },
    "dk-tambah"() { dkBorang(null); },
    "dk-lihat"(el) { dkLihat(el.dataset.id); },
    "dk-video"() { dkBorang(null, "", "Video"); },
    async "dk-salin"(el) {
      const d = (DK.list || []).find((x) => x.doc_id === el.dataset.id); if (!d) return;
      try { await navigator.clipboard.writeText(d.url); toast("Pautan disalin. Pastikan penerima ada akses kepada fail."); } catch (e) { window.prompt("Salin pautan ini:", d.url); }
    },
    "dk-ubah"(el) { dkBorang((DK.list || []).find((x) => x.doc_id === el.dataset.id)); },
    "dk-sorok"(el) { dkSorok(el.dataset.id, !!el.dataset.papar); },
    "dk-quo"(el) { closeModal(); location.hash = "#quotation"; qtBuka(el.dataset.id); },
    "qt-reload"() { qtReload(); },
    "qt-baru"() { qtPilihTemplat(); },
    "qt-gm-kira"() { qtBaca(); const D = QT.edit._tarikhPasang; if (!D) { toast("Isi tarikh pemasangan signboard dahulu (hh/bb/tttt)."); return; } qtKiraTarikh(QT.edit, D); toast("Tarikh dikira. Semak dan ubah jika perlu."); refresh(); },
    "qt-acara-tambah"() { qtBaca(); (QT.edit.acara = QT.edit.acara || []).push({ tajuk: "Sesi Libat Urus " + ["Pertama", "Kedua", "Ketiga", "Keempat", "Kelima"][QT.edit.acara.length] || "", tarikh: "", masa: "", tempat: "" }); refresh(); },
    "qt-acara-buang"(el) { qtBaca(); QT.edit.acara.splice(+el.dataset.i, 1); refresh(); },
    "qt-kal-tambah"() { qtBaca(); (QT.edit.kalendar = QT.edit.kalendar || []).push({ siapa: "SCE", perkara: "", tarikh: "" }); qtKalLukis(); const x = document.querySelectorAll("#qt-kal [data-k=perkara]"); if (x.length) x[x.length - 1].focus(); },
    "qt-kal-buang"(el) { qtBaca(); QT.edit.kalendar.splice(+el.dataset.i, 1); qtKalLukis(); },
    "qt-kal-susun"() { qtBaca(); const t = (QT.edit.terma || {}).tarikhAcara; if (!t) { toast("Isi tarikh majlis dahulu (hh/bb/tttt)."); return; } if (qtKalDiubah(QT.edit, t) && !window.confirm("Susun semula semua tarikh ikut tarikh majlis? Baris dan tarikh yang diubah sendiri akan diganti.")) return; qtKalSusun(t); toast("Calendar disusun ikut tarikh majlis."); },
    "qt-format-baharu"() {
      if (!window.confirm("Tukar quotation ini kepada format baharu?\n\nItem, harga dan maklumat pelanggan kekal. Terma diganti dengan terma baharu (Opsyen A dan B), dan calendar disusun ikut tarikh majlis.")) return;
      qtBaca(); const e = QT.edit, t = JSON.parse(JSON.stringify(QT.cfg.templat.COMSTRA_2)), lain = String((e.terma || {}).lain || "").trim();
      e.format = 2; e.pengenalan = String(e.pengenalan || "").replace(/^\s*Berikut adalah[^\n]*\n*/i, ""); e.syarat = t.syarat + (lain ? "\n" + lain : "");
      e.terma = Object.assign({}, e.terma, { bayaranPeratus: t.terma.bayaranPeratus, lain: "", tempohHari: "" }); e.kalendar = qtKalJana(e.terma.tarikhAcara); e._majlis = e.terma.tarikhAcara || "";
      refresh(); toast("Format baharu digunakan. Semak, kemudian tekan Simpan Draf.");
    },
    "qt-gm-tambah"() { qtBaca(); (QT.edit.garisMasa = QT.edit.garisMasa || []).push({ perkara: "", tarikh: "" }); refresh(); },
    "qt-gm-buang"(el) { qtBaca(); QT.edit.garisMasa.splice(+el.dataset.i, 1); refresh(); },
    "qt-buka"(el) { return qtBuka(el.dataset.id); },
    "qt-salin"() { if (qtBerubah() && !window.confirm("Ada perubahan yang belum disimpan. Salinan diambil daripada versi yang telah disimpan. Teruskan?")) return; return qtBuka(QT.edit.quo_id, true); },
    "qt-tutup"() { if (qtBerubah() && !window.confirm("Ada perubahan yang belum disimpan. Keluar tanpa simpan?")) return; QT.edit = null; refresh(); window.scrollTo(0, 0); },
    "qt-simpan"() { return qtSimpan(); },
    "qt-cetak"() { return qtCetak(); },
    "qt-invois"() { qtInvois(); },
    "qt-planner"(el) { qtKePlanner(el.dataset.sumber, +el.dataset.i); },
    "qt-buang"(el) { qtBuang(el.dataset.id); },
    "qt-fmt"(el) { qtFormat(el); },
    "qt-akaun-ganti"() { closeModal(); qtBaca(); qtAkaunGanti(QT.edit); toast("Ayat akaun ditukar. Tekan Simpan Draf."); refresh(); },
    "qt-tt"() { qtTandatangan(); },
    "qt-tambah-b"() { qtBaca(); QT.edit.bahagian.push({ tajuk: "", item: [{ perkara: "", keterangan: "", kuantiti: "1", harga: "" }] }); refresh(); },
    "qt-buang-b"(el) { qtBaca(); const b = QT.edit.bahagian[+el.dataset.b]; if (!b) return; if (!window.confirm("Buang bahagian \"" + (b.tajuk || "tanpa tajuk") + "\" (" + b.item.length + " item)?\n\nBahagian templat boleh ditambah semula melalui '+ Tambah bahagian…'.")) return; QT.edit.bahagian.splice(+el.dataset.b, 1); refresh(); },
    "qt-tambah-i"(el) { qtBaca(); QT.edit.bahagian[+el.dataset.b].item.push({ perkara: "", keterangan: "", kuantiti: "1", harga: "" }); refresh(); },
    "qt-buang-i"(el) { qtBaca(); QT.edit.bahagian[+el.dataset.b].item.splice(+el.dataset.i, 1); refresh(); },
    "qt-muktamad"() { openForm({ live: true, title: "Muktamadkan " + QT.edit.no_quo, submit: "Muktamadkan", intro: note("Perubahan terakhir akan disimpan, kemudian quotation dikunci dan dicetak dengan imej tandatangan + cop. Tekan Sunting jika perlu mengubahnya semula.") + (qtAkaunBeza(QT.edit).length ? note("Perhatian: akaun dalam Terma & Syarat tidak sama dengan Akaun Bank yang dipilih.") : ""), fields: [{ name: "ok", label: "Saya telah menyemak item, harga dan jumlah", type: "confirm", required: true }], onSubmit: () => qtStatus("MUKTAMAD") }); },
    "qt-bukasemula"() { openForm({ live: true, title: "Sunting quotation " + QT.edit.no_quo, submit: "Mula sunting", intro: note("Nombor quotation kekal sama. Selepas siap, tekan Muktamadkan semula supaya tandatangan + cop dicetak."), fields: [{ name: "sebab", label: "Sebab (min 5 aksara, contoh: tukar harga)", type: "textarea", required: true, full: true, maxlength: 300 }], onSubmit: (d) => { if (d.sebab.length < 5) { toast("Sebab wajib (min 5 aksara)."); return; } return qtStatus("DRAF", d.sebab); } }); },
    "foto-tambah"(el) { fotoTambah(el.dataset.id); },
    "foto-lihat"(el) { fotoLihat(el.dataset.id); },
    "foto-sorok"(el) {
      const papar = !!el.dataset.papar, ord = el.dataset.order, id = el.dataset.id;
      openForm({ live: true, title: (papar ? "Papar semula " : "Sorok ") + id, submit: papar ? "Papar" : "Sorok", fields: [{ name: "sebab", label: "Sebab", type: "textarea", required: true, full: true, maxlength: 200 }],
        onSubmit: async (d) => { try { await LIVE.api("foto.hide", { foto_id: id, sebab: d.sebab, papar: papar }); toast("Dikemas kini."); } catch (e) { toast(e.message); } sbSegar(() => openLiveOrder(ord)); } });
    },
    "gj-reload"() { gjReload(); },
    "gj-pekerja"(el) { gjPekerjaForm(el.dataset.id || ""); },
    "gj-baru"() { gjBaru(); },
    "gj-buka"(el) { return gjBuka(el.dataset.id); },
    "gj-padam-slip"(el) { gjBuang(el.dataset.id); },
    "gj-resit-tambah"(el) { gjResitTambah(el.dataset.k); },
    "gj-resit-lihat"(el) { gjResitLihat(el.dataset.id); },
    "gj-resit-buang"(el) { gjResitBuang(el.dataset.id); },
    "gj-tutup"() { GJ.edit = null; refresh(); },
    "gj-tambah"(el) { gjBacaBorang(); GJ.edit.item[el.dataset.k].push({ label: "", amaun: "" }); refresh(); },
    "gj-buang"(el) { gjBacaBorang(); GJ.edit.item[el.dataset.k].splice(+el.dataset.i, 1); refresh(); },
    "gj-simpan"() { gjSimpan(); },
    "gj-cetak"() { gjCetak(); },
    "gj-print"() {
      const t = document.title, m = [...document.querySelectorAll("#modal .note")].map((n) => /Nama fail cadangan: (.*)$/.exec(n.textContent)).find(Boolean); if (m) document.title = m[1];
      // Telefon (24/11/2026): susun halaman pada lebar desktop sebelum cetak supaya quotation / slip tidak "lari"; dipulihkan selepas cetak.
      const vp = document.querySelector("meta[name=viewport]"), asal = vp ? vp.getAttribute("content") : "";
      if (vp && window.innerWidth < 900) {
        vp.setAttribute("content", "width=1000");
        const pulih = () => { vp.setAttribute("content", asal); document.title = t; window.removeEventListener("afterprint", pulih); };
        window.addEventListener("afterprint", pulih);
        setTimeout(() => { window.print(); }, 400);
        return;
      }
      window.print(); document.title = t;
    },
    "gj-muktamad"() { openForm({ live: true, title: "Muktamadkan " + GJ.edit.slip_id, submit: "Muktamadkan", intro: note("Slip akan dikunci. Untuk mengubahnya semula, tekan Buka Semula dan nyatakan sebab (direkod dalam audit)."), fields: [{ name: "ok", label: "Saya telah menyemak semua amaun", type: "confirm", required: true }], onSubmit: () => gjStatus("MUKTAMAD") }); },
    "gj-bukasemula"() { openForm({ live: true, title: "Buka Semula " + GJ.edit.slip_id, submit: "Buka Semula", fields: [{ name: "sebab", label: "Sebab", type: "textarea", required: true, full: true, maxlength: 300 }], onSubmit: (d) => gjStatus("DRAF", d.sebab) }); },
    "lt-pw"() { closePops(); liveChangePassword(); },
    "lt-reset"(el) { liveResetPassword(el.dataset.emel, el.dataset.nama); },
    async "lt-read-all"() { try { await LIVE.api("notifications.read"); } catch (e) { toast(e.message); } LD.notif = null; liveLoad("notif"); },
    "lt-notif"(el) { closePops(); const id = el.dataset.id; ltTandaDibaca({ notif_id: el.dataset.notif || "" }); if (currentRoute() !== "tasks") location.hash = "#tasks"; setTimeout(() => liveTaskOpen(id), 200); },
    "lt-open"(el) { liveTaskOpen(el.dataset.id); },
    "lt-projek"(el) { pjPautTugasan(el.dataset.id); },
    "lt-act"(el) { liveTaskAction(el.dataset.id, el.dataset.t); },

    "open-project"(el, ev) { ev.preventDefault(); openProject(el.dataset.id); },
    "new-project"() {
      const pmField = POLICY.scope === "company" ? [{ name: "pm", label: "Pengurus projek utama", type: "select", options: activeNames("PROJECT MANAGER") }] : [];
      openForm({ title: POLICY.scope === "company" ? "Projek Baharu" : "Mohon Projek Baharu", submit: "Hantar Permohonan", intro: note("Permohonan dihantar dengan status PENDING APPROVAL. Hanya MANAGEMENT boleh meluluskan atau menolak. Projek yang diluluskan menjadi PLANNING."), fields: [
        { name: "name", label: "Nama projek", required: true, full: true, maxlength: 100 },
        { name: "client", label: "Pelanggan / Pemaju", required: true, maxlength: 100 }, { name: "location", label: "Lokasi", required: true, maxlength: 100 },
        { name: "description", label: "Keterangan", type: "textarea", full: true, maxlength: 400 }
      ].concat(pmField, [
        { name: "team", label: "Ahli pasukan", type: "multiselect", options: activeNames("STAFF"), help: "Tekan Ctrl untuk pilih lebih daripada seorang." },
        { name: "start", label: "Tarikh mula", type: "date", required: true, value: plus(7) }, { name: "target", label: "Sasaran siap", type: "date", required: true, value: plus(90) },
        { name: "priority", label: "Keutamaan", type: "select", options: ["Tinggi", "Sederhana", "Rendah"], value: "Sederhana" }
      ], can("finance.view") ? [{ name: "budget", label: "Belanjawan (RM)", type: "number", required: true, min: 0, step: "0.01", value: "10000" }] : []), onSubmit(d) {
        const id = "SCE-PRJ-" + YEAR + "-" + String(++D.projectSeq).padStart(4, "0");
        const p = { id, name: d.name, client: d.client, location: d.location, description: d.description || "—", pm: d.pm || me, team: d.team, start: d.start, target: d.target, priority: d.priority, status: "PENDING APPROVAL", schedule: "ON TRACK", progress: 0, approval: "PENDING", requestedBy: me, reason: "", requestLog: [], history: [] };
        logRequest(p, "DIHANTAR", ""); addHistory(p, "Permohonan projek dihantar"); D.projects.unshift(p);
        if (F && d.budget != null) { F.budgets[id] = { budget: RM(+d.budget), cost: 0 }; audit("Cipta belanjawan projek", "Kewangan", id, "BERJAYA", "Rekod belanjawan baharu", true); }
        audit("Mohon projek", "Projek", id, "BERJAYA", "Status PENDING APPROVAL"); notify(managementUsers(), "Permohonan projek baharu: " + d.name, "Dihantar oleh " + me, "projects", id, "project");
        toast("Permohonan " + id + " dihantar untuk kelulusan.");
      } });
    },
    "approve-project"(el) {
      const p = scopedProject(el.dataset.id); if (!p || p.approval !== "PENDING") return;
      if (!canDecideProject(p)) { audit("Lulus projek", "Projek", p.id, "DITOLAK", "Pemohon tidak boleh meluluskan permohonan sendiri"); toast("Permohonan sendiri mesti diputuskan oleh MANAGEMENT lain."); return; }
      p.approval = "APPROVED"; p.reason = ""; logRequest(p, "DILULUSKAN", "Status PLANNING");
      setProjectStatus(p, "PLANNING", "Permohonan diluluskan oleh " + me + "; status PLANNING");
      audit("Lulus projek", "Projek", p.id, "BERJAYA", "PENDING APPROVAL ke PLANNING"); notify([p.requestedBy], "Projek diluluskan: " + p.name, "Status kini PLANNING", "projects", p.id, "project");
      closeModal(); toast("Projek diluluskan dan kini PLANNING."); refresh();
    },
    "reject-project"(el) {
      const p = scopedProject(el.dataset.id); if (!p || p.approval !== "PENDING") return;
      if (!canDecideProject(p)) { audit("Tolak projek", "Projek", p.id, "DITOLAK", "Pemohon tidak boleh menolak permohonan sendiri"); toast("Permohonan sendiri mesti diputuskan oleh MANAGEMENT lain."); return; }
      openForm({ title: "Tolak Permohonan", submit: "Tolak", intro: note("Rekod permohonan dikekalkan. Pemohon boleh membuat pembetulan dan menghantar semula."), fields: reasonField("Sebab penolakan"), onSubmit(d) {
        p.approval = "REJECTED"; p.status = "REJECTED"; p.reason = d.reason; logRequest(p, "DITOLAK", d.reason); addHistory(p, "Permohonan ditolak: " + d.reason);
        audit("Tolak projek", "Projek", p.id, "BERJAYA", "PENDING APPROVAL ke REJECTED: " + d.reason); notify([p.requestedBy], "Projek ditolak: " + p.name, d.reason, "projects", p.id, "project"); toast("Permohonan ditolak dan direkod.");
      } });
    },
    "resubmit-project"(el) {
      const p = scopedProject(el.dataset.id); if (!p || !canResubmitProject(p)) return;
      openForm({ title: "Betulkan Permohonan: " + p.id, submit: "Hantar Semula", intro: note("Sebab penolakan: " + (p.reason || "—")) + note("Permohonan akan kembali kepada status PENDING APPROVAL untuk keputusan MANAGEMENT."), fields: [
        { name: "name", label: "Nama projek", required: true, full: true, maxlength: 100, value: p.name },
        { name: "client", label: "Pelanggan / Pemaju", required: true, maxlength: 100, value: p.client }, { name: "location", label: "Lokasi", required: true, maxlength: 100, value: p.location },
        { name: "description", label: "Keterangan", type: "textarea", full: true, maxlength: 400, value: p.description },
        { name: "start", label: "Tarikh mula", type: "date", required: true, value: p.start }, { name: "target", label: "Sasaran siap", type: "date", required: true, value: p.target },
        { name: "priority", label: "Keutamaan", type: "select", options: ["Tinggi", "Sederhana", "Rendah"], value: p.priority },
        { name: "change", label: "Pembetulan yang dibuat", type: "textarea", required: true, full: true, maxlength: 300 }
      ], onSubmit(d) {
        Object.assign(p, { name: d.name, client: d.client, location: d.location, description: d.description || "—", start: d.start, target: d.target, priority: d.priority, status: "PENDING APPROVAL", approval: "PENDING" });
        logRequest(p, "DIHANTAR SEMULA", d.change); addHistory(p, "Permohonan dibetulkan dan dihantar semula: " + d.change);
        audit("Hantar semula permohonan projek", "Projek", p.id, "BERJAYA", "REJECTED ke PENDING APPROVAL: " + d.change);
        notify(managementUsers(), "Permohonan projek dihantar semula: " + p.name, "Oleh " + me, "projects", p.id, "project"); toast("Permohonan " + p.id + " dihantar semula.");
      } });
    },
    "edit-project"(el) {
      const p = scopedProject(el.dataset.id); if (!p || !canEditProject(p)) return;
      openForm({ title: "Kemas Kini: " + p.name, submit: "Simpan", fields: [
        { name: "status", label: "Status", type: "select", options: ["PLANNING", "ACTIVE", "ON HOLD", "COMPLETED", "CANCELLED"], value: p.status },
        { name: "schedule", label: "Status jadual", type: "select", options: SCHEDULE, value: p.schedule },
        { name: "progress", label: "Kemajuan (%)", type: "number", required: true, min: 0, max: 100, step: "1", value: p.progress },
        { name: "target", label: "Sasaran siap", type: "date", required: true, value: p.target }
      ], onSubmit(d) {
        const before = p.status; p.schedule = d.schedule; p.progress = +d.progress; p.target = d.target;
        if (d.status !== before) setProjectStatus(p, d.status, "Status ditukar daripada " + before + " kepada " + d.status); else addHistory(p, "Kemajuan dikemas kini kepada " + p.progress + "%");
        audit("Kemas kini projek", "Projek", p.id, "BERJAYA", before + " ke " + d.status + ", " + p.progress + "%"); toast("Projek dikemas kini.");
      } });
    },
    "archive-project"(el) {
      const p = scopedProject(el.dataset.id); if (!p || p.status === "ARCHIVED") return;
      openForm({ title: "Arkib Projek", submit: "Arkib", intro: note("Arkib mengekalkan rekod, dokumen dan sejarah projek ini."), fields: reasonField("Sebab"), onSubmit(d) {
        setProjectStatus(p, "ARCHIVED", "Projek diarkib: " + d.reason); audit("Arkib projek", "Projek", p.id, "BERJAYA", d.reason); toast("Projek diarkib. Rekod dikekalkan.");
      } });
    },

    "open-task"(el) { openTask(el.dataset.id); },
    "new-task"() {
      openForm({ title: "Tugasan Baharu", submit: "Cipta Tugasan", intro: note("Anda akan menjadi pemberi tugas dan penyemak tugasan ini."), fields: [
        { name: "title", label: "Tajuk tugasan", required: true, full: true, maxlength: 120 }, { name: "description", label: "Keterangan", type: "textarea", full: true, maxlength: 400 },
        { name: "project", label: "Projek (pilihan)", type: "select", options: [["", "Tiada projek"]].concat(projectOptions()), full: true },
        { name: "category", label: "Kategori", required: true, maxlength: 60, value: "Pentadbiran" }, { name: "primary", label: "Penerima utama", type: "select", options: assignableNames() },
        { name: "additional", label: "Penerima tambahan", type: "multiselect", options: assignableNames(), help: "Tekan Ctrl untuk pilih lebih daripada seorang." },
        { name: "priority", label: "Keutamaan", type: "select", options: ["Tinggi", "Sederhana", "Rendah"], value: "Sederhana" }, { name: "start", label: "Tarikh mula", type: "date", required: true, value: TODAY }, { name: "due", label: "Tarikh akhir", type: "date", required: true, value: plus(7) }
      ], onSubmit(d) {
        const id = nextId("TSK"), additional = d.additional.filter((n) => n !== d.primary), assign = {};
        [d.primary].concat(additional).forEach((n) => { assign[n] = { state: "PENDING ACCEPTANCE", reason: "" }; });
        const t = { id, title: d.title, description: d.description || "—", project: d.project, category: d.category, assignedBy: me, reviewer: me, primary: d.primary, additional, start: d.start, due: d.due, priority: d.priority, status: "TODO", progress: 0, assign, notes: [], comments: [], attachments: [], history: [] };
        addHistory(t, "Tugasan diberikan kepada " + d.primary); D.tasks.unshift(t);
        audit("Beri tugasan", "Tugasan", id, "BERJAYA", "Kepada " + d.primary); notify([d.primary].concat(additional), "Tugasan baharu: " + d.title, "Diberikan oleh " + me, "tasks", id, "task"); toast("Tugasan dicipta.");
      } });
    },
    "accept-task"(el) { const t = findTask(el.dataset.id); if (t && isMine(t) && myAssign(t) === "PENDING ACCEPTANCE") { respondTask(t, "ACCEPTED"); closeModal(); toast("Tugasan diterima."); refresh(); } },
    "reject-task"(el) {
      const t = findTask(el.dataset.id); if (!t || !isMine(t) || myAssign(t) !== "PENDING ACCEPTANCE") return;
      openForm({ title: "Tolak Tugasan", submit: "Tolak", fields: reasonField("Sebab penolakan"), onSubmit(d) { respondTask(t, "REJECTED", d.reason); toast("Tugasan ditolak."); } });
    },
    "task-progress"(el) {
      const t = findTask(el.dataset.id); if (!t || !canWorkOnTask(t)) return;
      openForm({ title: "Kemas Kini Kemajuan", submit: "Simpan", intro: note("Kemajuan 100% tidak menandakan tugasan selesai. Penyiapan memerlukan semakan dan kelulusan."), fields: [{ name: "progress", label: "Kemajuan (%)", type: "number", required: true, min: 0, max: 100, step: "1", value: t.progress }, { name: "note", label: "Nota kerja", type: "textarea", full: true, maxlength: 400 }], onSubmit(d) {
        t.progress = +d.progress; if (d.note) t.notes.unshift({ at: nowIso(), by: me, text: d.note });
        if (t.status === "TODO" && t.progress > 0) t.status = "IN PROGRESS"; // kerja bermula; tidak sekali-kali terus COMPLETED
        addHistory(t, "Kemajuan " + t.progress + "%"); audit("Kemas kini kemajuan tugasan", "Tugasan", t.id, "BERJAYA", t.progress + "%"); toast("Kemajuan disimpan.");
      } });
    },
    "submit-review"(el) {
      const t = findTask(el.dataset.id); if (!t || !canSubmitTask(t)) return;
      t.status = "PENDING REVIEW"; addHistory(t, "Dihantar untuk semakan"); audit("Hantar tugasan untuk semakan", "Tugasan", t.id);
      notify([t.reviewer], "Tugasan dihantar untuk semakan: " + t.title, "Daripada " + me, "tasks", t.id, "task"); closeModal(); toast("Dihantar untuk semakan."); refresh();
    },
    "approve-task"(el) {
      const t = findTask(el.dataset.id); if (!t || !canApproveTask(t)) { audit("Lulus tugasan", "Tugasan", el.dataset.id, "DITOLAK", "Tiada kebenaran"); return; }
      t.status = "COMPLETED"; t.progress = 100; addHistory(t, "Diluluskan oleh " + me); audit("Lulus tugasan", "Tugasan", t.id);
      notify(activeAssignees(t), "Tugasan diluluskan: " + t.title, "Oleh " + me, "tasks", t.id, "task"); closeModal(); toast("Tugasan diluluskan dan selesai."); refresh();
    },
    "return-task"(el) {
      const t = findTask(el.dataset.id); if (!t || !canApproveTask(t)) return;
      openForm({ title: "Pulangkan untuk Pembetulan", submit: "Pulangkan", fields: [{ name: "note", label: "Nota pembetulan", type: "textarea", required: true, full: true, maxlength: 400 }], onSubmit(d) {
        t.status = "REVISION REQUIRED"; t.notes.unshift({ at: nowIso(), by: me, text: d.note }); addHistory(t, "Dipulangkan untuk pembetulan"); audit("Pulangkan tugasan", "Tugasan", t.id, "BERJAYA", d.note);
        notify(activeAssignees(t), "Tugasan perlu pembetulan: " + t.title, d.note, "tasks", t.id, "task"); toast("Tugasan dipulangkan.");
      } });
    },
    "task-comment"(el) { const t = findTask(el.dataset.id); if (t) openForm({ title: "Tambah Komen", submit: "Hantar", fields: [{ name: "text", label: "Komen", type: "textarea", required: true, full: true, maxlength: 400 }], onSubmit(d) { t.comments.unshift({ at: nowIso(), by: me, text: d.text }); addHistory(t, "Komen ditambah"); audit("Komen tugasan", "Tugasan", t.id); toast("Komen ditambah."); } }); },
    "task-attach"(el) { const t = findTask(el.dataset.id); if (t) openForm({ title: "Tambah Lampiran", submit: "Tambah", fields: [fileField("Fail", "Hanya nama fail direkod. Fail tidak dihantar ke mana-mana.")], onSubmit(d) { t.attachments.unshift({ name: d.file.name, by: me }); addHistory(t, "Lampiran ditambah"); audit("Lampiran tugasan", "Tugasan", t.id); toast("Lampiran direkod."); } }); },

    "new-event"() {
      const scoped = POLICY.scope === "company" ? [["", "Tiada projek"]].concat(projectOptions()) : projectOptions().filter(([id]) => ownsProject(id));
      if (!scoped.length) { toast("Tiada projek anda untuk dipautkan."); return; }
      openForm({ title: "Event Baharu", submit: "Tambah Event", fields: [
        { name: "name", label: "Nama event", required: true, full: true, maxlength: 120 }, { name: "type", label: "Jenis", type: "select", options: PROGRAM_TYPES }, { name: "date", label: "Tarikh", type: "date", required: true, value: state.cal.sel },
        { name: "place", label: "Lokasi", required: true, full: true, maxlength: 120 }, { name: "project", label: "Pautan projek", type: "select", options: scoped, full: true }, { name: "assigned", label: "Ditugaskan kepada", type: "multiselect", options: activeNames("STAFF"), full: true }
      ], onSubmit(d) {
        const id = nextId("EVT"); D.events.push({ id, name: d.name, type: d.type, status: "Dirancang", date: d.date, place: d.place, project: d.project, assigned: d.assigned });
        state.cal.sel = d.date; state.cal.y = +d.date.slice(0, 4); state.cal.m = +d.date.slice(5, 7) - 1;
        audit("Tambah program", "Program", id, "BERJAYA", d.type); notify(d.assigned, "Program baharu: " + d.name, d.type + " · " + fmtDate(d.date), "programs", id, "event"); toast("Event ditambah pada " + fmtDate(d.date) + ".");
      } });
    },
    "edit-event"(el) {
      const e = DAL.events().find((x) => x.id === el.dataset.id); if (!e || !canManageEvent(e)) return;
      openForm({ title: "Kemas Kini: " + e.name, submit: "Simpan", fields: [{ name: "status", label: "Status", type: "select", options: ["Dirancang", "Selesai", "Ditangguh", "Batal"], value: e.status, full: true }], onSubmit(d) { const b = e.status; e.status = d.status; audit("Kemas kini program", "Program", e.id, "BERJAYA", b + " ke " + d.status); notify(e.assigned, "Status program berubah: " + e.name, d.status, "programs", e.id, "event"); toast("Program dikemas kini."); } });
    },
    "new-permit"() {
      openForm({ title: "Daftar Permit DBKL", submit: "Daftar Permit", fields: [
        { name: "category", label: "Kategori", type: "select", options: ["R3", "R5", "R7"] }, { name: "contractor", label: "Kontraktor", type: "select", options: D.contractors.filter((c) => c.status === "Aktif").map((c) => c.name) },
        { name: "place", label: "Lokasi", required: true, full: true, maxlength: 120 }, { name: "expiry", label: "Tarikh tamat", type: "date", required: true, value: plus(180) }
      ], onSubmit(d) { const id = nextId("PMT"); D.permits.push({ id, category: d.category, contractor: d.contractor, place: d.place, expiry: d.expiry, pm: POLICY.scope === "company" ? PM1 : me, staff: [] }); audit("Daftar permit", "DBKL", id, "BERJAYA", d.category); toast("Permit " + id + " didaftarkan."); } });
    },
    "update-wo"(el) {
      const w = DAL.workOrders().find((x) => x.id === el.dataset.id); if (!w || !canUpdateWo(w)) return;
      openForm({ title: "Kemas Kini " + w.id, submit: "Simpan", fields: [{ name: "status", label: "Status", type: "select", options: ["Belum Mula", "Dalam Proses", "Semakan", "Selesai"], value: w.status, full: true }], onSubmit(d) { const b = w.status; w.status = d.status; audit("Kemas kini work order", "DBKL", w.id, "BERJAYA", b + " ke " + d.status); notify([w.pm].concat(w.staff), "Kemas kini work order " + w.id, "Status: " + d.status, "dbkl", w.id, "dbkl"); toast("Work order dikemas kini."); } });
    },
    "new-evidence"(el) {
      const w = DAL.workOrders().find((x) => x.id === el.dataset.id); if (!w || !canUpdateWo(w)) return;
      openForm({ title: "Bukti untuk " + w.id, submit: "Rekod", fields: [fileField("Foto / fail", "Hanya nama fail direkod. Fail tidak dihantar ke mana-mana.")], onSubmit(d) { const id = nextId("EVD"); D.evidence.unshift({ id, wo: w.id, file: d.file.name, date: TODAY, by: me }); audit("Rekod bukti", "DBKL", id, "BERJAYA", w.id); toast("Bukti direkod."); } });
    },
    "new-update"() {
      openForm({ title: "Kemas Kini Kerja", submit: "Hantar", fields: [{ name: "text", label: "Kemas kini", type: "textarea", required: true, full: true, maxlength: 400 }], onSubmit(d) { D.updates.unshift({ text: d.text, date: TODAY, by: me }); audit("Kemas kini kerja", "Workspace", "—"); toast("Kemas kini dihantar."); } });
    },
    "new-instruction"() {
      openForm({ title: "Arahan Pengurusan", submit: "Hantar", fields: [{ name: "to", label: "Penerima", type: "multiselect", required: true, options: activeNames().filter((n) => n !== me), full: true, help: "Tekan Ctrl untuk pilih lebih daripada seorang." }, { name: "text", label: "Arahan", type: "textarea", required: true, full: true, maxlength: 300 }], onSubmit(d) { notify(d.to, "Arahan pengurusan daripada " + me, d.text, "notifications", "", "instruction"); audit("Hantar arahan pengurusan", "Notifikasi", "—", "BERJAYA", d.to.length + " penerima"); toast("Arahan dihantar dalam aplikasi. Emel belum disambung."); } });
    },

    "open-doc"(el) { openDoc(el.dataset.id); },
    "new-doc"(el) {
      const company = POLICY.scope === "company", projects = company ? [["", "Tiada (dokumen syarikat)"]].concat(projectOptions()) : DAL.projects().filter((p) => p.status !== "ARCHIVED").map((p) => [p.id, p.name]);
      if (!projects.length) { toast("Tiada projek dalam skop anda."); return; }
      openForm({ title: "Muat Naik Dokumen", submit: "Tambah ke Repositori", fields: [
        fileField("Fail", "Hanya nama dan saiz fail direkod. Fail tidak dihantar ke mana-mana."),
        { name: "category", label: "Kategori", type: "select", options: docCategories() }, { name: "project", label: "Projek", type: "select", options: projects, value: el.dataset.project || "" }
      ], onSubmit(d) {
        const fin = d.category === FINANCIAL_DOC && !!F, doc = makeDoc(nextId("DOC"), d.file.name, d.category, d.project, me, 1, 0, fileSize(d.file));
        (fin ? F.documents : D.documents).unshift(doc); audit("Muat naik dokumen", "Dokumen", doc.id, "BERJAYA", fin ? "Dokumen kewangan" : d.category, fin); toast("Dokumen ditambah ke repositori contoh.");
      } });
    },
    "doc-version"(el) {
      const doc = DAL.documents().find((x) => x.id === el.dataset.id); if (!doc) return;
      openForm({ title: "Versi Baharu: " + doc.name, submit: "Tambah Versi", fields: [fileField("Fail", "Hanya nama dan saiz fail direkod.")], onSubmit(d) { doc.version += 1; doc.date = TODAY; doc.size = fileSize(d.file); doc.versions.unshift({ v: doc.version, date: TODAY, by: me }); audit("Versi dokumen baharu", "Dokumen", doc.id, "BERJAYA", "v" + doc.version, doc.category === FINANCIAL_DOC); toast("Versi " + doc.version + " direkod."); } });
    },
    "dl-doc"(el) {
      const d = DAL.documents().find((x) => x.id === el.dataset.id); if (!d) { toast("Dokumen ini tiada dalam skop akses anda."); return; }
      audit("Muat turun dokumen", "Dokumen", d.id, "BERJAYA", d.category === FINANCIAL_DOC ? "Dokumen kewangan" : d.category, d.category === FINANCIAL_DOC);
      download(d.name.replace(/\.[^.]+$/, "") + " (contoh).txt", "DATA CONTOH\nIni bukan dokumen sebenar.\n\nNama: " + d.name + "\nKategori: " + d.category + "\nVersi: " + d.version + "\n", "text/plain;charset=utf-8");
    },
    "export-analytics"() {
      const n = +f("analytics.period"), labels = lastMonths(n), done = D.tasksDone.slice(-n);
      audit("Export analytics", "Analytics", "CSV");
      download("sce-analytics-contoh.csv", csv("Business Analytics", [["Bulan", "Tugasan Selesai"]].concat(labels.map((l, i) => [l, done[i]]))), "text/csv;charset=utf-8");
    },

    "new-expense"() {
      openForm({ title: "Rekod Perbelanjaan", submit: "Hantar untuk Kelulusan", intro: note("Pencipta transaksi tidak boleh meluluskan transaksinya sendiri."), fields: [
        { name: "category", label: "Kategori", type: "select", options: ["Kos Projek", "Kontraktor", "Operasi"] }, { name: "amount", label: "Amaun (RM)", type: "number", required: true, min: 0.01, step: "0.01" },
        { name: "desc", label: "Keterangan", required: true, full: true, maxlength: 120, help: "Direkodkan pada bulan semasa selepas diluluskan." }
      ], onSubmit(d) { const id = nextId("EXP"); F.expenses.unshift({ id, category: d.category, desc: d.desc, amount: RM(+d.amount), date: TODAY, maker: me, status: "Menunggu Kelulusan" }); audit("Rekod perbelanjaan", "Kewangan", id, "BERJAYA", "Menunggu kelulusan", true); toast("Perbelanjaan menunggu kelulusan."); } });
    },
    "new-income"() {
      openForm({ title: "Rekod Pendapatan", submit: "Hantar untuk Kelulusan", intro: note("Pencipta transaksi tidak boleh meluluskan transaksinya sendiri."), fields: [{ name: "desc", label: "Keterangan", required: true, full: true, maxlength: 120 }, { name: "amount", label: "Amaun (RM)", type: "number", required: true, min: 0.01, step: "0.01", full: true, help: "Direkodkan pada bulan semasa selepas diluluskan." }], onSubmit(d) { const id = nextId("INC"); F.incomes.unshift({ id, desc: d.desc, amount: RM(+d.amount), date: TODAY, maker: me, status: "Menunggu Kelulusan" }); audit("Rekod pendapatan", "Kewangan", id, "BERJAYA", "Menunggu kelulusan", true); toast("Pendapatan menunggu kelulusan."); } });
    },
    "approve-tx"(el) {
      const kind = el.dataset.kind, list = { expense: F.expenses, income: F.incomes, payment: F.payments }[kind], tx = list.find((x) => x.id === el.dataset.id);
      if (!tx || tx.status !== "Menunggu Kelulusan") return;
      if (tx.maker === me) { audit("Lulus transaksi", "Kewangan", tx.id, "DITOLAK", "Maker-Checker: pencipta sendiri", true); toast("Pencipta tidak boleh meluluskan transaksi sendiri."); refresh(); return; }
      tx.status = kind === "payment" ? "Dibayar" : "Diluluskan";
      if (kind === "income") F.months.rev[11] += tx.amount;
      if (kind === "expense") F.months[{ "Kos Projek": "projek", Kontraktor: "kontraktor", Operasi: "operasi" }[tx.category]][11] += tx.amount;
      audit("Lulus transaksi", "Kewangan", tx.id, "BERJAYA", "Pencipta: " + tx.maker, true);
      notify([tx.maker], "Transaksi " + tx.id + " diluluskan", "Oleh " + me, "finance", "", "finance", true); toast("Transaksi " + tx.id + " diluluskan."); refresh();
    },
    "export-fin"(el) {
      const w = finWindow(+f("finance.period")), id = el.dataset.id;
      const map = {
        pl: ["Penyata Untung Rugi", [["Bulan", "Pendapatan (RM)", "Perbelanjaan (RM)", "Untung Bersih (RM)"]].concat(w.map((r) => [r.label, rm(r.rev), rm(r.exp), rm(r.rev - r.exp)]))],
        cost: ["Kos Projek", [["Projek", "Belanjawan (RM)", "Kos (RM)", "Baki (RM)"]].concat(financeProjects().map((p) => [p.name, rm(projFin(p).budget), rm(projFin(p).cost), rm(projFin(p).budget - projFin(p).cost)]))],
        exp: ["Perbelanjaan Bulanan", [["Bulan", "Kos Projek (RM)", "Kontraktor (RM)", "Operasi (RM)"]].concat(w.map((r) => [r.label, rm(r.projek), rm(r.kontraktor), rm(r.operasi)]))],
        pay: ["Bayaran Kontraktor", [["ID", "Kontraktor", "Amaun (RM)", "Status"]].concat(F.payments.map((p) => [p.id, p.contractor, rm(p.amount), p.status]))]
      };
      audit("Export kewangan", "Kewangan", map[id][0], "BERJAYA", "CSV", true);
      download("sce-" + id + "-contoh.csv", csv(map[id][0], map[id][1]), "text/csv;charset=utf-8");
    },

    "new-user"() {
      openForm({ title: "Pengguna Baharu", submit: "Tambah Pengguna", intro: note("Super Admin hanya boleh dilantik daripada pengguna MANAGEMENT yang aktif."), fields: [
        { name: "name", label: "Nama", required: true, full: true, maxlength: 80 }, { name: "title", label: "Jawatan", required: true, maxlength: 80 }, { name: "dept", label: "Jabatan", type: "select", options: ["Operasi", "Komunikasi", "Kewangan", "Pentadbiran", "Pengurusan"] },
        { name: "role", label: "Role", type: "select", options: ROLES.filter((r) => r !== "SUPER ADMIN"), value: "STAFF", full: true }
      ], onSubmit(d) { D.users.push({ name: d.name, title: d.title, dept: d.dept, role: d.role, status: "Aktif", email: "pengguna" + (D.users.length + 1) + "@contoh.example" }); audit("Cipta pengguna", "Akses", d.name, "BERJAYA", d.role); toast("Pengguna ditambah."); } });
    },
    "change-role"(el) {
      const u = D.users[+el.dataset.i]; if (!u || u.role === "SUPER ADMIN") return;
      openForm({ title: "Tukar Role: " + u.name, submit: "Simpan", intro: note("Berkuat kuasa selepas sesi pengguna dimuat semula."), fields: [{ name: "role", label: "Role", type: "select", options: ROLES.filter((r) => r !== "SUPER ADMIN"), value: u.role, full: true, help: "SUPER ADMIN hanya boleh dilantik melalui tindakan Lantik Super Admin." }].concat(reasonField("Sebab perubahan")), onSubmit(d) { const b = u.role; if (b === d.role) { toast("Tiada perubahan role."); return; } u.role = d.role; audit("Tukar role pengguna", "Akses", u.name, "BERJAYA", b + " ke " + d.role + " · Sebab: " + d.reason); toast("Role dikemas kini."); } });
    },
    "appoint-sa"(el) {
      const u = D.users[+el.dataset.i]; if (!u || u.role !== "MANAGEMENT" || u.status !== "Aktif") return;
      openForm({ title: "Lantik Super Admin: " + u.name, submit: "Sahkan Pelantikan", intro: note("Pelantikan ini untuk " + u.name + " sahaja. Pengguna MANAGEMENT lain tidak terjejas. Simulasi DEV: tiada akaun sebenar diubah."), fields: reasonField("Sebab pelantikan").concat([{ name: "confirm", label: "Saya sahkan pelantikan " + u.name + " sebagai SUPER ADMIN.", type: "confirm", required: true }]), onSubmit(d) {
        u.role = "SUPER ADMIN"; u.formerRole = "MANAGEMENT";
        audit("Lantik Super Admin", "Akses", u.name, "BERJAYA", "MANAGEMENT ke SUPER ADMIN · Sebab: " + d.reason); notify([u.name], "Anda dilantik sebagai Super Admin", "Oleh " + me, "dashboard", "", "access");
        toast(u.name + " dilantik. Berkuat kuasa selepas sesi dimuat semula.");
      } });
    },
    "remove-sa"(el) {
      const u = D.users[+el.dataset.i]; if (!u || u.role !== "SUPER ADMIN") return;
      if (u.status === "Aktif" && activeSuperAdmins().length <= 1) { audit("Gugur Super Admin", "Akses", u.name, "DITOLAK", "Super Admin terakhir yang aktif"); toast("Super Admin terakhir yang aktif tidak boleh digugurkan."); refresh(); return; }
      openForm({ title: "Gugur Super Admin: " + u.name, submit: "Sahkan Pengguguran", intro: note("Simulasi DEV: tiada akaun sebenar diubah."), fields: reasonField("Sebab").concat([{ name: "confirm", label: "Saya sahkan pengguguran " + u.name + " daripada SUPER ADMIN.", type: "confirm", required: true }]), onSubmit(d) {
        if (u.status === "Aktif" && activeSuperAdmins().length <= 1) { audit("Gugur Super Admin", "Akses", u.name, "DITOLAK", "Super Admin terakhir yang aktif"); toast("Super Admin terakhir yang aktif tidak boleh digugurkan."); return; }
        const back = u.formerRole || "MANAGEMENT"; u.role = back;
        audit("Gugur Super Admin", "Akses", u.name, "BERJAYA", "SUPER ADMIN ke " + back + " · Sebab: " + d.reason); toast("Role dikemas kini. Berkuat kuasa selepas sesi dimuat semula.");
      } });
    },
    "toggle-user"(el) {
      const u = D.users[+el.dataset.i]; if (!u) return;
      if (u.role === "SUPER ADMIN" && u.status === "Aktif" && activeSuperAdmins().length <= 1) { audit("Tukar status pengguna", "Akses", u.name, "DITOLAK", "Super Admin terakhir yang aktif"); toast("Super Admin terakhir yang aktif dilindungi."); refresh(); return; }
      u.status = u.status === "Aktif" ? "Tidak Aktif" : "Aktif"; audit("Tukar status pengguna", "Akses", u.name, "BERJAYA", u.status); toast(u.name + " kini " + u.status + "."); refresh();
    }
  };
  function moveMonth(delta) {
    const d = new Date(Date.UTC(state.cal.y, state.cal.m + delta, 1));
    state.cal.y = d.getUTCFullYear(); state.cal.m = d.getUTCMonth(); refresh();
  }

  /* ========== Notifikasi, popover, menu ========== */
  function renderNotifsLive() {
    const b = $("#notif-btn"), pop = $("#notif-pop");
    if (LIVE_USER.role === "VIEWER") { $("#notif-wrap").innerHTML = ""; return; }
    if (!LD.notif && !LD.err.notif) liveLoad("notif");
    const d = LD.notif || { notifikasi: [], belumDibaca: 0 }, unread = d.belumDibaca;
    b.innerHTML = icon("bell") + (unread ? '<span class="count-dot">' + unread + "</span>" : "");
    b.setAttribute("aria-label", "Notifikasi, " + unread + " belum dibaca");
    const body = LD.err.notif ? '<p class="small muted" style="padding:12px">' + esc(LD.err.notif) + "</p>" : !LD.notif ? '<p class="small muted" style="padding:12px">Memuatkan…</p>' :
      d.notifikasi.length ? d.notifikasi.slice(0, 10).map((n) => '<button type="button" class="notif-item' + (n.dibaca ? "" : " unread") + '" data-action="lt-notif" data-id="' + esc(n.task_id) + '" data-notif="' + esc(n.notif_id) + '"><strong>' + esc(n.title) + "</strong><span>" + esc(n.task_id) + " · " + fmtDateTime(n.at) + "</span></button>").join("") : '<p class="small muted" style="padding:12px">Tiada notifikasi.</p>';
    pop.innerHTML = '<div class="notif-head"><h2>Notifikasi ' + liveTagDev + "</h2>" + (unread ? '<button type="button" class="link-btn" data-action="lt-read-all">Tandai semua dibaca</button>' : "") + '</div><div class="notif-list">' + body + "</div>";
  }
  function renderNotifs() {
    if (LIVE_USER) { renderNotifsLive(); return; }
    const wrap = $("#notif-wrap");
    if (!can("notifications.receive")) { wrap.innerHTML = ""; return; }
    const list = DAL.notifications(), unread = list.filter((n) => !n.readBy.includes(me)).length;
    const b = $("#notif-btn");
    b.innerHTML = icon("bell") + (unread ? '<span class="count-dot">' + unread + "</span>" : "");
    b.setAttribute("aria-label", "Notifikasi, " + unread + " belum dibaca");
    $("#notif-pop").innerHTML = '<div class="notif-head"><h2>Notifikasi ' + demoTag + "</h2>" + (unread ? '<button type="button" class="link-btn" data-action="read-all">Tandai semua dibaca</button>' : "") + '</div><div class="notif-list">' +
      (list.length ? list.slice(0, 8).map((n) => '<button type="button" class="notif-item' + (n.readBy.includes(me) ? "" : " unread") + '" data-action="open-notif" data-id="' + esc(n.id) + '"><strong>' + esc(n.title) + "</strong><span>" + esc(n.sub) + " · " + fmtDateTime(n.at) + "</span></button>").join("") : '<div class="empty">Tiada notifikasi.</div>') + '</div><a class="notif-all" href="#notifications">Buka Notification Centre</a>';
  }
  function closePops() {
    [["notif", "#notif-btn"], ["profile", "#profile-btn"]].forEach(([n, b]) => { const pop = $("#" + n + "-pop"), btnEl = $(b); if (pop) pop.hidden = true; if (btnEl) btnEl.setAttribute("aria-expanded", "false"); });
  }
  function togglePop(name) {
    const pop = $("#" + name + "-pop"), willOpen = pop.hidden;
    closePops();
    if (willOpen) { pop.hidden = false; $("#" + name + "-btn").setAttribute("aria-expanded", "true"); }
  }
  function setDrawer(open) {
    document.body.classList.toggle("nav-open", open);
    $("#scrim").hidden = !open;
    $("#menu-btn").setAttribute("aria-expanded", String(open));
    if (open) { const a = $("#nav a"); if (a) a.focus(); }
  }

  /* ========== Pendengar acara ========== */
  document.addEventListener("click", (ev) => {
    const el = ev.target.closest("[data-action]");
    if (el && A[el.dataset.action]) {
      const need = ACTION_CAPS[el.dataset.action];
      if (need && !can(need)) { audit("Tindakan ditolak", "Akses", el.dataset.action, "DITOLAK", "Tiada kebenaran"); toast("Anda tiada kebenaran untuk tindakan ini."); }
      else {
        const kunci = el.tagName === "BUTTON" ? sbKunci(el) : "";
        if (kunci && SIBUK.has(kunci)) return; // masih diproses: abaikan tekan berulang
        if (kunci && !el.closest("#modal")) { klikHalaman = kunci; klikMasa = Date.now(); }
        klikKini = kunci;
        try { sbJaga(A[el.dataset.action](el, ev), kunci); } finally { klikKini = ""; }
      }
    }
    if (!ev.target.closest(".pop-wrap")) closePops();
    else if (ev.target.closest(".popover a")) closePops();
  });
  document.addEventListener("change", (ev) => {
    if (ev.target.id === "demo-role") { switchPersona(ev.target.value); return; }
    const filterEl = ev.target.closest("[data-change='filter']");
    if (filterEl) { state.filters[filterEl.dataset.key] = filterEl.value; refresh(); return; }
    const el = ev.target.closest("[data-change='task-status']");
    if (!el || !el.value) return;
    const t = findTask(el.dataset.id);
    if (t && taskMoves(t).includes(el.value)) { const b = t.status; t.status = el.value; addHistory(t, "Status " + b + " ke " + t.status); audit("Tukar status tugasan", "Tugasan", t.id, "BERJAYA", b + " ke " + t.status); toast("Status dikemas kini: " + t.status + "."); }
    refresh();
  });
  document.addEventListener("input", (ev) => {
    const el = ev.target.closest("[data-input='search']");
    if (el) { state.filters[el.dataset.key] = el.value; refresh(); }
  });
  document.addEventListener("submit", (ev) => {
    const form = ev.target;
    if (form.dataset.submit !== "settings") return;
    ev.preventDefault();
    if (!validate(form)) return;
    const s = D.settings, v = new FormData(form);
    s.company = String(v.get("company")).trim();
    s.permitDays = +v.get("permitDays");
    if (can("finance.view")) s.budgetWarn = +v.get("budgetWarn");
    ["notifTasks", "notifPermits", "notifEvents"].forEach((k) => { s[k] = v.get(k) === "on"; });
    audit("Kemas kini tetapan", "Tetapan", "Company Settings"); toast("Tetapan disimpan."); refresh();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    closePops();
    if (document.body.classList.contains("nav-open")) { setDrawer(false); $("#menu-btn").focus(); }
  });
  // Tetingkap borang ditutup hanya dengan butang pangkah (atau butang Batal/Simpan),
  // bukan dengan klik di luar atau kekunci Escape, supaya data yang diisi tidak hilang.
  modal.addEventListener("cancel", (ev) => ev.preventDefault());

  const tip = $("#tooltip");
  function placeTip(ev) {
    const pad = 12, w = tip.offsetWidth, h = tip.offsetHeight;
    let x = ev.clientX + pad, y = ev.clientY - h - pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y < 8) y = ev.clientY + pad;
    tip.style.left = Math.max(8, x) + "px"; tip.style.top = y + "px";
  }
  document.addEventListener("pointermove", (ev) => {
    const el = ev.target.closest && ev.target.closest("[data-tip]");
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip; tip.hidden = false; placeTip(ev);
  });
  document.addEventListener("pointerdown", (ev) => {
    const el = ev.target.closest && ev.target.closest(".col[data-tip]");
    if (el) { tip.textContent = el.dataset.tip; tip.hidden = false; placeTip(ev); } else tip.hidden = true;
  });
  window.addEventListener("hashchange", () => {
    setDrawer(false); closePops(); closeModal(); render(true);
    window.scrollTo(0, 0); content.focus({ preventScroll: true });
  });

  /* ========== Pemilih role DEV DEMO ONLY ========== */
  function switchPersona(key) {
    const name = PERSONAS[key], user = D.users.find((u) => u.name === name);
    if (!user || user.status !== "Aktif") { toast("Akaun demo ini tidak aktif."); $("#demo-role").value = SESSION.persona; return; }
    audit("Logout (DEV demo)", "Sesi", me, "BERJAYA", "Tukar akaun demo");
    store.set(KEY_PERSONA, key); store.set(KEY_LOGIN, "1");
    location.hash = "#dashboard";
    location.reload();
  }

  /* ========== Mula ========== */
  function initFinance() {
    const raw = window.SCE_FINANCE_DEMO;
    delete window.SCE_FINANCE_DEMO;
    F = parseJson(store.get(KEY_FIN));
    if (F || !raw) return;
    const budgets = {};
    Object.keys(raw.budgets).forEach((n) => { budgets[projId(n)] = { budget: RM(raw.budgets[n][0]), cost: RM(raw.budgets[n][1]) }; });
    F = {
      months: { rev: raw.months.rev.map(RM), projek: raw.months.projek.map(RM), kontraktor: raw.months.kontraktor.map(RM), operasi: raw.months.operasi.map(RM) }, budgets,
      expenses: raw.expenses.map(([id, category, desc, a, d, maker, status]) => ({ id, category, desc, amount: RM(a), date: plus(d), maker, status })),
      incomes: raw.incomes.map(([id, desc, a, d, maker, status]) => ({ id, desc, amount: RM(a), date: plus(d), maker, status })),
      payments: raw.payments.map(([id, contractor, wo, a, status, d, maker, bank]) => ({ id, contractor, wo, amount: RM(a), status, date: plus(d), maker, bank })),
      documents: raw.documents.map(([id, name, pn, owner, version, d, size]) => makeDoc(id, name, FINANCIAL_DOC, projId(pn), owner, version, d, size)),
      tasks: raw.tasks.map(([id, title, pn, by, to, d]) => ({ id, title, description: "Keterangan tugasan contoh.", project: projId(pn), category: "Kewangan", assignedBy: by, reviewer: by, primary: to, additional: [], start: plus(d - 7), due: plus(d), priority: "Tinggi", status: "PENDING REVIEW", progress: 100, assign: { [to]: { state: "ACCEPTED", reason: "" } }, notes: [], comments: [], attachments: [], history: [{ at: stamp(d - 7), by, text: "Tugasan diberikan kepada " + to }] })),
      audit: [], notifications: []
    };
  }
  function renderIdentity() {
    if (LIVE_USER) {
      const nama = LIVE_USER.nama || LIVE_USER.emel;
      $("#profile-avatar").textContent = nama.charAt(0);
      setTimeout(() => { if (LIVE_USER.role) { if (ST.list) stAvatarSaya(); else stLoad(); } }, 1200); // gambar profil sendiri di topbar
      $("#profile-name").textContent = nama;
      $("#profile-role").textContent = LIVE.roleLabel(LIVE_USER.role) + (LIVE_USER.jawatan ? " · " + LIVE_USER.jawatan : "");
      $("#profile-pop").innerHTML = '<button type="button" class="pop-link" data-action="st-foto-saya">Tukar gambar</button><button type="button" class="pop-link" data-action="lt-pw">Tukar password</button>' + (LIVE_USER.role === "SUPER_ADMIN" ? '<a href="#access" class="pop-link">Pengguna & Akses</a>' : "") + '<button type="button" class="pop-link" data-live-logout>Log keluar</button>' + temaHtml() + '<p class="pop-versi">SCE CENTRAL · Versi ' + esc(LIVE.versi) + "</p>";
      // 14/12/2026 (pemilik): label PERCUBAAN dibuang, sistem digunakan sepenuhnya. Label hanya dipapar untuk UJIAN (localhost).
      $(".demo-pill").hidden = !LIVE.ujian;
      if (LIVE.ujian) { $(".demo-pill").textContent = "UJIAN"; $(".demo-pill").title = "Persekitaran UJIAN: data rekaan, bukan data sebenar"; $(".demo-pill").classList.add("pill-ujian"); } // Fasa 0.8, localhost sahaja
      // Bar kuning hanya untuk mod pratonton (?demo=1).
      $(".demo-bar").hidden = true;
      $("#sidebar-foot").innerHTML = "SCE CENTRAL" + (LIVE.ujian ? " · UJIAN" : "") + "<br>Versi " + esc(LIVE.versi);
      return;
    }
    $("#profile-avatar").textContent = me.charAt(0);
    $("#profile-name").textContent = me;
    $("#profile-role").textContent = SESSION.role;
    const links = [["workspace", "My Workspace"], ["notifications", "Notification Centre"], ["staff", "Staff Directory"], ["settings", "Company Settings"]].filter(([r]) => canRoute(r));
    $("#profile-pop").innerHTML = (links.length ? links.map(([r, l]) => '<a href="#' + r + '" class="pop-link">' + esc(l) + "</a>").join("") : '<p class="small muted" style="padding:8px 12px">Akses baca sahaja.</p>') + temaHtml();
    $("#demo-role").innerHTML = Object.keys(PERSONAS).map((k) => { const u = D.users.find((x) => x.name === PERSONAS[k]); return '<option value="' + k + '"' + (k === SESSION.persona ? " selected" : "") + ">" + esc(u.name) + " — " + esc(u.role) + (u.status === "Aktif" ? "" : " (tidak aktif)") + "</option>"; }).join("");
  }
  if (LIVE_USER) setInterval(() => { if (!document.hidden && !LD.busy.notif) { LD.err.notif = null; liveLoad("notif"); } }, 60000);
  function start() {
    if (firstSession || store.get(KEY_LOGIN)) { audit("Login (DEV demo)", "Sesi", me, "BERJAYA", "Pemilih role demo, bukan pengesahan sebenar"); store.del(KEY_LOGIN); }
    deadlineNotifications();
    save();
    $("#nav").innerHTML = NAV.map(([group, items]) => { const shown = items.filter(([id]) => canRoute(id) && !NAV_SOROK.includes(id)); return shown.length ? '<div class="nav-group"><div class="nav-label">' + group + "</div>" + shown.map(([id, label]) => '<a href="#' + id + '" data-route="' + id + '">' + icon(id) + "<span>" + esc(label) + "</span></a>").join("") + "</div>" : ""; }).join("");
    $("#menu-btn").innerHTML = icon("menu");
    renderIdentity();
    if (LIVE_USER) {
      const m = $("#muat-btn"); m.innerHTML = icon("muat") + "<span>Muat Terkini</span>"; m.hidden = false;
      const u = new URL(location.href);
      if (u.searchParams.has("kini")) { u.searchParams.delete("kini"); try { history.replaceState(null, "", u.href); } catch (e) { /* abaikan */ } toast("Siap. Anda menggunakan versi dan data terkini."); }
    }
    render(true);
    // Segar semula profil (role, jawatan, kebenaran PAYROLL) di latar; muat semula jika berubah.
    if (LIVE_USER) LIVE.api("auth.me").then((m) => { const a = LIVE_USER, b = m.user; if (a.role !== b.role || a.nama !== b.nama || a.jawatan !== b.jawatan || !!a.payroll !== !!b.payroll) { LIVE.setUser(b); location.reload(); } }).catch(() => { /* api() mengurus sesi tamat */ });
    // Pautan dari emel: ?tugasan=SCE-TSK-... membuka butiran tugasan (selepas log masuk).
    const keProjek = LIVE_USER && new URLSearchParams(location.search).get("projek");
    if (keProjek && /^(PRG|ORD|PRJ)-[A-Z0-9-]{2,56}$/.test(keProjek)) {
      try { history.replaceState(null, "", location.pathname + "#projects"); } catch (e) { /* abaikan */ }
      if (currentRoute() !== "projects") location.hash = "#projects";
      const cuba = (n) => { if (LD.program && LD.order) pjBuka(keProjek); else if (n > 0) setTimeout(() => cuba(n - 1), 700); };
      setTimeout(() => cuba(30), 500);
    }
    const dariEmel = LIVE_USER && new URLSearchParams(location.search).get("tugasan");
    if (dariEmel && /^SCE-TSK-[0-9]{4}-[0-9]{4}$/.test(dariEmel)) {
      try { history.replaceState(null, "", location.pathname + "#tasks"); } catch (e) { /* abaikan */ }
      if (currentRoute() !== "tasks") location.hash = "#tasks";
      setTimeout(() => liveTaskOpen(dariEmel), 300);
    }
  }
  // Fail data kewangan hanya diminta untuk role yang mempunyai finance.view.
  if (can("finance.view")) {
    const s = document.createElement("script");
    s.src = "assets/js/finance-demo-data.js";
    s.onload = () => { initFinance(); start(); };
    s.onerror = () => { start(); toast("Data kewangan contoh tidak dapat dimuatkan."); };
    document.head.appendChild(s);
  } else {
    start();
  }
})();
