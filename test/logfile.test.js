// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Run with: node test/logfile.test.js
// Self-check for opening a log on a phone (no accept filter, wrong files rejected, linking only after the check).

const assert = require('assert');
const fs = require('fs');
const path = require('path');

global.window = { addEventListener: function () {} }; // no showOpenFilePicker: the phone path
const elementsAdded = [];
global.document = {
  body: { appendChild: function (el) { elementsAdded.push(el); } },
  createElement: function () {
    const listeners = {};
    const el = {
      listeners: listeners,
      files: [],
      hidden: false,
      addEventListener: function (name, fn) { listeners[name] = fn; },
      remove: function () { el.removed = true; },
      click: function () { el.clicked = true; },
    };
    return el;
  },
};
global.WayfinderSave = { deliver: function () { return Promise.resolve('downloaded'); } };
global.WayfinderLog = require('../src/log.js');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'logfile.js'), 'utf8');
const Store = new Function(source + '; return WayfinderLogStore;')();

function fileWith(text) { return { text: function () { return Promise.resolve(text); } }; }

async function openWith(file) {
  const pending = Store.openLog();
  const input = elementsAdded[elementsAdded.length - 1];
  assert.ok(input.clicked, 'the picker was opened');
  assert.strictEqual(input.accept, undefined, 'no accept filter, so Android does not grey out the .csv');
  input.files = file ? [file] : [];
  input.listeners.change();
  assert.ok(input.removed, 'the input is cleaned up after the pick');
  return pending;
}

(async function () {
  const good = await openWith(fileWith('when,words\n2026-12-01 07:30,anxious; apprehensive\n'));
  assert.deepStrictEqual(good, { cancelled: false });
  assert.strictEqual(Store.getEntries().length, 1, 'the entry was read');

  await assert.rejects(openWith(fileWith('hello this is a photo caption, not a log')), /not a Wayfinder log/);
  assert.strictEqual(Store.getEntries().length, 1, 'a wrong file changed nothing');

  const empty = await openWith(fileWith(''));
  assert.deepStrictEqual(empty, { cancelled: false }, 'an empty file is a new log');

  const none = await openWith(null);
  assert.deepStrictEqual(none, { cancelled: true }, 'closing the picker is a cancel');

  console.log('ok: log file opening checks passed');
})().catch(function (error) { console.error(error); process.exit(1); });
