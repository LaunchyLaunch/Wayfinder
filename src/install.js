// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// The "Install app" button.
//   - Chrome / Edge / Android Chrome: the browser offers an install prompt (beforeinstallprompt)
//     and the button opens it, so one tap installs.
//   - Anywhere else (iPhone Safari, Firefox, desktop Safari...): a website cannot install itself,
//     so the button opens a card that lists the steps for that device.
//   - Already installed (opened from the home screen): the button is hidden.

const WayfinderInstall = (function () {
  // Pure and testable: which device is this?
  function deviceKind(userAgent, platform, touchPoints) {
    // iPadOS 13+ says it is a Mac, but a Mac has no touch screen.
    if (/iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1)) { return 'ios'; }
    if (/Android/.test(userAgent)) { return 'android'; }
    return 'computer';
  }

  // The card's words for each kind of device: a title and the steps, in order.
  const CARDS = {
    ios: {
      title: 'Install on iPhone or iPad',
      steps: [
        'Open this page in Safari.',
        'Tap the Share button (a square with an arrow; on newer iPhones it may be under the … menu).',
        'Scroll down and tap “Add to Home Screen”.',
        'Tap “Add”. Wayfinder appears on your home screen.',
      ],
    },
    android: {
      title: 'Install on Android',
      steps: [
        'Open your browser’s menu (the three dots, ⋮).',
        'Tap “Install app” or “Add to Home screen”.',
        'Tap “Install” or “Add” to confirm. Wayfinder appears with your other apps.',
        'Do not see either one? Wayfinder may already be installed: look for its icon among your apps, and open it from there.',
      ],
    },
    computer: {
      title: 'Install on a computer',
      steps: [
        'In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose “Install Wayfinder”.',
        'In Safari on a Mac, choose File, then “Add to Dock”.',
        'Firefox on a computer cannot install web apps; you can bookmark this page instead.',
      ],
    },
  };

  function cardFor(kind) {
    return CARDS[kind] || CARDS.computer;
  }

  // Draws the steps card over the page. Closing it (button, Escape, or a tap outside the card)
  // gives the page back, with focus on the Install button again.
  // One plain line of facts about this device and page, so a person (and I) can see why the browser
  // is not installing it, without guessing. Nothing here is sent anywhere.
  function factsLine(facts) {
    const yesNo = function (value) { return value ? 'yes' : 'no'; };
    return 'Details: secure page ' + yesNo(facts.secure) + ' · offline helper running ' + yesNo(facts.helperRunning)
      + ' · opened from home screen ' + yesNo(facts.installed) + ' · browser offered install ' + yesNo(facts.promptOffered);
  }

  function showCard(kind, returnFocusTo, facts) {
    const dom = WayfinderDom;
    const card = cardFor(kind);
    const page = document.querySelector('main.page');
    if (page) { page.inert = true; }

    const overlay = dom.element('div', 'gate');
    const box = dom.element('div', 'gate-card');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'install-card-title');

    const title = dom.element('h2', 'gate-title', card.title);
    title.id = 'install-card-title';
    title.tabIndex = -1;
    box.appendChild(title);

    const list = dom.element('ol', 'install-steps');
    card.steps.forEach(function (text) { list.appendChild(dom.element('li', null, text)); });
    box.appendChild(list);
    box.appendChild(dom.element('p', 'hint',
      'Installing is optional. Wayfinder works the same in the browser, and nothing is sent anywhere.'));
    if (facts) { box.appendChild(dom.element('p', 'hint install-details', factsLine(facts))); }

    function close() {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      if (page) { page.inert = false; }
      if (returnFocusTo) { returnFocusTo.focus(); }
    }
    function onKey(event) { if (event.key === 'Escape') { close(); } }

    box.appendChild(dom.button('Got it', 'btn btn-main', close));
    overlay.appendChild(box);
    overlay.addEventListener('click', function (event) { if (event.target === overlay) { close(); } });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    title.focus();
  }

  function start() {
    const button = document.getElementById('install-button');
    if (!button) { return; }
    const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (installed) { return; }

    const kind = deviceKind(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    let offer = null; // the browser's own install prompt, when it gives us one
    let everOffered = false; // true once the browser has offered the prompt on this page
    button.hidden = false;

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      offer = event;
      everOffered = true;
      // A marker for checking the page: "yes" means a tap installs directly instead of opening the card.
      button.dataset.promptReady = 'yes';
    });
    window.addEventListener('appinstalled', function () {
      offer = null;
      button.hidden = true;
    });

    button.addEventListener('click', function () {
      if (offer) {
        const shown = offer;
        offer = null;
        shown.prompt();
        return;
      }
      showCard(kind, button, {
        secure: window.isSecureContext === true,
        helperRunning: !!(navigator.serviceWorker && navigator.serviceWorker.controller),
        installed: installed,
        promptOffered: everOffered,
      });
    });
  }

  return { deviceKind: deviceKind, cardFor: cardFor, start: start };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = WayfinderInstall;
} else {
  WayfinderInstall.start();
}
