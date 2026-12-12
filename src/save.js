// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Wayfinder saving: turns a result into a text file or a picture and hands it to
// the person. A web page cannot write to a chosen folder, so we use the two ways
// that work on every OS:
//   1. The share sheet (phones and some desktops) when the browser can share files:
//      lets them pick "Save to Files", "Photos", a messaging app, etc.
//   2. A normal download (desktop, Android, and iPhone via the Files app) otherwise.
// Everything is built in the browser. Nothing is uploaded.

const WayfinderSave = (function () {
  const NOT_THERAPY_LINES = [
    'Wayfinder is not therapy. It is a tool for personal reflection,',
    'or to use alongside therapy with a professional.',
  ];

  // Picture layout. Every size is a share of the picture width, never pixels,
  // so the drawing scales if the size is ever changed (UI-scales-with-screen rule).
  const PICTURE_WIDTH = 1080;
  const PICTURE_HEIGHT = 1350;
  const MARGIN = 0.08;           // share of width
  const TITLE_SIZE = 0.07;
  const SUBTITLE_SIZE = 0.035;
  const WORD_SIZE = 0.085;
  const NOTE_SIZE = 0.028;
  const STRIPE_WIDTH = 0.02;
  const ROW_GAP = 0.05;
  const PAPER = '#fbf9f4';
  const INK = '#1f2430';
  const INK_SOFT = '#4a5163';

  function todayStamp() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
  }

  // --- Text file -----------------------------------------------------------

  // result: { words: [{ label, colors }], path: [string] }
  function buildText(result) {
    const lines = [
      'Wayfinder: my words (' + todayStamp() + ')',
      '',
      'Right now I may be feeling: ' + result.words.map(function (w) { return w.label; }).join(', '),
    ];
    if (result.path.length > 0) {
      lines.push('How I got there: ' + result.path.join('  >  '));
    }
    lines.push('', NOT_THERAPY_LINES.join(' '));
    return lines.join('\n') + '\n';
  }

  // --- Picture -------------------------------------------------------------

  // Colors run top to bottom so a blend of cores is visible in a narrow stripe.
  function makeColorFill(context, colors, top, height) {
    if (colors.length < 2) { return colors[0] || INK_SOFT; }
    const gradient = context.createLinearGradient(0, top, 0, top + height);
    colors.forEach(function (color, i) { gradient.addColorStop(i / (colors.length - 1), color); });
    return gradient;
  }

  // Shrinks the text until it fits the available width (long words like "flabbergasted").
  function fitFont(context, text, startSize, maxWidth) {
    let size = startSize;
    context.font = '600 ' + size + 'px system-ui, sans-serif';
    while (context.measureText(text).width > maxWidth && size > startSize * 0.5) {
      size -= 2;
      context.font = '600 ' + size + 'px system-ui, sans-serif';
    }
    return size;
  }

  function buildPictureCanvas(result) {
    const canvas = document.createElement('canvas');
    canvas.width = PICTURE_WIDTH;
    canvas.height = PICTURE_HEIGHT;
    const w = PICTURE_WIDTH;
    const context = canvas.getContext('2d');
    context.fillStyle = PAPER;
    context.fillRect(0, 0, w, PICTURE_HEIGHT);
    context.textBaseline = 'alphabetic';

    const left = w * MARGIN;
    const contentWidth = w * (1 - 2 * MARGIN);
    let y = w * 0.16;

    context.fillStyle = INK;
    context.font = '700 ' + w * TITLE_SIZE + 'px system-ui, sans-serif';
    context.fillText('Wayfinder', left, y);

    y += w * 0.07;
    context.fillStyle = INK_SOFT;
    context.font = '400 ' + w * SUBTITLE_SIZE + 'px system-ui, sans-serif';
    context.fillText('Right now I may be feeling   (' + todayStamp() + ')', left, y);

    y += w * 0.1;
    result.words.forEach(function (word) {
      const rowHeight = w * WORD_SIZE * 1.1;
      const stripeTop = y - rowHeight * 0.8;
      context.fillStyle = makeColorFill(context, word.colors, stripeTop, rowHeight);
      context.fillRect(left, stripeTop, w * STRIPE_WIDTH, rowHeight);
      const textLeft = left + w * STRIPE_WIDTH * 2;
      const size = fitFont(context, word.label, w * WORD_SIZE, contentWidth - w * STRIPE_WIDTH * 2);
      context.fillStyle = INK;
      context.font = '600 ' + size + 'px system-ui, sans-serif';
      context.fillText(word.label, textLeft, y);
      y += rowHeight + w * ROW_GAP;
    });

    // The not-therapy note is part of every saved picture.
    context.fillStyle = INK_SOFT;
    context.font = '400 ' + w * NOTE_SIZE + 'px system-ui, sans-serif';
    let noteY = PICTURE_HEIGHT - w * 0.1;
    NOT_THERAPY_LINES.forEach(function (line) {
      context.fillText(line, left, noteY);
      noteY += w * NOTE_SIZE * 1.5;
    });
    return canvas;
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('no image')); }, 'image/png');
    });
  }

  // --- Handing the file over ----------------------------------------------

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Give the browser a moment to start the download before freeing the file.
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  // A phone or tablet has a finger as its main pointer. There the share sheet is the natural way
  // to save (Files, Photos, Messages). A desktop also offers a share sheet (Windows, Mac) but
  // people there expect the normal Save dialog, so it is not used.
  function isTouchFirstDevice() {
    return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  }

  // Desktop Chrome / Edge: the normal Save dialog, so the person chooses the folder.
  async function saveWithDialog(blob, filename, mimeType) {
    const extension = filename.slice(filename.lastIndexOf('.'));
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: 'Wayfinder file', accept: { [mimeType]: [extension] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  // Returns 'shared', 'saved' (chosen in the Save dialog), 'downloaded' or 'cancelled'.
  async function deliver(blob, filename, mimeType) {
    const file = new File([blob], filename, { type: mimeType });
    if (!isTouchFirstDevice() && typeof window.showSaveFilePicker === 'function') {
      try {
        await saveWithDialog(blob, filename, mimeType);
        return 'saved';
      } catch (error) {
        if (error.name === 'AbortError') { return 'cancelled'; }
        // Any other failure (for example a blocked folder): fall through to a plain download.
      }
    }
    if (isTouchFirstDevice() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Wayfinder' });
        return 'shared';
      } catch (error) {
        if (error.name === 'AbortError') { return 'cancelled'; }
        // Any other share failure: fall through to a plain download.
      }
    }
    download(blob, filename);
    return 'downloaded';
  }

  function saveText(result) {
    const blob = new Blob([buildText(result)], { type: 'text/plain' });
    return deliver(blob, 'wayfinder-' + todayStamp() + '.txt', 'text/plain');
  }

  async function savePicture(result) {
    const blob = await canvasToBlob(buildPictureCanvas(result));
    return deliver(blob, 'wayfinder-' + todayStamp() + '.png', 'image/png');
  }

  return {
    buildText: buildText,
    buildPictureCanvas: buildPictureCanvas, // exposed so the picture can be checked by eye
    saveText: saveText,
    savePicture: savePicture,
    deliver: deliver, // also used to hand back the log file
  };
})();

if (typeof module !== 'undefined') { module.exports = WayfinderSave; }
