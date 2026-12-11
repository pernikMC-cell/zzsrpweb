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

function hasUserPermission(permName) {
  const user = getDiscordUser();
  if (!user || !Array.isArray(user.permissions)) return false;
  return user.permissions.includes(permName);
}

function loginWithDiscord() {
  window.location.href = `${AUTH_SERVER_URL}/auth/discord`;
}

function requireDiscordAuth() {
  const user = getDiscordUser();
  if (!user || !user.id) {
    alert("Pro tuto akci se musíte nejprve přihlásit přes Discord.");
    loginWithDiscord();
    return false;
  }
  return true;
}

function logoutDiscord(socketInstance = null) {
  const user = getDiscordUser();
  let shift = null;
  try { shift = JSON.parse(sessionStorage.getItem(SHIFT_KEY) || "null"); } catch (e) {}

  if (socketInstance && socketInstance.connected && shift && shift.vehicle) {
    socketInstance.emit("crew:logout", shift.vehicle);
  }

  fetch(`${AUTH_SERVER_URL}/api/users/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      discordId: user ? user.id : null,
      vehicle: shift ? shift.vehicle : null
    })
  }).catch(() => {});

  sessionStorage.removeItem(DISCORD_USER_KEY);
  sessionStorage.removeItem(SHIFT_KEY);
  localStorage.removeItem(SHIFT_KEY);
  window.location.href = "index.html";
}

function applyRoleVisibility() {
  const canDispecink = hasUserPermission("ACCESS_DISPECINK");

  // Skrytí všech prvků označených data-permission="ACCESS_DISPECINK"
  document.querySelectorAll("[data-permission]").forEach((el) => {
    const reqPerm = el.getAttribute("data-permission");
    if (!hasUserPermission(reqPerm)) {
      el.style.display = "none";
    } else {
      el.style.display = "";
    }
  });

  // Pokud je uživatel přímo na dispecink.html bez práva ACCESS_DISPECINK, přesměrujeme ho
  if (window.location.pathname.endsWith("dispecink.html") && !canDispecink) {
    alert("Přístup odepřen. Karta Dispečink ZOS je přístupná pouze pro Operátora ZOS, Inspektora provozu a Hlavního operátora ZOS.");
    window.location.href = "index.html";
  }
}

function renderDiscordAuthUI() {
  const container = document.getElementById("discord-auth-box");
  const user = getDiscordUser();

  if (container) {
    if (user) {
      const roleBadge = user.roles && user.roles.length
        ? `<span class="text-[10px] bg-white/15 px-1.5 py-0.5 rounded text-sky-200">${user.roles[0]}</span>`
        : "";
      container.innerHTML = `
        <div class="flex items-center gap-2 bg-indigo-600/20 border border-indigo-400/40 px-2.5 py-1 rounded text-xs">
          <img src="${user.avatar}" alt="${user.displayName}" class="w-5 h-5 rounded-full object-cover">
          <span class="font-semibold text-white">${user.displayName}</span>
          ${roleBadge}
          <button type="button" onclick="logoutDiscord(window.socket)" class="ml-1 text-red-300 hover:text-red-100 font-bold" title="Odhlásit">✕</button>
        </div>
      `;
    } else {
      container.innerHTML = `
        <button type="button" onclick="loginWithDiscord()" class="bg-[#5865F2] hover:bg-[#4752C4] text-white px-3 py-1.5 rounded text-xs font-bold transition">
          Přihlásit přes Discord
        </button>
      `;
    }
  }

  applyRoleVisibility();
}

function registerSessionSocket(socket) {
  if (!socket) return;
  const register = () => {
    const user = getDiscordUser();
    if (user && user.id) {
      socket.emit("user:register", user);
    }
  };

  if (socket.connected) register();
  socket.on("connect", register);

  // Když dispečer / inspektor zařadí tohoto uživatele do posádky, automaticky se mu zapne směna a pager
  socket.on("crew:assigned", (assignment) => {
    const user = getDiscordUser();
    if (!user || !assignment || !Array.isArray(assignment.memberIds)) return;
    if (assignment.memberIds.includes(user.id)) {
      const shiftData = {
        active: true,
        discordId: user.id,
        vehicle: assignment.vehicle,
        type: assignment.type,
        base: assignment.base,
        paramedic: assignment.paramedic,
        driver: assignment.driver,
        physician: assignment.physician
      };
      sessionStorage.setItem(SHIFT_KEY, JSON.stringify(shiftData));
      if (typeof updateShiftUI === "function") updateShiftUI();
      alert(`🚑 Byli jste dispečinkem zařazeni do posádky ${assignment.vehicle} (${assignment.type})! Pager ZZS je aktivní.`);
    }
  });
}

function bindAutoLogoutOnClose(getSocketFn) {
  let sent = false;
  const triggerLogoutOnClose = () => {
    if (sent) return;
    sent = true;

    const user = getDiscordUser();
    let shift = null;
    try { shift = JSON.parse(sessionStorage.getItem(SHIFT_KEY) || "null"); } catch (e) {}

    const sock = typeof getSocketFn === "function" ? getSocketFn() : null;
    if (sock && sock.connected && shift && shift.vehicle) {
      sock.emit("crew:logout", shift.vehicle);
    }

    if ((user && user.id) || (shift && shift.vehicle)) {
      const payload = JSON.stringify({
        discordId: user ? user.id : null,
        vehicle: shift ? shift.vehicle : null
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(`${AUTH_SERVER_URL}/api/users/logout`, new Blob([payload], { type: "application/json" }));
      }
    }

    sessionStorage.removeItem(SHIFT_KEY);
  };

  window.addEventListener("pagehide", triggerLogoutOnClose);
  window.addEventListener("beforeunload", triggerLogoutOnClose);
}

parseDiscordAuthFromHash();
window.addEventListener("DOMContentLoaded", renderDiscordAuthUI);