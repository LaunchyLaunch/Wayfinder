// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Where the log lives while the page is open, and how it reaches the person's device.
//
// The log is a file the PERSON keeps. Wayfinder has no server and sends nothing
// anywhere. Two ways to keep it in step with that file:
//   - Chrome / Edge on desktop: "link" the file once; every new entry is written
//     straight into it (File System Access API).
//   - Everywhere else (iPhone, Android, Safari, Firefox): open the file, entries are
//     merged in memory, then "Save log file" hands back an updated copy to replace
//     the old one (share sheet or download).

const WayfinderLogStore = (function () {
  const FILE_NAME = 'wayfinder-log.csv';
  const FILE_TYPES = [{ description: 'Wayfinder log (CSV)', accept: { 'text/csv': ['.csv'], 'text/plain': ['.txt'] } }];

  let entries = [];
  let linkedHandle = null;     // set only where the browser lets us write to the file
  let unsavedChanges = false;

  const canLinkFile = typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';

  function mergeIn(newEntries) {
    entries = WayfinderLog.mergeEntries(entries, newEntries);
  }

  async function writeLinkedFile() {
    const writable = await linkedHandle.createWritable();
    await writable.write(WayfinderLog.serializeLog(entries));
    await writable.close();
    unsavedChanges = false;
  }

  // Adds one entry. If a file is linked it is saved at once; otherwise the entry
  // waits in memory until "Save log file".
  async function addEntry(words) {
    mergeIn([WayfinderLog.makeEntry(new Date(), words)]);
    unsavedChanges = true;
    if (linkedHandle) { await writeLinkedFile(); }
    return { saved: !unsavedChanges };
  }

  // Opens the device's file picker (iPhone, Android, Safari, Firefox).
  // Two things here exist because of real phone behavior:
  //  - No "accept" filter. Android labels a saved .csv with a type ("text/comma-separated-values")
  //    that a "text/csv" filter does not match, so the picker greys the file out and tapping it does
  //    nothing. The file is checked after it is read instead (see checkLooksLikeLog).
  //  - The input is attached to the page while the picker is open. A loose input can be thrown away by
  //    the browser before the person picks, and then the pick is never reported.
  function pickFileWithInput() {
    return new Promise(function (resolve, reject) {
      const input = document.createElement('input');
      input.type = 'file';
      input.hidden = true;
      function finish() { input.remove(); }
      input.addEventListener('change', function () {
        const file = input.files.length > 0 ? input.files[0] : null;
        finish();
        if (file === null) { resolve(null); return; }
        file.text().then(resolve, reject);
      });
      input.addEventListener('cancel', function () { finish(); resolve(null); });
      document.body.appendChild(input);
      input.click();
    });
  }

  // A file can now be anything, so say so plainly if it is not a Wayfinder log. An empty file is fine
  // (a new log); a file with content but not one entry is not.
  function checkLooksLikeLog(text, parsedEntries) {
    if (parsedEntries.length === 0 && text.replace(/\s/g, '') !== '' && !/^\s*when\s*,\s*words\s*$/i.test(text.trim())) {
      throw new Error('that file is not a Wayfinder log (it should start with "when,words")');
    }
  }

  // Reads a log the person already has and merges it with anything added this visit.
  async function openLog() {
    let text;
    let pickedHandle = null;
    if (canLinkFile) {
      const picked = await window.showOpenFilePicker({ types: FILE_TYPES });
      pickedHandle = picked[0];
      text = await (await pickedHandle.getFile()).text();
    } else {
      text = await pickFileWithInput();
      if (text === null) { return { cancelled: true }; }
    }
    const parsed = WayfinderLog.parseLog(text);
    checkLooksLikeLog(text, parsed);
    // Link the file only after it passed the check, so a wrong file can never be written over later.
    if (pickedHandle) { linkedHandle = pickedHandle; }
    mergeIn(parsed);
    // If this visit already had entries the file lacks, write the merged copy back.
    if (linkedHandle && unsavedChanges) { await writeLinkedFile(); }
    return { cancelled: false };
  }

  // Desktop Chrome / Edge only: choose where a new log file lives.
  async function createLog() {
    linkedHandle = await window.showSaveFilePicker({ suggestedName: FILE_NAME, types: FILE_TYPES });
    unsavedChanges = true;
    await writeLinkedFile();
  }

  // Hands back an updated copy (share sheet or download). Used where no file is linked.
  async function saveCopy() {
    const blob = new Blob([WayfinderLog.serializeLog(entries)], { type: 'text/csv' });
    const outcome = await WayfinderSave.deliver(blob, FILE_NAME, 'text/csv');
    if (outcome !== 'cancelled') { unsavedChanges = false; }
    return outcome;
  }

  // Warn before closing the tab if new entries would be lost.
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', function (event) {
      if (unsavedChanges && !linkedHandle) { event.preventDefault(); event.returnValue = ''; }
    });
  }

  return {
    canLinkFile: canLinkFile,
    getEntries: function () { return entries; },
    isLinked: function () { return linkedHandle !== null; },
    linkedName: function () { return linkedHandle ? linkedHandle.name : ''; },
    hasUnsavedChanges: function () { return unsavedChanges; },
    addEntry: addEntry,
    openLog: openLog,
    createLog: createLog,
    saveCopy: saveCopy,
  };
})();
