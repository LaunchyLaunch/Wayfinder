// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Wayfinder blend logic. Pure functions: no page, no storage, easy to test.
//
// Idea: every feeling word is a point described by how much it belongs to each
// core feeling (joy, love, ...). When someone picks up to 3 items, we average
// their points into one "blend" and show the words nearest that blend.
// Nothing is a tree, so a word like "bittersweet" can be reached from both
// joy and sadness.

// --- Tuning numbers (each with its reason) ---------------------------------

// How much of the earlier path carries into the next layer. Without it, layer 4
// would forget the cores picked in layer 1 and wander off the branch.
const PATH_CARRY = 0.5;

// Mood closeness only breaks ties between words that share the same cores
// (e.g. "calm" vs "thrilled"), so these stay small next to the core match.
const VALENCE_PENALTY = 0.1;  // per full valence swing (4 steps)
const AROUSAL_PENALTY = 0.05; // per full arousal swing (2 steps)

const WORDS_PER_PAGE = 12;    // a screenful on a phone without endless scrolling
const MAX_PICKS = 3;          // the blend limit chosen for the design
const LAST_LAYER = 5;         // layer 1 = cores, layers 2-5 = ever more precise words

// The last page offers as many nearest words as the person started with feelings,
// plus a few extra, so they confirm what fits instead of being handed one answer.
const FINAL_EXTRA_CANDIDATES = 3;

// --- Reading the catalogue -------------------------------------------------

function parseFeelings(csvText, coreIds) {
  const lines = csvText.trim().split('\n');
  lines.shift(); // header row
  return lines.map(function (line) {
    const cells = line.split(',');
    const weights = cells.slice(4, 4 + coreIds.length).map(Number);
    return {
      word: cells[0],
      depth: Number(cells[1]),
      valence: Number(cells[2]),
      arousal: Number(cells[3]),
      vector: toUnitVector(weights),
    };
  });
}

function toUnitVector(numbers) {
  const length = Math.sqrt(numbers.reduce(function (sum, n) { return sum + n * n; }, 0));
  return length === 0 ? numbers.slice() : numbers.map(function (n) { return n / length; });
}

function dotProduct(a, b) {
  return a.reduce(function (sum, value, i) { return sum + value * b[i]; }, 0);
}

// --- Blends ----------------------------------------------------------------

// A core feeling is a point that is 100% that core and nothing else.
// valence and arousal default to neutral when a caller has no core data.
function coreAsItem(coreIndex, coreCount, valence, arousal) {
  const vector = new Array(coreCount).fill(0);
  vector[coreIndex] = 1;
  return {
    vector: vector,
    valence: valence === undefined ? 0 : valence,
    arousal: arousal === undefined ? 1 : arousal,
  };
}

// items: the 1-3 things picked on this layer (cores or words).
// previousBlend: the blend that led to this layer (null on the first layer).
function makeBlend(items, previousBlend) {
  const size = items[0].vector.length;
  const sum = new Array(size).fill(0);
  let valence = 0;
  let arousal = 0;
  items.forEach(function (item) {
    item.vector.forEach(function (value, i) { sum[i] += value / items.length; });
    valence += item.valence / items.length;
    arousal += item.arousal / items.length;
  });
  if (previousBlend) {
    previousBlend.vector.forEach(function (value, i) { sum[i] += value * PATH_CARRY; });
    valence = (valence + previousBlend.valence * PATH_CARRY) / (1 + PATH_CARRY);
    arousal = (arousal + previousBlend.arousal * PATH_CARRY) / (1 + PATH_CARRY);
  }
  // With several picks, also keep each pick's own branch (each still carrying the path).
  // Without this a blend of love + fear shows only fear words and love can never be chosen.
  const parts = items.length > 1
    ? items.map(function (item) { return makeBlend([item], previousBlend); })
    : [];
  return { vector: toUnitVector(sum), valence: valence, arousal: arousal, parts: parts };
}

function closeness(word, blend) {
  const coreMatch = dotProduct(word.vector, blend.vector);
  const valenceGap = Math.abs(word.valence - blend.valence) / 4;
  const arousalGap = Math.abs(word.arousal - blend.arousal) / 2;
  return coreMatch - VALENCE_PENALTY * valenceGap - AROUSAL_PENALTY * arousalGap;
}

function rankAgainst(feelings, depth, blend) {
  return feelings
    .filter(function (word) { return word.depth === depth; })
    .map(function (word) { return { word: word, score: closeness(word, blend) }; })
    .sort(function (a, b) { return b.score - a.score; })
    .map(function (entry) { return entry.word; });
}

// All words of one layer, best first. After a multi-pick the page rotates between the
// combined blend (so in-between words like "bittersweet" get early slots) and each
// individual pick, so every feeling the person chose is represented on the page.
function rankLayer(feelings, depth, blend) {
  const combined = rankAgainst(feelings, depth, blend);
  if (!blend.parts || blend.parts.length === 0) { return combined; }
  const lists = [combined].concat(blend.parts.map(function (part) { return rankAgainst(feelings, depth, part); }));
  const merged = [];
  const seen = new Set();
  for (let place = 0; place < combined.length; place++) {
    lists.forEach(function (list) {
      const word = list[place];
      if (!seen.has(word)) { seen.add(word); merged.push(word); }
    });
  }
  return merged;
}

// The two strongest cores of a word, for the text labels under each chip
// (color is never the only signal).
function strongestCores(vector, coreIds, howMany) {
  return vector
    .map(function (value, i) { return { id: coreIds[i], value: value }; })
    .filter(function (entry) { return entry.value > 0.25; })
    .sort(function (a, b) { return b.value - a.value; })
    .slice(0, howMany)
    .map(function (entry) { return entry.id; });
}

const WayfinderBlend = {
  WORDS_PER_PAGE: WORDS_PER_PAGE,
  MAX_PICKS: MAX_PICKS,
  LAST_LAYER: LAST_LAYER,
  FINAL_EXTRA_CANDIDATES: FINAL_EXTRA_CANDIDATES,
  parseFeelings: parseFeelings,
  coreAsItem: coreAsItem,
  makeBlend: makeBlend,
  rankLayer: rankLayer,
  strongestCores: strongestCores,
};

if (typeof module !== 'undefined') { module.exports = WayfinderBlend; }
