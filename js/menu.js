import { state } from "./state.js";
import { sfx } from "./audio.js";
import { hasSavedGame } from "./storage.js";
import { createDuelRoom, joinDuelRoom, leaveMultiplayer } from "./multiplayer.js";

const menuScreen = document.getElementById("menu-screen");
const gameApp = document.getElementById("game-app");

const viewMain = document.getElementById("menu-main");
const viewSolo = document.getElementById("menu-solo");
const viewMulti = document.getElementById("menu-multi");

function showView(target) {
  [viewMain, viewSolo, viewMulti].forEach((v) => v.classList.add("hidden"));
  target.classList.remove("hidden");
  try { sfx.key(); } catch {}
}

export function openMenu() {
  menuScreen.classList.remove("hidden");
  gameApp.classList.add("hidden");
  showView(viewMain);
}
let selectedMultiMode = "duel";

export function initMenu(onStartSolo, onContinueSolo) {
  document.getElementById("btn-open-solo").addEventListener("click", () => {
    const btnContinue = document.getElementById("btn-continue-solo");
    if (btnContinue) btnContinue.classList.toggle("hidden", !hasSavedGame());
    showView(viewSolo);
  });

  const btnContinue = document.getElementById("btn-continue-solo");
  if (btnContinue) {
    btnContinue.addEventListener("click", () => {
      menuScreen.classList.add("hidden");
      gameApp.classList.remove("hidden");
      try { sfx.ok(); } catch {}
      onContinueSolo();
    });
  }

  document.getElementById("btn-open-multi").addEventListener("click", () => {
    showView(viewMulti);
  });

  document.querySelectorAll(".btn-back").forEach((btn) => {
    btn.addEventListener("click", () => showView(viewMain));
  });

  document.querySelectorAll("[data-difficulty]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const diff = btn.dataset.difficulty;
      state.difficulty = diff;
      menuScreen.classList.add("hidden");
      gameApp.classList.remove("hidden");
      try { sfx.ok(); } catch {}
      onStartSolo(diff);
    });
  });

  document.querySelectorAll("[data-multi-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.multiMode;
      const modeName = btn.querySelector("strong").textContent;
      const status = document.getElementById("multi-status");
      const createTitle = document.querySelector("#btn-create-room strong");

      if (mode === "duel" || mode === "network-race" || mode === "assault-defense") {
        selectedMultiMode = mode;
        if (createTitle) {
          createTitle.textContent =
            mode === "network-race"
              ? "CREAR SALA (CARRERA DE RED)"
              : mode === "assault-defense"
              ? "CREAR SALA (ASALTO Y DEFENSA)"
              : "CREAR SALA (DUELO 1v1)";
        }
        status.textContent = `Modo seleccionado: ${modeName}`;
      } else {
        status.textContent = `${modeName} — próximamente.`;
      }
      try { sfx.key(); } catch {}
    });
  });

  const btnCreate = document.getElementById("btn-create-room");
  if (btnCreate) {
    btnCreate.addEventListener("click", () => {
      const name = document.getElementById("mp-name")?.value.trim();
      createDuelRoom(name, selectedMultiMode);
    });
  }

  const btnJoin = document.getElementById("btn-join-room");
  if (btnJoin) {
    btnJoin.addEventListener("click", () => {
      const name = document.getElementById("mp-name")?.value.trim();
      const code = document.getElementById("mp-room-code")?.value.trim();
      if (!code) {
        const status = document.getElementById("multi-status");
        if (status) status.textContent = "Ingresa un código de sala.";
        return;
      }
      joinDuelRoom(code, name);
    });
  }

  const btnReturnMenu = document.getElementById("btn-return-menu");
  if (btnReturnMenu) {
    btnReturnMenu.addEventListener("click", () => {
      state.paused = true;
      state.pausedAt = Date.now();
      leaveMultiplayer();
      openMenu();
    });
  }

  const btnCopy = document.getElementById("btn-copy-code");
  if (btnCopy) {
    btnCopy.addEventListener("click", async () => {
      const code = document.getElementById("mp-created-code")?.textContent?.trim();
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        btnCopy.textContent = "COPIADO";
        setTimeout(() => (btnCopy.textContent = "COPIAR"), 1500);
      } catch {
        const status = document.getElementById("multi-status");
        if (status) status.textContent = `Copia manualmente el código: ${code}`;
      }
    });
  }
}