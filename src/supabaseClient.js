// ─── Supabase Client (Multiplayer Chat + Auth) ──────────────────────────────
// This file initializes Supabase for real-time global chat and Google Auth.
// 
// SECURITY: Supabase credentials are now loaded at RUNTIME (not baked into the build).
// This masks the API keys from the final production bundle.
// 
// Create a file at: public/supabase-config.json with the following content:
// {
//   "url": "https://your-project.supabase.co",
//   "anonKey": "your-anon-key-here"
// }

import { createClient } from '@supabase/supabase-js';

let supabase = null;
let supabaseConfig = null;
let configPromise = null;
let currentUser = null;
let authChangeCallbacks = [];
let warnedMissingPastRunsTable = false;

/**
 * Loads Supabase config at runtime from /supabase-config.json
 * Falls back to Vite env vars (for local development convenience).
 */
async function loadSupabaseConfig() {
  if (supabaseConfig) return supabaseConfig;

  if (configPromise) return configPromise;

  configPromise = (async () => {
    // Try runtime config first (recommended for production builds)
    try {
      const res = await fetch('/supabase-config.json', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (isValidSupabaseConfig(json)) {
          supabaseConfig = {
            url: json.url,
            anonKey: json.anonKey,
            siteUrl: normalizeSiteUrl(json.siteUrl),
          };
          console.log('[Supabase] Loaded config from /supabase-config.json');
          return supabaseConfig;
        } else {
          console.warn('[Supabase] Ignoring invalid /supabase-config.json');
        }
      }
    } catch (err) {
      // File doesn't exist or fetch failed — this is expected in many cases
    }

    // Fallback to Vite environment variables (only for local dev)
    const envUrl = import.meta.env.VITE_SUPABASE_URL;
    const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

    if (!import.meta.env.PROD && envUrl && envKey) {
      const envConfig = {
        url: envUrl,
        anonKey: envKey,
        siteUrl: normalizeSiteUrl(import.meta.env.VITE_SITE_URL),
      };
      if (isValidSupabaseConfig(envConfig)) {
        supabaseConfig = envConfig;
        console.log('[Supabase] Loaded config from environment variables (dev mode)');
        return supabaseConfig;
      }
      console.warn('[Supabase] Ignoring invalid VITE_SUPABASE_* environment variables');
    }

    console.warn('[Supabase] No Supabase config found. Multiplayer features disabled.');
    supabaseConfig = null;
    return null;
  })();

  return configPromise;
}

function hasAuthCallbackParams() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.has('code') || params.has('error') || params.has('error_code') || params.has('error_description');
}

function isValidSupabaseConfig(config) {
  if (!config || typeof config.url !== 'string' || typeof config.anonKey !== 'string') return false;

  const key = config.anonKey.trim();
  const isPublishableKey = key.startsWith('sb_publishable_') && key.length >= 30 && key.length <= 300;
  const isLegacyAnonJwt = key.length >= 80 && key.length <= 1200;
  if (!isPublishableKey && !isLegacyAnonJwt) return false;
  if (key.startsWith('sb_secret_')) return false;

  try {
    const url = new URL(config.url);
    if (url.protocol !== 'https:') return false;
    if (!url.hostname.endsWith('.supabase.co')) return false;
    return true;
  } catch {
    return false;
  }
}

function normalizeSiteUrl(siteUrl) {
  if (typeof siteUrl !== 'string' || !siteUrl.trim()) return null;

  try {
    const url = new URL(siteUrl);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') return null;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

async function getAuthRedirectUrl() {
  const config = await loadSupabaseConfig();
  if (config?.siteUrl) return config.siteUrl;
  if (import.meta.env.PROD) return 'https://himecoquest.himecotv.com/';
  return window.location.origin;
}

function cleanAuthCallbackUrl() {
  if (typeof window === 'undefined' || !hasAuthCallbackParams()) return;

  const url = new URL(window.location.href);
  ['code', 'error', 'error_code', 'error_description'].forEach(param => {
    url.searchParams.delete(param);
  });

  window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
}

async function redirectMisroutedAuthCallback(config) {
  if (typeof window === 'undefined' || !hasAuthCallbackParams() || !config?.siteUrl) return false;

  const target = new URL(config.siteUrl);
  const current = new URL(window.location.href);
  const isLocalhost = current.hostname === 'localhost' || current.hostname === '127.0.0.1';
  if (!isLocalhost || current.origin === target.origin) return false;

  target.search = current.search;
  target.hash = current.hash;
  window.location.replace(target.toString());
  return true;
}

export async function getSupabase() {
  if (supabase) return supabase;

  const config = await loadSupabaseConfig();
  if (!config) return null;
  if (await redirectMisroutedAuthCallback(config)) return null;

  supabase = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storageKey: 'himeco-supabase-auth',
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  });

  // Listen for auth state changes
  supabase.auth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;
    authChangeCallbacks.forEach(cb => cb(currentUser, event));
  });

  // Check existing session
  const { data: { session } } = await supabase.auth.getSession();
  currentUser = session?.user || null;
  cleanAuthCallbackUrl();

  return supabase;
}

export async function isSupabaseConfigured() {
  const config = await loadSupabaseConfig();
  return !!(config?.url && config?.anonKey);
}

/**
 * Synchronous check (may return false until config is loaded).
 * Use this for quick UI decisions. For critical paths, await isSupabaseConfigured().
 */
export function isSupabaseConfiguredSync() {
  // Check if already initialized
  if (supabase) return true;

  // Check runtime config if already loaded
  if (supabaseConfig) return true;

  // Fallback to env only in dev.
  if (import.meta.env.PROD) return false;
  return isValidSupabaseConfig({
    url: import.meta.env.VITE_SUPABASE_URL,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  });
}

// ─── Auth (Google OAuth) ─────────────────────────────────────────────────────

/**
 * Sign in with Google OAuth via Supabase.
 * Redirects to Google login page, then back to the game.
 */
export async function signInWithGoogle() {
  const sb = await getSupabase();
  if (!sb) return { error: 'Supabase not configured' };

  const { data, error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: await getAuthRedirectUrl(),
    },
  });

  if (error) {
    console.error('[Auth] Google sign-in error:', error);
    return { error: error.message };
  }

  return { data };
}

/**
 * Sign out the current user.
 */
export async function signOut() {
  const sb = await getSupabase();
  if (!sb) return;

  await sb.auth.signOut();
  currentUser = null;
}

/**
 * Get the currently authenticated user (or null).
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * Get user display info (email, name, avatar).
 */
export function getUserProfile() {
  if (!currentUser) return null;
  return {
    id: currentUser.id,
    email: currentUser.email,
    name: currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Player',
    avatar: currentUser.user_metadata?.avatar_url || null,
  };
}

/**
 * Register a callback for auth state changes.
 */
export function onAuthChange(callback) {
  authChangeCallbacks.push(callback);
  // Immediately call with current state
  if (currentUser) callback(currentUser, 'INITIAL');
}

/**
 * Save user game data (gems, username, leaderboard) tied to their authenticated account.
 */
export async function saveUserData(data) {
  const sb = await getSupabase();
  if (!sb || !currentUser) return { success: false, error: 'Not signed in' };

  try {
    const { error } = await sb
      .from('user_data')
      .upsert({
        user_id: currentUser.id,
        email: currentUser.email,
        display_name: data.username || currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0],
        gems: data.gems || 0,
        username: data.username || null,
        best_wave: data.bestWave || 0,
        best_level: data.bestLevel || 0,
        total_kills: data.totalKills || 0,
        save_data: data.saveData || null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (error) throw error;
    return { success: true };
  } catch (e) {
    console.error('[Auth] Save user data error:', e);
    return { success: false, error: e.message };
  }
}

/**
 * Load user game data tied to their authenticated account.
 */
export async function loadUserData() {
  const sb = await getSupabase();
  if (!sb || !currentUser) return { success: false, error: 'Not signed in' };

  try {
    const { data, error } = await sb
      .from('user_data')
      .select('gems, username, best_wave, best_level, total_kills, save_data, updated_at')
      .eq('user_id', currentUser.id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // No data yet — first login
        return { success: true, gems: 0, saveData: null, isNew: true };
      }
      throw error;
    }

    return {
      success: true,
      gems: data.gems || 0,
      username: data.username || null,
      bestWave: data.best_wave || 0,
      bestLevel: data.best_level || 0,
      totalKills: data.total_kills || 0,
      saveData: data.save_data,
      updatedAt: data.updated_at,
    };
  } catch (e) {
    console.error('[Auth] Load user data error:', e);
    return { success: false, error: e.message };
  }
}

// ─── Past Runs (Supabase) ───────────────────────────────────────────────────

/**
 * Save a completed run to Supabase for the signed-in user.
 */
export async function savePastRun(runData) {
  const sb = await getSupabase();
  if (!sb || !currentUser) return { success: false, error: 'Not signed in' };

  try {
    const safeRun = {
      user_id: currentUser.id,
      username: String(runData.username || currentUser.user_metadata?.full_name || currentUser.email?.split('@')[0] || 'Player').slice(0, 32),
      wave: Math.min(Math.max(0, Math.floor(runData.wave || 0)), 10000),
      level: Math.min(Math.max(0, Math.floor(runData.level || 0)), 100),
      kills: Math.min(Math.max(0, Math.floor(runData.kills || 0)), 999999),
      survival_time: Math.min(Math.max(0, Math.floor(runData.survivalTime || 0)), 86400),
      player_class: String(runData.playerClass || 'knight').slice(0, 24),
      created_at: new Date(runData.date || Date.now()).toISOString(),
    };

    const { error } = await sb.from('past_runs').insert(safeRun);
    if (error) throw error;

    return { success: true };
  } catch (e) {
    if (e?.code === 'PGRST205') {
      warnMissingPastRunsTable();
    } else {
      console.error('[Past Runs] Save error:', e);
    }
    return { success: false, error: e.message };
  }
}

/**
 * Load recent completed runs for the signed-in user from Supabase.
 */
export async function loadPastRuns(limit = 20) {
  const sb = await getSupabase();
  if (!sb || !currentUser) return { success: false, error: 'Not signed in', runs: [] };

  try {
    const { data, error } = await sb
      .from('past_runs')
      .select('username, wave, level, kills, survival_time, player_class, created_at')
      .eq('user_id', currentUser.id)
      .order('wave', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    return {
      success: true,
      runs: (data || []).map((run) => ({
        name: run.username,
        wave: run.wave || 0,
        level: run.level || 0,
        kills: run.kills || 0,
        survivalTime: run.survival_time || 0,
        survivalTimeStr: formatRunSeconds(run.survival_time || 0),
        playerClass: run.player_class || 'knight',
        date: run.created_at ? Date.parse(run.created_at) : Date.now(),
      })),
    };
  } catch (e) {
    if (e?.code === 'PGRST205') {
      warnMissingPastRunsTable();
    } else {
      console.error('[Past Runs] Load error:', e);
    }
    return { success: false, error: e.message, runs: [] };
  }
}

function formatRunSeconds(seconds) {
  const safe = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function warnMissingPastRunsTable() {
  if (warnedMissingPastRunsTable) return;
  warnedMissingPastRunsTable = true;
  console.warn('[Past Runs] Supabase table public.past_runs is missing. Run supabase-production.sql in the Supabase SQL Editor, then reload the app.');
}

// ─── Production Supabase Schema ────────────────────────────────────────────
// Run supabase-production.sql in the Supabase SQL Editor before deploying
// multiplayer, leaderboard, cloud user data, or past-run features.
