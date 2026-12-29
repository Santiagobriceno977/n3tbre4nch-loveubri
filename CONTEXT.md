# NETBREACH // Contexto de Arquitectura y Guía para IA

Este documento describe la arquitectura, el estado global, el protocolo en tiempo real y las reglas exactas de **Netbreach** para que cualquier desarrollador o asistente de IA pueda modificar o extender el proyecto sin romper funcionalidades existentes.

---

## 1. Resumen del Proyecto
- **Nombre:** NETBREACH // TERMINAL v1.2
- **Tipo:** Simulador táctico de intrusión y ciberdefensa en navegador con interfaz de terminal.
- **Estado:** Desplegado y funcional en producción.
- **URL Pública (Frontend):** `https://santiagobriceno977.github.io/n3tbre4nch-loveubri/`
- **Servidor PvP (Backend):** `https://netbreach.onrender.com`
- **Stack:**
  - **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules). Sin frameworks ni bundler.
  - **Backend:** Node.js + Express + Socket.io + CORS (estado en memoria).
- **Modos de juego (todos funcionales):**
  1. **Modo Solitario:** Campaña de 5 misiones con IA enemiga, tienda y guardado en `localStorage`.
  2. **Duelo 1v1 (`duel`):** Combate por infección en tiempo real con estados PvP, cooldowns y revancha.
  3. **Carrera de Red (`network-race`):** Control de 5 nodos neutrales con escudo e ingresos pasivos hasta 100 PTS.
  4. **Asalto y Defensa (`assault-defense`):** Red Team (ataca `core-main.gov`) vs Blue Team (defiende por 90s) con inversión de roles en revancha.

---

## 2. Estructura de Archivos

```text
netbreach/
├── index.html          # Pantallas (menú + juego), HUD, terminal y carga de Socket.io
├── css/
│   ├── style.css       # Estilos principales, tarjetas, badges PvP y lobby
│   └── effects.css     # Efectos visuales de terminal
├── js/
│   ├── main.js         # Punto de entrada, listeners de teclado (Enter, Tab, ↑/↓), inicio solitario
│   ├── state.js        # Estado global compartido (solo y multijugador)
│   ├── menu.js         # Navegación del menú, selector de modo PvP, lobby y botón COPIAR código
│   ├── terminal.js     # Render de líneas en terminal, updateHUD(), badges PvP y mapas de red
│   ├── multiplayer.js  # Cliente Socket.io, ticker de stun en HUD y sincronización de state
│   ├── commands.js     # Comandos del modo solitario y puente a PvP
│   ├── missions.js     # Definición de las 5 misiones de la campaña
│   ├── enemyAI.js      # IA enemiga del modo solitario (se detiene al entrar a PvP)
│   ├── storage.js      # Persistencia del modo solitario en localStorage
│   └── audio.js        # Efectos de sonido (sfx.key, sfx.enter, sfx.ok, sfx.alert, etc.)
└── server/
    ├── package.json    # Dependencias y script "start": "node index.js"
    └── index.js        # Servidor Node.js + Socket.io (lógica autoritativa PvP, puerto dinámico)
```

---

## 3. Entorno y Despliegue (Producción)

- **Frontend (GitHub Pages):** `https://santiagobriceno977.github.io/n3tbre4nch-loveubri/`
  - Carga Socket.io desde: `<script src="https://netbreach.onrender.com/socket.io/socket.io.js"></script>` en `index.html`.
  - Conexión del cliente en `js/multiplayer.js`: `socket = io("https://netbreach.onrender.com");`.
  - **Importante:** No dejar referencias a `localhost:3000` ni `127.0.0.1` en el frontend publicado (dispara permisos de acceso a servicios locales en navegadores móviles).
- **Backend (Render - Free Tier):** `https://netbreach.onrender.com`
  - **Root Directory:** `server`
  - **Build Command:** `npm install`
  - **Start Command:** `npm start` (`node index.js`)
  - **Puerto dinámico:** `process.env.PORT || 3000` en `server/index.js`.
  - **CORS:** Abierto actualmente (`origin: "*"`, métodos `GET`, `POST`). Opcional: restringir a `"https://santiagobriceno977.github.io"`.
- **Nota de hosting (Render Free):** El servidor entra en suspensión tras ~15 minutos de inactividad. La primera conexión después de ese tiempo puede tardar entre 30 y 50 segundos en despertar; no es un error de código.

### Cómo ejecutar en local (opcional)
1. **Servidor PvP:**
   ```bash
   cd server
   npm install
   node index.js
   ```
   Corre en `http://localhost:3000`.
2. **Frontend:**
   Abrir `index.html` con **Live Server** (o cualquier servidor estático). Si se prueba contra el servidor local, apuntar temporalmente `index.html` y `js/multiplayer.js` a `http://localhost:3000` y revertir antes de hacer push a `main`.

---

## 4. Estado Global del Frontend (`state`)

- **Común / Solitario:** `mission`, `difficulty`, `paused`, `gameOver`, `victory`, `trace`, `vpnActiveUntil`, `history`, `historyIndex`.
- **`state.player`:** `{ hp, firewall, credits, virusPower }`.
  - En `network-race`, `hp` se mapea a puntos propios (0–100) y `firewall` a nodos controlados.
- **`state.target`:** `{ name, scanned, probed, encrypted, backdoor, infection, port }`.
- **`state.multiplayer`:**
  ```js
  {
    active: false,          // true durante cualquier modo PvP
    mode: "duel",           // "duel" | "network-race" | "assault-defense"
    roomCode: null,         // Código de 4 caracteres en mayúsculas
    me: null,               // Objeto del jugador local enviado por el servidor
    foe: null,              // Objeto del rival enviado por el servidor
    nodes: [],              // Solo en network-race (5 nodos)
    assault: null,          // Solo en assault-defense ({ coreName, infection, firewall, probed, encrypted, timeLeft })
    winPoints: 100,         // Meta de puntos en network-race
    timeOffset: 0           // Diferencia serverTime - Date.now() para countdowns
  }
  ```

---

## 5. Protocolo Socket.io (`server/index.js` ↔ `js/multiplayer.js`)

### Cliente → Servidor
| Evento | Payload | Descripción |
| :--- | :--- | :--- |
| `create_room` | `{ name, mode }` | Crea sala de 4 caracteres (`duel`, `network-race`, `assault-defense`). |
| `join_room` | `{ code, name }` | Une al 2.º jugador, pasa `status` a `"playing"` e inicia tickers si aplica. |
| `player_command` | `{ cmd }` | Envía el comando crudo escrito en la terminal. |

### Servidor → Cliente
| Evento | Payload | Descripción |
| :--- | :--- | :--- |
| `room_created` | `{ code, mode }` | Muestra código de sala y botón `COPIAR` en el lobby. |
| `game_start` | `{ code, mode }` | Oculta el menú, detiene `enemyAI`, limpia terminal e inicia HUD ticker. |
| `game_log` | `{ text, type }` | Imprime línea en terminal (`sys`, `ok`, `warn`, `err`). |
| `room_update` | `{ code, mode, status, players, nodes, assault, winner, winPoints, serverTime }` | Sincroniza estado completo del HUD y mapas. |
| `game_over` | `{ winnerId, winnerName, reason }` | `reason`: `"infection"`, `"disconnect"`, `"points"`, `"timeout"`, `"breach"`. |

---

## 6. Reglas y Comandos por Modo PvP

### 6.1 Duelo 1v1 (`duel`)
- **Meta:** Llevar la infección del rival al 100%.
- **Costos y cooldowns:**
  - `encrypt`: 15 CR | `backdoor`: 25 CR | `overload`: 20 CR (5s stun)
  - `firewall`: 10 CR (3s cooldown, +10 defensa) | `patch`: 15 CR (3s cooldown, -15% infección)
- **Otros comandos:** `scan`, `probe`, `infect` (+15 CR), `decrypt`, `clean_bd`, `help`, `rematch`.
- **Abandono:** Si un jugador se desconecta durante `"playing"`, el otro gana automáticamente (`reason: "disconnect"`).

### 6.2 Carrera de Red (`network-race`)
- **Nodos:** `alfa`, `beta`, `gamma`, `delta`, `omega`.
- **Ticker:** Cada **3 segundos**, cada nodo controlado da **+5 CR** y **+5 PTS**. Meta: **100 PTS**.
- **Comandos:**
  - `nodes` — Lista el estado de los 5 nodos.
  - `capture <nodo>` (alias `claim`) — Suma +35% en neutral o resta -35% al rival (si tiene escudo, primero rompe el escudo). Capturar da +10 CR.
  - `fortify <nodo>` — Instala escudo en nodo propio (20 CR).
  - `overload` — Aturde al rival por 4s (25 CR).
  - `help`, `rematch`.

### 6.3 Asalto y Defensa (`assault-defense`)
- **Roles:** Creador = `red` (Atacante). Quien se une = `blue` (Defensor). En `rematch` se invierten los roles.
- **Núcleo y reloj:** `core-main.gov`, **90 segundos**. Cada **4s** ambos reciben **+8 CR**.
  - `red` gana si `infection >= 100%` (`reason: "breach"`).
  - `blue` gana si `timeLeft <= 0` (`reason: "timeout"`).
- **Comandos Red Team:** `probe`, `exploit` (+15 CR), `decrypt`, `ddos` (25 CR, 4s stun), `status`, `help`, `rematch`.
- **Comandos Blue Team:** `patch` (15 CR, 3s cd, -15% inf), `encrypt` (20 CR), `rotate` (15 CR, obliga a Red a usar `probe`), `firewall` (15 CR, 3s cd, +10 FW), `status`, `help`, `rematch`.

---

## 7. Convenciones y Reglas para Futuras Ediciones
1. **No mezclar lógica de modos:** Mantener `duel`, `network-race` y `assault-defense` separados en `player_command` usando sus funciones dedicadas (`handleRaceCommand`, `handleAssaultCommand`).
2. **Siempre resetear `state.multiplayer`** al volver al modo solitario (`startSoloGame` / `continueSoloGame` en `js/main.js`) para que reaparezcan el **Mapa de Red** de campaña, el botón **PAUSA** y la barra de **Rastreo (`Trace`)**.
3. **Limpiar tickers:** Siempre llamar a `stopRoomTicker(room)` al finalizar o desconectar una sala en `server/index.js`.
4. **Pendientes opcionales:**
   - Restringir CORS en `server/index.js` a `"https://santiagobriceno977.github.io"`.
   - Botón visual de **REVANCHA** al terminar la partida (actualmente se usa el comando `rematch`).
   - Balance fino de costos/daños tras pruebas con usuarios reales.