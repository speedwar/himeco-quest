// ─── Himeco Quest — Main Game Engine ─────────────────────────────────────
import './styles.css';
import {
  HERO_BASE, HERO_SIZE, MONSTER_SIZE, EXP_TABLE, LEVEL_SCALING,
  MONSTER_BASE, MONSTER_SCALING, REWARDS, COMBAT, MOVEMENT,
  SEPARATION, ROAM, VISUAL,
} from './constants.js';
import { isSupabaseConfigured } from './supabaseClient.js';
import {
  signInWithGoogle, signOut, getCurrentUser, getUserProfile,
  onAuthChange, saveUserData, loadUserData, savePastRun, loadPastRuns,
} from './supabaseClient.js';
import { 
  drawHero, drawMonster, drawMouse, drawShaman, drawWolf, drawGoblinFighter, drawKnight, drawGoblinLord,
  drawBattlefield, drawBush, drawFlowerPatch, drawTallGrass,
  drawSmallPond, drawRuins, drawBigTree, drawPineTree, drawCampfire, drawHD2DTownNPC,
  drawThief, drawWizard, drawArcher,
  drawSkeleton, drawZombie, drawBat, drawSpider, drawOgre, drawWraith, drawSlime, drawCultist,
  drawDemon, drawGolem, drawBanshee, drawHarpy, drawTroll, drawMinotaur,
  drawTreasureGoblin, drawGoblinKnight, drawWaitingForNextWave
} from './sprites.js';
import {
  spawnDamageNumber, updateDamageNumbers, drawDamageNumbers,
  spawnHitEffect, updateHitEffects, drawHitEffects,
  triggerShake, updateShake, getShakeOffset,
  spawnWhirlwind, updateWhirlwind, drawWhirlwind,
  spawnChargeDashTrail, spawnChargeImpact,
  spawnAnimeSkillBurst,
  spawnImprovedWhirlwind,
  spawnTripleSlashTrail,
  updateSkillEffects, drawSkillEffects,
  clearEffects,
} from './effects.js';

import {
  playSwordHit, playCritHit, playShieldBash, playMonsterHit,
  playDodge, playParry, playGoldPickup, playLevelUp, playSmash, playGameOver,
  playShopOpen, playShopClose, playBuyItem, playSellItem, playError,
  playBgm, stopBgm, setBgmMuted, setBgmVolume, setSfxMuted, setSfxVolume,
  playDaggerHit, playMagicCast, playMagicImpact, playArrowShoot, playArrowHit,
  playWhirlwindSound, playChargeImpact, playTripleSlash,
  playFootstep, playChargeWhoosh,
} from './audio.js';

// ─── Global Error Handler ───────────────────────────────────────────────────
window.addEventListener('error', (event) => {
  console.error('🔥 GLOBAL ERROR:', event.error || event.message, event);
  const canvas = document.getElementById('game-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ff0000';
      ctx.font = 'bold 16px monospace';
      ctx.fillText('CRITICAL STARTUP ERROR — See console (F12)', 20, 40);
      ctx.fillText(String(event.message || event.error || 'Unknown error').slice(0, 70), 20, 62);
    }
  }
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('🔥 UNHANDLED PROMISE:', event.reason);
});

import {
  initMultiplayerChat,
  sendGlobalMessage,
  loadRecentMessages,
  getCurrentUsername,
  setUsername,
  disconnectChat,
  getOnlineCount,
  muteUser,
  unmuteUser,
  isUserMuted,
  submitLeaderboardScore,
  fetchLeaderboard,
  isChatBanned,
  recordCommandSpamAttempt,
} from './multiplayerChat.js';

// ─── Production / Debug Helpers ─────────────────────────────────────────────
const IS_PROD = import.meta.env.PROD;
const urlParams = new URLSearchParams(window.location.search);

// Dev/debug tooling must never be enabled by normal URL params in production.
// In production it can only be enabled if the build explicitly opts in via
// VITE_ENABLE_PROD_DEBUG=true AND the secret param is present.
const DEV_SECRET_PARAM = 'rosa-secure-debug-2026';
const DEV_SECRET_STORAGE = 'enable-rosa-dev';

const hasStandardDev = urlParams.has('dev') || urlParams.has('debug');
const hasSecretDev = urlParams.has(DEV_SECRET_PARAM);
const prodDebugOptIn = import.meta.env.VITE_ENABLE_PROD_DEBUG === 'true';

const ALLOW_DEBUG = !IS_PROD || (prodDebugOptIn && hasSecretDev);
const devMode = ALLOW_DEBUG && (
  hasStandardDev ||
  hasSecretDev ||
  (!IS_PROD && localStorage.getItem(DEV_SECRET_STORAGE) === 'true')
);

function isDebugAllowed() {
  return ALLOW_DEBUG;
}

// Persist secret activation only in local/dev builds.
if (!IS_PROD && hasSecretDev) {
  try { localStorage.setItem(DEV_SECRET_STORAGE, 'true'); } catch {}
}

// ─── Canvas ─────────────────────────────────────────────────────────────────
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ─── World ──────────────────────────────────────────────────────────────────
const WORLD_W = 10000;
const WORLD_H = 6500;
const AREA_FIELD = 'field';
const AREA_CAVE = 'cave';
const STAGE_GRASS_FIELD = 'stage1';
const STAGE_DESERT = 'stage2';
const STAGE_CLEAR_WAVE = 60;
const STAGES = {
  [STAGE_GRASS_FIELD]: {
    id: STAGE_GRASS_FIELD,
    number: 1,
    name: 'Grass Field',
    subtitle: 'A green village frontier with trees and wild grass.',
  },
  [STAGE_DESERT]: {
    id: STAGE_DESERT,
    number: 2,
    name: 'Sunscar Desert',
    subtitle: 'Sand, stone, cactus, and dry wind.',
  },
};
let CAVE_ENTRANCE = { x: 2500, y: 2000, radius: 95 };
let CAVE_EXIT = { x: 2500, y: 2000, radius: 90 };
const AREA_INTERACT_RANGE = 120;
const PRESTIGE_MIN_WAVE = 100; // Prestige now requires reaching Wave 100 for a more challenging long-term progression

// Camera follows hero
const camera = { x: 0, y: 0 };

function getCameraTarget() {
  const lookAheadX = hero.vx * 0.32;
  const lookAheadY = hero.vy * 0.2;
  return {
    x: Math.max(0, Math.min(WORLD_W - canvas.width, hero.x + lookAheadX - canvas.width / 2)),
    y: Math.max(0, Math.min(WORLD_H - canvas.height, hero.y + lookAheadY - canvas.height / 2)),
  };
}

function updateCamera(dt = 0, instant = false) {
  const target = getCameraTarget();
  if (instant || dt <= 0) {
    camera.x = target.x;
    camera.y = target.y;
    return;
  }

  const blend = 1 - Math.exp(-9 * (dt / 1000));
  camera.x += (target.x - camera.x) * blend;
  camera.y += (target.y - camera.y) * blend;
}

// ─── State ──────────────────────────────────────────────────────────────────
let speed = 1;
let frame = 0;
let showMinimap = devMode;  // Shown by default in dev mode, hidden otherwise
let runStartTime = 0;       // Timestamp when current run started (for survival timer)
let wave = 1;
let battleState = 'fighting';
let spawnTimer = 0;
let waveRespawnTimer = 0; // Timer for continuous monster respawning during waves
let waveBatchIndex = 0;
let waveRegularsSpawned = 0;
let currentArea = AREA_FIELD;
let currentStage = STAGE_GRASS_FIELD;
let stageProgress = {
  stage1Cleared: false,
  stage2Unlocked: false,
};
let playerClass = 'knight'; // 'knight' or 'thief'
let gameStarted = false;     // True only after the player has chosen a class (fresh game) or on loaded save. Prevents the safety net / auto-respawn from firing while the class selection popup is open.
let inTown = false;
const townKeys = {};
const townHero = { x: 400, y: 350, facing: 'right', frame: 0 };

const hero = {
  x: WORLD_W * 0.3, y: WORLD_H * 0.5,
  width: HERO_SIZE.width, height: HERO_SIZE.height,
  level: 1, hp: HERO_BASE.hp, maxHp: HERO_BASE.hp,
  mp: 100, maxMp: 100, mpRegen: 8,
  attack: HERO_BASE.attack, defence: HERO_BASE.defence,
  critChance: HERO_BASE.critChance, critMultiplier: HERO_BASE.critMultiplier,
  dodgeChance: 0.12,   // 12% chance to dodge monster attacks
  parryChance: 0.08,   // 8% chance to parry (block + counter)
  exp: 0, expToNext: EXP_TABLE[0], gold: 0, kills: 0,
  state: 'idle', stateTimer: 0,
  attackTimer: 0, whirlwindCooldown: 0,
  atb: 0, atbMax: 100, atbSpeed: 12, // ATB fills at 12 units/sec
  facing: 'right',
  roamDx: 1, roamDy: 0, roamTimer: 0,
  vx: 0, vy: 0, moveFrame: 0, isMoving: false,
};

// ─── Prestige / Long-term Progression ────────────────────────────────────────
let prestigeCount = 0;
let astralEssence = 0;           // Main prestige currency
let gems = 0;                    // Premium currency (future real-money purchases)
let redeemedCodes = [];            // Used redeem codes (prevents re-use)
let gachaStats = { weaponPulls: 0, armorPulls: 0 };  // For pity system
let permanentBonuses = {
  attack: 0,
  defence: 0,
  hp: 0,
  critChance: 0,
  essenceGain: 0,                // Increases future essence gains
};

// Achievements System - Expanded for long-term engagement
const ACHIEVEMENTS = [
  { id: 'first_prestige', name: 'First Step Beyond', desc: 'Perform your first Prestige', check: () => prestigeCount >= 1, reward: 25 },
  { id: 'wave_50', name: 'Wave Breaker', desc: 'Reach Wave 50', check: () => wave >= 50, reward: 15 },
  { id: 'wave_100', name: 'Century Slayer', desc: 'Reach Wave 100', check: () => wave >= 100, reward: 40 },
  { id: 'wave_200', name: 'Endless March', desc: 'Reach Wave 200', check: () => wave >= 200, reward: 100 },
  { id: 'prestige_5', name: 'Echoes of Power', desc: 'Prestige 5 times', check: () => prestigeCount >= 5, reward: 80 },
  { id: 'prestige_10', name: 'Eternal Wanderer', desc: 'Prestige 10 times', check: () => prestigeCount >= 10, reward: 200 },
  { id: 'total_kills_1000', name: 'Monster Slayer', desc: 'Defeat 1,000 monsters total', check: () => (hero.kills || 0) >= 1000, reward: 30 },
  { id: 'total_kills_5000', name: 'Bane of Monsters', desc: 'Defeat 5,000 monsters total', check: () => (hero.kills || 0) >= 5000, reward: 120 },
  { id: 'essence_500', name: 'Astral Collector', desc: 'Accumulate 500 Astral Essence', check: () => astralEssence >= 500, reward: 50 },
  { id: 'level_30', name: 'Peak Performance', desc: 'Reach Level 30 in a single run', check: () => hero.level >= 30, reward: 60 },
  { id: 'goblin_lord_10', name: 'Lord Slayer', desc: 'Defeat 10 Goblin Lords', check: () => (window.goblinLordKills || 0) >= 10, reward: 75 },
  { id: 'full_set', name: 'Fully Equipped', desc: 'Have a full set of equipment (all slots filled)', check: () => Object.values(equipment).filter(Boolean).length >= 8, reward: 40 },
];

let unlockedAchievements = new Set();
let goblinLordKills = 0; // For achievements

// Prestige Milestones - Unlocks for long-term players (significantly improved)
const PRESTIGE_MILESTONES = {
  1:  { name: "Astral Insight",      bonus: "essenceGain", value: 1,   desc: "+12% future Essence gains" },
  2:  { name: "Echoes of Power",     bonus: "attack",      value: 8,   desc: "+8 permanent Attack" },
  3:  { name: "Crystal Mind",        bonus: "critChance",  value: 0.03, desc: "+3% permanent Crit Chance" },
  5:  { name: "Eternal Vitality",    bonus: "hp",          value: 45,  desc: "+45 permanent Max HP" },
  7:  { name: "Iron Will",           bonus: "defence",     value: 6,   desc: "+6 permanent Defence" },
  10: { name: "Astral Sovereign",    bonus: "essenceGain", value: 2,   desc: "+25% future Essence gains + powerful aura" },
  15: { name: "Godslayer's Legacy",  bonus: "attack",      value: 15,  desc: "+15 permanent Attack + 2% crit" },
  20: { name: "Immortal Warden",     bonus: "hp",          value: 100, desc: "+100 permanent Max HP + strong defence" },
};

// Prestige Shop Upgrades (buyable with Astral Essence)
const PRESTIGE_SHOP = [
  { id: 'atk1', name: 'Astral Edge', cost: 32, bonus: 'attack', value: 4, desc: '+4 permanent Attack', max: 12 },
  { id: 'def1', name: 'Astral Ward', cost: 28, bonus: 'defence', value: 3, desc: '+3 permanent Defence', max: 12 },
  { id: 'hp1', name: 'Astral Vitality', cost: 42, bonus: 'hp', value: 11, desc: '+11 permanent Max HP', max: 18 },
  { id: 'ess1', name: 'Echo Harvest', cost: 50, bonus: 'essenceGain', value: 1, desc: '+12% future Essence from Prestiges', max: 6 },
  { id: 'crit1', name: 'Starlit Precision', cost: 60, bonus: 'critChance', value: 0.02, desc: '+2% permanent Crit Chance', max: 10 },
];

// Packages to buy Astral Essence using Gems (premium currency)
const ESSENCE_GEM_PACKAGES = [
  { id: 'ess_small',  gems: 300,  essence: 500,   label: '500 Astral Essence' },
  { id: 'ess_medium', gems: 1000, essence: 2200,  label: '2,200 Astral Essence', bonus: '+10% bonus' },
  { id: 'ess_large',  gems: 2500, essence: 6000,  label: '6,000 Astral Essence', bonus: '+20% bonus' },
  { id: 'ess_huge',   gems: 5000, essence: 13000, label: '13,000 Astral Essence', bonus: '+30% bonus' },
];

// Gacha probabilities and pity system
const GACHA_WEIGHTS = {
  normal: 30,
  magic: 20,
  epic: 10,
  set: 6,
  unique: 3.5,
  legendary: 0.5
};

const TIER_ORDER = ['normal', 'magic', 'epic', 'set', 'unique', 'legendary'];

// Base templates for gacha
const WEAPON_TEMPLATES = [
  { baseName: 'Iron Sword', icon: '⚔️', slot: 'mainhand', baseStat: 'attack', baseValue: 8 },
  { baseName: 'Steel Dagger', icon: '🗡️', slot: 'mainhand', baseStat: 'attack', baseValue: 6 },
  { baseName: 'Battle Axe', icon: '🪓', slot: 'mainhand', baseStat: 'attack', baseValue: 11 },
  { baseName: 'War Mace', icon: '🔨', slot: 'mainhand', baseStat: 'attack', baseValue: 10 },
  { baseName: 'Longsword', icon: '🗡️', slot: 'mainhand', baseStat: 'attack', baseValue: 9 },
];

const ARMOR_TEMPLATES = [
  { baseName: 'Iron Helm', icon: '🪖', slot: 'helmet', baseStat: 'defence', baseValue: 5 },
  { baseName: 'Chainmail', icon: '🦺', slot: 'body', baseStat: 'defence', baseValue: 8 },
  { baseName: 'Leather Boots', icon: '👢', slot: 'boots', baseStat: 'defence', baseValue: 4 },
  { baseName: 'Plate Gauntlets', icon: '🧤', slot: 'hands', baseStat: 'defence', baseValue: 5 },
  { baseName: 'Steel Greaves', icon: '👖', slot: 'legs', baseStat: 'defence', baseValue: 6 },
];

function getWeightedTier(minTier = 'normal') {
  const minIndex = TIER_ORDER.indexOf(minTier);
  let totalWeight = 0;
  const activeWeights = {};

  TIER_ORDER.forEach((tier, i) => {
    if (i >= minIndex) {
      activeWeights[tier] = GACHA_WEIGHTS[tier];
      totalWeight += GACHA_WEIGHTS[tier];
    }
  });

  let roll = Math.random() * totalWeight;
  for (const [tier, weight] of Object.entries(activeWeights)) {
    roll -= weight;
    if (roll <= 0) return tier;
  }
  return 'normal';
}

function generateGachaItem(type, minTier = 'normal', forceTier = null) {
  const templates = type === 'weapon' ? WEAPON_TEMPLATES : ARMOR_TEMPLATES;
  const template = templates[Math.floor(Math.random() * templates.length)];

  const tier = forceTier || getWeightedTier(minTier);

  // Tier multipliers
  const multipliers = {
    normal: 1.0,
    magic: 1.45,
    epic: 1.95,
    set: 2.6,
    unique: 3.4,
    legendary: 4.8
  };

  const mult = multipliers[tier] || 1.0;
  const variance = 0.85 + Math.random() * 0.3; // ±15% variance
  const finalValue = Math.floor(template.baseValue * mult * variance);

  const item = {
    name: `${tier.charAt(0).toUpperCase() + tier.slice(1)} ${template.baseName}`,
    icon: template.icon,
    type: type === 'weapon' ? 'weapon' : 'armor',
    slot: template.slot,
    stats: {},
    price: Math.floor(finalValue * 12),
    tier: tier,
    rarity: tier
  };

  item.stats[template.baseStat] = finalValue;

  // Add small secondary stat for higher tiers
  if (['epic', 'set', 'unique', 'legendary'].includes(tier)) {
    if (template.baseStat === 'attack') {
      item.stats.defence = Math.floor(finalValue * 0.25);
    } else {
      item.stats.attack = Math.floor(finalValue * 0.2);
    }
  }

  return item;
}

function performGachaPull(type) {
  if (gems < 1000) {
    addLog('Not enough Gems for a 10-pull!', 'damage');
    playError();
    return [];
  }

  gems -= 1000;
  updateHeaderStats();

  const isWeapon = type === 'weapon';
  const pulls = isWeapon ? gachaStats.weaponPulls : gachaStats.armorPulls;

  const results = [];

  for (let i = 0; i < 10; i++) {
    let minTier = 'normal';
    let forceTier = null;

    // 10th pull pity: at least Epic
    if (i === 9) {
      minTier = 'epic';
    }

    // 100 pull pity: guaranteed Unique on the last item if it aligns
    const newPullCount = pulls + 10;
    if (newPullCount % 100 === 0 && i === 9) {
      forceTier = 'unique';
    }

    const item = generateGachaItem(type, minTier, forceTier);
    results.push(item);
  }

  // Update pull counters
  if (isWeapon) {
    gachaStats.weaponPulls += 10;
  } else {
    gachaStats.armorPulls += 10;
  }

  // Add items to inventory (or drop if full), with auto-equip for better gear from gacha
  results.forEach(item => {
    if (item.slot && tryAutoEquipObtainedItem(item)) {
      // Auto-equipped, do not add to inventory
      updateInventoryUI();
      updateHUD();
    } else if (inventory.length < 32) {
      inventory.push(item);
    } else {
      // Drop on ground if inventory full
      itemDrops.push({
        x: hero.x + (Math.random() - 0.5) * 60,
        y: hero.y + (Math.random() - 0.5) * 50,
        item: item,
        age: 0
      });
    }
  });

  updateInventoryUI();
  updateHUD();
  saveGame();

  return results;
}

const SKILL_COOLDOWN = 10000;
const SKILL_REWARD_INTERVAL = 5;
const SKILL_DEFS = {
  charge: {
    id: 'charge',
    name: 'Charge',
    icon: '⚡',
    mpCost: 25,
    description: 'Rush to the closest monster and slam it for heavy damage.',
  },
  whirlwind: {
    id: 'whirlwind',
    name: 'Whirlwind',
    icon: '🌀',
    mpCost: 35,
    description: 'Spin twice and damage every monster nearby.',
  },
  tripleSlash: {
    id: 'tripleSlash',
    name: 'Triple Slash',
    icon: '🗡️',
    mpCost: 30,
    description: 'Strike the closest monster three times in a fast combo.',
  },
};

let claimedSkillLevels = [];
let skillPoints = 0;
let pendingSkillLevel = null; // kept for backward compat, but skill points system will use skillPoints > 0 check

const COPPER_PER_SILVER = 100;
const SILVER_PER_GOLD = 100;
const COPPER_PER_GOLD = COPPER_PER_SILVER * SILVER_PER_GOLD;

function splitCurrency(copperValue) {
  const total = Math.max(0, Math.floor(copperValue || 0));
  const gold = Math.floor(total / COPPER_PER_GOLD);
  const silver = Math.floor((total % COPPER_PER_GOLD) / COPPER_PER_SILVER);
  const copper = total % COPPER_PER_SILVER;
  return { gold, silver, copper };
}

function formatCurrency(copperValue) {
  const { gold, silver, copper } = splitCurrency(copperValue);
  const parts = [];
  if (gold) parts.push(`${gold}🪙`);
  if (silver) parts.push(`${silver}⚪`);
  if (copper || parts.length === 0) parts.push(`${copper}🟠`);
  return parts.join(' ');
}

function currencyName(copperValue) {
  const { gold, silver, copper } = splitCurrency(copperValue);
  const parts = [];
  if (gold) parts.push(`${gold} gold`);
  if (silver) parts.push(`${silver} silver`);
  if (copper || parts.length === 0) parts.push(`${copper} copper`);
  return parts.join(', ');
}

function getCoinTier(value) {
  if (value >= COPPER_PER_GOLD) return 'gold';
  if (value >= COPPER_PER_SILVER) return 'silver';
  return 'copper';
}

// ─── Player Classes ─────────────────────────────────────────────────────────
const PLAYER_CLASSES = {
  knight: {
    name: 'Knight',
    icon: '⚔️',
    description: 'Balanced warrior with high defense and parry.',
    baseStats: {
      hp: 100,
      attack: 12,
      defence: 4,
      critChance: 0.10,
      critMultiplier: 1.8,
      dodgeChance: 0.12,
      parryChance: 0.08,
    },
    attackSpeed: 1200,
    passives: [
      { id: 'fortitude', name: 'Fortitude', desc: '+25% Max HP' },
      { id: 'bulwark', name: 'Bulwark', desc: '+10% Defence' },
    ],
  },
  thief: {
    name: 'Thief',
    icon: '🗡️',
    description: 'Agile rogue with dual daggers. High crit and dodge.',
    baseStats: {
      hp: 75,
      attack: 9,
      defence: 2,
      critChance: 0.22,
      critMultiplier: 2.1,
      dodgeChance: 0.28,
      parryChance: 0.03,
    },
    attackSpeed: 720,
    startingWeapon: { name: 'Rusty Daggers', icon: '🗡️', type: 'weapon', slot: 'mainhand', stats: { attack: 2 } },
    passives: [
      { id: 'lethality', name: 'Lethality', desc: '+8% Crit Chance' },
      { id: 'quick_feet', name: 'Quick Feet', desc: '+10% Dodge Chance' },
    ],
  },

  wizard: {
    name: 'Wizard',
    icon: '🪄',
    description: 'Glass cannon mage. Powerful spells but fragile.',
    baseStats: {
      hp: 65,
      attack: 15,
      defence: 1,
      critChance: 0.15,
      critMultiplier: 1.9,
      dodgeChance: 0.10,
      parryChance: 0.02,
    },
    attackSpeed: 1400,
    startingWeapon: { name: 'Apprentice Staff', icon: '🪄', type: 'weapon', slot: 'mainhand', stats: { attack: 3 } },
    passives: [
      { id: 'mana_pool', name: 'Mana Pool', desc: '+40 Max MP & +3 MP Regen' },
      { id: 'arcane_focus', name: 'Arcane Focus', desc: '+6% Crit Chance' },
    ],
  },

  archer: {
    name: 'Archer',
    icon: '🏹',
    description: 'Ranged specialist with high accuracy and crits.',
    baseStats: {
      hp: 82,
      attack: 11,
      defence: 3,
      critChance: 0.20,
      critMultiplier: 2.0,
      dodgeChance: 0.22,
      parryChance: 0.04,
    },
    attackSpeed: 880,
    startingWeapon: { name: 'Shortbow', icon: '🏹', type: 'weapon', slot: 'mainhand', stats: { attack: 2 } },
    passives: [
      { id: 'deadeye', name: 'Deadeye', desc: '+7% Crit Chance' },
      { id: 'precision', name: 'Precision', desc: '+12% Attack' },
    ],
  },
};

function getClassPassiveBonuses(className = playerClass) {
  const cls = PLAYER_CLASSES[className] || PLAYER_CLASSES.knight;
  const bonuses = {
    hpMult: 1,
    attackMult: 1,
    defenceMult: 1,
    critChanceFlat: 0,
    maxMpFlat: 0,
    mpRegenFlat: 0,
    damageReduction: 0, // 0 to 1 (e.g. 0.1 = 10% less damage)
  };

  if (!cls.passives) return bonuses;

  cls.passives.forEach(p => {
    switch (p.id) {
      case 'fortitude':
        bonuses.hpMult = 1.25;
        break;
      case 'bulwark':
        bonuses.defenceMult = 1.10;
        bonuses.damageReduction = 0.10;
        break;
      case 'lethality':
        bonuses.critChanceFlat += 0.08;
        break;
      case 'quick_feet':
        // Applied elsewhere or via base
        break;
      case 'mana_pool':
        bonuses.maxMpFlat += 40;
        bonuses.mpRegenFlat += 3;
        break;
      case 'arcane_focus':
        bonuses.critChanceFlat += 0.06;
        break;
      case 'deadeye':
        bonuses.critChanceFlat += 0.07;
        break;
      case 'precision':
        bonuses.attackMult = 1.12;
        break;
    }
  });

  return bonuses;
}

function getDamageReduction() {
  const bonuses = getClassPassiveBonuses();
  return bonuses.damageReduction || 0;
}

function drawPlayerCharacter(ctx, x, y, frame, state, facing) {
  switch (playerClass) {
    case 'thief':  return drawThief(ctx, x, y, frame, state, facing);
    case 'wizard': return drawWizard(ctx, x, y, frame, state, facing);
    case 'archer': return drawArcher(ctx, x, y, frame, state, facing);
    default:       return drawHero(ctx, x, y, frame, state, facing);
  }
}

// Apply class stats + starting weapon
function applyPlayerClass(className) {
  const cls = PLAYER_CLASSES[className] || PLAYER_CLASSES.knight;
  playerClass = className;

  const passives = getClassPassiveBonuses(className);

  hero.hp = Math.floor(cls.baseStats.hp * passives.hpMult);
  hero.maxHp = hero.hp;
  hero.attack = Math.floor(cls.baseStats.attack * passives.attackMult);
  hero.defence = Math.floor(cls.baseStats.defence * passives.defenceMult);
  hero.critChance = cls.baseStats.critChance + passives.critChanceFlat;
  hero.critMultiplier = cls.baseStats.critMultiplier;
  hero.dodgeChance = cls.baseStats.dodgeChance;
  hero.parryChance = cls.baseStats.parryChance;

  // Wizard mana bonuses
  if (className === 'wizard') {
    hero.maxMp = 100 + passives.maxMpFlat;
    hero.mp = hero.maxMp;
    hero.mpRegen = 8 + passives.mpRegenFlat;
  }

  equipment.mainhand = cls.startingWeapon || 
    { name: 'Rotten Wooden Club', icon: '🪵', type: 'weapon', slot: 'mainhand', stats: { attack: 1 } };
}

function setPlayerLevel(newLevel) {
  if (newLevel < 1 || newLevel > 50) return;

  const oldLevel = hero.level;
  hero.level = newLevel;

  // Recalculate stats based on level + class passives
  const cls = PLAYER_CLASSES[playerClass] || PLAYER_CLASSES.knight;
  const levelDiff = newLevel - 1;
  const passives = getClassPassiveBonuses(playerClass);

  hero.maxHp = Math.floor((cls.baseStats.hp + (LEVEL_SCALING.hpPerLevel * levelDiff)) * passives.hpMult);
  hero.hp = hero.maxHp;

  hero.attack = Math.floor((cls.baseStats.attack + (LEVEL_SCALING.attackPerLevel * levelDiff)) * passives.attackMult);
  hero.defence = Math.floor((cls.baseStats.defence + (LEVEL_SCALING.defencePerLevel * levelDiff)) * passives.defenceMult);

  hero.critChance = Math.min(0.75, cls.baseStats.critChance + (LEVEL_SCALING.critPerLevel * levelDiff) + passives.critChanceFlat);

  hero.exp = 0;
  hero.expToNext = EXP_TABLE[Math.min(newLevel - 1, EXP_TABLE.length - 1)];

  applyEquipmentStats();
  updateHUD();
  updateInventoryUI();

  addLog(`Level set to ${newLevel}.`, 'levelup');

  // Debug catch-up: offer a skill choice if we jumped past any unclaimed reward levels
  const pendingSkillLevels = [];
  for (let lv = SKILL_REWARD_INTERVAL; lv <= newLevel; lv += SKILL_REWARD_INTERVAL) {
    if (!claimedSkillLevels.includes(lv)) {
      pendingSkillLevels.push(lv);
    }
  }
  if (pendingSkillLevels.length > 0) {
    const highestPending = Math.max(...pendingSkillLevels);
    showSkillChoice(highestPending);
  }
}

function setWave(newWave) {
  if (newWave < 1) return;

  wave = newWave;

  // Clean slate for the target wave
  monsters.length = 0;
  goldDrops.length = 0;
  itemDrops.length = 0;
  crates.length = 0;
  deposits.length = 0;

  battleState = 'fighting';
  spawnTimer = 0;

  spawnWave();
  updateHUD();

  addLog(`Wave set to ${newWave}.`, 'levelup');
}

// ─── Item Tier / Grade System ───────────────────────────────────────────────
const ITEM_TIERS = {
  damaged:   { color: '#888888', label: 'Damaged' },
  normal:    { color: '#e8e8e8', label: '' },
  good:      { color: '#55cc55', label: 'Good' },
  magic:     { color: '#5599ff', label: 'Magic' },
  epic:      { color: '#ffcc44', label: 'Epic' },
  set:       { color: '#44ee99', label: 'Set' },
  unique:    { color: '#ffdd66', label: 'Unique' },
  legendary: { color: '#ff8844', label: 'Legendary' },
};

function getItemTier(item) {
  if (!item) return ITEM_TIERS.normal;

  // Dynamic: low durability = damaged
  if (item.durability !== undefined) {
    const maxD = item.maxDurability || 100;
    if (item.durability / maxD < 0.25) {
      return ITEM_TIERS.damaged;
    }
  }

  // Explicit tier on the item
  if (item.tier && ITEM_TIERS[item.tier]) {
    return ITEM_TIERS[item.tier];
  }

  // Map from legacy rarity field
  if (item.rarity) {
    const rarityMap = {
      damaged: ITEM_TIERS.damaged,
      common: ITEM_TIERS.normal,
      normal: ITEM_TIERS.normal,
      good: ITEM_TIERS.good,
      uncommon: ITEM_TIERS.good,
      magic: ITEM_TIERS.magic,
      rare: ITEM_TIERS.magic,
      epic: ITEM_TIERS.epic,
      set: ITEM_TIERS.set,
      unique: ITEM_TIERS.unique,
      legendary: ITEM_TIERS.legendary,
    };
    if (rarityMap[item.rarity]) return rarityMap[item.rarity];
  }

  // Check if this item belongs to a set → treat as set tier
  const itemName = item.name;
  for (const set of Object.values(EQUIPMENT_SETS || {})) {
    if (set.pieces && set.pieces.includes(itemName)) {
      return ITEM_TIERS.set;
    }
  }

  return ITEM_TIERS.normal;
}

function getTierColor(item) {
  return getItemTier(item).color;
}

let monsters = [];
const MAX_MONSTERS = 120; // High limit to support extremely long unlimited runs
const goldDrops = [];
const goldPickups = [];
const itemDrops = []; // { x, y, item, age }
const crates = []; // { x, y, hp, maxHp, age }
const CRATE_SPAWN_CHANCE = 0.003; // chance per frame to spawn a crate (very low)
const MAX_CRATES = 2;

const deposits = []; // Mining nodes (static, non-monster): { x, y, type, hp, maxHp, age, hitTimer }
const MAX_DEPOSITS = 3;
const DEPOSIT_SPAWN_CHANCE = 0.0012; // fairly rare, good density
const inventory = []; // array of items in bag (max 32)
const equipment = {  // equipped items by slot
  helmet: null, necklace: null, body: null, hands: null, wrist: null,
  mainhand: { name: 'Rotten Wooden Club', icon: '🪵', type: 'weapon', slot: 'mainhand', stats: { attack: 1 } },
  offhand: null, belt: null, legs: null, boots: null,
  ring1: null, ring2: null, accessory1: null, accessory2: null,
  trinket: null,
};
const fireParticles = []; // { x, y, vx, vy, life, maxLife, size }
const fireballs = []; // { x, y, vx, vy, damage, size, age }

// Ambient field particles (fireflies + leaves)
const fieldParticles = []; // { x, y, vx, vy, life, type: 'firefly' | 'leaf' }
const movementDust = []; // { x, y, vx, vy, life, maxLife, size }
let skillText = null; // { text, age, maxAge, x, y }
const combatTexts = []; // { text, colour, age, maxAge, x, y }
let heroSpeechBubble = null; // { text, age, maxAge } - small speech bubble above hero when using skills

// ─── Manual Control Mode ────────────────────────────────────────────────────
let manualMode = false;
if (!IS_PROD || isDebugAllowed()) {
  window.godMode = false;
}

let footstepTimer = 0;
const fieldKeys = {};

window.addEventListener('keydown', (e) => {
  if (inTown) return; // town has its own key handler
  fieldKeys[e.key.toLowerCase()] = true;

  if (e.key.toLowerCase() === 'e' && tryAreaTransition()) {
    e.preventDefault();
    return;
  }

  // E for special move (Shield Bash) in manual mode
  if (e.key.toLowerCase() === 'e' && manualMode && !inTown && hero.atb >= hero.atbMax) {
    heroShieldBash();
  }

  // Dodge in manual mode (Space)
  if (manualMode && !inTown && e.key === ' ' && dodgeCooldown <= 0) {
    performDodge();
  }

  // Lock-on targeting (Tab)
  if (manualMode && !inTown && e.key.toLowerCase() === 'tab') {
    e.preventDefault();
    const nearest = getNearestMonster();
    if (nearest && lockedTarget !== nearest) {
      lockedTarget = nearest;
      addLog('Target locked', 'info');
    } else {
      lockedTarget = null;
      addLog('Lock released', 'info');
    }
  }
});
window.addEventListener('keyup', (e) => {
  fieldKeys[e.key.toLowerCase()] = false;
});

function spawnMonster() {
  const typeWeights = [
    { type: 'mouse', weight: 22 },
    { type: 'wolf', weight: 14 },
    { type: 'goblin', weight: 14 },
  ];
  if (wave > 5) typeWeights.push({ type: 'shaman', weight: 13 });
  if (wave > 10) typeWeights.push({ type: 'fighter', weight: 12 });
  if (wave > 20) typeWeights.push({ type: 'knight', weight: 10 });

  // Many more monster variants for variety (dark fantasy theme)
  // Weights tuned so new monsters actually appear at a visible rate once unlocked.
  if (wave > 15) typeWeights.push({ type: 'skeleton', weight: 12 });
  if (wave > 18) typeWeights.push({ type: 'zombie', weight: 11 });
  if (wave > 22) typeWeights.push({ type: 'bat', weight: 11 });
  if (wave > 25) typeWeights.push({ type: 'spider', weight: 10 });
  if (wave > 30) typeWeights.push({ type: 'ogre', weight: 9 });
  if (wave > 35) typeWeights.push({ type: 'wraith', weight: 8 });
  if (wave > 40) typeWeights.push({ type: 'slime', weight: 10 });
  if (wave > 45) typeWeights.push({ type: 'cultist', weight: 9 });
  if (wave > 50) typeWeights.push({ type: 'demon', weight: 8 });
  if (wave > 55) typeWeights.push({ type: 'golem', weight: 7 });
  if (wave > 60) typeWeights.push({ type: 'banshee', weight: 7 });
  if (wave > 65) typeWeights.push({ type: 'harpy', weight: 8 });
  if (wave > 70) typeWeights.push({ type: 'troll', weight: 7 });
  if (wave > 75) typeWeights.push({ type: 'minotaur', weight: 7 });

  const totalWeight = typeWeights.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = Math.random() * totalWeight;
  let type = typeWeights[0].type;
  for (const entry of typeWeights) {
    roll -= entry.weight;
    if (roll <= 0) {
      type = entry.type;
      break;
    }
  }

  let hp, atk, atkSpeed, w, h, attackRange;
  if (type === 'mouse') {
    const hpBase = 10 + 3 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.03, wave - 1));
    atk = Math.max(1, Math.floor(1 + (wave - 1) * 0.5));
    atkSpeed = 2800;
    w = 36; h = 28;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'wolf') {
    const hpBase = 16 + 5 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.04, wave - 1));
    atk = Math.max(2, Math.floor(3 + (wave - 1) * 0.8));
    atkSpeed = 1800;
    w = 50; h = 36;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'fighter') {
    const hpBase = 32 + 8 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.045, wave - 1));
    atk = Math.max(4, Math.floor(5 + (wave - 1) * 1.1));
    atkSpeed = 1700;
    w = 56; h = 72;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'knight') {
    const hpBase = 50 + 12 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.06, wave - 1));
    atk = Math.max(4, Math.floor(6 + (wave - 1) * 1.5));
    atkSpeed = 2200;
    w = 56; h = 72;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'shaman') {
    const hpBase = 14 + 4 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.04, wave - 1));
    atk = Math.max(2, Math.floor(4 + (wave - 1) * 1.2));
    atkSpeed = 3000; // slower but ranged
    w = 48; h = 64;
    attackRange = 300; // ranged fireball
  } else if (type === 'skeleton') {
    const hpBase = 22 + 5 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.035, wave - 1));
    atk = Math.max(3, Math.floor(3 + (wave - 1) * 0.7));
    atkSpeed = 1400; // fast attacks
    w = 40; h = 58;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'zombie') {
    const hpBase = 45 + 10 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.05, wave - 1));
    atk = Math.max(3, Math.floor(4 + (wave - 1) * 0.6));
    atkSpeed = 2400; // slow
    w = 52; h = 70;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'bat') {
    const hpBase = 12 + 3 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.03, wave - 1));
    atk = Math.max(2, Math.floor(2 + (wave - 1) * 0.55));
    atkSpeed = 1100; // very fast
    w = 32; h = 28;
    attackRange = 220;
  } else if (type === 'spider') {
    const hpBase = 18 + 4 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.04, wave - 1));
    atk = Math.max(3, Math.floor(3 + (wave - 1) * 0.65));
    atkSpeed = 1300;
    w = 38; h = 32;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'ogre') {
    const hpBase = 70 + 14 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.055, wave - 1));
    atk = Math.max(6, Math.floor(7 + (wave - 1) * 1.0));
    atkSpeed = 2600; // slow heavy
    w = 64; h = 82;
    attackRange = COMBAT.monsterAttackRange + 10;
  } else if (type === 'wraith') {
    const hpBase = 25 + 6 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.045, wave - 1));
    atk = Math.max(4, Math.floor(4 + (wave - 1) * 0.75));
    atkSpeed = 1500;
    w = 44; h = 62;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'slime') {
    const hpBase = 20 + 5 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.04, wave - 1));
    atk = Math.max(2, Math.floor(2 + (wave - 1) * 0.5));
    atkSpeed = 2000;
    w = 42; h = 38;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'cultist') {
    const hpBase = 28 + 6 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.042, wave - 1));
    atk = Math.max(3, Math.floor(5 + (wave - 1) * 0.85));
    atkSpeed = 2800; // slow caster
    w = 46; h = 66;
    attackRange = 280; // dark bolt
  } else if (type === 'demon') {
    const hpBase = 35 + 8 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.048, wave - 1));
    atk = Math.max(5, Math.floor(6 + (wave - 1) * 0.9));
    atkSpeed = 2200;
    w = 48; h = 68;
    attackRange = 260; // fire bolt
  } else if (type === 'golem') {
    const hpBase = 105 + 18 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.055, wave - 1));
    atk = Math.max(6, Math.floor(9 + (wave - 1) * 0.8));
    atkSpeed = 2700;
    w = 60; h = 80;
    attackRange = COMBAT.monsterAttackRange;
  } else if (type === 'banshee') {
    const hpBase = 36 + 8 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.048, wave - 1));
    atk = Math.max(5, Math.floor(6 + (wave - 1) * 0.9));
    atkSpeed = 1900;
    w = 42; h = 64;
    attackRange = 250;
  } else if (type === 'harpy') {
    const hpBase = 26 + 6 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.04, wave - 1));
    atk = Math.max(4, Math.floor(5 + (wave - 1) * 0.8));
    atkSpeed = 1500;
    w = 40; h = 50;
    attackRange = 230;
  } else if (type === 'troll') {
    const hpBase = 95 + 17 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.052, wave - 1));
    atk = Math.max(6, Math.floor(8 + (wave - 1) * 0.95));
    atkSpeed = 2300;
    w = 56; h = 76;
    attackRange = COMBAT.monsterAttackRange + 8;
  } else if (type === 'minotaur') {
    const hpBase = 72 + 14 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.05, wave - 1));
    atk = Math.max(7, Math.floor(9 + (wave - 1) * 1.05));
    atkSpeed = 1700;
    w = 54; h = 76;
    attackRange = COMBAT.monsterAttackRange;
  } else {
    const hpBase = MONSTER_BASE.hp + MONSTER_SCALING.hpPerWave * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(MONSTER_SCALING.hpMultiplier, wave - 1));
    atk = Math.floor((MONSTER_BASE.attack + MONSTER_SCALING.attackPerWave * (wave - 1)) * Math.pow(MONSTER_SCALING.attackMultiplier, wave - 1));
    atkSpeed = Math.max(1200, MONSTER_BASE.attackSpeed - wave * 20);
    w = MONSTER_SIZE.width; h = MONSTER_SIZE.height;
    attackRange = COMBAT.monsterAttackRange;
  }

  // Spawn from a random edge, ensuring minimum distance from hero
  let sx, sy;
  const minDist = 600; // Minimum spawn distance from hero
  let attempts = 0;
  do {
    const edge = Math.floor(Math.random() * 4);
    if (edge === 0) { sx = hero.x - 500 - Math.random() * 300; sy = hero.y + (Math.random() - 0.5) * 800; }
    else if (edge === 1) { sx = hero.x + 500 + Math.random() * 300; sy = hero.y + (Math.random() - 0.5) * 800; }
    else if (edge === 2) { sx = hero.x + (Math.random() - 0.5) * 800; sy = hero.y - 500 - Math.random() * 300; }
    else { sx = hero.x + (Math.random() - 0.5) * 800; sy = hero.y + 500 + Math.random() * 300; }
    attempts++;
  } while (attempts < 5 && Math.sqrt((sx - hero.x) ** 2 + (sy - hero.y) ** 2) < minDist);

  // Clamp to world bounds (allow slightly off-screen)
  sx = Math.max(-60, Math.min(WORLD_W + 60, sx));
  sy = Math.max(-60, Math.min(WORLD_H + 60, sy));

  monsters.push({
    type,
    x: sx, y: sy,
    width: w, height: h,
    hp, maxHp: hp, attack: atk,
    attackSpeed: atkSpeed,
    attackRange: attackRange,
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: hero.x + (Math.random() - 0.5) * 400,
    targetY: hero.y + (Math.random() - 0.5) * 300,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    // Smash attack (knight only)
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
    statuses: [], // For burn, slow, stun etc.
  });
}

function getMonsterCount() {
  // Unlimited waves: monster count keeps growing without hard cap.
  // This allows players to push extremely long runs if they want.
  const base = 7 + Math.floor(wave / 1.5);
  const bonus = Math.floor(wave / 2.5);
  return base + bonus;   // No artificial cap — truly unlimited scaling
}

function getWaveTotalMonsterCount() {
  return getMonsterCount() * 2;
}

function resetWaveSpawnState() {
  waveBatchIndex = 0;
  waveRegularsSpawned = 0;
  waveRespawnTimer = 0;
}

// Living monster count (ignores corpses left in the array)
function getLivingMonsterCount() {
  let count = 0;
  for (let i = 0; i < monsters.length; i++) {
    if (monsters[i].hp > 0) count++;
  }
  return count;
}
function getLivingMonsters() {
  const res = [];
  for (let i = 0; i < monsters.length; i++) {
    if (monsters[i].hp > 0) res.push(monsters[i]);
  }
  return res;
}

function spawnWaveBatch(includeSpecials = false) {
  const count = getMonsterCount();
  if (includeSpecials) {
    // Goblin Lord — recurring mini-boss every 10 waves (powerful foe)
    if (wave >= 10 && wave % 10 === 0) {
      spawnGoblinLord();
    }
    // Knight mini-bosses on select high waves (avoid overlap with Goblin Lord %10)
    if (wave > 20 && wave % 10 !== 0 && wave % 5 === 0) {
      spawnBoss();
    }
    // Goblin Knight appears after wave 10 with 15% chance
    if (wave > 10 && Math.random() < 0.15) {
      spawnGoblinKnight();
    }
    // Treasure goblin chance
    if (Math.random() < TREASURE_GOBLIN_CHANCE) {
      spawnTreasureGoblin();
    }
  }
  for (let i = 0; i < count; i++) {
    spawnMonster();
  }
  waveRegularsSpawned += count;
  waveBatchIndex++;
}

function spawnWave() {
  resetWaveSpawnState();
  spawnWaveBatch(true);
}

function spawnSecondWaveBatch() {
  if (waveBatchIndex >= 2) return false;
  spawnWaveBatch(false);
  waveRespawnTimer = 0;
  addLog(`Wave ${wave} reinforcements arrive! ${getMonsterCount()} more monsters to farm.`, 'info');
  return true;
}

function spawnBoss() {
  const hpBase = 200 + 40 * (wave - 1);
  const hp = Math.floor(hpBase * Math.pow(1.08, wave - 1));
  const atk = Math.max(8, Math.floor(12 + (wave - 1) * 2.5));

  // Spawn from a random edge
  const edge = Math.floor(Math.random() * 4);
  let sx, sy;
  if (edge === 0) { sx = -50; sy = Math.random() * WORLD_H; }
  else if (edge === 1) { sx = WORLD_W + 50; sy = Math.random() * WORLD_H; }
  else if (edge === 2) { sx = Math.random() * WORLD_W; sy = -50; }
  else { sx = Math.random() * WORLD_W; sy = WORLD_H + 50; }

  monsters.push({
    type: 'knight',
    isBoss: true,
    x: sx, y: sy,
    width: 72, height: 96,
    hp, maxHp: hp, attack: atk,
    attackSpeed: 2000,
    attackRange: COMBAT.monsterAttackRange + 20,
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: hero.x + (Math.random() - 0.5) * 200,
    targetY: hero.y + (Math.random() - 0.5) * 150,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
  });

  addLog(`⚠️ WAVE ${wave} BOSS APPEARS!`, 'levelup');
}

// ─── Goblin Lord Mini-Boss (every 10 waves) ─────────────────────────────────
function spawnGoblinLord() {
  const isFirstGoblinLord = wave === 10;

  let hp, atk, attackSpeed;

  if (isFirstGoblinLord) {
    // First appearance (wave 10) — intentionally approachable "first mini-boss".
    // Players should be able to beat it with decent play and basic gear.
    hp = 520;
    atk = 23;
    attackSpeed = 1900; // slower for first encounter
  } else {
    // Full aggressive scaling for wave 20, 30, etc. — these should feel like real threats.
    const hpBase = 280 + 55 * (wave - 1);
    hp = Math.floor(hpBase * Math.pow(1.07, wave - 1));
    atk = Math.max(14, Math.floor(18 + (wave - 1) * 2.2));
    attackSpeed = 1550;
  }

  // Spawn from edge, biased toward hero side a bit for threat
  const edge = Math.floor(Math.random() * 4);
  let sx, sy;
  if (edge === 0) { sx = -60; sy = Math.random() * WORLD_H; }
  else if (edge === 1) { sx = WORLD_W + 60; sy = Math.random() * WORLD_H; }
  else if (edge === 2) { sx = Math.random() * WORLD_W; sy = -60; }
  else { sx = Math.random() * WORLD_W; sy = WORLD_H + 60; }

  monsters.push({
    type: 'goblinlord',
    isMiniBoss: true,
    isBoss: true,
    x: sx, y: sy,
    width: 68, height: 92,
    hp, maxHp: hp, attack: atk,
    attackSpeed,
    attackRange: COMBAT.monsterAttackRange + 18,
    spawnedAtWave: wave, // used for special first-lord tuning (smash damage)
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: hero.x + (Math.random() - 0.5) * 180,
    targetY: hero.y + (Math.random() - 0.5) * 140,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    // Reuse smash fields for a vicious mace slam special
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
  });

  addLog(`⚠️ GOBLIN LORD — WAVE ${wave} MINI-BOSS!`, 'levelup');
  showCombatText('GOBLIN LORD!', '#ff2222');
  triggerShake(6);
}

// ─── Treasure Goblin ────────────────────────────────────────────────────────
const TREASURE_GOBLIN_CHANCE = 0.08; // 8% chance per wave to spawn

function spawnTreasureGoblin() {
  const hp = 15 + wave * 3; // low HP but runs fast

  // Spawn from a random edge
  const edge = Math.floor(Math.random() * 4);
  let sx, sy;
  if (edge === 0) { sx = -50; sy = Math.random() * WORLD_H; }
  else if (edge === 1) { sx = WORLD_W + 50; sy = Math.random() * WORLD_H; }
  else if (edge === 2) { sx = Math.random() * WORLD_W; sy = -50; }
  else { sx = Math.random() * WORLD_W; sy = WORLD_H + 50; }

  monsters.push({
    type: 'treasure',
    isBoss: false,
    x: sx, y: sy,
    width: 40, height: 52,
    hp, maxHp: hp, attack: 0,
    attackSpeed: 99999, // never attacks
    attackRange: 0,
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: WORLD_W * 0.5 + (Math.random() - 0.5) * 600,
    targetY: WORLD_H * 0.5 + (Math.random() - 0.5) * 400,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    fleeTimer: 0,
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
  });

  addLog('✨ A Treasure Goblin appears! Catch it!', 'levelup');
}

// ─── Goblin Knight ──────────────────────────────────────────────────────────
function spawnGoblinKnight() {
  const hpBase = 80 + 15 * (wave - 11);
  const hp = Math.floor(hpBase * Math.pow(1.06, wave - 11));
  const atk = Math.max(10, Math.floor(14 + (wave - 11) * 2));

  // Spawn from a random edge
  const edge = Math.floor(Math.random() * 4);
  let sx, sy;
  if (edge === 0) { sx = -50; sy = Math.random() * WORLD_H; }
  else if (edge === 1) { sx = WORLD_W + 50; sy = Math.random() * WORLD_H; }
  else if (edge === 2) { sx = Math.random() * WORLD_W; sy = -50; }
  else { sx = Math.random() * WORLD_W; sy = WORLD_H + 50; }

  monsters.push({
    type: 'goblin_knight',
    isBoss: false,
    x: sx, y: sy,
    width: 60, height: 80,
    hp, maxHp: hp, attack: atk,
    attackSpeed: 1800,
    attackRange: COMBAT.monsterAttackRange + 10,
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: hero.x + (Math.random() - 0.5) * 200,
    targetY: hero.y + (Math.random() - 0.5) * 150,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
  });

  addLog(`⚔️ A Goblin Knight appears! (Wave ${wave})`, 'levelup');
}

// Debug spawn helper for /spawn command
function spawnDebugMonster(type = null) {
  const validTypes = ['mouse', 'wolf', 'goblin', 'shaman', 'fighter', 'knight', 'treasure', 'goblinlord', 'skeleton', 'zombie', 'bat', 'spider', 'ogre', 'wraith', 'slime', 'cultist', 'demon', 'golem', 'banshee', 'harpy', 'troll', 'minotaur'];
  let spawnType = type && validTypes.includes(type) ? type : 'knight'; // default to knight for testing

  // Temporarily set a fake wave for scaling if needed
  const originalWave = wave;
  wave = Math.max(wave, 10); // ensure higher tier monsters can spawn

  // Use existing spawn logic but force type
  const beforeCount = monsters.length;

  // Temporarily override typeWeights logic by directly calling spawn with forced type
  // For simplicity, we'll manually create based on type
  let hp, atk, atkSpeed, w, h, attackRange;
  if (spawnType === 'mouse') {
    hp = 30; atk = 3; atkSpeed = 2800; w = 36; h = 28; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'wolf') {
    hp = 60; atk = 8; atkSpeed = 1800; w = 50; h = 36; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'goblin' || spawnType === 'fighter') {
    hp = 120; atk = 14; atkSpeed = 1700; w = 56; h = 72; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'shaman') {
    hp = 80; atk = 12; atkSpeed = 3000; w = 48; h = 64; attackRange = 300;
  } else if (spawnType === 'knight') {
    hp = 250; atk = 22; atkSpeed = 2200; w = 56; h = 72; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'treasure') {
    hp = 40; atk = 0; atkSpeed = 99999; w = 40; h = 52; attackRange = 0;
  } else if (spawnType === 'goblinlord') {
    hp = 420; atk = 28; atkSpeed = 1600; w = 68; h = 92; attackRange = COMBAT.monsterAttackRange + 10;
  } else if (spawnType === 'skeleton') {
    hp = 80; atk = 8; atkSpeed = 1400; w = 40; h = 58; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'zombie') {
    hp = 180; atk = 7; atkSpeed = 2400; w = 52; h = 70; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'bat') {
    hp = 40; atk = 5; atkSpeed = 1100; w = 32; h = 28; attackRange = 220;
  } else if (spawnType === 'spider') {
    hp = 70; atk = 9; atkSpeed = 1300; w = 38; h = 32; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'ogre') {
    hp = 320; atk = 16; atkSpeed = 2600; w = 64; h = 82; attackRange = COMBAT.monsterAttackRange + 10;
  } else if (spawnType === 'wraith') {
    hp = 95; atk = 10; atkSpeed = 1500; w = 44; h = 62; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'slime') {
    hp = 65; atk = 5; atkSpeed = 2000; w = 42; h = 38; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'cultist') {
    hp = 100; atk = 11; atkSpeed = 2800; w = 46; h = 66; attackRange = 280;
  } else if (spawnType === 'demon') {
    hp = 140; atk = 14; atkSpeed = 2200; w = 48; h = 68; attackRange = 260;
  } else if (spawnType === 'golem') {
    hp = 400; atk = 12; atkSpeed = 2800; w = 58; h = 78; attackRange = COMBAT.monsterAttackRange;
  } else if (spawnType === 'banshee') {
    hp = 110; atk = 10; atkSpeed = 2000; w = 42; h = 64; attackRange = 240;
  } else if (spawnType === 'harpy') {
    hp = 75; atk = 8; atkSpeed = 1600; w = 40; h = 50; attackRange = 220;
  } else if (spawnType === 'troll') {
    hp = 350; atk = 13; atkSpeed = 2400; w = 56; h = 76; attackRange = COMBAT.monsterAttackRange + 5;
  } else if (spawnType === 'minotaur') {
    hp = 280; atk = 15; atkSpeed = 1800; w = 52; h = 74; attackRange = COMBAT.monsterAttackRange;
  } else {
    hp = 80; atk = 10; atkSpeed = 2000; w = 50; h = 60; attackRange = COMBAT.monsterAttackRange;
  }

  const edge = Math.floor(Math.random() * 4);
  let sx, sy;
  const margin = 80;
  if (edge === 0) { sx = -60; sy = Math.random() * (WORLD_H - 2 * margin) + margin; }
  else if (edge === 1) { sx = WORLD_W + 60; sy = Math.random() * (WORLD_H - 2 * margin) + margin; }
  else if (edge === 2) { sx = Math.random() * (WORLD_W - 2 * margin) + margin; sy = -60; }
  else { sx = Math.random() * (WORLD_W - 2 * margin) + margin; sy = WORLD_H + 60; }

  const newMonster = {
    type: spawnType,
    x: sx, y: sy,
    width: w, height: h,
    hp, maxHp: hp, attack: atk,
    attackSpeed: atkSpeed,
    attackRange: attackRange,
    attackTimer: 0, state: 'idle', stateTimer: 0,
    facing: 'left', frame: 0,
    targetX: hero.x + (Math.random() - 0.5) * 300,
    targetY: hero.y + (Math.random() - 0.5) * 200,
    entering: true,
    roamDx: 0, roamDy: 0, roamTimer: 0,
    smashCooldown: 0, smashState: 'none', smashTimer: 0,
    smashAngle: 0, smashX: 0, smashY: 0,
  };

  if (spawnType === 'treasure') {
    newMonster.fleeTimer = 0;
  }
  if (spawnType === 'goblinlord') {
    newMonster.isMiniBoss = true;
    newMonster.isBoss = true;
    newMonster.smashCooldown = 0;
    newMonster.smashState = 'none';
  }

  monsters.push(newMonster);
  wave = originalWave; // restore

  addChatMessage(`Spawned ${spawnType} (debug).`, 'system');
}

// ─── Distance ───────────────────────────────────────────────────────────────
function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Improved hit radius that considers both width and height.
// This makes tall or wide creatures have more accurate collision.
function getHitRadius(entity) {
  if (!entity) return 20;
  return Math.max(entity.width || 40, entity.height || 56) / 2;
}

// Survival timer helpers
function getSurvivalTimeSeconds() {
  if (!runStartTime) return 0;
  return Math.floor((Date.now() - runStartTime) / 1000);
}

function getSurvivalTimeFormatted() {
  const total = getSurvivalTimeSeconds();
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
}

function drawSurvivalTimer() {
  if (!runStartTime) return;
  ctx.save();
  ctx.font = 'bold 18px Courier New';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#88ddff';
  ctx.fillText(`⏱ ${getSurvivalTimeFormatted()}`, canvas.width / 2, 22);
  ctx.restore();
}

const HERO_ACCEL = 14;
const HERO_BRAKE = 18;
const HERO_MIN_MOVE_SPEED = 14;

function resetHeroMotion() {
  hero.vx = 0;
  hero.vy = 0;
  hero.isMoving = false;
}

// Dodge system (manual mode improvement)
let dodgeCooldown = 0;
const DODGE_COOLDOWN = 2800; // ms
const DODGE_INVULN_DURATION = 420; // ms
let dodgeInvulnTimer = 0;

let hitstop = 0; // frames of brief pause on heavy hits for impact

let lockedTarget = null; // manual lock-on target for better control

// Combo system for manual combat
let comboCount = 0;
let comboTimer = 0;
const COMBO_WINDOW = 1800; // ms to continue combo
const COMBO_ATTACK_SPEED_BONUS = 0.15;
const COMBO_DAMAGE_BONUS = 0.08; // additional damage per combo level

// Simple status effect system for better battle depth
// Statuses: { type: 'burn' | 'slow' | 'stun', duration: number (ms), value?: number }
hero.statuses = hero.statuses || [];

function applyStatus(target, type, duration, value = 0) {
  if (!target.statuses) target.statuses = [];
  // Remove existing same type to refresh
  target.statuses = target.statuses.filter(s => s.type !== type);
  target.statuses.push({ type, duration, value });
}

function performDodge() {
  const target = getNearestMonster();
  if (!target) return;

  dodgeCooldown = DODGE_COOLDOWN;
  dodgeInvulnTimer = DODGE_INVULN_DURATION;

  // Dash away from the nearest monster
  const dx = hero.x - target.x;
  const dy = hero.y - target.y;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;

  const dashDistance = 95;
  hero.x += (dx / d) * dashDistance;
  hero.y += (dy / d) * dashDistance;

  // Clamp to world bounds
  const margin = 40;
  hero.x = Math.max(margin, Math.min(WORLD_W - margin, hero.x));
  hero.y = Math.max(margin, Math.min(WORLD_H - margin, hero.y));

  hero.state = 'dodge';
  hero.stateTimer = 350;

  // Visuals
  spawnChargeDashTrail(hero.x, hero.y, hero.x - (dx / d) * 40, hero.y - (dy / d) * 40);
  triggerShake(3);
  addLog('Dodge!', 'info');
  playDodge();
}

function steerHero(dirX, dirY, targetSpeed, dt) {
  const dtSec = dt / 1000;
  const len = Math.sqrt(dirX * dirX + dirY * dirY);
  let targetVx = 0;
  let targetVy = 0;

  if (len > 0.001 && targetSpeed > 0) {
    targetVx = (dirX / len) * targetSpeed;
    targetVy = (dirY / len) * targetSpeed;
  }

  const rate = len > 0.001 ? HERO_ACCEL : HERO_BRAKE;
  const blend = 1 - Math.exp(-rate * dtSec);
  hero.vx += (targetVx - hero.vx) * blend;
  hero.vy += (targetVy - hero.vy) * blend;

  const speedNow = Math.sqrt(hero.vx * hero.vx + hero.vy * hero.vy);
  if (speedNow < HERO_MIN_MOVE_SPEED && len <= 0.001) {
    hero.vx = 0;
    hero.vy = 0;
  }

  hero.x += hero.vx * dtSec;
  hero.y += hero.vy * dtSec;

  const finalSpeed = Math.sqrt(hero.vx * hero.vx + hero.vy * hero.vy);
  hero.isMoving = finalSpeed > HERO_MIN_MOVE_SPEED;
  if (hero.isMoving) {
    hero.moveFrame += dtSec * (finalSpeed / 80);
    if (Math.abs(hero.vx) > 8) hero.facing = hero.vx > 0 ? 'right' : 'left';
    else if (hero.vy < -8) hero.facing = 'top';
    else if (hero.vy > 8 && hero.facing === 'top') hero.facing = 'right';
    spawnMovementDust(finalSpeed);

    // Footsteps in field
    footstepTimer -= dt;
    if (footstepTimer <= 0) {
      playFootstep();
      footstepTimer = 320 + Math.random() * 60;
    }
  } else {
    footstepTimer = 0;
  }
}

function spawnMovementDust(speedNow) {
  if (movementDust.length > 36) return;
  const dustChance = Math.min(0.32, speedNow / 900);
  if (Math.random() > dustChance) return;

  movementDust.push({
    x: hero.x - Math.sign(hero.vx || (hero.facing === 'right' ? 1 : -1)) * 18 + (Math.random() - 0.5) * 10,
    y: hero.y + 4 + (Math.random() - 0.5) * 4,
    vx: -hero.vx * 0.035 + (Math.random() - 0.5) * 0.8,
    vy: -0.3 - Math.random() * 0.4,
    life: 260,
    maxLife: 260,
    size: 4 + Math.random() * 5,
  });
}

function steerHeroToward(target, stopDistance, maxSpeed, dt) {
  const dx = target.x - hero.x;
  const dy = target.y - hero.y;
  const d = Math.sqrt(dx * dx + dy * dy);

  if (d <= stopDistance) {
    steerHero(0, 0, 0, dt);
    return false;
  }

  const desiredSpeed = Math.min(maxSpeed, Math.max(70, (d - stopDistance) * 3.2));
  steerHero(dx, dy, desiredSpeed, dt);
  return true;
}

function resetEncounterForArea() {
  monsters.length = 0;
  goldDrops.length = 0;
  goldPickups.length = 0;
  itemDrops.length = 0;
  crates.length = 0;
  deposits.length = 0;
  fireParticles.length = 0;
  fireballs.length = 0;
  movementDust.length = 0;
  clearEffects();
  battleState = 'fighting';
  spawnTimer = 0;
  hero.attackTimer = 0;
  hero.state = 'idle';
  hero.stateTimer = 0;
  spawnWave();
  updateCamera(0, true);
  updateHUD();

  // Seed a couple of mining deposits when entering a new area (field/cave)
  if ((currentArea === 'field' || currentArea === 'cave') && deposits.length === 0) {
    spawnDeposit('iron');
    if (Math.random() > 0.5) spawnDeposit('iron');
  }
}

function getAreaPortal() {
  return currentArea === AREA_FIELD ? CAVE_ENTRANCE : CAVE_EXIT;
}

function isNearAreaPortal() {
  return dist(hero, getAreaPortal()) <= AREA_INTERACT_RANGE;
}

function tryAreaTransition() {
  if (currentStage !== STAGE_GRASS_FIELD) return false;
  if (!isNearAreaPortal()) return false;

  if (currentArea === AREA_FIELD) {
    currentArea = AREA_CAVE;
    hero.x = CAVE_EXIT.x;
    hero.y = CAVE_EXIT.y + 80;
    resetHeroMotion();
    addLog(`${getDisplayName()} enters the cave dungeon.`, 'levelup');
  } else {
    currentArea = AREA_FIELD;
    hero.x = CAVE_ENTRANCE.x;
    hero.y = CAVE_ENTRANCE.y + 150;
    resetHeroMotion();
    addLog(`${getDisplayName()} returns to the field.`, 'info');
  }

  resetEncounterForArea();
  saveGame();
  return true;
}

function getNearestMonster() {
  // Prefer locked target if still valid
  if (lockedTarget && lockedTarget.hp > 0 && monsters.includes(lockedTarget)) {
    return lockedTarget;
  }
  lockedTarget = null;

  let nearest = null;
  let nearestDist = Infinity;
  for (const m of monsters) {
    if (m.hp <= 0) continue;
    const d = dist(hero, m);
    if (d < nearestDist) { nearest = m; nearestDist = d; }
  }
  return nearest;
}

// ─── Combat ─────────────────────────────────────────────────────────────────
const HERO_HIT_SOUND_DELAY = 90;
const HERO_ATTACK_ANIM_DURATION = 360;
const CRATE_HIT_SOUND_DELAY = 120;

function playSyncedSfx(fn, delayMs = 0) {
  const adjustedDelay = Math.max(0, delayMs / Math.max(0.5, speed));
  if (adjustedDelay === 0) {
    fn();
    return;
  }
  window.setTimeout(() => {
    if (!isGameOver) fn();
  }, adjustedDelay);
}

function damageMonster(monster, dmg, type = 'normal') {
  if (!monster || monster.hp <= 0) return false;

  // Wraith phases out of some attacks
  if (monster.type === 'wraith' && Math.random() < 0.35) {
    spawnDamageNumber(monster.x, monster.y - 100, 'MISS', 'info');
    return false;
  }
  monster.hp -= Math.max(1, Math.floor(dmg));
  monster.state = 'hurt';
  monster.stateTimer = type === 'skill' ? 300 : 150;
  spawnDamageNumber(monster.x, monster.y - 100, Math.max(1, Math.floor(dmg)), type);
  spawnHitEffect(monster.x, monster.y - 50, type);

  // Hitstop for big hits (improves battle impact)
  if (type === 'crit' || dmg > hero.attack * 1.8) {
    hitstop = Math.max(hitstop, 85);
    triggerShake(9);
  }

  if (monster.hp <= 0) {
    monsterKilled(monster);
    return true;
  }
  return false;
}

// Helper for Iron Armor set bonus: pick a different living monster (for bounce)
function getRandomOtherLivingMonster(exclude) {
  const candidates = monsters.filter(m => m && m.hp > 0 && m !== exclude);
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function heroAttack() {
  const monster = getNearestMonster();
  if (!monster) return;
  if (dist(hero, monster) > COMBAT.heroAttackRange) return;

  hero.state = 'attack';
  hero.stateTimer = playerClass === 'thief' ? 280 : HERO_ATTACK_ANIM_DURATION;

  // Fast forward lunge gives attacks a run-in impact instead of a static swing.
  const attackDx = monster.x - hero.x;
  const attackDy = monster.y - hero.y;
  const attackDist = Math.sqrt(attackDx * attackDx + attackDy * attackDy) || 1;
  const lunge = manualMode ? 26 : 16;
  hero.x += (attackDx / attackDist) * lunge;
  hero.y += (attackDy / attackDist) * lunge;
  hero.x = Math.max(40, Math.min(WORLD_W - 40, hero.x));
  hero.y = Math.max(40, Math.min(WORLD_H - 40, hero.y));
  hero.facing = attackDx < 0 ? 'left' : 'right';

  if (hero.isMoving) {
    spawnMovementDust(Math.max(MOVEMENT.chaseSpeed, Math.sqrt(hero.vx * hero.vx + hero.vy * hero.vy)));
  }

  // Degrade equipment durability
  degradeEquipment();

  // Combo system - increment on successful manual hit
  if (manualMode) {
    comboCount = Math.min(5, comboCount + 1);
    comboTimer = COMBO_WINDOW;
  }

  if (playerClass === 'thief') {
    // Dual dagger attack - two quick hits
    for (let i = 0; i < 2; i++) {
      const delay = i * 110 / Math.max(0.5, speed);
      window.setTimeout(() => {
        if (isGameOver || !monster || monster.hp <= 0) return;

        const crit = Math.random() < hero.critChance;
        let dmg = Math.floor(hero.attack * (0.75 + (comboCount * COMBO_DAMAGE_BONUS))) + Math.floor(Math.random() * 3);
        if (crit) dmg = Math.floor(dmg * hero.critMultiplier);
        dmg = Math.max(1, dmg);

        monster.hp -= dmg;
        monster.state = 'hurt';
        monster.stateTimer = 120;

        spawnDamageNumber(monster.x + (i - 0.5) * 12, monster.y - 100, dmg, crit ? 'crit' : 'normal');
        spawnHitEffect(monster.x, monster.y - 50, crit ? 'crit' : 'normal');

        if (crit) {
          triggerShake(3);
          playCritHit();
        } else {
          if (playerClass === 'thief') {
            playDaggerHit();
          } else {
            playSwordHit();
          }
        }

        if (monster.hp <= 0) monsterKilled(monster);
      }, delay);
    }

    // Small bounce chance for thief using Iron set (less frequent than knight to avoid spam)
    const sbThief = getSetBonus();
    if (sbThief.bounceChance > 0 && Math.random() < sbThief.bounceChance * 0.6) {
      const t2 = getRandomOtherLivingMonster(monster);
      if (t2) {
        const bDmg = Math.max(1, Math.floor(hero.attack * 0.45));
        t2.hp -= bDmg;
        t2.state = 'hurt';
        t2.stateTimer = 90;
        spawnDamageNumber(t2.x, t2.y - 88, bDmg, 'info');
      }
    }
  } else {
    // Normal knight attack
    const crit = Math.random() < hero.critChance;
    let dmg = hero.attack + Math.floor(Math.random() * 4);
    if (crit) dmg = Math.floor(dmg * hero.critMultiplier);
    dmg = Math.max(1, dmg);

    monster.hp -= dmg;
    monster.state = 'hurt';
    monster.stateTimer = 150;

    spawnDamageNumber(monster.x, monster.y - 100, dmg, crit ? 'crit' : 'normal');
    spawnHitEffect(monster.x, monster.y - 50, crit ? 'crit' : 'normal');

    if (crit) {
      triggerShake(6);
      showCombatText('CRITICAL!', '#ffdd00');
      playSyncedSfx(playCritHit, HERO_HIT_SOUND_DELAY);
    } else {
      if (playerClass === 'thief') {
        playDaggerHit();
      } else if (playerClass === 'wizard') {
        playMagicImpact();
      } else if (playerClass === 'archer') {
        playArrowHit();
      } else {
        playSyncedSfx(playSwordHit, HERO_HIT_SOUND_DELAY);
      }
    }

    if (monster.hp <= 0) monsterKilled(monster);

    // Iron Armor Set bounce (full 4pc): chance for attack to bounce to another enemy
    const sb = getSetBonus();
    if (sb.bounceChance > 0 && Math.random() < sb.bounceChance) {
      const target2 = getRandomOtherLivingMonster(monster);
      if (target2) {
        const bDmg = Math.max(1, Math.floor(dmg * 0.55));
        target2.hp -= bDmg;
        target2.state = 'hurt';
        target2.stateTimer = 110;
        spawnDamageNumber(target2.x + (Math.random()-0.5)*18, target2.y-95, bDmg, 'info');
        showCombatText('BOUNCE!', '#88ccff');
        if (target2.hp <= 0) monsterKilled(target2);
      }
    }
  }
}

function heroWhirlwind() {
  const targets = monsters.filter(m => m.hp > 0 && !m.entering && dist(hero, m) <= COMBAT.whirlwindRange + 35);
  if (targets.length === 0) {
    addLog('No monsters close enough for Whirlwind!', 'damage');
    return false;
  }

  hero.state = 'whirlwind';
  hero.stateTimer = 900;

  for (const monster of [...targets]) {
    const skillLevel = getEquippedSkillLevel('whirlwind');
    const base = 1.65;
    const dmgMult = base + (skillLevel - 1) * 0.32;
    const dmg = Math.floor(hero.attack * dmgMult) + Math.floor(Math.random() * (9 + skillLevel * 2));
    damageMonster(monster, dmg, 'skill');
  }

  // Rich new whirlwind visuals
  spawnImprovedWhirlwind(hero.x, hero.y);
  spawnAnimeSkillBurst(hero.x, hero.y, 'whirlwind', hero.facing);
  triggerShake(13);

  addLog(`WHIRLWIND! Hit ${targets.length} monster${targets.length === 1 ? '' : 's'}!`, 'skill');
  playWhirlwindSound();
  skillText = {
    text: '🌀 WHIRLWIND 🌀',
    age: 0,
    maxAge: 1050,
    x: canvas.width / 2,
    y: canvas.height * 0.27,
  };
  return true;
}

function heroChargeSkill() {
  const monster = getNearestMonster();
  if (!monster) {
    addLog('No target for Charge!', 'damage');
    return false;
  }

  const startX = hero.x;
  const startY = hero.y;
  const dx = monster.x - hero.x;
  const dy = monster.y - hero.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  const stopDistance = Math.min(48, len);

  // Spawn dramatic dash trail BEFORE teleporting
  spawnChargeDashTrail(startX, startY, monster.x, monster.y);
  playChargeWhoosh();

  hero.x = monster.x - (dx / len) * stopDistance;
  hero.y = monster.y - (dy / len) * stopDistance;
  hero.facing = monster.x > startX ? 'right' : 'left';
  hero.state = 'attack';
  hero.stateTimer = 520;

  // Extra dust on arrival
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    movementDust.push({
      x: startX + (hero.x - startX) * t + (Math.random() - 0.5) * 18,
      y: startY + (hero.y - startY) * t + 26 + Math.random() * 8,
      vx: (Math.random() - 0.5) * 2.2,
      vy: -0.6 - Math.random() * 1.4,
      life: 280 + Math.random() * 160,
      maxLife: 480,
      size: 3.5 + Math.random() * 4,
    });
  }

  const skillLevel = getEquippedSkillLevel('charge');
  const base = 2.55;
  const dmgMult = base + (skillLevel - 1) * 0.45;
  const dmg = Math.floor(hero.attack * dmgMult) + Math.floor(Math.random() * (12 + skillLevel * 3));
  damageMonster(monster, dmg, 'skill');

  // Big satisfying impact effect at landing spot
  spawnChargeImpact(hero.x, hero.y - 25);
  spawnAnimeSkillBurst(hero.x, hero.y, 'charge', hero.facing);
  triggerShake(14);

  playChargeImpact();
  addLog(`CHARGE! ${dmg} heavy damage!`, 'skill');
  skillText = {
    text: '⚡ CHARGE ⚡',
    age: 0,
    maxAge: 980,
    x: canvas.width / 2,
    y: canvas.height * 0.28,
  };
  return true;
}

function heroTripleSlashSkill() {
  const monster = getNearestMonster();
  if (!monster || dist(hero, monster) > COMBAT.heroAttackRange + 55) {
    addLog('No monster close enough for Triple Slash!', 'damage');
    return false;
  }

  hero.facing = monster.x > hero.x ? 'right' : 'left';
  hero.state = 'attack';
  hero.stateTimer = 760;
  let total = 0;

  const skillLevel = getEquippedSkillLevel('tripleSlash');
  const base = 0.92;
  const dmgMult = base + (skillLevel - 1) * 0.18;

  for (let i = 0; i < 3; i++) {
    const dmg = Math.floor(hero.attack * dmgMult) + Math.floor(Math.random() * (6 + skillLevel * 2));
    total += dmg;

    const delay = i * 130 / Math.max(0.5, speed);
    window.setTimeout(() => {
      if (isGameOver || monster.hp <= 0) return;

      damageMonster(monster, dmg, 'skill');
      playSwordHit();

      // Visual slash trail for each hit
      spawnTripleSlashTrail(hero.x + (hero.facing === 'right' ? 18 : -18), monster.y - 35, hero.facing, i);
      if (i === 0) spawnAnimeSkillBurst(monster.x, monster.y, 'tripleSlash', hero.facing);
    }, delay);
  }

  triggerShake(8);
  addLog(`TRIPLE SLASH! ${total} total damage!`, 'skill');
  playTripleSlash();
  skillText = {
    text: '🗡️ TRIPLE SLASH 🗡️',
    age: 0,
    maxAge: 980,
    x: canvas.width / 2,
    y: canvas.height * 0.28,
  };
  return true;
}

function heroShieldBash() {
  const monster = getNearestMonster();
  if (!monster) return;
  if (dist(hero, monster) > COMBAT.heroAttackRange * 1.3) return;

  // Strong AoE shield bash (improved balance)
  let dmg = Math.floor(hero.attack * 2.2) + Math.floor(Math.random() * 8);
  const crit = Math.random() < hero.critChance;
  if (crit) dmg = Math.floor(dmg * hero.critMultiplier);
  dmg = Math.max(1, dmg);

  monster.hp -= dmg;
  monster.state = 'hurt';
  monster.stateTimer = 400;
  hero.state = 'attack';
  hero.stateTimer = 400;

  spawnDamageNumber(monster.x, monster.y - 110, dmg, 'skill');
  spawnHitEffect(monster.x, monster.y - 50, 'skill');
  spawnChargeImpact(monster.x, monster.y - 35);
  spawnAnimeSkillBurst(monster.x, monster.y, 'bash', hero.facing);
  triggerShake(12);

  // Spawn fire particles at monster position
  for (let i = 0; i < 24; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * 3;
    fireParticles.push({
      x: monster.x + (Math.random() - 0.5) * 30,
      y: monster.y - 40 + (Math.random() - 0.5) * 30,
      vx: Math.cos(angle) * speed,
      vy: -1.5 - Math.random() * 3,
      life: 30 + Math.random() * 30,
      maxLife: 60,
      size: 3 + Math.random() * 5,
    });
  }
  // Fire trail from hero to monster
  const dx = monster.x - hero.x;
  const dy = monster.y - hero.y;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  for (let i = 0; i < 12; i++) {
    const t = i / 12;
    fireParticles.push({
      x: hero.x + dx * t + (Math.random() - 0.5) * 15,
      y: hero.y - 40 + dy * t + (Math.random() - 0.5) * 15,
      vx: (Math.random() - 0.5) * 2,
      vy: -2 - Math.random() * 2,
      life: 20 + Math.random() * 20,
      maxLife: 40,
      size: 2 + Math.random() * 4,
    });
  }

  addLog(`🛡️ SHIELD BASH! ${dmg} damage!`, 'skill');
  playShieldBash();
  hero.atb = 0; // Reset ATB

  // Show skill name on screen
  skillText = {
    text: '🛡️ SHIELD BASH 🛡️',
    age: 0,
    maxAge: 1500,
    x: canvas.width / 2,
    y: canvas.height * 0.3,
  };

  if (monster.hp <= 0) monsterKilled(monster);
}

// Improved ROSA Auto AI - uses new skills intelligently when in Auto mode
function autoUseSkills() {
  if (!skillSlots || skillSlots.length === 0) return;

  const nearbyCount = monsters.filter(m => m.hp > 0 && dist(hero, m) < 260).length;
  const nearest = getNearestMonster();
  if (!nearest) return;

  for (let i = 0; i < skillSlots.length; i++) {
    const slot = skillSlots[i];
    if (!slot || !slot.item || slot.cooldown > 0) continue;
    if (slot.item.type !== 'skill') continue;
    if (hero.mp < (slot.item.mpCost || 0)) continue;

    const id = slot.item.skillId;

    // Whirlwind when surrounded
    if (id === 'whirlwind' && nearbyCount >= 2) {
      useSkillSlot(i + 1);
      return;
    }

    // Charge on decently close single targets (good for burst)
    if (id === 'charge' && dist(hero, nearest) < 240) {
      useSkillSlot(i + 1);
      return;
    }

    // Triple Slash as strong single target finisher
    if (id === 'tripleSlash' && dist(hero, nearest) < COMBAT.heroAttackRange * 1.15) {
      useSkillSlot(i + 1);
      return;
    }
  }
}

function monsterAttack(monster) {
  if (!monster || monster.hp <= 0) return;
  if (dodgeInvulnTimer > 0) return; // Dodging grants brief invulnerability

  // Stun prevents monster from attacking
  const isStunned = monster.statuses && monster.statuses.some(s => s.type === 'stun');
  if (isStunned) return;

  const range = monster.attackRange || COMBAT.monsterAttackRange;
  if (dist(hero, monster) > range) return;

  // Shaman fires a fireball projectile instead of melee
  if (monster.type === 'shaman') {
    const dx = hero.x - monster.x;
    const dy = hero.y - monster.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = 250; // pixels/sec
    fireballs.push({
      x: monster.x,
      y: monster.y - 30,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      damage: monster.attack,
      size: 10,
      age: 0,
    });
    addLog('Shaman casts Fireball!', 'damage');
    return;
  }

  // Melee attack (mouse/goblin)
  if (dist(hero, monster) > COMBAT.monsterAttackRange) return;

  // Apply status effects from certain monsters (battle system improvement)
  if (monster.type === 'demon') {
    applyStatus(hero, 'burn', 2800, 5); // Burn DoT
  }
  if (monster.type === 'spider') {
    applyStatus(hero, 'slow', 2200); // Web slow
  }
  if (monster.type === 'banshee') {
    applyStatus(hero, 'slow', 1800); // Fear
  }
  if (monster.type === 'golem' && Math.random() < 0.25) {
    applyStatus(hero, 'stun', 900); // Golem heavy hit stuns
  }

  // Dodge check — Rosa avoids the attack entirely
  if (Math.random() < hero.dodgeChance) {
    spawnDamageNumber(hero.x, hero.y - 100, 'DODGE', 'heal');
    addLog(`${getDisplayName()} dodges the attack!`, 'info');
    showCombatText('DODGE!', '#44ffaa');
    playDodge();
    return;
  }

  // Parry check — Rosa blocks and counters
  if (Math.random() < hero.parryChance) {
    if (window.godMode) return;
    const blocked = Math.max(1, Math.floor(monster.attack * 0.3));
    hero.hp -= blocked;
    if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }

    // Counter damage to monster
    const counter = Math.floor(hero.attack * 0.5);
    monster.hp -= counter;
    monster.state = 'hurt';
    monster.stateTimer = 200;

    spawnDamageNumber(hero.x, hero.y - 100, blocked, 'monster');
    spawnDamageNumber(monster.x, monster.y - 100, counter, 'normal');
    spawnHitEffect(monster.x, monster.y - 50, 'normal');
    addLog(`${getDisplayName()} parries! Takes ${blocked}, counters for ${counter}!`, 'skill');
    showCombatText('PARRY!', '#88ccff');
    playParry();
    triggerShake(4);

    if (monster.hp <= 0) monsterKilled(monster);
    return;
  }

  // Normal hit (monster can crit too)
  const monsterCrit = Math.random() < 0.08; // 8% monster crit chance
  let dmg = Math.max(1, monster.attack - Math.floor(hero.defence * 0.4) + Math.floor(Math.random() * 3));
  if (monsterCrit) {
    dmg = Math.floor(dmg * 1.6);
    showCombatText('CRITICAL!', '#ff4444');
    triggerShake(5);
  }

  // Apply class passive damage reduction (e.g. Knight Bulwark)
  const dr = getDamageReduction();
  if (dr > 0) {
    dmg = Math.max(1, Math.floor(dmg * (1 - dr)));
  }

  if (window.godMode) {
    return; // God mode active
  }
  hero.hp -= dmg;
  if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }

  spawnDamageNumber(hero.x, hero.y - 100, dmg, monsterCrit ? 'crit' : 'monster');
  spawnHitEffect(hero.x, hero.y - 50, monsterCrit ? 'crit' : 'normal');
  playMonsterHit();
  if (dmg > 22 || monsterCrit) hitstop = Math.max(hitstop, monsterCrit ? 75 : 55);
  addLog(monsterCrit ? `Goblin CRITS for ${dmg}!` : `Goblin hits for ${dmg}`, 'damage');
}

function showCombatText(text, colour) {
  combatTexts.push({
    text,
    colour,
    age: 0,
    maxAge: 1000,
    x: canvas.width / 2 + (Math.random() - 0.5) * 100,
    y: canvas.height * 0.4 + (Math.random() - 0.5) * 40,
  });
}

// Small speech bubble above hero when using skills (flavor / "speaking")
function showHeroSpeech(text, duration = 1550) {
  if (!text) return;
  heroSpeechBubble = {
    text: text,
    age: 0,
    maxAge: duration,
  };
}

function getSkillSpeechBubbleText(skillId) {
  switch (skillId) {
    case 'charge':
      return ['Here I come!', 'Take this!', 'Charging!'][Math.floor(Math.random() * 3)];
    case 'whirlwind':
      return ['Spinning!', 'Round and round!', 'Whirlwind!'][Math.floor(Math.random() * 3)];
    case 'tripleSlash':
      return ['Three hits!', 'Slash slash slash!', 'Triple!'][Math.floor(Math.random() * 3)];
    default:
      return null;
  }
}

// Draw a simple speech bubble above the hero
function drawSpeechBubble(ctx, x, y, text, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;

  const fontSize = 11;
  ctx.font = `bold ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const textWidth = ctx.measureText(text).width;
  const paddingX = 7;
  const paddingY = 4;
  const bubbleW = Math.max(textWidth + paddingX * 2, 36);
  const bubbleH = fontSize + paddingY * 2;

  // Bubble body (rounded rectangle)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = 'rgba(30, 30, 30, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - bubbleW / 2, y - bubbleH, bubbleW, bubbleH, 5);
  ctx.fill();
  ctx.stroke();

  // Tail pointing down to hero
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.lineTo(x, y + 7);
  ctx.lineTo(x + 4, y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();
  ctx.stroke();

  // Text
  ctx.fillStyle = '#1a1a1a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - bubbleH / 2 + 1);

  ctx.restore();
}

function monsterKilled(monster) {
  hero.kills++;
  const isBoss = monster.isBoss;
  const expGain = isBoss
    ? (REWARDS.baseExp + REWARDS.expPerWave * (wave - 1)) * 5
    : REWARDS.baseExp + REWARDS.expPerWave * (wave - 1);
  const copperGain = isBoss
    ? (REWARDS.baseGold + REWARDS.goldPerWave * (wave - 1)) * 3.5
    : REWARDS.baseGold + REWARDS.goldPerWave * (wave - 1) * 1.15;
  hero.exp += expGain;

  // Drop copper on the ground at monster's position
  const numCoins = isBoss ? 5 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 3);
  const copperPerCoin = Math.ceil(copperGain / numCoins);

  // Small chance for Astral Essence from high waves (long-term incentive)
  if (wave >= 80 && Math.random() < 0.03 + Math.min(0.07, (wave - 80) * 0.001)) {
    const essenceDrop = 1 + Math.floor((wave - 70) / 25);
    astralEssence += essenceDrop;
    updateHeaderStats();
    addLog(`✨ +${essenceDrop} Astral Essence dropped!`, 'levelup');
  }
  for (let i = 0; i < numCoins; i++) {
    const value = i === numCoins - 1 ? copperGain - copperPerCoin * (numCoins - 1) : copperPerCoin;
    goldDrops.push({
      x: monster.x + (Math.random() - 0.5) * 60,
      y: monster.y + (Math.random() - 0.5) * 40,
      value,
      tier: getCoinTier(value),
      age: 0,
    });
  }

  addLog(isBoss ? `⭐ BOSS DEFEATED! +${expGain} EXP!` : `Defeated! +${expGain} EXP — Copper dropped!`, isBoss ? 'levelup' : 'info');
  if (isBoss) recordBossKill();

  // Mouse has 25% chance to drop Mouse Meat + small copper
  if (monster.type === 'mouse' && Math.random() < 0.25) {
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { name: 'Mouse Meat', icon: '🍖', type: 'consumable', effect: 'heal', value: 10, stackable: true, maxStack: 20, price: 5 },
      age: 0,
    });
    // Small direct currency so basic monsters feel rewarding
    goldDrops.push({
      x: monster.x + (Math.random() - 0.5) * 35,
      y: monster.y + (Math.random() - 0.5) * 25,
      value: 4 + Math.floor(Math.random() * 4),
      tier: 'copper',
      age: 0,
    });
    addLog('Mouse Meat dropped!', 'skill');
  }

  // Goblin fighters can also drop Rusted Short Sword
  if ((monster.type === 'goblin' || monster.type === 'fighter') && Math.random() < 0.10) {
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { name: 'Rusted Short Sword', icon: '🗡️', type: 'weapon', slot: 'mainhand', stats: { attack: 3 }, price: 20 },
      age: 0,
    });
    addLog('🗡️ Rusted Short Sword dropped!', 'skill');
  }

  // Shaman has 8% chance to drop Rusted Ring
  if (monster.type === 'shaman' && Math.random() < 0.08) {
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { name: 'Rusted Ring', icon: '💍', type: 'accessory', slot: 'ring1', stats: { defence: 1 }, price: 15 },
      age: 0,
    });
    addLog('💍 Rusted Ring dropped!', 'skill');
  }

  // Wolf has 15% chance to drop Wolf Leather + small copper
  if (monster.type === 'wolf' && Math.random() < 0.15) {
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { name: 'Wolf Leather', icon: '🧶', type: 'material', effect: null, value: 0, stackable: true, maxStack: 20, price: 8 },
      age: 0,
    });
    // Small direct currency so basic monsters feel rewarding
    goldDrops.push({
      x: monster.x + (Math.random() - 0.5) * 35,
      y: monster.y + (Math.random() - 0.5) * 25,
      value: 6 + Math.floor(Math.random() * 5),
      tier: 'copper',
      age: 0,
    });
    addLog('🧶 Wolf Leather dropped!', 'skill');
  }

  // Knight has 12% chance to drop rare gear (better than shop)
  if (monster.type === 'knight' && Math.random() < 0.12) {
    const knightDrops = [
      { name: 'Knight\'s Greatsword', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 14 }, price: 200, rarity: 'rare' },
      { name: 'Knight\'s Shield', icon: '🛡️', type: 'armor', slot: 'offhand', stats: { defence: 8 }, price: 180, rarity: 'rare' },
      { name: 'Knight\'s Helm', icon: '🪖', type: 'armor', slot: 'helmet', stats: { defence: 5 }, price: 150, rarity: 'rare' },
      { name: 'Knight\'s Plate', icon: '🦺', type: 'armor', slot: 'body', stats: { defence: 9 }, price: 250, rarity: 'rare' },
    ];
    const drop = knightDrops[Math.floor(Math.random() * knightDrops.length)];
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { ...drop },
      age: 0,
    });
    addLog(`💎 RARE DROP: ${drop.icon} ${drop.name}!`, 'levelup');
  }

  // Goblin Lord — guaranteed vicious themed high-tier drops + big currency
  if (monster.type === 'goblinlord' || monster.isMiniBoss) {
    if (monster.type === 'goblinlord') goblinLordKills = (goblinLordKills || 0) + 1;
    const lordDrops = [
      { name: "Goblin Lord's Spiked Mace", icon: '🔨', type: 'weapon', slot: 'mainhand', stats: { attack: 18 }, price: 380, tier: 'epic' },
      { name: 'Horned Crown of the Lord', icon: '👑', type: 'armor', slot: 'helmet', stats: { defence: 6, attack: 4 }, price: 320, tier: 'unique' },
      { name: 'Spiked Iron Plate', icon: '🛡️', type: 'armor', slot: 'body', stats: { defence: 11 }, price: 290, tier: 'epic' },
      { name: 'Bone-Crusher Gauntlets', icon: '🥊', type: 'armor', slot: 'offhand', stats: { defence: 5, attack: 6 }, price: 260, tier: 'rare' },
    ];
    const drop = lordDrops[Math.floor(Math.random() * lordDrops.length)];
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 35,
      y: monster.y + (Math.random() - 0.5) * 25,
      item: { ...drop },
      age: 0,
    });
    addLog(`👹 VICIOUS DROP: ${drop.icon} ${drop.name}!`, 'levelup');

    // Extra gold pile for defeating the Lord
    const lordGold = 180 + wave * 28;
    const n = 5 + Math.floor(Math.random() * 3);
    const per = Math.ceil(lordGold / n);
    for (let i = 0; i < n; i++) {
      const v = i === n-1 ? lordGold - per*(n-1) : per;
      goldDrops.push({ x: monster.x + (Math.random()-0.5)*90, y: monster.y + (Math.random()-0.5)*55, value: v, tier: getCoinTier(v), age: 0 });
    }
    addLog(`💰 +${currencyName(lordGold)} from Goblin Lord!`, 'levelup');

    // Also a gem
    if (typeof GEM_TYPES !== 'undefined' && GEM_TYPES.length) {
      const g = GEM_TYPES[Math.floor(Math.random() * GEM_TYPES.length)];
      itemDrops.push({
        x: monster.x + (Math.random() - 0.5) * 45,
        y: monster.y + (Math.random() - 0.5) * 35,
        item: { name: g.name, icon: g.icon, type: 'gem', stat: g.stat, value: g.value, price: g.price, stackable: true, maxStack: 10 },
        age: 0,
      });
      addLog(`💎 ${g.icon} ${g.name} gem dropped!`, 'skill');
    }
  }

  // Treasure Goblin drops a large pile of currency
  if (monster.type === 'treasure') {
    const bonusCopper = 100 + wave * 20;
    const numCoins = 8 + Math.floor(Math.random() * 5);
    const copperPerCoin = Math.ceil(bonusCopper / numCoins);
    for (let i = 0; i < numCoins; i++) {
      const value = i === numCoins - 1 ? bonusCopper - copperPerCoin * (numCoins - 1) : copperPerCoin;
      goldDrops.push({
        x: monster.x + (Math.random() - 0.5) * 100,
        y: monster.y + (Math.random() - 0.5) * 80,
        value,
        tier: getCoinTier(value),
        age: 0,
      });
    }
    addLog(`💰 Treasure Goblin defeated! +${currencyName(bonusCopper)}!`, 'levelup');
    showCombatText('💰 JACKPOT!', '#ffd700');
    triggerShake(8);
  }

  // Boss guaranteed rare/epic drop
  if (isBoss) {
    const bossDrops = [
      { name: 'Infernal Blade', icon: '🔥', type: 'weapon', slot: 'mainhand', stats: { attack: 20 }, price: 500, tier: 'epic' },
      { name: 'Aegis of the Fallen', icon: '🛡️', type: 'armor', slot: 'offhand', stats: { defence: 12 }, price: 450, tier: 'epic' },
      { name: 'Crown of Thorns', icon: '👑', type: 'armor', slot: 'helmet', stats: { attack: 5, defence: 7 }, price: 400, tier: 'unique' },
      { name: 'Dragonscale Armour', icon: '🐉', type: 'armor', slot: 'body', stats: { defence: 14 }, price: 600, tier: 'epic' },
      { name: 'Ring of the Ancients', icon: '💍', type: 'accessory', slot: 'ring1', stats: { attack: 4, defence: 4 }, price: 350, tier: 'magic' },
    ];
    const drop = bossDrops[Math.floor(Math.random() * bossDrops.length)];
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 40,
      y: monster.y + (Math.random() - 0.5) * 30,
      item: { ...drop },
      age: 0,
    });
    addLog(`⭐ EPIC DROP: ${drop.icon} ${drop.name}!`, 'levelup');

    // Boss also drops a random gem
    const gemDrop = GEM_TYPES[Math.floor(Math.random() * GEM_TYPES.length)];
    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 50,
      y: monster.y + (Math.random() - 0.5) * 40,
      item: { name: gemDrop.name, icon: gemDrop.icon, type: 'gem', stat: gemDrop.stat, value: gemDrop.value, price: gemDrop.price, stackable: true, maxStack: 10 },
      age: 0,
    });
    addLog(`💎 ${gemDrop.icon} ${gemDrop.name} gem dropped!`, 'skill');
  }

  // ─── IMPROVED DROPS: Small chance that scales with wave ────────────────────
  // Better early availability + solid late game rewards
  const baseDropChance = 0.15 + Math.min(0.32, (wave - 1) * 0.0045); // starts better, up to ~47%
  if (Math.random() < baseDropChance) {
    // Determine drop quality based on wave
    const roll = Math.random();
    let dropItem;

    if (wave >= 60 && roll < 0.15) {
      // High tier gear
      const highDrops = [
        { name: 'Enchanted Blade', icon: '🗡️', type: 'weapon', slot: 'mainhand', stats: { attack: 22 }, price: 650, tier: 'epic' },
        { name: 'Astral Plate', icon: '🛡️', type: 'armor', slot: 'body', stats: { defence: 16 }, price: 720, tier: 'epic' },
      ];
      dropItem = highDrops[Math.floor(Math.random() * highDrops.length)];
    } else if (wave >= 35 && roll < 0.35) {
      // Mid tier
      dropItem = { name: 'Steel Longsword', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 11 }, price: 180, tier: 'rare' };
    } else {
      // Reliable early-mid drops: potions or materials
      const commonDrops = [
        { name: 'Health Potion', icon: '❤️', type: 'consumable', effect: 'heal', value: 35, stackable: true, maxStack: 25, price: 12 },
        { name: 'Iron Ore', icon: '⛏️', type: 'material', stackable: true, maxStack: 30, price: 9 },
      ];
      dropItem = commonDrops[Math.floor(Math.random() * commonDrops.length)];
    }

    itemDrops.push({
      x: monster.x + (Math.random() - 0.5) * 38,
      y: monster.y + (Math.random() - 0.5) * 28,
      item: dropItem,
      age: 0,
    });
    addLog(`${dropItem.icon} ${dropItem.name} dropped!`, 'skill');
  }

  // ─── Monster-specific drops for new variants ───────────────────────────────
  if (monster.type === 'skeleton' && Math.random() < 0.18) {
    itemDrops.push({ x: monster.x + (Math.random()-0.5)*35, y: monster.y + (Math.random()-0.5)*25, item: { name: 'Bone Shard', icon: '🦴', type: 'material', stackable: true, maxStack: 30, price: 7 }, age: 0 });
    addLog('🦴 Bone Shard dropped!', 'skill');
  }
  if (monster.type === 'zombie' && Math.random() < 0.14) {
    itemDrops.push({ x: monster.x + (Math.random()-0.5)*35, y: monster.y + (Math.random()-0.5)*25, item: { name: 'Rotten Flesh', icon: '🥩', type: 'consumable', effect: 'heal', value: 18, stackable: true, maxStack: 20, price: 6 }, age: 0 });
    addLog('🥩 Rotten Flesh dropped!', 'skill');
  }
  if (monster.type === 'ogre' && Math.random() < 0.22) {
    const ogreDrop = { name: 'Ogre Club Fragment', icon: '🏏', type: 'weapon', slot: 'mainhand', stats: { attack: 9 }, price: 140, tier: 'rare' };
    itemDrops.push({ x: monster.x + (Math.random()-0.5)*35, y: monster.y + (Math.random()-0.5)*25, item: ogreDrop, age: 0 });
    addLog(`💎 ${ogreDrop.icon} ${ogreDrop.name} dropped!`, 'levelup');
  }
  if (monster.type === 'demon' && Math.random() < 0.16) {
    itemDrops.push({ x: monster.x + (Math.random()-0.5)*35, y: monster.y + (Math.random()-0.5)*25, item: { name: 'Infernal Ember', icon: '🔥', type: 'material', stackable: true, maxStack: 15, price: 22 }, age: 0 });
    addLog('🔥 Infernal Ember dropped!', 'skill');
  }

  // Remove dead monster from array
  const idx = monsters.indexOf(monster);
  if (idx !== -1) monsters.splice(idx, 1);

  // Special death effects for new monsters (improves battle variety)
  if (monster.type === 'slime') {
    const currentSize = monster.size || 1;
    if (currentSize > 1) {
      // Only large slimes split into smaller versions
      for (let i = 0; i < 2; i++) {
        const mini = {
          type: 'slime',
          size: currentSize - 1,
          x: monster.x + (Math.random() - 0.5) * 30,
          y: monster.y + (Math.random() - 0.5) * 30,
          width: 28, height: 26,
          hp: Math.floor(monster.maxHp * 0.4),
          maxHp: Math.floor(monster.maxHp * 0.4),
          attack: Math.max(2, Math.floor(monster.attack * 0.65)),
          attackSpeed: 1600,
          attackRange: COMBAT.monsterAttackRange,
          attackTimer: 200,
          state: 'idle', stateTimer: 0,
          facing: Math.random() > 0.5 ? 'left' : 'right',
          frame: 0,
          entering: false,
          roamDx: Math.random() * 2 - 1,
          roamDy: Math.random() * 2 - 1,
          roamTimer: 400,
          statuses: []
        };
        monsters.push(mini);
      }
      addLog('Slime split!', 'info');
    }
  }

  updateHUD();
  saveGame();
}

// ─── Game Over ──────────────────────────────────────────────────────────────
let isGameOver = false;

function triggerGameOver() {
  isGameOver = true;
  playGameOver();
  addLeaderboardEntry();
  updateScores();
  const goScreen = document.getElementById('game-over');
  const goInfo = document.getElementById('gameover-info');
  const goWave = document.getElementById('gameover-wave');
  const goLevel = document.getElementById('gameover-level');
  const goKills = document.getElementById('gameover-kills');
  const goGold = document.getElementById('gameover-gold');

  // Use the player's chosen name (set at character creation and synced to chat/social)
  const nameEl = document.getElementById('gameover-hero-name');
  if (nameEl) {
    nameEl.textContent = getDisplayName();
  }

  if (goWave) goWave.textContent = wave;
  if (goLevel) goLevel.textContent = hero.level;
  if (goKills) goKills.textContent = hero.kills;
  if (goGold) goGold.textContent = formatCurrency(hero.gold);
  goInfo.textContent = getCurrentUser()
    ? 'Your run was sent to the cloud Hall of Fame.'
    : 'Sign in with Google to record future runs in the cloud.';
  goScreen.classList.remove('hidden');
}

function restartGame() {
  isGameOver = false;
  document.getElementById('game-over').classList.add('hidden');
  gameStarted = false;   // Force class re-selection on restart

  // Immediately clear all threats so nothing can kill the hero during class selection
  monsters.length = 0;
  goldDrops.length = 0;
  itemDrops.length = 0;
  crates.length = 0;
  fireballs.length = 0;
  fireParticles.length = 0;
  hero.hp = 1; // Keep alive during selection
  battleState = 'victory'; // Stop combat

  // === CLASS SELECTION MODAL (shown every time on Restart) ===
  // Remove any previous one
  const prev = document.getElementById('class-select-overlay');
  if (prev) prev.remove();

  const overlay = document.createElement('div');
  overlay.id = 'class-select-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.93);display:flex;align-items:center;justify-content:center;z-index:999999;font-family:monospace';

  overlay.innerHTML = `
    <div style="background:#1a1f2e;border:4px solid #88aaff;border-radius:12px;padding:20px 28px;color:#eee;text-align:center;min-width:340px;box-shadow:0 0 60px rgba(100,160,255,0.5)">
      <div style="font-size:17px;font-weight:bold;color:#aaddff;margin-bottom:12px">Choose Your Class</div>
      
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
        <div onclick="window.__applyClass('knight')" style="cursor:pointer;border:2px solid #88aaff;padding:6px 8px;border-radius:6px;background:#222a3a;font-size:12px">
          <div style="font-size:20px">⚔️</div><strong>Knight</strong><br><small>Balanced • Tanky</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:6px 8px;border-radius:6px;background:#2a2218;font-size:12px">
          <div style="font-size:20px">🗡️🗡️</div><strong>Thief</strong><br><small>Dual Daggers • Fast</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:6px 8px;border-radius:6px;background:#2a1a3a;font-size:12px">
          <div style="font-size:20px">🪄</div><strong>Wizard</strong><br><small>Glass Cannon • Magic</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:6px 8px;border-radius:6px;background:#1a2a1a;font-size:12px">
          <div style="font-size:20px">🏹</div><strong>Archer</strong><br><small>Ranged • High Crit</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  window.__applyClass = function(cls) {
    playerClass = cls;

    const el = document.getElementById('class-select-overlay');
    if (el) el.remove();

    window.__applyClass = null;

    // Pick a map before resetting into the next run.
    openStageSelectionWindow({ resetRun: true });
  };
}

function openCharacterCreation() {
  // Remove old one if exists
  const old = document.getElementById('class-select-overlay');
  if (old) old.remove();

  const overlay = document.createElement('div');
  overlay.id = 'class-select-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.94);display:flex;align-items:center;justify-content:center;z-index:999999;font-family:monospace';

  overlay.innerHTML = `
    <div style="background:#1a1f2e;border:4px solid #88aaff;border-radius:14px;padding:26px 34px;color:#eee;text-align:center;min-width:420px;box-shadow:0 0 70px rgba(100,160,255,0.6)">
      <div style="font-size:12px;letter-spacing:3px;opacity:0.5;margin-bottom:2px">HIMECO QUEST</div>
      <div style="font-size:22px;font-weight:bold;color:#aaddff;margin-bottom:16px">Create Your Hero</div>

      <div style="margin-bottom:12px;text-align:left">
        <div style="font-size:13px;margin-bottom:4px;opacity:0.85">Adventurer Name <span style="opacity:0.5">(used in global chat)</span></div>
        <input id="hero-name-input" type="text" maxlength="16" placeholder="e.g. Thorne" 
               style="width:100%;background:#11161f;border:2px solid #445577;color:#ddd;padding:9px 11px;font-size:15px;border-radius:6px;outline:none;font-family:monospace">
        <div id="name-error" style="font-size:11px;color:#ff6666;height:15px;margin-top:2px"></div>
      </div>

      <div style="font-size:13px;margin-bottom:6px;opacity:0.85;text-align:left">Choose Your Class</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px" id="class-grid">
        <div data-class="knight" style="cursor:pointer;border:2px solid #445577;padding:8px 6px;border-radius:6px;background:#222a3a;transition:border .1s">
          <div style="font-size:22px">⚔️</div><strong>Knight</strong><br><small>Balanced • Tanky</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:8px 6px;border-radius:6px;background:#2a2218;">
          <div style="font-size:20px">🗡️🗡️</div><strong>Thief</strong><br><small>Dual Daggers • Fast</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:8px 6px;border-radius:6px;background:#2a1a3a;">
          <div style="font-size:22px">🪄</div><strong>Wizard</strong><br><small>Glass Cannon • Magic</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:8px 6px;border-radius:6px;background:#1a2a1a;">
          <div style="font-size:22px">🏹</div><strong>Archer</strong><br><small>Ranged • High Crit</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
      </div>

      <button id="begin-btn" disabled 
              style="width:100%;padding:11px 14px;font-size:15px;font-weight:bold;background:#2a4a6e;border:2px solid #88aaff;color:#fff;border-radius:6px;cursor:not-allowed;opacity:0.55">
        BEGIN YOUR ADVENTURE
      </button>
      <div style="font-size:10px;opacity:0.4;margin-top:8px">Your name appears in chat and on your hero</div>
    </div>
  `;

  document.body.appendChild(overlay);

  const input = overlay.querySelector('#hero-name-input');
  const errorEl = overlay.querySelector('#name-error');
  const beginBtn = overlay.querySelector('#begin-btn');
  const classGrid = overlay.querySelector('#class-grid');

  let selectedClass = null;

  function validate() {
    const name = input.value.trim();
    const nameValid = name.length >= 2 && name.length <= 16;
    if (!name) {
      errorEl.textContent = '';
    } else if (!nameValid) {
      errorEl.textContent = 'Name must be 2–16 characters';
    } else {
      errorEl.textContent = '';
    }
    const ready = nameValid && selectedClass;
    beginBtn.disabled = !ready;
    beginBtn.style.opacity = ready ? '1' : '0.55';
    beginBtn.style.cursor = ready ? 'pointer' : 'not-allowed';
  }

  input.addEventListener('input', validate);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !beginBtn.disabled) {
      beginBtn.click();
    }
  });

  // Class card selection (visual feedback)
  classGrid.querySelectorAll('[data-class]').forEach(card => {
    card.addEventListener('click', () => {
      classGrid.querySelectorAll('[data-class]').forEach(c => {
        c.style.border = '2px solid #445577';
      });
      card.style.border = '3px solid #aaddff';
      selectedClass = card.dataset.class;
      validate();
    });
  });

  beginBtn.addEventListener('click', () => {
    const rawName = input.value.trim();
    if (!rawName || rawName.length < 2) return;

    // Set chat name (this persists to localStorage and will be picked up by chat system)
    if (!setUsername(rawName)) {
      errorEl.textContent = 'Could not set name';
      return;
    }

    // SECURITY: Store only a normalized, display-safe player name.
    const sanitizedName = sanitizePlayerName(rawName);
    playerName = sanitizedName || 'Adventurer';
    localStorage.setItem('idle-hero-rosa-name', playerName);

    playerClass = selectedClass;
    overlay.remove();

    // Update chat header right away (even if initMultiplayerChat hasn't run yet)
    const header = document.querySelector('#chat-box .chat-header');
    if (header) {
      const count = (typeof getOnlineCount === 'function') ? getOnlineCount() : 0;
      const countText = count > 0 ? ` • ${count} online` : '';
      header.innerHTML = `Global Chat <span style="opacity:0.6;font-size:10px;">(${escapeHtml(playerName)}${escapeHtml(countText)})</span>`;
    }
    if (typeof updateChatHeader === 'function') {
      updateChatHeader();
    }

    // Choose a stage before launching the game.
    openStageSelectionWindow({ resetRun: true });
  });

  // Prefill with existing chat name (if any) for convenience
  try {
    const existing = localStorage.getItem('rosa-chat-username');
    if (existing) {
      input.value = existing;
      validate();
    }
  } catch {}

  // Auto focus the name field
  setTimeout(() => {
    input.focus();
    input.select();
  }, 80);
}

function isStageUnlocked(stageId) {
  return stageId === STAGE_GRASS_FIELD || !!stageProgress.stage2Unlocked || !!stageProgress.stage1Cleared;
}

function normalizeStageProgress(progress = {}) {
  const stage1Cleared = !!progress.stage1Cleared;
  return {
    stage1Cleared,
    stage2Unlocked: stage1Cleared || !!progress.stage2Unlocked,
  };
}

function openStageSelectionWindow({ resetRun = false, canClose = false } = {}) {
  const old = document.getElementById('stage-select-overlay');
  if (old) old.remove();

  const defaultStage = isStageUnlocked(currentStage) ? currentStage : STAGE_GRASS_FIELD;
  const overlay = document.createElement('div');
  overlay.id = 'stage-select-overlay';
  overlay.className = 'stage-select-overlay';
  overlay.dataset.selectedStage = defaultStage;

  overlay.innerHTML = `
    <div class="stage-select-content">
      ${canClose ? '<button id="stage-select-close" class="stage-select-close" aria-label="Close map selection">✕</button>' : ''}
      <div class="stage-select-kicker">Himeco Quest</div>
      <div class="stage-select-title">Choose Map</div>
      <div class="stage-select-grid">
        ${Object.values(STAGES).map(stage => {
          const unlocked = isStageUnlocked(stage.id);
          const cleared = stage.id === STAGE_GRASS_FIELD && stageProgress.stage1Cleared;
          const selected = stage.id === defaultStage;
          return `
            <button class="stage-card ${unlocked ? '' : 'locked'} ${selected ? 'selected' : ''}" data-stage="${stage.id}" aria-pressed="${selected ? 'true' : 'false'}" ${unlocked ? '' : 'disabled'}>
              <span class="stage-card-number">Stage ${stage.number}</span>
              <span class="stage-card-name">${stage.name}</span>
              <span class="stage-card-desc">${stage.subtitle}</span>
              <span class="stage-card-status">${unlocked ? (cleared ? 'Cleared' : 'Selectable') : 'Locked - clear Stage 1 Wave 60'}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="stage-select-footer">
        <button id="stage-select-confirm" class="stage-select-confirm">Confirm Map</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  overlay.querySelectorAll('[data-stage]').forEach(card => {
    card.addEventListener('click', () => {
      const stageId = card.dataset.stage;
      if (!isStageUnlocked(stageId)) return;
      overlay.dataset.selectedStage = stageId;
      overlay.querySelectorAll('[data-stage]').forEach(stageCard => {
        const isSelected = stageCard.dataset.stage === stageId;
        stageCard.classList.toggle('selected', isSelected);
        stageCard.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    });
  });

  overlay.querySelector('#stage-select-close')?.addEventListener('click', () => {
    overlay.remove();
  });

  overlay.querySelector('#stage-select-confirm')?.addEventListener('click', () => {
      const stageId = overlay.dataset.selectedStage || STAGE_GRASS_FIELD;
      overlay.remove();
      startStage(stageId, { resetRun });
  });
}

function startStage(stageId, { resetRun = false } = {}) {
  const selectedStage = isStageUnlocked(stageId) ? stageId : STAGE_GRASS_FIELD;
  currentStage = selectedStage;
  gameStarted = true;
  inTown = false;
  townScreen.classList.add('hidden');
  shopWindow?.classList.add('hidden');
  prestigeShopWindow?.classList.add('hidden');
  document.getElementById('btn-town').textContent = '🏘️ Town';
  playBgm('field');

  if (resetRun) {
    performFullResetWithCurrentClass();
    currentStage = selectedStage;
    addLog(`Stage ${STAGES[currentStage].number}: ${STAGES[currentStage].name}`, 'levelup');
    saveGame();
    return;
  }

  currentArea = AREA_FIELD;
  wave = 1;
  battleState = 'fighting';
  spawnTimer = 0;
  waveRespawnTimer = 0;
  hero.x = WORLD_W * 0.3;
  hero.y = WORLD_H * 0.5;
  resetHeroMotion();
  resetEncounterForArea();
  addLog(`Stage ${STAGES[currentStage].number}: ${STAGES[currentStage].name}`, 'levelup');
  saveGame();
}

function clearStageOneAndReturnToTown() {
  stageProgress.stage1Cleared = true;
  stageProgress.stage2Unlocked = true;
  currentArea = AREA_FIELD;
  battleState = 'victory';
  spawnTimer = 0;
  waveRespawnTimer = 0;
  monsters.length = 0;
  fireballs.length = 0;
  fireParticles.length = 0;
  movementDust.length = 0;
  clearEffects();
  addLog('Stage 1 cleared! Stage 2 is now unlocked.', 'levelup');
  saveGame();
  enterTown();
  showStageClearedPopup();
}

function showStageClearedPopup() {
  const old = document.getElementById('stage-clear-overlay');
  if (old) old.remove();

  const overlay = document.createElement('div');
  overlay.id = 'stage-clear-overlay';
  overlay.className = 'stage-clear-overlay';
  overlay.innerHTML = `
    <div class="stage-clear-content">
      <div class="stage-clear-title">Stage 1 cleared!</div>
      <p>Stage 1 cleared! You can now choose Stage 2.</p>
      <button id="stage-clear-ok" class="stage-clear-button">Continue</button>
    </div>
  `;
  document.body.appendChild(overlay);
  overlay.querySelector('#stage-clear-ok')?.addEventListener('click', () => {
    overlay.remove();
    openStageSelectionWindow({ resetRun: false });
  });
}

function openClassSelectionWindow() {
  // Remove old one if exists
  const old = document.getElementById('class-select-overlay');
  if (old) old.remove();

  const overlay = document.createElement('div');
  overlay.id = 'class-select-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;z-index:99999;font-family:monospace';

  overlay.innerHTML = `
    <div style="background:#1a1f2e;border:4px solid #88aaff;border-radius:12px;padding:24px 32px;color:#eee;text-align:center;min-width:380px;box-shadow:0 0 60px rgba(100,160,255,0.5)">
      <div style="font-size:13px;letter-spacing:2px;opacity:0.6;margin-bottom:4px">HIMECO QUEST</div>
      <div style="font-size:20px;font-weight:bold;color:#aaddff;margin-bottom:16px">Choose Your Class to Begin</div>
      
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:6px">
        <div onclick="window.__selectClassNow('knight')" style="cursor:pointer;border:2px solid #88aaff;padding:10px 8px;border-radius:6px;background:#222a3a">
          <div style="font-size:26px">⚔️</div><strong>Knight</strong><br><small>Balanced • Tanky</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:10px 8px;border-radius:6px;background:#2a2218">
          <div style="font-size:24px">🗡️🗡️</div><strong>Thief</strong><br><small>Dual Daggers • Fast</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:10px 8px;border-radius:6px;background:#2a1a3a">
          <div style="font-size:26px">🪄</div><strong>Wizard</strong><br><small>Glass Cannon • Magic</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
        <div style="cursor:not-allowed;opacity:0.4;border:2px solid #555;padding:10px 8px;border-radius:6px;background:#1a2a1a">
          <div style="font-size:26px">🏹</div><strong>Archer</strong><br><small>Ranged • High Crit</small><br><small style="color:#ff8888">(Disabled for now)</small>
        </div>
      </div>
      <div style="font-size:11px;opacity:0.5;margin-top:8px">Your choice shapes your playstyle and starting gear</div>
    </div>
  `;

  document.body.appendChild(overlay);

  window.__selectClassNow = function(cls) {
    playerClass = cls;
    const el = document.getElementById('class-select-overlay');
    if (el) el.remove();
    window.__selectClassNow = null;

    // Pick a stage before resetting into the next run.
    openStageSelectionWindow({ resetRun: true });
  };
}

// Always available helper: type this in browser console
// window.openClasses()
window.openClasses = window.openClasses || function() {
  openClassSelectionWindow();
};

function randomizeCaveEntrance() {
  const margin = 280;
  // Place it in the upper/mid part of the field for better exploration feel
  CAVE_ENTRANCE.x = margin + Math.random() * (WORLD_W - margin * 2);
  CAVE_ENTRANCE.y = margin + Math.random() * (WORLD_H * 0.55);

  // Cave exit is slightly offset inside the "cave" area
  CAVE_EXIT.x = CAVE_ENTRANCE.x + 20;
  CAVE_EXIT.y = CAVE_ENTRANCE.y + 70;
}

function performFullResetWithCurrentClass() {
  gameStarted = true;   // Game is now officially started (class chosen)
  randomizeCaveEntrance();

  const cls = PLAYER_CLASSES[playerClass];
  const passives = getClassPassiveBonuses(playerClass);

  // Reset hero position and stats based on class + passives
  hero.x = WORLD_W * 0.3;
  hero.y = WORLD_H * 0.5;
  hero.level = 1;
  hero.hp = Math.floor(cls.baseStats.hp * passives.hpMult);
  hero.maxHp = hero.hp;
  hero.mp = 100;
  hero.maxMp = 100 + passives.maxMpFlat;
  hero.mpRegen = 8 + passives.mpRegenFlat;
  hero.attack = Math.floor(cls.baseStats.attack * passives.attackMult);
  hero.defence = Math.floor(cls.baseStats.defence * passives.defenceMult);
  hero.critChance = cls.baseStats.critChance + passives.critChanceFlat;
  hero.critMultiplier = cls.baseStats.critMultiplier;
  hero.dodgeChance = cls.baseStats.dodgeChance;
  hero.parryChance = cls.baseStats.parryChance;

  hero.exp = 0;
  hero.expToNext = EXP_TABLE[0];
  hero.gold = 0;
  hero.kills = 0;
  hero.state = 'idle';
  hero.stateTimer = 0;
  hero.attackTimer = 0;
  hero.atb = 0;
  hero.facing = 'right';
  hero.moveFrame = 0;
  resetHeroMotion();
  heroSpeechBubble = null; // clear any speech bubble on reset

  // Starting weapon based on class
  const startingWeapon = playerClass === 'thief'
    ? { name: 'Rusty Daggers', icon: '🗡️', type: 'weapon', slot: 'mainhand', stats: { attack: 2 } }
    : { name: 'Rotten Wooden Club', icon: '🪵', type: 'weapon', slot: 'mainhand', stats: { attack: 1 } };

  equipment.mainhand = startingWeapon;
  equipment.helmet = null;
  equipment.necklace = null;
  equipment.body = null;
  equipment.hands = null;
  equipment.wrist = null;
  equipment.offhand = null;
  equipment.belt = null;
  equipment.legs = null;
  equipment.boots = null;
  equipment.ring1 = null;
  equipment.ring2 = null;
  equipment.accessory1 = null;
  equipment.accessory2 = null;
  equipment.trinket = null;

  applyEquipmentStats();

  // Reset world
  currentArea = AREA_FIELD;
  wave = 1;
  battleState = 'fighting';
  spawnTimer = 0;
  runStartTime = Date.now();   // Start fresh survival timer for this run
  monsters.length = 0;
  goldDrops.length = 0;
  goldPickups.length = 0;
  itemDrops.length = 0;
  crates.length = 0;
  inventory.length = 0;
  fireParticles.length = 0;
  fireballs.length = 0;
  movementDust.length = 0;
  fieldParticles.length = 0;
  claimedSkillLevels = [];
  skillPoints = 0;
  pendingSkillLevel = null;

  skillChoiceWindow.classList.add('hidden');
  skillSlots.forEach(slot => {
    slot.item = null;
    slot.cooldown = 0;
  });
  healSlot = null;

  spawnWave();
  updateCamera(0, true);
  updateHUD();
  updateSkillSlotUI();

  addLog(`You are now a ${cls.name}!`, 'levelup');
  addLog(`${getDisplayName()} enters the battlefield!`, 'info');
  addLog(`Wave ${wave}: ${getWaveTotalMonsterCount()} monsters appear in 2 batches!`, 'info');
}

// ─── Level Up ───────────────────────────────────────────────────────────────
function canLevelUp() { return hero.exp >= hero.expToNext && hero.level < EXP_TABLE.length; }

function doLevelUp() {
  if (!canLevelUp()) return;
  hero.exp -= hero.expToNext;
  hero.level++;
  hero.expToNext = EXP_TABLE[Math.min(hero.level - 1, EXP_TABLE.length - 1)];
  hero.maxHp += LEVEL_SCALING.hpPerLevel;
  hero.hp = hero.maxHp;
  hero.maxMp += 5;
  hero.mp = hero.maxMp;
  hero.attack += LEVEL_SCALING.attackPerLevel;
  hero.defence += LEVEL_SCALING.defencePerLevel;
  hero.critChance = Math.min(0.5, hero.critChance + LEVEL_SCALING.critPerLevel);
  hero.dodgeChance = Math.min(0.35, hero.dodgeChance + 0.005);
  hero.parryChance = Math.min(0.25, hero.parryChance + 0.004);
  applyEquipmentStats(); // recalculate with equipment bonus
  addLog(`LEVEL UP! Now Lv.${hero.level}!`, 'levelup');
  playLevelUp();
  triggerShake(4);
  if (hero.level % SKILL_REWARD_INTERVAL === 0 && !claimedSkillLevels.includes(hero.level)) {
    skillPoints++;
    claimedSkillLevels.push(hero.level);
    addLog(`You gained 1 Skill Point! (Total: ${skillPoints})`, 'levelup');
    updateSkillSlotUI();
  }
  updateHUD();
  saveGame();
}

// ─── Prestige System (Long-term Fun) ─────────────────────────────────────────
function canPrestige() {
  return wave >= PRESTIGE_MIN_WAVE; // Minimum requirement
}

function calculateEssenceGain() {
  // Essence based on how far the player progressed (improved for better long-term feel)
  const waveBonus = Math.floor(wave * 2.0);
  const levelBonus = Math.floor(hero.level * 2.8);
  const killBonus = Math.floor(hero.kills / 7);
  let total = waveBonus + levelBonus + killBonus;

  // Bonus from previous prestige investment
  total = Math.floor(total * (1 + permanentBonuses.essenceGain * 0.09));

  return Math.max(6, total);
}

function performPrestige() {
  if (!canPrestige()) {
    addChatMessage(`You need to reach at least Wave ${PRESTIGE_MIN_WAVE} to prestige.`, 'system');
    return;
  }

  const gained = calculateEssenceGain();

  // Apply permanent bonuses from current essence
  astralEssence += gained;
  updateHeaderStats();

  // Grant stronger permanent power based on total essence (better long-term progression)
  permanentBonuses.attack += Math.floor(gained * 0.10);
  permanentBonuses.defence += Math.floor(gained * 0.08);
  permanentBonuses.hp += Math.floor(gained * 1.25);
  permanentBonuses.critChance = Math.min(0.13, permanentBonuses.critChance + 0.0018);
  permanentBonuses.essenceGain += 1; // Future runs give more essence

  prestigeCount++;

  // Apply Prestige Milestones if newly reached
  Object.keys(PRESTIGE_MILESTONES).forEach(milestone => {
    const m = parseInt(milestone);
    if (prestigeCount === m) {
      const milestoneData = PRESTIGE_MILESTONES[m];
      if (permanentBonuses[milestoneData.bonus] !== undefined) {
        permanentBonuses[milestoneData.bonus] += milestoneData.value;
      }
      addLog(`🌟 Milestone Unlocked: ${milestoneData.name} — ${milestoneData.desc}`, 'levelup');
    }
  });

  // Full reset (similar to restart but keep prestige data)
  const previousClass = playerClass;

  // Reset hero
  hero.level = 1;
  hero.exp = 0;
  hero.expToNext = EXP_TABLE[0];
  hero.gold = 0;
  hero.kills = 0;
  hero.hp = HERO_BASE.hp + permanentBonuses.hp;
  hero.maxHp = hero.hp;
  hero.attack = HERO_BASE.attack + permanentBonuses.attack;
  hero.defence = HERO_BASE.defence + permanentBonuses.defence;
  hero.critChance = HERO_BASE.critChance + permanentBonuses.critChance;
  hero.mp = 100;
  hero.maxMp = 100;

  // Reset world & progress
  wave = 1;
  battleState = 'fighting';
  spawnTimer = 0;
  currentArea = AREA_FIELD;
  monsters.length = 0;
  goldDrops.length = 0;
  itemDrops.length = 0;
  crates.length = 0;
  deposits.length = 0;
  inventory.length = 0;
  claimedSkillLevels = [];
  skillPoints = 0;
  pendingSkillLevel = null;

  // Reset equipment & skills
  Object.keys(equipment).forEach(slot => equipment[slot] = null);
  skillSlots.forEach(slot => { slot.item = null; slot.cooldown = 0; });
  healSlot = null;
  heroSpeechBubble = null;

  // Re-apply class
  applyPlayerClass(previousClass);
  applyEquipmentStats();

  // UI cleanup
  skillChoiceWindow.classList.add('hidden');
  updateSkillSlotUI();
  updateHealSlotUI();
  updateHUD();

  addLog(`✨ PRESTIGE ${prestigeCount}! You gained ${gained} Astral Essence!`, 'levelup');
  addLog(`Permanent power increased. Your next run will be stronger.`, 'info');
  playLevelUp();
  triggerShake(8);

  updateTownButtons();
  saveGame();
}

// ─── Crate System ───────────────────────────────────────────────────────────
const CRATE_LOOT_TABLE = [
  // Common drops (60%)
  { weight: 15, item: { name: 'Health Potion', icon: '❤️', type: 'consumable', effect: 'heal', value: 30, stackable: true, maxStack: 20, price: 15 } },
  { weight: 10, item: { name: 'Greater Health Potion', icon: '💖', type: 'consumable', effect: 'heal', value: 80, stackable: true, maxStack: 20, price: 40 } },
  { weight: 10, item: { name: 'Mouse Meat', icon: '🍖', type: 'consumable', effect: 'heal', value: 10, stackable: true, maxStack: 20, price: 5 } },
  { weight: 10, item: { name: 'Wolf Leather', icon: '🧶', type: 'material', effect: null, value: 0, stackable: true, maxStack: 20, price: 8 } },
  { weight: 8, item: { name: 'Iron Sword', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 5 }, price: 50 } },
  { weight: 7, item: { name: 'Chainmail', icon: '🦺', type: 'armor', slot: 'body', stats: { defence: 5 }, price: 120 } },
  // Rare drops (30%)
  { weight: 6, item: { name: 'Flame Dagger', icon: '🔥', type: 'weapon', slot: 'mainhand', stats: { attack: 11 }, price: 120, rarity: 'rare' } },
  { weight: 5, item: { name: 'Frost Blade', icon: '❄️', type: 'weapon', slot: 'mainhand', stats: { attack: 13 }, price: 150, rarity: 'rare' } },
  { weight: 5, item: { name: 'Dragonhide Vest', icon: '🦺', type: 'armor', slot: 'body', stats: { defence: 10, attack: 2 }, price: 180, rarity: 'rare' } },
  { weight: 5, item: { name: 'Ring of Fortune', icon: '💍', type: 'accessory', slot: 'ring1', stats: { attack: 3, defence: 2 }, price: 160, rarity: 'rare' } },
  { weight: 4, item: { name: 'Knight\'s Greatsword', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 14 }, price: 200, rarity: 'rare' } },
  { weight: 5, item: { name: 'Boots of Haste', icon: '👢', type: 'armor', slot: 'boots', stats: { defence: 4 }, price: 90, rarity: 'rare' } },
  // Unique/Epic drops (very rare — 10%)
  { weight: 3, item: { name: 'Pandora\'s Edge', icon: '🌀', type: 'weapon', slot: 'mainhand', stats: { attack: 25 }, price: 600, rarity: 'epic' } },
  { weight: 2, item: { name: 'Celestial Robe', icon: '🌟', type: 'armor', slot: 'body', stats: { defence: 16, attack: 4 }, price: 700, rarity: 'epic' } },
  { weight: 2, item: { name: 'Eternity Band', icon: '💫', type: 'accessory', slot: 'ring1', stats: { attack: 6, defence: 6 }, price: 500, rarity: 'epic' } },
  { weight: 1, item: { name: 'Godslayer', icon: '⚡', type: 'weapon', slot: 'mainhand', stats: { attack: 35 }, price: 1000, tier: 'legendary' } },
  { weight: 1, item: { name: 'Immortal Plate', icon: '✨', type: 'armor', slot: 'body', stats: { defence: 22, attack: 6 }, price: 1200, tier: 'legendary' } },
  { weight: 1, item: { name: 'Ring of the Gods', icon: '🌈', type: 'accessory', slot: 'ring1', stats: { attack: 10, defence: 10 }, price: 900, tier: 'unique' } },
];

function rollCrateLoot() {
  const totalWeight = CRATE_LOOT_TABLE.reduce((sum, e) => sum + e.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const entry of CRATE_LOOT_TABLE) {
    roll -= entry.weight;
    if (roll <= 0) return { ...entry.item };
  }
  return { ...CRATE_LOOT_TABLE[0].item };
}

function spawnCrate() {
  if (crates.length >= MAX_CRATES) return;
  // Spawn at random position in the world (not too close to edges)
  const x = 200 + Math.random() * (WORLD_W - 400);
  const y = 200 + Math.random() * (WORLD_H - 400);
  crates.push({
    x, y,
    hp: 3, // takes 3 hits to break
    maxHp: 3,
    age: 0,
  });
}

function breakCrate(crate) {
  const loot = rollCrateLoot();
  itemDrops.push({
    x: crate.x + (Math.random() - 0.5) * 30,
    y: crate.y + (Math.random() - 0.5) * 20,
    item: loot,
    age: 0,
  });

  // Also drop some copper
  const copperAmount = 10 + Math.floor(Math.random() * 20);
  goldDrops.push({ x: crate.x, y: crate.y, value: copperAmount, tier: getCoinTier(copperAmount), age: 0 });

  const tier = getItemTier(loot);
  const tierLabel = tier.label ? `${tier.label.toUpperCase()} ` : '';
  const iconForTier = tier.label === 'Legendary' ? '🌈 ' : tier.label === 'Epic' ? '⭐ ' : tier.label === 'Magic' || tier.label === 'Rare' ? '💎 ' : '';
  addLog(`📦 Crate opened! ${iconForTier}${tierLabel}${loot.icon} ${loot.name}!`, tier.label === 'Legendary' || tier.label === 'Epic' ? 'levelup' : 'skill');

  // Remove crate
  const idx = crates.indexOf(crate);
  if (idx !== -1) crates.splice(idx, 1);
}

// ─── Deposit / Mining Nodes System ──────────────────────────────────────────
const DEPOSIT_TYPES = {
  iron: {
    name: 'Iron Deposit',
    icon: '⛏️',
    material: 'Iron Ore',
    dropMin: 5,
    dropMax: 9,
    hp: 18,
    size: 22,
    color: '#6b5a48',
    vein: '#c25a3a',
    sparkle: '#ffaa66',
  },
  // Ready for future expansion:
  // gold: { ... },
  // silver: { ... },
  // mithril: { ... },
  // thorium: { ... },
  // titanium: { ... },
};

function spawnDeposit(type = 'iron') {
  if (deposits.length >= MAX_DEPOSITS) return;
  if (!DEPOSIT_TYPES[type]) type = 'iron';

  const def = DEPOSIT_TYPES[type];

  // Find a reasonably open spot
  let x, y, attempts = 0;
  do {
    x = 180 + Math.random() * (WORLD_W - 360);
    y = 180 + Math.random() * (WORLD_H - 360);
    attempts++;
  } while (attempts < 12 && (
    dist({x, y}, hero) < 120 ||
    monsters.some(m => dist({x, y}, m) < 90) ||
    crates.some(c => dist({x, y}, c) < 70) ||
    deposits.some(d => dist({x, y}, d) < 85)
  ));

  deposits.push({
    x, y,
    type,
    hp: def.hp,
    maxHp: def.hp,
    age: Math.random() * 10000,
    hitTimer: 0,
  });
}

function breakDeposit(deposit) {
  const def = DEPOSIT_TYPES[deposit.type] || DEPOSIT_TYPES.iron;

  const amount = def.dropMin + Math.floor(Math.random() * (def.dropMax - def.dropMin + 1));

  for (let i = 0; i < amount; i++) {
    const spread = 28;
    itemDrops.push({
      x: deposit.x + (Math.random() - 0.5) * spread,
      y: deposit.y + (Math.random() - 0.5) * spread * 0.6,
      item: {
        name: def.material,
        icon: def.icon,
        type: 'material',
        stackable: true,
        maxStack: 30,
        price: 9,
      },
      age: 0,
    });
  }

  // Small copper bonus
  const bonusCopper = 8 + Math.floor(Math.random() * 15);
  goldDrops.push({
    x: deposit.x,
    y: deposit.y,
    value: bonusCopper,
    tier: getCoinTier(bonusCopper),
    age: 0,
  });

  addLog(`⛏️ Mined ${def.name}! +${amount} ${def.material}`, 'skill');
  triggerShake(3);

  // Remove deposit
  const idx = deposits.indexOf(deposit);
  if (idx !== -1) deposits.splice(idx, 1);

  // Schedule a respawn sometime later (feels alive)
  setTimeout(() => {
    if (!isGameOver && deposits.length < MAX_DEPOSITS) {
      spawnDeposit('iron');
    }
  }, 18000 + Math.random() * 22000);
}

// ─── Update ─────────────────────────────────────────────────────────────────
function update(dt) {
  if (isGameOver) return;
  const sdt = dt * speed;
  frame += sdt * 0.003;

  if (pendingSkillLevel !== null) {
    updateHUD();
    return;
  }

  if (!gameStarted) {
    updateHUD();
    return;
  }

  // Update skill slot cooldowns
  updateSkillSlotCooldowns(sdt);
  hero.mp = Math.min(hero.maxMp, hero.mp + hero.mpRegen * (sdt / 1000));
  updateHUD();

  // Auto-heal: prefer healSlot, then skill slots when HP below 30%
  if (gameSettings.autoHeal && hero.hp > 0 && hero.hp / hero.maxHp < 0.3) {
    if (healSlot && healSlot.item && (healSlot.item.qty || 0) > 0 &&
        healSlot.item.type === 'consumable' && healSlot.item.effect === 'heal' && healSlot.cooldown <= 0) {
      useHealSlot();
    } else {
      for (const slot of skillSlots) {
        if (slot.item && slot.item.type === 'consumable' && slot.item.effect === 'heal' && slot.cooldown <= 0) {
          useSkillSlot(slot.id);
          break;
        }
      }
    }
  }

  // Effects
  updateDamageNumbers(sdt);
  updateHitEffects(sdt);
  updateShake(sdt);
  updateWhirlwind(sdt);
  updateSkillEffects(sdt);

  // Ambient field particles (only in field)
  if (currentArea === AREA_FIELD && fieldParticles.length < 28) {
    if (Math.random() < 0.35) {
      const isDesertStage = currentStage === STAGE_DESERT;
      const type = isDesertStage ? 'sand' : (Math.random() < 0.55 ? 'firefly' : 'leaf');
      fieldParticles.push({
        x: hero.x + (Math.random() - 0.5) * 900,
        y: hero.y + (Math.random() - 0.5) * 700,
        vx: isDesertStage ? 0.8 + Math.random() * 1.8 : (Math.random() - 0.5) * 0.6,
        vy: isDesertStage ? -0.08 + Math.random() * 0.18 : (type === 'leaf' ? 0.4 + Math.random() * 0.6 : (Math.random() - 0.5) * 0.3),
        life: isDesertStage ? 260 + Math.random() * 220 : 420 + Math.random() * 380,
        type
      });
    }
  }

  // Update field particles
  for (let i = fieldParticles.length - 1; i >= 0; i--) {
    const p = fieldParticles[i];
    p.x += p.vx * (sdt / 16);
    p.y += p.vy * (sdt / 16);
    p.life -= sdt;

    if (p.type === 'firefly') {
      p.vx += (Math.random() - 0.5) * 0.08;
      p.vy += (Math.random() - 0.5) * 0.08;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    if (p.life <= 0) fieldParticles.splice(i, 1);
  }

  for (let i = movementDust.length - 1; i >= 0; i--) {
    const d = movementDust[i];
    d.life -= sdt;
    d.x += d.vx * (sdt / 16);
    d.y += d.vy * (sdt / 16);
    d.vy -= 0.015 * (sdt / 16);
    d.size *= 0.985;
    if (d.life <= 0 || d.size < 0.8) movementDust.splice(i, 1);
  }

  // Fire particles
  for (let i = fireParticles.length - 1; i >= 0; i--) {
    const p = fireParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy -= 0.05; // fire rises
    p.size *= 0.97;
    p.life--;
    if (p.life <= 0 || p.size < 0.5) fireParticles.splice(i, 1);
  }

  // Fireballs (shaman projectiles)
  for (let i = fireballs.length - 1; i >= 0; i--) {
    const fb = fireballs[i];
    fb.x += fb.vx * (sdt / 1000);
    fb.y += fb.vy * (sdt / 1000);
    fb.age += sdt;

    // Trail particles
    if (Math.random() < 0.4) {
      fireParticles.push({
        x: fb.x + (Math.random() - 0.5) * 8,
        y: fb.y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -1 - Math.random(),
        life: 15 + Math.random() * 10,
        maxLife: 25,
        size: 2 + Math.random() * 3,
      });
    }

    // Hit hero
    const dx = fb.x - hero.x;
    const dy = fb.y - hero.y;
    if (Math.sqrt(dx * dx + dy * dy) < 40) {
      // Dodge check (includes manual dodge invuln)
      if (dodgeInvulnTimer > 0 || Math.random() < hero.dodgeChance) {
        spawnDamageNumber(hero.x, hero.y - 100, 'DODGE', 'heal');
        showCombatText('DODGE!', '#44ffaa');
      } else {
        if (!window.godMode) {
          let dmg = Math.max(1, fb.damage - Math.floor(hero.defence * 0.3));
          hero.hp -= dmg;
          comboCount = 0; // reset combo on taking damage
          if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }
          spawnDamageNumber(hero.x, hero.y - 100, dmg, 'monster');
          spawnHitEffect(hero.x, hero.y - 50, 'crit');
          triggerShake(5);
          hitstop = Math.max(hitstop, 55);
          addLog(`Fireball hits for ${dmg}!`, 'damage');
        }
      }
      // Explode
      for (let j = 0; j < 10; j++) {
        const angle = Math.random() * Math.PI * 2;
        fireParticles.push({
          x: fb.x, y: fb.y,
          vx: Math.cos(angle) * (2 + Math.random() * 2),
          vy: Math.sin(angle) * (2 + Math.random() * 2) - 1,
          life: 20 + Math.random() * 15,
          maxLife: 35,
          size: 3 + Math.random() * 4,
        });
      }
      fireballs.splice(i, 1);
      continue;
    }

    // Remove if too old or out of world
    if (fb.age > 4000 || fb.x < -100 || fb.x > WORLD_W + 100 || fb.y < -100 || fb.y > WORLD_H + 100) {
      fireballs.splice(i, 1);
    }
  }

  // Skill text timer
  if (skillText) {
    skillText.age += sdt;
    if (skillText.age >= skillText.maxAge) skillText = null;
  }

  // Hero speech bubble timer
  if (heroSpeechBubble) {
    heroSpeechBubble.age += sdt;
    if (heroSpeechBubble.age >= heroSpeechBubble.maxAge) heroSpeechBubble = null;
  }

  // Combat texts timer
  for (let i = combatTexts.length - 1; i >= 0; i--) {
    combatTexts[i].age += sdt;
    combatTexts[i].y -= 0.3;
    if (combatTexts[i].age >= combatTexts[i].maxAge) combatTexts.splice(i, 1);
  }

  // State timers
  if (hero.stateTimer > 0) { hero.stateTimer -= sdt; if (hero.stateTimer <= 0) hero.state = 'idle'; }

  // Dodge timers
  if (dodgeCooldown > 0) dodgeCooldown -= sdt;
  if (dodgeInvulnTimer > 0) dodgeInvulnTimer -= sdt;

  // Combo decay
  if (comboTimer > 0) {
    comboTimer -= sdt;
    if (comboTimer <= 0) {
      comboCount = 0;
    }
  }

  // Tick status effects on hero
  if (hero.statuses && hero.statuses.length > 0) {
    for (let i = hero.statuses.length - 1; i >= 0; i--) {
      const s = hero.statuses[i];
      s.duration -= sdt;
      if (s.duration <= 0) {
        hero.statuses.splice(i, 1);
      } else if (s.type === 'burn') {
        // Apply burn damage over time
        const burnDmg = Math.max(1, Math.floor((s.value || 4) * (sdt / 1000)));
        hero.hp = Math.max(0, hero.hp - burnDmg);
        if (Math.random() < 0.3) {
          spawnDamageNumber(hero.x, hero.y - 80, burnDmg, 'monster');
        }
        if (hero.hp <= 0) {
          hero.hp = 0;
          triggerGameOver();
          return;
        }
      }
    }
  }

  const margin = 40;

  // Update all monsters
  for (const m of monsters) {
    if (m.stateTimer > 0) { m.stateTimer -= sdt; if (m.stateTimer <= 0) m.state = 'idle'; }
    m.frame += sdt * 0.003;

    // Tick status effects on monsters
    if (m.statuses && m.statuses.length > 0) {
      for (let i = m.statuses.length - 1; i >= 0; i--) {
        const s = m.statuses[i];
        s.duration -= sdt;
        if (s.duration <= 0) {
          m.statuses.splice(i, 1);
        }
      }
    }

    // Monster entering from off-screen
    if (m.entering) {
      const dx = m.targetX - m.x;
      const dy = m.targetY - m.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 15) {
        m.entering = false;
      } else {
        const spd = MOVEMENT.monsterEnterSpeed * (sdt / 1000);
        m.x += (dx / d) * spd;
        m.y += (dy / d) * spd;
        m.facing = dx > 0 ? 'right' : 'left';
      }
    }

    // Monster roaming
    if (m.hp > 0 && !m.entering) {
      // Treasure goblin flees from hero
      if (m.type === 'treasure') {
        const dx = m.x - hero.x;
        const dy = m.y - hero.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const fleeSpeed = 280 * (sdt / 1000); // very fast
        m.x += (dx / d) * fleeSpeed;
        m.y += (dy / d) * fleeSpeed;
        m.facing = dx > 0 ? 'right' : 'left';
        m.x = Math.max(margin, Math.min(WORLD_W - margin, m.x));
        m.y = Math.max(margin, Math.min(WORLD_H - margin, m.y));

        // Despawn after 15 seconds
        m.fleeTimer = (m.fleeTimer || 0) + sdt;
        if (m.fleeTimer > 15000) {
          const idx = monsters.indexOf(m);
          if (idx !== -1) monsters.splice(idx, 1);
          addLog('💨 Treasure Goblin escaped!', 'damage');
        }
      } else {
        // === Improved Monster AI ===
        const dToHero = dist(hero, m);
        const aggroRange = 460;

        // Apply slow status
        const slowStatus = m.statuses && m.statuses.find(s => s.type === 'slow');
        const slowMult = slowStatus ? 0.5 : 1;

        if (dToHero < aggroRange) {
          // Actively chase the hero
          const attackRange = m.attackRange || COMBAT.monsterAttackRange * 0.9;
          const chaseSpeed = (85 + Math.min(45, wave * 1.4)) * slowMult;

          if (dToHero > attackRange) {
            // Move toward hero
            const dx = hero.x - m.x;
            const dy = hero.y - m.y;
            const d = Math.sqrt(dx * dx + dy * dy) || 1;
            const spd = chaseSpeed * (sdt / 1000);
            m.x += (dx / d) * spd;
            m.y += (dy / d) * spd;
            m.facing = dx > 0 ? 'right' : 'left';
          } else {
            // In good attack range — face the hero, small random strafe
            m.facing = hero.x > m.x ? 'right' : 'left';

            // Light circling / micro adjustment so they don't stack perfectly
            m.roamTimer -= sdt;
            if (m.roamTimer <= 0) {
              const angle = Math.random() * Math.PI * 2;
              m.roamDx = Math.cos(angle) * 0.6;
              m.roamDy = Math.sin(angle) * 0.6;
              m.roamTimer = 450 + Math.random() * 650;
            }
            const strafeSpd = 22 * slowMult * (sdt / 1000);
            m.x += m.roamDx * strafeSpd;
            m.y += m.roamDy * strafeSpd;
          }
        } else {
          // Out of aggro range — casual roaming
          m.roamTimer -= sdt;
          if (m.roamTimer <= 0) {
            const angle = Math.random() * Math.PI * 2;
            m.roamDx = Math.cos(angle);
            m.roamDy = Math.sin(angle);
            m.roamTimer = 900 + Math.random() * 1600;
          }

          let spd = MOVEMENT.monsterRoamSpeed * 0.85 * slowMult * (sdt / 1000);
          m.x += m.roamDx * spd;
          m.y += m.roamDy * spd;
          m.facing = hero.x < m.x ? 'left' : 'right';
        }

        // Keep monsters inside world bounds
        m.x = Math.max(margin, Math.min(WORLD_W - margin, m.x));
        m.y = Math.max(margin, Math.min(WORLD_H - margin, m.y));
      }
    }

    // Harpy dive attack (fast close burst)
    if (m.type === 'harpy' && dist(hero, m) > 80 && dist(hero, m) < 280) {
      m.diveCooldown = (m.diveCooldown || 0) + sdt;
      if (m.diveCooldown > 3800) {
        m.diveCooldown = 0;
        m.isDiving = true;
        m.diveTimer = 650;
        addLog('Harpy dives!', 'damage');
      }
    }
    if (m.isDiving && m.diveTimer > 0) {
      m.diveTimer -= sdt;
      const dx = hero.x - m.x;
      const dy = hero.y - m.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const diveSpd = 380 * (sdt / 1000);
      m.x += (dx / d) * diveSpd;
      m.y += (dy / d) * diveSpd;
      if (dist(hero, m) < 35 && m.diveTimer > 100) {
        if (dodgeInvulnTimer <= 0) {
          const diveDmg = Math.floor(m.attack * 1.4);
          hero.hp -= diveDmg;
          if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }
          spawnDamageNumber(hero.x, hero.y - 100, diveDmg, 'crit');
          triggerShake(7);
        }
        m.isDiving = false;
      }
      if (m.diveTimer <= 0) m.isDiving = false;
    }

    // Minotaur special charge when far (improved battle system)
    if (m.type === 'troll') {
      m.regenTimer = (m.regenTimer || 0) + sdt;
      if (m.regenTimer > 2200 && m.hp < m.maxHp) {
        m.hp = Math.min(m.maxHp, m.hp + Math.floor(m.maxHp * 0.04));
        m.regenTimer = 0;
      }
    }

    if (m.type === 'cultist') {
      m.summonTimer = (m.summonTimer || 0) + sdt;
      if (m.summonTimer > 5200 && monsters.length < 80) {
        m.summonTimer = 0;
        // Summon a weak skeleton add
        const skel = {
          type: 'skeleton',
          x: m.x + (Math.random() - 0.5) * 60,
          y: m.y + (Math.random() - 0.5) * 40,
          width: 36, height: 52,
          hp: 35 + Math.floor(wave * 0.8), maxHp: 35 + Math.floor(wave * 0.8),
          attack: Math.max(3, Math.floor(4 + wave * 0.4)),
          attackSpeed: 1500,
          attackRange: COMBAT.monsterAttackRange,
          attackTimer: 200,
          state: 'idle', stateTimer: 0,
          facing: 'left', frame: 0,
          entering: false,
          roamDx: 0, roamDy: 0, roamTimer: 500,
          statuses: []
        };
        monsters.push(skel);
        addLog('Cultist summons a skeleton!', 'damage');
      }
    }

    if (m.type === 'minotaur' && dist(hero, m) > 220) {
      m.chargeCooldown = (m.chargeCooldown || 0) + sdt;
      if (m.chargeCooldown > 4500) {
        m.chargeCooldown = 0;
        m.chargeTargetX = hero.x;
        m.chargeTargetY = hero.y;
        m.isCharging = true;
        m.chargeTimer = 850;
        addLog('Minotaur charges!', 'damage');
      }
    }

    if (m.isCharging && m.chargeTimer > 0) {
      m.chargeTimer -= sdt;
      const dx = m.chargeTargetX - m.x;
      const dy = m.chargeTargetY - m.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const chargeSpd = 420 * (sdt / 1000);
      m.x += (dx / d) * chargeSpd;
      m.y += (dy / d) * chargeSpd;
      m.facing = dx > 0 ? 'right' : 'left';

      // Hit player if close during charge
      if (dist(hero, m) < 55 && m.chargeTimer > 200) {
        if (dodgeInvulnTimer <= 0) {
          const chargeDmg = Math.floor(m.attack * 1.8);
          hero.hp -= chargeDmg;
          if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }
          spawnDamageNumber(hero.x, hero.y - 100, chargeDmg, 'crit');
          triggerShake(10);
          addLog(`Minotaur charge hits for ${chargeDmg}!`, 'damage');
        }
        m.isCharging = false;
      }

      if (m.chargeTimer <= 0) m.isCharging = false;
    }

    // Goblin Knight smash attack (similar to knight boss)
    if (m.type === 'goblin_knight' && dist(hero, m) > 100 && dist(hero, m) < 300) {
      m.smashCooldown = (m.smashCooldown || 0) + sdt;
      if (m.smashCooldown > 5000) {
        m.smashCooldown = 0;
        m.smashState = 'charging';
        m.smashTimer = 600;
        m.smashAngle = Math.atan2(hero.y - m.y, hero.x - m.x);
        addLog('⚔️ Goblin Knight prepares a smash!', 'damage');
      }
    }

    // Goblin Knight smash execution
    if (m.type === 'goblin_knight' && m.smashState === 'charging') {
      m.smashTimer -= sdt;
      if (m.smashTimer <= 0) {
        m.smashState = 'smashing';
        m.smashTimer = 400;
        m.smashX = m.x;
        m.smashY = m.y;
      }
    }

    if (m.type === 'goblin_knight' && m.smashState === 'smashing') {
      m.smashTimer -= sdt;
      const coneRange = 180;
      const coneAngle = Math.PI / 3; // 60 degree cone

      // Check if hero is in smash cone
      const dx = hero.x - m.smashX;
      const dy = hero.y - m.smashY;
      const d = Math.sqrt(dx * dx + dy * dy);
      const heroAngle = Math.atan2(dy, dx);
      const angleDiff = Math.abs(heroAngle - m.smashAngle);
      const normalizedDiff = Math.min(angleDiff, Math.PI * 2 - angleDiff);

      if (d < coneRange && normalizedDiff < coneAngle && dodgeInvulnTimer <= 0) {
        const smashDmg = Math.floor(m.attack * 1.6);
        hero.hp -= smashDmg;
        if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }
        spawnDamageNumber(hero.x, hero.y - 100, smashDmg, 'crit');
        triggerShake(12);
        addLog(`⚔️ Goblin Knight smash hits for ${smashDmg}!`, 'damage');
        dodgeInvulnTimer = 300;
      }

      if (m.smashTimer <= 0) m.smashState = 'none';
    }
  }

  // Hero movement: manual or auto mode
  // Always read WASD input
  let mdx = 0, mdy = 0;
  if (fieldKeys['w']) mdy -= 1;
  if (fieldKeys['s']) mdy += 1;
  if (fieldKeys['a']) mdx -= 1;
  if (fieldKeys['d']) mdx += 1;
  if (mdx !== 0 && mdy !== 0) { mdx *= 0.707; mdy *= 0.707; }

  const hasPlayerInput = (mdx !== 0 || mdy !== 0);

  if (manualMode || hasPlayerInput) {
    // Manual movement or player override in auto mode
    steerHero(mdx, mdy, MOVEMENT.chaseSpeed, sdt);
  } else {
    // Pure Auto mode: AI movement (only if no WASD input)
    const target = getNearestMonster();
    if (battleState === 'fighting' && target) {
      const d = dist(hero, target);
      const isRangedClass = (playerClass === 'wizard' || playerClass === 'archer');

      if (isRangedClass) {
        // Ranged classes try to keep medium distance
        const idealRange = COMBAT.heroAttackRange * 1.1;
        if (d < COMBAT.heroAttackRange * 0.7) {
          // Too close - kite away
          const awayX = hero.x - (target.x - hero.x);
          const awayY = hero.y - (target.y - hero.y);
          steerHeroToward({x: awayX, y: awayY}, 80, MOVEMENT.chaseSpeed * 0.9, sdt);
        } else if (d > idealRange) {
          steerHeroToward(target, idealRange * 0.95, MOVEMENT.chaseSpeed, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
          hero.facing = target.x > hero.x ? 'right' : 'left';
        }
      } else {
        // Melee classes (Knight/Thief) close the gap
        if (d > COMBAT.heroAttackRange) {
          steerHeroToward(target, COMBAT.heroAttackRange * 0.9, MOVEMENT.chaseSpeed, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
          hero.facing = target.x > hero.x ? 'right' : 'left';
        }
      }
    } else if (battleState === 'victory') {
      if (goldDrops.length > 0) {
        let nearest = goldDrops[0];
        let nearestDist = Math.sqrt((hero.x - nearest.x) ** 2 + (hero.y - nearest.y) ** 2);
        for (let i = 1; i < goldDrops.length; i++) {
          const d2 = Math.sqrt((hero.x - goldDrops[i].x) ** 2 + (hero.y - goldDrops[i].y) ** 2);
          if (d2 < nearestDist) { nearest = goldDrops[i]; nearestDist = d2; }
        }
        if (nearestDist > 30) {
          steerHeroToward(nearest, 30, MOVEMENT.chaseSpeed * 0.8, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
        }
      } else if (crates.length > 0) {
        // Chase nearest crate
        let nearestCrate = crates[0];
        let nearestCrateDist = Math.sqrt((hero.x - nearestCrate.x) ** 2 + (hero.y - nearestCrate.y) ** 2);
        for (let i = 1; i < crates.length; i++) {
          const d2 = Math.sqrt((hero.x - crates[i].x) ** 2 + (hero.y - crates[i].y) ** 2);
          if (d2 < nearestCrateDist) { nearestCrate = crates[i]; nearestCrateDist = d2; }
        }
        if (nearestCrateDist > COMBAT.heroAttackRange * 0.8) {
          steerHeroToward(nearestCrate, COMBAT.heroAttackRange * 0.8, MOVEMENT.chaseSpeed * 0.7, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
        }
      } else {
        hero.roamTimer -= sdt;
        if (hero.roamTimer <= 0) {
          const angle = Math.random() * Math.PI * 2;
          hero.roamDx = Math.cos(angle);
          hero.roamDy = Math.sin(angle);
          hero.roamTimer = 800 + Math.random() * 1500;
          hero.facing = hero.roamDx > 0 ? 'right' : 'left';
        }
        steerHero(hero.roamDx, hero.roamDy, MOVEMENT.roamSpeed, sdt);
      }
    } else if (battleState === 'fighting') {
      // Fighting state but no living monsters remain.
      // The hero must actively seek out any leftover gold/crates so the safety net
      // can eventually see a clean field (goldDrops.length===0 && crates.length===0)
      // and advance to the next wave. Without this, the hero stops and the game can
      // get stuck with no monsters and uncollected loot.
      if (goldDrops.length > 0) {
        let nearest = goldDrops[0];
        let nearestDist = Math.sqrt((hero.x - nearest.x) ** 2 + (hero.y - nearest.y) ** 2);
        for (let i = 1; i < goldDrops.length; i++) {
          const d2 = Math.sqrt((hero.x - goldDrops[i].x) ** 2 + (hero.y - goldDrops[i].y) ** 2);
          if (d2 < nearestDist) { nearest = goldDrops[i]; nearestDist = d2; }
        }
        if (nearestDist > 30) {
          steerHeroToward(nearest, 30, MOVEMENT.chaseSpeed * 0.8, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
        }
      } else if (crates.length > 0) {
        // Chase nearest crate so the auto-attack code can break it
        let nearestCrate = crates[0];
        let nearestCrateDist = Math.sqrt((hero.x - nearestCrate.x) ** 2 + (hero.y - nearestCrate.y) ** 2);
        for (let i = 1; i < crates.length; i++) {
          const d2 = Math.sqrt((hero.x - crates[i].x) ** 2 + (hero.y - crates[i].y) ** 2);
          if (d2 < nearestCrateDist) { nearestCrate = crates[i]; nearestCrateDist = d2; }
        }
        if (nearestCrateDist > COMBAT.heroAttackRange * 0.8) {
          steerHeroToward(nearestCrate, COMBAT.heroAttackRange * 0.8, MOVEMENT.chaseSpeed * 0.7, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
        }
      } else if (itemDrops.length > 0) {
        // Also go pick up stray item drops
        let nearestItem = itemDrops[0];
        let nearestItemDist = Math.sqrt((hero.x - nearestItem.x) ** 2 + (hero.y - nearestItem.y) ** 2);
        for (let i = 1; i < itemDrops.length; i++) {
          const d2 = Math.sqrt((hero.x - itemDrops[i].x) ** 2 + (hero.y - itemDrops[i].y) ** 2);
          if (d2 < nearestItemDist) { nearestItem = itemDrops[i]; nearestItemDist = d2; }
        }
        if (nearestItemDist > 40) {
          steerHeroToward(nearestItem, 40, MOVEMENT.chaseSpeed * 0.7, sdt);
        } else {
          steerHero(0, 0, 0, sdt);
        }
      } else {
        // Field is already clean — safety net should fire on the next tick.
        steerHero(0, 0, 0, sdt);
      }
    } else {
      steerHero(0, 0, 0, sdt);
    }
  }

  // Clamp hero to world
  const clampedHeroX = Math.max(margin, Math.min(WORLD_W - margin, hero.x));
  const clampedHeroY = Math.max(margin, Math.min(WORLD_H - margin, hero.y));
  if (clampedHeroX !== hero.x) hero.vx = 0;
  if (clampedHeroY !== hero.y) hero.vy = 0;
  hero.x = clampedHeroX;
  hero.y = clampedHeroY;

  // Separation (hero vs all monsters) — improved hitbox awareness
  for (const m of monsters) {
    if (m.hp <= 0) continue;
    const dx = hero.x - m.x;
    const dy = hero.y - m.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;

    const heroR = getHitRadius(hero);
    const monsterR = getHitRadius(m);
    const minDist = heroR + monsterR + SEPARATION.minGap;

    if (d < minDist) {
      const push = SEPARATION.pushStrength * (sdt / 1000);
      hero.x += (dx / d) * push * 0.5;
      hero.y += (dy / d) * push * 0.5;
      m.x -= (dx / d) * push * 0.5;
      m.y -= (dy / d) * push * 0.5;
    }
  }

  hero.x = Math.max(margin, Math.min(WORLD_W - margin, hero.x));
  hero.y = Math.max(margin, Math.min(WORLD_H - margin, hero.y));

  // Basic monster-monster separation (prevents stacking in dense waves)
  for (let i = 0; i < monsters.length; i++) {
    const m1 = monsters[i];
    if (m1.hp <= 0) continue;
    for (let j = i + 1; j < monsters.length; j++) {
      const m2 = monsters[j];
      if (m2.hp <= 0) continue;

      const dx = m1.x - m2.x;
      const dy = m1.y - m2.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;

      const r1 = getHitRadius(m1);
      const r2 = getHitRadius(m2);
      const minDist = r1 + r2 + SEPARATION.minGap * 0.6; // slightly tighter between monsters

      if (d < minDist) {
        const push = SEPARATION.pushStrength * 0.6 * (sdt / 1000);
        m1.x += (dx / d) * push;
        m1.y += (dy / d) * push;
        m2.x -= (dx / d) * push;
        m2.y -= (dy / d) * push;
      }
    }
  }

  // Combat (hero attacks nearest, all monsters attack hero)
  if (battleState === 'fighting' && getLivingMonsterCount() > 0) {
    hero.attackTimer += sdt;

    let attackSpeed = COMBAT.heroAttackSpeed;
    if (manualMode && comboCount > 0) {
      const bonus = Math.min(0.45, comboCount * COMBO_ATTACK_SPEED_BONUS);
      attackSpeed = Math.max(420, attackSpeed * (1 - bonus));
    }

    if (hero.attackTimer >= attackSpeed) {
      hero.attackTimer = 0;
      heroAttack();
    }
    if (hero.atb < hero.atbMax) {
      hero.atb += hero.atbSpeed * (sdt / 1000);
      if (hero.atb > hero.atbMax) hero.atb = hero.atbMax;
    }
    // Auto mode: shield bash automatically when ATB full
    if (!manualMode && hero.atb >= hero.atbMax) {
      heroShieldBash();
    }

    // Improved ROSA AI: intelligently use equipped skills in auto mode
    if (!manualMode) {
      autoUseSkills();
    }
    // Each monster attacks independently
    for (const m of monsters) {
      if (m.hp <= 0 || m.entering) continue;

      // Knight / Goblin Lord smash special attack (vicious for Lord)
      if (m.type === 'knight' || m.type === 'goblinlord') {
        m.smashCooldown += sdt;

        // Telegraph phase — show red cone
        if (m.smashState === 'telegraph') {
          m.smashTimer -= sdt;
          if (m.smashTimer <= 0) {
            m.smashState = 'slam';
            m.smashTimer = 300;
          }
          continue; // Don't normal attack during telegraph
        }

        // Slam phase — deal damage in cone
        if (m.smashState === 'slam') {
          m.smashTimer -= sdt;
          if (m.smashTimer > 250) { // Hit on first frame
            // Check if hero is in cone
            const dx = hero.x - m.smashX;
            const dy = hero.y - m.smashY;
            const d = Math.sqrt(dx * dx + dy * dy);
            const angleToHero = Math.atan2(dy, dx);
            let angleDiff = angleToHero - m.smashAngle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

            if (d < 160 && Math.abs(angleDiff) < 0.7) {
              if (hero.dodgeChance && Math.random() < hero.dodgeChance) {
                showCombatText('DODGE!', '#44ffaa');
              } else {
                const isGoblinLord = m.type === 'goblinlord';
                // Wave 10 Goblin Lord has a much gentler smash (first mini-boss should be fair)
                const smashMult = isGoblinLord
                  ? (m.spawnedAtWave === 10 ? 2.15 : 3.1)
                  : 2.5;
                const dmg = Math.floor(m.attack * smashMult) + Math.floor(Math.random() * 5);
                hero.hp -= dmg;
                if (hero.hp <= 0) { hero.hp = 0; triggerGameOver(); return; }
                spawnDamageNumber(hero.x, hero.y - 100, dmg, 'crit');
                spawnHitEffect(hero.x, hero.y - 50, 'crit');
                triggerShake(10);
                const smashName = m.type === 'goblinlord' ? 'Goblin Lord' : 'Knight';
                addLog(`${smashName} SMASH hits for ${dmg}!`, 'damage');
                showCombatText('SMASH!', '#ff4400');
                playSmash();
              }
            }
            // Spawn ground crack particles
            for (let i = 0; i < 8; i++) {
              const a = m.smashAngle - 0.6 + Math.random() * 1.2;
              const r = 30 + Math.random() * 100;
              fireParticles.push({
                x: m.smashX + Math.cos(a) * r,
                y: m.smashY + Math.sin(a) * r,
                vx: Math.cos(a) * 1.5, vy: -1 - Math.random() * 2,
                life: 20 + Math.random() * 15, maxLife: 35,
                size: 3 + Math.random() * 3,
              });
            }
          }
          if (m.smashTimer <= 0) {
            m.smashState = 'none';
            m.smashCooldown = 0;
          }
          continue;
        }

        // Initiate smash every 5 seconds if in range
        if (m.smashCooldown >= 5000 && dist(hero, m) < 200) {
          m.smashState = 'telegraph';
          m.smashTimer = 1000; // 1 sec warning
          m.smashX = m.x;
          m.smashY = m.y;
          m.smashAngle = Math.atan2(hero.y - m.y, hero.x - m.x);
          const prepName = m.type === 'goblinlord' ? 'Goblin Lord' : 'Knight';
          addLog(`${prepName} prepares to SMASH!`, 'damage');
          continue;
        }
      }

      let attackSpeed = m.attackSpeed;

      // Slow status also slows attack rate
      const slowStatus = m.statuses && m.statuses.find(s => s.type === 'slow');
      if (slowStatus) {
        attackSpeed *= 1.8; // attacks much slower when slowed
      }

      m.attackTimer += sdt;
      if (m.attackTimer >= attackSpeed) {
        m.attackTimer = 0;
        monsterAttack(m);
      }
    }
  }

  // Respawn wave - reliable check (only if the game has actually started)
  if (battleState === 'victory' && gameStarted) {
    spawnTimer -= sdt;
    if (spawnTimer <= 0) {
      spawnWave();
      battleState = 'fighting';
      addLog(`Wave ${wave}: ${getWaveTotalMonsterCount()} monsters appear in 2 batches!`, 'info');
      updateHUD();
    }
  }

  // Each numbered wave has a second farm batch. The wave only completes after both batches are cleared.
  if (battleState === 'fighting' && gameStarted && getLivingMonsterCount() === 0 && waveBatchIndex < 2) {
    spawnSecondWaveBatch();
    updateHUD();
  }

  // Safety net: the reliable way to advance waves.
  // Triggers as soon as there are no living monsters left (in fighting state).
  // This guarantees monsters keep respawning no matter what loot/crates are left on the ground.
  // The hero's post-wave seeking logic (above) + auto-loot will still try to clean up during the delay.
  if (battleState === 'fighting' && gameStarted && getLivingMonsterCount() === 0 && waveBatchIndex >= 2) {
    const completedWave = wave;
    if (currentStage === STAGE_GRASS_FIELD && completedWave >= STAGE_CLEAR_WAVE && !stageProgress.stage1Cleared) {
      clearStageOneAndReturnToTown();
      updateHUD();
      return;
    }
    wave++;
    battleState = 'victory';
    spawnTimer = COMBAT.respawnDelay;
    waveRespawnTimer = 0; // Reset respawn timer for next wave
    hero.hp = Math.min(hero.maxHp, hero.hp + Math.floor(hero.maxHp * COMBAT.healPercent));
    addLog(`Wave ${completedWave} cleared! Preparing wave ${wave}...`, 'levelup');
    updateHUD();
    if (inTown) updateTownButtons();
  }

  // Currency pickup — Rosa auto-collects nearby coins when auto-loot is enabled
  for (let i = goldDrops.length - 1; i >= 0; i--) {
    const coin = goldDrops[i];
    coin.age += sdt;
    const dx = hero.x - coin.x;
    const dy = hero.y - coin.y;
    const d = Math.sqrt(dx * dx + dy * dy);

    if (!gameSettings.autoLoot) continue;

    // Magnet effect: coins drift toward hero when close
    if (d > 0 && d < 120) {
      const pullSpeed = 200 * (sdt / 1000);
      coin.x += (dx / d) * pullSpeed;
      coin.y += (dy / d) * pullSpeed;
    }

    // Collect when touching
    if (d < 30) {
      hero.gold += coin.value;
      playGoldPickup();
      goldPickups.push({ x: hero.x, y: hero.y - 80, value: formatCurrency(coin.value), age: 0, maxAge: 1200 });
      goldDrops.splice(i, 1);
      updateHUD();
    }
  }

  // Update gold pickup indicators (floating text)
  for (let i = goldPickups.length - 1; i >= 0; i--) {
    const p = goldPickups[i];
    p.age += sdt;
    p.y -= 0.5; // float upward
    if (p.age >= p.maxAge) {
      goldPickups.splice(i, 1);
    }
  }

  // Item drops — Rosa picks up when close when auto-loot is enabled
  for (let i = itemDrops.length - 1; i >= 0; i--) {
    const drop = itemDrops[i];
    drop.age += sdt;
    const dx = hero.x - drop.x;
    const dy = hero.y - drop.y;
    const d = Math.sqrt(dx * dx + dy * dy);

    if (!gameSettings.autoLoot) continue;

    // Magnet when close
    if (d > 0 && d < 100) {
      const pull = 180 * (sdt / 1000);
      drop.x += (dx / d) * pull;
      drop.y += (dy / d) * pull;
    }

    // Collect
    if (d < 35) {
      const item = drop.item;
      let collected = false;

      // Try to stack with existing item
      if (item.stackable) {
        const existing = inventory.find(i => i.name === item.name && i.qty < (i.maxStack || 20));
        if (existing) {
          existing.qty = (existing.qty || 1) + 1;
          collected = true;
        }
      }

      // Auto-place heal items into dedicated Q heal slot
      if (!collected && item.type === 'consumable' && item.effect === 'heal') {
        if (!healSlot) healSlot = { item: null, cooldown: 0 };

        if (!healSlot.item) {
          healSlot.item = { ...item, qty: 1 };
          healSlot.cooldown = 0;
          updateHealSlotUI();
          addLog(`✨ ${item.icon} ${item.name} moved to Q heal slot!`, 'skill');
          collected = true;
        } else if (healSlot.item.name === item.name && healSlot.item.qty < (healSlot.item.maxStack || 20)) {
          healSlot.item.qty = (healSlot.item.qty || 1) + 1;
          updateHealSlotUI();
          addLog(`✨ Added to Q heal slot!`, 'skill');
          collected = true;
        }
      }

      // Otherwise add as new slot
      if (!collected) {
        if (shouldAutoEquip(item)) {
          // Auto-equip better gear!
          const slotName = item.slot;
          const oldItem = equipment[slotName];

          equipment[slotName] = { ...item, qty: 1 };
          applyEquipmentStats();

          if (oldItem) {
            // Put the old item back in inventory if there's space
            if (inventory.length < 32) {
              inventory.push({ ...oldItem, qty: 1 });
            } else {
              addLog(`Bag full — ${oldItem.icon} ${oldItem.name} was discarded.`, 'damage');
            }
          }

          addLog(`✨ Auto-equipped better ${item.icon} ${item.name}!`, 'levelup');
          updateInventoryUI();
          collected = true; // Don't put in bag
        } else if (inventory.length < 32) {
          const newItem = { ...item, qty: 1 };
          inventory.push(newItem);
          collected = true;
        } else {
          addLog('Bag is full!', 'damage');
        }
      }

      if (collected) {
        addLog(`Picked up ${item.icon} ${item.name}!`, 'skill');
        goldPickups.push({ x: hero.x, y: hero.y - 80, value: `${item.icon} Get!`, age: 0, maxAge: 1500 });
        updateInventoryUI();
        updateHealSlotUI();
        itemDrops.splice(i, 1);
      }
    }
  }

  // Crate spawning (small chance each frame)
  if (Math.random() < CRATE_SPAWN_CHANCE && crates.length < MAX_CRATES) {
    spawnCrate();
  }

  // Deposit (mining node) spawning — only in field/cave
  if ((currentArea === 'field' || currentArea === 'cave') &&
      Math.random() < DEPOSIT_SPAWN_CHANCE && deposits.length < MAX_DEPOSITS) {
    spawnDeposit('iron');
  }

  // Deposit mining logic — hero can mine deposits even while monsters are present
  for (let i = deposits.length - 1; i >= 0; i--) {
    const dep = deposits[i];
    dep.age += sdt;
    const dx = hero.x - dep.x;
    const dy = hero.y - dep.y;
    const d = Math.sqrt(dx * dx + dy * dy);

    if (d < COMBAT.heroAttackRange * 0.95) {
      if (!dep.hitTimer) dep.hitTimer = 0;
      dep.hitTimer += sdt;

      // Mining speed (a bit slower than normal attacks)
      const mineInterval = 720;
      if (dep.hitTimer >= mineInterval) {
        dep.hitTimer = 0;
        dep.hp--;

        hero.state = 'attack';
        hero.stateTimer = Math.min(380, HERO_ATTACK_ANIM_DURATION);
        hero.facing = dep.x > hero.x ? 'right' : 'left';

        playSyncedSfx(playSwordHit, 80);
        spawnHitEffect(dep.x + (Math.random() - 0.5) * 12, dep.y - 18, 'normal');
        triggerShake(1.5);

        if (dep.hp <= 0) {
          breakDeposit(dep);
        }
      }
    }
  }

  // Crate interaction — hero auto-attacks nearby crates when no monsters
  for (let i = crates.length - 1; i >= 0; i--) {
    const crate = crates[i];
    crate.age += sdt;
    const dx = hero.x - crate.x;
    const dy = hero.y - crate.y;
    const d = Math.sqrt(dx * dx + dy * dy);

    // Hero attacks crate if close and no monsters nearby
    if (d < COMBAT.heroAttackRange && (getLivingMonsterCount() === 0 || battleState === 'victory')) {
      // Auto-hit crate every 600ms
      if (!crate.hitTimer) crate.hitTimer = 0;
      crate.hitTimer += sdt;
      if (crate.hitTimer >= 600) {
        crate.hitTimer = 0;
        crate.hp--;
        hero.state = 'attack';
        hero.stateTimer = HERO_ATTACK_ANIM_DURATION;
        hero.facing = crate.x > hero.x ? 'right' : 'left';
        playSyncedSfx(playSwordHit, CRATE_HIT_SOUND_DELAY);
        spawnHitEffect(crate.x, crate.y - 20, 'normal');

        if (crate.hp <= 0) {
          breakCrate(crate);
          triggerShake(4);
        }
      }
    }
  }

  updateCamera(sdt);
  updateHUD();
}

function drawCaveEntrance(ctx) {
  const { x, y } = CAVE_ENTRANCE;
  const time = Date.now() * 0.003;
  const pulse = 0.6 + Math.sin(time) * 0.25;

  ctx.save();
  ctx.translate(x, y);

  // === Disturbed, dark earth around entrance ===
  ctx.fillStyle = '#1a1612';
  ctx.beginPath();
  ctx.ellipse(0, 55, 115, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  // === Large jagged rocky outcrop (dark fantasy style) ===
  ctx.fillStyle = '#25231f';
  ctx.beginPath();
  ctx.moveTo(-95, 35);
  ctx.lineTo(-70, -12);
  ctx.lineTo(-35, -28);
  ctx.lineTo(8, -18);
  ctx.lineTo(55, -32);
  ctx.lineTo(92, -8);
  ctx.lineTo(105, 38);
  ctx.lineTo(70, 52);
  ctx.lineTo(-60, 55);
  ctx.closePath();
  ctx.fill();

  // Rock highlights / layers for depth
  ctx.fillStyle = '#35322c';
  ctx.beginPath();
  ctx.moveTo(-80, 30);
  ctx.lineTo(-55, -5);
  ctx.lineTo(-20, -18);
  ctx.lineTo(25, -12);
  ctx.lineTo(65, -5);
  ctx.lineTo(80, 32);
  ctx.lineTo(45, 42);
  ctx.lineTo(-45, 40);
  ctx.closePath();
  ctx.fill();

  // Darker rock crevices
  ctx.fillStyle = '#181512';
  ctx.beginPath();
  ctx.moveTo(-50, 25);
  ctx.lineTo(-30, 5);
  ctx.lineTo(5, 18);
  ctx.lineTo(40, 8);
  ctx.lineTo(55, 30);
  ctx.lineTo(30, 38);
  ctx.lineTo(-25, 35);
  ctx.closePath();
  ctx.fill();

  // === The actual cave mouth (ominous dark opening) ===
  const grad = ctx.createRadialGradient(-5, 22, 8, 5, 38, 68);
  grad.addColorStop(0, '#050505');
  grad.addColorStop(0.35, '#0a0806');
  grad.addColorStop(0.7, '#15120f');
  grad.addColorStop(1, '#1f1a14');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(2, 38, 48, 55, 0, 0, Math.PI * 2);
  ctx.fill();

  // Inner cave depth
  ctx.fillStyle = '#0a0705';
  ctx.beginPath();
  ctx.ellipse(0, 45, 28, 32, 0, 0, Math.PI * 2);
  ctx.fill();

  // === Hanging roots and vines (dark fantasy detail) ===
  ctx.strokeStyle = '#2a2218';
  ctx.lineWidth = 2.5;
  for (let i = -2; i <= 2; i++) {
    const rootX = i * 11 + (i % 2) * 3;
    ctx.beginPath();
    ctx.moveTo(rootX, 5);
    ctx.quadraticCurveTo(rootX + i * 2, 28, rootX - 4, 52);
    ctx.stroke();

    // Small root branches
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(rootX, 22);
      ctx.lineTo(rootX - 6, 35);
      ctx.stroke();
    }
  }

  // === Scattered bones and a skull (ominous touch) ===
  ctx.fillStyle = '#d4c8b0';
  // Skull
  ctx.beginPath();
  ctx.arc(-38, 48, 7, 0, Math.PI * 2);
  ctx.fill();
  // Eye sockets
  ctx.fillStyle = '#1a1612';
  ctx.beginPath(); ctx.arc(-41, 46, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-34, 46, 2.2, 0, Math.PI * 2); ctx.fill();

  // Rib bones
  ctx.fillStyle = '#c8b89a';
  ctx.fillRect(-52, 55, 3, 9);
  ctx.fillRect(-48, 56, 2, 7);
  ctx.fillRect(-28, 54, 3, 10);

  // === Faint eerie glow / runes inside the cave ===
  ctx.globalAlpha = pulse * 0.7;
  ctx.fillStyle = '#4a3a2a';
  ctx.beginPath();
  ctx.ellipse(-8, 32, 14, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rune-like lines
  ctx.strokeStyle = '#665544';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14, 25);
  ctx.lineTo(-2, 25);
  ctx.moveTo(-10, 30);
  ctx.lineTo(-6, 38);
  ctx.stroke();

  ctx.globalAlpha = 1;

  // Ground disturbance / dirt kickup around entrance
  ctx.fillStyle = 'rgba(35, 30, 25, 0.6)';
  ctx.beginPath();
  ctx.ellipse(-20, 68, 55, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(25, 70, 48, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCaveDungeon(ctx, width, height, camera) {
  const cx = camera ? camera.x : 0;
  const cy = camera ? camera.y : 0;
  const vw = ctx.canvas.width;
  const vh = ctx.canvas.height;

  ctx.fillStyle = '#101113';
  ctx.fillRect(cx, cy, vw, vh);

  const tile = 56;
  const startCol = Math.floor(cx / tile);
  const endCol = Math.ceil((cx + vw) / tile);
  const startRow = Math.floor(cy / tile);
  const endRow = Math.ceil((cy + vh) / tile);
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const shade = (row * 11 + col * 17) % 4;
      ctx.fillStyle = shade === 0 ? '#17191c' : shade === 1 ? '#121417' : '#0d0f11';
      ctx.fillRect(col * tile, row * tile, tile, tile);
      ctx.strokeStyle = 'rgba(80, 85, 90, 0.09)';
      ctx.strokeRect(col * tile, row * tile, tile, tile);
    }
  }

  // Fixed cave formations
  drawCaveRock(ctx, 280, 260, 70, 46);
  drawCaveRock(ctx, 930, 420, 48, 34);
  drawCaveRock(ctx, 1680, 260, 78, 50);
  drawCaveRock(ctx, 2350, 760, 64, 42);
  drawCaveRock(ctx, 620, 1260, 82, 52);
  drawCaveRock(ctx, 1460, 1460, 56, 38);
  drawCaveRock(ctx, 2480, 1640, 90, 58);
  drawCaveRock(ctx, 2060, 320, 42, 30);

  // Pools and cracks
  ctx.fillStyle = 'rgba(36, 72, 88, 0.34)';
  ctx.beginPath(); ctx.ellipse(1260, 820, 130, 46, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2140, 1280, 110, 34, 0.35, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = 'rgba(120, 130, 130, 0.16)';
  ctx.lineWidth = 2;
  drawCaveCrack(ctx, 420, 760, [40, -20, 88, 10, 126, -16, 176, 20]);
  drawCaveCrack(ctx, 1780, 1060, [36, 16, 74, -8, 130, 0, 184, -28]);
  drawCaveCrack(ctx, 1040, 1660, [28, -18, 78, -2, 120, -30, 176, -18]);

  // Exit mouth
  drawCaveExit(ctx);

  // Border walls
  ctx.strokeStyle = 'rgba(80, 78, 72, 0.7)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, width - 10, height - 10);
}

function drawCaveRock(ctx, x, y, w, h) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.55, w * 0.9, h * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2b2d30';
  ctx.beginPath();
  ctx.moveTo(-w, h * 0.3);
  ctx.lineTo(-w * 0.58, -h * 0.48);
  ctx.lineTo(-w * 0.12, -h * 0.2);
  ctx.lineTo(w * 0.25, -h * 0.65);
  ctx.lineTo(w * 0.82, h * 0.2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3c3f43';
  ctx.beginPath();
  ctx.moveTo(-w * 0.55, h * 0.22);
  ctx.lineTo(-w * 0.18, -h * 0.24);
  ctx.lineTo(w * 0.18, h * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCaveCrack(ctx, x, y, points) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < points.length; i += 2) {
    ctx.lineTo(x + points[i], y + points[i + 1]);
  }
  ctx.stroke();
}

function drawCaveExit(ctx) {
  const { x, y } = CAVE_EXIT;
  const flicker = 0.45 + Math.sin(Date.now() * 0.006) * 0.12;

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#242629';
  ctx.beginPath();
  ctx.ellipse(0, 8, 90, 62, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#060708';
  ctx.beginPath();
  ctx.ellipse(0, 10, 56, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = flicker;
  ctx.fillStyle = '#9ab7bc';
  ctx.beginPath();
  ctx.ellipse(0, 10, 38, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 58, 72, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAreaPrompt() {
  if (!isNearAreaPortal()) return;

  const text = currentArea === AREA_FIELD ? '[E] Enter Cave' : '[E] Leave Cave';
  const portal = getAreaPortal();
  const sx = portal.x - camera.x;
  const sy = portal.y - camera.y - 108;

  ctx.save();
  ctx.font = 'bold 14px Courier New';
  const width = ctx.measureText(text).width + 24;
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(sx - width / 2, sy - 14, width, 28);
  ctx.strokeStyle = currentArea === AREA_FIELD ? '#9ab7bc' : '#ffdd88';
  ctx.strokeRect(sx - width / 2, sy - 14, width, 28);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff1c8';
  ctx.fillText(text, sx, sy);
  ctx.restore();
}

function drawCaveDarkness() {
  const sx = hero.x - camera.x;
  const sy = hero.y - camera.y - 42;
  const glow = ctx.createRadialGradient(sx, sy, 90, sx, sy, 430);
  glow.addColorStop(0, 'rgba(0,0,0,0)');
  glow.addColorStop(0.52, 'rgba(0,0,0,0.28)');
  glow.addColorStop(1, 'rgba(0,0,0,0.78)');

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = 'rgba(20, 24, 30, 0.2)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

function render() {
  ctx.fillStyle = currentArea === AREA_CAVE ? '#08090b' : (currentStage === STAGE_DESERT ? '#c79a58' : '#1a3a1a');
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  const shake = gameSettings.screenShake ? getShakeOffset() : { x: 0, y: 0 };
  ctx.translate(Math.round(shake.x - camera.x), Math.round(shake.y - camera.y));

  if (currentArea === AREA_CAVE) {
    drawCaveDungeon(ctx, WORLD_W, WORLD_H, camera);
  } else {
    drawBattlefield(ctx, WORLD_W, WORLD_H, camera, currentStage);
    if (currentStage === STAGE_GRASS_FIELD) drawCaveEntrance(ctx);
  }

  // Draw gold drops on the ground
  for (const coin of goldDrops) {
    const bob = Math.sin(coin.age * 0.005) * 2;
    const tier = coin.tier || getCoinTier(coin.value);
    const coinColour = tier === 'gold' ? '#ffd700' : tier === 'silver' ? '#cfd7d9' : '#b66a33';
    const coinHighlight = tier === 'gold' ? '#ffee88' : tier === 'silver' ? '#ffffff' : '#e5a15e';
    const coinInner = tier === 'gold' ? '#cc9900' : tier === 'silver' ? '#8e969b' : '#7a3c1c';
    // Coin shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(coin.x, coin.y + 8, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Coin body
    ctx.fillStyle = coinColour;
    ctx.beginPath();
    ctx.arc(coin.x, coin.y + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    // Coin highlight
    ctx.fillStyle = coinHighlight;
    ctx.beginPath();
    ctx.arc(coin.x - 2, coin.y + bob - 2, 3, 0, Math.PI * 2);
    ctx.fill();
    // Coin inner
    ctx.fillStyle = coinInner;
    ctx.beginPath();
    ctx.arc(coin.x, coin.y + bob, 4, 0, Math.PI * 2);
    ctx.fill();
    // Sparkle
    if (Math.floor(coin.age / 300) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(coin.x + 4, coin.y + bob - 5, 2, 2);
    }
  }

  // Draw crates
  for (const crate of crates) {
    const bob = Math.sin(crate.age * 0.002) * 1;
    const cx = crate.x;
    const cy = crate.y + bob;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 18, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crate body
    ctx.fillStyle = '#6b4020';
    ctx.fillRect(cx - 16, cy - 14, 32, 28);
    // Lighter front
    ctx.fillStyle = '#8b5a30';
    ctx.fillRect(cx - 14, cy - 12, 28, 24);
    // Planks
    ctx.strokeStyle = '#4a2a10';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy); ctx.lineTo(cx + 14, cy);
    ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12);
    ctx.stroke();
    // Metal bands
    ctx.fillStyle = '#888888';
    ctx.fillRect(cx - 16, cy - 4, 32, 3);
    ctx.fillRect(cx - 16, cy + 6, 32, 3);
    // Lock
    ctx.fillStyle = '#ccaa00';
    ctx.fillRect(cx - 3, cy - 2, 6, 5);
    ctx.fillStyle = '#aa8800';
    ctx.fillRect(cx - 1, cy, 2, 2);

    // Sparkle effect
    if (Math.floor(crate.age / 500) % 3 === 0) {
      ctx.fillStyle = '#ffff88';
      ctx.fillRect(cx + 10, cy - 10, 2, 2);
    }
    if (Math.floor(crate.age / 700) % 3 === 1) {
      ctx.fillStyle = '#ffff88';
      ctx.fillRect(cx - 12, cy - 8, 2, 2);
    }

    // HP indicator (cracks)
    if (crate.hp < crate.maxHp) {
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (crate.hp <= 2) {
        ctx.moveTo(cx - 8, cy - 8); ctx.lineTo(cx - 3, cy + 2);
      }
      if (crate.hp <= 1) {
        ctx.moveTo(cx + 5, cy - 6); ctx.lineTo(cx + 8, cy + 5);
        ctx.moveTo(cx - 4, cy + 3); ctx.lineTo(cx + 2, cy + 10);
      }
      ctx.stroke();
    }
  }

  // Draw mining deposits (Iron Deposit etc.)
  for (const dep of deposits) {
    const def = DEPOSIT_TYPES[dep.type] || DEPOSIT_TYPES.iron;
    const bob = Math.sin(dep.age * 0.0018) * 1.5;
    const cx = dep.x;
    const cy = dep.y + bob;

    const s = def.size || 22;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.85, s * 0.95, s * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main rock body (irregular)
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s, s * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Top highlight / rugged top
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.ellipse(cx - 4, cy - s * 0.35, s * 0.78, s * 0.38, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Iron ore veins (rusty streaks)
    ctx.strokeStyle = def.vein;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.6, cy - 3);
    ctx.quadraticCurveTo(cx - 4, cy + 6, cx + s * 0.55, cy + 2);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.35, cy + 7);
    ctx.quadraticCurveTo(cx + 8, cy - 4, cx + s * 0.4, cy - 8);
    ctx.stroke();

    // Extra vein detail
    ctx.strokeStyle = '#a35a38';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - s * 0.5);
    ctx.lineTo(cx - 6, cy + s * 0.4);
    ctx.stroke();

    // Sparkles / ore glints
    const sparklePhase = Math.floor(dep.age / 380) % 4;
    ctx.fillStyle = def.sparkle;
    if (sparklePhase === 0) {
      ctx.fillRect(cx + 7, cy - 9, 2, 2);
    }
    if (sparklePhase === 2) {
      ctx.fillRect(cx - 10, cy + 4, 2, 2);
      ctx.fillRect(cx + 4, cy + 8, 1.5, 1.5);
    }

    // Damage cracks
    const dmg = 1 - (dep.hp / dep.maxHp);
    if (dmg > 0.15) {
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 7, cy - 5);
      ctx.lineTo(cx + 3, cy + 9);
      if (dmg > 0.4) {
        ctx.moveTo(cx + 6, cy - 7);
        ctx.lineTo(cx - 2, cy + 5);
      }
      if (dmg > 0.65) {
        ctx.moveTo(cx - 4, cy + 2);
        ctx.lineTo(cx + 9, cy - 3);
      }
      ctx.stroke();
    }

    // Subtle outline
    ctx.strokeStyle = '#3a2f22';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, s + 1, s * 0.82 + 1, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw item drops on the ground
  for (const drop of itemDrops) {
    const bob = Math.sin(drop.age * 0.004) * 3;
    // Glow
    ctx.save();
    ctx.globalAlpha = 0.3 + Math.sin(drop.age * 0.006) * 0.1;
    ctx.fillStyle = '#88ff88';
    ctx.beginPath();
    ctx.arc(drop.x, drop.y + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Icon
    ctx.font = '20px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(drop.item.icon, drop.x, drop.y + bob);
  }

  // Draw monsters
  for (const m of monsters) {
    if (m.hp <= 0) continue;

    // Lock-on indicator
    if (m === lockedTarget) {
      ctx.strokeStyle = 'rgba(255, 220, 80, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y - 8, 28, 0, Math.PI * 2);
      ctx.stroke();
    }
    const hpPct = m.hp / m.maxHp;

    // Treasure Goblin — golden aura + custom sprite
    if (m.type === 'treasure') {
      drawTreasureGoblin(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
      continue;
    }

    if (m.type === 'mouse') {
      drawMouse(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'wolf') {
      drawWolf(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'shaman') {
      drawShaman(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'fighter') {
      drawGoblinFighter(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'knight') {
      drawKnight(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'goblinlord') {
      drawGoblinLord(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'skeleton') {
      drawSkeleton(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'zombie') {
      drawZombie(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'bat') {
      drawBat(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'spider') {
      drawSpider(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'ogre') {
      drawOgre(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'wraith') {
      drawWraith(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'slime') {
      drawSlime(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'cultist') {
      drawCultist(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'demon') {
      drawDemon(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'golem') {
      drawGolem(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'banshee') {
      drawBanshee(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'harpy') {
      drawHarpy(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'troll') {
      drawTroll(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'minotaur') {
      drawMinotaur(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else if (m.type === 'goblin_knight') {
      drawGoblinKnight(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    } else {
      drawMonster(ctx, m.x, m.y, m.frame, m.state, m.facing, hpPct);
    }
  }

  // Draw knight smash cone indicators
  for (const m of monsters) {
    if ((m.type !== 'knight' && m.type !== 'goblinlord') || m.smashState === 'none') continue;

    ctx.save();
    ctx.translate(m.smashX, m.smashY);

    if (m.smashState === 'telegraph') {
      // Pulsing red cone warning
      const pulse = 0.3 + Math.sin(Date.now() / 80) * 0.15 + (1 - m.smashTimer / 1000) * 0.3;
      ctx.globalAlpha = pulse * 0.4;
      ctx.fillStyle = '#ff2200';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 160, m.smashAngle - 0.7, m.smashAngle + 0.7);
      ctx.closePath();
      ctx.fill();

      // Cone outline
      ctx.globalAlpha = pulse * 0.8;
      ctx.strokeStyle = '#ff4400';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(m.smashAngle - 0.7) * 160, Math.sin(m.smashAngle - 0.7) * 160);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(m.smashAngle + 0.7) * 160, Math.sin(m.smashAngle + 0.7) * 160);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 160, m.smashAngle - 0.7, m.smashAngle + 0.7);
      ctx.stroke();

      // Warning text
      if (Math.floor(Date.now() / 150) % 2 === 0) {
        ctx.globalAlpha = 1;
        ctx.font = 'bold 16px Courier New';
        ctx.fillStyle = '#ff2200';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ SMASH', 0, -20);
      }
    } else if (m.smashState === 'slam') {
      // White flash on impact
      const progress = 1 - m.smashTimer / 300;
      ctx.globalAlpha = (1 - progress) * 0.6;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 160 * (0.5 + progress * 0.5), m.smashAngle - 0.7, m.smashAngle + 0.7);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  // Draw hero
  // Draw player (class dependent)
  const heroSpeed = Math.sqrt(hero.vx * hero.vx + hero.vy * hero.vy);
  const heroVisualState = hero.state === 'idle' && hero.isMoving && heroSpeed > MOVEMENT.roamSpeed * 1.35
    ? 'run'
    : hero.state;
  drawPlayerCharacter(ctx, hero.x, hero.y, hero.isMoving ? hero.moveFrame : 0, heroVisualState, hero.facing);

  // Draw hero speech bubble (above head, in world space)
  if (heroSpeechBubble) {
    const progress = heroSpeechBubble.age / heroSpeechBubble.maxAge;
    let alpha = 1;
    if (progress < 0.12) alpha = progress / 0.12;
    else if (progress > 0.82) alpha = 1 - (progress - 0.82) / 0.18;

    const bubbleX = hero.x;
    const bubbleY = hero.y - 52; // above hero head

    drawSpeechBubble(ctx, bubbleX, bubbleY, heroSpeechBubble.text, alpha);
  }

  for (const d of movementDust) {
    const alpha = Math.max(0, d.life / d.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.28;
    ctx.fillStyle = currentArea === AREA_CAVE ? '#9a9386' : '#c1a46f';
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.size, d.size * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Effects
  drawWhirlwind(ctx);
  drawSkillEffects(ctx);
  drawHitEffects(ctx);
  if (gameSettings.showDamageNumbers) drawDamageNumbers(ctx);

  // Ambient field particles (fireflies & leaves)
  if (currentArea === AREA_FIELD) {
    for (const p of fieldParticles) {
      const alpha = Math.max(0.15, p.life / 520);
      ctx.save();

      if (p.type === 'firefly') {
        // Soft glowing firefly
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = '#aaff88';
        ctx.beginPath();
        ctx.arc(p.x - camera.x, p.y - camera.y, 1.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#eeffcc';
        ctx.beginPath();
        ctx.arc(p.x - camera.x, p.y - camera.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'sand') {
        ctx.globalAlpha = alpha * 0.7;
        ctx.strokeStyle = '#f2d49b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x - camera.x, p.y - camera.y);
        ctx.lineTo(p.x - camera.x + 12, p.y - camera.y - 2);
        ctx.stroke();
      } else {
        // Falling leaf
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#6a9a4a';
        ctx.save();
        ctx.translate(p.x - camera.x, p.y - camera.y);
        ctx.rotate(Math.sin(p.life * 0.008) * 0.6);
        ctx.fillRect(-2.5, -1, 5, 2.2);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  // Fire particles
  if (gameSettings.showParticles) {
  for (const p of fireParticles) {
    const alpha = p.life / p.maxLife;
    const progress = 1 - alpha;
    ctx.save();
    ctx.globalAlpha = alpha;
    // Colour shifts from yellow → orange → red as it ages
    if (progress < 0.3) {
      ctx.fillStyle = '#ffff44';
    } else if (progress < 0.6) {
      ctx.fillStyle = '#ff8800';
    } else {
      ctx.fillStyle = '#ff2200';
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    // Inner bright core
    if (progress < 0.4) {
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha * 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  } // end showParticles

  // Fireballs (rendered in world space, still inside camera transform)
  for (const fb of fireballs) {
    ctx.save();
    ctx.translate(fb.x, fb.y);
    // Outer glow
    ctx.fillStyle = 'rgba(255, 100, 0, 0.3)';
    ctx.beginPath();
    ctx.arc(0, 0, fb.size * 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Core
    ctx.fillStyle = '#ff6600';
    ctx.beginPath();
    ctx.arc(0, 0, fb.size, 0, Math.PI * 2);
    ctx.fill();
    // Hot centre
    ctx.fillStyle = '#ffdd00';
    ctx.beginPath();
    ctx.arc(0, 0, fb.size * 0.5, 0, Math.PI * 2);
    ctx.fill();
    // White hot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, fb.size * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Combo counter display (manual mode)
  if (manualMode && comboCount > 1) {
    const comboAlpha = comboTimer / COMBO_WINDOW;
    ctx.save();
    ctx.globalAlpha = comboAlpha * 0.9 + 0.1;
    ctx.fillStyle = comboCount >= 4 ? '#ffdd44' : '#ffaa00';
    ctx.font = 'bold 28px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeText(`COMBO x${comboCount}`, canvas.width / 2, canvas.height * 0.18);
    ctx.fillText(`COMBO x${comboCount}`, canvas.width / 2, canvas.height * 0.18);
    ctx.restore();
  }

  // Skill name text display (screen space)
  if (skillText) {
    const progress = skillText.age / skillText.maxAge;
    const alpha = progress < 0.2 ? progress / 0.2 : progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;
    const snap = progress < 0.12 ? progress / 0.12 : 1;
    const scale = progress < 0.12 ? 0.42 + snap * 0.72 : 1 + Math.sin(progress * Math.PI) * 0.04;
    const yOffset = progress < 0.15 ? (1 - progress / 0.15) * 14 : 0;
    const streak = 1 - Math.min(1, progress / 0.28);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(skillText.x, skillText.y - yOffset);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (streak > 0) {
      ctx.save();
      ctx.globalAlpha = alpha * streak * 0.8;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const y = -30 + i * 8;
        const offset = streak * (140 + i * 18);
        ctx.beginPath();
        ctx.moveTo(-220 - offset, y);
        ctx.lineTo(-70 - offset * 0.2, y + (i % 2 === 0 ? -4 : 4));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(220 + offset, y);
        ctx.lineTo(70 + offset * 0.2, y + (i % 2 === 0 ? 4 : -4));
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.font = '900 40px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = '#331100';
    ctx.lineWidth = 9;
    ctx.strokeText(skillText.text, 0, 0);

    const grad = ctx.createLinearGradient(0, -28, 0, 28);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, '#fff176');
    grad.addColorStop(0.62, '#ff8f2f');
    grad.addColorStop(1, '#ff3355');
    ctx.fillStyle = grad;
    ctx.fillText(skillText.text, 0, 0);

    ctx.strokeStyle = '#fff4aa';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeText(skillText.text, 0, 0);

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillText(skillText.text, 0, -1);
    ctx.restore();
  }

  // Combat action texts (screen space)
  for (const ct of combatTexts) {
    const progress = ct.age / ct.maxAge;
    const alpha = progress < 0.15 ? progress / 0.15 : progress > 0.6 ? 1 - (progress - 0.6) / 0.4 : 1;
    const scl = progress < 0.08 ? 0.6 + (progress / 0.08) * 0.4 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(ct.x, ct.y);
    ctx.scale(scl, scl);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Improved battle font with strong outline
    ctx.font = 'bold 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeText(ct.text, 0, 0);
    ctx.fillStyle = ct.colour;
    ctx.fillText(ct.text, 0, 0);
    ctx.restore();
  }

  // Currency pickup floating indicators (screen space)
  for (const p of goldPickups) {
    const alpha = 1 - (p.age / p.maxAge);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 18px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0a0a0a';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeText(`+${p.value}`, p.x - camera.x, p.y - camera.y);
    ctx.fillStyle = '#ffd700';
    ctx.fillText(`+${p.value}`, p.x - camera.x, p.y - camera.y);
    ctx.restore();
  }

  ctx.restore();

  // Waiting for next wave indicator (polished visual with hourglass + animated dots)
  // Show the timer as soon as we're in the victory delay with no active threats/crates.
  // A few stray gold drops are okay (they don't block progression).
  if (battleState === 'victory' && spawnTimer > 0 && getLivingMonsterCount() === 0 && crates.length === 0) {
    drawWaitingForNextWave(ctx, spawnTimer);
  }

  if (currentArea === AREA_CAVE) {
    drawCaveDarkness();
  }
  drawAreaPrompt();

  // Timer is now in the DOM header strip (see updateHeaderStats)

  // ── Minimap (top-right corner) — hidden by default, only available in dev mode
  if (devMode && showMinimap) {
    drawMinimap();
  }
}

function drawMinimap() {
  const mmW = 160;
  const mmH = Math.floor(mmW * (WORLD_H / WORLD_W));
  const mmX = canvas.width - mmW - 16;
  const mmY = 60;
  const scaleX = mmW / WORLD_W;
  const scaleY = mmH / WORLD_H;

  // Background
  ctx.fillStyle = currentArea === AREA_CAVE ? 'rgba(5, 5, 8, 0.86)' : 'rgba(10, 30, 10, 0.8)';
  ctx.fillRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);
  ctx.fillStyle = currentArea === AREA_CAVE ? '#14161a' : '#1a3a1a';
  ctx.fillRect(mmX, mmY, mmW, mmH);

  // Border
  ctx.strokeStyle = 'rgba(100, 200, 100, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);

  // Camera viewport rectangle
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    mmX + camera.x * scaleX,
    mmY + camera.y * scaleY,
    canvas.width * scaleX,
    canvas.height * scaleY
  );

  // Cave portal / exit
  const portal = getAreaPortal();
  ctx.fillStyle = currentArea === AREA_CAVE ? '#9ab7bc' : '#111111';
  ctx.beginPath();
  ctx.arc(mmX + portal.x * scaleX, mmY + portal.y * scaleY, 4, 0, Math.PI * 2);
  ctx.fill();

  // Hero dot (blue)
  ctx.fillStyle = '#44aaff';
  ctx.beginPath();
  ctx.arc(mmX + hero.x * scaleX, mmY + hero.y * scaleY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Monster dots (red)
  ctx.fillStyle = '#ff4444';
  for (const m of monsters) {
    if (m.hp <= 0) continue;
    ctx.beginPath();
    ctx.arc(mmX + m.x * scaleX, mmY + m.y * scaleY, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Coin dots
  for (const coin of goldDrops) {
    const tier = coin.tier || getCoinTier(coin.value);
    ctx.fillStyle = tier === 'gold' ? '#ffd700' : tier === 'silver' ? '#cfd7d9' : '#b66a33';
    ctx.fillRect(mmX + coin.x * scaleX - 1, mmY + coin.y * scaleY - 1, 2, 2);
  }

  // Label
  ctx.fillStyle = 'rgba(200, 200, 200, 0.6)';
  ctx.font = '9px monospace';
  ctx.fillText(currentArea === AREA_CAVE ? 'CAVE' : 'MAP', mmX + 4, mmY + mmH - 4);
}
const hpBar = document.getElementById('hp-bar');
const hpText = document.getElementById('hp-text');
const mpBar = document.getElementById('mp-bar');
const mpText = document.getElementById('mp-text');
const expBar = document.getElementById('exp-bar');
const expText = document.getElementById('exp-text');
const atbBar = document.getElementById('atb-bar');
const atbText = document.getElementById('atb-text');
const heroLevel = document.getElementById('hero-level');
const goldCount = document.getElementById('gold-count');
const killCount = document.getElementById('kill-count');
const waveCount = document.getElementById('wave-count');
const btnLevelUp = document.getElementById('btn-level-up');

function updateHUD() {
  try {
    if (hpBar) {
      const hpPct = ((hero.hp || 0) / (hero.maxHp || 1)) * 100;
      hpBar.style.width = hpPct + '%';
    }
    if (hpText) hpText.textContent = `${Math.ceil(hero.hp || 0)}/${hero.maxHp || 0}`;

    if (mpBar) {
      const mpPct = Math.min(100, ((hero.mp || 0) / (hero.maxMp || 1)) * 100);
      mpBar.style.width = mpPct + '%';
    }
    if (mpText) mpText.textContent = `${Math.floor(hero.mp || 0)}/${hero.maxMp || 0}`;

    if (expBar) {
      const expPct = Math.min(100, ((hero.exp || 0) / (hero.expToNext || 1)) * 100);
      expBar.style.width = expPct + '%';
    }
    if (expText) expText.textContent = `${hero.exp || 0}/${hero.expToNext || 0}`;

    if (atbBar) {
      const atbPct = Math.min(100, ((hero.atb || 0) / (hero.atbMax || 1)) * 100);
      atbBar.style.width = atbPct + '%';
      atbBar.classList.toggle('ready', (hero.atb || 0) >= (hero.atbMax || 1));
    }
    if (atbText) {
      const atbPct = Math.min(100, ((hero.atb || 0) / (hero.atbMax || 1)) * 100);
      atbText.textContent = (hero.atb || 0) >= (hero.atbMax || 1) ? '🔥 READY' : `${Math.floor(atbPct)}%`;
    }

    if (heroLevel) heroLevel.textContent = `Lv. ${hero.level || 1}`;
    if (goldCount) goldCount.textContent = formatCurrency(hero.gold || 0);
    if (killCount) killCount.textContent = hero.kills || 0;
    if (waveCount) waveCount.textContent = wave || 1;

    // Update header currency (styled like inventory, without "Currency" text)
    const headerGold = document.getElementById('header-gold');
    if (headerGold) headerGold.textContent = formatCurrency(hero.gold || 0);

    if (btnLevelUp) btnLevelUp.disabled = !canLevelUp();

    // Keep hero display name in sync with chat username (set at character creation)
    const heroNameEl = document.getElementById('hero-name');
    if (heroNameEl && typeof getCurrentUsername === 'function') {
      const chatName = getCurrentUsername();
      if (chatName) heroNameEl.textContent = chatName;
    }

    // Update header strip (timer, wave, kills)
    updateHeaderStats();
  } catch (e) {
    console.error('HUD update error:', e);
  }
}

function updateHeaderStats() {
  const timerEl = document.getElementById('header-timer');
  if (timerEl) timerEl.textContent = getSurvivalTimeFormatted();

  const waveEl = document.getElementById('header-wave');
  if (waveEl) waveEl.textContent = wave || 1;

  const killsEl = document.getElementById('header-kills');
  if (killsEl) killsEl.textContent = hero.kills || 0;

  // Astral Essence (prestige currency)
  const astralEl = document.getElementById('header-astral');
  if (astralEl) astralEl.textContent = astralEssence || 0;

  // Gems (premium currency for future real-money purchases)
  const gemsEl = document.getElementById('header-gems');
  if (gemsEl) gemsEl.textContent = gems || 0;
}

// ─── Code Redemption System ─────────────────────────────────────────────────
let codeModal = null;

function openCodeRedeemModal() {
  if (codeModal) codeModal.remove();

  codeModal = document.createElement('div');
  codeModal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:999999;font-family:monospace;';

  codeModal.innerHTML = `
    <div style="background:#1a1f2e;border:3px solid #88aaff;border-radius:12px;padding:22px 26px;min-width:320px;max-width:380px;box-shadow:0 0 40px rgba(100,160,255,0.5);color:#eee;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <span style="font-size:17px;font-weight:bold;color:#aaddff;">🎟️ Redeem Code</span>
        <button id="code-close-btn" style="background:none;border:none;font-size:20px;color:#88aaff;cursor:pointer;line-height:1;">✕</button>
      </div>

      <div style="margin-bottom:10px;">
        <p style="margin:0 0 8px 0;font-size:13px;opacity:0.85;">Enter your redeem code:</p>
        <input type="text" id="code-input-field" maxlength="40" placeholder="Enter code here..." 
               style="width:100%;padding:11px 13px;font-size:15px;background:#11161f;border:2px solid #445577;color:#ddd;border-radius:6px;outline:none;">
      </div>

      <div id="code-result" style="min-height:24px;margin:6px 0 10px;font-size:13px;"></div>

      <div style="display:flex;gap:10px;">
        <button id="code-submit-btn" style="flex:1;padding:11px 16px;font-weight:bold;background:#2a4a6e;border:2px solid #88aaff;color:#fff;border-radius:6px;cursor:pointer;">Redeem</button>
        <button id="code-cancel-btn" style="flex:1;padding:11px 16px;background:#333;border:2px solid #555;color:#ccc;border-radius:6px;cursor:pointer;">Cancel</button>
      </div>
    </div>
  `;

  document.body.appendChild(codeModal);

  const closeBtn = codeModal.querySelector('#code-close-btn');
  const cancelBtn = codeModal.querySelector('#code-cancel-btn');
  const submitBtn = codeModal.querySelector('#code-submit-btn');
  const input = codeModal.querySelector('#code-input-field');
  const result = codeModal.querySelector('#code-result');

  const closeModal = () => {
    if (codeModal) {
      codeModal.remove();
      codeModal = null;
    }
  };

  closeBtn.addEventListener('click', closeModal);
  cancelBtn.addEventListener('click', closeModal);

  // Close on outside click
  codeModal.addEventListener('click', (e) => {
    if (e.target === codeModal) closeModal();
  });

  submitBtn.addEventListener('click', () => {
    const code = input.value.trim();
    redeemCode(code, result, closeModal);
  });

  // Enter key support
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const code = input.value.trim();
      redeemCode(code, result, closeModal);
    }
  });

  // Auto focus
  setTimeout(() => input.focus(), 50);
}

function redeemCode(code, resultEl, closeCallback) {
  const normalized = code.toLowerCase().trim();

  if (!normalized) {
    resultEl.innerHTML = `<span style="color:#ff8888;">Please enter a code.</span>`;
    return;
  }

  if (normalized === 'thankyouhimeco') {
    // Special handling: always allow this code to give the correct reward
    // (removes it from used list if previously redeemed with wrong amount)
    if (redeemedCodes.includes(normalized)) {
      redeemedCodes = redeemedCodes.filter(c => c !== normalized);
    }

    // Success!
    gems += 10000;
    hero.gold += 100 * COPPER_PER_GOLD;   // Correct: 100 full gold coins

    redeemedCodes.push(normalized);

    // Direct + full UI refreshes for both header and inventory
    const headerGold = document.getElementById('header-gold');
    if (headerGold) headerGold.textContent = formatCurrency(hero.gold || 0);

    const headerAstral = document.getElementById('header-astral');
    if (headerAstral) headerAstral.textContent = astralEssence || 0;

    const headerGems = document.getElementById('header-gems');
    if (headerGems) headerGems.textContent = gems || 0;

    updateHUD();
    updateInventoryUI();   // Important: refreshes the gold-count inside inventory
    updateHeaderStats();   // Ensure all header currencies are refreshed
    saveGame();

    resultEl.innerHTML = `<span style="color:#88ff88;">✅ Success! You received <strong>10,000 Gems</strong> and <strong>100 Gold</strong>!</span>`;

    // Spawn some gold pickups on the ground as extra visual feedback
    for (let i = 0; i < 8; i++) {
      goldDrops.push({
        x: hero.x + (Math.random() - 0.5) * 120,
        y: hero.y + (Math.random() - 0.5) * 80,
        value: Math.floor(10000 + Math.random() * 5000), // small piles
        tier: 'gold',
        age: 0
      });
    }

    // Close after a short delay
    setTimeout(() => {
      if (closeCallback) closeCallback();
      addLog('🎟️ Code redeemed! +10,000 Gems & +100 Gold', 'levelup');
    }, 1600);
  } else {
    resultEl.innerHTML = `<span style="color:#ff8888;">Invalid code. Please try again.</span>`;
  }
}

// ─── Battle Log ─────────────────────────────────────────────────────────────
const logEl = document.getElementById('log-messages');
function addLog(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `log-msg ${type}`;
  el.textContent = msg;
  logEl.appendChild(el);
  while (logEl.children.length > 10) logEl.removeChild(logEl.firstChild);
}

// ─── Controls ───────────────────────────────────────────────────────────────
btnLevelUp.addEventListener('click', doLevelUp);

// Inventory
const invWindow = document.getElementById('inventory-window');
const bagGrid = document.getElementById('inv-bag-grid');

// Generate 32 bag slots
for (let i = 0; i < 32; i++) {
  const slot = document.createElement('div');
  slot.className = 'bag-slot';
  bagGrid.appendChild(slot);

  // Allow dropping equipped items into bag (to unequip via drag)
  slot.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    slot.classList.add('drag-over');
  });

  slot.addEventListener('dragleave', () => {
    slot.classList.remove('drag-over');
  });

  slot.addEventListener('drop', (e) => {
    e.preventDefault();
    slot.classList.remove('drag-over');

    if (draggedItem && draggedFromSlot) {
      // Unequip from equipment slot into this bag slot
      const targetIndex = i;

      // If target bag slot is occupied, swap or find next empty? For simplicity, only allow if empty or push to end
      if (inventory[targetIndex]) {
        // Bag slot occupied — push to end of inventory instead (safer)
        if (inventory.length < 32) {
          inventory.push(draggedItem);
        } else {
          addLog('Bag is full!', 'damage');
          draggedItem = null;
          draggedFromSlot = null;
          updateInventoryUI();
          return;
        }
      } else {
        inventory[targetIndex] = draggedItem;
      }

      equipment[draggedFromSlot] = null;
      applyEquipmentStats();
      updateInventoryUI();
      addLog(`Unequipped ${draggedItem.icon} ${draggedItem.name} (dragged to bag)`, 'info');

      draggedItem = null;
      draggedFromSlot = null;
    }
  });
}

document.getElementById('btn-inventory').addEventListener('click', () => {
  invWindow.classList.toggle('hidden');
  if (!invWindow.classList.contains('hidden')) {
    drawInvCharacter();
    updateInventoryUI();
  }
});
document.getElementById('btn-inv-close').addEventListener('click', () => {
  invWindow.classList.add('hidden');
});

function drawInvCharacter() {
  const invCanvas = document.getElementById('inv-character');
  const ictx = invCanvas.getContext('2d');
  ictx.clearRect(0, 0, invCanvas.width, invCanvas.height);
  drawHero(ictx, invCanvas.width / 2, invCanvas.height * 0.85, 0, 'idle', 'right');
}

function updateInventoryUI() {
  // Update bag slots
  const slots = bagGrid.querySelectorAll('.bag-slot');
  slots.forEach((slot, i) => {
    if (inventory[i]) {
      const item = inventory[i];
      const qty = item.qty || 1;
      slot.textContent = item.icon;
      slot.title = `${item.name}${qty > 1 ? ' x' + qty : ''}`;
      slot.style.cursor = 'pointer';
      slot.draggable = true;

      slot.ondragstart = (e) => {
        draggedItem = item;
        draggedFromSlot = null;
        e.dataTransfer.effectAllowed = 'move';
      };

      slot.ondragend = () => {
        draggedItem = null;
      };

      slot.onclick = (e) => openItemMenu(e, i);

      // Show grade color for nice items in bag
      const tierColor = getTierColor(item);
      if (tierColor && tierColor !== '#e8e8e8') {
        slot.style.border = `1px solid ${tierColor}`;
        slot.style.boxShadow = `0 0 5px ${tierColor}33`;
      } else {
        slot.style.border = '';
        slot.style.boxShadow = '';
      }

      // Show stack count
      if (qty > 1) {
        slot.setAttribute('data-qty', qty);
      } else {
        slot.removeAttribute('data-qty');
      }
    } else {
      slot.textContent = '';
      slot.title = '';
      slot.style.cursor = 'default';
      slot.draggable = false;
      slot.onclick = null;
      slot.ondragstart = null;
      slot.ondragend = null;
      slot.removeAttribute('data-qty');
      slot.style.border = '';
      slot.style.boxShadow = '';
    }
  });

  // Update equipment slots
  document.querySelectorAll('.equip-slot').forEach(slotEl => {
    const slotName = slotEl.dataset.slot;
    const item = equipment[slotName];
    const iconEl = slotEl.querySelector('.slot-icon');

    // Reset styles first
    slotEl.style.borderColor = '';
    slotEl.style.boxShadow = '';

    // Always allow dropping equipped items onto this slot (for swapping or filling empty)
    slotEl.ondragover = (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      slotEl.classList.add('drag-over');
    };
    slotEl.ondragleave = () => slotEl.classList.remove('drag-over');
    slotEl.ondrop = (e) => {
      e.preventDefault();
      slotEl.classList.remove('drag-over');

      if (draggedItem && draggedFromSlot && draggedFromSlot !== slotName) {
        const otherItem = equipment[slotName];
        equipment[slotName] = draggedItem;
        equipment[draggedFromSlot] = otherItem || null;

        applyEquipmentStats();
        updateInventoryUI();
        const action = otherItem ? 'Swapped' : 'Moved';
        addLog(`${action} ${draggedItem.icon} ${draggedItem.name}`, 'info');

        draggedItem = null;
        draggedFromSlot = null;
      }
    };

    if (item) {
      iconEl.textContent = item.icon;
      slotEl.title = `${item.name}${item.stats ? ' (+' + Object.entries(item.stats).map(([k,v]) => `${v} ${k}`).join(', ') + ')' : ''}`;
      slotEl.style.cursor = 'pointer';
      slotEl.onclick = (e) => unequipItem(e, slotName);

      // Make equipped items draggable (to unequip by dragging to bag or other slots)
      slotEl.draggable = true;
      slotEl.ondragstart = (e) => {
        draggedItem = item;
        draggedFromSlot = slotName;
        e.dataTransfer.effectAllowed = 'move';
      };
      slotEl.ondragend = () => {
        draggedItem = null;
        draggedFromSlot = null;
      };

      // Highlight equipped item with its grade color
      const tierColor = getTierColor(item);
      slotEl.style.borderColor = tierColor;
      slotEl.style.boxShadow = `0 0 10px ${tierColor}55, inset 0 0 6px ${tierColor}22`;
    } else {
      // Reset to default icons
      const defaults = { helmet:'🪖', necklace:'📿', body:'🛡️', hands:'🧤', wrist:'⌚',
        mainhand:'⚔️', offhand:'🛡️', belt:'🪢', legs:'👖', boots:'👢',
        ring1:'💍', ring2:'💍', accessory1:'📿', accessory2:'📿', trinket:'💎' };
      iconEl.textContent = defaults[slotName] || '•';
      slotEl.title = '';
      slotEl.style.cursor = 'default';
      slotEl.onclick = null;

      // Clean up drag handlers when empty
      slotEl.draggable = false;
      slotEl.ondragstart = null;
      slotEl.ondragend = null;
    }
  });

  // Update stats summary
  const statsEl = document.getElementById('inv-stats-content');
  if (statsEl) {
    const setBonus = getSetBonus();
    const baseAtk = HERO_BASE.attack + LEVEL_SCALING.attackPerLevel * (hero.level - 1);
    const baseDef = HERO_BASE.defence + LEVEL_SCALING.defencePerLevel * (hero.level - 1);
    let equipAtk = 0, equipDef = 0, equipCrit = 0;
    for (const slot of Object.values(equipment)) {
      if (slot && slot.stats) {
        if (slot.stats.attack) equipAtk += slot.stats.attack;
        if (slot.stats.defence) equipDef += slot.stats.defence;
        if (slot.stats.critChance) equipCrit += slot.stats.critChance;
      }
    }
    const activeSets = getActiveSetBonuses();
    let setsHtml = '';
    if (activeSets.length > 0) {
      setsHtml = activeSets.map(s => `<div class="stat-set-bonus">🔗 ${s.name}: ${s.bonus}</div>`).join('');
    }
    statsEl.innerHTML = `
      <div class="stat-line">⚔️ Attack: <span class="stat-val">${hero.attack}</span> <span class="stat-breakdown">(${baseAtk} base + ${equipAtk} equip${setBonus.attack ? ' + ' + setBonus.attack + ' set' : ''})</span></div>
      <div class="stat-line">🛡️ Defence: <span class="stat-val">${Math.floor(hero.defence)}</span> <span class="stat-breakdown">(${Math.floor(baseDef)} base + ${equipDef} equip${setBonus.defence ? ' + ' + setBonus.defence + ' set' : ''})</span></div>
      <div class="stat-line">💥 Crit: <span class="stat-val">${(hero.critChance * 100).toFixed(1)}%</span> × ${hero.critMultiplier}x</div>
      <div class="stat-line">💨 Dodge: <span class="stat-val">${(hero.dodgeChance * 100).toFixed(1)}%</span></div>
      <div class="stat-line">🔄 Parry: <span class="stat-val">${(hero.parryChance * 100).toFixed(1)}%</span></div>
      ${setBonus.bounceChance > 0 ? `<div class="stat-line">🌊 Bounce: <span class="stat-val">${(setBonus.bounceChance * 100).toFixed(0)}%</span> chance for extra hit</div>` : ''}
      ${setsHtml}

      ${(() => {
        const cls = PLAYER_CLASSES[playerClass];
        if (!cls || !cls.passives || cls.passives.length === 0) return '';
        const passivesHtml = cls.passives.map(p => `<div style="font-size:11px;color:#88ddaa;margin-top:2px">• ${p.name}: ${p.desc}</div>`).join('');
        return `<div style="margin-top:6px;border-top:1px solid #334466;padding-top:4px"><div style="font-size:11px;color:#aaddff;font-weight:bold">Class Passives (${cls.name})</div>${passivesHtml}</div>`;
      })()}
    `;
  }
}

function unequipItem(e, slotName) {
  e.stopPropagation();
  const item = equipment[slotName];
  if (!item) return;
  if (inventory.length >= 32) {
    addLog('Bag is full! Cannot unequip.', 'damage');
    return;
  }
  equipment[slotName] = null;
  inventory.push(item);
  applyEquipmentStats();
  updateInventoryUI();
  addLog(`Unequipped ${item.icon} ${item.name}`, 'info');
}

function applyEquipmentStats() {
  // Recalculate hero stats from equipment
  let bonusAttack = 0;
  let bonusDefence = 0;
  let bonusCritChance = 0;
  let bonusCritMult = 0;
  for (const slot of Object.values(equipment)) {
    if (slot && slot.stats) {
      const mult = getDurabilityMultiplier(slot);
      if (slot.stats.attack) bonusAttack += Math.floor(slot.stats.attack * mult);
      if (slot.stats.defence) bonusDefence += Math.floor(slot.stats.defence * mult);
      if (slot.stats.critChance) bonusCritChance += slot.stats.critChance * mult;
      if (slot.stats.critMultiplier) bonusCritMult += slot.stats.critMultiplier * mult;
    }
  }

  // Equipment set bonuses (now includes crit + bounce)
  const setBonus = getSetBonus();
  bonusAttack += setBonus.attack;
  bonusDefence += setBonus.defence;
  bonusCritChance += setBonus.critChance || 0;
  bonusCritMult += setBonus.critMultiplier || 0;

  hero.attack = HERO_BASE.attack + LEVEL_SCALING.attackPerLevel * (hero.level - 1) + bonusAttack;
  hero.defence = HERO_BASE.defence + LEVEL_SCALING.defencePerLevel * (hero.level - 1) + bonusDefence;

  // Crit from gear + sets + level scaling + permanent bonuses
  const levelCrit = LEVEL_SCALING.critPerLevel * (hero.level - 1);
  const permCrit = (permanentBonuses && permanentBonuses.critChance) || 0;
  hero.critChance = (HERO_BASE.critChance || 0.1) + levelCrit + permCrit + bonusCritChance;
  hero.critChance = Math.min(0.75, Math.max(0.02, hero.critChance)); // clamp

  hero.critMultiplier = (HERO_BASE.critMultiplier || 1.8) + bonusCritMult;
  hero.critMultiplier = Math.max(1.3, Math.min(4.5, hero.critMultiplier));
}

// Helper: calculate item power for comparison
function getItemPower(item) {
  if (!item || !item.stats) return 0;
  let power = 0;
  if (item.stats.attack) power += item.stats.attack * 2.5;
  if (item.stats.defence) power += item.stats.defence * 1.8;
  if (item.stats.critChance) power += item.stats.critChance * 180;
  if (item.stats.critMultiplier) power += item.stats.critMultiplier * 65;
  return Math.floor(power);
}

// Should ROSA auto-equip this dropped item?
function shouldAutoEquip(newItem) {
  if (!newItem || !newItem.slot) return false;
  if (newItem.type === 'consumable') return false;

  const current = equipment[newItem.slot];
  if (!current) return true;

  return getItemPower(newItem) > getItemPower(current);
}

// Helper for shop and gacha: try to auto-equip a newly obtained equipment item
function tryAutoEquipObtainedItem(obtainedItem) {
  if (!obtainedItem || !obtainedItem.slot || obtainedItem.type === 'consumable') {
    return false;
  }

  if (shouldAutoEquip(obtainedItem)) {
    const slotName = obtainedItem.slot;
    const oldItem = equipment[slotName];

    equipment[slotName] = { ...obtainedItem, qty: 1 };
    applyEquipmentStats();

    if (oldItem) {
      if (inventory.length < 32) {
        inventory.push({ ...oldItem, qty: 1 });
      } else {
        addLog(`Bag full — ${oldItem.icon} ${oldItem.name} was discarded.`, 'damage');
      }
    }

    addLog(`✨ Auto-equipped better ${obtainedItem.icon} ${obtainedItem.name}!`, 'levelup');
    return true;
  }

  return false;
}

// ─── Equipment Set Bonuses ──────────────────────────────────────────────────
const EQUIPMENT_SETS = {
  iron: {
    name: 'Iron Set',
    pieces: ['Iron Sword', 'Iron Shield', 'Iron Helmet', 'Chainmail'],
    bonuses: [
      { count: 2, label: '2pc: +3 Defence', attack: 0, defence: 3 },
      { count: 3, label: '3pc: +5 Defence', attack: 0, defence: 5 },
      { count: 4, label: '4pc: +5 Defence, +3 Attack', attack: 3, defence: 5 },
    ],
  },
  knight: {
    name: 'Knight\'s Set',
    pieces: ['Knight\'s Greatsword', 'Knight\'s Shield', 'Knight\'s Helm', 'Knight\'s Plate'],
    bonuses: [
      { count: 2, label: '2pc: +5 Defence', attack: 0, defence: 5 },
      { count: 3, label: '3pc: +8 Defence, +4 Attack', attack: 4, defence: 8 },
      { count: 4, label: '4pc: +12 Defence, +8 Attack', attack: 8, defence: 12 },
    ],
  },
  ironArmor: {
    name: 'Iron Armor Set',
    pieces: ['Iron Helm', 'Iron Plate', 'Iron Gauntlets', 'Iron Greaves'],
    bonuses: [
      { count: 2, label: '2pc: +5 Defence', attack: 0, defence: 5 },
      { count: 3, label: '3pc: +9 Defence', attack: 0, defence: 9 },
      { count: 4, label: '4pc: +14 Defence + 14% Bounce', attack: 0, defence: 14, bounceChance: 0.14 },
    ],
  },
  wolfArmor: {
    name: 'Wolf Armor Set',
    pieces: ['Wolf Hood', 'Wolf Hide', 'Wolf Claws', 'Wolf Greaves'],
    bonuses: [
      { count: 2, label: '2pc: +5% Crit', attack: 0, defence: 0, critChance: 0.05 },
      { count: 3, label: '3pc: +9% Crit', attack: 0, defence: 0, critChance: 0.09 },
      { count: 4, label: '4pc: +15% Crit +0.35x Crit Dmg', attack: 0, defence: 0, critChance: 0.15, critMultiplier: 0.35 },
    ],
  },
};

function getSetBonus() {
  const totals = { attack: 0, defence: 0, critChance: 0, critMultiplier: 0, bounceChance: 0 };
  const equippedNames = Object.values(equipment).filter(e => e).map(e => e.name);

  for (const set of Object.values(EQUIPMENT_SETS)) {
    const count = set.pieces.filter(p => equippedNames.includes(p)).length;
    // Apply highest qualifying bonus
    for (let i = set.bonuses.length - 1; i >= 0; i--) {
      if (count >= set.bonuses[i].count) {
        const b = set.bonuses[i];
        if (b.attack) totals.attack += b.attack;
        if (b.defence) totals.defence += b.defence;
        if (b.critChance) totals.critChance += b.critChance;
        if (b.critMultiplier) totals.critMultiplier += b.critMultiplier;
        if (b.bounceChance) totals.bounceChance += b.bounceChance;
        break;
      }
    }
  }
  return totals;
}

function getActiveSetBonuses() {
  const active = [];
  const equippedNames = Object.values(equipment).filter(e => e).map(e => e.name);
  for (const set of Object.values(EQUIPMENT_SETS)) {
    const count = set.pieces.filter(p => equippedNames.includes(p)).length;
    if (count >= 2) {
      for (let i = set.bonuses.length - 1; i >= 0; i--) {
        if (count >= set.bonuses[i].count) {
          active.push({ name: set.name, bonus: set.bonuses[i].label });
          break;
        }
      }
    }
  }
  return active;
}

// Item context menu
const itemCtxMenu = document.getElementById('item-context-menu');
const itemCtxName = document.getElementById('item-context-name');
let selectedItemIndex = -1;

function openItemMenu(e, index) {
  e.stopPropagation();
  const item = inventory[index];
  if (!item) return;

  selectedItemIndex = index;
  itemCtxName.textContent = `${item.icon} ${item.name}`;
  itemCtxName.style.color = getTierColor(item);

  // Change button text based on item type
  const useBtn = document.getElementById('ctx-use');
  if (item.type === 'weapon' || item.type === 'armor' || item.type === 'accessory') {
    useBtn.textContent = '⚔️ Equip';
  } else {
    useBtn.textContent = '✨ Use';
  }

  // Position near the clicked slot
  const rect = invWindow.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  itemCtxMenu.style.left = x + 'px';
  itemCtxMenu.style.top = y + 'px';
  itemCtxMenu.classList.remove('hidden');
}

function closeItemMenu() {
  itemCtxMenu.classList.add('hidden');
  selectedItemIndex = -1;
}

document.getElementById('ctx-use').addEventListener('click', () => {
  if (selectedItemIndex < 0 || !inventory[selectedItemIndex]) return;
  const item = inventory[selectedItemIndex];

  if (item.type === 'weapon' || item.type === 'armor' || item.type === 'accessory') {
    // Equip the item
    const slot = item.slot;
    if (slot && equipment[slot] !== undefined) {
      // Swap with currently equipped item
      const old = equipment[slot];
      equipment[slot] = item;
      inventory.splice(selectedItemIndex, 1);
      if (old) inventory.push(old);
      applyEquipmentStats();
      addLog(`Equipped ${item.icon} ${item.name}`, 'skill');
    }
  } else if (item.effect === 'heal') {
    hero.hp = Math.min(hero.maxHp, hero.hp + item.value);
    spawnDamageNumber(hero.x, hero.y - 100, item.value, 'heal');
    addLog(`Used ${item.icon} ${item.name}: +${item.value} HP`, 'heal');
    // Decrement stack or remove
    if (item.stackable && item.qty > 1) {
      item.qty--;
    } else {
      inventory.splice(selectedItemIndex, 1);
    }
    updateHealSlotUI(); // refresh Q slot in case of state sync

    // If Q heal slot is now empty, try to auto-fill it from remaining inventory potions
    if ((!healSlot || !healSlot.item) && item.effect === 'heal') {
      const invIndex = inventory.findIndex(i => i.effect === 'heal' && i.type === 'consumable');
      if (invIndex !== -1) {
        const pot = inventory[invIndex];
        if (!healSlot) healSlot = { item: null, cooldown: 0 };
        healSlot.item = { ...pot, qty: 1 };
        if (pot.qty > 1) pot.qty--; else inventory.splice(invIndex, 1);
        updateHealSlotUI();
        updateInventoryUI();
      }
    }
  }

  closeItemMenu();
  updateInventoryUI();
  updateHUD();
});

document.getElementById('ctx-discard').addEventListener('click', () => {
  if (selectedItemIndex < 0 || !inventory[selectedItemIndex]) return;
  const item = inventory[selectedItemIndex];
  if (item.stackable && item.qty > 1) {
    item.qty--;
    addLog(`Discarded 1x ${item.icon} ${item.name}`, 'damage');
  } else {
    addLog(`Discarded ${item.icon} ${item.name}`, 'damage');
    inventory.splice(selectedItemIndex, 1);
  }
  closeItemMenu();
  updateInventoryUI();
});

// Close context menu when clicking elsewhere
invWindow.addEventListener('click', (e) => {
  if (!itemCtxMenu.contains(e.target) && !e.target.classList.contains('bag-slot')) {
    closeItemMenu();
  }
});

document.getElementById('btn-speed-1').addEventListener('click', () => {
  speed = 1;
  document.getElementById('btn-speed-1').classList.add('active');
  document.getElementById('btn-speed-2').classList.remove('active');
  const btn4 = document.getElementById('btn-speed-4');
  if (btn4) btn4.classList.remove('active');
});
document.getElementById('btn-speed-2').addEventListener('click', () => {
  speed = 2;
  document.getElementById('btn-speed-2').classList.add('active');
  document.getElementById('btn-speed-1').classList.remove('active');
  const btn4 = document.getElementById('btn-speed-4');
  if (btn4) btn4.classList.remove('active');
});

// ─── Settings Menu ──────────────────────────────────────────────────────────
const settingsWindow = document.getElementById('settings-window');
const gameSettings = {
  bgmVolume: 30,
  sfxVolume: 100,
  bgmMuted: false,
  sfxMuted: false,
  chatNotifications: true,
  autoHeal: false,
  autoLoot: true,
  showDamageNumbers: true,
  screenShake: true,
  showHpBars: true,
  showBattleLog: true,
  showParticles: true,
};

// Load settings from localStorage
function loadSettings() {
  try {
    const raw = localStorage.getItem('idle-hero-rosa-settings');
    if (raw) {
      const saved = JSON.parse(raw);
      Object.assign(gameSettings, saved);
    }
  } catch (e) { /* ignore */ }
  applySettings();
}

function saveSettings() {
  try {
    localStorage.setItem('idle-hero-rosa-settings', JSON.stringify(gameSettings));
  } catch (e) { /* ignore */ }
}

function applySettings() {
  setBgmVolume(gameSettings.bgmVolume / 100);
  setSfxVolume(gameSettings.sfxVolume / 100);
  setBgmMuted(gameSettings.bgmMuted);
  setSfxMuted(gameSettings.sfxMuted);

  // Update UI elements
  document.getElementById('setting-bgm-vol').value = gameSettings.bgmVolume;
  document.getElementById('setting-bgm-val').textContent = gameSettings.bgmVolume + '%';
  document.getElementById('setting-sfx-vol').value = gameSettings.sfxVolume;
  document.getElementById('setting-sfx-val').textContent = gameSettings.sfxVolume + '%';
  document.getElementById('setting-bgm-mute').checked = gameSettings.bgmMuted;
  document.getElementById('setting-sfx-mute').checked = gameSettings.sfxMuted;
  document.getElementById('setting-chat-notify').checked = gameSettings.chatNotifications;
  document.getElementById('setting-auto-heal').checked = gameSettings.autoHeal;
  document.getElementById('setting-auto-loot').checked = gameSettings.autoLoot;
  document.getElementById('setting-show-dmg').checked = gameSettings.showDamageNumbers;
  document.getElementById('setting-screen-shake').checked = gameSettings.screenShake;
  document.getElementById('setting-show-hpbars').checked = gameSettings.showHpBars;
  document.getElementById('setting-show-log').checked = gameSettings.showBattleLog;
  document.getElementById('setting-show-particles').checked = gameSettings.showParticles;

  // Toggle battle log visibility
  document.getElementById('battle-log').style.display = gameSettings.showBattleLog ? '' : 'none';
}

// Open/close settings
const settingsBtn = document.getElementById('btn-settings');
if (settingsBtn) {
  settingsBtn.addEventListener('click', () => {
    if (settingsWindow) settingsWindow.classList.toggle('hidden');
  });
}
const settingsCloseBtn = document.getElementById('btn-settings-close');
if (settingsCloseBtn) {
  settingsCloseBtn.addEventListener('click', () => {
    if (settingsWindow) settingsWindow.classList.add('hidden');
  });
}

// Header nav buttons (Achievements + Settings)
const headerAchievementsBtn = document.getElementById('header-btn-achievements');
if (headerAchievementsBtn) {
  headerAchievementsBtn.addEventListener('click', () => {
    const win = document.getElementById('achievements-window');
    if (win) {
      win.classList.toggle('hidden');
      if (!win.classList.contains('hidden') && typeof renderAchievements === 'function') {
        const content = document.getElementById('achievements-content');
        if (content) renderAchievements(content);
      }
    }
  });
}

const headerSettingsBtn = document.getElementById('header-btn-settings');
if (headerSettingsBtn) {
  headerSettingsBtn.addEventListener('click', () => {
    if (settingsWindow) settingsWindow.classList.toggle('hidden');
  });
}

// Redeem Code button
const redeemCodeBtn = document.getElementById('btn-redeem-code');
if (redeemCodeBtn) {
  redeemCodeBtn.addEventListener('click', openCodeRedeemModal);
}

// BGM volume slider
document.getElementById('setting-bgm-vol').addEventListener('input', (e) => {
  gameSettings.bgmVolume = parseInt(e.target.value);
  document.getElementById('setting-bgm-val').textContent = gameSettings.bgmVolume + '%';
  setBgmVolume(gameSettings.bgmVolume / 100);
  saveSettings();
});

// SFX volume slider
document.getElementById('setting-sfx-vol').addEventListener('input', (e) => {
  gameSettings.sfxVolume = parseInt(e.target.value);
  document.getElementById('setting-sfx-val').textContent = gameSettings.sfxVolume + '%';
  setSfxVolume(gameSettings.sfxVolume / 100);
  saveSettings();
});

// Mute checkboxes
document.getElementById('setting-bgm-mute').addEventListener('change', (e) => {
  gameSettings.bgmMuted = e.target.checked;
  setBgmMuted(e.target.checked);
  saveSettings();
});

document.getElementById('setting-chat-notify').addEventListener('change', (e) => {
  gameSettings.chatNotifications = e.target.checked;
  saveSettings();
});

document.getElementById('setting-sfx-mute').addEventListener('change', (e) => {
  gameSettings.sfxMuted = e.target.checked;
  setSfxMuted(e.target.checked);
  saveSettings();
});

// Gameplay toggles
document.getElementById('setting-auto-heal').addEventListener('change', (e) => {
  gameSettings.autoHeal = e.target.checked;
  saveSettings();
});
document.getElementById('setting-auto-loot').addEventListener('change', (e) => {
  gameSettings.autoLoot = e.target.checked;
  saveSettings();
});
document.getElementById('setting-show-dmg').addEventListener('change', (e) => {
  gameSettings.showDamageNumbers = e.target.checked;
  saveSettings();
});
document.getElementById('setting-screen-shake').addEventListener('change', (e) => {
  gameSettings.screenShake = e.target.checked;
  saveSettings();
});

// Display toggles
document.getElementById('setting-show-hpbars').addEventListener('change', (e) => {
  gameSettings.showHpBars = e.target.checked;
  saveSettings();
});
document.getElementById('setting-show-log').addEventListener('change', (e) => {
  gameSettings.showBattleLog = e.target.checked;
  document.getElementById('battle-log').style.display = e.target.checked ? '' : 'none';
  saveSettings();
});
document.getElementById('setting-show-particles').addEventListener('change', (e) => {
  gameSettings.showParticles = e.target.checked;
  saveSettings();
});

// Save now button
document.getElementById('btn-save-now').addEventListener('click', () => {
  saveGame();
  addLog('💾 Game saved!', 'info');
});

// Reset game button
document.getElementById('btn-reset-game').addEventListener('click', () => {
  if (confirm('Are you sure? This will delete ALL progress!')) {
    localStorage.removeItem('idle-hero-rosa-save');
    localStorage.removeItem('idle-hero-rosa-settings');
    location.reload();
  }
});

// Export Save
document.getElementById('btn-export-save').addEventListener('click', () => {
  try {
    const saveData = {
      version: 1,
      hero: {
        level: hero.level, hp: hero.hp, maxHp: hero.maxHp,
        mp: hero.mp, maxMp: hero.maxMp, mpRegen: hero.mpRegen,
        attack: hero.attack, defence: hero.defence,
        critChance: hero.critChance, critMultiplier: hero.critMultiplier,
        dodgeChance: hero.dodgeChance, parryChance: hero.parryChance,
        exp: hero.exp, expToNext: hero.expToNext,
        gold: hero.gold, kills: hero.kills,
      },
      wave,
      currentArea,
      currentStage,
      stageProgress: { ...stageProgress },
      inventory: inventory.slice(),
      equipment: { ...equipment },
      skillSlots: skillSlots.map(slot => ({ id: slot.id, item: slot.item })),
      healSlot: healSlot,
      claimedSkillLevels: claimedSkillLevels.slice(),
      skillPoints,
      playerClass: playerClass,
      prestigeCount,
      astralEssence,
      gems,
      redeemedCodes,
      gachaStats,
      permanentBonuses: { ...permanentBonuses },
    };

    const dataStr = JSON.stringify(saveData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);

    const exportFileDefaultName = `rosa-save-${new Date().toISOString().slice(0,10)}.json`;

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();

    addLog('📤 Save exported!', 'info');
  } catch (e) {
    addLog('Failed to export save.', 'damage');
    console.error(e);
  }
});

// Import Save
const importFileInput = document.getElementById('import-save-file');
document.getElementById('btn-import-save').addEventListener('click', () => {
  importFileInput.click();
});

function sanitizeImportedSaveValue(value, depth = 0) {
  if (depth > 8) return null;
  if (typeof value === 'string') {
    return value
      .normalize('NFKC')
      .replace(/[<>"'`]/g, '')
      .slice(0, 160);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean' || value == null) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 250).map((item) => sanitizeImportedSaveValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    for (const [key, nested] of Object.entries(value).slice(0, 80)) {
      const cleanKey = key.replace(/[^\w-]/g, '').slice(0, 48);
      if (cleanKey) clean[cleanKey] = sanitizeImportedSaveValue(nested, depth + 1);
    }
    return clean;
  }
  return null;
}

importFileInput.addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 150_000) {
    addLog('Save file is too large.', 'damage');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const importedData = sanitizeImportedSaveValue(JSON.parse(e.target.result));

      if (!importedData || importedData.version !== 1 || typeof importedData.hero !== 'object') {
        addLog('Invalid save file.', 'damage');
        return;
      }
      if ((importedData.inventory && !Array.isArray(importedData.inventory)) ||
          (importedData.skillSlots && !Array.isArray(importedData.skillSlots)) ||
          (importedData.claimedSkillLevels && !Array.isArray(importedData.claimedSkillLevels)) ||
          (importedData.redeemedCodes && !Array.isArray(importedData.redeemedCodes))) {
        addLog('Invalid save file.', 'damage');
        return;
      }
      if ((importedData.inventory?.length || 0) > 200 || (importedData.skillSlots?.length || 0) > 8) {
        addLog('Save file contains too much data.', 'damage');
        return;
      }

      // Apply data (similar to loadGame)
      hero.level = importedData.hero.level || 1;
      hero.hp = importedData.hero.hp || HERO_BASE.hp;
      hero.maxHp = (importedData.hero.maxHp || HERO_BASE.hp);
      hero.maxMp = importedData.hero.maxMp || 100;
      hero.mp = Math.min(hero.maxMp, importedData.hero.mp ?? hero.maxMp);
      hero.mpRegen = importedData.hero.mpRegen || 8;
      hero.attack = importedData.hero.attack || HERO_BASE.attack;
      hero.defence = importedData.hero.defence || HERO_BASE.defence;
      hero.critChance = importedData.hero.critChance || HERO_BASE.critChance;
      hero.critMultiplier = importedData.hero.critMultiplier || HERO_BASE.critMultiplier;
      hero.dodgeChance = importedData.hero.dodgeChance || 0.12;
      hero.parryChance = importedData.hero.parryChance || 0.08;
      hero.exp = importedData.hero.exp || 0;
      hero.expToNext = importedData.hero.expToNext || EXP_TABLE[0];
      hero.gold = importedData.hero.gold || 0;
      hero.kills = importedData.hero.kills || 0;

      wave = importedData.wave || 1;
      currentArea = importedData.currentArea === AREA_CAVE ? AREA_CAVE : AREA_FIELD;
      stageProgress = normalizeStageProgress(importedData.stageProgress);
      currentStage = importedData.currentStage === STAGE_DESERT && isStageUnlocked(STAGE_DESERT)
        ? STAGE_DESERT
        : STAGE_GRASS_FIELD;
      if (currentStage === STAGE_DESERT) currentArea = AREA_FIELD;

      inventory.length = 0;
      if (importedData.inventory) {
        importedData.inventory.forEach(item => inventory.push(item));
      }

      for (const slot of Object.keys(equipment)) {
        equipment[slot] = importedData.equipment?.[slot] || null;
      }

      claimedSkillLevels = Array.isArray(importedData.claimedSkillLevels) ? importedData.claimedSkillLevels : [];
      skillPoints = importedData.skillPoints || 0;
      playerClass = importedData.playerClass || 'knight';
      healSlot = importedData.healSlot || null;
      // Sanitize heal slot on load
      if (healSlot && healSlot.item && (healSlot.item.qty || 0) <= 0) {
        healSlot.item = null;
      }

      prestigeCount = importedData.prestigeCount || 0;
      astralEssence = importedData.astralEssence || 0;
      gems = importedData.gems || 0;
      redeemedCodes = Array.isArray(importedData.redeemedCodes) ? importedData.redeemedCodes : [];
      gachaStats = importedData.gachaStats || { weaponPulls: 0, armorPulls: 0 };
      if (importedData.permanentBonuses) {
        permanentBonuses = { ...permanentBonuses, ...importedData.permanentBonuses };
      }

      // Re-apply bonuses
      hero.maxHp += (permanentBonuses.hp || 0);
      hero.attack += (permanentBonuses.attack || 0);
      hero.defence += (permanentBonuses.defence || 0);
      hero.critChance += (permanentBonuses.critChance || 0);

      skillSlots.forEach((slot, index) => {
        const savedSlot = importedData.skillSlots?.[index];
        slot.item = savedSlot?.item || null;
        slot.cooldown = 0;
        if (slot.item?.type === 'skill') {
          const fresh = createSkillItem(slot.item.skillId, slot.item.level || 1);
          slot.item = fresh || null;
        }
      });

      applyEquipmentStats();
      updateSkillSlotUI();
      updateHealSlotUI();
      updateHUD();

      // Save the imported data
      saveGame();

      addLog('📥 Save imported successfully!', 'levelup');

      // Close settings if open
      const settingsWin = document.getElementById('settings-window');
      if (settingsWin) settingsWin.classList.add('hidden');

    } catch (err) {
      addLog('Failed to import save file. Make sure it is a valid .json save.', 'damage');
      console.error(err);
    }

    // Reset file input
    event.target.value = '';
  };

  reader.readAsText(file);
});

// ─── Support Buttons ────────────────────────────────────────────────────────
document.getElementById('btn-support-ko-fi')?.addEventListener('click', () => {
  window.open('https://ko-fi.com/YOUR_USERNAME', '_blank', 'noopener,noreferrer');
});

// Load settings on start
loadSettings();

// ─── Scoreboard & Social ────────────────────────────────────────────────────
const SCORE_KEY = 'idle-hero-rosa-scores';
const scoreboardWindow = document.getElementById('scoreboard-window');
let scoreTab = 'records';
let playerName = sanitizePlayerName(localStorage.getItem('idle-hero-rosa-name') || 'Rosa') || 'Rosa';

function sanitizePlayerName(name) {
  return String(name || '')
    .normalize('NFKC')
    .replace(/[^\w -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

// Helper: the name the player chose at the very start (synced to chat + HUD + leaderboards)
function getDisplayName() {
  if (typeof getCurrentUsername === 'function') {
    const chatName = getCurrentUsername();
    if (chatName) return chatName;
  }
  return playerName || 'Rosa';
}

function getPastRunName(name) {
  const profileName = getUserProfile()?.name;
  const chatName = typeof getCurrentUsername === 'function' ? getCurrentUsername() : null;
  if (playerName && (name === profileName || name === chatName)) return playerName;
  return name || playerName || 'Rosa';
}

// Legacy achievements code removed (consolidated into main ACHIEVEMENTS system).

function getScores() {
  try {
    const raw = localStorage.getItem(SCORE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}

function updateScores() {
  const scores = getScores();
  scores.bestWave = Math.max(scores.bestWave || 0, wave);
  scores.bestLevel = Math.max(scores.bestLevel || 0, hero.level);
  scores.totalKills = hero.kills;
  scores.totalGoldEarned = Math.max(scores.totalGoldEarned || 0, hero.gold);
  scores.bestKillStreak = Math.max(scores.bestKillStreak || 0, hero.kills);
  scores.playerName = playerName;
  scores.lastPlayed = Date.now();

  // Check achievements
  if (!scores.achievements) scores.achievements = [];
  for (const ach of ACHIEVEMENTS) {
    if (!scores.achievements.includes(ach.id) && ach.check()) {
      scores.achievements.push(ach.id);
      hero.gold += ach.reward;
      addLog(`🎖️ Achievement: ${ach.name}! +${currencyName(ach.reward)}`, 'levelup');
    }
  }

  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(scores));
  } catch (e) { /* ignore */ }

  // Sync to Supabase leaderboard (non-blocking)
  scheduleSupabaseSync();

  return scores;
}

// ─── Unified Supabase Sync (batched, debounced) ─────────────────────────────
let supabaseSyncTimer = null;
let lastSupabaseSync = 0;
const SUPABASE_SYNC_INTERVAL = 120000; // Sync at most every 2 minutes
let supabaseSyncPending = false;

function scheduleSupabaseSync() {
  if (supabaseSyncPending) return;
  supabaseSyncPending = true;

  const now = Date.now();
  const timeSinceLast = now - lastSupabaseSync;
  const delay = Math.max(0, SUPABASE_SYNC_INTERVAL - timeSinceLast);

  if (supabaseSyncTimer) clearTimeout(supabaseSyncTimer);
  supabaseSyncTimer = setTimeout(() => {
    supabaseSyncPending = false;
    performSupabaseSync();
  }, delay);
}

function forceSupabaseSync() {
  supabaseSyncPending = false;
  if (supabaseSyncTimer) clearTimeout(supabaseSyncTimer);
  performSupabaseSync();
}

async function performSupabaseSync() {
  lastSupabaseSync = Date.now();

  const scores = getScores();
  const user = getCurrentUser();
  const configured = await isSupabaseConfigured?.();
  if (!configured) return;

  try {
    // Single batched leaderboard upsert (wave covers the most important metric)
    const safeWave = Math.min(Math.max(0, Math.floor(scores.bestWave || wave || 0)), 10000);
    const safeEssence = Math.min(Math.max(0, Math.floor(astralEssence || 0)), 200000);
    const safePrestige = Math.min(Math.max(0, Math.floor(prestigeCount || 0)), 1000);

    // Submit all leaderboard scores in parallel (fewer round-trips)
    await Promise.all([
      submitLeaderboardScore('wave', safeWave),
      submitLeaderboardScore('essence', safeEssence),
      submitLeaderboardScore('prestige', safePrestige),
    ]);

    // If signed in with Google, also save user data
    if (user) {
      const profile = getUserProfile();
      await saveUserData({
        gems,
        username: profile?.name || getCurrentUsername(),
        bestWave: safeWave,
        bestLevel: Math.min(Math.max(0, Math.floor(scores.bestLevel || hero.level || 0)), 100),
        totalKills: Math.min(Math.max(0, Math.floor(scores.totalKills || hero.kills || 0)), 999999),
        saveData: null,
      });
    }
  } catch (e) {
    // Silent fail — don't disrupt gameplay
  }
}

function recordBossKill() {
  const scores = getScores();
  scores.bossKills = (scores.bossKills || 0) + 1;
  try { localStorage.setItem(SCORE_KEY, JSON.stringify(scores)); } catch (e) { /* ignore */ }
}

function addLeaderboardEntry() {
  const user = getCurrentUser();
  if (!user) {
    addLog('Sign in with Google to record Past Runs in the cloud.', 'info');
    return;
  }

  const entry = {
    name: playerName || getDisplayName(),
    wave: wave,
    level: hero.level,
    kills: hero.kills,
    survivalTime: getSurvivalTimeSeconds(),     // seconds survived this run
    survivalTimeStr: getSurvivalTimeFormatted(), // formatted string for display
    playerClass,
    date: Date.now(),
  };

  savePastRun({
    username: entry.name,
    wave: entry.wave,
    level: entry.level,
    kills: entry.kills,
    survivalTime: entry.survivalTime,
    playerClass: entry.playerClass,
    date: entry.date,
  }).catch(() => {});

  // Force immediate Supabase sync on run end
  forceSupabaseSync();
}

// Render scoreboard tabs
function renderScoreboard() {
  const content = document.getElementById('scoreboard-content');
  if (scoreTab === 'records') renderRecords(content);
  else if (scoreTab === 'achievements') renderAchievements(content);
  else renderSocial(content);
}

function escapeHtml(value) {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;'); // extra protection against template injection
}

function renderRecords(el) {
  const scores = updateScores();
  const isSignedIn = !!getCurrentUser();

  const renderRunList = (runs, sourceLabel = '') => {
    if (!runs.length) return '';

    let html = '<div style="margin-top:12px;"><div class="social-title">🏅 Past Runs';
    if (sourceLabel) html += ` <span style="opacity:.55;font-size:10px;">${sourceLabel}</span>`;
    html += '</div>';

    runs.forEach((entry, i) => {
      const rank = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
      const timeStr = entry.survivalTimeStr || (entry.survivalTime ? `${Math.floor(entry.survivalTime/60)}:${(entry.survivalTime%60).toString().padStart(2,'0')}` : '');
      html += `<div class="leaderboard-entry"><span class="leaderboard-rank">${rank}</span><span class="leaderboard-name">${escapeHtml(getPastRunName(entry.name))}</span><span class="leaderboard-score">W${entry.wave} ${timeStr ? timeStr + ' ' : ''}Lv${entry.level} (${entry.kills}K)</span></div>`;
    });

    html += '</div>';
    return html;
  };

  el.innerHTML = `
    <div class="record-list">
      <div class="record-row"><span class="record-label">🌊 Best Wave</span><span class="record-value">${scores.bestWave || wave}</span></div>
      <div class="record-row"><span class="record-label">⬆️ Best Level</span><span class="record-value">${scores.bestLevel || hero.level}</span></div>
      <div class="record-row"><span class="record-label">💀 Total Kills</span><span class="record-value">${hero.kills}</span></div>
      <div class="record-row"><span class="record-label">⭐ Bosses Killed</span><span class="record-value">${scores.bossKills || 0}</span></div>
      <div class="record-row"><span class="record-label">Currency</span><span class="record-value">${formatCurrency(hero.gold)}</span></div>
      <div class="record-row"><span class="record-label">🎖️ Achievements</span><span class="record-value">${(scores.achievements || []).length}/${ACHIEVEMENTS.length}</span></div>
      <div class="record-row"><span class="record-label">⏱️ Current Run</span><span class="record-value">Wave ${wave} | Lv.${hero.level}</span></div>
    </div>
  `;

  if (isSignedIn) {
    loadPastRuns(20).then((result) => {
      if (scoreTab !== 'records' || !el.isConnected) return;
      if (result.success && result.runs.length) {
        el.querySelector('.record-list')?.insertAdjacentHTML('afterend', renderRunList(result.runs, 'cloud'));
      }
    }).catch(() => {});
  }
}

function renderAchievements(el) {
  const scores = getScores();
  const unlocked = scores.achievements || [];

  let html = '<div class="achievement-list">';
  for (const ach of ACHIEVEMENTS) {
    const isUnlocked = unlocked.includes(ach.id);
    html += `
      <div class="achievement-row ${isUnlocked ? 'unlocked' : ''}">
        <span class="achievement-icon">${isUnlocked ? ach.icon : '🔒'}</span>
        <div class="achievement-info">
          <div class="achievement-name">${ach.name}</div>
          <div class="achievement-desc">${ach.desc}</div>
        </div>
        <span class="achievement-reward">${isUnlocked ? '✓' : formatCurrency(ach.reward)}</span>
      </div>
    `;
  }
  html += '</div>';
  el.innerHTML = html;
}

function renderSocial(el) {
  const scores = getScores();
  const shareText = `⚔️ Himeco Quest — Wave ${scores.bestWave || wave} | Level ${scores.bestLevel || hero.level} | ${hero.kills} kills! Can you beat my score?`;

  el.innerHTML = `
    <div class="social-section">
      <div class="social-title">👤 Player Name</div>
      <div style="background:rgba(30,30,50,0.6);border:1px solid rgba(100,100,140,0.3);border-radius:4px;padding:7px 10px;font-size:14px;color:#ddd;font-family:'Courier New',monospace;margin-bottom:6px;">
        ${escapeHtml(playerName)}
      </div>
      <div style="font-size:10px;opacity:0.55;margin-bottom:4px;">Chosen at the start of your adventure</div>
    </div>
    <div class="social-section">
      <div class="social-title">📤 Share Your Score</div>
      <p style="font-size:11px;color:#888;margin-bottom:8px;">${shareText}</p>
      <div class="share-buttons">
        <button class="share-btn" id="btn-share-copy">📋 Copy</button>
        <button class="share-btn" id="btn-share-twitter">🐦 Twitter</button>
        <button class="share-btn" id="btn-share-screenshot">📸 Screenshot</button>
      </div>
    </div>
    <div class="social-section">
      <div class="social-title">🏅 Hall of Fame</div>
      <p style="font-size:10px;color:#666;margin-bottom:6px;">Sign in with Google to record runs in Supabase.</p>
      <button class="social-btn" id="btn-add-run">📝 Record Current Run</button>
    </div>
  `;

  document.getElementById('btn-share-copy').addEventListener('click', () => {
    navigator.clipboard.writeText(shareText).then(() => {
      addLog('📋 Score copied to clipboard!', 'info');
    }).catch(() => {
      addLog('Could not copy to clipboard', 'damage');
    });
  });

  document.getElementById('btn-share-twitter').addEventListener('click', () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  });

  document.getElementById('btn-share-screenshot').addEventListener('click', () => {
    // Create a screenshot of the canvas
    const link = document.createElement('a');
    link.download = `rosa-wave${wave}-lv${hero.level}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    addLog('📸 Screenshot saved!', 'info');
  });

  document.getElementById('btn-add-run').addEventListener('click', () => {
    addLeaderboardEntry();
    if (getCurrentUser()) {
      addLog('📝 Run recorded to cloud Hall of Fame!', 'info');
    }
    renderScoreboard();
  });
}

// ─── Auth (Google Login) ─────────────────────────────────────────────────────
const authBtn = document.getElementById('btn-auth');

function updateAuthButton() {
  const user = getCurrentUser();
  const profile = getUserProfile();
  if (user && profile) {
    authBtn.title = `Signed in as ${profile.name} (${profile.email})`;
    authBtn.textContent = '✅';
    authBtn.classList.add('auth-signed-in');
  } else {
    authBtn.title = 'Sign in with Google to save gems & progress';
    authBtn.textContent = '👤';
    authBtn.classList.remove('auth-signed-in');
  }
}

authBtn.addEventListener('click', async () => {
  const user = getCurrentUser();
  if (user) {
    // Already signed in — show options
    const profile = getUserProfile();
    const action = confirm(`Signed in as ${profile.name} (${profile.email}).\n\nClick OK to sign out, or Cancel to stay signed in.`);
    if (action) {
      await signOut();
      updateAuthButton();
      addLog('👤 Signed out.', 'info');
    }
  } else {
    // Sign in with Google
    const result = await signInWithGoogle();
    if (result.error) {
      addLog(`⚠️ Sign-in failed: ${result.error}`, 'damage');
    }
    // Redirect happens automatically — page will reload after Google auth
  }
});

// Listen for auth changes (e.g. after redirect back from Google)
onAuthChange(async (user, event) => {
  updateAuthButton();
  if (user && (event === 'SIGNED_IN' || event === 'INITIAL')) {
    const profile = getUserProfile();
    if (event === 'SIGNED_IN') {
      addLog(`✅ Signed in as ${profile.name}!`, 'levelup');
    }

    // Set chat username to Google display name
    if (profile.name && typeof setUsername === 'function') {
      setUsername(profile.name);
    }

    // Load cloud data on sign-in
    const userData = await loadUserData();
    if (userData.success && !userData.isNew) {
      // Merge gems: take the higher value between local and cloud
      if (userData.gems > gems) {
        gems = userData.gems;
        updateHeaderStats();
        addLog(`💎 Synced ${gems} gems from cloud.`, 'info');
      }
    }

    // Trigger a sync to save current state
    forceSupabaseSync();
  }
});

updateAuthButton();

// Scoreboard UI events
document.getElementById('btn-scoreboard').addEventListener('click', () => {
  scoreboardWindow.classList.toggle('hidden');
  if (!scoreboardWindow.classList.contains('hidden')) {
    updateScores();
    renderScoreboard();
  }
});
document.getElementById('btn-scoreboard-close').addEventListener('click', () => {
  scoreboardWindow.classList.add('hidden');
});

// ─── Control Mode Toggle ────────────────────────────────────────────────────
const btnControlMode = document.getElementById('btn-control-mode');
btnControlMode.addEventListener('click', () => {
  manualMode = !manualMode;
  btnControlMode.textContent = manualMode ? '🎮 Manual' : '🤖 Auto';
  addLog(manualMode ? '🎮 Manual mode: WASD to move, E for special!' : '🤖 Auto mode: Skills auto, but you can still move with WASD!', 'info');
});

document.getElementById('score-tab-records').addEventListener('click', () => {
  scoreTab = 'records';
  document.querySelectorAll('.score-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('score-tab-records').classList.add('active');
  renderScoreboard();
});
document.getElementById('score-tab-achievements').addEventListener('click', () => {
  scoreTab = 'achievements';
  document.querySelectorAll('.score-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('score-tab-achievements').classList.add('active');
  renderScoreboard();
});
document.getElementById('score-tab-social').addEventListener('click', () => {
  scoreTab = 'social';
  document.querySelectorAll('.score-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('score-tab-social').classList.add('active');
  renderScoreboard();
});

// Check achievements periodically (every 30 seconds)
setInterval(() => { updateScores(); }, 30000);

// ─── Town System ────────────────────────────────────────────────────────────
const townScreen = document.getElementById('town-screen');
const shopWindow = document.getElementById('shop-window');
const shopItems = document.getElementById('shop-items');
const shopTitle = document.getElementById('shop-title');
const shopGoldCount = document.getElementById('shop-gold-count');

const SHOP_DATA = {
  weapons: {
    name: 'Blacksmith',
    items: [
      { name: 'Iron Sword', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 5 }, price: 50 },
      { name: 'Steel Sword', icon: '🗡️', type: 'weapon', slot: 'mainhand', stats: { attack: 10 }, price: 150 },
      { name: 'Iron Shield', icon: '🛡️', type: 'armor', slot: 'offhand', stats: { defence: 3 }, price: 80 },
      { name: 'Iron Helmet', icon: '🪖', type: 'armor', slot: 'helmet', stats: { defence: 2 }, price: 60 },
      { name: 'Chainmail', icon: '🦺', type: 'armor', slot: 'body', stats: { defence: 5 }, price: 120 },
    ],
  },
  potions: {
    name: 'Alchemist',
    items: [
      { name: 'Health Potion', icon: '❤️', type: 'consumable', effect: 'heal', value: 30, stackable: true, maxStack: 20, price: 15 },
      { name: 'Greater Health Potion', icon: '💖', type: 'consumable', effect: 'heal', value: 80, stackable: true, maxStack: 20, price: 40 },
    ],
  },
  accessories: {
    name: 'Jeweller',
    items: [
      { name: 'Silver Ring', icon: '💍', type: 'accessory', slot: 'ring1', stats: { defence: 2 }, price: 100 },
      { name: 'Gold Ring', icon: '💍', type: 'accessory', slot: 'ring2', stats: { attack: 2, defence: 1 }, price: 200 },
      { name: 'Amulet of Vigour', icon: '📿', type: 'accessory', slot: 'necklace', stats: { defence: 3 }, price: 180 },
    ],
  },
};

// ─── Crafting Recipes ───────────────────────────────────────────────────────
const CRAFT_RECIPES = [
  {
    name: 'Wolf Armour',
    icon: '🐺',
    type: 'armor',
    slot: 'body',
    stats: { defence: 8, attack: 2 },
    price: 160,
    rarity: 'rare',
    materials: [{ name: 'Wolf Leather', qty: 20 }],
  },
  {
    name: 'Wolf Boots',
    icon: '👢',
    type: 'armor',
    slot: 'boots',
    stats: { defence: 4 },
    price: 80,
    rarity: 'uncommon',
    materials: [{ name: 'Wolf Leather', qty: 10 }],
  },
  {
    name: 'Wolf Helm',
    icon: '🪖',
    type: 'armor',
    slot: 'helmet',
    stats: { defence: 5, attack: 1 },
    price: 100,
    rarity: 'uncommon',
    materials: [{ name: 'Wolf Leather', qty: 12 }],
  },

  // ─── Iron Armor Set (Set tier) ─ craftable from Iron Ore, high defence + bounce set bonus
  {
    name: 'Iron Helm',
    icon: '⛑️',
    type: 'armor',
    slot: 'helmet',
    stats: { defence: 7 },
    price: 145,
    rarity: 'set',
    materials: [{ name: 'Iron Ore', qty: 9 }],
  },
  {
    name: 'Iron Plate',
    icon: '🛡️',
    type: 'armor',
    slot: 'body',
    stats: { defence: 13 },
    price: 235,
    rarity: 'set',
    materials: [{ name: 'Iron Ore', qty: 20 }],
  },
  {
    name: 'Iron Gauntlets',
    icon: '🧤',
    type: 'armor',
    slot: 'hands',
    stats: { defence: 6 },
    price: 115,
    rarity: 'set',
    materials: [{ name: 'Iron Ore', qty: 8 }],
  },
  {
    name: 'Iron Greaves',
    icon: '👖',
    type: 'armor',
    slot: 'legs',
    stats: { defence: 8 },
    price: 135,
    rarity: 'set',
    materials: [{ name: 'Iron Ore', qty: 11 }],
  },

  // ─── Wolf Armor Set (Set tier) ─ craftable from Wolf Leather, crit focused set bonus
  {
    name: 'Wolf Hood',
    icon: '🐺',
    type: 'armor',
    slot: 'helmet',
    stats: { defence: 5, critChance: 0.04 },
    price: 155,
    rarity: 'set',
    materials: [{ name: 'Wolf Leather', qty: 14 }],
  },
  {
    name: 'Wolf Hide',
    icon: '🦺',
    type: 'armor',
    slot: 'body',
    stats: { defence: 10, critChance: 0.05 },
    price: 245,
    rarity: 'set',
    materials: [{ name: 'Wolf Leather', qty: 24 }],
  },
  {
    name: 'Wolf Claws',
    icon: '🐾',
    type: 'armor',
    slot: 'hands',
    stats: { defence: 4, attack: 2, critChance: 0.03 },
    price: 125,
    rarity: 'set',
    materials: [{ name: 'Wolf Leather', qty: 13 }],
  },
  {
    name: 'Wolf Greaves',
    icon: '👢',
    type: 'armor',
    slot: 'boots',
    stats: { defence: 6, critChance: 0.04 },
    price: 140,
    rarity: 'set',
    materials: [{ name: 'Wolf Leather', qty: 15 }],
  },
];

// ─── Mystery Merchant Item Pool ─────────────────────────────────────────────
const MYSTERY_POOL = [
  // Rare weapons
  { name: 'Flame Dagger', icon: '🔥', type: 'weapon', slot: 'mainhand', stats: { attack: 11 }, price: 120, rarity: 'rare' },
  { name: 'Frost Blade', icon: '❄️', type: 'weapon', slot: 'mainhand', stats: { attack: 13 }, price: 150, rarity: 'rare' },
  { name: 'Shadow Katana', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 16 }, price: 200, rarity: 'rare' },
  { name: 'Thunder Axe', icon: '⚡', type: 'weapon', slot: 'mainhand', stats: { attack: 18 }, price: 250, rarity: 'rare' },
  // Rare armour
  { name: 'Phantom Cloak', icon: '🧥', type: 'armor', slot: 'body', stats: { defence: 7 }, price: 130, rarity: 'rare' },
  { name: 'Dragonhide Vest', icon: '🦺', type: 'armor', slot: 'body', stats: { defence: 10, attack: 2 }, price: 180, rarity: 'rare' },
  { name: 'Winged Helm', icon: '🪖', type: 'armor', slot: 'helmet', stats: { defence: 6 }, price: 110, rarity: 'rare' },
  { name: 'Boots of Haste', icon: '👢', type: 'armor', slot: 'boots', stats: { defence: 4 }, price: 90, rarity: 'rare' },
  // Rare accessories
  { name: 'Ring of Fortune', icon: '💍', type: 'accessory', slot: 'ring1', stats: { attack: 3, defence: 2 }, price: 160, rarity: 'rare' },
  { name: 'Amulet of Shadows', icon: '📿', type: 'accessory', slot: 'necklace', stats: { attack: 4 }, price: 140, rarity: 'rare' },
  { name: 'Cursed Band', icon: '💍', type: 'accessory', slot: 'ring2', stats: { attack: 6 }, price: 200, rarity: 'rare' },
  // Epic (rare chance)
  { name: 'Blade of Chaos', icon: '⚔️', type: 'weapon', slot: 'mainhand', stats: { attack: 22 }, price: 350, rarity: 'epic' },
  { name: 'Aegis Plate', icon: '🛡️', type: 'armor', slot: 'body', stats: { defence: 13, attack: 3 }, price: 400, rarity: 'epic' },
  { name: 'Crown of Stars', icon: '👑', type: 'armor', slot: 'helmet', stats: { attack: 4, defence: 8 }, price: 320, rarity: 'epic' },
];

let mysteryStock = [];

function refreshMysteryStock() {
  mysteryStock = [];
  // Pick 4 random items from the pool
  const pool = [...MYSTERY_POOL];
  const count = Math.min(4, pool.length);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    mysteryStock.push({ ...pool[idx] });
    pool.splice(idx, 1);
  }
}

// Refresh stock on first load
refreshMysteryStock();

// ─── Enchanting & Gems ──────────────────────────────────────────────────────
const ENCHANT_BONUSES = [
  { name: 'of Power', stat: 'attack', min: 1, max: 4 },
  { name: 'of Fortitude', stat: 'defence', min: 1, max: 4 },
  { name: 'of the Bear', stat: 'attack', min: 2, max: 6 },
  { name: 'of the Turtle', stat: 'defence', min: 2, max: 6 },
  { name: 'of Fury', stat: 'attack', min: 4, max: 8 },
  { name: 'of the Mountain', stat: 'defence', min: 4, max: 8 },
];

const GEM_TYPES = [
  { name: 'Ruby', icon: '🔴', stat: 'attack', value: 5, price: 80 },
  { name: 'Sapphire', icon: '🔵', stat: 'defence', value: 5, price: 80 },
  { name: 'Emerald', icon: '🟢', stat: 'attack', value: 4, price: 55 },
  { name: 'Topaz', icon: '🟡', stat: 'defence', value: 4, price: 55 },
  { name: 'Diamond', icon: '💎', stat: 'attack', value: 8, price: 160 },
  { name: 'Onyx', icon: '⚫', stat: 'defence', value: 8, price: 160 },
  { name: 'Amethyst', icon: '🟣', stat: 'attack', value: 6, price: 95 },
  { name: 'Jade', icon: '🟢', stat: 'defence', value: 6, price: 95 },
];

// Enchant cost scales with item level / existing enchants
function getEnchantCost(item) {
  const enchants = item.enchants || 0;
  return 50 + enchants * 40;
}

// ─── Item Durability ────────────────────────────────────────────────────────
const MAX_DURABILITY = 100;
const DURABILITY_LOSS_PER_HIT = 0.5; // lose 0.5 durability per hero attack
const REPAIR_COST_PER_POINT = 1; // 1 copper per durability point

document.getElementById('btn-town').addEventListener('click', () => {
  if (inTown) {
    openStageSelectionWindow({ resetRun: false, canClose: true });
  } else {
    enterTown();
  }
});

document.getElementById('btn-map')?.addEventListener('click', () => {
  openStageSelectionWindow({ resetRun: false, canClose: true });
});

document.getElementById('btn-leave-town')?.addEventListener('click', leaveTown);

function enterTown() {
  inTown = true;
  townScreen.classList.remove('hidden');
  shopWindow.classList.add('hidden');
  prestigeShopWindow.classList.add('hidden');
  document.getElementById('btn-town').textContent = '⚔️ Field';
  // Position Rosa in town centre-bottom
  townHero.x = canvas.width * 0.5;
  townHero.y = canvas.height * 0.7;
  playBgm('town');

  // Initialize spread kids from ratios (supports resized canvas / bigger town)
  for (const kid of townKids) {
    kid.x = kid.xRatio * canvas.width;
    kid.y = kid.yRatio * canvas.height;
    kid.vx = 0;
    kid.vy = 0;
    kid.dirChangeTimer = 400 + Math.random() * 800;
  }

  updateTownButtons();
}

function leaveTown() {
  inTown = false;
  townScreen.classList.add('hidden');
  shopWindow.classList.add('hidden');
  prestigeShopWindow.classList.add('hidden');
  document.getElementById('btn-town').textContent = '🏘️ Town';
  playBgm('field');
}

// updateTownButtons is kept for potential future use, but Prestige/Astral are now NPCs
function updateTownButtons() {
  // No longer needed for old fixed buttons (now handled as townNPCs)
}

// Town hero movement state (moved to top of State section)

// Town NPCs - spread out across larger town space
const townNPCs = [
  { id: 'weapons', name: 'Blacksmith', icon: '⚔️', xRatio: 0.10, yRatio: 0.22, radius: 60 },
  { id: 'potions', name: 'Alchemist', icon: '🧪', xRatio: 0.26, yRatio: 0.14, radius: 60 },
  { id: 'prestige', name: 'Prestige Hall', icon: '✨', xRatio: 0.38, yRatio: 0.18, radius: 70 },
  { id: 'astral', name: 'Astral Nexus', icon: '🌌', xRatio: 0.58, yRatio: 0.22, radius: 70 },
  { id: 'gacha', name: 'Gem Gacha', icon: '🎰', xRatio: 0.48, yRatio: 0.55, radius: 65 },
  { id: 'accessories', name: 'Jeweller', icon: '💎', xRatio: 0.88, yRatio: 0.20, radius: 60 },
  { id: 'crafting', name: 'Crafter', icon: '🔨', xRatio: 0.82, yRatio: 0.68, radius: 60 },
  { id: 'mystery', name: 'Mystery Merchant', icon: '🃏', xRatio: 0.12, yRatio: 0.68, radius: 60 },
  { id: 'enchanter', name: 'Enchanter', icon: '✨', xRatio: 0.66, yRatio: 0.76, radius: 60 },
];

// Town decorations - FF6 inspired charming town (more spread for bigger feel)
const townTrees = [
  { xRatio: 0.05, yRatio: 0.12, scale: 0.85 },
  { xRatio: 0.14, yRatio: 0.08, scale: 1.0 },
  { xRatio: 0.08, yRatio: 0.38, scale: 0.95 },
  { xRatio: 0.04, yRatio: 0.58, scale: 1.05 },
  { xRatio: 0.18, yRatio: 0.82, scale: 0.9 },
  { xRatio: 0.35, yRatio: 0.06, scale: 0.8 },
  { xRatio: 0.62, yRatio: 0.09, scale: 0.95 },
  { xRatio: 0.92, yRatio: 0.10, scale: 0.85 },
  { xRatio: 0.96, yRatio: 0.38, scale: 1.0 },
  { xRatio: 0.90, yRatio: 0.58, scale: 1.1 },
  { xRatio: 0.85, yRatio: 0.82, scale: 0.9 },
  { xRatio: 0.48, yRatio: 0.86, scale: 0.75 },
  { xRatio: 0.22, yRatio: 0.52, scale: 0.7 },
  { xRatio: 0.78, yRatio: 0.50, scale: 0.8 },
];

const townBushes = [
  { xRatio: 0.11, yRatio: 0.48 },
  { xRatio: 0.06, yRatio: 0.75 },
  { xRatio: 0.19, yRatio: 0.92 },
  { xRatio: 0.32, yRatio: 0.78 },
  { xRatio: 0.68, yRatio: 0.12 },
  { xRatio: 0.82, yRatio: 0.42 },
  { xRatio: 0.94, yRatio: 0.72 },
  { xRatio: 0.72, yRatio: 0.85 },
  { xRatio: 0.42, yRatio: 0.48 },
];

// Roaming kids for atmosphere (FF6 town vibe) - ratio based for spread on any resolution
let townKids = [
  { xRatio: 0.18, yRatio: 0.38, x: 0, y: 0, vx: 0, vy: 0, dirChangeTimer: 0, name: "Luka", color: "#ff9999" },
  { xRatio: 0.72, yRatio: 0.32, x: 0, y: 0, vx: 0, vy: 0, dirChangeTimer: 0, name: "Milo", color: "#99ccff" },
  { xRatio: 0.42, yRatio: 0.62, x: 0, y: 0, vx: 0, vy: 0, dirChangeTimer: 0, name: "Tina", color: "#ffdd99" },
  { xRatio: 0.85, yRatio: 0.48, x: 0, y: 0, vx: 0, vy: 0, dirChangeTimer: 0, name: "Pippin", color: "#ffbb99" },
];

window.addEventListener('keydown', (e) => {
  townKeys[e.key.toLowerCase()] = true;
  // E to interact with nearest NPC
  if (e.key.toLowerCase() === 'e' && inTown) {
    e.preventDefault();
    const nearest = getNearestNPC();
    if (nearest) {
      openShop(nearest.id);
    } else {
      addLog('No NPC nearby. Walk closer!', 'info');
    }
  }
});
window.addEventListener('keyup', (e) => {
  townKeys[e.key.toLowerCase()] = false;
});

function getNearestNPC() {
  let closest = null;
  let closestDist = Infinity;
  for (const npc of townNPCs) {
    const nx = npc.xRatio * canvas.width;
    const ny = npc.yRatio * canvas.height;
    const dx = townHero.x - nx;
    const dy = townHero.y - ny;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < closestDist) { closest = npc; closestDist = d; }
  }
  // Must be within interaction range (increased to 200 for easier access)
  if (closestDist < 200) return closest;
  return null;
}

function updateTown(dt) {
  if (!inTown) return;
  const speed = 180 * (dt / 1000);
  let dx = 0, dy = 0;
  if (townKeys['w']) dy -= 1;
  if (townKeys['s']) dy += 1;
  if (townKeys['a']) dx -= 1;
  if (townKeys['d']) dx += 1;
  if (dx !== 0 && dy !== 0) { dx *= 0.707; dy *= 0.707; }
  townHero.x += dx * speed;
  townHero.y += dy * speed;
  townHero.x = Math.max(40, Math.min(canvas.width - 40, townHero.x));
  townHero.y = Math.max(80, Math.min(canvas.height - 40, townHero.y));
  if (dx > 0) townHero.facing = 'right';
  else if (dx < 0) townHero.facing = 'left';
  else if (dy < 0) townHero.facing = 'top';
  else if (dy > 0 && townHero.facing === 'top') townHero.facing = 'right';
  if (dx !== 0 || dy !== 0) townHero.frame += dt * 0.005;

  // Footsteps in town
  if (dx !== 0 || dy !== 0) {
    footstepTimer -= dt;
    if (footstepTimer <= 0) {
      playFootstep();
      footstepTimer = 380 + Math.random() * 80;
    }
  } else {
    footstepTimer = 0;
  }

  // Roaming kids AI (simple wandering)
  const kidSpeed = 55 * (dt / 1000);
  for (const kid of townKids) {
    kid.dirChangeTimer -= dt;
    if (kid.dirChangeTimer <= 0 || (kid.vx === 0 && kid.vy === 0)) {
      const angle = Math.random() * Math.PI * 2;
      kid.vx = Math.cos(angle) * 0.6;
      kid.vy = Math.sin(angle) * 0.6;
      kid.dirChangeTimer = 800 + Math.random() * 1600;
    }

    kid.x += kid.vx * kidSpeed;
    kid.y += kid.vy * kidSpeed;

    // Keep kids in bounds (avoid river area roughly)
    kid.x = Math.max(80, Math.min(canvas.width - 80, kid.x));
    kid.y = Math.max(120, Math.min(canvas.height - 120, kid.y));

    // Soft push away from main NPCs
    for (const npc of townNPCs) {
      const nx = npc.xRatio * canvas.width;
      const ny = npc.yRatio * canvas.height;
      const dx = kid.x - nx;
      const dy = kid.y - ny;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 85 && dist > 0) {
        kid.x += (dx / dist) * 1.2;
        kid.y += (dy / dist) * 1.2;
      }
    }
  }

  // Auto-close shop if player walks away from the NPC
  if (!shopWindow.classList.contains('hidden') && currentShopKey) {
    const npc = townNPCs.find(n => n.id === currentShopKey);
    if (npc) {
      const nx = npc.xRatio * canvas.width;
      const ny = npc.yRatio * canvas.height;
      const ddx = townHero.x - nx;
      const ddy = townHero.y - ny;
      const d = Math.sqrt(ddx * ddx + ddy * ddy);
      if (d > 250) {
        shopWindow.classList.add('hidden');
        addLog('Walked away from shop.', 'info');
      }
    }
  }
}

function renderTown() {
  if (!inTown) return;
  const w = canvas.width;
  const h = canvas.height;

  // ========== FINAL FANTASY 6 STYLE TOWN BACKGROUND ==========
  // Base grass (warm earthy green like FF6)
  ctx.fillStyle = '#2d4a2d';
  ctx.fillRect(0, 0, w, h);

  // Lighter grass patches
  ctx.fillStyle = '#3a5c3a';
  for (let i = 0; i < 18; i++) {
    const gx = (i * 137 + 40) % w;
    const gy = (i * 83 + 60) % (h * 0.75);
    ctx.beginPath();
    ctx.ellipse(gx, gy, 65 + (i % 3) * 12, 38 + (i % 2) * 10, i, 0, Math.PI * 2);
    ctx.fill();
  }

  // ========== RIVER (bottom area, FF6 style) ==========
  const riverY = h * 0.78;
  ctx.fillStyle = '#1e4a5c';
  ctx.beginPath();
  ctx.moveTo(0, riverY);
  ctx.quadraticCurveTo(w * 0.25, riverY + 35, w * 0.5, riverY - 10);
  ctx.quadraticCurveTo(w * 0.75, riverY + 45, w, riverY + 15);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // River highlights (water sparkle)
  ctx.fillStyle = 'rgba(120, 200, 230, 0.25)';
  ctx.beginPath();
  ctx.moveTo(0, riverY + 12);
  ctx.quadraticCurveTo(w * 0.3, riverY - 5, w * 0.55, riverY + 22);
  ctx.quadraticCurveTo(w * 0.8, riverY + 8, w, riverY + 28);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // ========== PATHS (dirt + stone, more organic) ==========
  ctx.fillStyle = '#5c4630';
  // Main horizontal path
  ctx.fillRect(0, h * 0.48, w, 58);
  // Vertical path to top area
  ctx.fillRect(w * 0.48, h * 0.22, 52, h * 0.58);

  // Stone accents on path
  ctx.fillStyle = '#6b5740';
  const pTile = 28;
  for (let x = 0; x < w; x += pTile * 1.8) {
    for (let y = h * 0.48; y < h * 0.55; y += pTile) {
      if (((x / pTile) + (y / pTile)) % 2 === 0) {
        ctx.fillRect(x, y, pTile - 4, pTile - 4);
      }
    }
  }

  // ========== TREES (charming FF6 style) ==========
  for (const tree of townTrees) {
    const tx = tree.xRatio * w;
    const ty = tree.yRatio * h;
    const s = tree.scale || 1;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(tx + 4, ty + 18 * s, 18 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(tx - 5 * s, ty + 2, 10 * s, 18 * s);

    // Foliage layers (FF6 rounded look)
    ctx.fillStyle = '#1f5c2e';
    ctx.beginPath();
    ctx.ellipse(tx, ty - 2, 19 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2a7a3f';
    ctx.beginPath();
    ctx.ellipse(tx - 2, ty - 8, 15 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3a9a4f';
    ctx.beginPath();
    ctx.ellipse(tx + 1, ty - 14, 11 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small bushes
  for (const bush of townBushes) {
    const bx = bush.xRatio * w;
    const by = bush.yRatio * h;
    ctx.fillStyle = '#2a6a35';
    ctx.beginPath();
    ctx.ellipse(bx, by, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a8a45';
    ctx.beginPath();
    ctx.ellipse(bx - 5, by - 3, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ========== WOODEN BRIDGE over river ==========
  const bridgeX = w * 0.5;
  const bridgeY = riverY + 8;

  // Bridge planks
  ctx.fillStyle = '#6b4e31';
  ctx.fillRect(bridgeX - 38, bridgeY - 6, 76, 22);

  // Plank lines
  ctx.strokeStyle = '#4a3721';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(bridgeX + i * 13, bridgeY - 6);
    ctx.lineTo(bridgeX + i * 13, bridgeY + 16);
    ctx.stroke();
  }

  // Railings
  ctx.fillStyle = '#5a3f24';
  ctx.fillRect(bridgeX - 40, bridgeY - 14, 8, 28);
  ctx.fillRect(bridgeX + 32, bridgeY - 14, 8, 28);
  // Railing tops
  ctx.fillStyle = '#8b6f47';
  ctx.fillRect(bridgeX - 42, bridgeY - 16, 12, 4);
  ctx.fillRect(bridgeX + 30, bridgeY - 16, 12, 4);

  // ========== HOUSES (FF6 charming wooden style) ==========

  // Helper to draw a cute FF6-style house
  function drawFF6House(hx, hy, hw, hh, accent, hasChimney = false) {
    // Main body (warm wood)
    ctx.fillStyle = '#5c4630';
    ctx.fillRect(hx, hy, hw, hh);

    // Wood panel lines
    ctx.strokeStyle = '#3d2f22';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(hx, hy + (hh * i / 4));
      ctx.lineTo(hx + hw, hy + (hh * i / 4));
      ctx.stroke();
    }

    // Roof (tiled, FF6 style)
    ctx.fillStyle = '#8b3a2f';
    ctx.beginPath();
    ctx.moveTo(hx - 8, hy);
    ctx.lineTo(hx + hw / 2, hy - 22);
    ctx.lineTo(hx + hw + 8, hy);
    ctx.closePath();
    ctx.fill();

    // Roof highlight
    ctx.fillStyle = '#a84a3f';
    ctx.beginPath();
    ctx.moveTo(hx - 8, hy);
    ctx.lineTo(hx + hw / 2, hy - 22);
    ctx.lineTo(hx + hw / 2 + 6, hy - 16);
    ctx.lineTo(hx + 2, hy);
    ctx.closePath();
    ctx.fill();

    // Door
    ctx.fillStyle = '#2f2218';
    ctx.fillRect(hx + hw * 0.35, hy + hh * 0.55, hw * 0.3, hh * 0.45);

    // Window
    ctx.fillStyle = '#aaccff';
    ctx.fillRect(hx + hw * 0.15, hy + hh * 0.28, hw * 0.22, hh * 0.22);
    ctx.fillStyle = '#334455';
    ctx.fillRect(hx + hw * 0.15, hy + hh * 0.28, 2, hh * 0.22);
    ctx.fillRect(hx + hw * 0.15, hy + hh * 0.28 + hh * 0.1, hw * 0.22, 2);

    // Accent trim
    ctx.fillStyle = accent;
    ctx.fillRect(hx, hy + hh * 0.48, hw, 5);

    if (hasChimney) {
      ctx.fillStyle = '#3a2a20';
      ctx.fillRect(hx + hw * 0.72, hy - 18, 9, 20);
      // Smoke
      ctx.fillStyle = 'rgba(200,200,200,0.4)';
      ctx.beginPath();
      ctx.arc(hx + hw * 0.76, hy - 26, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw several charming houses - spread across larger town
  drawFF6House(w * 0.06, h * 0.10, 76, 66, '#a0522d', true);   // Far top left
  drawFF6House(w * 0.22, h * 0.07, 64, 58, '#7a4a2a', false);  // Upper mid-left
  drawFF6House(w * 0.76, h * 0.06, 70, 60, '#6b442a', false);  // Top right
  drawFF6House(w * 0.88, h * 0.28, 66, 64, '#8b5a3a', true);   // Right side house
  drawFF6House(w * 0.08, h * 0.62, 72, 58, '#9a5a3a', false);  // Lower left
  drawFF6House(w * 0.82, h * 0.78, 68, 56, '#6b4a2a', true);   // Bottom right near river

  // ========== HD-2D TOWN LIGHTING (Day/Night + Lanterns) ==========
  const townTime = (Date.now() / 30000) % (Math.PI * 2); // slow cycle
  const isNight = Math.sin(townTime) < 0;

  // Ambient day/night overlay
  if (isNight) {
    ctx.fillStyle = 'rgba(20, 30, 60, 0.35)'; // cool night blue
  } else {
    ctx.fillStyle = 'rgba(255, 200, 120, 0.08)'; // warm day
  }
  ctx.fillRect(0, 0, w, h);

  // ========== IMPROVED NPC SHOP BUILDINGS ==========
  for (const npc of townNPCs) {
    const nx = npc.xRatio * w;
    const ny = npc.yRatio * h;

    // Draw a nicer shop front instead of plain stall
    // Main building
    ctx.fillStyle = '#4a3726';
    ctx.fillRect(nx - 48, ny - 32, 96, 58);

    // Shop sign board
    ctx.fillStyle = '#2f2218';
    ctx.fillRect(nx - 42, ny - 38, 84, 14);

    // Roof overhang
    ctx.fillStyle = '#6b442a';
    ctx.fillRect(nx - 52, ny - 36, 104, 8);

    // Counter / display
    ctx.fillStyle = '#5c4033';
    ctx.fillRect(nx - 40, ny + 14, 80, 14);

    // Shop-specific details
    if (npc.id === 'weapons') {
      // Anvil on counter
      ctx.fillStyle = '#444';
      ctx.fillRect(nx - 12, ny + 8, 24, 8);
      ctx.fillStyle = '#666';
      ctx.fillRect(nx - 8, ny + 4, 16, 5);
    } else if (npc.id === 'potions') {
      // Bottles
      ctx.fillStyle = '#44aaff';
      ctx.fillRect(nx - 18, ny + 6, 6, 10);
      ctx.fillStyle = '#ff66aa';
      ctx.fillRect(nx - 2, ny + 6, 6, 10);
      ctx.fillStyle = '#aaff44';
      ctx.fillRect(nx + 14, ny + 6, 6, 10);
    } else if (npc.id === 'mystery') {
      // Mystery vibe - cards / dice
      ctx.font = '14px serif';
      ctx.fillStyle = '#ddbbff';
      ctx.fillText('🃏', nx - 8, ny + 22);
    }

    // Draw HD-2D style NPC (much richer detail)
    const npcType = npc.id === 'weapons' || npc.id === 'crafting' ? 'blacksmith' :
                    npc.id === 'potions' ? 'alchemist' :
                    npc.id === 'mystery' || npc.id === 'enchanter' ? 'mystery' :
                    npc.id === 'prestige' ? 'prestige' :
                    npc.id === 'astral' ? 'astral' : 'default';

    const npcIdle = (Date.now() / 1200) % (Math.PI * 2);
    drawHD2DTownNPC(ctx, nx, ny + 8, npcType, 'right', Math.sin(Date.now() / 600) * 0.8, 1.45, 0, npcIdle);

    // NPC icon on counter
    ctx.font = '26px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(npc.icon, nx, ny + 20);

    // Name plate
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(nx - 38, ny + 34, 76, 17);
    ctx.font = 'bold 11px Courier New';
    ctx.fillStyle = '#ccffcc';
    ctx.textBaseline = 'top';
    ctx.fillText(npc.name, nx, ny + 36);

    // Interaction prompt
    const hdx = townHero.x - nx;
    const hdy = townHero.y - ny;
    if (Math.sqrt(hdx * hdx + hdy * hdy) < 180) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(nx - 32, ny + 52, 64, 18);
      ctx.font = 'bold 12px Courier New';
      ctx.fillStyle = '#ffee88';
      ctx.fillText('[E] Shop', nx, ny + 55);
    }
  }

  // ========== HD-2D Town Lighting (lanterns + warm evening feel) ==========
  // Soft warm overlay for evening town atmosphere (HD-2D lighting)
  ctx.fillStyle = 'rgba(255, 180, 80, 0.08)';
  ctx.fillRect(0, 0, w, h);

  // Lantern light sources - spread for bigger town atmosphere
  const lanterns = [
    { x: w * 0.12, y: h * 0.20, radius: 78 },
    { x: w * 0.28, y: h * 0.42, radius: 70 },
    { x: w * 0.48, y: h * 0.18, radius: 82 },
    { x: w * 0.68, y: h * 0.38, radius: 75 },
    { x: w * 0.82, y: h * 0.22, radius: 80 },
    { x: w * 0.18, y: h * 0.62, radius: 72 },
    { x: w * 0.78, y: h * 0.62, radius: 68 },
    { x: w * 0.52, y: h * 0.72, radius: 90 },
  ];

  for (const lan of lanterns) {
    const lg = ctx.createRadialGradient(lan.x, lan.y, 8, lan.x, lan.y, lan.radius);
    lg.addColorStop(0, 'rgba(255, 210, 120, 0.35)');
    lg.addColorStop(0.4, 'rgba(255, 160, 60, 0.12)');
    lg.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lan.x, lan.y, lan.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // ========== ROAMING KIDS (HD-2D style + bigger) ==========
  for (const kid of townKids) {
    const kidScale = 1.15; // Bigger than before
    const kidWalk = (Date.now() / 180 + kid.x * 0.02) % (Math.PI * 2);
    drawHD2DTownNPC(ctx, kid.x, kid.y, 'kid', 'right', Math.sin(Date.now() / 450 + kid.x) * 0.6, 1.4, kidWalk, 0); // Bigger + animated kids

    // Name when close
    const kdx = townHero.x - kid.x;
    const kdy = townHero.y - kid.y;
    if (Math.sqrt(kdx * kdx + kdy * kdy) < 160) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(kid.x - 22, kid.y + 16, 44, 14);
      ctx.font = '10px Courier New';
      ctx.fillStyle = '#ffddaa';
      ctx.textAlign = 'center';
      ctx.fillText(kid.name, kid.x, kid.y + 19);
    }
  }

  // Draw player
  drawPlayerCharacter(ctx, townHero.x, townHero.y, townHero.frame, dx !== 0 || dy !== 0 ? 'walk' : 'idle', townHero.facing);

  // Town header
  ctx.font = 'bold 15px Courier New';
  ctx.fillStyle = 'rgba(180, 230, 180, 0.75)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('🏘️  Quiet Village — WASD to move  •  E to talk', w / 2, 10);

  // Town minimap
  drawTownMinimap();
}

function drawTownMinimap() {
  const mmW = 160;
  const mmH = 110;
  const mmX = canvas.width - mmW - 16;
  const mmY = 60;

  // Background
  ctx.fillStyle = 'rgba(10, 20, 10, 0.8)';
  ctx.fillRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);
  ctx.fillStyle = '#1a2e1a';
  ctx.fillRect(mmX, mmY, mmW, mmH);
  ctx.strokeStyle = 'rgba(100, 200, 140, 0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);

  // NPC dots (green)
  for (const npc of townNPCs) {
    const nx = mmX + npc.xRatio * mmW;
    const ny = mmY + npc.yRatio * mmH;
    ctx.fillStyle = '#44cc44';
    ctx.beginPath();
    ctx.arc(nx, ny, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hero dot (blue)
  const hx = mmX + (townHero.x / canvas.width) * mmW;
  const hy = mmY + (townHero.y / canvas.height) * mmH;
  ctx.fillStyle = '#44aaff';
  ctx.beginPath();
  ctx.arc(hx, hy, 3, 0, Math.PI * 2);
  ctx.fill();

  // Label
  ctx.fillStyle = 'rgba(200, 200, 200, 0.5)';
  ctx.font = '9px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('TOWN', mmX + 4, mmY + mmH - 12);
}

document.getElementById('btn-close-shop').addEventListener('click', () => {
  shopWindow.classList.add('hidden');
  playShopClose();
});

let currentShopKey = null;

document.getElementById('shop-tab-buy').addEventListener('click', () => {
  document.getElementById('shop-tab-buy').style.display = '';
  document.getElementById('shop-tab-sell').style.display = '';
  document.getElementById('shop-tab-buy').classList.add('active');
  document.getElementById('shop-tab-sell').classList.remove('active');
  if (currentShopKey === 'crafting') {
    renderCraftItems();
  } else if (currentShopKey === 'mystery') {
    renderMysteryItems();
  } else if (currentShopKey === 'enchanter') {
    renderEnchantItems();
  } else if (currentShopKey && SHOP_DATA[currentShopKey]) {
    renderShopItems(SHOP_DATA[currentShopKey].items);
  }
});

document.getElementById('shop-tab-sell').addEventListener('click', () => {
  document.getElementById('shop-tab-buy').style.display = '';
  document.getElementById('shop-tab-sell').style.display = '';
  document.getElementById('shop-tab-sell').classList.add('active');
  document.getElementById('shop-tab-buy').classList.remove('active');
  if (currentShopKey === 'mystery') {
    // Refresh costs 20 copper
    if (hero.gold >= 20) {
      hero.gold -= 20;
      refreshMysteryStock();
      addLog(`🃏 Mystery Merchant refreshed stock! (-${formatCurrency(20)})`, 'info');
      playSellItem();
      shopGoldCount.textContent = formatCurrency(hero.gold);
      updateHUD();
      // Switch back to buy tab to show new items
      document.getElementById('shop-tab-buy').classList.add('active');
      document.getElementById('shop-tab-sell').classList.remove('active');
      renderMysteryItems();
    } else {
      playError();
      addLog(`Need ${formatCurrency(20)} to refresh!`, 'damage');
    }
  } else if (currentShopKey === 'enchanter') {
    renderGemShop();
  } else {
    renderSellItems();
  }
});

function openShop(shopKey) {
  currentShopKey = shopKey;

  // Crafting shop uses a different renderer
  if (shopKey === 'crafting') {
    shopTitle.textContent = '🔨 Craft Shop';
    shopGoldCount.textContent = formatCurrency(hero.gold);
    shopWindow.classList.remove('hidden');
    document.getElementById('shop-tab-buy').textContent = 'Craft';
    document.getElementById('shop-tab-sell').textContent = 'Sell';
    document.getElementById('shop-tab-buy').classList.add('active');
    document.getElementById('shop-tab-sell').classList.remove('active');
    renderCraftItems();
    playShopOpen();
    return;
  }

  // Mystery Merchant shop
  if (shopKey === 'mystery') {
    shopTitle.textContent = '🃏 Mystery Merchant';
    shopGoldCount.textContent = formatCurrency(hero.gold);
    shopWindow.classList.remove('hidden');
    document.getElementById('shop-tab-buy').textContent = 'Buy';
    document.getElementById('shop-tab-sell').textContent = 'Refresh';
    document.getElementById('shop-tab-buy').classList.add('active');
    document.getElementById('shop-tab-sell').classList.remove('active');
    renderMysteryItems();
    playShopOpen();
    return;
  }

  // Enchanter shop
  if (shopKey === 'enchanter') {
    shopTitle.textContent = '✨ Enchanter';
    shopGoldCount.textContent = formatCurrency(hero.gold);
    shopWindow.classList.remove('hidden');
    document.getElementById('shop-tab-buy').textContent = 'Enchant';
    document.getElementById('shop-tab-sell').textContent = 'Gems';
    document.getElementById('shop-tab-buy').classList.add('active');
    document.getElementById('shop-tab-sell').classList.remove('active');
    renderEnchantItems();
    playShopOpen();
    return;
  }

  // Prestige Hall - opens prestige confirmation
  if (shopKey === 'prestige') {
    if (canPrestige()) {
      // Open the prestige confirmation modal
      const prestigeConfirm = document.getElementById('prestige-confirm-modal');
      if (prestigeConfirm) {
        prestigeConfirm.classList.remove('hidden');
      } else {
        // Fallback if modal not present
        performPrestige();
      }
    } else {
      addChatMessage(`You need to reach at least Wave ${PRESTIGE_MIN_WAVE} to Prestige.`, 'system');
    }
    return;
  }

  // Astral Nexus - opens the Astral Shop
  if (shopKey === 'astral') {
    if (prestigeCount >= 1) {
      openPrestigeShop();
    } else {
      addChatMessage("You must Prestige at least once to access the Astral Shop.", 'system');
    }
    return;
  }

  // Gem Gacha Shop - premium pulls with Gems
  if (shopKey === 'gacha') {
    shopTitle.textContent = '🎰 Gem Gacha';
    shopGoldCount.textContent = `${gems} 💎`;
    shopWindow.classList.remove('hidden');
    document.getElementById('shop-tab-buy').style.display = 'none';
    document.getElementById('shop-tab-sell').style.display = 'none';
    renderGachaShop();
    playShopOpen();
    return;
  }

  const shop = SHOP_DATA[shopKey];
  if (!shop) {
    addLog('Shop not found!', 'damage');
    return;
  }
  shopTitle.textContent = shop.name;
  shopGoldCount.textContent = formatCurrency(hero.gold);
  shopWindow.classList.remove('hidden');
  document.getElementById('shop-tab-buy').textContent = 'Buy';
  document.getElementById('shop-tab-sell').textContent = 'Sell';
  document.getElementById('shop-tab-buy').classList.add('active');
  document.getElementById('shop-tab-sell').classList.remove('active');
  renderShopItems(shop.items);
  playShopOpen();
}

function renderGachaShop() {
  shopItems.innerHTML = '';

  const container = document.createElement('div');
  container.style.cssText = 'display: flex; flex-direction: column; gap: 16px; padding: 10px;';

  // Header
  const header = document.createElement('div');
  header.style.cssText = 'text-align: center; margin-bottom: 8px;';
  header.innerHTML = `
    <div style="font-size: 18px; font-weight: bold; color: #67e8f9;">🎰 Gem Gacha</div>
    <div style="font-size: 12px; opacity: 0.7; margin-top: 4px;">1000 💎 per 10-pull • Pity systems active</div>
  `;
  container.appendChild(header);

  // Two big pull buttons
  const buttonsRow = document.createElement('div');
  buttonsRow.style.cssText = 'display: flex; gap: 16px; justify-content: center;';

  // Weapons button
  const weaponBtn = document.createElement('button');
  weaponBtn.style.cssText = 'flex: 1; padding: 18px; font-size: 15px; font-weight: bold; background: #2a3a5e; border: 2px solid #88aaff; border-radius: 10px; color: #fff; cursor: pointer;';
  weaponBtn.innerHTML = `
    <div>⚔️ Pull 10 Weapons</div>
    <div style="font-size: 13px; margin-top: 6px; opacity: 0.85;">1000 💎</div>
  `;
  weaponBtn.addEventListener('click', async () => {
    const results = performGachaPull('weapon');
    if (results.length > 0) {
      await showGachaAnimation(results, 'weapon');
      renderGachaShop();
    }
  });
  buttonsRow.appendChild(weaponBtn);

  // Armors button
  const armorBtn = document.createElement('button');
  armorBtn.style.cssText = 'flex: 1; padding: 18px; font-size: 15px; font-weight: bold; background: #2a3a5e; border: 2px solid #88aaff; border-radius: 10px; color: #fff; cursor: pointer;';
  armorBtn.innerHTML = `
    <div>🛡️ Pull 10 Armors</div>
    <div style="font-size: 13px; margin-top: 6px; opacity: 0.85;">1000 💎</div>
  `;
  armorBtn.addEventListener('click', async () => {
    const results = performGachaPull('armor');
    if (results.length > 0) {
      await showGachaAnimation(results, 'armor');
      renderGachaShop();
    }
  });
  buttonsRow.appendChild(armorBtn);

  container.appendChild(buttonsRow);

  // Pity info
  const pityInfo = document.createElement('div');
  pityInfo.style.cssText = 'font-size: 11px; opacity: 0.65; text-align: center; margin-top: 8px;';
  pityInfo.innerHTML = `
    Weapon Pulls: ${gachaStats.weaponPulls} &nbsp;|&nbsp; Armor Pulls: ${gachaStats.armorPulls}<br>
    10th pull = Epic+ &nbsp;•&nbsp; Every 100 pulls = Unique guaranteed
  `;
  container.appendChild(pityInfo);

  shopItems.appendChild(container);
}

// Simple but satisfying gacha pull animation
async function showGachaAnimation(items, type) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;z-index:999999;font-family:monospace;';

    const content = document.createElement('div');
    content.style.cssText = 'width: 620px; max-width: 92vw;';

    let html = `<div style="text-align:center; margin-bottom:16px; font-size:18px; color:#67e8f9;">🎰 ${type.toUpperCase()} PULL RESULTS</div>`;
    html += `<div style="display:grid; grid-template-columns: repeat(5, 1fr); gap: 10px;">`;

    items.forEach((item, i) => {
      const tierColor = ITEM_TIERS[item.tier]?.color || '#e8e8e8';
      const isSpecial = i === 9; // 10th item (0-indexed)
      html += `
        <div class="gacha-card" data-index="${i}" style="
          background: #1a1f2e; 
          border: 3px solid ${tierColor}; 
          border-radius: 8px; 
          padding: 10px; 
          text-align: center;
          min-height: 92px;
          transition: transform 0.4s ease, box-shadow 0.4s ease;
          box-shadow: 0 0 12px ${tierColor}33;
          ${isSpecial ? 'animation: gacha-pulse 1.2s infinite alternate;' : ''}
        ">
          <div style="font-size:22px; margin-bottom:4px;">${item.icon}</div>
          <div style="font-size:11px; color:${tierColor}; font-weight:bold;">${item.tier.toUpperCase()}</div>
          <div style="font-size:12px; margin:4px 0; line-height:1.2;">${item.name}</div>
          <div style="font-size:10px; opacity:0.8;">
            ${Object.entries(item.stats).map(([k,v]) => `+${v} ${k}`).join('<br>')}
          </div>
        </div>
      `;
    });

    html += `</div>`;
    html += `<div style="text-align:center; margin-top:16px; font-size:12px; opacity:0.6;">Click anywhere to continue</div>`;

    content.innerHTML = html;
    overlay.appendChild(content);
    document.body.appendChild(overlay);

    // Add simple flip-in animation for cards
    const cards = content.querySelectorAll('.gacha-card');
    cards.forEach((card, idx) => {
      card.style.transform = 'rotateY(90deg) scale(0.6)';
      card.style.opacity = '0';

      setTimeout(() => {
        card.style.transition = 'transform 0.5s cubic-bezier(0.34,1.56,0.64,1), opacity 0.3s';
        card.style.transform = 'rotateY(0deg) scale(1)';
        card.style.opacity = '1';
      }, 80 * idx + 200);
    });

    // Close on click
    const close = () => {
      overlay.remove();
      resolve();
    };
    overlay.addEventListener('click', close, { once: true });

    // Keyboard support
    const keyHandler = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        document.removeEventListener('keydown', keyHandler);
        close();
      }
    };
    document.addEventListener('keydown', keyHandler, { once: true });
  });
}

function renderShopItems(items) {
  shopItems.innerHTML = '';
  for (const item of items) {
    const el = document.createElement('div');
    const canAfford = hero.gold >= item.price;
    el.className = `shop-item${canAfford ? '' : ' cant-afford'}`;

    // Build stat comparison text
    let comparisonHtml = '';
    if (item.stats && item.slot) {
      const equipped = equipment[item.slot];
      if (equipped && equipped.stats) {
        const diffs = [];
        for (const [stat, val] of Object.entries(item.stats)) {
          const current = equipped.stats[stat] || 0;
          const diff = val - current;
          if (diff > 0) diffs.push(`<span class="stat-up">▲+${diff} ${stat}</span>`);
          else if (diff < 0) diffs.push(`<span class="stat-down">▼${diff} ${stat}</span>`);
          else diffs.push(`<span class="stat-same">= ${stat}</span>`);
        }
        comparisonHtml = `<div class="shop-item-compare">${diffs.join(' ')}</div>`;
      } else if (!equipped) {
        const ups = Object.entries(item.stats).map(([k, v]) => `<span class="stat-up">▲+${v} ${k}</span>`);
        comparisonHtml = `<div class="shop-item-compare">${ups.join(' ')}</div>`;
      }
    }

    const statsText = item.stats
      ? Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(', ')
      : item.effect === 'heal' ? `+${item.value} HP` : '';

    el.innerHTML = `
      <span class="shop-item-icon">${item.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${item.name}</div>
        <div class="shop-item-stat">${statsText}</div>
        ${comparisonHtml}
      </div>
      <span class="shop-item-price">${formatCurrency(item.price)}</span>
    `;

    const nameEl = el.querySelector('.shop-item-name');
    if (nameEl) nameEl.style.color = getTierColor(item);

    if (canAfford) {
      el.addEventListener('click', () => {
        // Confirm expensive purchases (over 1 silver)
        if (item.price >= 100) {
          showBuyConfirm(item);
        } else {
          buyItem(item);
        }
      });
    } else {
      el.addEventListener('click', () => {
        playError();
        addLog('Not enough currency!', 'damage');
      });
    }

    // Tooltip on hover
    el.addEventListener('mouseenter', (e) => showItemTooltip(e, item));
    el.addEventListener('mouseleave', hideItemTooltip);
    el.addEventListener('mousemove', moveItemTooltip);

    shopItems.appendChild(el);
  }
}

// ─── Item Tooltip ────────────────────────────────────────────────────────────
let tooltipEl = null;

function createTooltipEl() {
  if (tooltipEl) return tooltipEl;
  tooltipEl = document.createElement('div');
  tooltipEl.id = 'item-tooltip';
  tooltipEl.className = 'item-tooltip hidden';
  document.body.appendChild(tooltipEl);
  return tooltipEl;
}

function showItemTooltip(e, item) {
  const tip = createTooltipEl();
  const tierColor = getTierColor(item);
  let html = `<div class="tooltip-name" style="color:${tierColor}">${item.icon} ${item.name}</div>`;

  if (item.stats) {
    const statLines = Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(', ');
    html += `<div class="tooltip-stats">${statLines}</div>`;
  }
  if (item.effect === 'heal') {
    html += `<div class="tooltip-stats">Restores ${item.value} HP</div>`;
  }
  if (item.slot) {
    html += `<div class="tooltip-slot">Slot: ${item.slot}</div>`;
    // Show comparison
    const equipped = equipment[item.slot];
    if (equipped) {
      html += `<div class="tooltip-equipped">Equipped: ${equipped.icon} ${equipped.name}</div>`;
      if (equipped.stats && item.stats) {
        for (const [stat, val] of Object.entries(item.stats)) {
          const current = equipped.stats[stat] || 0;
          const diff = val - current;
          if (diff > 0) html += `<div class="tooltip-diff-up">▲ +${diff} ${stat}</div>`;
          else if (diff < 0) html += `<div class="tooltip-diff-down">▼ ${diff} ${stat}</div>`;
        }
      }
    } else {
      html += `<div class="tooltip-equipped">Nothing equipped</div>`;
    }
  }
  if (item.price) {
    html += `<div class="tooltip-price">${formatCurrency(item.price)}</div>`;
  }

  tip.innerHTML = html;
  tip.classList.remove('hidden');
  positionTooltip(e);
}

function moveItemTooltip(e) {
  positionTooltip(e);
}

function hideItemTooltip() {
  if (tooltipEl) tooltipEl.classList.add('hidden');
}

function positionTooltip(e) {
  if (!tooltipEl) return;
  const x = e.clientX + 12;
  const y = e.clientY + 12;
  tooltipEl.style.left = Math.min(x, window.innerWidth - 220) + 'px';
  tooltipEl.style.top = Math.min(y, window.innerHeight - 200) + 'px';
}

// ─── Buy Confirmation ────────────────────────────────────────────────────────
function showBuyConfirm(item) {
  const existing = document.getElementById('buy-confirm');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'buy-confirm';
  overlay.className = 'buy-confirm-overlay';
  overlay.innerHTML = `
    <div class="buy-confirm-box">
      <div class="buy-confirm-title">Confirm Purchase</div>
      <div class="buy-confirm-item">${item.icon} ${item.name}</div>
      <div class="buy-confirm-price">${formatCurrency(item.price)}</div>
      <div class="buy-confirm-buttons">
        <button class="btn buy-confirm-yes">✓ Buy</button>
        <button class="btn buy-confirm-no">✕ Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('.buy-confirm-yes').addEventListener('click', () => {
    buyItem(item);
    overlay.remove();
  });
  overlay.querySelector('.buy-confirm-no').addEventListener('click', () => {
    overlay.remove();
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.remove();
  });
}

// ─── Crafting System ─────────────────────────────────────────────────────────
function renderCraftItems() {
  shopItems.innerHTML = '';

  for (const recipe of CRAFT_RECIPES) {
    const el = document.createElement('div');

    // Check if player has enough materials
    const canCraft = recipe.materials.every(mat => {
      const owned = getOwnedMaterialCount(mat.name);
      return owned >= mat.qty;
    });

    el.className = `shop-item${canCraft ? '' : ' cant-afford'}`;

    // Build materials list
    const matsHtml = recipe.materials.map(mat => {
      const owned = getOwnedMaterialCount(mat.name);
      const colour = owned >= mat.qty ? '#88ff88' : '#ff6666';
      return `<span style="color:${colour}">${owned}/${mat.qty} ${mat.name}</span>`;
    }).join(', ');

    // Stat text (nicer labels for crit)
    const statsText = recipe.stats
      ? Object.entries(recipe.stats).map(([k, v]) => {
          if (k === 'critChance') return `+${(v*100).toFixed(0)}% Crit`;
          if (k === 'critMultiplier') return `+${v.toFixed(2)}x Crit Dmg`;
          return `+${v} ${k}`;
        }).join(', ')
      : '';

    el.innerHTML = `
      <span class="shop-item-icon">${recipe.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${recipe.name}</div>
        <div class="shop-item-stat">${statsText}</div>
        <div class="shop-item-mats">${matsHtml}</div>
      </div>
      <span class="shop-item-price" style="color:${canCraft ? '#88ff88' : '#ff6666'};">Craft</span>
    `;

    if (canCraft) {
      el.addEventListener('click', () => craftItem(recipe));
    } else {
      el.addEventListener('click', () => {
        playError();
        addLog('Not enough materials!', 'damage');
      });
    }

    // Tooltip
    el.addEventListener('mouseenter', (e) => showItemTooltip(e, recipe));
    el.addEventListener('mouseleave', hideItemTooltip);
    el.addEventListener('mousemove', moveItemTooltip);

    shopItems.appendChild(el);
  }
}

function getOwnedMaterialCount(name) {
  let count = 0;
  for (const item of inventory) {
    if (item.name === name) {
      count += item.qty || 1;
    }
  }
  return count;
}

function craftItem(recipe) {
  // Check inventory space
  if (inventory.length >= 32) {
    addLog('Bag is full!', 'damage');
    playError();
    return;
  }

  // Consume materials
  for (const mat of recipe.materials) {
    let remaining = mat.qty;
    for (let i = inventory.length - 1; i >= 0 && remaining > 0; i--) {
      if (inventory[i].name === mat.name) {
        const qty = inventory[i].qty || 1;
        if (qty <= remaining) {
          remaining -= qty;
          inventory.splice(i, 1);
        } else {
          inventory[i].qty -= remaining;
          remaining = 0;
        }
      }
    }
  }

  // Create crafted item
  const crafted = {
    name: recipe.name,
    icon: recipe.icon,
    type: recipe.type,
    slot: recipe.slot,
    stats: { ...recipe.stats },
    price: recipe.price,
    rarity: recipe.rarity || 'uncommon',
  };
  inventory.push(crafted);

  addLog(`🔨 Crafted ${recipe.icon} ${recipe.name}!`, 'levelup');
  playBuyItem();
  renderCraftItems();
  updateHUD();
  updateInventoryUI();
  saveGame();
}

// ─── Mystery Merchant Shop ───────────────────────────────────────────────────
function renderMysteryItems() {
  shopItems.innerHTML = '';

  // Info header
  const info = document.createElement('div');
  info.className = 'shop-item';
  info.style.background = 'rgba(80, 50, 80, 0.3)';
  info.style.borderColor = 'rgba(180, 100, 200, 0.3)';
  info.style.cursor = 'default';
  info.innerHTML = `
    <span class="shop-item-icon">🃏</span>
    <div class="shop-item-info">
      <div class="shop-item-name" style="color:#dd88ff;">Random rare items!</div>
      <div class="shop-item-stat">Click "Refresh" tab to reroll stock (${formatCurrency(20)})</div>
    </div>
  `;
  shopItems.appendChild(info);

  for (const item of mysteryStock) {
    const el = document.createElement('div');
    const canAfford = hero.gold >= item.price;
    const rarityClass = item.rarity === 'epic' ? 'shop-item-epic' : 'shop-item-rare';
    el.className = `shop-item ${rarityClass}${canAfford ? '' : ' cant-afford'}`;

    // Stat comparison
    let comparisonHtml = '';
    if (item.stats && item.slot) {
      const equipped = equipment[item.slot];
      if (equipped && equipped.stats) {
        const diffs = [];
        for (const [stat, val] of Object.entries(item.stats)) {
          const current = equipped.stats[stat] || 0;
          const diff = val - current;
          if (diff > 0) diffs.push(`<span class="stat-up">▲+${diff} ${stat}</span>`);
          else if (diff < 0) diffs.push(`<span class="stat-down">▼${diff} ${stat}</span>`);
        }
        comparisonHtml = `<div class="shop-item-compare">${diffs.join(' ')}</div>`;
      } else {
        const ups = Object.entries(item.stats).map(([k, v]) => `<span class="stat-up">▲+${v} ${k}</span>`);
        comparisonHtml = `<div class="shop-item-compare">${ups.join(' ')}</div>`;
      }
    }

    const statsText = item.stats
      ? Object.entries(item.stats).map(([k, v]) => `+${v} ${k}`).join(', ')
      : '';

    el.innerHTML = `
      <span class="shop-item-icon">${item.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${item.name}</div>
        <div class="shop-item-stat">${statsText}</div>
        ${comparisonHtml}
      </div>
      <span class="shop-item-price">${formatCurrency(item.price)}</span>
    `;

    const nameEl = el.querySelector('.shop-item-name');
    if (nameEl) nameEl.style.color = getTierColor(item);

    if (canAfford) {
      el.addEventListener('click', () => buyMysteryItem(item));
    } else {
      el.addEventListener('click', () => {
        playError();
        addLog('Not enough currency!', 'damage');
      });
    }

    el.addEventListener('mouseenter', (e) => showItemTooltip(e, item));
    el.addEventListener('mouseleave', hideItemTooltip);
    el.addEventListener('mousemove', moveItemTooltip);

    shopItems.appendChild(el);
  }
}

function buyMysteryItem(item) {
  if (hero.gold < item.price) return;
  if (inventory.length >= 32) {
    addLog('Bag is full!', 'damage');
    playError();
    return;
  }

  hero.gold -= item.price;
  const bought = { ...item };
  delete bought.price;
  inventory.push(bought);

  // Remove from mystery stock (one-time purchase)
  const idx = mysteryStock.indexOf(item);
  if (idx !== -1) mysteryStock.splice(idx, 1);

  addLog(`🃏 Bought ${item.icon} ${item.name} for ${formatCurrency(item.price)}!`, 'skill');
  playBuyItem();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  renderMysteryItems();
  updateHUD();
  updateInventoryUI();
  saveGame();
}

// ─── Enchanter Shop ─────────────────────────────────────────────────────────
function renderEnchantItems() {
  shopItems.innerHTML = '';

  // Show all equipped items that can be enchanted
  const enchantable = Object.entries(equipment).filter(([slot, item]) => item && item.stats);

  if (enchantable.length === 0) {
    shopItems.innerHTML = '<div style="padding:16px;color:#888;text-align:center;">No equipment to enchant. Equip gear first!</div>';
    return;
  }

  // Info
  const info = document.createElement('div');
  info.className = 'shop-item';
  info.style.background = 'rgba(60, 40, 80, 0.3)';
  info.style.borderColor = 'rgba(180, 100, 255, 0.3)';
  info.style.cursor = 'default';
  info.innerHTML = `
    <span class="shop-item-icon">✨</span>
    <div class="shop-item-info">
      <div class="shop-item-name" style="color:#dd88ff;">Enchant your equipment</div>
      <div class="shop-item-stat">Adds random bonus stats. Cost increases per enchant.</div>
    </div>
  `;
  shopItems.appendChild(info);

  for (const [slot, item] of enchantable) {
    const cost = getEnchantCost(item);
    const canAfford = hero.gold >= cost;
    const el = document.createElement('div');
    el.className = `shop-item${canAfford ? '' : ' cant-afford'}`;

    const enchantCount = item.enchants || 0;
    const enchantLabel = enchantCount > 0 ? ` [+${enchantCount}]` : '';
    const durLabel = item.durability !== undefined ? ` | Dur: ${Math.ceil(item.durability)}/${MAX_DURABILITY}` : '';

    el.innerHTML = `
      <span class="shop-item-icon">${item.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${item.name}${enchantLabel}</div>
        <div class="shop-item-stat">${Object.entries(item.stats).map(([k,v]) => `+${v} ${k}`).join(', ')}${durLabel}</div>
        <div class="shop-item-mats" style="color:#dd88ff;">Enchant for ${formatCurrency(cost)}</div>
      </div>
      <span class="shop-item-price">${formatCurrency(cost)}</span>
    `;

    const nameEl = el.querySelector('.shop-item-name');
    if (nameEl) nameEl.style.color = getTierColor(item);

    if (canAfford) {
      el.addEventListener('click', () => enchantItem(slot, item));
    } else {
      el.addEventListener('click', () => {
        playError();
        addLog('Not enough currency!', 'damage');
      });
    }
    shopItems.appendChild(el);
  }

  // Repair all button
  const repairCost = getRepairAllCost();
  if (repairCost > 0) {
    const repairEl = document.createElement('div');
    const canRepair = hero.gold >= repairCost;
    repairEl.className = `shop-item${canRepair ? '' : ' cant-afford'}`;
    repairEl.style.borderColor = 'rgba(100, 200, 100, 0.4)';
    repairEl.innerHTML = `
      <span class="shop-item-icon">🔧</span>
      <div class="shop-item-info">
        <div class="shop-item-name" style="color:#88ffaa;">Repair All Equipment</div>
        <div class="shop-item-stat">Restore all durability to full</div>
      </div>
      <span class="shop-item-price">${formatCurrency(repairCost)}</span>
    `;
    if (canRepair) {
      repairEl.addEventListener('click', () => repairAll());
    } else {
      repairEl.addEventListener('click', () => {
        playError();
        addLog('Not enough currency!', 'damage');
      });
    }
    shopItems.appendChild(repairEl);
  }
}

function enchantItem(slot, item) {
  const cost = getEnchantCost(item);
  if (hero.gold < cost) return;

  hero.gold -= cost;

  // Pick a random enchant bonus
  const bonus = ENCHANT_BONUSES[Math.floor(Math.random() * ENCHANT_BONUSES.length)];
  const roll = bonus.min + Math.floor(Math.random() * (bonus.max - bonus.min + 1));

  // Apply bonus
  if (!item.stats[bonus.stat]) item.stats[bonus.stat] = 0;
  item.stats[bonus.stat] += roll;
  item.enchants = (item.enchants || 0) + 1;

  // Rename with enchant suffix on first enchant
  if (item.enchants === 1) {
    item.name = item.name + ' ' + bonus.name;
  }

  addLog(`✨ Enchanted! ${item.icon} ${item.name} gained +${roll} ${bonus.stat}!`, 'levelup');
  playBuyItem();
  applyEquipmentStats();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  renderEnchantItems();
  updateHUD();
  updateInventoryUI();
  saveGame();
}

// ─── Gem Shop ───────────────────────────────────────────────────────────────
function renderGemShop() {
  shopItems.innerHTML = '';

  // Info
  const info = document.createElement('div');
  info.className = 'shop-item';
  info.style.background = 'rgba(40, 60, 80, 0.3)';
  info.style.borderColor = 'rgba(100, 150, 255, 0.3)';
  info.style.cursor = 'default';
  info.innerHTML = `
    <span class="shop-item-icon">💎</span>
    <div class="shop-item-info">
      <div class="shop-item-name" style="color:#88aaff;">Socket Gems</div>
      <div class="shop-item-stat">Buy gems and socket them into equipped gear for permanent bonuses.</div>
    </div>
  `;
  shopItems.appendChild(info);

  // List gems to buy
  for (const gem of GEM_TYPES) {
    const canAfford = hero.gold >= gem.price;
    const el = document.createElement('div');
    el.className = `shop-item${canAfford ? '' : ' cant-afford'}`;
    el.innerHTML = `
      <span class="shop-item-icon">${gem.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${gem.name}</div>
        <div class="shop-item-stat" style="color:#88dd88;">+${gem.value} ${gem.stat} (socket into gear)</div>
      </div>
      <span class="shop-item-price">${formatCurrency(gem.price)}</span>
    `;

    if (canAfford) {
      el.addEventListener('click', () => buyAndSocketGem(gem));
    } else {
      el.addEventListener('click', () => {
        playError();
        addLog('Not enough currency!', 'damage');
      });
    }
    shopItems.appendChild(el);
  }
}

function buyAndSocketGem(gem) {
  if (hero.gold < gem.price) return;

  // Find first equipped item with a free socket (max 2 gems per item)
  const socketable = Object.entries(equipment).filter(([slot, item]) => {
    if (!item || !item.stats) return false;
    const gems = item.gems || 0;
    return gems < 2;
  });

  if (socketable.length === 0) {
    playError();
    addLog('No equipment with free gem sockets!', 'damage');
    return;
  }

  // Socket into first available item
  const [slot, item] = socketable[0];
  hero.gold -= gem.price;

  if (!item.stats[gem.stat]) item.stats[gem.stat] = 0;
  item.stats[gem.stat] += gem.value;
  item.gems = (item.gems || 0) + 1;
  if (!item.gemList) item.gemList = [];
  item.gemList.push(gem.icon);

  addLog(`💎 Socketed ${gem.icon} ${gem.name} into ${item.icon} ${item.name}! +${gem.value} ${gem.stat}`, 'levelup');
  playBuyItem();
  applyEquipmentStats();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  renderGemShop();
  updateHUD();
  updateInventoryUI();
  saveGame();
}

// ─── Item Durability ────────────────────────────────────────────────────────
function degradeEquipment() {
  for (const item of Object.values(equipment)) {
    if (!item || !item.stats) continue;
    if (item.durability === undefined) item.durability = MAX_DURABILITY;
    item.durability -= DURABILITY_LOSS_PER_HIT;
    if (item.durability < 0) item.durability = 0;
  }
}

function getDurabilityMultiplier(item) {
  if (!item || item.durability === undefined) return 1;
  if (item.durability <= 0) return 0.5; // broken: 50% stats
  if (item.durability < 30) return 0.75; // damaged: 75% stats
  return 1;
}

function getRepairAllCost() {
  let cost = 0;
  for (const item of Object.values(equipment)) {
    if (!item || item.durability === undefined) continue;
    const missing = MAX_DURABILITY - item.durability;
    if (missing > 0) cost += Math.ceil(missing * REPAIR_COST_PER_POINT);
  }
  return cost;
}

function repairAll() {
  const cost = getRepairAllCost();
  if (hero.gold < cost || cost === 0) return;

  hero.gold -= cost;
  for (const item of Object.values(equipment)) {
    if (!item) continue;
    item.durability = MAX_DURABILITY;
  }

  addLog(`🔧 All equipment repaired! (-${formatCurrency(cost)})`, 'skill');
  playBuyItem();
  applyEquipmentStats();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  renderEnchantItems();
  updateHUD();
  saveGame();
}

function buyItem(item) {
  if (hero.gold < item.price) return;
  if (inventory.length >= 32) {
    addLog('Bag is full!', 'damage');
    return;
  }
  hero.gold -= item.price;
  const bought = { ...item };
  delete bought.price;
  if (bought.stackable) bought.qty = 1;

  let addedToInventory = true;

  // Auto-equip better equipment from shop
  if (!bought.stackable && tryAutoEquipObtainedItem(bought)) {
    addedToInventory = false;
    updateInventoryUI();
    updateHUD();
  } else {
    // Try stack for stackables, or add normally
    if (bought.stackable) {
      const existing = inventory.find(i => i.name === bought.name && i.qty < (i.maxStack || 20));
      if (existing) {
        existing.qty++;
      } else {
        inventory.push(bought);
      }
    } else {
      inventory.push(bought);
    }
  }
  addLog(`Bought ${item.icon} ${item.name} for ${formatCurrency(item.price)}`, 'skill');
  playBuyItem();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  // Re-render to update afford status
  const shopKey = Object.keys(SHOP_DATA).find(k => SHOP_DATA[k].items.includes(item));
  if (shopKey) renderShopItems(SHOP_DATA[shopKey].items);
  updateHUD();
  updateInventoryUI();
  saveGame();
}

function renderSellItems() {
  shopItems.innerHTML = '';
  if (inventory.length === 0) {
    shopItems.innerHTML = '<div style="padding:16px;color:#888;text-align:center;">No items to sell</div>';
    return;
  }

  // Sell all materials button
  const hasMaterials = inventory.some(i => i.type === 'material');
  if (hasMaterials) {
    const btn = document.createElement('div');
    btn.className = 'shop-item';
    btn.style.background = 'rgba(80, 60, 30, 0.5)';
    btn.style.borderColor = 'rgba(200, 160, 50, 0.4)';
    btn.innerHTML = `
      <span class="shop-item-icon">📦</span>
      <div class="shop-item-info">
        <div class="shop-item-name" style="color:#eedd88;">Sell All Materials</div>
        <div class="shop-item-stat">Sell all crafting materials at once</div>
      </div>
      <span class="shop-item-price" style="color:#88ff88;">💰</span>
    `;
    btn.addEventListener('click', sellAllMaterials);
    shopItems.appendChild(btn);
  }

  inventory.forEach((item, index) => {
    const sellPrice = Math.max(1, Math.floor((item.price || 5) * 0.4));
    const el = document.createElement('div');
    el.className = 'shop-item';
    const qty = item.qty ? ` x${item.qty}` : '';
    el.innerHTML = `
      <span class="shop-item-icon">${item.icon}</span>
      <div class="shop-item-info">
        <div class="shop-item-name">${item.name}${qty}</div>
        <div class="shop-item-stat">${item.stats ? Object.entries(item.stats).map(([k,v]) => `+${v} ${k}`).join(', ') : item.effect === 'heal' ? `+${item.value} HP` : 'Material'}</div>
      </div>
      <span class="shop-item-price" style="color:#88ff88;">+${formatCurrency(sellPrice)}</span>
    `;

    const nameEl = el.querySelector('.shop-item-name');
    if (nameEl) nameEl.style.color = getTierColor(item);

    el.addEventListener('click', () => sellItem(index, sellPrice));
    shopItems.appendChild(el);
  });
}

function sellAllMaterials() {
  let totalCopper = 0;
  let count = 0;
  for (let i = inventory.length - 1; i >= 0; i--) {
    const item = inventory[i];
    if (item.type === 'material') {
      const qty = item.qty || 1;
      const sellPrice = Math.max(1, Math.floor((item.price || 5) * 0.4)) * qty;
      totalCopper += sellPrice;
      count += qty;
      inventory.splice(i, 1);
    }
  }
  if (totalCopper > 0) {
    hero.gold += totalCopper;
    addLog(`Sold ${count} materials for ${formatCurrency(totalCopper)}!`, 'skill');
    playGoldPickup();
    shopGoldCount.textContent = formatCurrency(hero.gold);
    renderSellItems();
    updateHUD();
    updateInventoryUI();
    saveGame();
  }
}

function sellItem(index, price) {
  const item = inventory[index];
  if (!item) return;
  if (item.stackable && item.qty > 1) {
    item.qty--;
  } else {
    inventory.splice(index, 1);
  }
  hero.gold += price;
  addLog(`Sold ${item.icon} ${item.name} for ${formatCurrency(price)}`, 'info');
  playSellItem();
  shopGoldCount.textContent = formatCurrency(hero.gold);
  renderSellItems();
  updateHUD();
  updateInventoryUI();
  saveGame();
}

// ─── Skill Choice & Slots (1-5) ─────────────────────────────────────────────
const skillChoiceWindow = document.getElementById('skill-choice-window');
const skillChoiceList = document.getElementById('skill-choice-list');
const skillChoiceLevel = document.getElementById('skill-choice-level');

function createSkillItem(skillId, level = 1) {
  const def = SKILL_DEFS[skillId];
  if (!def) return null;

  const mpCost = Math.floor(def.mpCost * (1 + (level - 1) * 0.12)); // +12% MP per level

  return {
    ...def,
    type: 'skill',
    skillId,
    level,
    mpCost,
    cooldown: SKILL_COOLDOWN,
  };
}

function getKnownSkillSlot(skillId) {
  return skillSlots.find(slot => slot.item?.type === 'skill' && slot.item.skillId === skillId);
}

function getEquippedSkillLevel(skillId) {
  const slot = getKnownSkillSlot(skillId);
  return slot && slot.item ? (slot.item.level || 1) : 1;
}

function showSkillChoice(level = null) {
  if (!skillChoiceWindow || !skillChoiceList || !skillChoiceLevel) {
    console.warn('Skill choice UI elements not found');
    return;
  }

  // For the new skill point system, we don't require a specific level anymore
  pendingSkillLevel = level; // legacy support

  const hasPoints = skillPoints > 0;
  skillChoiceLevel.textContent = hasPoints 
    ? `Skill Points: ${skillPoints}` 
    : (level ? `Lv. ${level}` : 'Skill Menu');

  skillChoiceList.innerHTML = '';

  for (const def of Object.values(SKILL_DEFS)) {
    const knownSlot = getKnownSkillSlot(def.id);
    const action = knownSlot ? 'Upgrade' : 'Learn';
    const nextLevelText = knownSlot ? `Lv.${(knownSlot.item.level || 1) + 1}` : 'New';
    const card = document.createElement('button');
    card.className = 'skill-choice-card';
    card.type = 'button';
    card.innerHTML = `
      <div class="skill-choice-icon">${def.icon}</div>
      <div class="skill-choice-name">${def.name}</div>
      <div class="skill-choice-desc">${def.description}</div>
      <div class="skill-choice-meta">
        <span>${def.mpCost} MP</span>
        <span>10s CD</span>
      </div>
      <div class="skill-choice-meta">
        <span>${action}</span>
        <span>${nextLevelText}</span>
      </div>
    `;
    card.addEventListener('click', () => chooseSkill(def.id));
    skillChoiceList.appendChild(card);
  }

  skillChoiceWindow.classList.remove('hidden');
  skillChoiceWindow.style.display = '';
}

function chooseSkill(skillId) {
  // New skill point system: must have points to spend
  const usingSkillPoints = skillPoints > 0;

  if (!usingSkillPoints && pendingSkillLevel === null) {
    return;
  }

  const knownSlot = getKnownSkillSlot(skillId);
  const currentLevel = knownSlot?.item?.level || 0;
  const newLevel = currentLevel + 1;

  const item = createSkillItem(skillId, newLevel);
  if (!item) return;

  if (knownSlot) {
    knownSlot.item = item;
    addLog(`${item.icon} ${item.name} upgraded to Lv.${newLevel}!`, 'levelup');
  } else {
    const emptySlot = skillSlots.find(slot => !slot.item);
    const targetSlot = emptySlot || skillSlots[skillSlots.length - 1];
    targetSlot.item = item;
    targetSlot.cooldown = 0;
    addLog(`${item.icon} ${item.name} learned and added to slot ${targetSlot.id}!`, 'levelup');
  }

  // Spend point if using the new system
  if (usingSkillPoints) {
    skillPoints = Math.max(0, skillPoints - 1);
  } else if (pendingSkillLevel !== null) {
    // Legacy path
    if (!claimedSkillLevels.includes(pendingSkillLevel)) claimedSkillLevels.push(pendingSkillLevel);
    pendingSkillLevel = null;
  }

  updateSkillSlotUI();
  updateHUD();
  saveGame();

  // Keep skill window open if player still has points left
  if (skillPoints > 0) {
    showSkillChoice(); // refresh with updated count
  } else {
    skillChoiceWindow.classList.add('hidden');
  }
}

const skillSlots = [
  { id: 1, item: null, cooldown: 0 },
  { id: 2, item: null, cooldown: 0 },
  { id: 3, item: null, cooldown: 0 },
  { id: 4, item: null, cooldown: 0 },
];

let healSlot = null;  // Dedicated Q-key heal slot for potions

let draggedItem = null;
let draggedFromSlot = null;

function isTextInputFocused() {
  const el = document.activeElement;
  return el && (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

// Global handlers for I (Inventory) and K (Skills) - works in field and town
document.addEventListener('keydown', (e) => {
  if (isTextInputFocused()) return;

  // I key - Toggle Inventory
  if (e.key.toLowerCase() === 'i') {
    e.preventDefault();
    const invWindow = document.getElementById('inventory-window');
    if (invWindow) {
      invWindow.classList.toggle('hidden');
      if (!invWindow.classList.contains('hidden')) {
        drawInvCharacter();
        updateInventoryUI();
      }
    }
    return;
  }

  // K key - Open Skill Window (if have points)
  if (e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (typeof skillPoints !== 'undefined' && skillPoints > 0) {
      showSkillChoice();
    } else {
      addLog('You have no skill points to spend. Earn them by reaching level 5, 10, 15...', 'info');
    }
    return;
  }
});

// Initialize skill slot UI
function initSkillSlots() {
  const container = document.getElementById('skill-slots-container');
  // Only regular skill slots (exclude heal slot)
  const slots = container.querySelectorAll('.skill-slot:not(.heal-slot)');

  slots.forEach((slotEl, idx) => {
    const slotId = idx + 1;
    const slot = skillSlots[idx];

    // Drag events for dragging FROM inventory
    slotEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      slotEl.classList.add('drag-over');
    });

    slotEl.addEventListener('dragleave', () => {
      slotEl.classList.remove('drag-over');
    });

    slotEl.addEventListener('drop', (e) => {
      e.preventDefault();
      slotEl.classList.remove('drag-over');
      // Handle drop from inventory
      if (draggedItem) {
        slot.item = draggedItem;
        draggedItem = null;
        updateSkillSlotUI();
      }
    });

    // Click to use skill
    slotEl.addEventListener('click', () => {
      if (slot.item && slot.cooldown <= 0) {
        useSkillSlot(slotId);
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key < '1' || e.key > '4') return;
    if (isTextInputFocused()) return;
    if (!shopWindow.classList.contains('hidden')) return;

    const keySlotId = parseInt(e.key, 10);
    const keySlot = skillSlots[keySlotId - 1];
    if (keySlot && keySlot.item && keySlot.cooldown <= 0) {
      useSkillSlot(keySlotId);
    }
  });

  // Q key for dedicated heal slot
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'q') return;
    if (isTextInputFocused()) return;
    if (!shopWindow.classList.contains('hidden')) return;
    if (healSlot && healSlot.item && (healSlot.item.qty || 0) > 0 && healSlot.cooldown <= 0) {
      useHealSlot();
    }
  });
}

function updateSkillSlotUI() {
  const container = document.getElementById('skill-slots-container');
  // Only regular skill slots (exclude heal slot which is handled separately)
  const slots = container.querySelectorAll('.skill-slot:not(.heal-slot)');

  slots.forEach((slotEl, idx) => {
    const slot = skillSlots[idx];
    const inner = slotEl.querySelector('div');

    if (slot.item) {
      slotEl.classList.add('filled');
      let cooldownText = '';
      if (slot.cooldown > 0) {
        cooldownText = `<div class="skill-slot-cooldown">${Math.ceil(slot.cooldown / 1000)}s</div>`;
      }
      const levelText = slot.item.type === 'skill' && slot.item.level > 1 
        ? ` <span style="font-size:9px;opacity:0.75;">Lv.${slot.item.level}</span>` 
        : '';
      inner.innerHTML = `
        <div class="skill-slot-item">
          <div class="skill-slot-icon">${slot.item.icon}</div>
          <div class="skill-slot-name">${slot.item.name}${levelText}</div>
          ${slot.item.type === 'skill' ? `<div class="skill-slot-mp">${slot.item.mpCost}MP</div>` : ''}
          ${cooldownText}
        </div>
      `;
    } else {
      slotEl.classList.remove('filled');
      inner.innerHTML = `<div class="skill-slot-empty">${idx + 1}</div>`;
    }
  });

  // Skill Points indicator + button (fixed below the slots)
  let pointsEl = document.getElementById('skill-points-display');
  if (!pointsEl) {
    pointsEl = document.createElement('div');
    pointsEl.id = 'skill-points-display';
    pointsEl.title = 'Click to spend Skill Points';
    pointsEl.addEventListener('click', () => {
      if (skillPoints > 0) {
        showSkillChoice();
      } else {
        addLog('You have no Skill Points to spend.', 'info');
      }
    });
    document.body.appendChild(pointsEl); // append to body for fixed positioning
  }

  if (skillPoints > 0) {
    pointsEl.innerHTML = `✦ Skill Points: <strong>${skillPoints}</strong> <span style="opacity:0.7">(click to learn)</span>`;
    pointsEl.style.display = 'block';
    pointsEl.style.borderColor = '#66aaff';
  } else {
    pointsEl.style.display = 'none';
  }
}

function updateHealSlotUI() {
  const container = document.getElementById('skill-slots-container');
  if (!container) return;

  const healSlotEl = container.querySelector('.heal-slot');
  if (!healSlotEl) return;

  const inner = healSlotEl.querySelector('div');

  // Always sanitize first: clear any invalid or empty heal slot item
  if (healSlot && healSlot.item && (healSlot.item.qty || 0) <= 0) {
    healSlot.item = null;
  }

  // Defensive check: treat missing or zero-quantity item as empty
  const hasValidItem = healSlot && healSlot.item && (healSlot.item.qty || 0) > 0;

  if (hasValidItem) {
    healSlotEl.classList.add('filled');
    let cooldownText = '';
    if (healSlot.cooldown > 0) {
      cooldownText = `<div class="skill-slot-cooldown">${Math.ceil(healSlot.cooldown / 1000)}s</div>`;
    }
    inner.innerHTML = `
      <div class="skill-slot-item">
        <div class="skill-slot-icon">${healSlot.item.icon}</div>
        <div class="skill-slot-name">${healSlot.item.name}</div>
        ${healSlot.item.qty > 1 ? `<div class="skill-slot-mp">x${healSlot.item.qty}</div>` : ''}
        ${cooldownText}
      </div>
    `;
  } else {
    // Clean up stale/empty item
    if (healSlot && healSlot.item && (healSlot.item.qty || 0) <= 0) {
      healSlot.item = null;
    }
    healSlotEl.classList.remove('filled');
    inner.innerHTML = `<div class="skill-slot-empty">Q</div>`;
  }
}

function useSkillSlot(slotId) {
  const slot = skillSlots[slotId - 1];
  if (!slot || !slot.item || slot.cooldown > 0) return;

  const item = slot.item;

  if (item.type === 'skill') {
    if (hero.mp < item.mpCost) {
      addLog(`Not enough MP for ${item.name}!`, 'damage');
      playError();
      return;
    }

    let used = false;
    if (item.skillId === 'charge') used = heroChargeSkill();
    if (item.skillId === 'whirlwind') used = heroWhirlwind();
    if (item.skillId === 'tripleSlash') used = heroTripleSlashSkill();

    if (!used) return;
    hero.mp = Math.max(0, hero.mp - item.mpCost);
    slot.cooldown = SKILL_COOLDOWN;
    updateSkillSlotUI();
    updateHUD();
    saveGame();

    // Show cute speech bubble when using a skill
    const speech = getSkillSpeechBubbleText(item.skillId);
    if (speech) {
      showHeroSpeech(speech, 1500);
    }

    return;
  }

  // Consumable items (heal, mana, etc.)
  if (item.type === 'consumable') {
    if (item.effect === 'heal') {
      const healAmount = item.value || 30;
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmount);
      addLog(`Used ${item.icon} ${item.name}! Healed for ${healAmount} HP`, 'skill');
      playGoldPickup();
    } else if (item.effect === 'mana') {
      addLog(`Used ${item.icon} ${item.name}!`, 'skill');
      playGoldPickup();
    }

    // Set cooldown (2 seconds)
    slot.cooldown = 2000;

    // Remove from slot after use (consumable)
    slot.item = null;
    updateSkillSlotUI();
  }
  // Equipment items (weapons, armor) - could add special effects
  else if (item.type === 'weapon' || item.type === 'armour' || item.type === 'accessory') {
    addLog(`${item.icon} ${item.name} is equipped!`, 'info');
    // Could add equip logic here
  }
}

function useHealSlot() {
  if (!healSlot || !healSlot.item || (healSlot.item.qty || 0) <= 0 || healSlot.cooldown > 0) {
    // Clean up bad state
    if (healSlot && healSlot.item && (healSlot.item.qty || 0) <= 0) {
      healSlot.item = null;
      updateHealSlotUI();
    }
    return;
  }

  const item = healSlot.item;

  if (item.type === 'consumable' && item.effect === 'heal') {
    const healAmount = item.value || 30;
    hero.hp = Math.min(hero.maxHp, hero.hp + healAmount);
    addLog(`Used ${item.icon} ${item.name}! Healed for ${healAmount} HP`, 'skill');
    playGoldPickup();

    // Consume one
    if (item.qty && item.qty > 1) {
      item.qty--;
    } else {
      healSlot.item = null;
    }

    healSlot.cooldown = 2000; // short cooldown for heal slot
    updateHealSlotUI();
    updateHUD();
    saveGame();
  }
}

// Update skill slot cooldowns in game loop
function updateSkillSlotCooldowns(dt) {
  let changed = false;
  skillSlots.forEach((slot) => {
    if (slot.cooldown > 0) {
      slot.cooldown -= dt;
      if (slot.cooldown < 0) slot.cooldown = 0;
      changed = true;
    }
  });
  if (changed) updateSkillSlotUI();
}

// Initialize on load
initSkillSlots();

// ─── Debug Terminal ─────────────────────────────────────────────────────────
const debugPanel = document.getElementById('debug-panel');
const debugContent = document.getElementById('debug-content');
let debugVisible = false;

document.getElementById('btn-debug').addEventListener('click', () => {
  debugVisible = !debugVisible;
  debugPanel.classList.toggle('hidden', !debugVisible);
});

function toggleDebugPanel() {
  if (!isDebugAllowed()) {
    addChatMessage('Debug panel is disabled in this build.', 'system');
    return;
  }
  debugVisible = !debugVisible;
  if (debugPanel) debugPanel.classList.toggle('hidden', !debugVisible);
}
document.getElementById('btn-debug-close').addEventListener('click', () => {
  debugVisible = false;
  debugPanel.classList.add('hidden');
});

function updateDebug() {
  if (!debugVisible) return;
  const m = monsters[0];
  const devInfo = devMode ? ' [DEV MODE]' : '';
  debugContent.textContent =
`Hero: x=${Math.round(hero.x)} y=${Math.round(hero.y)}
State: ${hero.state} | Facing: ${hero.facing}
HP: ${Math.ceil(hero.hp)}/${hero.maxHp} | MP: ${Math.floor(hero.mp)}/${hero.maxMp} | ATK: ${hero.attack}
ATB: ${Math.floor(hero.atb)}/${hero.atbMax}
Crit: ${(hero.critChance*100).toFixed(1)}% Dodge: ${(hero.dodgeChance*100).toFixed(1)}% Parry: ${(hero.parryChance*100).toFixed(1)}%
EXP: ${hero.exp}/${hero.expToNext} | Currency: ${formatCurrency(hero.gold)}
Level: ${hero.level} | Kills: ${hero.kills}
─────────────────────────────
Monsters: ${monsters.length} alive
${m ? `Nearest: ${m.type} HP:${Math.ceil(m.hp)}/${m.maxHp}` : 'none'}
─────────────────────────────
Wave: ${wave} | Battle: ${battleState}
Speed: ${speed}x | Frame: ${frame.toFixed(2)}
Particles: ${fireParticles.length} | Coin drops: ${goldDrops.length}${devInfo}`;
}

// ─── Save / Load System ─────────────────────────────────────────────────────
const SAVE_KEY = 'idle-hero-rosa-save';

function saveGame() {
  const saveData = {
    version: 1,
    hero: {
      level: hero.level, hp: hero.hp, maxHp: hero.maxHp,
      mp: hero.mp, maxMp: hero.maxMp, mpRegen: hero.mpRegen,
      attack: hero.attack, defence: hero.defence,
      critChance: hero.critChance, critMultiplier: hero.critMultiplier,
      dodgeChance: hero.dodgeChance, parryChance: hero.parryChance,
      exp: hero.exp, expToNext: hero.expToNext,
      gold: hero.gold, kills: hero.kills,
    },
    wave,
    currentArea,
    currentStage,
    stageProgress: { ...stageProgress },
    inventory: inventory.slice(),
    equipment: { ...equipment },
    skillSlots: skillSlots.map(slot => ({
      id: slot.id,
      item: slot.item,
    })),
    healSlot: healSlot,
    claimedSkillLevels: claimedSkillLevels.slice(),
    skillPoints,
    playerClass: playerClass,
    // Prestige / Long-term
    prestigeCount,
    astralEssence,
    gems,
    redeemedCodes,
    gachaStats,
    permanentBonuses: { ...permanentBonuses },
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
  } catch (e) {
    // Storage full or unavailable — silently fail
  }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || data.version !== 1) return false;

    // Restore hero stats
    hero.level = data.hero.level;
    hero.hp = data.hero.hp;
    hero.maxHp = (data.hero.maxHp || HERO_BASE.hp) + (permanentBonuses.hp || 0);
    hero.maxMp = data.hero.maxMp || (100 + Math.max(0, hero.level - 1) * 5);
    hero.mp = Math.min(hero.maxMp, data.hero.mp ?? hero.maxMp);
    hero.mpRegen = data.hero.mpRegen || 8;
    hero.attack = data.hero.attack + (permanentBonuses.attack || 0);
    hero.defence = data.hero.defence + (permanentBonuses.defence || 0);
    hero.critChance = (data.hero.critChance || 0) + (permanentBonuses.critChance || 0);
    hero.critMultiplier = data.hero.critMultiplier;
    hero.dodgeChance = data.hero.dodgeChance || 0.12;
    hero.parryChance = data.hero.parryChance || 0.08;
    hero.exp = data.hero.exp;
    hero.expToNext = data.hero.expToNext;
    hero.gold = data.hero.gold;
    hero.kills = data.hero.kills;

    // Restore wave
    wave = data.wave;
    currentArea = data.currentArea === AREA_CAVE ? AREA_CAVE : AREA_FIELD;
    stageProgress = normalizeStageProgress(data.stageProgress);
    currentStage = data.currentStage === STAGE_DESERT && isStageUnlocked(STAGE_DESERT)
      ? STAGE_DESERT
      : STAGE_GRASS_FIELD;
    if (currentStage === STAGE_DESERT) currentArea = AREA_FIELD;

    // Restore inventory
    inventory.length = 0;
    if (data.inventory) {
      for (const item of data.inventory) inventory.push(item);
    }

    // Restore equipment
    for (const slot of Object.keys(equipment)) {
      equipment[slot] = data.equipment[slot] || null;
    }

    claimedSkillLevels = Array.isArray(data.claimedSkillLevels) ? data.claimedSkillLevels : [];
    skillPoints = data.skillPoints || 0;
    playerClass = data.playerClass || 'knight';
    healSlot = data.healSlot || null;
    // Sanitize heal slot on load
    if (healSlot && healSlot.item && (healSlot.item.qty || 0) <= 0) {
      healSlot.item = null;
    }

    // Prestige data
    prestigeCount = data.prestigeCount || 0;
    astralEssence = data.astralEssence || 0;
    gems = data.gems || 0;
    redeemedCodes = Array.isArray(data.redeemedCodes) ? data.redeemedCodes : [];
    gachaStats = data.gachaStats || { weaponPulls: 0, armorPulls: 0 };
    if (data.permanentBonuses) {
      permanentBonuses = { ...permanentBonuses, ...data.permanentBonuses };
    }
    skillSlots.forEach((slot, index) => {
      const savedSlot = data.skillSlots?.[index];
      slot.item = savedSlot?.item || null;
      slot.cooldown = 0;
      if (slot.item?.type === 'skill') {
        const fresh = createSkillItem(slot.item.skillId, slot.item.level || 1);
        slot.item = fresh || null;
      }
    });

    applyEquipmentStats();
    updateSkillSlotUI();
    updateHealSlotUI();
    return true;
  } catch (e) {
    return false;
  }
}

// Auto-save every 30 seconds
setInterval(saveGame, 30000);

// ─── Game Loop ──────────────────────────────────────────────────────────────
let lastTime = performance.now();
function loop(now) {
  try {
    let dt = Math.min(now - lastTime, 100);
    lastTime = now;

    if (hitstop > 0) {
      hitstop -= dt;
      dt *= 0.08; // Strong slow-mo during hitstop
    }
    if (inTown) {
      updateTown(dt);
      renderTown();
    } else {
      update(dt);
      render();
    }
    updateDebug();
  } catch (e) {
    ctx.fillStyle = '#ff0000';
    ctx.font = '16px monospace';
    ctx.fillText('ERROR: ' + e.message, 20, 40);
    console.error(e);
  }
  requestAnimationFrame(loop);
}

// Re-attach the Restart button listener (was lost in previous edits)
const __restartBtn = document.getElementById('btn-restart');
if (__restartBtn) {
  __restartBtn.onclick = null; // clear any old
  __restartBtn.addEventListener('click', restartGame);
}

// ─── Chat System ────────────────────────────────────────────────────────────
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSend = document.getElementById('chat-send');

function addChatMessage(text, type = 'system') {
  if (!chatMessages) return;

  const msg = document.createElement('div');
  msg.className = `chat-msg chat-${type}`;
  msg.textContent = text;

  // Color coding
  if (type === 'system') msg.style.color = '#88aaff';
  if (type === 'player') msg.style.color = '#ffdd88';

  chatMessages.appendChild(msg);

  // Auto-scroll to bottom
  chatMessages.scrollTop = chatMessages.scrollHeight;

  // Limit number of messages
  while (chatMessages.children.length > 30) {
    chatMessages.removeChild(chatMessages.firstChild);
  }
}

// ─── Global Multiplayer Chat Message Renderer ────────────────────────────────
function playChatNotification() {
  if (!gameSettings.chatNotifications) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;

    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start();
    gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    osc.stop(ctx.currentTime + 0.4);
  } catch {}
}

function addGlobalChatMessage(data) {
  if (!chatMessages) return;

  const msg = document.createElement('div');
  msg.className = `chat-msg chat-global`;

  const time = new Date(data.created_at || Date.now()).toLocaleTimeString([], { 
    hour: '2-digit', minute: '2-digit' 
  });

  let usernameHtml = '';

  if (data.isSelf) {
    usernameHtml = `<span style="color:#ffdd88;">[You]</span>`;
  } else {
    const isMuted = isUserMuted(data.username);
    const color = isMuted ? '#666' : '#aaccff';
    const muteAction = isMuted ? 'unmute' : 'mute';
    usernameHtml = `<span style="color:${color}; cursor:pointer;" class="chat-username" data-username="${escapeHtml(data.username)}" data-action="${muteAction}">${escapeHtml(data.username)}</span>`;
  }

  msg.innerHTML = `${usernameHtml}: ${escapeHtml(data.message)} <span style="opacity:0.5;font-size:10px;">${time}</span>`;

  // Add click handlers for mute/unmute
  const usernameSpan = msg.querySelector('.chat-username');
  if (usernameSpan) {
    usernameSpan.addEventListener('click', (e) => {
      e.stopPropagation();
      const uname = usernameSpan.dataset.username;
      const action = usernameSpan.dataset.action;

      if (action === 'mute') {
        muteUser(uname);
        addChatMessage(`Muted ${uname}. Click their name again to unmute.`, 'system');
      } else {
        unmuteUser(uname);
        addChatMessage(`Unmuted ${uname}.`, 'system');
      }

      // Refresh the last few messages visually (simple approach)
      msg.style.opacity = '0.5';
      setTimeout(() => {
        if (msg.parentNode) msg.parentNode.removeChild(msg);
      }, 300);
    });
  }

  chatMessages.appendChild(msg);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  // Limit messages
  while (chatMessages.children.length > 40) {
    chatMessages.removeChild(chatMessages.firstChild);
  }
}

function sendChatMessage() {
  if (!chatInput) return;
  const text = chatInput.value.trim();
  if (!text) return;

  // SECURITY: Check if user is banned from chat
  if (typeof isChatBanned === 'function' && isChatBanned()) {
    addChatMessage('You are currently banned from chat for abuse.', 'system');
    chatInput.value = '';
    return;
  }

  if (text.startsWith('/')) {
    // Record attempt for spam detection (even though we don't process commands in public chat)
    if (typeof recordCommandSpamAttempt === 'function') {
      const triggeredBan = recordCommandSpamAttempt();
      if (triggeredBan) {
        addChatMessage('You have been banned from chat for spamming commands.', 'system');
        chatInput.value = '';
        return;
      }
    }

    // Game control commands are only available in the Debug Console (dev mode).
    // Silently ignore here so no rejection message appears in public chat.
    chatInput.value = '';
    return;
  }

  // Send normal messages to global multiplayer chat
  sendGlobalMessage(text).then(result => {
    if (!result.success) {
      addChatMessage(`⚠️ ${result.error}`, 'system');
      return;
    }
    if (result.warning) {
      addChatMessage(`⚠️ ${result.warning}`, 'system');
    }
    // Optimistic: show own filtered message after send validation succeeds.
    addGlobalChatMessage({
      username: getCurrentUsername(),
      message: result.message || text,
      created_at: new Date().toISOString(),
      isSelf: true,
    });
  });
  chatInput.value = '';
}

function handleChatCommand(fullText, outputFn = addChatMessage) {
  const parts = fullText.slice(1).trim().split(/\s+/);
  const command = parts[0].toLowerCase();
  const args = parts.slice(1);

  // Note: This function is now ONLY called from the Debug Console (runDebugChatCommand).
  // The main global chat no longer processes any / commands.
  // We keep light guards for safety if called from elsewhere.

  if (!devMode && !isDebugAllowed()) {
    outputFn('Debug commands require the secret developer activation parameter.', 'system');
    return;
  }

  switch (command) {
    case 'debug':
      toggleDebugPanel();
      outputFn('Debug panel toggled.', 'system');
      break;

    case 'level':
      const lvl = parseInt(args[0]);
      if (!isNaN(lvl) && lvl >= 1 && lvl <= 50) {
        setPlayerLevel(lvl);
        outputFn(`Level set to ${lvl}.`, 'system');
      } else {
        outputFn('Usage: /level <1-50>', 'system');
      }
      break;

    case 'wave':
      const targetWave = parseInt(args[0]);
      if (!isNaN(targetWave) && targetWave >= 1) {
        setWave(targetWave);
      } else {
        outputFn('Usage: /wave <number>', 'system');
      }
      break;

    case 'gold':
    case 'money':
      const amount = parseInt(args[0]);
      if (!isNaN(amount)) {
        hero.gold = Math.max(0, hero.gold + amount);
        updateHUD();
        outputFn(`Added ${amount} gold.`, 'system');
      } else {
        outputFn('Usage: /gold <amount>', 'system');
      }
      break;

    case 'heal':
      hero.hp = hero.maxHp;
      updateHUD();
      outputFn('Fully healed.', 'system');
      break;

    case 'god':
      window.godMode = !window.godMode;
      outputFn(`God mode: ${window.godMode ? 'ON' : 'OFF'}`, 'system');
      break;

    case 'class':
      const newClass = args[0]?.toLowerCase();
      if (['knight', 'thief', 'wizard', 'archer'].includes(newClass)) {
        playerClass = newClass;
        applyPlayerClass(newClass);
        outputFn(`Class changed to ${PLAYER_CLASSES[newClass].name}.`, 'system');
      } else {
        outputFn('Usage: /class <knight|thief|wizard|archer>', 'system');
      }
      break;

    case 'help':
      outputFn('Debug commands: /level <n>, /wave <n>, /gold <n>, /heal, /god, /class <name>, /spawn [type], /killall, /speed [1|2|4], /give, /clear, /debug, /minimap, /prestige, /leaderboard, /achievements, /help', 'system');
      break;

    case 'spawn':
      const spawnType = args[0] || null;
      spawnDebugMonster(spawnType);
      break;

    case 'killall':
      monsters.forEach(m => m.hp = 0);
      outputFn('All monsters killed.', 'system');
      break;

    case 'speed':
      const spd = parseInt(args[0]);
      const allowedSpeeds = devMode ? [1, 2, 4] : [1, 2];
      if (allowedSpeeds.includes(spd)) {
        speed = spd;
        // Update speed buttons if they exist
        const btn1 = document.getElementById('btn-speed-1');
        const btn2 = document.getElementById('btn-speed-2');
        const btn4 = document.getElementById('btn-speed-4');
        if (btn1) btn1.classList.toggle('active', spd === 1);
        if (btn2) btn2.classList.toggle('active', spd === 2);
        if (btn4) btn4.classList.toggle('active', spd === 4);
        outputFn(`Game speed set to ${spd}x.`, 'system');
      } else {
        const msg = devMode ? 'Usage: /speed 1, 2 or 4' : 'Usage: /speed 1 or 2';
        outputFn(msg, 'system');
      }
      break;

    case 'give':
      if (args[0] === 'gold') {
        const g = parseInt(args[1]) || 100;
        hero.gold += g;
        updateHUD();
        outputFn(`Gave ${g} gold.`, 'system');
      } else if (args[0] === 'potion') {
        const potion = { name: 'Health Potion', icon: '❤️', type: 'consumable', effect: 'heal', value: 50, stackable: true, maxStack: 20, price: 15 };
        if (inventory.length < 32) {
          inventory.push({ ...potion, qty: 1 });
          updateInventoryUI();
          outputFn('Gave 1 Health Potion.', 'system');
        } else {
          outputFn('Inventory full!', 'system');
        }
      } else {
        outputFn('Usage: /give gold <amount> or /give potion', 'system');
      }
      break;

    case 'clear':
      monsters.length = 0;
      goldDrops.length = 0;
      itemDrops.length = 0;
      crates.length = 0;
      outputFn('Field cleared.', 'system');
      break;

    case 'minimap':
      showMinimap = !showMinimap;
      const devToggle = document.getElementById('dev-minimap-toggle');
      if (devToggle) devToggle.checked = showMinimap;
      outputFn(`Minimap ${showMinimap ? 'enabled' : 'disabled'}`, 'system');
      break;

    case 'prestige':
      if (canPrestige()) {
        performPrestige();
      } else {
        addChatMessage(`You need Wave ${PRESTIGE_MIN_WAVE}+ to prestige. Current wave: ${wave}`, 'system');
      }
      break;

    case 'leaderboard':
    case 'lb':
      window.openLeaderboards();
      break;

    case 'achievements':
    case 'ach':
      window.openAchievements();
      break;

    default:
      addChatMessage(`Unknown command: /${command}. Type /help.`, 'system');
  }
}

// Wire up chat input
if (chatSend) {
  chatSend.addEventListener('click', sendChatMessage);
}
if (chatInput) {
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      sendChatMessage();
    }
  });
}

// Hide debug button unless in dev mode (obscure secret param)
if (!devMode) {
  const debugBtn = document.getElementById('btn-debug');
  if (debugBtn) debugBtn.style.display = 'none';
} else {
  // SECURITY: Make it obvious when cheat mode is active
  console.warn('%c[SECURITY] Developer / Cheat mode is ACTIVE. Do not share your URL.', 'color:#ffaa00;font-weight:bold');
}

// Show speed controls (1x, 2x, 4x) only in dev mode
if (devMode) {
  const speedControls = document.querySelector('.speed-controls');
  if (speedControls) {
    speedControls.style.display = 'flex';

    // Ensure 4x button exists (in case it was added dynamically before)
    if (!document.getElementById('btn-speed-4')) {
      const btn4 = document.createElement('button');
      btn4.id = 'btn-speed-4';
      btn4.className = 'btn btn-speed';
      btn4.textContent = '4x';
      btn4.setAttribute('aria-label', 'Quad speed (dev)');
      btn4.onclick = () => {
        speed = 4;
        document.getElementById('btn-speed-1')?.classList.remove('active');
        document.getElementById('btn-speed-2')?.classList.remove('active');
        btn4.classList.add('active');
      };
      speedControls.appendChild(btn4);
    }
  }
}

// ─── Dev Mode Debug Chat (positioned above global chat) ─────────────────────
if (devMode) {
  const debugChatBox = document.getElementById('debug-chat-box');
  const debugChatMessages = document.getElementById('debug-chat-messages');
  const debugChatInput = document.getElementById('debug-chat-input');
  const debugChatSend = document.getElementById('debug-chat-send');

  // Show it
  if (debugChatBox) {
    debugChatBox.classList.remove('hidden');
  }

  function appendDebugChat(text, type = 'output') {
    if (!debugChatMessages) return;
    const el = document.createElement('div');
    el.className = `chat-msg chat-${type}`;
    el.textContent = text;

    if (type === 'system') el.style.color = '#88ff88';
    if (type === 'command') el.style.color = '#ffdd88';
    if (type === 'error') el.style.color = '#ff6666';

    debugChatMessages.appendChild(el);
    debugChatMessages.scrollTop = debugChatMessages.scrollHeight;

    while (debugChatMessages.children.length > 35) {
      debugChatMessages.removeChild(debugChatMessages.firstChild);
    }
  }

  function runDebugChatCommand(rawText) {
    if (!rawText) return;
    const text = rawText.trim();
    appendDebugChat(`> ${text}`, 'command');

    const normalized = text.startsWith('/') ? text : '/' + text;

    try {
      handleChatCommand(normalized, (msg, type = 'system') => {
        appendDebugChat(msg, type);
      });
    } catch (err) {
      appendDebugChat('Error: ' + err.message, 'error');
    }
  }

  if (debugChatInput) {
    debugChatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        runDebugChatCommand(debugChatInput.value);
        debugChatInput.value = '';
      }
    });
  }

  if (debugChatSend) {
    debugChatSend.addEventListener('click', () => {
      runDebugChatCommand(debugChatInput.value);
      debugChatInput.value = '';
    });
  }

  // Welcome message
  setTimeout(() => {
    if (debugChatMessages && debugChatMessages.children.length === 0) {
      appendDebugChat('Debug console ready. All game control commands work here only.', 'system');
    }
  }, 300);
} else {
  // Hide debug chat in normal mode
  const debugChatBox = document.getElementById('debug-chat-box');
  if (debugChatBox) debugChatBox.classList.add('hidden');
}

// ─── Initialize Multiplayer Global Chat (Supabase) ───────────────────────────
let chatHeaderEl = null;

if (chatMessages) {
  chatHeaderEl = document.querySelector('#chat-box .chat-header');

  // Show current guest name + online count in chat header
  function updateChatHeader() {
    if (!chatHeaderEl) return;
    const username = getCurrentUsername();
    const count = getOnlineCount();
    const countText = count > 0 ? ` • ${count} online` : '';
    chatHeaderEl.innerHTML = `Global Chat <span style="opacity:0.6;font-size:10px;">(${escapeHtml(username)}${escapeHtml(countText)})</span>`;
  }

  updateChatHeader();

  // Initialize Supabase realtime chat with presence (async + fully protected)
  (async () => {
    try {
      const connected = await initMultiplayerChat({
        onMessage: (data) => {
          // Skip self messages — already shown optimistically
          if (data.isSelf) return;
          addGlobalChatMessage(data);
          playChatNotification();
        },
        onStatus: (status, message) => {
          if (status === 'connected') {
            addChatMessage(`🌍 ${message}`, 'system');
            // Load recent chat history
            loadRecentMessages(25).then(history => {
              history.forEach(msg => {
                addGlobalChatMessage({
                  ...msg,
                  isSelf: msg.username === getCurrentUsername(),
                });
              });
            });
          } else if (status === 'error' || status === 'disabled') {
            addChatMessage(`⚠️ ${message}`, 'system');
          }
        },
        onOnlineCount: (count) => {
          updateChatHeader();
        },
      });

      if (!connected) {
        addChatMessage('Global chat is currently disabled (missing Supabase config).', 'system');
      }
    } catch (err) {
      console.error('Failed to initialize multiplayer chat:', err);
      addChatMessage('Global chat failed to initialize (see console).', 'system');
    }
  })();

  // Click header to change name (nice UX)
  if (chatHeaderEl) {
    chatHeaderEl.style.cursor = 'pointer';
    chatHeaderEl.title = 'Click to change your name';

    chatHeaderEl.addEventListener('click', () => {
      const current = getCurrentUsername();
      const newName = prompt('Enter new chat name (2-16 chars):', current);
      if (newName && setUsername(newName)) {
        updateChatHeader();
        addChatMessage(`Name changed to ${getCurrentUsername()}`, 'system');
      }
    });
  }
}

// Welcome message
setTimeout(() => {
  if (chatMessages) {
    addChatMessage('Welcome to the village.', 'system');
  }
}, 800);

// ─── Start (heavily protected) ──────────────────────────────────────────────
try {
  const loaded = loadGame();

  if (loaded) {
    addLog('💾 Save data loaded!', 'info');

    if (playerClass && PLAYER_CLASSES[playerClass]) {
      applyPlayerClass(playerClass);
    }

    gameStarted = true;
    spawnWave();
    updateCamera(0, true);
    addLog(`Wave ${wave}: ${getWaveTotalMonsterCount()} monsters appear in 2 batches!`, 'info');
    updateHUD();
  } else {
    gameStarted = false;
    pendingSkillLevel = null;
    if (skillChoiceWindow) skillChoiceWindow.classList.add('hidden');

    setTimeout(() => {
      try {
        openCharacterCreation();
      } catch (e) {
        console.error('openCharacterCreation failed:', e);
        // Last resort - try the alternative function if it exists
        if (typeof openClassSelectionWindow === 'function') {
          openClassSelectionWindow();
        }
      }
    }, 300);

    setTimeout(() => {
      addLog('Enter your name and choose a class to begin.', 'info');
    }, 600);
  }
} catch (e) {
  console.error('Fatal startup error:', e);
  // Nuclear option: force the modal no matter what
  setTimeout(() => {
    try {
      if (typeof openCharacterCreation === 'function') openCharacterCreation();
      else if (typeof openClassSelectionWindow === 'function') openClassSelectionWindow();
    } catch (err) {
      console.error('Even forced creation failed:', err);
    }
  }, 200);
}

// Start or retry field BGM on user interaction (browser autoplay policy)
document.addEventListener('click', () => { playBgm(inTown ? 'town' : 'field'); });
document.addEventListener('keydown', () => { playBgm(inTown ? 'town' : 'field'); });

// ─── Prestige, Leaderboards & Achievements Wiring ────────────────────────────
const prestigeBtn = document.getElementById('btn-prestige');
const prestigeModal = document.getElementById('prestige-modal');
const prestigeInfo = document.getElementById('prestige-info');
const btnConfirmPrestige = document.getElementById('btn-confirm-prestige');
const btnCancelPrestige = document.getElementById('btn-cancel-prestige');
const btnClosePrestigeModal = document.getElementById('btn-close-prestige-modal');

function closePrestigeModal() {
  if (prestigeModal) {
    prestigeModal.classList.add('hidden');
  }
}

// Global Escape key support for prestige modal (very reliable close method)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && prestigeModal && !prestigeModal.classList.contains('hidden')) {
    closePrestigeModal();
  }
  if (e.key === 'Escape' && skillChoiceWindow && !skillChoiceWindow.classList.contains('hidden')) {
    skillChoiceWindow.classList.add('hidden');
  }
});

if (prestigeBtn) {
  prestigeBtn.addEventListener('click', () => {
    if (!canPrestige()) {
      addChatMessage(`Reach Wave ${PRESTIGE_MIN_WAVE} to unlock Prestige.`, 'system');
      return;
    }
    const gain = calculateEssenceGain();
    prestigeInfo.innerHTML = `
      You will gain <strong>${gain} Astral Essence</strong>.<br><br>
      Current Essence: <strong>${astralEssence}</strong><br>
      Prestiges: <strong>${prestigeCount}</strong><br><br>
      Permanent bonuses will increase.
    `;
    prestigeModal.classList.remove('hidden');
  });
}

if (btnConfirmPrestige) {
  btnConfirmPrestige.addEventListener('click', () => {
    closePrestigeModal();
    performPrestige();
    // Submit to leaderboards after prestige
    submitToLeaderboard();
    checkAchievements();
  });
}

if (btnCancelPrestige) {
  btnCancelPrestige.addEventListener('click', closePrestigeModal);
}

if (btnClosePrestigeModal) {
  btnClosePrestigeModal.addEventListener('click', closePrestigeModal);
}

// Close prestige modal when clicking on the background overlay
if (prestigeModal) {
  prestigeModal.addEventListener('click', (e) => {
    if (e.target === prestigeModal) {
      closePrestigeModal();
    }
  });

  // Prevent clicks inside the content from closing the modal
  const content = prestigeModal.querySelector('.prestige-content');
  if (content) {
    content.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }
}

// Leaderboard window
const leaderboardWindow = document.getElementById('leaderboard-window');
const leaderboardContent = document.getElementById('leaderboard-content');
const btnLeaderboardClose = document.getElementById('btn-leaderboard-close');

if (btnLeaderboardClose) {
  btnLeaderboardClose.addEventListener('click', () => {
    if (leaderboardWindow) leaderboardWindow.classList.add('hidden');
  });
}

// Background click to close leaderboard
if (leaderboardWindow) {
  leaderboardWindow.addEventListener('click', (e) => {
    if (e.target === leaderboardWindow) {
      leaderboardWindow.classList.add('hidden');
    }
  });
}

// Extend Escape to also close leaderboard (if not already handled)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && leaderboardWindow && !leaderboardWindow.classList.contains('hidden')) {
    leaderboardWindow.classList.add('hidden');
  }
});

// Add a way to open leaderboards (via chat command for now, or we can add a button later)
window.openLeaderboards = async function() {
  if (!leaderboardWindow || !leaderboardContent) return;
  leaderboardWindow.classList.remove('hidden');
  await loadLeaderboard('wave');
};

// Simple achievement check
function checkAchievements(showPopup = false) {
  let newUnlocks = 0;
  ACHIEVEMENTS.forEach(ach => {
    if (!unlockedAchievements.has(ach.id) && ach.check()) {
      unlockedAchievements.add(ach.id);
      astralEssence += ach.reward;
      updateHeaderStats();
      newUnlocks++;
      addLog(`🏅 Achievement Unlocked: ${ach.name} (+${ach.reward} Essence)`, 'levelup');
    }
  });
  if (newUnlocks > 0) saveGame();
}

async function submitToLeaderboard() {
  // Consolidated into performSupabaseSync — just trigger it
  forceSupabaseSync();
}

// Leaderboard cache (60s TTL per type)
const leaderboardCache = {};
const LEADERBOARD_CACHE_TTL = 60000;

async function loadLeaderboard(type = 'wave') {
  if (!leaderboardContent) return;

  // Check cache first
  const cached = leaderboardCache[type];
  if (cached && Date.now() - cached.time < LEADERBOARD_CACHE_TTL) {
    renderLeaderboardData(cached.data);
    return;
  }

  leaderboardContent.innerHTML = '<div style="padding:12px;opacity:0.7;">Loading...</div>';

  const data = await fetchLeaderboard(type, 15);

  // Store in cache
  leaderboardCache[type] = { data, time: Date.now() };

  renderLeaderboardData(data);
}

function renderLeaderboardData(data) {
  if (!data.length) {
    leaderboardContent.innerHTML = '<div style="padding:12px;">No entries yet. Be the first!</div>';
    return;
  }

  leaderboardContent.innerHTML = data.map((entry, index) => `
    <div class="lb-entry">
      <span>#${index + 1} <strong>${escapeHtml(entry.username)}</strong></span>
      <span>${Number(entry.value) || 0}</span>
    </div>
  `).join('');
}

// Wire leaderboard tabs
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('lb-tab')) {
    document.querySelectorAll('.lb-tab').forEach(t => t.classList.remove('active'));
    e.target.classList.add('active');
    const type = e.target.dataset.type;
    loadLeaderboard(type);
  }
});

window.openAchievements = function() {
  const win = document.getElementById('achievements-window');
  const content = document.getElementById('achievements-content');
  if (!win || !content) return;

  content.innerHTML = '';
  ACHIEVEMENTS.forEach(ach => {
    const unlocked = unlockedAchievements.has(ach.id);
    const div = document.createElement('div');
    div.className = `achievement ${unlocked ? 'unlocked' : ''}`;
    div.innerHTML = `
      <div class="ach-title">${unlocked ? '✅' : '🔒'} ${ach.name}</div>
      <div class="ach-desc">${ach.desc} — Reward: ${ach.reward} Essence</div>
    `;
    content.appendChild(div);
  });
  win.classList.remove('hidden');
};

// Close achievements
const btnAchClose = document.getElementById('btn-achievements-close');
const achievementsWindow = document.getElementById('achievements-window');

if (btnAchClose) {
  btnAchClose.addEventListener('click', () => {
    if (achievementsWindow) achievementsWindow.classList.add('hidden');
  });
}

// Background click to close achievements
if (achievementsWindow) {
  achievementsWindow.addEventListener('click', (e) => {
    if (e.target === achievementsWindow) {
      achievementsWindow.classList.add('hidden');
    }
  });
}

// Extend Escape key to also close achievements
const originalKeydown = document.onkeydown;
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && achievementsWindow && !achievementsWindow.classList.contains('hidden')) {
    achievementsWindow.classList.add('hidden');
  }
});

// Prestige Shop
const prestigeShopWindow = document.getElementById('prestige-shop-window');
const prestigeShopItems = document.getElementById('prestige-shop-items');
const btnClosePrestigeShop = document.getElementById('btn-close-prestige-shop');
const btnPrestigeShop = document.getElementById('btn-prestige-shop');

function openPrestigeShop() {
  if (!prestigeShopWindow || !prestigeShopItems) return;
  prestigeShopWindow.classList.remove('hidden');
  renderPrestigeShop();
}

function renderPrestigeShop() {
  if (!prestigeShopItems) return;
  prestigeShopItems.innerHTML = '';

  const essenceEl = document.getElementById('astral-essence-count');
  if (essenceEl) essenceEl.textContent = astralEssence;

  // Also show current Gems in the shop header for the buy section
  const shopGoldEl = document.querySelector('#prestige-shop-window .shop-gold');
  if (shopGoldEl) {
    shopGoldEl.innerHTML = `Essence: <span id="astral-essence-count">${astralEssence}</span> &nbsp; | &nbsp; Gems: <span style="color:#67e8f9;">${gems}</span> 💎`;
  }

  // Add a summary of current permanent power
  const summary = document.createElement('div');
  summary.style.cssText = 'grid-column: 1 / -1; padding: 8px; background: rgba(0,0,0,0.3); border-radius: 6px; margin-bottom: 8px; font-size: 13px;';
  summary.innerHTML = `
    <strong>Current Permanent Bonuses:</strong><br>
    +${permanentBonuses.attack || 0} Attack &nbsp; 
    +${permanentBonuses.defence || 0} Defence &nbsp; 
    +${permanentBonuses.hp || 0} Max HP &nbsp; 
    +${((permanentBonuses.critChance || 0) * 100).toFixed(1)}% Crit &nbsp; 
    +${(permanentBonuses.essenceGain || 0) * 12}% Essence Gain
  `;
  prestigeShopItems.appendChild(summary);

  PRESTIGE_SHOP.forEach(upgrade => {
    const purchased = permanentBonuses[upgrade.bonus + 'Purchased'] || 0;
    const max = upgrade.max || 999;
    const canBuy = astralEssence >= upgrade.cost && purchased < max;

    const div = document.createElement('div');
    div.className = 'shop-item';

    const ownedText = purchased > 0 ? ` (Owned: ${purchased}/${max})` : '';
    div.innerHTML = `
      <div class="shop-item-name">${upgrade.name}${ownedText}</div>
      <div class="shop-item-stat">${upgrade.desc}</div>
      <div class="shop-item-price">Cost: ${upgrade.cost} Essence</div>
    `;

    const buyBtn = document.createElement('button');
    buyBtn.className = 'shop-item-btn';
    if (purchased >= max) {
      buyBtn.textContent = 'MAXED';
      buyBtn.disabled = true;
    } else if (canBuy) {
      buyBtn.textContent = 'Buy';
    } else {
      buyBtn.textContent = 'Not enough Essence';
      buyBtn.disabled = true;
    }

    buyBtn.addEventListener('click', () => {
      if (astralEssence >= upgrade.cost && purchased < max) {
        astralEssence -= upgrade.cost;
        updateHeaderStats();
        if (!permanentBonuses[upgrade.bonus]) permanentBonuses[upgrade.bonus] = 0;
        permanentBonuses[upgrade.bonus] += upgrade.value;

        // Track number of purchases for this upgrade
        permanentBonuses[upgrade.bonus + 'Purchased'] = purchased + 1;

        addLog(`🌌 Purchased ${upgrade.name}! Permanent power increased.`, 'levelup');
        renderPrestigeShop();
        updateHUD();
        updateTownButtons();
        saveGame();
      }
    });

    div.appendChild(buyBtn);
    prestigeShopItems.appendChild(div);
  });

  // ─── Buy Astral Essence with Gems (Premium Currency) ─────────────────────
  const gemSection = document.createElement('div');
  gemSection.style.cssText = 'grid-column: 1 / -1; margin-top: 16px; padding-top: 12px; border-top: 1px solid #445577;';
  gemSection.innerHTML = `
    <div style="font-size:13px; color:#67e8f9; font-weight:bold; margin-bottom:8px;">
      💎 Buy Astral Essence with Gems
    </div>
  `;
  prestigeShopItems.appendChild(gemSection);

  ESSENCE_GEM_PACKAGES.forEach(pkg => {
    const canAfford = gems >= pkg.gems;

    const div = document.createElement('div');
    div.className = 'shop-item';
    div.style.borderColor = '#67e8f9';

    const bonusText = pkg.bonus ? ` <span style="color:#67e8f9;">(${pkg.bonus})</span>` : '';

    div.innerHTML = `
      <div class="shop-item-name" style="color:#67e8f9;">${pkg.label}${bonusText}</div>
      <div class="shop-item-stat">Instantly gain Astral Essence</div>
      <div class="shop-item-price" style="color:#67e8f9;">Cost: ${pkg.gems} 💎 Gems</div>
    `;

    const buyBtn = document.createElement('button');
    buyBtn.className = 'shop-item-btn';
    buyBtn.style.borderColor = '#67e8f9';
    buyBtn.style.color = '#67e8f9';

    if (canAfford) {
      buyBtn.textContent = 'Buy with Gems';
    } else {
      buyBtn.textContent = 'Not enough Gems';
      buyBtn.disabled = true;
    }

    buyBtn.addEventListener('click', () => {
      if (gems >= pkg.gems) {
        gems -= pkg.gems;
        astralEssence += pkg.essence;

        updateHeaderStats();
        addLog(`💎 Purchased ${pkg.label} for ${pkg.gems} Gems!`, 'levelup');

        renderPrestigeShop();
        saveGame();
      }
    });

    div.appendChild(buyBtn);
    prestigeShopItems.appendChild(div);
  });
}

if (btnPrestigeShop) {
  btnPrestigeShop.addEventListener('click', () => {
    if (prestigeCount < 1) {
      addChatMessage("You must Prestige at least once to access the Astral Shop.", 'system');
      return;
    }
    openPrestigeShop();
  });
}

if (btnClosePrestigeShop) {
  btnClosePrestigeShop.addEventListener('click', () => {
    prestigeShopWindow.classList.add('hidden');
  });
}

// Always start the game loop, no matter what
try {
  requestAnimationFrame(loop);
} catch (e) {
  console.error('Failed to start game loop:', e);
  const canvas = document.getElementById('game-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ff0000';
    ctx.font = '16px monospace';
    ctx.fillText('FAILED TO START GAME LOOP — Check console', 20, 40);
  }
}
