
(() => {
  "use strict";

  const API_URL = "https://ngrjmtzzmqzaonheaiax.supabase.co/functions/v1/scamwatch-api";
  const tg = window.Telegram?.WebApp;
  const initData = tg?.initData || "";
  const $ = (id) => document.getElementById(id);

  let currentRole = "user";
  let currentPeriod = "all";
  let adminTab = "reports";
  let toastTimer;

  const recentPageSize = 20;
  const recentState = {
    offset: 0,
    hasMore: true,
    loading: false,
    observer: null
  };

  if (tg) {
    tg.ready();
    tg.expand();
  }

  const preview = !initData;

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));
  }

  function username(value) {
    return String(value ?? "").trim().replace(/^@/, "").toLowerCase();
  }

  function loading(text) {
    return `
      <div class="empty loading">
        <div class="spinner" aria-hidden="true"></div>
        ${esc(text)}
      </div>
    `;
  }

  function validUsername(value) {
    return /^[a-z0-9_]{5,32}$/i.test(value);
  }

  async function api(action, payload = {}) {
    if (!initData) {
      throw new Error("Buka Mini App melalui Telegram untuk menggunakan fitur ini.");
    }

    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        action,
        initData,
        ...payload
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data.success === false) {
      throw new Error(data.error || "Permintaan gagal.");
    }

    return data;
  }

  function setBusy(button, busy, text = "Memproses...") {
    if (!button) return;

    if (busy) {
      button.dataset.oldText = button.textContent;
      button.textContent = text;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.oldText || button.textContent;
      button.disabled = false;
    }
  }

  function showView(name) {
    document.querySelectorAll(".view").forEach((v) => {
      v.classList.toggle("active", v.id === `view-${name}`);
    });

    document.querySelectorAll(".tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === name);
    });

    if (name === "search") loadRecentReports(true);
    if (name === "leaderboard") loadLeaderboard();
    if (name === "profile") loadProfile();
    if (name === "admin") loadAdmin();
  }

  document.querySelectorAll(".tab").forEach((b) => {
    b.addEventListener("click", () => showView(b.dataset.view));
  });

  document.querySelectorAll("[data-period]").forEach((b) => {
    b.addEventListener("click", () => {
      currentPeriod = b.dataset.period;

      document.querySelectorAll("[data-period]").forEach((x) => {
        x.classList.toggle("selected", x === b);
      });

      loadLeaderboard();
    });
  });

  document.querySelectorAll("[data-admin-tab]").forEach((b) => {
    b.addEventListener("click", () => {
      adminTab = b.dataset.adminTab;

      document.querySelectorAll("[data-admin-tab]").forEach((x) => {
        x.classList.toggle("selected", x === b);
      });

      loadAdminQueue();
    });
  });

  // =====================================
  // RECENT VERIFIED REPORTS
  // =====================================

  function renderRecentReport(report) {
    const target = report.target || {};
    const name = target.current_username || "unknown";
    const description = String(report.description || "");
    const excerpt = description.length > 190
      ? `${description.slice(0, 190).trim()}…`
      : description;
    const evidence = Array.isArray(report.evidence) ? report.evidence : [];
    const evidenceMarkup = evidence.length
      ? `
        <div class="recent-evidence">
          <div class="recent-evidence-title">Bukti pendukung (${evidence.length})</div>
          <div class="recent-evidence-grid">
            ${evidence.map((item, index) => item.signed_url ? `
              <a class="recent-evidence-thumb"
                href="${esc(item.signed_url)}" target="_blank"
                rel="noopener noreferrer"
                aria-label="Buka bukti laporan ${index + 1}">
                <img src="${esc(item.signed_url)}"
                  alt="Bukti laporan ${index + 1}" loading="lazy"
                  referrerpolicy="no-referrer">
              </a>
            ` : "").join("")}
          </div>
        </div>
      `
      : "";

    return `
      <article class="recent-report-card">
        <div class="recent-card-top">
          <div class="recent-username">@${esc(name)}</div>
          <span class="status">VERIFIED</span>
        </div>
        <div class="recent-meta">
          <span>${esc(report.category || "Laporan komunitas")}</span>
          <span>${date(report.created_at)}</span>
        </div>
        <p class="recent-description">${esc(excerpt)}</p>
        ${evidenceMarkup}
        <button class="recent-check-btn" type="button" data-recent-username="${esc(name)}">
          Lihat profil <span>→</span>
        </button>
      </article>
    `;
  }

  async function loadRecentReports(reset = false) {
    const container = $("recentReports");

    if (!container || recentState.loading) return;

    if (preview) {
      container.innerHTML = `
        <div class="empty">
          Buka Mini App melalui Telegram untuk melihat laporan terbaru.
        </div>
      `;

      $("loadMoreReports").hidden = true;
      return;
    }

    if (reset) {
      recentState.offset = 0;
      recentState.hasMore = true;

      container.innerHTML = loading("Memuat laporan terbaru...");
    }

    if (!recentState.hasMore && !reset) return;

    recentState.loading = true;

    const moreButton = $("loadMoreReports");

    if (moreButton) {
      moreButton.disabled = true;
      moreButton.innerHTML = `<span class="button-spinner" aria-hidden="true"></span> Memuat...`;
    }

    try {
      const data = await api("recent_reports", {
        offset: recentState.offset,
        limit: recentPageSize
      });

      const rows = data.reports || [];

      if (reset) {
        container.innerHTML = "";
      }

      if (!rows.length && recentState.offset === 0) {
        container.innerHTML = `
          <div class="empty">
            Belum ada laporan terverifikasi.
            Jadi yang pertama berkontribusi!
          </div>
        `;
      } else if (rows.length) {
        container.insertAdjacentHTML(
          "beforeend",
          rows.map(renderRecentReport).join("")
        );
      }

      recentState.offset = Number(
        data.next_offset ?? (recentState.offset + rows.length)
      );

      recentState.hasMore = Boolean(data.has_more);

      if (moreButton) {
        moreButton.hidden = !recentState.hasMore;
      }

    } catch (e) {
      recentState.hasMore = false;

      if (reset || !container.children.length) {
        container.innerHTML = `
          <div class="empty">${esc(e.message)}</div>
        `;
      }

      if (moreButton) {
        moreButton.hidden = true;
      }

    } finally {
      recentState.loading = false;

      if (moreButton) {
        moreButton.disabled = false;
        moreButton.textContent = "Muat laporan lainnya";
      }
    }
  }

  $("loadMoreReports").addEventListener("click", () => {
    loadRecentReports(false);
  });

  $("recentReports").addEventListener("click", (event) => {
    const button = event.target.closest(
      "button[data-recent-username]"
    );

    if (!button) return;

    const target = button.dataset.recentUsername;

    if (!target || target === "unknown") {
      return toast("Username tidak tersedia untuk akun ini.");
    }

    const link = `https://t.me/${target}`;

    if (tg?.openTelegramLink) {
      tg.openTelegramLink(link);
    } else {
      window.open(link, "_blank", "noopener");
    }
  });

  if ("IntersectionObserver" in window) {
    recentState.observer = new IntersectionObserver((entries) => {
      if (
        entries.some((entry) => entry.isIntersecting) &&
        recentState.hasMore
      ) {
        loadRecentReports(false);
      }
    }, {
      rootMargin: "280px"
    });

    recentState.observer.observe($("recentReportsSentinel"));
  }

  // =====================================
  // SEARCH
  // =====================================

  const searchInput = $("searchUsername");
  const recentSection = document.querySelector(".recent-section");

  // Hide the feed while a username is being entered; restore it when cleared.
  searchInput.addEventListener("input", () => {
    if (recentSection) {
      recentSection.style.display = searchInput.value.trim() ? "none" : "";
    }
  });

  $("searchForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = username($("searchUsername").value);

    if (!validUsername(name)) {
      return toast(
        "Username harus 5–32 karakter, hanya huruf, angka, atau underscore."
      );
    }

    const searchButton = event.submitter;

    $("searchResult").innerHTML = loading("Sedang mencari...");
    setBusy(searchButton, true, "Mencari...");

    try {
      const data = await api("search", {
        username: name
      });

      const target = data.target || {};
      const reports = data.reports || [];
      const history = data.username_history || [];

      $("searchResult").innerHTML = `
        <article class="result-card">

          <div class="result-title">
            <h3>@${esc(target.current_username || name)}</h3>

            <span class="status ${
              data.status === "REPORTED" ? "bad" : "warn"
            }">
              ${esc(data.status)}
            </span>
          </div>

          <p class="muted-line">
            ${esc(target.display_name || "Nama tampilan tidak tersedia")}
            · Identitas ${esc(target.identity_status || "unverified")}
          </p>

          <div class="stat-grid">

            <div class="stat">
              <b>${data.verified_report_count || 0}</b>
              <span>Laporan terverifikasi</span>
            </div>

            <div class="stat">
              <b>${history.length}</b>
              <span>Riwayat username</span>
            </div>

            <div class="stat">
              <b>${reports.length ? "Ada" : "Nihil"}</b>
              <span>Catatan komunitas</span>
            </div>

          </div>

          ${
            reports.length
              ? `
                <h3>Laporan terverifikasi</h3>

                ${reports.map(r => `
                  <div class="report-item">

                    <div class="result-title">
                      <strong>${esc(r.category)}</strong>
                      <small>${date(r.created_at)}</small>
                    </div>

                    <p>${esc(r.description)}</p>

                  </div>
                `).join("")}
              `
              : `
                <p class="muted-line">
                  Belum ada laporan terverifikasi untuk username ini.
                </p>
              `
          }

          ${
            history.length
              ? `
                <h3 style="margin-top:15px">
                  Riwayat username terverifikasi
                </h3>

                ${history.map(h => `
                  <div class="report-item">

                    <strong>
                      @${esc(h.old_username || "—")}
                      →
                      @${esc(h.new_username)}
                    </strong>

                    <div class="muted-line">
                      ${date(h.observed_at)}
                    </div>

                  </div>
                `).join("")}
              `
              : ""
          }

          <p class="fine-print">
            ${esc(data.disclaimer || "")}
          </p>

        </article>
      `;

    } catch (e) {
      $("searchResult").innerHTML = `
        <div class="empty">${esc(e.message)}</div>
      `;
    } finally {
      setBusy(searchButton, false);
    }
  });

  // =====================================
  // SUBMIT REPORT
  // =====================================

  $("reportForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const button = event.submitter;
    const name = username($("reportUsername").value);
    const files = [...$("evidence").files];

    if (!validUsername(name)) {
      return toast("Username tidak valid.");
    }

    if (files.length > 3) {
      return toast("Maksimal 3 gambar bukti.");
    }

    const evidence = [];

    try {
      for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error("Bukti harus JPG, PNG, atau WEBP.");
        }

        if (file.size > 5 * 1024 * 1024) {
          throw new Error("Ukuran setiap gambar maksimal 5 MB.");
        }

        evidence.push({
          type: file.type,
          data: await toBase64(file)
        });
      }

      setBusy(button, true);

      const result = await api("submit_report", {
        username: name,
        category: $("category").value,
        description: $("description").value,
        evidence
      });

      $("reportForm").reset();
      $("fileHint").textContent = "JPG, PNG, atau WEBP.";

      toast(result.message || "Laporan terkirim.");
      loadProfile();

    } catch (e) {
      toast(e.message);

    } finally {
      setBusy(button, false);
    }
  });

  $("evidence").addEventListener("change", () => {
    const count = $("evidence").files.length;

    $("fileHint").textContent = count
      ? `${count} gambar dipilih.`
      : "JPG, PNG, atau WEBP.";
  });

  function toBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        resolve(String(reader.result).split(",")[1]);
      };

      reader.onerror = () => {
        reject(new Error("Gagal membaca file bukti."));
      };

      reader.readAsDataURL(file);
    });
  }

  // =====================================
  // USERNAME HISTORY
  // =====================================

  $("historyForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const oldName = username($("oldUsername").value);
    const newName = username($("newUsername").value);

    if (
      !validUsername(oldName) ||
      !validUsername(newName) ||
      oldName === newName
    ) {
      return toast("Isi dua username valid yang berbeda.");
    }

    const button = event.submitter;
    setBusy(button, true);

    try {
      const result = await api("submit_username_history", {
        old_username: oldName,
        username: newName
      });

      $("historyForm").reset();
      toast(result.message || "Riwayat terkirim.");

    } catch (e) {
      toast(e.message);

    } finally {
      setBusy(button, false);
    }
  });

  // =====================================
  // LEADERBOARD
  // =====================================

  async function loadLeaderboard() {
    $("leaderboardResult").innerHTML = loading("Memuat peringkat...");

    try {
      const data = await api("leaderboard", {
        period: currentPeriod
      });

      const rows = data.leaderboard || [];

      $("leaderboardResult").innerHTML = rows.length
        ? `
          <div class="result-card">

            ${rows.map((p, i) => `
              <div class="leader-row">

                <div class="leader-num">${i + 1}</div>

                <div class="leader-info">
                  <strong>
                    ${esc(
                      p.display_name ||
                      (p.username ? "@" + p.username : "Pengguna")
                    )}
                  </strong>

                  <small>${esc(p.rank)}</small>
                </div>

                <div class="leader-count">
                  ${p.verified_reports}
                  <small>terverifikasi</small>
                </div>

              </div>
            `).join("")}

          </div>
        `
        : `
          <div class="empty">
            Belum ada kontributor pada periode ini.
          </div>
        `;

    } catch (e) {
      $("leaderboardResult").innerHTML = `
        <div class="empty">${esc(e.message)}</div>
      `;
    }
  }

  // =====================================
  // PROFILE
  // =====================================

  async function loadProfile() {
    $("profileResult").innerHTML = loading("Memuat profil...");

    try {
      const data = await api("profile");
      const s = data.stats || {};

      $("profileResult").innerHTML = `
        <div class="result-card">

          <div class="result-title">

            <h3>
              ${esc(
                [
                  data.user?.first_name,
                  data.user?.last_name
                ].filter(Boolean).join(" ") ||
                data.user?.telegram_username ||
                "Profil saya"
              )}
            </h3>

            <span class="status">
              ${esc(s.rank || "Pemula")}
            </span>

          </div>

          <p class="muted-line">
            ${
              data.user?.telegram_username
                ? "@" + esc(data.user.telegram_username)
                : "Username Telegram tidak diatur"
            }
          </p>

          <div class="stat-grid">

            <div class="stat">
              <b>${s.verified || 0}</b>
              <span>Terverifikasi</span>
            </div>

            <div class="stat">
              <b>${s.pending || 0}</b>
              <span>Menunggu</span>
            </div>

            <div class="stat">
              <b>${s.rejected || 0}</b>
              <span>Ditolak</span>
            </div>

          </div>

          <h3>Riwayat laporan</h3>

          ${
            (data.reports || []).length
              ? data.reports.map(r => `
                <div class="report-item">

                  <div class="result-title">
                    <strong>${esc(r.category)}</strong>

                    <span class="status ${
                      r.status === "verified"
                        ? ""
                        : r.status === "rejected"
                          ? "bad"
                          : "warn"
                    }">
                      ${esc(r.status)}
                    </span>
                  </div>

                  <p>${esc(r.description)}</p>
                  <small>${date(r.created_at)}</small>

                </div>
              `).join("")
              : `
                <p class="muted-line">
                  Kamu belum mengirim laporan.
                </p>
              `
          }

        </div>
      `;

    } catch (e) {
      $("profileResult").innerHTML = `
        <div class="empty">${esc(e.message)}</div>
      `;
    }
  }

  // =====================================
  // OWNER ADMIN
  // =====================================

  async function loadAdmin() {
    $("adminSummary").innerHTML = loading("Memuat ringkasan Owner...");
    $("adminQueue").innerHTML = loading("Memuat antrean moderasi...");

    try {
      const data = await api("admin_dashboard");

      $("adminSummary").innerHTML = `
        <div class="stat-grid">

          <div class="stat">
            <b>${data.pending_reports}</b>
            <span>Laporan pending</span>
          </div>

          <div class="stat">
            <b>${data.pending_history}</b>
            <span>Riwayat pending</span>
          </div>

          <div class="stat">
            <b>OWNER</b>
            <span>Akses aktif</span>
          </div>

        </div>
      `;

      await loadAdminQueue();

    } catch (e) {
      $("adminSummary").innerHTML = `
        <div class="empty">${esc(e.message)}</div>
      `;
    }
  }

  async function loadAdminQueue() {
    $("adminQueue").innerHTML = loading("Memuat antrean...");

    try {
      if (adminTab === "reports") {
        const data = await api("admin_reports");
        const rows = data.reports || [];

        $("adminQueue").innerHTML = rows.length
          ? rows.map(r => `
            <article class="result-card">

              <div class="result-title">
                <h3>@${esc(r.target?.current_username || "unknown")}</h3>
                <span class="status warn">PENDING</span>
              </div>

              <p class="muted-line">
                ${esc(r.category)} · ${date(r.created_at)}
              </p>

              <p>${esc(r.description)}</p>

              <p class="muted-line">
                Pelapor:
                ${esc(
                  [
                    r.reporter?.first_name,
                    r.reporter?.last_name
                  ].filter(Boolean).join(" ") ||
                  r.reporter?.telegram_username ||
                  "Pengguna"
                )}
              </p>

              ${
                (r.evidence || []).map(ev =>
                  ev.signed_url
                    ? `
                      <a
                        class="evidence-link"
                        href="${esc(ev.signed_url)}"
                        target="_blank"
                        rel="noopener"
                      >
                        Lihat bukti gambar
                      </a>
                    `
                    : ""
                ).join("")
              }

              <div class="admin-actions">

                <button
                  class="primary-btn"
                  data-review-report="${esc(r.id)}"
                  data-status="verified"
                >
                  Verifikasi
                </button>

                <button
                  class="secondary-btn"
                  data-review-report="${esc(r.id)}"
                  data-status="rejected"
                >
                  Tolak
                </button>

              </div>

            </article>
          `).join("")
          : `
            <div class="empty">
              Tidak ada laporan yang menunggu moderasi.
            </div>
          `;

      } else {
        const data = await api("admin_history");
        const rows = data.histories || [];

        $("adminQueue").innerHTML = rows.length
          ? rows.map(h => `
            <article class="result-card">

              <div class="result-title">
                <h3>
                  @${esc(h.old_username)}
                  →
                  @${esc(h.new_username)}
                </h3>

                <span class="status warn">PENDING</span>
              </div>

              <p class="muted-line">
                Target saat ini:
                @${esc(h.target?.current_username || "—")}
                · ${date(h.observed_at)}
              </p>

              <div class="admin-actions">

                <button
                  class="primary-btn"
                  data-review-history="${esc(h.id)}"
                  data-status="verified"
                >
                  Verifikasi
                </button>

                <button
                  class="secondary-btn"
                  data-review-history="${esc(h.id)}"
                  data-status="rejected"
                >
                  Tolak
                </button>

              </div>

            </article>
          `).join("")
          : `
            <div class="empty">
              Tidak ada riwayat yang menunggu moderasi.
            </div>
          `;
      }

    } catch (e) {
      $("adminQueue").innerHTML = `
        <div class="empty">${esc(e.message)}</div>
      `;
    }
  }

  $("adminQueue").addEventListener("click", async (event) => {
    const button = event.target.closest(
      "button[data-review-report],button[data-review-history]"
    );

    if (!button) return;

    if (!confirm(
      `Yakin ingin ${
        button.dataset.status === "verified"
          ? "memverifikasi"
          : "menolak"
      } item ini?`
    )) {
      return;
    }

    setBusy(button, true);

    try {
      if (button.dataset.reviewReport) {
        await api("review_report", {
          report_id: button.dataset.reviewReport,
          status: button.dataset.status
        });
      } else {
        await api("review_history", {
          history_id: button.dataset.reviewHistory,
          status: button.dataset.status
        });
      }

      toast("Moderasi berhasil disimpan.");
      await loadAdmin();

    } catch (e) {
      toast(e.message);
      setBusy(button, false);
    }
  });

  // =====================================
  // DATE FORMAT
  // =====================================

  function date(value) {
    if (!value) return "—";

    try {
      return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium"
      }).format(new Date(value));

    } catch {
      return "—";
    }
  }

  // =====================================
  // INITIALIZATION
  // =====================================

  async function init() {
    if (preview) {
      $("userName").textContent = "Preview Mode";
      $("userRank").textContent = "Buka melalui Telegram";

      $("searchResult").innerHTML = `
        <div class="empty">
          Tampilan preview. Buka Mini App dari bot Telegram
          untuk mencoba fitur.
        </div>
      `;

      $("recentReports").innerHTML = `
        <div class="empty">
          Preview saja. Laporan terbaru muncul saat dibuka melalui Telegram.
        </div>
      `;

      $("leaderboardResult").innerHTML = `
        <div class="empty">
          Peringkat tersedia setelah dibuka melalui Telegram.
        </div>
      `;

      return;
    }

    try {
      const data = await api("me");

      currentRole = data.role || "user";

      const name = [
        data.user?.first_name,
        data.user?.last_name
      ].filter(Boolean).join(" ") ||
        (
          data.user?.telegram_username
            ? "@" + data.user.telegram_username
            : "Pengguna"
        );

      $("userName").textContent = name;
      $("userRank").textContent = data.stats?.rank || "Pemula";
      $("avatar").textContent = (name[0] || "S").toUpperCase();
      $("roleBadge").textContent = currentRole.toUpperCase();

      await loadRecentReports(true);

      if (currentRole === "owner") {
        const nav = document.createElement("button");

        nav.className = "tab";
        nav.textContent = "Owner";
        nav.dataset.view = "admin";

        document.querySelector(".tabs").appendChild(nav);

        nav.addEventListener("click", () => {
          showView("admin");
        });
      }

    } catch (e) {
      toast(e.message);
      $("userName").textContent = "Sesi perlu diperbarui";
    }
  }

  init();

})();
