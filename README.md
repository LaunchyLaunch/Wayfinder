# Wayfinder

Find the words for what you feel, especially when it is more than one thing.

Most feeling wheels make you choose a single feeling. Wayfinder lets you pick up to
three at each step, and the next step shows the words nearest that blend. Five steps
take you from broad core feelings to precise words. You can stop at any step.

## This is not therapy

Wayfinder is a tool for personal reflection, or to use alongside therapy with a
professional. It does not diagnose, treat or replace professional care. In the US, if
you are in crisis, call or text 988. This notice is shown on every screen of the page
and must stay there in any copy or fork that keeps the Wayfinder name. It sits as a thin
line under the step, linking to the full wording on the Terms page (`terms.html`).

## Privacy

It runs entirely in the browser, with no server. Nothing is sent anywhere. There are no
accounts, cookies or analytics. The first visit asks you to tick boxes agreeing to the
Terms (18 or older, not therapy, personal reflection only); one note ("agreed to terms
version X") is kept in local storage so it does not ask again. Change `TERMS_VERSION` in
`src/consent.js` whenever `terms.html` changes in a way people must agree to again.
Nothing else is kept unless you choose to keep a log file on
your own device (see "The log" below).

## The log (optional)

"Add to my log" on the result screen writes one line to a small CSV file that you keep:

    when,words
    2026-12-12 14:05,bittersweet; wistful

The "My log" screen reads that file and shows the last two weeks: a stacked bar chart of
your feelings by day, the feelings that were most present, and any timing patterns (a
feeling that clusters at one time of day or on weekdays/weekends, and whether your words
this week were more or less pleasant than last). A pattern is only reported with at least
four entries for that feeling, and always as a pattern in your own entries, not a verdict.

A web page cannot silently edit a file, so it works two ways:
- Chrome / Edge on desktop: link the file once and every new entry is written into it.
- Anywhere else (iPhone, Android, Safari, Firefox): open the file, add entries, then
  "Save log file" hands back an updated copy to replace the old one.

## How it works

- `data/feelings.js`: the core feelings and the word catalogue. Each word has a depth
  (2 broad ... 5 precise), a valence and arousal rating, and a 0-3 weight for each core
  feeling it belongs to.
- `src/blend.js`: averages what you picked into one blend and ranks the words of the
  next layer by how close they are to it. Part of your earlier path carries forward so
  deep layers stay on your branch.
- `src/app.js`: draws the steps.
- `test/blend.test.js`: run `node test/blend.test.js`.

Open `index.html` in a browser, or serve the folder from any static host (GitHub
Pages, Cloudflare Pages). There is no build step.

## What the research does and does not say

Putting a feeling into words (affect labeling) reduces emotional reactivity in
lab studies, and people who tell their feelings apart finely (emotional granularity)
tend to regulate them better, though much of that evidence is correlational. No
controlled trial shows that this tool itself improves outcomes, and the grouping of
feelings into categories is one useful arrangement, not the true structure of emotion.

## Contributing words

Add a row to `data/feelings.js` and run the test. Words were written fresh for this
project; please do not copy the wording or layout of published wheels.

## Word meanings

Press and hold any word (on a keyboard: focus it and press `?`) to open a card with the
real dictionary definition, a short "how it feels" line, and a link to the source page.
Everything is bundled with the page, so looking a word up sends nothing anywhere.

- `data/definitions.js`: definitions from Wiktionary, each with its page link (606 of 616
  entries: 608 words plus the 8 core feelings). A few phrases and words have no usable Wiktionary entry; their card shows only the
  "how it feels" line. For past forms like "judged" the definition comes from the base word
  ("judge") and the link goes to that page.
- `data/feels.js`: the "how it feels" lines, written for this project.

## Credits

Wayfinder was designed and built by Launch Machine, LLC together with Claude, an AI model made
by Anthropic, which helped write the code, the word catalogue, the "how it feels" lines and
these docs. Definitions come from Wiktionary and its contributors.

## License

- Code: GNU AGPL-3.0-or-later (`LICENSE`), copyright (c) 2026 Launch Machine, LLC. If you run a
  modified version as a web service, the AGPL requires you to offer your users its source code.
- Word catalogue (`data/feelings.js`), "how it feels" lines (`data/feels.js`) and written
  text: CC BY 4.0 (`LICENSE-CONTENT`).
- Definitions (`data/definitions.js`): from [Wiktionary](https://en.wiktionary.org),
  CC BY-SA 4.0. That one file is ShareAlike; keep its license and the source link on each
  entry if you reuse it.
