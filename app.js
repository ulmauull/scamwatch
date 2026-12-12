
const SUPABASE_URL = "https://ngrjmtzzmqzaonheaiax.supabase.co";
const SUPABASE_KEY = "sb_publishable_l5adz0cAypLasfNSCSzBgw_DpJrDDjo";

const tg = window.Telegram?.WebApp;

let currentUser = null;
let currentRole = "guest";

async function initializeApp() {
  const initData = tg?.initData;

  // Preview Acode / browser biasa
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

  // Telegram Mini App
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

    const supabase = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    const { data, error } = await supabase.functions.invoke(
      "scamwatch-api",
      {
        body: { initData }
      }
    );

    if (error) throw error;
    if (!data?.success) {
      throw new Error("Authentication failed");
    }

    currentUser = data.user;
    currentRole = data.role;

    renderUser(data);

  } catch (error) {
    console.error("Connection failed:", error);

    document.getElementById("userName").textContent =
      "Connection failed";

    document.getElementById("userRank").textContent =
      "Please try again later";

    document.getElementById("accountRole").textContent =
      "OFFLINE";
  }
}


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

// SEARCH
document.getElementById("searchButton").addEventListener(
  "click",
  () => {
    const username = document
      .getElementById("searchInput")
      .value.trim()
      .replace(/^@/, "");

    const result = document.getElementById("searchResult");

    if (!username) {
      result.textContent = "Masukkan username Telegram dahulu.";
      return;
    }

    result.textContent =
      "Search API sedang dalam tahap development.";
  }
);

document.getElementById("searchInput").addEventListener(
  "keydown",
  (event) => {
    if (event.key === "Enter") {
      document.getElementById("searchButton").click();
    }
  }
);

// NAVIGATION PLACEHOLDERS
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

initializeApp();
