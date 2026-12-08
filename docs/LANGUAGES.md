# Languages

The map viewer, public map links and the sign-in page come in the five languages most spoken at
home in the US (Census Bureau, American Community Survey): English, Spanish, Chinese (simplified
characters), Tagalog and Vietnamese, plus Traditional Chinese (for readers from Taiwan and Hong
Kong), French, and the next two most spoken in Florida, where the first customers are: Haitian
Creole and (Brazilian) Portuguese. Many of the people who use the viewer every day (valets,
attendants, security) read another language first.

## How it works

- The globe button in the viewer's top bar (and under the sign-in card, and beside a public site's
  name) is a plain select: phones open their own list. Each language is listed by its own name.
- First visit: the phone's own language, if it is one we have, else English. A Chinese phone set to
  Taiwan, Hong Kong or Macau (or to Traditional script) gets Traditional Chinese; any other Chinese
  phone gets Simplified. A pick is kept on
  the device (`localStorage`, key `bm.language`).
- A link can ask for a language: `…/app/#/view/<site-link>?lang=es` (codes: `en`, `es`, `zh`,
  `zh-Hant`, `tl`, `vi`, `fr`, `ht`, `pt`). Useful for signs printed in
  one language. It isn't saved; the picker is.
- Names typed on the map (map, floor, space numbers, "Entrance", "North stairs") are never
  translated. Only the words around them are. A symbol nobody named ("Elevator", "Restroom") is
  shown in the reader's language, and so is the kind under a name. `src/i18n/symbols/<lang>.ts`
  names every symbol a viewer can see; only the editor's drawing, background, text-label and
  template tools are left out (they never show as places).
- The sign-in email and the access email (sent after Give access) are translated too, from `src/i18n/emails.ts`
  (docs/EMAIL.md). The sign-in email uses the language the person last used, kept in their user metadata;
  the access email uses the language the manager picks.
- The editor, admin pages, billing emails and Bergeron Maps University are English only
  for now. Sign-in errors are translated too: `src/cloud/signInProblem.ts` turns the server's
  English error into a reason, and each language says it (`signInProblem`). Only an error that
  matches no known reason shows the server's English, and only to English readers.

## Code

- `src/i18n/en.ts` holds every sentence, and its type. `es.ts`, `zh.ts`, `zhHant.ts`, `tl.ts`, `vi.ts`, `fr.ts`, `ht.ts`, `pt.ts` must have
  the same keys or TypeScript fails. Sentences with a name or number are functions, so each
  language can order the words and handle plurals its own way.
- `src/i18n/symbols/<lang>.ts`: symbol names, by asset key.
- `src/model/words.ts` is the part map logic uses (space names, route steps, floor list headings).
  `findRoute`, `floorListing`, `searchMap` and `startPlaces` take it, English by default.
- `src/i18n/useLanguage.ts`: the chosen language (`useT()` for the words, `useLanguageInfo()` for
  the locale and `lang` attribute). Translated pages set `lang` on their own root element, not on
  `<html>`, because the rest of the app is English.
- `src/i18n/i18n.test.ts` checks that every language has every sentence, keeps every name and number,
  and follows the copy rules (no em dashes, arrows or middle dots).

## Adding a sentence

Add it to `en.ts`, then to the eight other files. Keep it plain and short: readers may be new to
English and new to apps.

## Review needed

The Spanish, Chinese, Tagalog and Vietnamese text was machine-drafted, then given a second review
pass for grammar, plurals and consistent terms (2026-11-25), and several more audits since.
Traditional Chinese and French were added on 2026-12-02, Haitian Creole and Portuguese the same day. Software can't promise native-level
accuracy, so each language needs a professional native speaker's sign-off before it is promised to
customers. The review sheets (one spreadsheet per language: English beside the translation, with
where each line appears, an OK column, a correction column and a sign-off block) are in the project
files under `translations/`. Copy the reviewer's corrections into the matching file in `src/i18n/`.

Questions from the 2026-12-07 review, for whoever signs off each language:

- Chinese (both): "经理/經理" for "your manager". "主管" may be more natural for a parking
  attendant's supervisor, especially in Taiwan. Traditional uses "下架" for a map taken down.
- Vietnamese: "Dốc" for a ramp in the side view key ("Đường dốc" is longer but clearer), and
  "Khu nhận xe" / "Khu giao xe" for valet pickup and drop-off, which are worded from the
  customer's side (an attendant may read them the other way round).
- Haitian Creole: "Chanm machin" for a mechanical room, since "machin" usually means a car, and
  "tankou B16" for "e.g. B16" in the search box.
- Tagalog: "Maghanap ng parking" (the search box's spoken label) says "parking", while every
  other line says "puwesto".
- Spanish: "Área de entrega de vehículos" names both the valet drop-off area and the area where
  a sold car is handed over ("... a clientes").
- Portuguese: "site" (in "Faça login para abrir seu site") reads as "website"; a reviewer may
  prefer "local" or "unidade".

The search hint ("Find a space, e.g. B16") must fit a 320 px phone in every language;
`e2e/language.mobile.spec.ts` checks it.

Points worth a reviewer's attention:

- Tagalog: "puwesto" for a parking space (some workers may say "slot"), and whether counts take the
  "na" linker ("7 na item").
- Spanish: US Latin American usage ("elevador", "autos", formal "usted").
- Chinese (Simplified): mainland wording ("登录", "链接").
- Chinese (Traditional): Taiwan wording ("登入", "連結", "重新整理", "機車" for motorcycle), which Hong
  Kong readers also read easily. A Hong Kong reviewer may prefer a few local words (for example
  "電單車" for motorcycle, "大堂" for lobby).
- French: North American (Canadian) usage most US French speakers know ("stationnement", "courriel",
  "autobus", "pi" for feet), always "vous", no-break spaces before ":" "?" "!" and inside « ».
- Haitian Creole: the standard spelling taught in Haitian schools, "plas" for a parking space,
  "etaj" for a floor. Machine translation is weaker for Haitian Creole than for the others, so this
  review matters most. Browsers have no Haitian dates, so the app writes the month names itself
  ("2 desanm"). Search also finds places by their French names, which many Haitians read.
- Portuguese: Brazilian usage ("vaga", "andar", "e-mail", "você"). Names from the map follow "até"
  or a colon, because a name's gender (for "no", "do", "ao") isn't known.

## Marketing site

bergeronmaps.com is in the same nine languages, at `/es/`, `/zh/`, `/zh-hant/`, `/tl/`, `/vi/`, `/fr/`,
`/ht/` and `/pt/` (English stays at the root). Home, About, Accessibility and the industry pages are
translated; Get your map and the 404 page stay English for now.

- Picking: a globe and the language name in the header (computer), the first rows of the menu (phone),
  and a list in the footer. An English page offers the visitor's phone or browser language once in a
  bar at the top ("Ver este sitio en español"); it never switches by itself.
- Beside the globe is the text size and contrast menu (Standard, Larger, Largest; Standard or High
  contrast), also under the languages in the phone menu. Its words are in `scripts/site-i18n/display.mjs`
  per language; `site/display.js` applies the saved choice before the page draws (localStorage
  `bm.siteText`, `bm.siteContrast`), and a device set to increase contrast starts in High.
- `scripts/site-i18n.mjs` (run by `npm run build:site`) reads every English page, cuts it into units
  (`scripts/site-i18n/units.mjs`), and writes the translated copy into `site/<folder>/`. Those folders
  are generated and not in git. Each page gets `hreflang` links and the sitemap lists every language.
- Words live in `site/i18n/<code>.json`, keyed by an id made from the English text. `site/i18n/en.json`
  is generated: when English text changes, its id changes and the build warns that the unit is
  untranslated. `src/siteI18n.test.ts` fails if any language is missing a unit or has a stale one.
- Words that site scripts write (search results, form messages) are written as `tr('English text')`
  and land in `<folder>/strings.js`.
- `translate="no"` keeps a part English (the editor demo, which is English in the app too);
  `translate="yes"` inside it turns translation back on.
- The same native-speaker review applies: the site wording is machine-drafted.
