// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Wayfinder log logic. Pure functions: no page, no files, easy to test.
//
// The log is a plain CSV text file the person keeps on their own device:
//   when,words
//   2026-12-12 14:05,bittersweet; wistful
// One row per time they used Wayfinder. "when" is the device's local time, because
// time of day is what matters for patterns. Cores are not stored: they are looked
// up from the word catalogue when summarizing, so the file stays readable.

const WayfinderLog = (function () {
  // --- Tuning numbers (each with its reason) -------------------------------

  const WINDOW_DAYS = 14;                 // the "last 2 weeks" summary
  const CORE_INVOLVED_SHARE = 0.3;        // an entry "involves" a core if it is at least this share of it
  const MIN_ENTRIES_FOR_TREND = 4;        // fewer than this and a "pattern" is just chance (2 of 3 is a coin flip)
  const TREND_SHARE = 0.6;                // a pattern needs most of a feeling's entries in one time group...
  const TREND_LIFT = 1.3;                 // ...and clearly more than how often they log at that time anyway
  const MIN_ENTRIES_PER_WEEK_FOR_MOOD = 3;
  const MOOD_SHIFT = 0.4;                 // on the -2..2 pleasantness scale; smaller moves are noise

  const HEADER = 'when,words';

  const TIME_GROUPS = [
    { id: 'morning', label: 'in the morning (5am-noon)' },
    { id: 'afternoon', label: 'in the afternoon (noon-5pm)' },
    { id: 'evening', label: 'in the evening (5pm-10pm)' },
    { id: 'night', label: 'late at night (10pm-5am)' },
  ];
  const DAY_GROUPS = [
    { id: 'weekday', label: 'on weekdays' },
    { id: 'weekend', label: 'on weekends' },
  ];

  // --- Reading and writing the file ---------------------------------------

  function pad(number) { return String(number).padStart(2, '0'); }

  function formatWhen(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function makeEntry(date, words) {
    return { when: formatWhen(date), words: words.slice() };
  }

  function stripQuotes(text) {
    return text.replace(/^"(.*)"$/, '$1').trim();
  }

  // Skips rows it cannot understand instead of failing, so one bad line never
  // loses the rest of someone's log.
  function parseLog(text) {
    const entries = [];
    text.split(/\r?\n/).forEach(function (line) {
      const commaAt = line.indexOf(',');
      if (commaAt === -1) { return; }
      const when = stripQuotes(line.slice(0, commaAt));
      if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(when)) { return; } // also skips the header
      const words = stripQuotes(line.slice(commaAt + 1)).split(';')
        .map(function (word) { return word.trim(); })
        .filter(Boolean);
      if (words.length > 0) { entries.push({ when: when, words: words }); }
    });
    return entries;
  }

  function serializeLog(entries) {
    const rows = entries.map(function (entry) { return entry.when + ',' + entry.words.join('; '); });
    return [HEADER].concat(rows).join('\n') + '\n';
  }

  function entryKey(entry) { return entry.when + '|' + entry.words.join(';'); }

  // Union of two lists, without duplicates, oldest first. Lets someone open an old
  // file after adding new entries without losing either.
  function mergeEntries(first, second) {
    const seen = {};
    return first.concat(second)
      .filter(function (entry) {
        const key = entryKey(entry);
        if (seen[key]) { return false; }
        seen[key] = true;
        return true;
      })
      .sort(function (a, b) { return a.when < b.when ? -1 : a.when > b.when ? 1 : 0; });
  }

  // --- Reading one entry ---------------------------------------------------

  function parts(entry) {
    const m = entry.when.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
    const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
    return {
      dayKey: m[1] + '-' + m[2] + '-' + m[3],
      hour: Number(m[4]),
      dayOfWeek: new Date(year, month - 1, day).getDay(), // 0 = Sunday
    };
  }

  function timeGroupOf(hour) {
    if (hour >= 5 && hour < 12) { return 'morning'; }
    if (hour >= 12 && hour < 17) { return 'afternoon'; }
    if (hour >= 17 && hour < 22) { return 'evening'; }
    return 'night';
  }

  function dayGroupOf(dayOfWeek) {
    return dayOfWeek === 0 || dayOfWeek === 6 ? 'weekend' : 'weekday';
  }

  // What the words of one entry add up to: a share for each core (adds to 1),
  // and an average pleasantness. Words missing from the catalogue are skipped.
  function profileOf(entry, feelingsByWord, coreCount) {
    const total = new Array(coreCount).fill(0);
    let valence = 0;
    let known = 0;
    entry.words.forEach(function (word) {
      const feeling = feelingsByWord[word.toLowerCase()];
      if (!feeling) { return; }
      feeling.vector.forEach(function (value, i) { total[i] += value; });
      valence += feeling.valence;
      known += 1;
    });
    if (known === 0) { return { shares: total, valence: null }; }
    const sum = total.reduce(function (a, b) { return a + b; }, 0);
    return { shares: total.map(function (value) { return value / sum; }), valence: valence / known };
  }

  // --- The summary ---------------------------------------------------------

  function dayKeyOf(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function lastDays(now, count) {
    const days = [];
    for (let back = count - 1; back >= 0; back--) {
      const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
      days.push({ key: dayKeyOf(day), date: day });
    }
    return days;
  }

  // Finds a feeling that clusters in one group (a time of day, weekday/weekend).
  function findConcentration(core, involved, allProfiled, groups, groupOf) {
    if (involved.length < MIN_ENTRIES_FOR_TREND) { return null; }
    let best = null;
    groups.forEach(function (group) {
      const insideInvolved = involved.filter(function (item) { return groupOf(item) === group.id; }).length;
      const insideAll = allProfiled.filter(function (item) { return groupOf(item) === group.id; }).length;
      const shareInvolved = insideInvolved / involved.length;
      const shareAll = insideAll / allProfiled.length;
      const standsOut = shareInvolved >= TREND_SHARE && shareInvolved >= TREND_LIFT * shareAll;
      if (standsOut && (!best || shareInvolved > best.share)) {
        best = { group: group, count: insideInvolved, share: shareInvolved };
      }
    });
    if (!best) { return null; }
    return core.label + ' shows up mostly ' + best.group.label + ': ' + best.count +
      ' of the ' + involved.length + ' entries that include it.';
  }

  function moodTrend(profiled, days) {
    const lastWeek = {}; const priorWeek = {};
    days.slice(7).forEach(function (day) { lastWeek[day.key] = true; });
    days.slice(0, 7).forEach(function (day) { priorWeek[day.key] = true; });
    function average(group) {
      const values = profiled.filter(function (item) { return group[item.dayKey] && item.valence !== null; })
        .map(function (item) { return item.valence; });
      return values.length >= MIN_ENTRIES_PER_WEEK_FOR_MOOD
        ? values.reduce(function (a, b) { return a + b; }, 0) / values.length
        : null;
    }
    const now = average(lastWeek);
    const before = average(priorWeek);
    if (now === null || before === null || Math.abs(now - before) < MOOD_SHIFT) { return null; }
    return 'Your words this past week have been ' + (now > before ? 'more pleasant' : 'less pleasant') +
      ' than the week before (average ' + now.toFixed(1) + ' vs ' + before.toFixed(1) + ', on a scale from -2 to 2).';
  }

  // entries: the whole log. now: a Date. feelings: parsed catalogue. cores: CORE_FEELINGS.
  function summarize(entries, now, feelings, cores) {
    const feelingsByWord = {};
    feelings.forEach(function (feeling) { feelingsByWord[feeling.word.toLowerCase()] = feeling; });

    const days = lastDays(now, WINDOW_DAYS);
    const dayIndex = {};
    const dayBars = days.map(function (day, index) {
      dayIndex[day.key] = index;
      return { key: day.key, date: day.date, count: 0, byCore: new Array(cores.length).fill(0) };
    });

    const profiled = [];
    entries.forEach(function (entry) {
      const p = parts(entry);
      if (dayIndex[p.dayKey] === undefined) { return; }
      const profile = profileOf(entry, feelingsByWord, cores.length);
      const item = {
        entry: entry, dayKey: p.dayKey, shares: profile.shares, valence: profile.valence,
        timeGroup: timeGroupOf(p.hour), dayGroup: dayGroupOf(p.dayOfWeek),
      };
      profiled.push(item);
      const bar = dayBars[dayIndex[p.dayKey]];
      bar.count += 1;
      item.shares.forEach(function (share, i) { bar.byCore[i] += share; });
    });

    const coreTotals = new Array(cores.length).fill(0);
    profiled.forEach(function (item) { item.shares.forEach(function (share, i) { coreTotals[i] += share; }); });
    const grand = coreTotals.reduce(function (a, b) { return a + b; }, 0);
    const dominant = cores
      .map(function (core, i) { return { core: core, percent: grand ? Math.round(100 * coreTotals[i] / grand) : 0 }; })
      .filter(function (item) { return item.percent > 0; })
      .sort(function (a, b) { return b.percent - a.percent; })
      .slice(0, 3);

    const wordCounts = {};
    profiled.forEach(function (item) {
      item.entry.words.forEach(function (word) { wordCounts[word] = (wordCounts[word] || 0) + 1; });
    });
    const topWords = Object.keys(wordCounts)
      .map(function (word) { return { word: word, count: wordCounts[word] }; })
      .sort(function (a, b) { return b.count - a.count || (a.word < b.word ? -1 : 1); })
      .slice(0, 5);

    const timing = [];
    cores.forEach(function (core, i) {
      const involved = profiled.filter(function (item) { return item.shares[i] >= CORE_INVOLVED_SHARE; });
      const byTime = findConcentration(core, involved, profiled, TIME_GROUPS, function (item) { return item.timeGroup; });
      const byDay = findConcentration(core, involved, profiled, DAY_GROUPS, function (item) { return item.dayGroup; });
      if (byTime) { timing.push(byTime); }
      if (byDay) { timing.push(byDay); }
    });
    const mood = moodTrend(profiled.map(function (item) {
      return { dayKey: item.dayKey, valence: item.valence };
    }), days);
    if (mood) { timing.push(mood); }

    return { days: dayBars, entryCount: profiled.length, dominant: dominant, topWords: topWords, timing: timing };
  }

  return {
    WINDOW_DAYS: WINDOW_DAYS,
    parseLog: parseLog,
    serializeLog: serializeLog,
    mergeEntries: mergeEntries,
    makeEntry: makeEntry,
    summarize: summarize,
  };
})();

if (typeof module !== 'undefined') { module.exports = WayfinderLog; }
