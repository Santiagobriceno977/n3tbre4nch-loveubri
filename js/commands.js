import { sfx } from "./audio.js";
import { state, shopItems } from "./state.js";
import { missions } from "./missions.js";
import { startEnemyAI, stopEnemyAI } from "./enemyAI.js";
import { printLine, clearTerminal, updateHUD } from "./terminal.js";
import { saveGame, clearSave } from "./storage.js";
import { isMultiplayer , sendPvPCommand} from "./multiplayer.js";

function loadMission(missionNumber) {
  const m = missions[missionNumber - 1];
  if (!m) {
    state.victory = true;
    stopEnemyAI();
    printLine("¡VICTORIA TOTAL! Has dominado toda la red.", "ok");
    printLine("Escribe 'restart' si quieres volver a jugar.", "warn");
    updateHUD();
    return;
  }

  state.mission = missionNumber;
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
  state.enemyStunnedUntil = 0;

  saveGame();
  printLine(`\n--- ${m.title} ---`, "warn");
  printLine(m.intro, "sys");
  startEnemyAI();
  updateHUD();
}

export const commands = {

  

  pause() {
    togglePause();
  },

  resume() {
    if (state.paused) togglePause();
    else printLine("El juego no está pausado.", "sys");
  },

  help() {
    printLine("=== COMANDOS DISPONIBLES ===", "ok");
    printLine("  scan           - Escanea el nodo objetivo.");
    printLine("  probe          - Analiza vulnerabilidades del objetivo.");
    printLine("  infect         - Inyecta carga viral.");
    printLine("  firewall       - Refuerza tu firewall (+10 defensa).");
    printLine("  patch          - Repara tu integridad (+20% HP).");
    printLine("  shop           - Muestra las mejoras disponibles.");
    printLine("  buy <item>     - Compra una mejora (ej: buy virus).");
    printLine("  clear / cls    - Limpia la pantalla.");
    printLine("  restart        - Reinicia la campaña.");
    printLine("  mute           - Activa o silencia los efectos de sonido.");
    printLine("  decrypt        - Rompe el cifrado de un servidor protegido.");
    printLine("  overload       - Sobrecarga al rival y lo frena por 10s (20 CR).");
    printLine("  backdoor       - Instala puerta trasera (x2 daño de infect, 25 CR).");
    printLine("  vpn            - Activa VPN: pausa rastreo 12s y reduce trace (-25%).");
    printLine("  save           - Guarda tu progreso manualmente.");
    printLine("  ls             - Lista archivos del servidor objetivo.");
    printLine("  cat <archivo>  - Lee el contenido de un archivo remoto.");
    printLine("  decrypt <clave>- Rompe el cifrado con la clave encontrada.");
  },

  clear() {
    clearTerminal();
  },

  cls() {
    clearTerminal();
  },

  shop() {
    printLine(`=== TIENDA (Créditos: ${state.player.credits} CR) ===`, "ok");
    for (const [key, item] of Object.entries(shopItems)) {
      printLine(`  ${key.padEnd(10)} - ${item.name} [${item.cost} CR]`);
    }
    printLine("Usa: buy virus | buy firewall | buy patchkit", "warn");
  },

  buy(args) {
    const itemKey = args[0]?.toLowerCase();
    const item = shopItems[itemKey];

    if (!item) {
      sfx.error();
      printLine("Artículo inválido. Escribe 'shop' para ver las opciones.", "err");
      return;
    }
    if (state.player.credits < item.cost) {
      sfx.error();
      printLine(`Créditos insuficientes. Necesitas ${item.cost} CR.`, "err");
      return;
    }

    state.player.credits -= item.cost;
    item.apply(state);
    sfx.buy();
    printLine(`Comprado: ${item.name}. Créditos restantes: ${state.player.credits} CR.`, "ok");
    updateHUD();
  },

  scan() {
    state.target.scanned = true;
    sfx.ok();
    printLine(`Escaneando red... Objetivo hallado: ${state.target.name}`, "ok");
    printLine("Advertencia: el host detectó tu presencia. ¡Usa 'probe' rápido!", "warn");
    updateHUD();
  },

  probe() {
    if (!state.target.scanned) {
      sfx.error();
      printLine("Primero debes localizar el objetivo con 'scan'.", "err");
      return;
    }
    state.target.probed = true;
    sfx.ok();
    printLine(`Puerto vulnerable encontrado: ${state.target.port}.`, "ok");
    if (state.target.encrypted) {
      printLine("Cifrado detectado. Usa 'ls' y 'cat <archivo>' para buscar la clave.", "warn");
    } else {
      printLine("Siguiente paso: usa 'infect' para propagar el virus.", "warn");
    }
    updateHUD();
  },

  infect() {
    if (!state.target.probed) {
      sfx.error();
      printLine("Necesitas usar 'probe' antes de infectar.", "err");
      return;
    }
    if (state.target.encrypted) {
      sfx.error();
      printLine("Objetivo cifrado. Ejecuta 'decrypt' primero.", "err");
      return;
    }

    const power = state.target.backdoor
      ? state.player.virusPower * 2
      : state.player.virusPower;

    state.target.infection = Math.min(100, state.target.infection + power);
    state.player.credits += 15;
    sfx.ok();
    printLine(
      `Carga viral inyectada (+${power}%). Infección: ${state.target.infection}% (+15 CR)`,
      "ok"
    );

    if (state.target.infection >= 100) {
      const m = missions[state.mission - 1];
      state.player.credits += m.rewardCredits;
      sfx.missionComplete();
      printLine(`${m.onComplete} (+${m.rewardCredits} CR de recompensa)`, "ok");
      stopEnemyAI();
      setTimeout(() => loadMission(state.mission + 1), 1500);
    }
    updateHUD();
  },

  firewall() {
    state.player.firewall += 10;
    sfx.ok();
    printLine(`Firewall reforzado. Defensa actual: ${state.player.firewall}.`, "ok");
    updateHUD();
  },

  patch() {
    state.player.hp = Math.min(100, state.player.hp + 20);
    sfx.ok();
    printLine(`Sistema parcheado. Integridad: ${state.player.hp}%.`, "ok");
    updateHUD();
  },

  restart() {
    clearSave();
    state.player = { hp: 100, firewall: 20, credits: 50, virusPower: 25 };
    state.trace = 0;
    state.vpnActiveUntil = 0;
    state.gameOver = false;
    state.victory = false;
    clearTerminal();
    printLine("Reiniciando sistema...", "ok");
    loadMission(1);
  },

  mute() {
    state.muted = !state.muted;
    printLine(state.muted ? "Audio silenciado." : "Audio activado.", "warn");
    if (!state.muted) sfx.ok();
  },

  ls() {
    if (!state.target.probed) {
      sfx.error();
      printLine("Primero usa 'scan' y 'probe' para acceder al sistema de archivos.", "err");
      return;
    }
    const m = missions[state.mission - 1];
    const files = m?.files ? Object.keys(m.files) : [];
    if (files.length === 0) {
      printLine("No se encontraron archivos en este servidor.", "sys");
      return;
    }
    sfx.ok();
    printLine(`=== ARCHIVOS EN ${state.target.name} ===`, "ok");
    files.forEach((f) => printLine(`  - ${f}`));
    printLine("Usa: cat <nombre_archivo>", "sys");
  },

  cat(args) {
    if (!state.target.probed) {
      sfx.error();
      printLine("Primero usa 'scan' y 'probe' para leer archivos remotos.", "err");
      return;
    }
    const fileName = args[0];
    if (!fileName) {
      sfx.error();
      printLine("Uso: cat <archivo> (ej: cat clave.txt).", "err");
      return;
    }
    const m = missions[state.mission - 1];
    const content = m?.files?.[fileName];
    if (!content) {
      sfx.error();
      printLine(`Archivo no encontrado: '${fileName}'. Usa 'ls' para ver la lista.`, "err");
      return;
    }
    sfx.ok();
    printLine(`--- [${fileName}] ---`, "warn");
    content.split("\n").forEach((line) => printLine(line, "sys"));
  },

  decrypt(args) {
    if (!state.target.probed) {
      sfx.error();
      printLine("Primero usa 'scan' y 'probe' para localizar el cifrado.", "err");
      return;
    }
    if (!state.target.encrypted) {
      printLine("Este objetivo no tiene cifrado activo.", "warn");
      return;
    }

    const m = missions[state.mission - 1];
    if (m?.decryptKey) {
      const provided = (args[0] || "").trim().toUpperCase();
      if (!provided) {
        sfx.error();
        printLine("Este servidor requiere clave. Usa 'ls' y 'cat', luego 'decrypt <clave>'.", "warn");
        return;
      }
      if (provided !== m.decryptKey.toUpperCase()) {
        sfx.error();
        printLine(`Clave incorrecta: '${provided}'. Revisa los archivos con 'cat'.`, "err");
        return;
      }
    }

    state.target.encrypted = false;
    sfx.ok();
    printLine("Cifrado roto con éxito. Ya puedes usar 'infect' o 'backdoor'.", "ok");
    updateHUD();
  },

  overload() {
    const cost = 20;
    if (state.player.credits < cost) {
      sfx.error();
      printLine(`Necesitas ${cost} CR para ejecutar 'overload'.`, "err");
      return;
    }
    state.player.credits -= cost;
    state.enemyStunnedUntil = Date.now() + 10000;
    sfx.ok();
    printLine("¡Sobrecarga enviada! El objetivo queda paralizado por 10 segundos.", "warn");
    updateHUD();
  },

  backdoor() {
    const cost = 25;
    if (!state.target.probed || state.target.encrypted) {
      sfx.error();
      printLine("Primero debes usar 'probe' y descifrar el objetivo si lo requiere.", "err");
      return;
    }
    if (state.target.backdoor) {
      printLine("Ya tienes una backdoor activa en este nodo.", "warn");
      return;
    }
    if (state.player.credits < cost) {
      sfx.error();
      printLine(`Necesitas ${cost} CR para instalar una 'backdoor'.`, "err");
      return;
    }
    state.player.credits -= cost;
    state.target.backdoor = true;
    sfx.buy();
    printLine("Backdoor instalada. Tus ataques de 'infect' ahora hacen doble daño.", "ok");
    updateHUD();
  },

  vpn() {
    const cost = 15;
    if (state.player.credits < cost) {
      sfx.error();
      printLine(`Necesitas ${cost} CR para rotar tu 'vpn'.`, "err");
      return;
    }
    state.player.credits -= cost;
    state.trace = Math.max(0, state.trace - 25);
    state.vpnActiveUntil = Date.now() + 12000;
    sfx.ok();
    printLine("VPN activada. Rastreo reducido (-25%) y pausado por 12 segundos.", "ok");
    updateHUD();
  },

  save() {
    saveGame();
    sfx.ok();
    printLine("Progreso guardado en este navegador.", "ok");
  }
};

export function executeCommand(rawInput) {
  const input = rawInput.trim();
  if (!input) return;

  const parts = input.split(/\s+/);
  const cmdName = parts[0].toLowerCase();
  const args = parts.slice(1);

  printLine(`root@netbreach:~$ ${input}`, "cmd");
  if (isMultiplayer() && !["clear", "cls", "mute"].includes(cmdName)) {
    sendPvPCommand(input);
    return;
  }

  if (state.gameOver && cmdName !== "restart" && cmdName !== "clear" && cmdName !== "cls") {
    printLine("Conexión perdida. Escribe 'restart' para volver a empezar.", "err");
    return;
  }
  if (
    state.paused &&
    !["pause", "resume", "clear", "cls", "save", "mute"].includes(cmdName)
  ) {
    printLine("El juego está en pausa. Escribe 'pause' o 'resume' para continuar.", "warn");
    return;
  }

  if (commands[cmdName]) {
    commands[cmdName](args);
  } else {
    sfx.error();
    printLine(`Comando no reconocido: '${cmdName}'. Escribe 'help'.`, "err");
  }
}

export function togglePause() {
  if (state.gameOver || state.victory) return;

  state.paused = !state.paused;
  const btnPause = document.getElementById("btn-pause");

  if (state.paused) {
    state.pausedAt = Date.now();
    printLine("[PAUSA] Juego pausado. Ataques y rastreo detenidos.", "warn");
    if (btnPause) btnPause.textContent = "REANUDAR";
  } else {
    // Recupera el tiempo que te quedaba de VPN y overload
    const elapsed = Date.now() - state.pausedAt;
    if (state.vpnActiveUntil > state.pausedAt) state.vpnActiveUntil += elapsed;
    if (state.enemyStunnedUntil > state.pausedAt) state.enemyStunnedUntil += elapsed;
    state.pausedAt = 0;

    printLine("[REANUDADO] Conexión activa de nuevo.", "ok");
    if (btnPause) btnPause.textContent = "PAUSA";
  }
  updateHUD();
}