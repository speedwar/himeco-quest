// ─── Idle Hero Game Constants ────────────────────────────────────────────────

// ─── Canvas ─────────────────────────────────────────────────────────────────
// Fullscreen — no fixed size. Canvas resizes to window dimensions.

// ─── Character Sizes (pixel hitbox) ─────────────────────────────────────────
// Reduced slightly to better match the actual rendered sprite sizes after scaling.
// This makes movement and combat feel tighter and more accurate.
export const HERO_SIZE = { width: 40, height: 56 };
export const MONSTER_SIZE = { width: 48, height: 64 };

// ─── Hero Base Stats ────────────────────────────────────────────────────────
export const HERO_BASE = {
  name: 'Rosa',
  hp: 100,
  attack: 12,
  defence: 4,
  critChance: 0.1,
  critMultiplier: 1.8,
};

// ─── Level Scaling ──────────────────────────────────────────────────────────
export const EXP_TABLE = [
  50, 120, 220, 360, 550, 800, 1120, 1520, 2020, 2640,
  3400, 4320, 5420, 6720, 8250, 10040, 12120, 14530, 17300, 20470,
  24080, 28180, 32820, 38060, 43960, 50580, 57990, 66260, 75460, 85670,
  96497, 108432, 122223, 137527, 154357, 173424, 194812, 218722, 245590, 277082,
  312177, 350822, 396371, 444436, 502013, 564122, 637230, 715428, 804251, 902437,
];

export const LEVEL_SCALING = {
  hpPerLevel: 18,
  attackPerLevel: 3,
  defencePerLevel: 1.5,
  critPerLevel: 0.005,
};

// ─── Monster Scaling ────────────────────────────────────────────────────────
export const MONSTER_BASE = {
  hp: 20,
  attack: 3,
  attackSpeed: 2500, // ms between attacks
};

export const MONSTER_SCALING = {
  hpPerWave: 5,          // slightly gentler base ramp
  hpMultiplier: 1.048,   // less explosive late game
  attackPerWave: 0.9,
  attackMultiplier: 1.018,
};

// ─── Rewards ────────────────────────────────────────────────────────────────
export const REWARDS = {
  baseExp: 16,
  expPerWave: 6,     // slightly better leveling pace
  baseGold: 10,
  goldPerWave: 4,    // better economy for gear & shop
};

// ─── Combat Timing & Ranges (pixels) ────────────────────────────────────────
export const COMBAT = {
  heroAttackSpeed: 1200,    // ms between normal attacks
  heroAttackRange: 180,     // pixels — sword reach (scaled sprites)
  whirlwindCooldown: 8000,  // ms cooldown
  whirlwindRange: 220,      // pixels — AoE reach
  whirlwindDuration: 600,   // ms animation
  whirlwindMultiplier: 2.5, // damage multiplier
  monsterAttackRange: 160,  // pixels — monster club reach
  healDelay: 800,           // ms before healing between fights
  healPercent: 0.35,        // slightly better sustain between waves
  respawnDelay: 1200,       // ms before next monster spawns
};

// ─── Movement (pixels per second) ───────────────────────────────────────────
export const MOVEMENT = {
  roamSpeed: 90,            // pixels/sec while roaming
  chaseSpeed: 245,          // pixels/sec while chasing / running
  monsterRoamSpeed: 60,     // pixels/sec monster roam
  monsterEnterSpeed: 250,   // pixels/sec when entering from off-screen (fast)
};

// ─── Separation / Collision ─────────────────────────────────────────────────
export const SEPARATION = {
  minGap: 14,               // reduced for tighter but still comfortable spacing
  pushStrength: 380,
};

// ─── Roaming AI ─────────────────────────────────────────────────────────────
export const ROAM = {
  directionChangeMin: 800,
  directionChangeMax: 2000,
  pauseChance: 0.2,
  pauseDuration: 500,
  margin: 60,               // pixels from screen edge
};

// ─── Visual ─────────────────────────────────────────────────────────────────
export const VISUAL = {
  groundHeight: 0.15,       // bottom 15% is the floor area
  shakeIntensity: 6,
  shakeDuration: 200,
  damageNumberDuration: 1200,
};

// ─── Speed Settings ─────────────────────────────────────────────────────────
export const SPEED_OPTIONS = [1, 2];
