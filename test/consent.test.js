// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Run with: node test/consent.test.js
// Self-check for the first-visit agreement note.

const assert = require('assert');
global.WayfinderDom = {}; // consent.js only touches it when it draws the dialog
const Consent = require('../src/consent.js');

function fakeStorage(initial) {
  const data = Object.assign({}, initial);
  return { getItem: function (k) { return k in data ? data[k] : null; }, setItem: function (k, v) { data[k] = v; }, data: data };
}

const empty = fakeStorage({});
assert.strictEqual(Consent.hasAgreed(empty), false, 'nothing stored: ask');

Consent.rememberAgreement(empty);
assert.strictEqual(Consent.hasAgreed(empty), true, 'after agreeing: do not ask again');
assert.deepStrictEqual(Object.keys(empty.data), ['wayfinder-agreed-terms'], 'exactly one key is stored');

const oldTerms = fakeStorage({ 'wayfinder-agreed-terms': '2020-01-01' });
assert.strictEqual(Consent.hasAgreed(oldTerms), false, 'older terms version: ask again');

const blocked = { getItem: function () { throw new Error('blocked'); }, setItem: function () { throw new Error('blocked'); } };
assert.strictEqual(Consent.hasAgreed(blocked), false, 'storage refused: ask, never crash');
Consent.rememberAgreement(blocked); // must not throw

console.log('ok: consent note checks passed');
