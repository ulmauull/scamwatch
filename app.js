
/* =========================================
   SCAMWATCH FRONTEND
========================================= */

const SUPABASE_URL = "https://ngrjmtzzmqzaonheaiax.supabase.co";
const SUPABASE_KEY = "sb_publishable_l5adz0cAypLasfNSCSzBgw_DpJrDDjo";
const API_URL = `${SUPABASE_URL}/functions/v1/scamwatch-api`;

const tg = window.TeleGRAM?.WebApp || window.Telegram?.WebApp;
const initData = tg?.initData || "";

let currentUser = null;
let currentRole = "user";
let currentProfile = null;
let currentLeaderboardPeriod = "all";

if (tg) {
  tg.ready();
  tg.expand();
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(message, isError = false) {
  const box = document.getElementById("globalMessage");
  box.textContent = message;
  box.classList.remove("hidden");
  box.style.borderLeft = `3px solid ${isError ? "#ff7272" : "#55d6be"}`;

  window.setTimeout(() => box.classList.add("hidden"), 5000);
}

async function api(action, extra = {}) {
  if (!initData) {
    throw new Error("Buka ScamWatch melalui Telegram untuk menggunakan fitur ini.");
  }

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_KEY
    },
    body: JSON.stringify({
      action,
      initData,
      ...extra
    })
  });

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error("Server memberikan respons yang tidak valid.");
  }

  if (!response.ok || !result.success) {
    throw new Error(result.error || "Permintaan gagal.");
  }

  return result.data ?? result;
}

function setButtonLoading(button, loading, text = "Memproses...") {
  if (!button) return;

  if (loading) {
    button.dataset.originalText = button.textContent;
    button.textContent = text;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.originalText || "Kirim";
    button.disabled = false;
  }
}

/* =========================================
   NAVIGATION
========================================= */

function showPage(name) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = document.getElementById(`${name}Page`);
  if (!page) return;

  page.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (name === "profile") loadProfile();
  if (name === "leaderboard") loadLeaderboard(currentLeaderboardPeriod);
  if (name === "admin") loadAdmin();
}

window.showPage = showPage;

/* =========================================
   INITIALIZATION
========================================= */

async function initializeApp() {
  if (!initData) {
    document.getElementById("userName").textContent = "Preview Mode";
    document.getElementById("roleBadge").textContent = "PREVIEW";
    showMessage("Preview browser tidak memiliki sesi Telegram. Buka Mini App dari bot untuk masuk.");
    return;
  }

  try {
    const data = await api("me");

    currentUser = data.user;
    currentRole = data.role || "user";
    currentProfile = data.profile || {};

    const displayName =
      currentUser.first_name ||
      currentUser.telegram_username ||
      "Pengguna";

    document.getElementById("userName").textContent = displayName;
    document.getElementById("roleBadge").textContent =
      currentRole === "owner" ? "OWNER" : "USER";

    if (currentRole === "owner") {
      document.getElementById("adminMenu").classList.remove("hidden");
    }

    updateHomeStats();
  } catch (error) {
    showMessage(error.message, true);
    document.getElementById("userName").textContent = "Gagal masuk";
  }
}

function updateHomeStats() {
  const profile = currentProfile || {};

  document.getElementById("homeRank").textContent =
    profile.rank || "Pemula";

  document.getElementById("homeReports").textContent =
    profile.verified_reports ?? 0;
}

/* =========================================
   SEARCH
========================================= */

document.getElementById("searchForm").addEventListener("submit", async event => {
  event.preventDefault();

  const button = event.submitter;
  const username = document.getElementById("searchInput").value.trim();
  const resultBox = document.getElementById("searchResult");

  resultBox.innerHTML = `<div class="panel">Sedang mencari...</div>`;
  setButtonLoading(button, true, "Mencari...");

  try {
    const data = await api("search", { username });

    const target = data.target || {};
    const reports = data.reports || [];
    const history = data.username_history || [];

    let html = `
      <div class="result-card">
        <span class="status ${data.status === "reported" ? "bad" : "good"}">
          ${data.status === "reported" ? "REPORTED" : "NO REPORTS FOUND"}
        </span>
        <h3>@${escapeHTML(target.current_username || username.replace(/^@/, ""))}</h3>
        <div class="result-meta">
          <span>Telegram ID: ${escapeHTML(target.telegram_id || "Belum tersedia")}</span>
          <span>Laporan terverifikasi: ${data.report_count ?? 0}</span>
        </div>
        <p>${escapeHTML(target.display_name || "Nama tampilan belum tersedia")}</p>
      </div>
    `;

    if (reports.length) {
      html += `<h3>Laporan terverifikasi</h3>`;

      html += reports.map(report => `
        <div class="result-card">
          <span class="status bad">TERVERIFIKASI</span>
          <h3>${escapeHTML(report.category)}</h3>
          <p>${escapeHTML(report.description)}</p>
          <div class="result-meta">
            <span>${escapeHTML(report.created_at ? new Date(report.created_at).toLocaleDateString("id-ID") : "-")}</span>
          </div>
        </div>
      `).join("");
    }

    if (history.length) {
      html += `<h3>Riwayat username tercatat</h3>`;

      html += history.map(item => `
        <div class="result-card">
          <p>@${escapeHTML(item.old_username || "-")} → @${escapeHTML(item.new_username || "-")}</p>
          <small class="muted">
            ${escapeHTML(item.observed_at ? new Date(item.observed_at).toLocaleDateString("id-ID") : "")}
          </small>
        </div>
      `).join("");
    }

    html += `
      <div class="disclaimer">
        ${escapeHTML(data.disclaimer || "Data berasal dari laporan komunitas. Tidak adanya laporan bukan jaminan akun aman.")}
        Pencarian username tidak membuktikan bahwa akun tersebut aktif atau dimiliki oleh orang tertentu.
      </div>
    `;

    resultBox.innerHTML = html;
  } catch (error) {
    resultBox.innerHTML = `
      <div class="result-card">
        <span class="status bad">PENCARIAN GAGAL</span>
        <p>${escapeHTML(error.message)}</p>
      </div>
    `;
  } finally {
    setButtonLoading(button, false);
  }
});

/* =========================================
   REPORT SUBMISSION
========================================= */

function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}

document.getElementById("reportForm").addEventListener("submit", async event => {
  event.preventDefault();

  const form = event.currentTarget;
  const button = form.querySelector("button[type='submit']");
  const message = document.getElementById("reportMessage");
  const file = document.getElementById("reportEvidence").files[0];

  if (file && file.size > 5 * 1024 * 1024) {
    message.textContent = "Ukuran bukti maksimal 5 MB.";
    return;
  }

  setButtonLoading(button, true, "Mengirim laporan...");
  message.textContent = "";

  try {
    let evidenceBase64 = null;

    if (file) {
      evidenceBase64 = await fileToDataURL(file);
    }

    const result = await api("submit_report", {
      username: document.getElementById("reportUsername").value,
      category: document.getElementById("reportCategory").value,
      description: document.getElementById("reportDescription").value,
      evidence_base64: evidenceBase64,
      evidence_mime: file?.type || null
    });

    message.innerHTML = `
      <div class="result-card">
        <span class="status good">BERHASIL DIKIRIM</span>
        <p>${escapeHTML(result.message)}</p>
        ${result.evidence_warning
          ? `<p class="muted">Catatan bukti: ${escapeHTML(result.evidence_warning)}</p>`
          : ""}
      </div>
    `;

    form.reset();
  } catch (error) {
    message.innerHTML = `
      <div class="result-card">
        <span class="status bad">GAGAL</span>
        <p>${escapeHTML(error.message)}</p>
      </div>
    `;
  } finally {
    setButtonLoading(button, false);
  }
});

/* =========================================
   LEADERBOARD
========================================= */

async function loadLeaderboard(period = "all") {
  currentLeaderboardPeriod = period;

  document.getElementById("allTimeTab").classList.toggle("active", period === "all");
  document.getElementById("monthlyTab").classList.toggle("active", period === "month");

  const box = document.getElementById("leaderboardResult");
  box.textContent = "Memuat leaderboard...";

  try {
    const data = await api("leaderboard", { period });

    if (!data.length) {
      box.textContent = "Belum ada laporan terverifikasi pada periode ini.";
      return;
    }

    box.innerHTML = data.map(item => `
      <div class="result-card">
        <div class="result-meta">
          <strong>#${escapeHTML(item.rank_position)}</strong>
          <span>${escapeHTML(item.rank_name)}</span>
        </div>
        <h3>${escapeHTML(item.first_name || item.telegram_username || "Pengguna")}</h3>
        <p>@${escapeHTML(item.telegram_username || "-")}</p>
        <strong>${escapeHTML(item.verified_reports)} laporan terverifikasi</strong>
      </div>
    `).join("");
  } catch (error) {
    box.textContent = error.message;
  }
}

window.loadLeaderboard = loadLeaderboard;

/* =========================================
   PROFILE
========================================= */

async function loadProfile() {
  const box = document.getElementById("profileResult");
  box.textContent = "Memuat profil...";

  try {
    const data = await api("profile");
    const user = data.user || {};
    const profile = data.profile || {};

    currentProfile = profile;
    updateHomeStats();

    box.innerHTML = `
      <h2>${escapeHTML(user.first_name || "Pengguna")}</h2>
      <p>@${escapeHTML(user.telegram_username || "tanpa_username")}</p>
      <div class="stats-grid">
        <div class="stat-card">
          <span>Laporan terverifikasi</span>
          <strong>${escapeHTML(profile.verified_reports ?? 0)}</strong>
        </div>
        <div class="stat-card">
          <span>Rank</span>
          <strong>${escapeHTML(profile.rank || "Pemula")}</strong>
        </div>
      </div>
      <p class="muted">Rank hanya dihitung dari laporan yang telah diverifikasi Owner.</p>
    `;
  } catch (error) {
    box.textContent = error.message;
  }
}

/* =========================================
   OWNER PANEL
========================================= */

async function loadAdmin() {
  const statsBox = document.getElementById("adminStats");
  const reportsBox = document.getElementById("adminReports");

  if (currentRole !== "owner") {
    statsBox.textContent = "";
    reportsBox.textContent = "Akses ditolak.";
    return;
  }

  statsBox.textContent = "Memuat statistik...";
  reportsBox.textContent = "Memuat laporan...";

  try {
    const [stats, reports] = await Promise.all([
      api("admin_dashboard"),
      api("admin_reports")
    ]);

    statsBox.innerHTML = `
      <div class="stat-card">
        <span>Menunggu</span>
        <strong>${escapeHTML(stats.pending_reports)}</strong>
      </div>
      <div class="stat-card">
        <span>Terverifikasi</span>
        <strong>${escapeHTML(stats.verified_reports)}</strong>
      </div>
      <div class="stat-card">
        <span>Ditolak</span>
        <strong>${escapeHTML(stats.rejected_reports)}</strong>
      </div>
      <div class="stat-card">
        <span>Total target</span>
        <strong>${escapeHTML(stats.total_targets)}</strong>
      </div>
    `;

    if (!reports.length) {
      reportsBox.innerHTML = `<div class="panel">Tidak ada laporan yang menunggu pemeriksaan.</div>`;
      return;
    }

    reportsBox.innerHTML = reports.map(report => `
      <div class="result-card">
        <span class="status">MENUNGGU</span>
        <h3>@${escapeHTML(report.target?.current_username || "target tidak tersedia")}</h3>
        <div class="result-meta">
          <span>${escapeHTML(report.category)}</span>
          <span>Pelapor: ${escapeHTML(report.reporter?.first_name || report.reporter?.telegram_username || "Pengguna")}</span>
        </div>
        <p>${escapeHTML(report.description)}</p>
        <p class="muted">
          Bukti terlampir: ${(report.evidence || []).length}
        </p>
        ${(report.evidence || []).length
          ? `<p class="muted">Bukti tersimpan privat. Pratinjau bukti belum tersedia di panel ini.</p>`
          : ""}
        <div class="action-row">
          <button class="approve" onclick="reviewReport('${escapeHTML(report.id)}','verified')">Verifikasi</button>
          <button class="reject" onclick="reviewReport('${escapeHTML(report.id)}','rejected')">Tolak</button>
        </div>
      </div>
    `).join("");
  } catch (error) {
    statsBox.textContent = error.message;
    reportsBox.textContent = error.message;
  }
}

async function reviewReport(reportId, decision) {
  const actionText = decision === "verified" ? "memverifikasi" : "menolak";

  if (!confirm(`Yakin ingin ${actionText} laporan ini?`)) return;

  try {
    const result = await api("review_report", {
      report_id: reportId,
      decision
    });

    showMessage(result.message || "Moderasi berhasil.");
    await loadAdmin();
  } catch (error) {
    showMessage(error.message, true);
  }
}

window.reviewReport = reviewReport;
window.loadAdmin = loadAdmin;

/* =========================================
   START
========================================= */

initializeApp();
