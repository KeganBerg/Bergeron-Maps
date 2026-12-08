# Reading a sketch photo into a map

New map has a third way to start, "From a photo of your sketch". The manager takes a photo of each page of
their paper sketch, the app has it read, and they get a draft map made from the app's own pieces (numbered
rows of spaces, drive lanes, ramps, stairs, elevators and so on) with the photo faded underneath. Before the
map is made, they check every row's count and can change it or remove the row. Anything the reader wasn't
sure about is listed under "Check these".

## How it works

1. `src/cloud/sketchApi.ts` shrinks the photo on the device to a JPEG about 1,568 px on its long side and
   posts it to `/api/sketch`.
2. `worker/sketch.js` checks the person is signed in and is an account lead, a manager or a Bergeron Maps
   admin, counts the photo toward the daily limits, and sends it to Claude (Claude Opus 5.5) with a fixed set
   of instructions. Claude answers in a fixed shape (structured outputs, `SKETCH_SCHEMA`): for each floor on
   the page, the rows of spaces with their counts and where they are, the lanes, the features, and notes on
   anything it couldn't read. Nothing is stored by the Worker.
3. `src/model/sketchReading.ts` checks that answer: numbers are clamped, lists capped, and anything
   malformed is dropped.
4. `src/model/sketchLayout.ts` builds the map. Sketches are never to scale, so the scale comes from the
   counts: a row the sketch says holds 23 spaces is drawn 23 spaces long, and each floor takes the middle
   value of its rows. Accessible spaces go at the start of a row, EV and compact spaces at its end. The photo
   is laid under each floor at the same scale, on the Background image layer, where it can be hidden or
   removed.
5. `src/home/SketchPhotoMode.tsx` shows the draft beside the list of rows to check.

If the Worker isn't set up (no key), `GET /api/sketch` answers `{ on: false }` and the option goes back to
"Draw over a photo", which lays the photo under a blank map. That path costs nothing and fixes scale the
same way, from the counts: when a row is drawn along the photo with the row tool and its real count is
typed, the row dialog offers "Resize the sketch photo so this row fits" (on by default). The photo is scaled
about the row's start so the drawn line becomes that row's real length (`src/model/photoFit.ts`), in the
same undo step as the row. Every later row drawn on that photo then guesses its count right.

## How well it reads (test, 2026-12-02)

Three real phone photos of a five-floor garage sketched in pencil: 22 of 27 rows found, each row's line on
the drawn row, and most written counts exactly right (one floor read as 109 spaces against 110). It missed
one row on the busiest page and one island count, and it listed both as things to check. Messy pages need
the check step; that is why the map is never made without it.

Best results: photo from straight above, whole page in frame, good light, and the number of spaces written
next to each row.

## Taking the photo in the app

On phones and tablets the screen offers "Take a photo of your sketch" (`src/home/SketchCamera.tsx`). It opens
the back camera full screen with a page-shaped frame, and shows one plain hint at a time until the shot is
right: hold the phone flat, find more light, move closer so the page fills the frame, hold still. The frame
and the shutter turn green when it looks good. The checks (`src/model/sketchFrame.ts`) run on the device a
few times a second on a small grey copy of the picture, so they cost nothing. Tilt comes from the phone's
motion sensor when it shares it (iPhones ask first). The photo is cropped to the frame, plus a small margin,
before it is read. "Choose from your photos" stays for a photo already taken.

## Cost and limits

About 10 cents a photo (about $0.31 for the three test photos). To keep a script or a stuck button from
running up a bill:

- Only signed-in account leads, managers and admins can use it; employees and visitors can't.
- 25 photos a person a day and 200 for everyone together (`SKETCH_DAILY_LIMIT`), counted in the database
  with the same daily counter the website forms use (`take_form_send`), plus the per-minute limit on every
  API route. If the counter can't be reached, the photo is refused rather than read.
- Set a monthly spend limit for the key's workspace in the Claude Console as a last line of defense.

## Setting it up

1. In the Claude Console (console.anthropic.com), add credit and create an API key for the Worker.
2. In Cloudflare: Workers, then bergeron-maps, then Settings, then Variables and Secrets. Add a secret named
   `ANTHROPIC_API_KEY` with the key. The Worker also needs `SUPABASE_SERVICE_ROLE_KEY` (already set for
   Stripe).
3. Set a monthly spend limit in the Claude Console.

The option appears in New map as soon as the secret is saved; no code change is needed.

## Privacy

The photo goes to Anthropic's API to be read and is not kept by Bergeron Maps' Worker. The map keeps the
photo as its background picture, stored like any other map picture (Supabase Storage). Anthropic does not
train on API data by default.
