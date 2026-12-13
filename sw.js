// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Offline support. Caches only Wayfinder's own files, so the page opens with no connection.
// It stores no one's words and sends nothing anywhere: it only copies this site's own files.
// The version number comes from src/version.js (also shown in the page footer). Raise it there
// whenever the SHELL list or any file in it changes, so old copies are dropped.
importScripts('src/version.js');
const CACHE = 'wayfinder-v' + WAYFINDER_VERSION;
const SHELL = [
  './',
  'index.html',
  'privacy.html',
  'help.html',
  'terms.html',
  'style.css',
  'manifest.webmanifest',
  'data/feelings.js',
  'data/definitions.js',
  'data/feels.js',
  'src/dom.js',
  'src/consent.js',
  'src/blend.js',
  'src/definitions.js',
  'src/save.js',
  'src/log.js',
  'src/logfile.js',
  'src/logview.js',
  'src/app.js',
  'src/fit.js',
  'src/version.js',
  'src/offline.js',
  'src/install.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', function (event) {
  // 'reload' skips the browser's HTTP cache, which may still hold older files. Each file is
  // stored as a clean copy (see cleanCopy), so a page that Cloudflare redirects is not kept
  // in a form the browser would refuse to show later.
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return Promise.all(SHELL.map(function (url) {
          return fetchClean(new Request(url, { cache: 'reload' })).then(function (response) {
            if (!response.ok) { throw new Error('Could not cache ' + url); }
            return cache.put(url, response);
          });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) { return Promise.all(keys.filter(function (key) { return key !== CACHE; }).map(function (key) { return caches.delete(key); })); })
      .then(function () { return self.clients.claim(); })
  );
});

// Fresh files when online (so a new version arrives on its own); the saved copy when offline.
self.addEventListener('fetch', function (event) {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) { return; }
  // The app and its pages share one cached name each; "/" and "/index.html" are the same page.
  const isApp = event.request.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
  const key = isApp ? 'index.html' : event.request;
  event.respondWith(networkFirst(event.request, key));
});

// Same body, status and headers, but not marked as having been redirected.
function cleanCopy(response) {
  return response.blob().then(function (body) {
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  });
}

// Cloudflare answers "terms.html" with a redirect to "/terms". A browser refuses to show a page
// when the helper hands it a response that came through a redirect (it shows an error page),
// so every response is passed on, and cached, as a clean copy of the same content.
function fetchClean(request) {
  return fetch(request).then(function (response) { return response.redirected ? cleanCopy(response) : response; });
}

function networkFirst(request, cacheKey) {
  return caches.open(CACHE).then(function (cache) {
    // A slow connection should not make the page wait: after 4 s, use the saved copy.
    return fetchClean(new Request(request.mode === 'navigate' ? request.url : request, { cache: 'no-cache', signal: AbortSignal.timeout(4000) }))
      .then(function (response) {
        if (response.ok) { cache.put(cacheKey, response.clone()); }
        return response;
      })
      .catch(function (error) {
        return cache.match(cacheKey, { ignoreSearch: true }).then(function (saved) {
          if (saved) { return saved; }
          throw error;
        });
      });
  });
}
