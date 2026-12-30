import { state } from "./state.js";
import { missions } from "./missions.js";

const outputEl = document.getElementById("output");

export function printLine(text, type = "sys") {
  const div = document.createElement("div");
  div.className = `line ${type}`;
  div.textContent = text;
  outputEl.appendChild(div);
  outputEl.scrollTop = outputEl.scrollHeight;
}

export function clearTerminal() {
  outputEl.innerHTML = "";
}

function renderStatusBadges(elId, info, timeOffset = 0) {
  const container = document.getElementById(elId);
  if (!container) return;
  container.innerHTML = "";
  if (!info) return;

  const tags = [];
  if (info.encrypted) tags.push({ text: "CIFRADO", cls: "enc" });
  if (info.backdoor) tags.push({ text: "BACKDOOR x2", cls: "bd" });

  const nowServer = Date.now() + timeOffset;
  if (info.stunnedUntil && nowServer < info.stunnedUntil) {
    const secs = Math.ceil((info.stunnedUntil - nowServer) / 1000);
    tags.push({ text: `ATURDIDO ${secs}s`, cls: "stun" });
  }

  tags.forEach((t) => {
    const span = document.createElement("span");
    span.className = `pvp-badge ${t.cls}`;
    span.textContent = t.text;
    container.appendChild(span);
  });
}

export function updateHUD() {
  const isPvP = Boolean(state.multiplayer && state.multiplayer.active);

  const traceGroup = document.getElementById("player-trace-group");
  if (traceGroup) traceGroup.classList.toggle("hidden", isPvP);

  const traceEl = document.getElementById("player-trace");
  const traceBar = document.getElementById("player-trace-bar");
  if (traceEl && traceBar) {
    traceEl.textContent = `${state.trace}%`;
    traceBar.style.width = `${state.trace}%`;
  }
  document.getElementById("player-hp").textContent = `${state.player.hp}%`;
  document.getElementById("player-hp-bar").style.width = `${state.player.hp}%`;
  document.getElementById("player-fw").textContent = state.player.firewall;
  document.getElementById("player-credits").textContent = `${state.player.credits} CR`;

  document.getElementById("target-name").textContent = state.target.name;
  document.getElementById("target-inf").textContent = `${state.target.infection}%`;
  document.getElementById("target-inf-bar").style.width = `${state.target.infection}%`;

  const statusText = state.gameOver
    ? "PERDIDO"
    : state.target.infection >= 100
    ? "COMPROMETIDO"
    : state.target.probed
    ? "Vulnerable"
    : state.target.scanned
    ? "Escaneado"
    : "Sin escanear";
  document.getElementById("target-status").textContent = statusText;

  const badge = document.getElementById("mission-badge");
  const mapCard =
    document.getElementById("network-map-card") ||
    document.getElementById("network-map")?.closest(".card");
  const btnPause = document.getElementById("btn-pause");

  if (isPvP) {
    const isRace = state.multiplayer.mode === "network-race";
    const isAssault = state.multiplayer.mode === "assault-defense";
    const label = isRace ? "CARRERA DE RED" : isAssault ? "ASALTO Y DEFENSA" : "DUELO 1v1";

    if (badge) {
      if (state.victory) {
        badge.textContent = `${label}: VICTORIA [${state.multiplayer.roomCode}]`;
      } else if (state.gameOver) {
        badge.textContent = `${label}: DERROTA [${state.multiplayer.roomCode}]`;
      } else if (isAssault && state.multiplayer.assault) {
        const myRole = state.multiplayer.me?.role === "red" ? "RED" : "BLUE";
        badge.textContent = `${myRole} | ${state.multiplayer.assault.timeLeft}s [${state.multiplayer.roomCode}]`;
      } else {
        badge.textContent = `${label} [SALA: ${state.multiplayer.roomCode}]`;
      }
    }
    if (btnPause) btnPause.classList.add("hidden");

    if (isRace) {
      if (mapCard) mapCard.classList.remove("hidden");
      renderRaceMap();
      document.getElementById("target-status").textContent = `${state.multiplayer.foe?.points || 0} / ${state.multiplayer.winPoints || 100} PTS`;
    } else if (isAssault && state.multiplayer.assault) {
      if (mapCard) mapCard.classList.add("hidden");
      document.getElementById("target-status").textContent = state.multiplayer.assault.encrypted
        ? "Cifrado"
        : state.multiplayer.assault.probed
        ? "Vector abierto"
        : "Protegido";
    } else {
      if (mapCard) mapCard.classList.add("hidden");
    }

    const offset = state.multiplayer.timeOffset || 0;
    renderStatusBadges("player-badges", state.multiplayer.me, offset);
    renderStatusBadges("target-badges", state.multiplayer.foe, offset);
  } else {
    // Restaurar elementos propios del modo solitario
    if (btnPause) btnPause.classList.remove("hidden");
    if (mapCard) mapCard.classList.remove("hidden");

    const currentMission = missions[state.mission - 1];
    if (badge && currentMission) {
      badge.textContent = currentMission.title || `MISIÓN ${state.mission}`;
    }

    renderNetworkMap();
    renderStatusBadges("player-badges", null);
    renderStatusBadges("target-badges", null);
  }
}

export function renderNetworkMap() {
  const mapEl = document.getElementById("network-map");
  if (!mapEl) return;

  mapEl.innerHTML = "";
  missions.forEach((m, index) => {
    const num = index + 1;
    const isDone =
      state.victory ||
      num < state.mission ||
      (num === state.mission && state.target.infection >= 100);
    const isCurrent =
      !state.victory && num === state.mission && state.target.infection < 100;

    const div = document.createElement("div");
    let cls = "net-node";
    let tag = "BLOQ";

    if (isDone) {
      cls += " done";
      tag = "OK";
    } else if (isCurrent) {
      if (state.target.encrypted) {
        cls += " encrypted";
        tag = "LOCK";
      } else {
        cls += " active";
        tag = `${state.target.infection}%`;
      }
    }

    div.className = cls;
    div.innerHTML = `<span><i class="dot"></i>${m.targetName}</span><span>${tag}</span>`;
    mapEl.appendChild(div);
  });
}

export function renderRaceMap() {
  const mapEl = document.getElementById("network-map");
  if (!mapEl) return;

  const nodes = state.multiplayer?.nodes || [];
  const myId = state.multiplayer?.me?.id;
  mapEl.innerHTML = "";

  nodes.forEach((n) => {
    const div = document.createElement("div");
    let cls = "net-node";
    let tag = n.progress > 0 ? `${n.progress}%` : "LIBRE";

    if (n.ownerId === myId) {
      cls += " done";
      tag = n.fortified ? "TUYO ★" : "TUYO";
    } else if (n.ownerId) {
      cls += " encrypted";
      tag = n.fortified ? "RIVAL ★" : `RIVAL ${n.progress}%`;
    } else if (n.progress > 0) {
      cls += " active";
      tag = `${n.progress}%`;
    }

    div.className = cls;
    div.innerHTML = `<span><i class="dot"></i>${n.name}</span><span>${tag}</span>`;
    mapEl.appendChild(div);
  });
}