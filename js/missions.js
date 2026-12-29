export const missions = [
  {
    id: 1,
    title: "MISIÓN 1: RECONOCIMIENTO",
    targetName: "nodo-alfa.local",
    port: "22 (SSH simulado)",
    encrypted: false,
    decryptKey: null,
    files: {
      "readme.txt": "Bienvenido a nodo-alfa.local. Servidor de pruebas interno sin cifrado.",
      "sys.log": "[INFO] Admin desconectado. Puerto 22 abierto para mantenimiento."
    },
    rewardCredits: 40,
    enemyDamage: 6,
    enemyIntervalMs: 7000,
    intro: "Objetivo detectado. Usa 'scan', luego 'probe' y finalmente 'infect'.",
    onComplete: "Nodo Alfa comprometido. Prepárate para el siguiente objetivo."
  },
  {
    id: 2,
    title: "MISIÓN 2: INTRUSIÓN CORPORATIVA",
    targetName: "srv-pagos.corp",
    port: "443 (HTTPS simulado)",
    encrypted: false,
    decryptKey: null,
    files: {
      "nota_it.txt": "Recordatorio: el próximo servidor (vault-09) ya tiene cifrado activo.",
      "accesos.log": "[WARN] 3 intentos fallidos detectados desde red externa."
    },
    rewardCredits: 75,
    enemyDamage: 11,
    enemyIntervalMs: 5500,
    intro: "Servidor protegido. Usa 'firewall', 'patch' o 'overload' para frenar sus ataques.",
    onComplete: "Acceso total a srv-pagos.corp. Visita 'shop' antes de avanzar."
  },
  {
    id: 3,
    title: "MISIÓN 3: ARCHIVO CIFRADO",
    targetName: "vault-09.bank",
    port: "8443 (TLS simulado)",
    encrypted: true,
    decryptKey: "K9-VAULT",
    files: {
      "aviso.txt": "Bóveda protegida. Solo personal con la llave temporal puede descifrar.",
      "clave.txt": "TOKEN_DE_ACCESO: K9-VAULT (no compartir fuera de la red)",
      "audit.log": "[SEC] Cifrado TLS activo. Rastreo automático habilitado."
    },
    rewardCredits: 110,
    enemyDamage: 14,
    enemyIntervalMs: 5000,
    intro: "Servidor cifrado. Tras 'probe', usa 'ls' y 'cat <archivo>' para hallar la clave de 'decrypt <clave>'.",
    onComplete: "Bóveda descifrada y comprometida."
  },
  {
    id: 4,
    title: "MISIÓN 4: NODO FANTASMA",
    targetName: "relay-x.dark",
    port: "9001 (TOR simulado)",
    encrypted: true,
    decryptKey: "GHOST-404",
    files: {
      "trafico.log": "[NET] Paquetes rebotando por 4 proxies externos.",
      "backup_key.cfg": "status=active\nlegacy_pass=ALPHA-12 (expirada)\ndecrypt_key=GHOST-404",
      "manifiesto.txt": "Solo quienes inspeccionan la configuración encuentran la ruta real."
    },
    rewardCredits: 140,
    enemyDamage: 17,
    enemyIntervalMs: 4400,
    intro: "Enemigo muy rápido. Busca la clave con 'ls'/'cat', descifra y usa 'backdoor' + 'overload'.",
    onComplete: "Nodo fantasma neutralizado. Solo queda el núcleo central."
  },
  {
    id: 5,
    title: "MISIÓN 5: NÚCLEO CENTRAL",
    targetName: "core-omega.gov",
    port: "8080 (Proxy simulado)",
    encrypted: true,
    decryptKey: "OMEGA-ZERO",
    files: {
      "readme.txt": "Núcleo central bajo vigilancia máxima.",
      "fake_pass.txt": "key=1234-ADMIN (señuelo de seguridad)",
      "kernel.cfg": "override_enabled=true\nmaster_decrypt_token=OMEGA-ZERO",
      "alerta.log": "[CRIT] Intruso en el perímetro. Iniciando contramedidas."
    },
    rewardCredits: 220,
    enemyDamage: 20,
    enemyIntervalMs: 3800,
    intro: "Objetivo final. Usa 'ls', 'cat', 'decrypt <clave>', 'backdoor', 'vpn' y tus mejoras.",
    onComplete: "¡NÚCLEO COMPROMETIDO! Has dominado toda la red."
  }
];