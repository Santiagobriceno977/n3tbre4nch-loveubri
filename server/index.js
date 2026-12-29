const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const rooms = {};

const COSTS = {
  encrypt: 15,
  backdoor: 25,
  overload: 20,
  firewall: 10,
  patch: 15,
  fortify: 20,
  raceOverload: 25
};

const COOLDOWNS_MS = {
  firewall: 3000,
  patch: 3000
};

const RACE_WIN_POINTS = 100;

const ASSAULT_DURATION_SEC = 90;

function createAssaultState() {
  return {
    coreName: "core-main.gov",
    infection: 0,
    firewall: 20,
    probed: false,
    encrypted: false,
    timeLeft: ASSAULT_DURATION_SEC
  };
}

function sendAssaultHelp(socket, role) {
  const lines = [
    `=== COMANDOS ASALTO Y DEFENSA [${role === "red" ? "RED TEAM" : "BLUE TEAM"}] ===`,
    "  status   - Muestra estado del núcleo y tiempo restante."
  ];
  if (role === "red") {
    lines.push(
      "  probe    - Localiza vector de ataque en el núcleo (0 CR).",
      "  exploit  - Daña el núcleo (+15 CR; requiere 'probe').",
      "  decrypt  - Rompe el cifrado de Blue Team (0 CR).",
      "  ddos     - Paraliza a Blue Team por 4s (25 CR)."
    );
  } else {
    lines.push(
      "  patch    - Repara el núcleo -15% infección (15 CR, 3s cd).",
      "  encrypt  - Activa cifrado protector en el núcleo (20 CR).",
      "  rotate   - Rota puerto; obliga a Red a usar 'probe' (15 CR).",
      "  firewall - +10 defensa del núcleo (15 CR, 3s cd)."
    );
  }
  lines.push("  rematch  - Pide revancha (invierte roles).");
  lines.forEach((text) => socket.emit("game_log", { text, type: "sys" }));
}

function startAssaultTicker(code) {
  const room = rooms[code];
  if (!room || room.mode !== "assault-defense") return;
  stopRoomTicker(room);

  let tickCount = 0;
  room.ticker = setInterval(() => {
    const r = rooms[code];
    if (!r || r.status !== "playing" || !r.assault) {
      stopRoomTicker(r);
      return;
    }

    r.assault.timeLeft = Math.max(0, r.assault.timeLeft - 1);
    tickCount++;

    // Cada 4s ambos equipos ganan +8 CR
    if (tickCount % 4 === 0) {
      r.players.forEach((p) => (p.credits += 8));
    }

    if (r.assault.timeLeft <= 0) {
      const defender = r.players.find((p) => p.role === "blue");
      r.status = "finished";
      r.winner = defender ? defender.id : null;
      stopRoomTicker(r);
      io.to(code).emit("game_over", {
        winnerId: defender?.id,
        winnerName: defender?.name || "Blue Team",
        reason: "timeout"
      });
    }

    emitRoomState(code);
    

  }, 1000);
}

function handleAssaultCommand(room, socket, me, foe, command) {
  const code = room.code;
  const a = room.assault;
  const now = Date.now();

  if (command === "help") {
    sendAssaultHelp(socket, me.role);
    return;
  }

  if (command === "status") {
    socket.emit("game_log", {
      text: `[${a.coreName}] Infección: ${a.infection}% | FW: ${a.firewall} | Cifrado: ${a.encrypted ? "SÍ" : "NO"} | Tiempo: ${a.timeLeft}s`,
      type: "sys"
    });
    return;
  }

  if (now < me.stunnedUntil) {
    const secs = Math.ceil((me.stunnedUntil - now) / 1000);
    socket.emit("game_log", { text: `Sistema bajo DDoS (${secs}s restantes).`, type: "warn" });
    return;
  }

  // ---- RED TEAM (Atacante) ----
  if (me.role === "red") {
    switch (command) {
      case "probe":
        a.probed = true;
        socket.emit("game_log", { text: `Vector abierto en ${a.coreName}. Usa 'exploit'.`, type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] Red Team escaneó ${a.coreName}.`, type: "warn" });
        break;

      case "exploit": {
        if (!a.probed) {
          socket.emit("game_log", { text: "Necesitas usar 'probe' primero.", type: "err" });
          return;
        }
        if (a.encrypted) {
          socket.emit("game_log", { text: "Núcleo cifrado por Blue Team. Usa 'decrypt'.", type: "err" });
          return;
        }
        const dmg = Math.max(8, 22 - Math.floor(a.firewall / 10) * 2);
        a.infection = Math.min(100, a.infection + dmg);
        me.credits += 15;
        socket.emit("game_log", { text: `Exploit ejecutado (+${dmg}%). Núcleo: ${a.infection}% (+15 CR).`, type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ATAQUE] Núcleo dañado (+${dmg}%). Infección: ${a.infection}%.`, type: "err" });

        if (a.infection >= 100) {
          room.status = "finished";
          room.winner = me.id;
          stopRoomTicker(room);
          io.to(code).emit("game_over", { winnerId: me.id, winnerName: me.name, reason: "breach" });
        }
        break;
      }

      case "decrypt":
        if (!a.encrypted) {
          socket.emit("game_log", { text: "El núcleo no está cifrado.", type: "warn" });
          return;
        }
        a.encrypted = false;
        socket.emit("game_log", { text: "Cifrado del núcleo roto.", type: "ok" });
        io.to(foe.id).emit("game_log", { text: "[ALERTA] Red Team rompió el cifrado del núcleo.", type: "err" });
        break;

      case "ddos":
        if (me.credits < 25) {
          socket.emit("game_log", { text: "Necesitas 25 CR para 'ddos'.", type: "err" });
          return;
        }
        me.credits -= 25;
        foe.stunnedUntil = now + 4000;
        socket.emit("game_log", { text: "DDoS lanzado: Blue Team bloqueado por 4s.", type: "warn" });
        io.to(foe.id).emit("game_log", { text: "[ALERTA] ¡Ataque DDoS! Defensas bloqueadas 4s.", type: "err" });
        break;

      default:
        socket.emit("game_log", { text: `Comando inválido para Red Team: '${command}'. Usa 'help'.`, type: "err" });
        return;
    }
    emitRoomState(code);
    return;
  }

  // ---- BLUE TEAM (Defensor) ----
  switch (command) {
    case "patch":
      if (now < me.cooldowns.patch) {
        const secs = Math.ceil((me.cooldowns.patch - now) / 1000);
        socket.emit("game_log", { text: `'patch' en enfriamiento (${secs}s).`, type: "warn" });
        return;
      }
      if (me.credits < 15) {
        socket.emit("game_log", { text: "Necesitas 15 CR para 'patch'.", type: "err" });
        return;
      }
      me.credits -= 15;
      a.infection = Math.max(0, a.infection - 15);
      me.cooldowns.patch = now + 3000;
      socket.emit("game_log", { text: `Núcleo parcheado (-15%). Infección: ${a.infection}%.`, type: "ok" });
      io.to(foe.id).emit("game_log", { text: `[INFO] Blue Team reparó el núcleo (${a.infection}%).`, type: "warn" });
      break;

    case "encrypt":
      if (a.encrypted) {
        socket.emit("game_log", { text: "El núcleo ya está cifrado.", type: "warn" });
        return;
      }
      if (me.credits < 20) {
        socket.emit("game_log", { text: "Necesitas 20 CR para 'encrypt'.", type: "err" });
        return;
      }
      me.credits -= 20;
      a.encrypted = true;
      socket.emit("game_log", { text: "Cifrado defensivo activado en el núcleo.", type: "ok" });
      io.to(foe.id).emit("game_log", { text: "[INFO] Blue Team cifró el núcleo. Usa 'decrypt'.", type: "warn" });
      break;

    case "rotate":
      if (me.credits < 15) {
        socket.emit("game_log", { text: "Necesitas 15 CR para 'rotate'.", type: "err" });
        return;
      }
      me.credits -= 15;
      a.probed = false;
      socket.emit("game_log", { text: "Puerto rotado. Red Team deberá usar 'probe' de nuevo.", type: "ok" });
      io.to(foe.id).emit("game_log", { text: "[ALERTA] Blue Team rotó el puerto. Ejecuta 'probe'.", type: "warn" });
      break;

    case "firewall":
      if (now < me.cooldowns.firewall) {
        const secs = Math.ceil((me.cooldowns.firewall - now) / 1000);
        socket.emit("game_log", { text: `'firewall' en enfriamiento (${secs}s).`, type: "warn" });
        return;
      }
      if (me.credits < 15) {
        socket.emit("game_log", { text: "Necesitas 15 CR para 'firewall'.", type: "err" });
        return;
      }
      me.credits -= 15;
      a.firewall += 10;
      me.cooldowns.firewall = now + 3000;
      socket.emit("game_log", { text: `Firewall del núcleo reforzado (${a.firewall}).`, type: "ok" });
      break;

    default:
      socket.emit("game_log", { text: `Comando inválido para Blue Team: '${command}'. Usa 'help'.`, type: "err" });
      return;
  }
  emitRoomState(code);
}

function createRaceNodes() {
  return [
    { id: "alfa", name: "nodo-alfa", ownerId: null, ownerName: null, progress: 0, contestingId: null, fortified: false },
    { id: "beta", name: "nodo-beta", ownerId: null, ownerName: null, progress: 0, contestingId: null, fortified: false },
    { id: "gamma", name: "nodo-gamma", ownerId: null, ownerName: null, progress: 0, contestingId: null, fortified: false },
    { id: "delta", name: "nodo-delta", ownerId: null, ownerName: null, progress: 0, contestingId: null, fortified: false },
    { id: "omega", name: "nodo-omega", ownerId: null, ownerName: null, progress: 0, contestingId: null, fortified: false }
  ];
}

function createPlayerState(id, name) {
  return {
    id,
    name: name || "Hacker",
    hp: 100,
    firewall: 20,
    credits: 50,
    virusPower: 25,
    infection: 0,
    encrypted: false,
    backdoor: false,
    stunnedUntil: 0,
    scannedOpponent: false,
    probedOpponent: false,
    rematchReady: false,
    points: 0,
    nodesOwned: 0,
    cooldowns: { firewall: 0, patch: 0 }
  };
}

function generateRoomCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

function stopRoomTicker(room) {
  if (room && room.ticker) {
    clearInterval(room.ticker);
    room.ticker = null;
  }
}

function startRaceTicker(code) {
  const room = rooms[code];
  if (!room || room.mode !== "network-race") return;
  stopRoomTicker(room);

  room.ticker = setInterval(() => {
    const r = rooms[code];
    if (!r || r.status !== "playing") {
      stopRoomTicker(r);
      return;
    }

    r.players.forEach((p) => {
      const owned = r.nodes.filter((n) => n.ownerId === p.id).length;
      p.nodesOwned = owned;
      if (owned > 0) {
        p.credits += owned * 5;
        p.points = Math.min(RACE_WIN_POINTS, p.points + owned * 5);
      }
    });

    const winner = r.players.find((p) => p.points >= RACE_WIN_POINTS);
    if (winner) {
      r.status = "finished";
      r.winner = winner.id;
      stopRoomTicker(r);
      io.to(code).emit("game_over", {
        winnerId: winner.id,
        winnerName: winner.name,
        reason: "points"
      });
    }

    emitRoomState(code);
  }, 3000);
}

function emitRoomState(code) {
  const room = rooms[code];
  if (!room) return;
  io.to(code).emit("room_update", {
    code: room.code,
    mode: room.mode,
    status: room.status,
    players: room.players,
    nodes: room.nodes || [],
    assault: room.assault || null,
    winner: room.winner,
    winPoints: RACE_WIN_POINTS,
    serverTime: Date.now()
  });
}

function sendDuelHelp(socket) {
  const lines = [
    "=== COMANDOS DUELO 1v1 ===",
    "  scan       - Localiza al rival (0 CR).",
    "  probe      - Busca puerto vulnerable (0 CR).",
    "  infect     - Infecta al rival y gana +15 CR.",
    `  encrypt    - Activa cifrado defensivo (${COSTS.encrypt} CR).`,
    "  decrypt    - Rompe el cifrado del rival (0 CR).",
    `  backdoor   - Instala backdoor x2 daño (${COSTS.backdoor} CR).`,
    "  clean_bd   - Elimina una backdoor activa (0 CR).",
    `  overload   - Aturde al rival por 5s (${COSTS.overload} CR).`,
    `  firewall   - +10 defensa (${COSTS.firewall} CR, 3s cooldown).`,
    `  patch      - -15% infección (${COSTS.patch} CR, 3s cooldown).`,
    "  rematch    - Pide revancha al terminar la partida."
  ];
  lines.forEach((text) => socket.emit("game_log", { text, type: "sys" }));
}

function sendRaceHelp(socket) {
  const lines = [
    "=== COMANDOS CARRERA DE RED ===",
    "  nodes           - Muestra el estado de los 5 nodos.",
    "  capture <nodo>  - Captura o disputa un nodo (alfa, beta, gamma, delta, omega).",
    `  fortify <nodo>  - Refuerza un nodo propio con escudo (${COSTS.fortify} CR).`,
    `  overload        - Aturde al rival por 4s (${COSTS.raceOverload} CR).`,
    "  rematch         - Pide revancha al terminar la carrera.",
    `Meta: llega a ${RACE_WIN_POINTS} PTS (+5 CR y +5 PTS cada 3s por nodo propio).`
  ];
  lines.forEach((text) => socket.emit("game_log", { text, type: "sys" }));
}

function handleRaceCommand(room, socket, me, foe, command, args) {
  const code = room.code;
  const now = Date.now();

  if (command === "help") {
    sendRaceHelp(socket);
    return true;
  }

  if (command === "nodes") {
    socket.emit("game_log", { text: "=== ESTADO DE LA RED ===", type: "ok" });
    room.nodes.forEach((n) => {
      const owner = n.ownerName ? n.ownerName : "NEUTRAL";
      const shield = n.fortified ? " [ESCUDO]" : "";
      socket.emit("game_log", {
        text: `  ${n.id.padEnd(6)} | ${owner.padEnd(10)} | ${n.progress}%${shield}`,
        type: n.ownerId === me.id ? "ok" : n.ownerId ? "err" : "sys"
      });
    });
    return true;
  }

  if (now < me.stunnedUntil) {
    const secs = Math.ceil((me.stunnedUntil - now) / 1000);
    socket.emit("game_log", { text: `Estás sobrecargado (${secs}s restantes).`, type: "warn" });
    return true;
  }

  if (command === "capture" || command === "claim") {
    const targetId = (args[0] || "").toLowerCase();
    const node = room.nodes.find((n) => n.id === targetId || n.name === targetId);
    if (!node) {
      socket.emit("game_log", { text: "Uso: capture <alfa|beta|gamma|delta|omega>", type: "err" });
      return true;
    }
    if (node.ownerId === me.id && node.progress >= 100) {
      socket.emit("game_log", { text: `Ya controlas ${node.name} al 100%.`, type: "warn" });
      return true;
    }

    // Si pertenece al rival, primero rompe escudo o reduce control
    if (node.ownerId && node.ownerId !== me.id) {
      if (node.fortified) {
        node.fortified = false;
        socket.emit("game_log", { text: `Rompiste el escudo de ${node.name}. Vuelve a usar 'capture ${node.id}'.`, type: "warn" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] ${me.name} rompió el escudo de ${node.name}.`, type: "err" });
        emitRoomState(code);
        return true;
      }
      node.progress = Math.max(0, node.progress - 35);
      if (node.progress === 0) {
        node.ownerId = null;
        node.ownerName = null;
        node.contestingId = null;
        io.to(code).emit("game_log", { text: `${node.name} volvió a ser NEUTRAL.`, type: "warn" });
      } else {
        socket.emit("game_log", { text: `Saboteando ${node.name}. Control rival: ${node.progress}%.`, type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] ${me.name} está disputando ${node.name} (${node.progress}%).`, type: "warn" });
      }
    } else {
      // Neutral o en disputa por otro jugador
      if (node.contestingId && node.contestingId !== me.id) {
        node.progress = Math.max(0, node.progress - 35);
        if (node.progress === 0) node.contestingId = me.id;
      } else {
        node.contestingId = me.id;
        node.progress = Math.min(100, node.progress + 35);
      }

      if (node.progress >= 100) {
        node.ownerId = me.id;
        node.ownerName = me.name;
        me.credits += 10;
        io.to(code).emit("game_log", { text: `[CAPTURA] ${me.name} tomó control de ${node.name} (+10 CR).`, type: "ok" });
      } else {
        socket.emit("game_log", { text: `Capturando ${node.name}: ${node.progress}%.`, type: "ok" });
      }
    }

    room.players.forEach((p) => {
      p.nodesOwned = room.nodes.filter((n) => n.ownerId === p.id).length;
    });
    emitRoomState(code);
    return true;
  }

  if (command === "fortify") {
    const targetId = (args[0] || "").toLowerCase();
    const node = room.nodes.find((n) => n.id === targetId || n.name === targetId);
    if (!node || node.ownerId !== me.id) {
      socket.emit("game_log", { text: "Solo puedes fortificar un nodo que ya controles.", type: "err" });
      return true;
    }
    if (node.fortified) {
      socket.emit("game_log", { text: `${node.name} ya tiene un escudo activo.`, type: "warn" });
      return true;
    }
    if (me.credits < COSTS.fortify) {
      socket.emit("game_log", { text: `Necesitas ${COSTS.fortify} CR para 'fortify'.`, type: "err" });
      return true;
    }
    me.credits -= COSTS.fortify;
    node.fortified = true;
    socket.emit("game_log", { text: `Escudo instalado en ${node.name}.`, type: "ok" });
    io.to(foe.id).emit("game_log", { text: `[INFO] ${me.name} fortificó ${node.name}.`, type: "warn" });
    emitRoomState(code);
    return true;
  }

  if (command === "overload") {
    if (me.credits < COSTS.raceOverload) {
      socket.emit("game_log", { text: `Necesitas ${COSTS.raceOverload} CR para 'overload'.`, type: "err" });
      return true;
    }
    me.credits -= COSTS.raceOverload;
    foe.stunnedUntil = now + 4000;
    socket.emit("game_log", { text: `Rival sobrecargado por 4 segundos.`, type: "warn" });
    io.to(foe.id).emit("game_log", { text: "[ALERTA] ¡Sobrecarga recibida! Bloqueado por 4s.", type: "err" });
    emitRoomState(code);
    return true;
  }

  socket.emit("game_log", { text: `Comando no válido: '${command}'. Escribe 'help'.`, type: "err" });
  return true;
}

io.on("connection", (socket) => {
  console.log(`[+] Cliente conectado: ${socket.id}`);

  socket.on("create_room", ({ name, mode }) => {
    const code = generateRoomCode();
    const validModes = ["duel", "network-race", "assault-defense"];
    const safeMode = validModes.includes(mode) ? mode : "duel";
    rooms[code] = {
      assault: safeMode === "assault-defense" ? createAssaultState() : null,  
      code,
      mode: safeMode,
      status: "waiting",
      players: [createPlayerState(socket.id, name)],
      nodes: safeMode === "network-race" ? createRaceNodes() : [],
      winner: null,
      ticker: null
    };
    socket.join(code);
    socket.data.roomCode = code;
    socket.emit("room_created", { code, mode: safeMode });
    emitRoomState(code);
    console.log(`[SALA] ${code} creada (${safeMode}) por ${socket.id}`);
  });

  socket.on("join_room", ({ code, name }) => {
    const roomCode = (code || "").trim().toUpperCase();
    const room = rooms[roomCode];

    if (!room) {
      socket.emit("game_log", { text: `Sala '${roomCode}' no encontrada.`, type: "err" });
      return;
    }
    if (room.players.length >= 2) {
      socket.emit("game_log", { text: `La sala '${roomCode}' ya está llena.`, type: "err" });
      return;
    }

    room.players.push(createPlayerState(socket.id, name));
    room.status = "playing";
    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    io.to(roomCode).emit("game_start", { code: roomCode, mode: room.mode });

    if (room.mode === "assault-defense") {
      room.players[0].role = "red";
      room.players[1].role = "blue";
      io.to(room.players[0].id).emit("game_log", {
        text: "¡ASALTO INICIADO! Eres RED TEAM (Atacante). Rompe core-main.gov antes de que acabe el tiempo. Usa 'help'.",
        type: "ok"
      });
      io.to(room.players[1].id).emit("game_log", {
        text: "¡DEFENSA INICIADA! Eres BLUE TEAM (Defensor). Protege core-main.gov por 90s. Usa 'help'.",
        type: "ok"
      });
      startAssaultTicker(roomCode);
    } else if (room.mode === "network-race") {
      io.to(roomCode).emit("game_log", {
        text: `¡Carrera de Red iniciada! Captura nodos para llegar a ${RACE_WIN_POINTS} PTS. Usa 'help' o 'capture alfa'.`,
        type: "ok"
      });
      startRaceTicker(roomCode);
    } else {
      io.to(roomCode).emit("game_log", {
        text: "¡Duelo 1v1 iniciado! Gana el primero en infectar al rival al 100%. Escribe 'help' para ver comandos.",
        type: "ok"
      });
    }
    emitRoomState(roomCode);
  });

  socket.on("player_command", ({ cmd }) => {
    const code = socket.data.roomCode;
    const room = rooms[code];
    if (!room) return;

    const me = room.players.find((p) => p.id === socket.id);
    const foe = room.players.find((p) => p.id !== socket.id);
    if (!me) return;

    const parts = (cmd || "").trim().split(/\s+/);
    const command = (parts[0] || "").toLowerCase();
    const args = parts.slice(1);

    if (command === "help") {
        if (room.mode === "network-race") sendRaceHelp(socket);
        else if (room.mode === "assault-defense") sendAssaultHelp(socket, me.role);
        else sendDuelHelp(socket);
        return;
    }

    if (command === "rematch") {
      if (room.status !== "finished") {
        socket.emit("game_log", { text: "Solo puedes pedir revancha cuando termine la partida.", type: "warn" });
        return;
      }
      if (!foe) {
        socket.emit("game_log", { text: "El rival ya abandonó la sala.", type: "err" });
        return;
      }

      
      

      me.rematchReady = true;
      if (foe.rematchReady) {
        room.players = [
          createPlayerState(me.id, me.name),
          createPlayerState(foe.id, foe.name)
        ];
        room.status = "playing";
        room.winner = null;
        if (room.mode === "assault-defense") {
        const prevMeRole = me.role;
        const p1 = createPlayerState(me.id, me.name);
        const p2 = createPlayerState(foe.id, foe.name);
        p1.role = prevMeRole === "red" ? "blue" : "red";
        p2.role = p1.role === "red" ? "blue" : "red";
        room.players = [p1, p2];
        room.assault = createAssaultState();
        io.to(code).emit("game_start", { code, mode: room.mode });
        io.to(code).emit("game_log", { text: "¡Revancha iniciada! Roles invertidos.", type: "ok" });
        startAssaultTicker(code);

        
        } else if (room.mode === "network-race") {
            room.nodes = createRaceNodes();
            io.to(code).emit("game_start", { code, mode: room.mode });
            io.to(code).emit("game_log", { text: "¡Revancha de Carrera de Red iniciada!", type: "ok" });
            startRaceTicker(code);
        }
        
        else {
          io.to(code).emit("game_start", { code, mode: room.mode });
          io.to(code).emit("game_log", { text: "¡Revancha iniciada! Sistemas reiniciados.", type: "ok" });
        }
        emitRoomState(code);
      } else {
        socket.emit("game_log", { text: "Revancha solicitada. Esperando confirmación del rival...", type: "warn" });
        io.to(foe.id).emit("game_log", { text: `${me.name} quiere revancha. Escribe 'rematch' para aceptar.`, type: "warn" });
      }
      return;
    }

    if (room.status !== "playing" || !foe) {
      socket.emit("game_log", { text: "La partida terminó. Escribe 'rematch' o vuelve al menú.", type: "warn" });
      return;
    }
    if (room.mode === "assault-defense") {
      handleAssaultCommand(room, socket, me, foe, command);
      return;
    }
    if (room.mode === "network-race") {
      handleRaceCommand(room, socket, me, foe, command, args);
      return;
    }

    // Lógica existente de Duelo 1v1
    const now = Date.now();
    if (now < me.stunnedUntil) {
      const secs = Math.ceil((me.stunnedUntil - now) / 1000);
      socket.emit("game_log", { text: `Estás sobrecargado (${secs}s restantes).`, type: "warn" });
      return;
    }

    switch (command) {
      case "scan":
        me.scannedOpponent = true;
        socket.emit("game_log", { text: `Objetivo rival localizado: ${foe.name}.`, type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] ${me.name} te ha escaneado.`, type: "warn" });
        break;

      case "probe":
        if (!me.scannedOpponent) {
          socket.emit("game_log", { text: "Primero usa 'scan'.", type: "err" });
          return;
        }
        me.probedOpponent = true;
        socket.emit("game_log", { text: `Puerto vulnerable detectado en ${foe.name}.`, type: "ok" });
        break;

      case "infect": {
        if (!me.probedOpponent) {
          socket.emit("game_log", { text: "Primero usa 'scan' y 'probe'.", type: "err" });
          return;
        }
        if (foe.encrypted) {
          socket.emit("game_log", { text: "El rival tiene cifrado activo. Usa 'decrypt'.", type: "err" });
          return;
        }
        const rawPower = foe.backdoor ? me.virusPower * 2 : me.virusPower;
        const defense = Math.floor(foe.firewall / 10) * 2;
        const power = Math.max(8, rawPower - defense);

        foe.infection = Math.min(100, foe.infection + power);
        me.credits += 15;

        socket.emit("game_log", { text: `Infección lanzada (+${power}%). Rival: ${foe.infection}% (+15 CR).`, type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ATAQUE] ${me.name} te infectó (+${power}%). Total: ${foe.infection}%.`, type: "err" });

        if (foe.infection >= 100) {
          room.status = "finished";
          room.winner = me.id;
          io.to(code).emit("game_over", { winnerId: me.id, winnerName: me.name, reason: "infection" });
        }
        break;
      }

      case "encrypt":
        if (me.encrypted) {
          socket.emit("game_log", { text: "Ya tienes un cifrado defensivo activo.", type: "warn" });
          return;
        }
        if (me.credits < COSTS.encrypt) {
          socket.emit("game_log", { text: `Necesitas ${COSTS.encrypt} CR para 'encrypt'.`, type: "err" });
          return;
        }
        me.credits -= COSTS.encrypt;
        me.encrypted = true;
        socket.emit("game_log", { text: "Cifrado defensivo activado en tu sistema.", type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[INFO] ${me.name} activó un cifrado defensivo.`, type: "warn" });
        break;

      case "decrypt":
        if (!foe.encrypted) {
          socket.emit("game_log", { text: "El rival no está cifrado.", type: "warn" });
          return;
        }
        foe.encrypted = false;
        socket.emit("game_log", { text: "Cifrado rival roto. Ya puedes atacar con 'infect'.", type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] ${me.name} rompió tu cifrado.`, type: "err" });
        break;

      case "backdoor":
        if (!me.probedOpponent || foe.encrypted) {
          socket.emit("game_log", { text: "Necesitas 'probe' y que el rival no esté cifrado.", type: "err" });
          return;
        }
        if (foe.backdoor) {
          socket.emit("game_log", { text: "El rival ya tiene una backdoor activa.", type: "warn" });
          return;
        }
        if (me.credits < COSTS.backdoor) {
          socket.emit("game_log", { text: `Necesitas ${COSTS.backdoor} CR para 'backdoor'.`, type: "err" });
          return;
        }
        me.credits -= COSTS.backdoor;
        foe.backdoor = true;
        socket.emit("game_log", { text: "Backdoor instalada en el rival (x2 daño).", type: "ok" });
        io.to(foe.id).emit("game_log", { text: `[ALERTA] ¡Detectada backdoor! Usa 'clean_bd'.`, type: "err" });
        break;

      case "clean_bd":
        if (!me.backdoor) {
          socket.emit("game_log", { text: "No tienes ninguna backdoor activa.", type: "sys" });
          return;
        }
        me.backdoor = false;
        socket.emit("game_log", { text: "Backdoor eliminada de tu sistema.", type: "ok" });
        break;

      case "overload":
        if (me.credits < COSTS.overload) {
          socket.emit("game_log", { text: `Necesitas ${COSTS.overload} CR para 'overload'.`, type: "err" });
          return;
        }
        me.credits -= COSTS.overload;
        foe.stunnedUntil = now + 5000;
        socket.emit("game_log", { text: "Rival sobrecargado por 5 segundos.", type: "warn" });
        io.to(foe.id).emit("game_log", { text: "[ALERTA] ¡Sobrecarga recibida! Bloqueado por 5s.", type: "err" });
        break;

      case "firewall":
        if (now < me.cooldowns.firewall) {
          const secs = Math.ceil((me.cooldowns.firewall - now) / 1000);
          socket.emit("game_log", { text: `'firewall' en enfriamiento (${secs}s).`, type: "warn" });
          return;
        }
        if (me.credits < COSTS.firewall) {
          socket.emit("game_log", { text: `Necesitas ${COSTS.firewall} CR para 'firewall'.`, type: "err" });
          return;
        }
        me.credits -= COSTS.firewall;
        me.firewall += 10;
        me.cooldowns.firewall = now + COOLDOWNS_MS.firewall;
        socket.emit("game_log", { text: `Firewall reforzado (+10). Defensa: ${me.firewall}.`, type: "ok" });
        break;

      case "patch":
        if (now < me.cooldowns.patch) {
          const secs = Math.ceil((me.cooldowns.patch - now) / 1000);
          socket.emit("game_log", { text: `'patch' en enfriamiento (${secs}s).`, type: "warn" });
          return;
        }
        if (me.credits < COSTS.patch) {
          socket.emit("game_log", { text: `Necesitas ${COSTS.patch} CR para 'patch'.`, type: "err" });
          return;
        }
        me.credits -= COSTS.patch;
        me.infection = Math.max(0, me.infection - 15);
        me.cooldowns.patch = now + COOLDOWNS_MS.patch;
        socket.emit("game_log", { text: `Parche aplicado (-15% infección). Actual: ${me.infection}%.`, type: "ok" });
        break;

      default:
        socket.emit("game_log", { text: `Comando PvP no válido: '${command}'. Escribe 'help'.`, type: "err" });
        return;
    }

    emitRoomState(code);
  });

  socket.on("disconnect", () => {
    const code = socket.data.roomCode;
    const room = rooms[code];
    if (room) {
      stopRoomTicker(room);
      const survivor = room.players.find((p) => p.id !== socket.id);
      if (room.status === "playing" && survivor) {
        room.status = "finished";
        room.winner = survivor.id;
        room.players = [survivor];
        io.to(survivor.id).emit("game_log", {
          text: "El rival abandonó la sala. ¡Ganas por abandono!",
          type: "ok"
        });
        io.to(survivor.id).emit("game_over", {
          winnerId: survivor.id,
          winnerName: survivor.name,
          reason: "disconnect"
        });
        emitRoomState(code);
      } else {
        delete rooms[code];
      }
    }
    console.log(`[-] Cliente desconectado: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`NETBREACH PvP Server corriendo en el puerto ${PORT}`);
});