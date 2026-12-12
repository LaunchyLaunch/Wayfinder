// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Press-and-hold definitions.
// Press and hold any word (or focus it and press "?") to open a card with:
//   1. the real definition (from Wiktionary, stored in data/definitions.js),
//   2. a short "how it feels" line written for Wayfinder (data/feels.js),
//   3. a link to the source page.
// All text is bundled with the page. Looking a word up sends nothing anywhere;
// the source link only opens if the person taps it.

const WayfinderDefinitions = (function () {
  const element = WayfinderDom.element;

  // Long enough that a normal tap never triggers it, short enough not to feel stuck.
  const HOLD_MS = 450;
  // A finger that drifts further than this share of the screen is scrolling, not holding.
  const MOVE_TOLERANCE_SHARE = 0.02;

  let card = null;
  let returnFocusTo = null; // the word the card was opened from, when a keyboard opened it

  function closeCard() {
    if (card) { card.hidden = true; }
    // A keyboard user lands back on the word they were on, not at the top of the page.
    if (returnFocusTo) { returnFocusTo.focus(); returnFocusTo = null; }
  }

  function buildCard() {
    card = element('div', 'definition-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Word meaning');
    card.hidden = true;
    document.body.appendChild(card);
    // Any tap outside the card, or Escape, closes it.
    document.addEventListener('pointerdown', function (event) {
      if (!card.hidden && !card.contains(event.target)) { closeCard(); }
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { closeCard(); }
    });
  }

  function addLabeledText(parent, label, text) {
    parent.appendChild(element('p', 'definition-label', label));
    parent.appendChild(element('p', 'definition-text', text));
  }

  function sourceLink(url, label) {
    const link = element('a', 'definition-source', label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer'; // do not tell the dictionary site which page we came from
    return link;
  }

  // opener: pass the word's chip when a keyboard asked for the card, so focus moves into the card
  // (its Close button) and comes back to the chip afterwards. Touch holds leave focus alone.
  function show(wordKey, opener) {
    if (!card) { buildCard(); }
    returnFocusTo = opener || null;
    const key = wordKey.toLowerCase();
    const definition = FEELING_DEFINITIONS[key];
    const feel = FEELING_FEELS[key];

    card.replaceChildren();
    card.appendChild(element('h3', 'definition-word', wordKey));
    if (definition && definition.parts) {
      // A phrase no dictionary lists: show what each of its words means, each with its own source.
      card.appendChild(element('p', 'definition-label', 'Built from its words'));
      definition.parts.forEach(function (part) {
        card.appendChild(element('p', 'definition-part-word', part.word));
        card.appendChild(element('p', 'definition-text', part.text));
        card.appendChild(sourceLink(part.url, 'Definition of "' + part.word + '" from Wiktionary (CC BY-SA 4.0)'));
      });
    } else if (definition) {
      addLabeledText(card, 'Definition', definition.text);
    }
    if (feel) { addLabeledText(card, 'How it feels', feel); }
    if (!definition && !feel) { card.appendChild(element('p', 'definition-text', 'No definition saved for this word yet.')); }

    if (definition && !definition.parts) {
      card.appendChild(sourceLink(definition.url, 'Definition from Wiktionary (CC BY-SA 4.0)'));
    }
    const close = element('button', 'btn btn-small', 'Close');
    close.type = 'button';
    close.addEventListener('click', closeCard);
    card.appendChild(close);
    card.hidden = false;
    if (opener) { close.focus(); }
  }

  // Makes one chip respond to press-and-hold and to the "?" key.
  function attach(chip, wordKey) {
    let timer = null;
    let startX = 0;
    let startY = 0;
    let justHeld = false;

    function cancelHold() { clearTimeout(timer); }

    chip.addEventListener('pointerdown', function (event) {
      justHeld = false;
      startX = event.clientX;
      startY = event.clientY;
      timer = setTimeout(function () {
        justHeld = true;
        show(wordKey);
      }, HOLD_MS);
    });
    chip.addEventListener('pointermove', function (event) {
      const limit = Math.min(window.innerWidth, window.innerHeight) * MOVE_TOLERANCE_SHARE;
      if (Math.abs(event.clientX - startX) > limit || Math.abs(event.clientY - startY) > limit) { cancelHold(); }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
      chip.addEventListener(type, cancelHold);
    });
    // After a hold the release would count as a click and pick the word; swallow it.
    chip.addEventListener('click', function (event) {
      if (justHeld) {
        event.preventDefault();
        event.stopImmediatePropagation();
        justHeld = false;
      }
    }, true);
    // Phones may open their own menu on a long press; we show the card instead.
    chip.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    chip.addEventListener('keydown', function (event) {
      if (event.key === '?') { event.preventDefault(); show(wordKey, chip); }
    });
  }

  return { attach: attach, show: show };
})();
