// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Registers the offline helper (sw.js) so Wayfinder opens with no connection and can be
// installed to a home screen. It lives in its own file because the site's security policy
// allows scripts only from files, never inline. A browser without service workers just
// runs the page online as before.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline copy is optional */ });
  });
}
