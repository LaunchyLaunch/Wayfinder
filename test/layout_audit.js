// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Layout audit, run inside a page served by the project's own server (same origin as /index.html).
// For each phone/tablet/desktop width and for normal and doubled text it opens every screen in an
// iframe and reports: sideways scrolling, elements outside the frame, buttons that overlap,
// tap targets under 44 css px, and chip text that is cut off.
(async function () {
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const WIDTHS = [320, 360, 390, 768, 1280];
  const SCALES = ['100%', '200%'];
  const issues = [];
  const checked = [];

  function frameFor(width, page) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;left:0;top:0;border:0;height:900px;width:' + width + 'px;background:#fff;z-index:1';
    frame.src = page;
    document.body.appendChild(frame);
    return new Promise(function (resolve) { frame.addEventListener('load', function () { resolve(frame); }); });
  }

  function audit(frame, label) {
    const win = frame.contentWindow; const doc = frame.contentDocument; const root = doc.documentElement;
    checked.push(label);
    if (root.scrollWidth > root.clientWidth + 1) { issues.push(label + ': sideways scroll (' + root.scrollWidth + ' > ' + root.clientWidth + ')'); }
    const visible = function (el) { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    doc.body.querySelectorAll('*').forEach(function (el) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') { return; }
      if (el.closest('[hidden]')) { return; }
      if (!visible(el)) { return; }
      const r = el.getBoundingClientRect();
      if (r.right > win.innerWidth + 1 || r.left < -1) { issues.push(label + ': outside the frame: ' + el.tagName.toLowerCase() + '.' + el.className + ' (' + Math.round(r.left) + '..' + Math.round(r.right) + ')'); }
    });
    const buttons = Array.from(doc.querySelectorAll('button')).filter(visible);
    buttons.forEach(function (b, i) {
      const r = b.getBoundingClientRect();
      if (label.indexOf('@100%') !== -1 && r.height < 43.5) { issues.push(label + ': small tap target: "' + b.textContent.slice(0, 30) + '" ' + Math.round(r.height) + 'px'); }
      buttons.slice(i + 1).forEach(function (o) {
        const q = o.getBoundingClientRect();
        const overlap = Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2;
        // A popup is meant to sit on top of the page, so buttons under it do not count.
        const popup = b.closest('.definition-card') || o.closest('.definition-card');
        if (overlap && !popup && !b.contains(o) && !o.contains(b)) { issues.push(label + ': buttons overlap: "' + b.textContent.slice(0, 20) + '" / "' + o.textContent.slice(0, 20) + '"'); }
      });
    });
    doc.querySelectorAll('.chip').forEach(function (chip) {
      if (visible(chip) && chip.scrollWidth > chip.clientWidth + 1) { issues.push(label + ': chip text cut off: ' + chip.textContent.slice(0, 30)); }
    });
  }

  for (const width of WIDTHS) {
    for (const scale of SCALES) {
      const tag = width + 'px@' + scale;
      const frame = await frameFor(width, '/index.html');
      const doc = frame.contentDocument; doc.documentElement.style.fontSize = scale; await sleep(150);
      const st = doc.querySelector('#stage');
      const btn = function (t) { return Array.from(st.querySelectorAll('button')).find(function (b) { return b.textContent.startsWith(t); }); };
      const chips = function () { return Array.from(st.querySelectorAll('.chip')); };
      audit(frame, tag + ' step1');
      chips()[0].click(); chips()[3].click(); chips()[4].click(); chips()[5].click(); // fourth pick shows the limit hint
      audit(frame, tag + ' step1-limit');
      chips()[5].click(); btn('Continue').click(); await sleep(60); audit(frame, tag + ' step2');
      chips()[0].click(); chips()[1].click(); btn('Continue').click(); await sleep(60); audit(frame, tag + ' step3');
      chips()[0].click(); btn('Continue').click(); chips()[0].click(); btn('Continue').click(); await sleep(60); audit(frame, tag + ' step5');
      chips()[0].click(); btn('See my words').click(); await sleep(60); audit(frame, tag + ' result');
      // The page's modules are top-level consts (not window properties), so reach them through eval.
      frame.contentWindow.eval("WayfinderDefinitions.show('pleasantly surprised')"); await sleep(60); audit(frame, tag + ' phrase-card');
      const card = doc.querySelector('.definition-card'); const cr = card.getBoundingClientRect();
      if (cr.height > frame.contentWindow.innerHeight * 0.72) { issues.push(tag + ' phrase-card: taller than 70% of the screen'); }
      card.querySelector('button').click();
      doc.getElementById('log-toggle').click(); await sleep(60); audit(frame, tag + ' log-empty');
      doc.getElementById('log-toggle').click(); await sleep(30);
      frame.remove();
      const pframe = await frameFor(width, '/privacy.html'); pframe.contentDocument.documentElement.style.fontSize = scale; await sleep(100);
      audit(pframe, tag + ' privacy'); pframe.remove();
    }
  }
  // Group repeats (the same problem on several screens) so a long list stays readable.
  const groups = {};
  issues.forEach(function (text) {
    const key = text.replace(/^\S+ \S+: /, '');
    (groups[key] = groups[key] || []).push(text.split(':')[0]);
  });
  return JSON.stringify({ screensChecked: checked.length, issueCount: issues.length, groups: Object.keys(groups).slice(0, 25).map(function (k) { return k + '  <= ' + groups[k].length + 'x, e.g. ' + groups[k][0]; }) });
})();
