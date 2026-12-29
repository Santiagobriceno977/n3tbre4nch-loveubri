import { state } from "./state.js";
import { printLine, clearTerminal, updateHUD } from "./terminal.js";
import { missions } from "./missions.js";
import { startEnemyAI } from "./enemyAI.js";
import { sfx } from "./audio.js";
import { initMenu } from "./menu.js";
import { loadGame, saveGame } from "./storage.js";
import { commands, executeCommand, togglePause } from "./commands.js";

const inputEl = document.getElementById("command-input");
const btnPause = document.getElementById("btn-pause");

if (btnPause) {
  btnPause.addEventListener("click", () => {
    togglePause();
    inputEl.focus();
  });
}

function continueSoloGame() {
  if (!loadGame()) {
    startSoloGame("normal");
    return;
  }
  const m = missions[state.mission - 1] || missions[0];
  state.multiplayer = { active: false, roomCode: null };
  state.paused = false;
  if (btnPause) btnPause.textContent = "PAUSA";
  state.gameOver = false;
  state.victory = false;
  state.trace = 0;
  state.vpnActiveUntil = 0;
  state.target = {
    name: m.targetName,
    scanned: false,
    probed: false,
    encrypted: m.encrypted || false,
    backdoor: false,
    infection: 0,
    port: m.port
  };

  clearTerminal();
  updateHUD();
  printLine(`PARTIDA CARGADA [Misión ${state.mission} | Dificultad: ${state.difficulty.toUpperCase()}]`, "ok");
  printLine(`--- ${m.title} ---`, "warn");
  printLine(m.intro, "sys");
  startEnemyAI();
  inputEl.focus();
}

function startSoloGame(difficulty) {
  const startCredits = difficulty === "easy" ? 80 : difficulty === "hard" ? 30 : 50;
  state.multiplayer = { active: false, roomCode: null };
  state.paused = false;
  if (btnPause) btnPause.textContent = "PAUSA";
  state.player = { hp: 100, firewall: 20, credits: startCredits, virusPower: 25 };
  state.mission = 1;
  state.trace = 0;
  state.vpnActiveUntil = 0;
  state.gameOver = false;
  state.victory = false;
  state.target = {
    name: missions[0].targetName,
    scanned: false,
    probed: false,
    encrypted: missions[0].encrypted || false,
    backdoor: false,
    infection: 0,
    port: missions[0].port
  };

  saveGame();
  clearTerminal();
  updateHUD();
  printLine(`NETBREACH // TERMINAL v1.2 [Dificultad: ${difficulty.toUpperCase()}]`, "ok");
  printLine(`--- ${missions[0].title} ---`, "warn");
  printLine(missions[0].intro, "sys");
  printLine("Tip: usa 'shop' para mejoras, 'help' para comandos y 'clear'/'cls' para limpiar.", "sys");
  startEnemyAI();
  inputEl.focus();
}

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const val = inputEl.value;
    if (val.trim()) {
      state.history.push(val);
      state.historyIndex = state.history.length;
    }
    executeCommand(val);
    inputEl.value = "";
    try { sfx.enter(); } catch {}
  } else if (e.key === "ArrowUp") {
    if (state.historyIndex > 0) {
      state.historyIndex--;
      inputEl.value = state.history[state.historyIndex];
    }
  } else if (e.key === "ArrowDown") {
    if (state.historyIndex < state.history.length - 1) {
      state.historyIndex++;
      inputEl.value = state.history[state.historyIndex];
    } else {
      state.historyIndex = state.history.length;
      inputEl.value = "";
    }
  } else if (e.key === "Tab") {
    e.preventDefault();
    const partial = inputEl.value.trim().toLowerCase();
    if (!partial) return;
    const match = Object.keys(commands).find((c) => c.startsWith(partial));
    if (match) inputEl.value = match;
  } else if (e.key.length === 1) {
    try { sfx.key(); } catch {}
  }
});

initMenu(startSoloGame, continueSoloGame);