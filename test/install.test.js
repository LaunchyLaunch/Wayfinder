// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Run with: node test/install.test.js
// Self-check for the install button's device detection.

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

assert.ok(/Share/.test(Install.stepsFor('ios')), 'iPhone steps mention Share');
assert.ok(/menu/.test(Install.stepsFor('android')));
assert.strictEqual(Install.labelFor('ios'), 'Install on your phone');
assert.strictEqual(Install.labelFor('computer'), 'Install as an app');

console.log('ok: install button checks passed');
