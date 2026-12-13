// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// The "My log" screen: a two-week chart, the main feelings, and any timing patterns.
// Kept simple on purpose: one card of chart, a few short lines, and the file buttons.

const WayfinderLogView = (function () {
  const element = WayfinderDom.element;
  const button = WayfinderDom.button;
  const svgElement = WayfinderDom.svgElement;

  // Chart layout. Units are of an SVG viewBox that scales to the card's width,
  // so nothing here is a screen pixel.
  const CHART_WIDTH = 100;
  const CHART_HEIGHT = 50;
  const PLOT_LEFT = 7;
  const PLOT_RIGHT = 99;
  const PLOT_TOP = 4;
  const PLOT_BOTTOM = 38;
  const BAR_FILL_OF_SLOT = 0.64;   // bar width as a share of its day's slot
  const MIN_Y_STEPS = 3;           // chart is never shorter than 3 entries tall
  const WEEKDAY_LETTERS = 'SMTWTFS';

  function describeDay(day, cores) {
    const parts = [];
    day.byCore.forEach(function (amount, i) {
      if (amount > 0.05) { parts.push(cores[i].label + ' ' + amount.toFixed(1)); }
    });
    const dateText = day.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return dateText + ': ' + (day.count === 0 ? 'no entries' : day.count + (day.count === 1 ? ' entry' : ' entries') + (parts.length ? ' (' + parts.join(', ') + ')' : ''));
  }

  function buildChart(summary, cores, today) {
    const svg = svgElement('svg', {
      viewBox: '0 0 ' + CHART_WIDTH + ' ' + CHART_HEIGHT, role: 'img', class: 'plot',
      'aria-label': 'Bar chart of your feelings over the last ' + summary.days.length + ' days',
    });
    const slot = (PLOT_RIGHT - PLOT_LEFT) / summary.days.length;
    const barWidth = slot * BAR_FILL_OF_SLOT;
    const mostInADay = Math.max.apply(null, summary.days.map(function (day) { return day.count; }));
    const steps = Math.max(MIN_Y_STEPS, mostInADay);
    const unit = (PLOT_BOTTOM - PLOT_TOP) / steps;

    for (let step = 0; step <= steps; step++) {
      const y = PLOT_BOTTOM - step * unit;
      svg.appendChild(svgElement('line', { x1: PLOT_LEFT, x2: PLOT_RIGHT, y1: y, y2: y, class: 'plot-grid' }));
      const label = svgElement('text', { x: PLOT_LEFT - 1.5, y: y + 0.9, class: 'plot-axis', 'text-anchor': 'end' });
      label.textContent = String(step);
      svg.appendChild(label);
    }

    summary.days.forEach(function (day, index) {
      const x = PLOT_LEFT + index * slot + (slot - barWidth) / 2;
      const group = svgElement('g');
      const tip = svgElement('title');
      tip.textContent = describeDay(day, cores);
      group.appendChild(tip);

      let stackedHeight = 0;
      day.byCore.forEach(function (amount, i) {
        if (amount <= 0) { return; }
        const height = amount * unit;
        group.appendChild(svgElement('rect', {
          x: x, width: barWidth, y: PLOT_BOTTOM - stackedHeight - height, height: height,
          fill: cores[i].color, rx: 0.5,
        }));
        stackedHeight += height;
      });
      if (day.count === 0) {
        group.appendChild(svgElement('circle', { cx: x + barWidth / 2, cy: PLOT_BOTTOM - 0.6, r: 0.45, class: 'plot-empty' }));
      }

      const isToday = index === summary.days.length - 1;
      const weekday = svgElement('text', { x: x + barWidth / 2, y: PLOT_BOTTOM + 4, class: isToday ? 'plot-axis plot-today' : 'plot-axis', 'text-anchor': 'middle' });
      weekday.textContent = WEEKDAY_LETTERS[day.date.getDay()];
      const dayNumber = svgElement('text', { x: x + barWidth / 2, y: PLOT_BOTTOM + 7.6, class: isToday ? 'plot-axis plot-today' : 'plot-axis', 'text-anchor': 'middle' });
      dayNumber.textContent = String(day.date.getDate());
      group.appendChild(weekday);
      group.appendChild(dayNumber);
      svg.appendChild(group);
    });
    return svg;
  }

  function buildLegend(cores) {
    const legend = element('ul', 'legend');
    cores.forEach(function (core) {
      const item = element('li', 'legend-item');
      const swatch = element('span', 'swatch');
      swatch.style.background = core.color;
      item.appendChild(swatch);
      item.appendChild(document.createTextNode(core.label));
      legend.appendChild(item);
    });
    return legend;
  }

  function buildDominant(summary) {
    const box = element('div', 'insight');
    box.appendChild(element('h3', null, 'Most present'));
    if (summary.dominant.length === 0) { box.appendChild(element('p', 'hint', 'Nothing in the last two weeks yet.')); return box; }
    const list = element('ul', 'plain-list');
    summary.dominant.forEach(function (item) {
      const row = element('li', 'dominant-row');
      const swatch = element('span', 'swatch');
      swatch.style.background = item.core.color;
      row.appendChild(swatch);
      row.appendChild(document.createTextNode(item.core.label + ' ' + item.percent + '%'));
      list.appendChild(row);
    });
    box.appendChild(list);
    if (summary.topWords.length > 0) {
      const words = summary.topWords.map(function (w) { return w.count > 1 ? w.word + ' (' + w.count + ')' : w.word; }).join(', ');
      box.appendChild(element('p', 'hint', 'Words you reached for: ' + words));
    }
    return box;
  }

  function buildPatterns(summary) {
    const box = element('div', 'insight');
    box.appendChild(element('h3', null, 'Patterns'));
    if (summary.timing.length === 0) {
      box.appendChild(element('p', 'hint',
        'No clear pattern yet. A pattern needs at least four entries with the same feeling, so keep logging.'));
      return box;
    }
    const list = element('ul', 'plain-list');
    summary.timing.forEach(function (line) { list.appendChild(element('li', null, line)); });
    box.appendChild(list);
    return box;
  }

  // options: { feelings, cores, onClose }
  function render(stageRoot, options) {
    const entries = WayfinderLogStore.getEntries();
    const summary = WayfinderLog.summarize(entries, new Date(), options.feelings, options.cores);
    const status = element('p', 'hint');
    status.setAttribute('role', 'status');

    function redraw() { render(stageRoot, options); }

    function runFileAction(action, doneMessage) {
      action().then(function (result) {
        if (result && result.cancelled) { return; }
        redraw();
        const newStatus = document.querySelector('#stage [role=status]');
        if (newStatus && doneMessage) { newStatus.textContent = doneMessage(result); }
      }, function (error) {
        if (error && error.name === 'AbortError') { return; }
        status.textContent = 'That did not work: ' + (error && error.message ? error.message : 'unknown problem') + '.';
      });
    }

    // Every block of this page sits inside one wrapper, so style.css can space them all by the same rule.
    const stage = element('div', 'log-screen');
    stageRoot.replaceChildren(stage);
    stage.appendChild(element('p', 'step-count', 'My log'));
    stage.appendChild(element('h2', 'prompt', 'The last two weeks'));
    stage.appendChild(element('p', 'hint',
      'Your log is a small file that stays on your own device. Wayfinder reads it, adds new entries, ' +
      'and draws this summary. Nothing is sent anywhere.'));

    // Nothing loaded yet: lead with the choice, not an empty chart (someone had to scroll to find it).
    const choosingFirstLog = !WayfinderLogStore.isLinked() && entries.length === 0;
    if (choosingFirstLog) {
      const choice = element('div', 'card');
      choice.appendChild(element('h3', null, 'Load a log'));
      choice.appendChild(element('p', 'hint',
        WayfinderLogStore.canLinkFile
          ? 'Open a log file you already keep, or start a new one. You choose where it is saved.'
          : 'Open a log file you already keep. To start a new one, finish a Wayfinder, choose "Add to my log", ' +
            'then save the file it gives you.'));
      const choiceButtons = element('div', 'controls');
      choiceButtons.appendChild(button('Open a log I already have', 'btn btn-main', function () {
        runFileAction(WayfinderLogStore.openLog, function () {
          return WayfinderLogStore.isLinked() ? 'Log opened and linked.' : 'Log opened. Use "Save log file" after adding entries.';
        });
      }));
      if (WayfinderLogStore.canLinkFile) {
        choiceButtons.appendChild(button('Start a new log', 'btn', function () {
          runFileAction(WayfinderLogStore.createLog, function () { return 'Log file created and linked.'; });
        }));
      }
      choice.appendChild(choiceButtons);
      stage.appendChild(choice);
    } else {
      const card = element('div', 'card');
      if (summary.entryCount === 0) {
        card.appendChild(element('p', null,
          'No entries in the last two weeks. Finish a Wayfinder and choose "Add to my log".'));
      }
      card.appendChild(buildChart(summary, options.cores, new Date()));
      card.appendChild(buildLegend(options.cores));
      stage.appendChild(card);
    }

    if (summary.entryCount > 0) {
      const insights = element('div', 'insight-grid');
      insights.appendChild(buildDominant(summary));
      insights.appendChild(buildPatterns(summary));
      stage.appendChild(insights);
      stage.appendChild(element('p', 'hint',
        'These are patterns in your own entries only, and small numbers can mislead. ' +
        'They are not a diagnosis. If you see a therapist, this is a good thing to bring along.'));
    }

    if (WayfinderLogStore.isLinked()) {
      stage.appendChild(element('p', 'linked', 'Linked to ' + WayfinderLogStore.linkedName() + '. New entries are saved to it automatically.'));
    } else if (WayfinderLogStore.hasUnsavedChanges()) {
      stage.appendChild(element('p', 'unsaved', 'You have entries that are not saved to a file yet. Use "Save log file" to keep them.'));
    }

    const controls = element('div', 'controls');
    controls.appendChild(button('Back', 'btn', options.onClose));
    if (!choosingFirstLog) {
      controls.appendChild(button('Open a different log', 'btn', function () {
        runFileAction(WayfinderLogStore.openLog, function () {
          return WayfinderLogStore.isLinked() ? 'Log opened and linked.' : 'Log opened. Use "Save log file" after adding entries.';
        });
      }));
      if (WayfinderLogStore.canLinkFile && !WayfinderLogStore.isLinked()) {
        controls.appendChild(button('Start a new log', 'btn', function () {
          runFileAction(WayfinderLogStore.createLog, function () { return 'Log file created and linked.'; });
        }));
      }
    }
    if (!WayfinderLogStore.isLinked() && entries.length > 0) {
      controls.appendChild(button('Save log file', 'btn btn-main', function () {
        runFileAction(WayfinderLogStore.saveCopy, function (outcome) {
          if (outcome === 'shared') { return 'Sent to the share sheet.'; }
          return 'Saved. Replace your old log file with this one (on iPhone, look in the Files app).';
        });
      }));
    }
    stage.appendChild(controls);
    stage.appendChild(status);
  }

  return { render: render };
})();
