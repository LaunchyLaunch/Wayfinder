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

  function pickFileWithInput() {
    return new Promise(function (resolve, reject) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,.txt,text/csv,text/plain';
      input.addEventListener('change', function () {
        if (input.files.length === 0) { resolve(null); return; }
        input.files[0].text().then(resolve, reject);
      });
      input.click();
    });
  }

  // Reads a log the person already has and merges it with anything added this visit.
  async function openLog() {
    let text;
    if (canLinkFile) {
      const picked = await window.showOpenFilePicker({ types: FILE_TYPES });
      const handle = picked[0];
      text = await (await handle.getFile()).text();
      linkedHandle = handle;
    } else {
      text = await pickFileWithInput();
      if (text === null) { return { cancelled: true }; }
    }
    mergeIn(WayfinderLog.parseLog(text));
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
