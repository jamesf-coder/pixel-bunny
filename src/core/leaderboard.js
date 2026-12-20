// Leaderboard: name cleaning, a profanity filter and score ranking.
//
// Pure and DOM-free so the same code runs in the browser (localStorage for now)
// and, unchanged, inside a serverless function when the board goes global —
// client-side filtering is only a convenience, the server must re-validate.

export const NAME_MIN = 2;
export const NAME_MAX = 12;
export const BOARD_SIZE = 10;
export const STORAGE_KEY = 'pixel-bunny:leaderboard';
export const LAST_NAME_KEY = 'pixel-bunny:name';

// Characters people swap in for letters: sh1t, a55, b!tch, @ss…
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '+': 't', '|': 'i' };

// Blocked wherever they appear, even inside a longer name (so "fucker" and
// "asshole" are caught by "fuck" and "asshole").
const BLOCKED_IN_WORD = [
  'fuck', 'motherfuck', 'shit', 'bullshit', 'horseshit', 'bitch', 'cunt', 'slut',
  'whore', 'wank', 'bollock', 'bastard', 'bugger', 'bellend', 'knobhead',
  'dickhead', 'cockhead', 'shithead', 'asshole', 'arsehole', 'asshat', 'asswipe',
  'jackass', 'dumbass', 'smartass', 'badass', 'pissant', 'prick', 'penis',
  'vagina', 'porn', 'faggot', 'nigger', 'nigga', 'chink', 'kike', 'retard',
  'titty', 'titties', 'milf', 'hentai', 'nazi', 'hitler', 'paedo', 'pedo',
  'molest', 'jizz', 'orgasm', 'horny', 'sexy', 'rapist', 'spastic', 'goddamn',
  'kkk',
];

// Blocked only when they are the whole name or a standalone word, so innocent
// names that merely contain the letters (Cassie, Michelle, Peacock) still pass.
const BLOCKED_AS_WORD = [
  'ass', 'arse', 'damn', 'hell', 'crap', 'dick', 'cock', 'piss', 'twat', 'knob',
  'wog', 'spic', 'coon', 'gook', 'fag', 'wop', 'sex', 'rape', 'raped', 'rapes',
  'raping', 'nude', 'nudes', 'boob', 'boobs', 'booby', 'tit', 'tits', 'cum',
  'spunk', 'sperm', 'pube', 'pubes', 'shag', 'shagging', 'nonce', 'wanker',
];

// Lowercase, strip accents and turn leet characters back into letters.
export function normalise(text) {
  let out = '';
  const src = String(text ?? '').toLowerCase().normalize('NFD');
  for (const ch of src) {
    const code = ch.codePointAt(0);
    if (code >= 0x300 && code <= 0x36f) continue; // combining accents
    out += LEET[ch] || ch;
  }
  return out;
}

const squeeze = (s) => s.replace(/(.)\1+/g, '$1');

export function containsBadWord(text) {
  const norm = normalise(text);
  const flat = norm.replace(/[^a-z]/g, '');
  if (!flat) return false;
  const squashed = squeeze(flat);
  for (const word of BLOCKED_IN_WORD) {
    if (flat.includes(word) || squashed.includes(word)) return true;
  }
  for (const token of norm.split(/[^a-z]+/)) {
    if (!token) continue;
    if (BLOCKED_AS_WORD.includes(token) || BLOCKED_AS_WORD.includes(squeeze(token))) return true;
  }
  return BLOCKED_AS_WORD.includes(flat) || BLOCKED_AS_WORD.includes(squashed);
}

// Keep letters, digits, spaces and a little punctuation; collapse whitespace.
export function cleanName(raw) {
  return String(raw ?? '')
    .replace(/[^A-Za-z0-9 ._-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

export function validateName(raw) {
  const name = cleanName(raw);
  if (name.length < NAME_MIN) return { ok: false, error: 'NAME IS TOO SHORT' };
  if (!/[A-Za-z]/.test(name)) return { ok: false, error: 'NAME NEEDS A LETTER' };
  if (containsBadWord(name)) return { ok: false, error: 'PLEASE PICK A KINDER NAME' };
  return { ok: true, name };
}

// ------------------------------------------------------------------ the board --

export class Leaderboard {
  constructor(entries = []) {
    this.entries = Leaderboard.rank(entries);
  }

  // One cleaned entry, or null if it isn't board-worthy.
  static clean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = cleanName(raw.name);
    if (name.length < NAME_MIN) return null;
    const score = Math.floor(Number(raw.score));
    if (!Number.isFinite(score) || score < 0) return null;
    return {
      name,
      score,
      level: Math.max(1, Math.floor(Number(raw.level) || 1)),
      date: Math.floor(Number(raw.date) || 0),
    };
  }

  // Highest score first. Every run is its own row, old-school arcade style:
  // playing twice with the same name puts two scores on the board. Equal scores
  // go to whoever got there first. Top BOARD_SIZE runs kept.
  static rank(entries) {
    return (entries || [])
      .map(Leaderboard.clean)
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || a.date - b.date || a.name.localeCompare(b.name))
      .slice(0, BOARD_SIZE);
  }

  // Adds a run. Returns the 0-based row this run now sits on, or -1 if it did
  // not make the board.
  add(entry) {
    const e = Leaderboard.clean(entry);
    if (!e) return -1;
    this.entries = Leaderboard.rank([...(this.entries || []), e]);
    return this.entries.findIndex((x) => x.name === e.name && x.score === e.score && x.date === e.date);
  }

  static fromJSON(raw) {
    try {
      const data = JSON.parse(raw);
      return new Leaderboard(Array.isArray(data) ? data : data && data.entries);
    } catch {
      return new Leaderboard();
    }
  }

  toJSON() {
    return { v: 1, entries: this.entries };
  }

  static load(storage = globalThis.localStorage) {
    try {
      return Leaderboard.fromJSON(storage.getItem(STORAGE_KEY));
    } catch {
      return new Leaderboard();
    }
  }

  save(storage = globalThis.localStorage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(this.toJSON()));
      return true;
    } catch {
      return false;
    }
  }
}

export function loadLastName(storage = globalThis.localStorage) {
  try {
    return cleanName(storage.getItem(LAST_NAME_KEY) || '');
  } catch {
    return '';
  }
}

export function saveLastName(name, storage = globalThis.localStorage) {
  try {
    storage.setItem(LAST_NAME_KEY, cleanName(name));
  } catch {
    /* private mode / disabled storage: the name just isn't remembered */
  }
}