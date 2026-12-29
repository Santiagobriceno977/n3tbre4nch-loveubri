export const shopItems = {
  virus: {
    name: "Virus Polimórfico (+10 poder de infección)",
    cost: 40,
    apply(state) {
      state.player.virusPower += 10;
    }
  },
  firewall: {
    name: "Firewall Militar (+20 defensa)",
    cost: 35,
    apply(state) {
      state.player.firewall += 20;
    }
  },
  patchkit: {
    name: "Kit de Reparación Total (100% HP)",
    cost: 30,
    apply(state) {
      state.player.hp = 100;
    }
  }
};

export const state = {
  difficulty: "normal",
  player: {
    hp: 100,
    firewall: 20,
    credits: 50,
    virusPower: 25
  },
  target: {
    name: "nodo-alfa.local",
    scanned: false,
    probed: false,
    encrypted: false,
    backdoor: false,
    infection: 0,
    port: "22 (SSH simulado)"
  },
  mission: 1,
  trace: 0,
  vpnActiveUntil: 0,
  enemyStunnedUntil: 0,
  paused: false,
  pausedAt: 0,
  muted: false,
  gameOver: false,
  victory: false,
  history: [],
  historyIndex: -1
};