# Tutorial videos

The how-to videos are recordings of the real app, not mock-ups. Playwright drives the built app the way a
person would, signed in to a stand-in Supabase server (`e2e/online/mock-supabase.ts`) that holds only demo
data ("Company", "Sample Garage", "Sample Lot"). A narrator voice is laid over the recording, with captions
burned in, a title card at the start (just the title, no line above it) and an end card naming the next video.

## Files

- `studio.ts`: opens a browser tab on bergeronmaps.com with the app behind it, the drawn pointer, and
  `shoot()`, which keeps each step on screen for as long as its narration lasts.
- `v1-sign-in.ts` to `v7-public-or-private.ts`: one video each, written as beats. A beat is what the narrator says
  (`say`), an optional caption when it should read differently (space "1A1" is said "1 A 1"), and what
  happens on screen meanwhile (`do`).
- `e1-join-your-site.ts` to `e4-your-sites-and-language.ts`: the employees course. Employees can only view
  maps, so these teach only what they can do: join a site with its code, find a space, directions, the language
  and their sites. They are recorded signed in as the employee (`as`) on a phone screen (`phone`), and the
  build sets the phone in the middle of a navy 1920x1080 frame.
- `recorder.mjs`: records the page in real time (a screencast) and draws the pointer.
- `videos.ts`: the two courses' videos, in order (`MANAGER_VIDEOS`, `EMPLOYEE_VIDEOS`).
- `record.rec.ts`: the Playwright test that records each video.
- `narration.ts`: writes `out/<id>/lines.json`, the lines to send to the voice service.
- `build.ts`: lays the voice and captions over the recording and adds the title and end cards.
- `make-sketch.py`: draws `assets/sample-lot-sketch.jpg`, the hand sketch traced in video 3.

Everything made goes in `out/`, which git ignores.

## Making the videos

1. Build the app as it is served on bergeronmaps.com/app/, pointed at the stand-in server:

   ```sh
   VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_ANON_KEY=mock-anon-key \
     npx vite build --config scripts/tutorials/vite.config.mjs --outDir scripts/tutorials/out/app --emptyOutDir
   ```

2. Write the narration lines: `npx vite-node scripts/tutorials/narration.ts`.
3. Make the voice for each line and save it as `out/<id>/voice/00.wav`, `01.wav`, and so on. Use a person's
   recorded voice (see "Recording the voice yourself"), or `--silent` below for captions only.
4. Measure each line: `npx vite-node scripts/tutorials/build.ts --durations <id>`. Without this step a
   recording guesses about 2.6 words a second, which is fine for checking a flow.
5. Record: `npx playwright test -c scripts/tutorials -g "<id>" --trace off` (two to four minutes each).
6. Build: `npx vite-node scripts/tutorials/build.ts <id>`. The finished video, its captions (`.vtt`) and a
   thumbnail land in `out/final/`.

Changing what the narrator says means making that line's voice again and repeating steps 4 to 6. Changing
only what happens on screen needs steps 5 and 6.

## Videos with no voice yet

The team records the voice itself (no generated voices). Until a video's voice exists,
`npx vite-node scripts/tutorials/build.ts --silent <id>` gives each line silence long enough to read its
caption (about 2.4 words a second) and writes `durations.json`, so steps 5 and 6 make a captioned video
with no voice. `cue-sheet.ts` then writes the `-silent.mp4` copies that go on the site.

## When the app changes

The videos find buttons by their words, so renaming a button breaks a recording loudly rather than quietly.
Video 3 places points on the sketch through the drawing library's own transform (`pictureToScreen`), so it
follows any change to zoom or layout.

## Putting a video on Bergeron Maps University

The finished videos play on the Training page inside the app (`src/cloud/TrainingPage.tsx`), for signed-in
managers and admins. Copy the three files from `out/final/` into `public/training/`, named by the video's slug
(for example `build-a-lot-in-four-answers.mp4`, `.vtt` and `.png`), and add the video to
`src/model/lessons.json` if it is new (`minutes` must match the file; `src/model/lessons.test.ts` checks it). The
page reads the words to read along from the .vtt, so a re-cut video needs no other change.

## Recording the voice yourself

`npx vite-node scripts/tutorials/cue-sheet.ts [ids]` (all videos, or only the ones named) writes `out/final/recording-script.md`, with each line's start
time, what is on screen then (the beat's `cue`) and its words. It also writes each video without its voice
(`-silent.mp4`), to play while speaking along. It is easier to record each line as its own clip:
save them as `out/<id>/voice/00.wav`, `01.wav` and so on, then run steps 4 to 6 above. The screen is re-timed
to the recorded voice, so the lines don't need to match the old timing.
