// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// The "Install on your phone" button.
//   - Chrome / Edge / Android: the browser offers an install prompt (beforeinstallprompt); the
//     button opens it.
//   - iPhone / iPad (Safari) and any other browser: there is no prompt to open, so the button
//     shows the steps for that device instead.
//   - Already installed (opened from the home screen): the button is hidden.

const WayfinderInstall = (function () {
  const IOS_STEPS = 'In Safari, tap the Share button, then “Add to Home Screen”.';
  const ANDROID_STEPS = 'Open your browser’s menu (⋮) and choose “Install app” or “Add to Home screen”.';
  const OTHER_STEPS = 'Use your browser’s menu and choose “Install app” or “Add to Home screen”.';

  // Pure and testable: which device is this?
  function deviceKind(userAgent, platform, touchPoints) {
    // iPadOS 13+ says it is a Mac, but a Mac has no touch screen.
    if (/iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && touchPoints > 1)) { return 'ios'; }
    if (/Android/.test(userAgent)) { return 'android'; }
    return 'computer';
  }

  function stepsFor(kind) {
    if (kind === 'ios') { return IOS_STEPS; }
    if (kind === 'android') { return ANDROID_STEPS; }
    return OTHER_STEPS;
  }

  // Short, because it shares the header row with the Theme and My log buttons.
  function labelFor() {
    return 'Install app';
  }

  function start() {
    const button = document.getElementById('install-button');
    const help = document.getElementById('install-help');
    if (!button || !help) { return; }
    const installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (installed) { return; }

    const kind = deviceKind(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
    let offer = null; // the browser's own install prompt, when it gives us one

    button.textContent = labelFor(kind);
    button.hidden = false;

    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      offer = event;
      // A marker for checking the page: "yes" means a tap installs directly instead of showing steps.
      button.dataset.promptReady = 'yes';
    });
    window.addEventListener('appinstalled', function () {
      offer = null;
      button.hidden = true;
      help.textContent = 'Wayfinder is installed.';
    });

    button.addEventListener('click', function () {
      if (offer) {
        const shown = offer;
        offer = null;
        shown.prompt();
        shown.userChoice.then(function () { help.textContent = ''; });
        return;
      }
      help.textContent = stepsFor(kind);
    });
  }

  return { deviceKind: deviceKind, stepsFor: stepsFor, labelFor: labelFor, start: start };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = WayfinderInstall;
} else {
  WayfinderInstall.start();
}
