// EMBER CHAIN — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, kindleY: 668 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const LIVES = 3;

export const SHIP = {
  width: 64,
  height: 26,
  y: 636,
  speed: 640,
  fireCooldown: 0.2,
  invulnerable: 1.5,
};

export const SPARK = {
  width: 6,
  height: 18,
  speed: 660,
};

/** One ember colour: its name, glow colour and the colour its chain pays in. */
export const EMBER_COLORS = [
  { name: 'cinder', fill: '#ff5a4e', glow: '#ff8a7a' },
  { name: 'amber', fill: '#ffb020', glow: '#ffd27a' },
  { name: 'frost', fill: '#37e0ff', glow: '#8ef1ff' },
  { name: 'violet', fill: '#b678ff', glow: '#d3a9ff' },
];

export const EMBER = {
  radius: 15,
  /** Pixels per second an ember falls on wave 1, plus this much per wave after it. */
  baseFall: 34,
  fallPerWave: 4.5,
  maxFall: 96,
  /** Same-colour embers this close to a bursting ember catch fire too. */
  chainRadius: 92,
  /** Seconds a lit ember burns before it bursts. */
  fuse: 0.22,
  /** Seconds between fuse hops while a chain runs. */
  hopFuse: 0.1,
  /** Points for the nth ember of one chain: 10, 20, 30, ... */
  chainPay: 10,
};

export const WAVE = {
  /** Clusters of embers a wave spawns: this many, plus one per wave after the first. */
  baseClusters: 5,
  clustersPerWave: 1,
  maxClusters: 12,
  /** Embers in one cluster. */
  clusterMin: 3,
  clusterMax: 6,
  /** Seconds between cluster spawns on wave 1; shrinks per wave, never below the floor. */
  spawnInterval: 1.7,
  spawnPerWave: 0.08,
  minSpawnInterval: 0.85,
  /** Waves up to this one add a new ember colour; wave 1 uses two colours. */
  colorsAtWave: [2, 3, 4],
};

/** A chain of this many embers or more drops a power-up where it ended. */
export const POWERUP_CHAIN = 5;

export const POWERUP = {
  radius: 16,
  fall: 95,
  slowSeconds: 6,
  slowFactor: 0.45,
};

export const PALETTE = {
  backdrop: '#0b0b16',
  sky: '#12122a',
  horizon: '#1d1440',
  kindle: '#ff7847',
  panel: '#17172e',
  panelEdge: '#3a3a6e',
  text: '#f2f0ff',
  muted: '#9a97c4',
  ship: '#ffe9a8',
  shipGlow: '#ff9a3d',
  spark: '#fff3c4',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ember-chain.best';
