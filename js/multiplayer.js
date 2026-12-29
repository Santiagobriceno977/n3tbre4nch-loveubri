import { state } from "./state.js";
import { printLine, clearTerminal, updateHUD } from "./terminal.js";
import { stopEnemyAI } from "./enemyAI.js";
import { sfx } from "./audio.js";

let socket = null;
let hudTicker = null;

export function isMultiplayer() {
  return Boolean(state.multiplayer && state.multiplayer.active);
}

function startHudTicker() {
  stopHudTicker();
  hudTicker = setInterval(() => {
    if (!isMultiplayer()) {
      stopHudTicker();
      return;
    }
    const now = Date.now();
    const myStun = state.multiplayer.me?.stunnedUntil || 0;
    const foeStun = state.multiplayer.foe?.stunnedUntil || 0;
    if (now < myStun || now < foeStun) {
      updateHUD();
    }
  }, 500);
}

function stopHudTicker() {
  if (hudTicker) {
    clearInterval(hudTicker);
    hudTicker = null;
  }
}

export function connectMultiplayer() {
  if (socket) return socket;

  socket = io("https://netbreach.onrender.com");

  socket.on("room_created", ({ code, mode }) => {
    const status = document.getElementById("multi-status");
    const copyRow = document.getElementById("mp-copy-row");
    const createdCode = document.getElementById("mp-created-code");
    const label =
      mode === "network-race"
      ? "Carrera de Red"
      : mode === "assault-defense"
      ? "Asalto y Defensa"
      : "Duelo 1v1";
    if (status) {
      status.textContent = `Sala (${label}) creada: ${code}. Esperando rival...`;
    }
    if (copyRow && createdCode) {
      createdCode.textContent = code;
      copyRow.classList.remove("hidden");
    }
    try { sfx.ok(); } catch {}
  });

  socket.on("game_start", ({ code, mode }) => {
    stopEnemyAI();
    state.multiplayer = {
      assault:null,
      active: true,
      mode: mode || "duel",
      roomCode: code,
      me: null,
      foe: null,
      nodes: [],
      winPoints: 100,
      timeOffset: 0
    };
    state.gameOver = false;
    state.victory = false;
    state.paused = false;

    const menuScreen = document.getElementById("menu-screen");
    const gameApp = document.getElementById("game-app");
    if (menuScreen) menuScreen.classList.add("hidden");
    if (gameApp) gameApp.classList.remove("hidden");

    clearTerminal();
    const title = mode === "network-race"
    ? "Carrera de Red"
    : mode === "assault-defense"
    ? "Asalto y Defensa"
    : "Duelo 1v1";
    
    printLine(`=== ${title} CONECTADO [SALA: ${code}] ===`, "ok");
    printLine("Escribe 'help' para ver comandos, efectos y costos.", "sys");
    startHudTicker();
    const inputEl = document.getElementById("command-input");
    if (inputEl) inputEl.focus();
  });

  socket.on("game_log", ({ text, type }) => {
    printLine(text, type || "sys");
    if (type === "err") {
      try { sfx.alert(); } catch {}
    } else if (type === "ok") {
      try { sfx.ok(); } catch {}
    }
  });

  socket.on("room_update", (room) => {
    if (!room || !room.players) return;
    const me = room.players.find((p) => p.id === socket.id);
    const foe = room.players.find((p) => p.id !== socket.id);

    if (state.multiplayer) {
      state.multiplayer.mode = room.mode || "duel";
      state.multiplayer.timeOffset = (room.serverTime || Date.now()) - Date.now();
      state.multiplayer.me = me || null;
      state.multiplayer.foe = foe || null;
      state.multiplayer.nodes = room.nodes || [];
      state.multiplayer.winPoints = room.winPoints || 100;
      state.multiplayer.assault = room.assault || null;
    }
    if (room.mode === "assault-defense" && room.assault) {
      if (me) {
        state.player.hp = Math.max(0, 100 - room.assault.infection);
        state.player.firewall = room.assault.firewall;
        state.player.credits = me.credits;
      }
      state.target.name = room.assault.coreName;
      state.target.infection = room.assault.infection;
      state.target.encrypted = room.assault.encrypted;
      state.target.probed = room.assault.probed;
      state.target.scanned = true;
    }
    else if (room.mode === "network-race") {
      if (me) {
        state.player.hp = Math.min(100, me.points || 0);
        state.player.firewall = me.nodesOwned || 0;
        state.player.credits = me.credits;
      }
      if (foe) {
        state.target.name = foe.name;
        state.target.infection = Math.min(100, foe.points || 0);
      }
    } else {
      if (me) {
        state.player.hp = Math.max(0, 100 - me.infection);
        state.player.firewall = me.firewall;
        state.player.credits = me.credits;
        state.player.virusPower = me.virusPower;
      }
      if (foe) {
        state.target.name = foe.name;
        state.target.infection = foe.infection;
        state.target.encrypted = foe.encrypted;
        state.target.backdoor = foe.backdoor;
        state.target.scanned = Boolean(me?.scannedOpponent);
        state.target.probed = Boolean(me?.probedOpponent);
      }
    }

    updateHUD();
  });

  socket.on("game_over", ({ winnerId, winnerName, reason }) => {

    const msg =
      reason === "points"
        ? `${winnerName} llegó a 100 PTS primero.`
        : reason === "timeout"
        ? `${winnerName} defendió el núcleo hasta agotar el tiempo.`
        : reason === "breach"
        ? `${winnerName} vulneró el núcleo al 100%.`
        : `${winnerName} te infectó al 100%.`;
    if (winnerId === socket.id) {
      state.victory = true;
      const extra = reason === "disconnect" ? " (por abandono)" : "";
      printLine(`¡VICTORIA${extra}! Escribe 'rematch' para revancha o vuelve al menú.`, "ok");
      try { sfx.missionComplete(); } catch {}
    } else {
      state.gameOver = true;
      const msg = reason === "points"
        ? `${winnerName} llegó a 100 PTS primero.`
        : `${winnerName} te infectó al 100%.`;
      printLine(`DERROTA. ${msg} Escribe 'rematch' para revancha.`, "err");
      try { sfx.gameOver(); } catch {}
    }
    updateHUD();
  });

  return socket;
}

export function createDuelRoom(name, mode = "duel") {
  const s = connectMultiplayer();
  s.emit("create_room", { name: name || "Jugador 1", mode });
}

export function joinDuelRoom(code, name) {
  const s = connectMultiplayer();
  s.emit("join_room", { code, name: name || "Jugador 2" });
}

export function sendPvPCommand(cmd) {
  if (!socket) return;
  socket.emit("player_command", { cmd });
}

export function leaveMultiplayer() {
  stopHudTicker();
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  const copyRow = document.getElementById("mp-copy-row");
  if (copyRow) copyRow.classList.add("hidden");
  state.multiplayer = {
    active: false,
    mode: "duel",
    roomCode: null,
    me: null,
    foe: null,
    nodes: [],
    winPoints: 100,
    timeOffset: 0
  };
}