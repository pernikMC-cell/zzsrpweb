// discord-session.js
const AUTH_SERVER_URL = "https://37.60.241.137:2584";
const DISCORD_USER_KEY = "zzs_discord_user";
const SHIFT_KEY = "zzs_active_shift";

function parseDiscordAuthFromHash() {
  if (!window.location.hash || !window.location.hash.includes("discord_auth=")) return;
  try {
    const raw = window.location.hash.split("discord_auth=")[1].split("&")[0];
    const user = JSON.parse(decodeURIComponent(raw));
    if (user && user.id) {
      sessionStorage.setItem(DISCORD_USER_KEY, JSON.stringify(user));
    }
    // Vyčištění hash z adresního řádku
    history.replaceState(null, "", window.location.pathname + window.location.search);
  } catch (e) {
    console.error("Chyba při zpracování Discord přihlášení:", e);
  }
}

function getDiscordUser() {
  try {
    return JSON.parse(sessionStorage.getItem(DISCORD_USER_KEY) || "null");
  } catch (e) {
    return null;
  }
}

function loginWithDiscord() {
  window.location.href = `${AUTH_SERVER_URL}/auth/discord`;
}

function logoutDiscord(socketInstance = null) {
  let shift = null;
  try {
    shift = JSON.parse(sessionStorage.getItem(SHIFT_KEY) || "null");
  } catch (e) {}

  if (shift && shift.vehicle) {
    if (socketInstance && socketInstance.connected) {
      socketInstance.emit("crew:logout", shift.vehicle);
    }
    fetch(`${AUTH_SERVER_URL}/api/crews/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vehicle: shift.vehicle })
    }).catch(() => {});
  }

  sessionStorage.removeItem(DISCORD_USER_KEY);
  sessionStorage.removeItem(SHIFT_KEY);
  localStorage.removeItem(SHIFT_KEY);
  renderDiscordAuthUI();
}

function renderDiscordAuthUI() {
  const container = document.getElementById("discord-auth-box");
  if (!container) return;

  const user = getDiscordUser();
  if (user) {
    container.innerHTML = `
      <div class="flex items-center gap-2 bg-indigo-600/20 border border-indigo-400/40 px-2.5 py-1 rounded text-xs">
        <img src="${user.avatar}" alt="${user.displayName}" class="w-5 h-5 rounded-full object-cover">
        <span class="font-semibold text-white">${user.displayName}</span>
        <button type="button" onclick="logoutDiscord(window.socket)" class="ml-1 text-red-300 hover:text-red-100 font-bold" title="Odhlásit z Discordu">✕</button>
      </div>
    `;

    // Automaticky předvyplní jméno vedoucího posádky, pokud je prázdné
    const paramedicInput = document.getElementById("sh-paramedic");
    if (paramedicInput && !paramedicInput.value) {
      paramedicInput.value = user.displayName;
    }
  } else {
    container.innerHTML = `
      <button type="button" onclick="loginWithDiscord()" class="bg-[#5865F2] hover:bg-[#4752C4] text-white px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 transition">
        <span>Přihlásit přes Discord</span>
      </button>
    `;
  }
}

// Automatické odhlášení směny při zavření stránky / karty / prohlížeče
function bindAutoLogoutOnClose(getSocketFn) {
  let sent = false;
  const triggerLogoutOnClose = () => {
    if (sent) return;
    sent = true;

    let shift = null;
    try {
      shift = JSON.parse(sessionStorage.getItem(SHIFT_KEY) || "null");
    } catch (e) {}

    if (shift && shift.vehicle) {
      const sock = typeof getSocketFn === "function" ? getSocketFn() : null;
      if (sock && sock.connected) {
        sock.emit("crew:logout", shift.vehicle);
      }
      const payload = JSON.stringify({ vehicle: shift.vehicle });
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${AUTH_SERVER_URL}/api/crews/logout`, blob);
      }
    }
    sessionStorage.removeItem(SHIFT_KEY);
  };

  window.addEventListener("pagehide", triggerLogoutOnClose);
  window.addEventListener("beforeunload", triggerLogoutOnClose);
}

parseDiscordAuthFromHash();
window.addEventListener("DOMContentLoaded", renderDiscordAuthUI);