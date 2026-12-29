import { state } from "./state.js";
import { printLine, updateHUD } from "./terminal.js";
import { missions } from "./missions.js";
import { sfx } from "./audio.js";

let attackTimer = null;
let traceTimer = null;
let eventTimer = null;

export function stopEnemyAI() {
  if (attackTimer) {
    clearInterval(attackTimer);
    attackTimer = null;
  }
  if (traceTimer) {
    clearInterval(traceTimer);
    traceTimer = null;
  }
  if (eventTimer) {
    clearInterval(eventTimer);
    eventTimer = null;
  }
}

export function startEnemyAI() {
  stopEnemyAI();
  const missionData = missions[state.mission - 1];
  if (!missionData) return;

  // Contraataque de daño
  attackTimer = setInterval(() => {
    if (state.gameOver || state.victory) {
      stopEnemyAI();
      return;
    }
    if (state.paused) return;

    if (!state.target.scanned && state.target.infection === 0) return;

    if (Date.now() < state.enemyStunnedUntil) {
      printLine(`[INFO] ${state.target.name} sigue sobrecargado y no puede atacar.`, "sys");
      return;
    }

    const diffMultiplier =
      state.difficulty === "easy" ? 0.75 : state.difficulty === "hard" ? 1.3 : 1;
    const mitigation = Math.floor(state.player.firewall / 10);
    const damage = Math.max(2, Math.round(missionData.enemyDamage * diffMultiplier) - mitigation);

    state.player.hp = Math.max(0, state.player.hp - damage);
    sfx.alert();

    const panel = document.querySelector(".terminal-panel");
    if (panel) {
      panel.classList.remove("shake");
      void panel.offsetWidth;
      panel.classList.add("shake");
    }

    printLine(
      `[ALERTA] ${state.target.name} ejecutó contraataque: -${damage}% integridad.`,
      "err"
    );

    if (state.player.hp <= 0) {
      state.gameOver = true;
      stopEnemyAI();
      sfx.gameOver();
      printLine("SISTEMA COMPROMETIDO. Has perdido la conexión.", "err");
      printLine("Escribe 'restart' para reiniciar la partida.", "warn");
    }

    updateHUD();
  }, missionData.enemyIntervalMs);

  // Sistema de rastreo (Trace) cada 3 segundos
  traceTimer = setInterval(() => {
    
    if (state.gameOver || state.victory) {
      stopEnemyAI();
      return;
    }
    if (state.paused) return;

    if (!state.target.scanned && state.target.infection === 0) return;

    // Si la VPN está activa, no sube el rastreo
    if (Date.now() < state.vpnActiveUntil) return;

    const traceStep = state.difficulty === "hard" ? 6 : state.difficulty === "easy" ? 3 : 4;
    state.trace = Math.min(100, state.trace + traceStep);

    if (state.trace === 80) {
      printLine("[PELIGRO] Rastreo enemigo al 80%. ¡Ejecuta 'vpn' ahora!", "warn");
    }

    if (state.trace >= 100) {
      state.gameOver = true;
      stopEnemyAI();
      sfx.gameOver();
      printLine("¡UBICACIÓN RASTREADA! El servidor cortó tu conexión.", "err");
      printLine("Escribe 'restart' para volver a intentarlo.", "warn");
    }

    updateHUD();
  }, 3000);


  // Eventos aleatorios cada 14 segundos
  eventTimer = setInterval(() => {
    if (state.gameOver || state.victory) {
      stopEnemyAI();
      return;
    }
    if (state.paused) return;
    if (!state.target.scanned && state.target.infection === 0) return;

    // 35% de probabilidad de que ocurra un evento
    if (Math.random() > 0.35) return;

    const roll = Math.random();

    if (roll < 0.4 && state.target.probed) {
      // Rotación de puerto: obliga a usar 'probe' de nuevo
      const ports = ["2222 (SSH alt)", "4443 (TLS alt)", "8081 (Proxy alt)", "9443 (Sec alt)"];
      state.target.port = ports[Math.floor(Math.random() * ports.length)];
      state.target.probed = false;
      sfx.alert();
      printLine(
        `[EVENTO] El host rotó su puerto vulnerable. Ejecuta 'probe' nuevamente.`,
        "warn"
      );
    } else if (roll < 0.75) {
      // Pico de rastreo
      const spike = state.difficulty === "hard" ? 12 : 8;
      state.trace = Math.min(100, state.trace + spike);
      sfx.alert();
      printLine(
        `[EVENTO] Escaneo inverso detectado: +${spike}% trace.`,
        "warn"
      );
    } else {
      // Fuga de créditos a favor del jugador
      const bonus = 15;
      state.player.credits += bonus;
      sfx.ok();
      printLine(
        `[EVENTO] Interceptaste un paquete de datos sin cifrar: +${bonus} CR.`,
        "ok"
      );
    }

    updateHUD();
  }, 14000);
}