// ─── Multiplayer Global Chat (Supabase Realtime) ─────────────────────────────
// This module powers the real-time chat between different players.

import { getCurrentUser, getSupabase, isSupabaseConfigured } from './supabaseClient.js';

let supabase = null;
let subscription = null;
let onMessageCallback = null;
let onStatusCallback = null;

let currentUsername = null;
let lastMessageTime = 0;
const MESSAGE_COOLDOWN = 2200; // Increased anti-spam cooldown

let presenceChannel = null;
let onlineCount = 0;
let onOnlineCountCallback = null;

let mutedUsers = new Set(); // client-side muting
const MUTED_USERS_KEY = 'rosa-muted-users';

function loadMutedUsers() {
  try {
    const saved = localStorage.getItem(MUTED_USERS_KEY);
    if (saved) mutedUsers = new Set(JSON.parse(saved));
  } catch {}
}

function saveMutedUsers() {
  try {
    localStorage.setItem(MUTED_USERS_KEY, JSON.stringify(Array.from(mutedUsers)));
  } catch {}
}

export function muteUser(username) {
  mutedUsers.add(username);
  saveMutedUsers();
  return true;
}

export function unmuteUser(username) {
  mutedUsers.delete(username);
  saveMutedUsers();
  return true;
}

export function isUserMuted(username) {
  return mutedUsers.has(username);
}

export function getMutedUsers() {
  return Array.from(mutedUsers);
}

loadMutedUsers();

// ─── Chat Abuse Prevention (Spam / + URL blocking + Bans) ────────────────────
let commandSpamAttempts = [];
const COMMAND_SPAM_WINDOW_MS = 60_000; // 60 seconds
const COMMAND_SPAM_THRESHOLD = 4;      // 4+ / attempts → ban
let chatAbuseAttempts = [];
let recentMessageFingerprints = [];
const CHAT_ABUSE_KEY = 'rosa-chat-abuse-attempts';
const CHAT_ABUSE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const CHAT_ABUSE_THRESHOLD = 3;
const CHAT_ABUSE_BAN_MINUTES = 60;
const DUPLICATE_MESSAGE_WINDOW_MS = 30_000;
const DUPLICATE_MESSAGE_THRESHOLD = 3;
let restrictedLanguageAttempts = [];
const RESTRICTED_LANGUAGE_KEY = 'rosa-chat-restricted-language-attempts';
const RESTRICTED_LANGUAGE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const RESTRICTED_LANGUAGE_THRESHOLD = 3;              // 3 strikes → ban
const RESTRICTED_LANGUAGE_BAN_MINUTES = 60;

let chatBannedUntil = 0;
const CHAT_BAN_KEY = 'rosa-chat-ban-until';

function loadChatBanState() {
  try {
    const saved = localStorage.getItem(CHAT_BAN_KEY);
    if (saved) chatBannedUntil = parseInt(saved, 10) || 0;
  } catch {}
}

function saveChatBanState() {
  try {
    localStorage.setItem(CHAT_BAN_KEY, chatBannedUntil.toString());
  } catch {}
}

loadChatBanState();
loadChatAbuseAttempts();
loadRestrictedLanguageAttempts();

export function isChatBanned() {
  loadChatBanState();
  return Date.now() < chatBannedUntil;
}

function banUserForSpam(durationMinutes = 15) {
  chatBannedUntil = Date.now() + durationMinutes * 60 * 1000;
  saveChatBanState();
  commandSpamAttempts = []; // reset
  chatAbuseAttempts = [];
  recentMessageFingerprints = [];
  saveChatAbuseAttempts();
  restrictedLanguageAttempts = [];
  saveRestrictedLanguageAttempts();
}

// Returns true if this attempt triggered a ban
export function recordCommandSpamAttempt() {
  if (isChatBanned()) return true;

  const now = Date.now();
  commandSpamAttempts = commandSpamAttempts.filter(t => now - t < COMMAND_SPAM_WINDOW_MS);
  commandSpamAttempts.push(now);

  if (commandSpamAttempts.length >= COMMAND_SPAM_THRESHOLD) {
    banUserForSpam(15); // 15 minute ban for spamming /
    return true;
  }
  return false;
}

function containsUrl(text) {
  // Detect common URLs and link patterns
  return /https?:\/\/|www\.|[\w-]{2,}\.(com|net|org|io|gg|tv|me|co|uk|ru|info|xyz|online|site|click|link|dev|app|shop|store)/i.test(text);
}

const SQL_INJECTION_PATTERNS = [
  /('|")\s*(or|and)\s+['"]?\w+['"]?\s*=\s*['"]?\w+/i,
  /\bunion\s+(all\s+)?select\b/i,
  /\bselect\b[\s\S]{0,80}\bfrom\b/i,
  /\binsert\s+into\b/i,
  /\bupdate\b[\s\S]{0,80}\bset\b/i,
  /\bdelete\s+from\b/i,
  /\bdrop\s+(table|database|schema)\b/i,
  /\balter\s+table\b/i,
  /\btruncate\s+table\b/i,
  /--|\/\*|\*\//,
  /;\s*(select|insert|update|delete|drop|alter|truncate)\b/i,
  /\bexec(ute)?\s*\(/i,
];

function containsSqlInjectionPattern(text) {
  const value = String(text || '');
  return SQL_INJECTION_PATTERNS.some((pattern) => pattern.test(value));
}

function loadChatAbuseAttempts() {
  try {
    const raw = localStorage.getItem(CHAT_ABUSE_KEY);
    chatAbuseAttempts = raw ? JSON.parse(raw).filter(Number.isFinite) : [];
  } catch {
    chatAbuseAttempts = [];
  }
}

function saveChatAbuseAttempts() {
  try {
    localStorage.setItem(CHAT_ABUSE_KEY, JSON.stringify(chatAbuseAttempts));
  } catch {}
}

function recordChatAbuseAttempt() {
  if (isChatBanned()) return { banned: true, strikes: CHAT_ABUSE_THRESHOLD };

  const now = Date.now();
  chatAbuseAttempts = chatAbuseAttempts.filter(t => now - t < CHAT_ABUSE_WINDOW_MS);
  chatAbuseAttempts.push(now);
  saveChatAbuseAttempts();

  if (chatAbuseAttempts.length >= CHAT_ABUSE_THRESHOLD) {
    banUserForSpam(CHAT_ABUSE_BAN_MINUTES);
    return { banned: true, strikes: CHAT_ABUSE_THRESHOLD };
  }

  return { banned: false, strikes: chatAbuseAttempts.length };
}

function normalizeMessageFingerprint(text) {
  return String(text || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\w *-]/g, '')
    .trim();
}

function isRepeatedMessageSpam(text) {
  const fingerprint = normalizeMessageFingerprint(text);
  if (fingerprint.length < 3) return false;

  const now = Date.now();
  recentMessageFingerprints = recentMessageFingerprints.filter((entry) => now - entry.time < DUPLICATE_MESSAGE_WINDOW_MS);
  recentMessageFingerprints.push({ value: fingerprint, time: now });

  return recentMessageFingerprints.filter((entry) => entry.value === fingerprint).length >= DUPLICATE_MESSAGE_THRESHOLD;
}

// Restricted language filter.
// NOTE: Client-side filtering improves UX, but production enforcement should also
// exist server-side (Edge Function/moderation pipeline) for determined abuse.
const RESTRICTED_WORDS = [
  // Profanity / abuse
  'fuck', 'fucking', 'fucker', 'motherfucker',
  'shit', 'bullshit',
  'asshole', 'bitch', 'bastard',
  'cunt',
  'retard',
  'nigger', 'faggot',
  // Sexual / explicit
  'sex', 'sexual', 'sexy',
  'porn', 'porno', 'pornography',
  'nude', 'nudes', 'naked',
  'horny',
  'whore', 'slut',
  'dick', 'penis',
  'pussy', 'vagina',
  'boob', 'boobs', 'breast', 'breasts',
  'cum', 'sperm',
  'rape', 'rapist',
  'xxx'
];

const RESTRICTED_REGEX = new RegExp(
  `\\b(${RESTRICTED_WORDS.map(escapeRegExp).join('|')})\\b`,
  'gi'
);

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsRestrictedLanguage(text) {
  RESTRICTED_REGEX.lastIndex = 0;
  return RESTRICTED_REGEX.test(String(text || ''));
}

function filterRestrictedLanguage(text) {
  return String(text || '').replace(RESTRICTED_REGEX, (match) => '*'.repeat(Math.max(4, Math.min(match.length, 12))));
}

function loadRestrictedLanguageAttempts() {
  try {
    const raw = localStorage.getItem(RESTRICTED_LANGUAGE_KEY);
    restrictedLanguageAttempts = raw ? JSON.parse(raw).filter(Number.isFinite) : [];
  } catch {
    restrictedLanguageAttempts = [];
  }
}

function saveRestrictedLanguageAttempts() {
  try {
    localStorage.setItem(RESTRICTED_LANGUAGE_KEY, JSON.stringify(restrictedLanguageAttempts));
  } catch {}
}

function recordRestrictedLanguageAttempt() {
  if (isChatBanned()) return { banned: true, strikes: RESTRICTED_LANGUAGE_THRESHOLD };

  const now = Date.now();
  restrictedLanguageAttempts = restrictedLanguageAttempts.filter(t => now - t < RESTRICTED_LANGUAGE_WINDOW_MS);
  restrictedLanguageAttempts.push(now);
  saveRestrictedLanguageAttempts();

  if (restrictedLanguageAttempts.length >= RESTRICTED_LANGUAGE_THRESHOLD) {
    banUserForSpam(RESTRICTED_LANGUAGE_BAN_MINUTES);
    return { banned: true, strikes: RESTRICTED_LANGUAGE_THRESHOLD };
  }

  return { banned: false, strikes: restrictedLanguageAttempts.length };
}

// ─── Guest Username Generation ───────────────────────────────────────────────
function generateGuestName() {
  const prefixes = ['Knight', 'Rogue', 'Mage', 'Archer', 'Wolf', 'Goblin', 'Blade', 'Shadow', 'Storm', 'Raven'];
  const suffixes = ['42', '91', '17', '88', 'X', 'Prime', 'Zero', 'Nova', 'Edge', 'Void'];
  
  const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
  
  return `${prefix}${suffix}`;
}

export function getOrCreateUsername() {
  if (currentUsername) return currentUsername;

  const saved = sanitizeUsername(localStorage.getItem('rosa-chat-username') || '');
  if (saved) {
    currentUsername = saved;
    localStorage.setItem('rosa-chat-username', currentUsername);
    return currentUsername;
  }

  currentUsername = generateGuestName();
  localStorage.setItem('rosa-chat-username', currentUsername);
  return currentUsername;
}

export function setUsername(name) {
  const clean = sanitizeUsername(name);
  if (clean.length < 2) return false;

  currentUsername = clean;
  localStorage.setItem('rosa-chat-username', clean);

  // Re-track presence with new name
  if (presenceChannel) {
    presenceChannel.track({ username: clean, online_at: new Date().toISOString() });
  }

  return true;
}

function sanitizeUsername(name) {
  return String(name || '')
    .normalize('NFKC')
    .replace(/[^\w -]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

// ─── Initialization ──────────────────────────────────────────────────────────
export async function initMultiplayerChat({ onMessage, onStatus, onOnlineCount } = {}) {
  onMessageCallback = onMessage;
  onStatusCallback = onStatus;
  onOnlineCountCallback = onOnlineCount;

  const configured = await isSupabaseConfigured();
  if (!configured) {
    if (onStatusCallback) onStatusCallback('disabled', 'Global chat is not configured');
    return false;
  }

  supabase = await getSupabase();
  if (!supabase) return false;

  const username = getOrCreateUsername();

  // Main message channel
  subscription = supabase
    .channel('global-chat')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages',
        filter: 'room=eq.global',
      },
      (payload) => {
        const msgUsername = payload.new.username;

        // Respect mutes
        if (mutedUsers.has(msgUsername) && msgUsername !== username) {
          return;
        }

        if (onMessageCallback) {
          onMessageCallback({
            id: payload.new.id,
            username: msgUsername,
            message: filterRestrictedLanguage(payload.new.message),
            created_at: payload.new.created_at,
            isSelf: msgUsername === username,
          });
        }
      }
    )
    .subscribe((status) => {
      if (onStatusCallback) {
        if (status === 'SUBSCRIBED') {
          onStatusCallback('connected', 'Connected to global chat');
        } else if (status === 'CHANNEL_ERROR') {
          onStatusCallback('error', 'Failed to connect to chat');
        } else if (status === 'TIMED_OUT') {
          onStatusCallback('error', 'Chat connection timed out');
        }
      }
    });

  // Presence channel for "players online"
  presenceChannel = supabase.channel('global-presence', {
    config: {
      presence: {
        key: username,
      },
    },
  });

  presenceChannel
    .on('presence', { event: 'sync' }, () => {
      const state = presenceChannel.presenceState();
      onlineCount = Object.keys(state).length;
      if (onOnlineCountCallback) onOnlineCountCallback(onlineCount);
    })
    .on('presence', { event: 'join' }, ({ key, newPresences }) => {
      onlineCount = Math.max(onlineCount, Object.keys(presenceChannel.presenceState()).length);
      if (onOnlineCountCallback) onOnlineCountCallback(onlineCount);
    })
    .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
      onlineCount = Math.max(1, onlineCount - leftPresences.length);
      if (onOnlineCountCallback) onOnlineCountCallback(onlineCount);
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await presenceChannel.track({ username, online_at: new Date().toISOString() });
      }
    });

  return true;
}

// ─── Send Message ────────────────────────────────────────────────────────────
export async function sendGlobalMessage(message) {
  if (!supabase || !(await isSupabaseConfigured())) {
    return { success: false, error: 'Chat not connected' };
  }

  const user = getCurrentUser();
  if (!user) {
    return { success: false, error: 'Sign in to send global chat messages.' };
  }

  if (isChatBanned()) {
    return { success: false, error: 'You are currently banned from chat for abuse.' };
  }

  const username = getOrCreateUsername();
  let trimmed = message.trim();

  if (!trimmed) return { success: false, error: 'Message is empty' };
  if (trimmed.length > 180) return { success: false, error: 'Message too long (max 180 chars)' };

  // SECURITY: Block URLs/external links and repeated attempts.
  if (containsUrl(trimmed)) {
    const result = recordChatAbuseAttempt();
    if (result.banned) {
      return { success: false, error: 'You have been banned from chat for 1 hour after repeated link spam.' };
    }
    return { success: false, error: `URLs and external links are not allowed in chat. Warning ${result.strikes}/${CHAT_ABUSE_THRESHOLD}.` };
  }

  // SECURITY: Supabase writes are parameterized, but block SQL-looking payloads
  // before storage so chat cannot be used to test or share injection strings.
  if (containsSqlInjectionPattern(trimmed)) {
    const result = recordChatAbuseAttempt();
    if (result.banned) {
      return { success: false, error: 'You have been banned from chat for 1 hour after repeated unsafe input.' };
    }
    return { success: false, error: `Unsafe database-like input is not allowed in chat. Warning ${result.strikes}/${CHAT_ABUSE_THRESHOLD}.` };
  }

  // Apply basic profanity filter
  let warning = '';
  if (containsRestrictedLanguage(trimmed)) {
    const result = recordRestrictedLanguageAttempt();
    if (result.banned) {
      return { success: false, error: 'You have been banned from chat for 1 hour after repeated restricted language.' };
    }
    trimmed = filterRestrictedLanguage(trimmed);
    warning = `Restricted words were hidden. Warning ${result.strikes}/${RESTRICTED_LANGUAGE_THRESHOLD}.`;
  } else {
    trimmed = filterRestrictedLanguage(trimmed);
  }

  // Client-side rate limiting
  const now = Date.now();
  if (now - lastMessageTime < MESSAGE_COOLDOWN) {
    return { success: false, error: 'Slow down! You are sending messages too fast.' };
  }
  if (isRepeatedMessageSpam(trimmed)) {
    const result = recordChatAbuseAttempt();
    if (result.banned) {
      return { success: false, error: 'You have been banned from chat for 1 hour after repeated spam.' };
    }
    return { success: false, error: `Repeated spam is not allowed. Warning ${result.strikes}/${CHAT_ABUSE_THRESHOLD}.` };
  }
  lastMessageTime = now;

  try {
    const { error } = await supabase
      .from('chat_messages')
      .insert({
        user_id: user.id,
        username,
        message: trimmed,
        room: 'global',
      });

    if (error) {
      console.error('[Supabase Chat] Send error:', error);
      return { success: false, error: 'Failed to send message' };
    }

    return { success: true, message: trimmed, warning };
  } catch (err) {
    console.error('[Supabase Chat] Unexpected error:', err);
    return { success: false, error: 'Connection error' };
  }
}

// ─── Load Recent History (last 30 messages) ─────────────────────────────────
export async function loadRecentMessages(limit = 30) {
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('id, username, message, created_at')
      .eq('room', 'global')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[Supabase Chat] Failed to load history:', error);
      return [];
    }

    // Return in chronological order
    return (data || []).reverse().map((msg) => ({
      ...msg,
      message: filterRestrictedLanguage(msg.message),
    }));
  } catch (err) {
    console.error('[Supabase Chat] History load error:', err);
    return [];
  }
}

// ─── Cleanup ─────────────────────────────────────────────────────────────────
export function disconnectChat() {
  if (subscription) {
    supabase.removeChannel(subscription);
    subscription = null;
  }
  if (presenceChannel) {
    supabase.removeChannel(presenceChannel);
    presenceChannel = null;
  }
  onMessageCallback = null;
  onStatusCallback = null;
  onOnlineCountCallback = null;
}

export function getCurrentUsername() {
  return getOrCreateUsername();
}

export function getOnlineCount() {
  return onlineCount;
}

// ─── Leaderboards (Supabase) ─────────────────────────────────────────────────
export async function submitLeaderboardScore(type, value, extraData = {}) {
  const supabase = await getSupabase();
  if (!supabase) return false;

  const user = getCurrentUser();
  if (!user) return false;

  const username = getCurrentUsername();
  if (!username) return false;

  // SECURITY: Basic sanity / abuse prevention before submitting
  // These are soft limits — real enforcement should be on the server (Edge Function or trigger)
  const MAX_REASONABLE_VALUES = {
    wave: 5000,        // No one should legitimately reach wave 5000+ easily
    essence: 100000,
    prestige: 500,
  };

  const maxAllowed = MAX_REASONABLE_VALUES[type] ?? 999999;

  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    console.warn('[Leaderboards] Rejected invalid value for', type, value);
    return false;
  }

  if (value > maxAllowed) {
    console.warn(`[Leaderboards] Rejected suspiciously high ${type} value: ${value}`);
    // Still allow it in dev, but log it
    if (!import.meta.env.DEV) {
      return false;
    }
  }

  try {
    await supabase.from('leaderboards').upsert({
      user_id: user.id,
      username,
      type,
      value: Math.floor(value),
      updated_at: new Date().toISOString(),
      ...extraData
    }, { onConflict: 'user_id,type' });

    return true;
  } catch (e) {
    console.warn('[Leaderboards] Submit failed', e);
    return false;
  }
}

export async function fetchLeaderboard(type, limit = 20) {
  const supabase = await getSupabase();
  if (!supabase) return [];

  try {
    const { data, error } = await supabase
      .from('leaderboards')
      .select('username, value, updated_at')
      .eq('type', type)
      .order('value', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (e) {
    console.warn('[Leaderboards] Fetch failed', e);
    return [];
  }
}

// ─── Cloud Save / Load (Supabase) ────────────────────────────────────────────
export async function saveToCloud(saveData) {
  return { success: false, error: 'Legacy username cloud saves are disabled. Use authenticated user_data saves.' };
}

export async function loadFromCloud() {
  return { success: false, error: 'Legacy username cloud saves are disabled. Use authenticated user_data saves.' };
}
