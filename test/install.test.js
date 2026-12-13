// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Run with: node test/install.test.js
// Self-check for the install button's device detection and its steps card.

const assert = require('assert');
const Install = require('../src/install.js');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15';

assert.strictEqual(Install.deviceKind(IPHONE, 'iPhone', 5), 'ios');
assert.strictEqual(Install.deviceKind(MAC, 'MacIntel', 5), 'ios', 'iPad that says it is a Mac');
assert.strictEqual(Install.deviceKind(MAC, 'MacIntel', 0), 'computer', 'a real Mac has no touch screen');
assert.strictEqual(Install.deviceKind(ANDROID, 'Linux armv8l', 5), 'android');
assert.strictEqual(Install.deviceKind(WINDOWS, 'Win32', 0), 'computer');

['ios', 'android', 'computer'].forEach(function (kind) {
  const card = Install.cardFor(kind);
  assert.ok(card.title.length > 0, kind + ' has a title');
  assert.ok(card.steps.length >= 3, kind + ' lists steps');
});
assert.ok(/Share/.test(Install.cardFor('ios').steps.join(' ')), 'iPhone steps mention Share');
assert.ok(/Add to Home Screen/.test(Install.cardFor('ios').steps.join(' ')));
assert.ok(/menu/i.test(Install.cardFor('android').steps.join(' ')));
assert.strictEqual(Install.cardFor('nonsense'), Install.cardFor('computer'), 'unknown device falls back to the computer card');

console.log('ok: install button checks passed');
