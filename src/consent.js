// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// The first-visit agreement. Until the person ticks the boxes, the rest of the page is locked
// (made inert) behind a dialog. One small note is kept in the browser's local storage, "I agreed
// to terms version X", so they are not asked on every visit. It never leaves the device, and it
// is the only thing Wayfinder stores (the privacy page says so).

const WayfinderConsent = (function () {
  // Change this whenever terms.html changes in a way people must agree to again.
  const TERMS_VERSION = '2026-12-13';
  const STORAGE_KEY = 'wayfinder-agreed-terms';

  // Pure and testable: has this storage got a note for the current terms version?
  function hasAgreed(storage) {
    try { return storage.getItem(STORAGE_KEY) === TERMS_VERSION; } catch (error) { return false; }
  }

  function rememberAgreement(storage) {
    // Private browsing may refuse storage; then the dialog simply shows again next visit.
    try { storage.setItem(STORAGE_KEY, TERMS_VERSION); } catch (error) { /* ask again next time */ }
  }

  // The statements to tick. Each one is its own box so nobody agrees to something by accident.
  const STATEMENTS = [
    'I am at least 18 years old.',
    'I understand Wayfinder is not therapy, medical advice, or a way to diagnose or treat anything, and that it '
      + 'is not for emergencies. I will not use it to diagnose or treat myself or anyone else, or in place of '
      + 'professional care.',
    'I will use it only for personal reflection, or alongside a professional, and in line with the laws where I am. '
      + 'I use it at my own risk.',
    'I have read and agree to the Terms and the Privacy page.',
  ];

  function show(documentRef, storage) {
    const dom = WayfinderDom;
    const page = documentRef.querySelector('main.page');
    if (page) { page.inert = true; }

    const overlay = dom.element('div', 'gate');
    const card = dom.element('div', 'gate-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'gate-title');

    const title = dom.element('h2', 'gate-title', 'Before you start');
    title.id = 'gate-title';
    title.tabIndex = -1;
    card.appendChild(title);
    card.appendChild(dom.element('p', 'hint',
      'Wayfinder is free and collects nothing. Please confirm each line to continue.'));

    const boxes = [];
    const agreeButton = dom.button('Agree and continue', 'btn btn-main', function () {
      rememberAgreement(storage);
      overlay.remove();
      if (page) { page.inert = false; }
    });
    agreeButton.disabled = true;

    function updateButton() {
      agreeButton.disabled = !boxes.every(function (box) { return box.checked; });
    }

    STATEMENTS.forEach(function (text, index) {
      const label = dom.element('label', 'gate-row');
      const box = dom.element('input');
      box.type = 'checkbox';
      box.addEventListener('change', updateButton);
      boxes.push(box);
      label.appendChild(box);
      const words = dom.element('span');
      words.appendChild(documentRef.createTextNode(text));
      label.appendChild(words);
      card.appendChild(label);
    });

    const links = dom.element('p', 'hint');
    [['terms.html', 'Terms'], ['privacy.html', 'Privacy']].forEach(function (pair, index) {
      if (index > 0) { links.appendChild(documentRef.createTextNode(' · ')); }
      const link = dom.element('a', null, pair[1]);
      link.href = pair[0];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      links.appendChild(link);
    });
    card.appendChild(links);
    card.appendChild(agreeButton);
    card.appendChild(dom.element('p', 'hint', 'If you do not agree, please do not use Wayfinder.'));

    overlay.appendChild(card);
    documentRef.body.appendChild(overlay);
    title.focus();
  }

  function start() {
    let storage = null;
    try { storage = window.localStorage; } catch (error) { storage = null; }
    if (storage && hasAgreed(storage)) { return; }
    show(document, storage || { getItem: function () { return null; }, setItem: function () {} });
  }

  return { TERMS_VERSION: TERMS_VERSION, hasAgreed: hasAgreed, rememberAgreement: rememberAgreement, start: start };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = WayfinderConsent;
} else {
  WayfinderConsent.start();
}
