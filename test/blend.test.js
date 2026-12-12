// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Run with: node test/blend.test.js
// Self-check for the data file and the blend logic.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Blend = require('../src/blend.js');

// data/feelings.js defines plain globals for the browser; load them here.
const dataSource = fs.readFileSync(path.join(__dirname, '..', 'data', 'feelings.js'), 'utf8');
const data = new Function(dataSource + '; return { CORE_FEELINGS, FEELINGS_CSV };')();
const coreIds = data.CORE_FEELINGS.map(function (core) { return core.id; });
const feelings = Blend.parseFeelings(data.FEELINGS_CSV, coreIds);

function topWords(depth, coreNames, count) {
  const items = coreNames.map(function (name) {
    const index = coreIds.indexOf(name);
    const core = data.CORE_FEELINGS[index];
    return Blend.coreAsItem(index, coreIds.length, core.valence, core.arousal);
  });
  const blend = Blend.makeBlend(items, null);
  return Blend.rankLayer(feelings, depth, blend).slice(0, count).map(function (w) { return w.word; });
}

// 1. Data sanity: every row has a valid depth and at least one core weight.
const wordsSeen = new Set();
feelings.forEach(function (f) {
  assert(f.depth >= 2 && f.depth <= Blend.LAST_LAYER, f.word + ' has a bad depth');
  assert(f.vector.some(function (v) { return v > 0; }), f.word + ' belongs to no core');
  assert(!wordsSeen.has(f.word), f.word + ' is listed twice');
  wordsSeen.add(f.word);
});

// 2. Every layer has enough words to fill a page.
for (let depth = 2; depth <= Blend.LAST_LAYER; depth++) {
  const count = feelings.filter(function (f) { return f.depth === depth; }).length;
  assert(count >= Blend.WORDS_PER_PAGE, 'layer ' + depth + ' has only ' + count + ' words');
}

// 3. A single core brings words of that core to the top.
assert(topWords(2, ['sadness'], 4).includes('sad'));
assert(topWords(2, ['fear'], 4).includes('afraid') || topWords(2, ['fear'], 4).includes('anxious'));

// 4. The blend works: joy + sadness surfaces the mixed words.
const mixedTop = topWords(5, ['joy', 'sadness'], 4);
assert(mixedTop.includes('bittersweet') || mixedTop.includes('nostalgic'),
  'joy + sadness should reach bittersweet/nostalgic, got ' + mixedTop.join(', '));

// 4b. A page after a multi-pick offers words for EACH picked core, not just the dominant one.
function firstPageCores(coreNames, depth) {
  const items = coreNames.map(function (name) {
    const index = coreIds.indexOf(name);
    return Blend.coreAsItem(index, coreIds.length, data.CORE_FEELINGS[index].valence, data.CORE_FEELINGS[index].arousal);
  });
  const blend = Blend.makeBlend(items, null);
  return Blend.rankLayer(feelings, depth, blend).slice(0, Blend.WORDS_PER_PAGE).map(function (word) {
    return coreIds[word.vector.indexOf(Math.max.apply(null, word.vector))];
  });
}
[['joy', 'sadness'], ['love', 'fear'], ['anger', 'peace'], ['sadness', 'anger', 'shame']].forEach(function (pair) {
  [2, 3, 4].forEach(function (depth) {
    const shown = firstPageCores(pair, depth);
    pair.forEach(function (core) {
      assert(shown.includes(core), pair.join('+') + ' layer ' + depth + ' page has no ' + core + ' word: ' + shown.join(','));
    });
  });
});
// The page lists each word once and holds every word of the layer in the end.
const fullOrder = Blend.rankLayer(feelings, 3, Blend.makeBlend([Blend.coreAsItem(0, coreIds.length), Blend.coreAsItem(3, coreIds.length)], null));
assert.strictEqual(new Set(fullOrder).size, fullOrder.length, 'no word listed twice');
assert.strictEqual(fullOrder.length, feelings.filter(function (f) { return f.depth === 3; }).length, 'no word lost');

// 5. Carrying the path keeps a deep layer on its branch.
const first = Blend.makeBlend([Blend.coreAsItem(coreIds.indexOf('anger'), coreIds.length)], null);
const second = Blend.makeBlend([feelings.find(function (f) { return f.word === 'frustrated'; })], first);
const deep = Blend.rankLayer(feelings, 4, second).slice(0, 3).map(function (w) { return w.word; });
assert(deep.some(function (w) { return ['exasperated', 'indignant', 'enraged'].includes(w); }),
  'anger > frustrated should stay angry at layer 4, got ' + deep.join(', '));

// 6. The saved text names the words, the path and the not-therapy line.
const Save = require('../src/save.js');
const savedText = Save.buildText({
  words: [{ label: 'bittersweet', colors: [] }, { label: 'wistful', colors: [] }],
  path: ['Joy + Sadness', 'nostalgic'],
});
assert(savedText.includes('bittersweet, wistful'));
assert(savedText.includes('Joy + Sadness  >  nostalgic'));
assert(savedText.includes('not therapy'));

// 7. The log: file round trip, merge without duplicates, and the summary.
const Log = require('../src/log.js');
const sampleLog = 'when,words\n2026-12-08 20:10,sad; lonely\n"2026-12-09 20:30","sad"\nnot a row\n2026-12-10 09:00,happy\n';
const parsedLog = Log.parseLog(sampleLog);
assert.strictEqual(parsedLog.length, 3, 'bad lines are skipped, good ones kept');
assert.strictEqual(parsedLog[1].words[0], 'sad', 'quotes are stripped');
assert.deepStrictEqual(Log.parseLog(Log.serializeLog(parsedLog)), parsedLog, 'round trip');
assert.strictEqual(Log.mergeEntries(parsedLog, parsedLog).length, 3, 'merge drops duplicates');

const endOfDay = new Date(2026, 11, 12, 21, 0); // Sat 12 Dec 2026
const logEntries = [
  '2026-12-07 20:15,sad; lonely', '2026-12-08 21:00,sad', '2026-12-09 20:30,lonely',
  '2026-12-10 20:45,down', '2026-12-11 09:00,happy', '2026-12-11 09:30,calm',
].map(function (row) { return Log.parseLog('when,words\n' + row)[0]; });
const summary = Log.summarize(logEntries, endOfDay, feelings, data.CORE_FEELINGS);
assert.strictEqual(summary.days.length, 14);
assert.strictEqual(summary.entryCount, 6);
assert.strictEqual(summary.dominant[0].core.id, 'sadness', 'sadness dominates');
assert(summary.timing.some(function (line) { return line.startsWith('Sadness') && line.includes('evening'); }),
  'evening sadness pattern, got: ' + summary.timing.join(' | '));
const fewEntries = Log.summarize(logEntries.slice(0, 2), endOfDay, feelings, data.CORE_FEELINGS);
assert.strictEqual(fewEntries.timing.length, 0, 'two entries never make a "pattern"');

// 8. Every word and every core has a "how it feels" line, and no line is left over.
const feelsSource = fs.readFileSync(path.join(__dirname, '..', 'data', 'feels.js'), 'utf8');
const feelLines = new Function(feelsSource + '; return FEELING_FEELS;')();
const catalogueKeys = feelings.map(function (f) { return f.word.toLowerCase(); })
  .concat(data.CORE_FEELINGS.map(function (core) { return core.label.toLowerCase(); }));
catalogueKeys.forEach(function (key) { assert(feelLines[key], 'no "how it feels" line for: ' + key); });
Object.keys(feelLines).forEach(function (key) { assert(catalogueKeys.includes(key), 'feels line for unknown word: ' + key); });

// 9. Definitions: every entry that exists must carry text and a source link. (Coverage is
// reported, not enforced, until the dictionary import is finished.)
const definitionsSource = fs.readFileSync(path.join(__dirname, '..', 'data', 'definitions.js'), 'utf8');
const definitions = new Function(definitionsSource + '; return FEELING_DEFINITIONS;')();
Object.keys(definitions).forEach(function (key) {
  // A phrase no dictionary lists carries `parts` instead: one text and source link per word.
  const pieces = definitions[key].parts || [definitions[key]];
  assert(pieces.length > 0, 'definition has no parts: ' + key);
  pieces.forEach(function (piece) {
    assert(piece.text && /^https:\/\//.test(piece.url), 'definition needs text and a source link: ' + key);
  });
});
const withoutDefinition = catalogueKeys.filter(function (key) { return !definitions[key]; });
console.log('definitions: ' + (catalogueKeys.length - withoutDefinition.length) + ' of ' + catalogueKeys.length + ' filled');

console.log('ok: ' + feelings.length + ' words, all checks passed');
