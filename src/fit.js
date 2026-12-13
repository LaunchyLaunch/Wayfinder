// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Fits each word on a card to the card: the text shrinks, a little at a time, until its longest
// word fits the card's width. Words only wrap between words, never in the middle of one, so a
// single letter can no longer drop onto a line of its own. Runs whenever the page draws new
// cards and whenever the window changes size.

const WayfinderFit = (function () {
  const SHRINK_STEP = 0.94;   // each try makes the text 6% smaller
  const SMALLEST_SHARE = 0.6; // never below 60% of the normal size; past that, a word may break

  function fitOne(label) {
    label.style.fontSize = '';
    label.style.overflowWrap = '';
    const normalSize = parseFloat(getComputedStyle(label).fontSize);
    let size = normalSize;
    // scrollWidth is wider than clientWidth exactly when a single word does not fit the card.
    while (label.scrollWidth > label.clientWidth && size > normalSize * SMALLEST_SHARE) {
      size *= SHRINK_STEP;
      label.style.fontSize = size + 'px';
    }
    if (label.scrollWidth > label.clientWidth) { label.style.overflowWrap = 'anywhere'; }
  }

  function run() {
    document.querySelectorAll('.chip-word').forEach(fitOne);
  }

  function start() {
    let waiting = false;
    function soon() {
      if (waiting) { return; }
      waiting = true;
      requestAnimationFrame(function () { waiting = false; run(); });
    }
    const stage = document.getElementById('stage');
    if (stage) { new MutationObserver(soon).observe(stage, { childList: true, subtree: true }); }
    window.addEventListener('resize', soon);
    soon();
  }

  return { run: run, start: start };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = WayfinderFit;
} else {
  WayfinderFit.start();
}
