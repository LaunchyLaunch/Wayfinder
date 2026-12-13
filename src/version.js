// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// The one place the build version lives. Raise it by one every time the site changes in a way
// people should get (any change to a file listed in sw.js, or to sw.js itself). It does two jobs:
//   - sw.js reads it (importScripts) to name its cache, so a new version replaces the old cache;
//   - the page footer shows it, so anyone can say which version they are looking at.
var WAYFINDER_VERSION = 13;

if (typeof document !== 'undefined') {
  const label = document.getElementById('build-version');
  if (label) { label.textContent = 'Version ' + WAYFINDER_VERSION; }
}
