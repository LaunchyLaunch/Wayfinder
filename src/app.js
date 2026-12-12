// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Wayfinder page code: draws each step and handles the buttons.
// The matching maths lives in blend.js; the words live in data/feelings.js.

(function () {
  const Blend = WayfinderBlend;
  const coreIds = CORE_FEELINGS.map(function (core) { return core.id; });
  const coreById = {};
  CORE_FEELINGS.forEach(function (core) { coreById[core.id] = core; });
  const feelings = Blend.parseFeelings(FEELINGS_CSV, coreIds);

  const stage = document.getElementById('stage');

  const LAYER_PROMPTS = {
    1: 'What is in the mix? Pick one feeling, or up to three.',
    2: 'Which of these sound close? Pick up to three.',
    3: 'Getting closer. Which of these fit? Pick up to three.',
    4: 'More exact now. Which of these fit? Pick up to three.',
    5: 'The finest words. Which of these fit? Pick up to three.',
  };

  // What the person has done so far.
  //   steps: one entry per finished layer { layer, picks, blendBefore }
  //   picks: what is selected on the layer being shown
  //   shown: how many ranked words are on screen (grows with "show more")
  const state = { layer: 1, blend: null, steps: [], picks: [], shown: Blend.WORDS_PER_PAGE };

  // --- Small helpers to build page pieces ---------------------------------

  const element = WayfinderDom.element;
  const button = WayfinderDom.button;

  // The colors of the cores a word belongs to, strongest first (at most three).
  function colorsFor(vector) {
    return Blend.strongestCores(vector, coreIds, 3).map(function (id) { return coreById[id].color; });
  }

  // Gives an element its word's colors as --c1..--c3, so the stylesheet can tint it.
  function applyWordColors(node, vector) {
    const colors = colorsFor(vector);
    node.style.setProperty('--c1', colors[0]);
    node.style.setProperty('--c2', colors[1] || colors[0]);
    node.style.setProperty('--c3', colors[2] || colors[1] || colors[0]);
  }

  // A stripe of the core colors a word belongs to, strongest first.
  function colorStripe(vector) {
    const colors = colorsFor(vector);
    const stripe = element('span', 'chip-stripe');
    stripe.style.background = colors.length > 1
      ? 'linear-gradient(to right, ' + colors.join(', ') + ')'
      : colors[0];
    return stripe;
  }

  function chipLabelFor(item) {
    return item.word || item.label;
  }

  // Text under a word naming its cores, so color is never the only signal.
  function coreCaption(item) {
    if (!item.word) { return item.hint; }
    return Blend.strongestCores(item.vector, coreIds, 2)
      .map(function (id) { return coreById[id].label; })
      .join(' + ');
  }

  function isPicked(item) {
    return state.picks.indexOf(item) !== -1;
  }

  // selectable: false is used on the result screen, where chips only show words.
  function buildChip(item, selectable) {
    const chip = element('button', item.word ? 'chip' : 'chip chip-core');
    chip.type = 'button';
    applyWordColors(chip, item.vector);
    chip.appendChild(colorStripe(item.vector));
    chip.appendChild(element('span', 'chip-word', chipLabelFor(item)));
    chip.appendChild(element('span', 'chip-caption', coreCaption(item)));
    if (selectable !== false) {
      chip.setAttribute('aria-pressed', String(isPicked(item)));
      chip.addEventListener('click', function () { togglePick(item); });
    }
    // Press and hold (or "?" on a keyboard) shows what the word means.
    WayfinderDefinitions.attach(chip, chipLabelFor(item));
    return chip;
  }

  // How many feelings the person started with (picked on the first page).
  function startingFeelingCount() {
    return state.steps.length > 0 ? state.steps[0].picks.length : state.picks.length;
  }

  // The last page starts short (their count plus a few); other pages show a full screenful.
  function firstPageSize(layer) {
    return layer === Blend.LAST_LAYER
      ? startingFeelingCount() + Blend.FINAL_EXTRA_CANDIDATES
      : Blend.WORDS_PER_PAGE;
  }

  function promptForLayer(layer) {
    if (layer !== Blend.LAST_LAYER) { return LAYER_PROMPTS[layer]; }
    const count = startingFeelingCount();
    return 'You began with ' + count + (count === 1 ? ' feeling' : ' feelings') +
      '. These words may fit best. Which ones really fit?';
  }

  // --- Actions -------------------------------------------------------------

  function togglePick(item) {
    const index = state.picks.indexOf(item);
    if (index !== -1) {
      state.picks.splice(index, 1);
    } else if (state.picks.length < Blend.MAX_PICKS) {
      state.picks.push(item);
    } else {
      showLimitHint();
      return;
    }
    renderLayer();
  }

  function showLimitHint() {
    const hint = document.getElementById('limit-hint');
    if (hint) { hint.hidden = false; }
  }

  function goToNextLayer() {
    state.steps.push({ layer: state.layer, picks: state.picks, blendBefore: state.blend });
    state.blend = Blend.makeBlend(state.picks, state.blend);
    state.layer += 1;
    state.picks = [];
    state.shown = firstPageSize(state.layer);
    renderLayer();
  }

  function goBack() {
    const previous = state.steps.pop();
    state.layer = previous.layer;
    state.blend = previous.blendBefore;
    state.picks = previous.picks;
    state.shown = firstPageSize(state.layer);
    renderLayer();
  }

  // Ends the walk with the words picked on the previous page. Steps back one page (so "Back" on
  // the result returns to that page with its words still picked), then shows the result.
  function finishWithEarlierWords() {
    goBack();
    renderResult();
  }

  function startOver() {
    state.layer = 1;
    state.blend = null;
    state.steps = [];
    state.picks = [];
    state.shown = Blend.WORDS_PER_PAGE;
    renderLayer();
  }

  // --- Screens -------------------------------------------------------------

  function itemsForThisLayer() {
    if (state.layer === 1) {
      return CORE_FEELINGS.map(function (core, index) {
        const item = Blend.coreAsItem(index, CORE_FEELINGS.length, core.valence, core.arousal);
        item.label = core.label;
        item.hint = core.hint;
        return item;
      });
    }
    return Blend.rankLayer(feelings, state.layer, state.blend);
  }

  // Keep the same chip objects between redraws so selections stay selected.
  const itemCache = {};
  function cachedItemsForThisLayer() {
    const key = state.layer + ':' + (state.blend ? state.blend.vector.join(',') : 'start');
    if (!itemCache[key]) { itemCache[key] = itemsForThisLayer(); }
    return itemCache[key];
  }

  function pathSummary() {
    if (state.steps.length === 0) { return null; }
    // One small tinted pill per word picked so far, with an arrow between pages.
    const trail = element('p', 'path');
    trail.appendChild(element('span', 'path-label', 'So far'));
    state.steps.forEach(function (step, index) {
      if (index > 0) { trail.appendChild(element('span', 'path-arrow', '›')); }
      step.picks.forEach(function (item) {
        const pill = element('span', 'path-pill', chipLabelFor(item));
        applyWordColors(pill, item.vector);
        trail.appendChild(pill);
      });
    });
    return trail;
  }

  // Five segments, one per page; the ones reached so far are filled with the eight core colors.
  function progressBar(layer) {
    const bar = element('div', 'progress');
    bar.setAttribute('aria-hidden', 'true');
    for (let step = 1; step <= Blend.LAST_LAYER; step++) {
      bar.appendChild(element('span', step <= layer ? 'progress-step progress-done' : 'progress-step'));
    }
    return bar;
  }

  function renderLayer() {
    const items = cachedItemsForThisLayer();
    const visible = state.layer === 1 ? items : items.slice(0, state.shown);
    const hasMore = state.layer > 1 && state.shown < items.length;
    const isLast = state.layer === Blend.LAST_LAYER;

    stage.replaceChildren();
    stage.appendChild(progressBar(state.layer));
    stage.appendChild(element('p', 'step-count', 'Step ' + state.layer + ' of ' + Blend.LAST_LAYER));
    const heading = element('h2', 'prompt', promptForLayer(state.layer));
    heading.tabIndex = -1;
    stage.appendChild(heading);
    const summary = pathSummary();
    if (summary) { stage.appendChild(summary); }
    stage.appendChild(element('p', 'hint', isLast
      ? 'It is fine to pick more or fewer than you started with. You know best. Press and hold a word to see what it means.'
      : 'Press and hold any word to see what it means.'));

    const grid = element('div', 'chip-grid');
    visible.forEach(function (item) { grid.appendChild(buildChip(item)); });
    stage.appendChild(grid);

    const limitHint = element('p', 'hint', 'That is three. Tap one to un-pick it first.');
    limitHint.id = 'limit-hint';
    limitHint.hidden = true;
    stage.appendChild(limitHint);

    const controls = element('div', 'controls');
    if (state.steps.length > 0) { controls.appendChild(button('Back', 'btn', goBack)); }
    if (hasMore) {
      controls.appendChild(button('None of these fit: show more', 'btn', function () {
        state.shown += Blend.WORDS_PER_PAGE;
        renderLayer();
      }));
    }
    const hasPicks = state.picks.length > 0;
    if (state.layer > 1 && hasPicks && !isLast) {
      controls.appendChild(button('This is it', 'btn', renderResult));
    }
    // Nothing on this page fits? The person can stop with what they chose on the page before,
    // so no page ever forces a pick: they can go as deep as they want and no deeper.
    if (state.layer > 1 && !hasPicks) {
      controls.appendChild(button('This is it: use my earlier words', 'btn', finishWithEarlierWords));
    }
    const forward = button(isLast ? 'See my words' : 'Continue', 'btn btn-main', isLast ? renderResult : goToNextLayer);
    forward.disabled = !hasPicks;
    controls.appendChild(forward);
    stage.appendChild(controls);

    heading.focus({ preventScroll: true });
  }

  // What the save functions need: the final words with their colors, and the path.
  function resultForSaving() {
    return {
      words: state.picks.map(function (item) {
        const topCores = Blend.strongestCores(item.vector, coreIds, 3);
        return { label: chipLabelFor(item), colors: topCores.map(function (id) { return coreById[id].color; }) };
      }),
      path: state.steps.map(function (step) { return step.picks.map(chipLabelFor).join(' + '); }),
    };
  }

  // Adds this result to the person's log (a file they keep; see logfile.js).
  function addToLogButton(status) {
    const addButton = button('Add to my log', 'btn', function () {
      const words = state.picks.map(chipLabelFor);
      WayfinderLogStore.addEntry(words).then(function (outcome) {
        addButton.disabled = true; // one click, one entry
        status.textContent = outcome.saved
          ? 'Added and saved to your linked log file.'
          : 'Added. Open "My log" to see your summary and save the file.';
      }, function () {
        status.textContent = 'Could not write to your log file. Open "My log" to link it again.';
      });
    });
    return addButton;
  }

  // The screen the person was on before opening the log, kept as it was so closing the log
  // (Back, or pressing "My log" again) returns to exactly that screen, answers and all.
  let screenBeforeLog = null;

  function closeLog() {
    const saved = screenBeforeLog;
    screenBeforeLog = null;
    if (saved) { stage.replaceChildren.apply(stage, saved); } else { renderLayer(); }
  }

  function showLog() {
    if (screenBeforeLog) { closeLog(); return; }
    screenBeforeLog = Array.from(stage.childNodes);
    WayfinderLogView.render(stage, { feelings: feelings, cores: CORE_FEELINGS, onClose: closeLog });
  }

  function saveButton(label, status, saveFunction) {
    return button(label, 'btn', function () {
      saveFunction(resultForSaving()).then(function (outcome) {
        if (outcome === 'downloaded') { status.textContent = 'Saved to your downloads (on iPhone: the Files app).'; }
        if (outcome === 'saved') { status.textContent = 'Saved.'; }
        if (outcome === 'shared') { status.textContent = 'Sent to the share sheet.'; }
        if (outcome === 'cancelled') { status.textContent = ''; }
      }, function () {
        status.textContent = 'Could not save. You can write the words down or take a screenshot.';
      });
    });
  }

  function renderResult() {
    stage.replaceChildren();
    stage.appendChild(element('p', 'step-count', 'Your words'));
    const heading = element('h2', 'prompt', 'Right now you may be feeling:');
    heading.tabIndex = -1;
    stage.appendChild(heading);

    const grid = element('div', 'chip-grid chip-grid-result');
    state.picks.forEach(function (item) {
      grid.appendChild(buildChip(item, false));
    });
    stage.appendChild(grid);

    const summary = pathSummary();
    if (summary) { stage.appendChild(summary); }
    stage.appendChild(element('p', 'hint',
      'These are words to start from, not a verdict. Notice how it feels to name them. ' +
      'If you see a therapist, these are good words to bring along.'));

    const status = element('p', 'hint');
    status.setAttribute('role', 'status');
    const controls = element('div', 'controls');
    controls.appendChild(button('Back', 'btn', renderLayer));
    controls.appendChild(addToLogButton(status));
    controls.appendChild(saveButton('Save as text', status, WayfinderSave.saveText));
    controls.appendChild(saveButton('Save as image', status, WayfinderSave.savePicture));
    controls.appendChild(button('Start over', 'btn btn-main', startOver));
    stage.appendChild(controls);
    stage.appendChild(status);

    heading.focus({ preventScroll: true });
  }

  // The header mark: one petal per core feeling, in its color, around a small center.
  function drawBrandMark() {
    const petals = document.getElementById('brand-petals');
    if (!petals) { return; }
    CORE_FEELINGS.forEach(function (core, index) {
      petals.appendChild(WayfinderDom.svgElement('ellipse', {
        cx: 0, cy: -27, rx: 10, ry: 21, fill: core.color, opacity: 0.92,
        transform: 'rotate(' + (index * 360 / CORE_FEELINGS.length) + ')',
      }));
    });
  }

  // Theme: follows the device by default ("Auto"). The button cycles Auto > Dark > Light for this
  // visit only; nothing is stored, so the next visit starts on Auto again.
  const THEME_CHOICES = ['auto', 'dark', 'light'];
  let themeChoice = 'auto';
  function applyTheme() {
    const root = document.documentElement;
    if (themeChoice === 'auto') { root.removeAttribute('data-theme'); } else { root.setAttribute('data-theme', themeChoice); }
    document.getElementById('theme-toggle').textContent = 'Theme: ' + themeChoice[0].toUpperCase() + themeChoice.slice(1);
  }
  document.getElementById('theme-toggle').addEventListener('click', function () {
    themeChoice = THEME_CHOICES[(THEME_CHOICES.indexOf(themeChoice) + 1) % THEME_CHOICES.length];
    applyTheme();
  });
  applyTheme();

  document.getElementById('log-toggle').addEventListener('click', showLog);
  drawBrandMark();
  renderLayer();
})();
