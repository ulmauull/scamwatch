
const SUPABASE_URL = "https://ngrjmtzzmqzaonheaiax.supabase.co";
const SUPABASE_KEY = "sb_publishable_l5adz0cAypLasfNSCSzBgw_DpJrDDjo";

const tg = window.Telegram?.WebApp;

let supabaseClient = null;
let currentUser = null;
let currentRole = "guest";

// =====================================
// INITIALIZE APP
// =====================================

async function initializeApp() {
  const initData = tg?.initData;

  if (!initData) {
    document.getElementById("userName").textContent =
      "Preview Mode";

    document.getElementById("userRank").textContent =
      "Open through Telegram to connect";

    document.getElementById("accountRole").textContent =
      "PREVIEW";

    document.getElementById("avatar").textContent = "S";

    console.log("ScamWatch Preview Mode aktif.");
    return;
  }

  tg.ready();
  tg.expand();

  try {
    document.getElementById("userName").textContent =
      "Connecting...";

    document.getElementById("userRank").textContent =
      "Checking account...";

    if (!window.supabase?.createClient) {
      throw new Error("Supabase library gagal dimuat.");
    }

    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    const { data, error } =
      await supabaseClient.functions.invoke(
        "scamwatch-api",
        {
          body: {
            action: "me",
            initData
          }
        }
      );

    if (error) throw error;

    if (!data?.success) {
      throw new Error(
        data?.message || "Authentication failed"
      );
    }

    currentUser = data.user;
    currentRole = data.role;

    renderUser(data);

  } catch (error) {
    console.error("Connection failed:", error);

    document.getElementById("userName").textContent =
      "Connection failed";

    document.getElementById("userRank").textContent =
      error.message || "Unknown error";

    document.getElementById("accountRole").textContent =
      "OFFLINE";
  }
}

// =====================================
// RENDER USER
// =====================================

function renderUser(data) {
  const user = data.user;

  const name = [
    user.first_name,
    user.last_name
  ].filter(Boolean).join(" ") || "Telegram User";

  document.getElementById("userName").textContent = name;

  document.getElementById("userRank").textContent =
    "Rank: Pemula";

  document.getElementById("accountRole").textContent =
    data.role.toUpperCase();

  document.getElementById("avatar").textContent =
    name.charAt(0).toUpperCase();

  if (data.role === "owner") {
    document.getElementById("adminButton").hidden = false;
  }
}

// =====================================
// SEARCH
// =====================================

async function searchUsername() {
  const input = document.getElementById("searchInput");
  const resultBox = document.getElementById("searchResult");
  const button = document.getElementById("searchButton");

  const username = input.value.trim().replace(/^@/, "");

  resultBox.replaceChildren();

  if (!username) {
    resultBox.textContent =
      "Masukkan username Telegram dahulu.";
    return;
  }

  if (!/^[a-zA-Z0-9_]{5,32}$/.test(username)) {
    resultBox.textContent =
      "Format username tidak valid.";
    return;
  }

  if (!supabaseClient || !tg?.initData) {
    resultBox.textContent =
      "Buka ScamWatch melalui Telegram untuk menggunakan Search.";
    return;
  }

  button.disabled = true;
  button.textContent = "SEARCHING...";

  resultBox.textContent = "Sedang mencari database ScamWatch...";

  try {
    const { data, error } =
      await supabaseClient.functions.invoke(
        "scamwatch-api",
        {
          body: {
            action: "search",
            username,
            initData: tg.initData
          }
        }
      );

    if (error) throw error;

    if (!data?.success) {
      throw new Error(
        data?.message || "Search gagal."
      );
    }

    resultBox.replaceChildren();

    const result = data.result;

    if (!result.found) {
      resultBox.textContent =
        result.message || "Username belum ditemukan.";
      return;
    }

    renderSearchResult(resultBox, result);

  } catch (error) {
    console.error("Search error:", error);

    resultBox.textContent =
      error.message || "Terjadi kesalahan saat mencari.";
  } finally {
    button.disabled = false;
    button.textContent = "SEARCH";
  }
}

// =====================================
// SAFE SEARCH RESULT RENDERING
// =====================================

function addText(parent, tag, text, className = "") {
  const element = document.createElement(tag);

  element.textContent = text ?? "";

  if (className) {
    element.className = className;
  }

  parent.appendChild(element);

  return element;
}

function renderSearchResult(container, result) {
  const target = result.target;

  const card = document.createElement("div");
  card.className = "search-card";

  addText(
    card,
    "h3",
    "@" + target.username,
    "search-title"
  );

  if (target.display_name) {
    addText(card, "p", target.display_name);
  }

  addText(
    card,
    "p",
    "Telegram ID: " +
      (target.telegram_id ?? "Belum tersedia")
  );

  addText(
    card,
    "p",
    "Status identitas: " +
      (target.identity_status ?? "Belum ditentukan")
  );

  addText(
    card,
    "p",
    "Laporan terverifikasi: " +
      result.verified_report_count
  );

  const divider = document.createElement("hr");
  card.appendChild(divider);

  addText(
    card,
    "h4",
    "Verified Community Reports"
  );

  if (!result.reports.length) {
    addText(
      card,
      "p",
      "Belum ada laporan terverifikasi."
    );
  }

  result.reports.forEach((report, index) => {
    const reportCard = document.createElement("div");
    reportCard.className = "report-result";

    addText(
      reportCard,
      "h4",
      "Laporan #" + (index + 1)
    );

    addText(
      reportCard,
      "p",
      "Kategori: " + (report.category || "Lainnya")
    );

    addText(
      reportCard,
      "p",
      report.description || "Tidak ada deskripsi."
    );

    addText(
      reportCard,
      "small",
      report.reviewed_at
        ? "Diverifikasi: " +
          new Date(report.reviewed_at).toLocaleDateString("id-ID")
        : "Tanggal verifikasi tidak tersedia."
    );

    card.appendChild(reportCard);
  });

  addText(
    card,
    "small",
    "Informasi ini berasal dari laporan komunitas yang telah diverifikasi moderator. Status laporan bukan penetapan bersalah."
  );

  container.appendChild(card);
}

// =====================================
// SEARCH EVENTS
// =====================================

document.getElementById("searchButton").addEventListener(
  "click",
  searchUsername
);

document.getElementById("searchInput").addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Enter") {
      searchUsername();
    }
  }
);

// =====================================
// OTHER FEATURES - NEXT DEVELOPMENT
// =====================================

document.getElementById("reportButton").onclick = () => {
  alert("Report System akan segera dibuat.");
};

document.getElementById("leaderboardButton").onclick = () => {
  alert("Leaderboard akan segera dibuat.");
};

document.getElementById("profileButton").onclick = () => {
  alert("User Profile akan segera dibuat.");
};

document.getElementById("guideButton").onclick = () => {
  alert("Safety Guide akan segera dibuat.");
};

document.getElementById("adminButton").onclick = () => {
  if (currentRole !== "owner") return;

  alert("Owner Admin Panel akan segera dibuat.");
};

// =====================================
// START
// =====================================

initializeApp();
