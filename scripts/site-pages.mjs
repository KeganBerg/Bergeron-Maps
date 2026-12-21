// Builds the shared header and footer of bergeronmaps.com and the industry pages.
//  - site/index.html: the header and footer between <!--NAV-->…<!--/NAV--> and <!--FOOT-->…<!--/FOOT--> are rewritten.
//  - site/industries/<slug>/index.html: one page per industry, written from INDUSTRIES below.
//  - site/404.html: the shared header between <!--NAV-->…<!--/NAV-->.
// Runs in `npm run build:site`. Clips and stills come from the real app (scripts/industry-shots/clips.mjs).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { picker } from './site-i18n/languages.mjs';

const SITE = 'https://bergeronmaps.com/';
const home = readFileSync('site/index.html', 'utf8');
// The BM mark (with the <symbol> the product demo reuses) is kept from the current header.
// The wordmark beside it hides below 480px, so the divider does too.
const MARK = home.match(/<svg class="h-\[18px\][\s\S]*?<\/svg>/)[0].replace(/max-\[359px\]/g, 'max-[479px]');

// The footer shows the same mark and wordmark as the header, at every width.
const FOOT_MARK = MARK.replace(/ max-\[479px\]:[^\s"]+/g, '');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const INDUSTRIES = [
  {
    slug: 'schools',
    name: 'Schools',
    short: 'Schools',
    scene: 'school',
    seo: {
      title: 'School Campus Map Software | Bergeron Maps',
      description:
        'Interactive campus maps for schools. Every building, room and parking lot, searchable from any phone with nothing to install and kept current by your staff.',
    },
    pitch: 'Campus safety, parking organization and facility visibility.',
    title: 'A campus everyone can find their way around.',
    intro:
      'New students, substitute teachers and parents at pickup all need to find something on campus. Give them one clear map of every building, office and lot, kept current by your own staff.',
    sample: {
      project: 'Sample High School',
      sheet: 'Campus',
      count: 'Visitor, faculty and student parking',
      find: 'F10',
    },
    why: 'What it changes on campus',
    whySub:
      'Fewer lost visitors at the front office, fewer cars in the wrong lot, and a map you can actually keep up to date.',
    points: [
      [
        'Parking that sorts itself out',
        'Student, faculty, staff and visitor lots each get their own section and numbered spaces. Reserved and accessible spaces are marked, so everyone can see which spot is which.',
      ],
      [
        'Every door has a name',
        "Building A, the nurse's office, room 214, the gym lobby. Label them once and nobody has to guess which entrance is which.",
      ],
      [
        'Directions for visitors',
        'A parent or a sub can search for a room and see where it is on their phone. There is no app to download.',
      ],
      [
        'One map for the whole school',
        'When the front office, custodians and coaches point at the same drawing, announcements and work orders get a lot less confusing.',
      ],
      [
        'Room for more campuses',
        'Running a district? Each campus is its own site, and buildings open up to show their floor plans.',
      ],
      [
        'Changes take minutes',
        'Moved the bus line or closed a lot for construction? Edit the map, publish it, and the old version is gone.',
      ],
    ],
    note: 'Bergeron Maps is a facility map. It shows where things are; it is not an emergency notification or security system.',
    incTitle: 'What your campus gets',
    included: [
      ['Search by room or building', 'Type "library" or "room 214" and the map jumps there.'],
      ['Numbered parking', 'Draw a row of spaces and the numbers fill in.'],
      ['Floor plans inside buildings', 'Tap a building to open its classrooms and offices.'],
      ['Always the current map', 'Students, staff and administrators always see the latest published map.'],
      ['Access by role', 'Administrators make changes. Everyone else can look but not edit.'],
    ],
    cta: 'Short how-to videos walk you through building your first map, and our team is here to help.',
  },
  {
    slug: 'dealerships',
    name: 'Dealerships',
    short: 'Dealerships',
    scene: 'dealership',
    seo: {
      title: 'Dealership Lot Map Software | Bergeron Maps',
      description:
        'A searchable dealership lot map. Find any spot like U19 from a phone, train porters faster and get customers to their keys sooner.',
    },
    pitch: 'Faster customer-to-key times, less training and more profit.',
    title: 'Get the customer to the keys faster.',
    intro:
      "Every minute a porter spends walking rows is a minute your customer waits in the showroom, and you're paying for both. A searchable lot map gives that time back.",
    sample: {
      project: 'Sample Dealership',
      sheet: 'Main lot',
      count: 'New, used, service, customer, overflow',
      find: 'U19',
    },
    why: 'Where the time comes back',
    whySub: 'Most dealerships don\'t have a lot problem. They have a "where did that car go" problem.',
    points: [
      [
        'Faster customer-to-key',
        'A salesperson types the spot, say U19, and walks straight to it instead of circling the used lot.',
      ],
      [
        'New hires get up to speed',
        'Porters and lot attendants learn the layout from the map on day one, not from three weeks of following someone around.',
      ],
      [
        'Zones that move with inventory',
        'A truckload arrives, overflow fills up, a sale takes over the front row. Your lot manager redraws the zones and publishes.',
      ],
      [
        'A place for everything',
        "New, used, service, customer and overflow parking each get their own section, so a trade-in doesn't end up in a customer space.",
      ],
      [
        'Fewer radio calls',
        'Less "anyone seen the white Tahoe?" on the radio, and fewer trips back to the key box to ask around.',
      ],
      [
        'Better days for sales and service',
        'Advisors and salespeople spend their time with customers, and customers spend less of theirs waiting at the desk.',
      ],
    ],
    calc: {
      title: 'A few minutes per vehicle adds up',
      lead: 'Shave a few minutes off every vehicle pull and it turns into real labor hours by the end of the month. Try it with your own numbers.',
      unit: 'vehicle lookups',
      perDay: 60,
      minutes: 3,
      wage: 18,
    },
    incTitle: 'What your lot gets',
    included: [
      ['Search by spot', 'Type a space like U19 and the map highlights it.'],
      ['Automatic numbering', 'Lay out a row and every space is numbered for you.'],
      ['Lot and showroom together', 'The service drive and the inside of the showroom live on the same map.'],
      ['One version for everyone', 'Sales, service and lot staff always see the latest published map.'],
      ['Managers edit, staff look up', 'Only the people you choose can move zones around.'],
    ],
    cta: 'Short how-to videos walk you through building your first map, and our team is here to help.',
  },
  {
    slug: 'valet',
    name: 'Valet',
    short: 'Valet',
    scene: 'valet',
    seo: {
      title: 'Valet Parking Map Software | Bergeron Maps',
      description:
        'Garage and lot maps valet attendants search from their phone. Find any space, get walking directions, and let site managers update the map in minutes.',
    },
    pitch: 'Fewer labor hours, faster training and maps your managers keep current.',
    title: 'Every valet knows the site from the first shift.',
    intro:
      'New attendants usually learn a garage by shadowing someone for a few shifts. With a clear map on their phone they can start parking cars sooner, and your site manager can change it whenever the layout does.',
    sample: { project: 'Sample Garage', sheet: 'Floor 1 to Floor 3', count: '216 spaces on 3 floors', find: '3C9' },
    why: 'Why valet teams use it',
    whySub: 'Less time explaining the garage, fewer cars in the wrong spot, and more time running keys.',
    points: [
      [
        'Shorter training',
        'A new attendant can study the map before their first shift and pull it up on their phone during it.',
      ],
      [
        'Find any space fast',
        'Type 3C9 and the map opens on Floor 3, with walking directions from the entrance, the stairs or the elevator.',
      ],
      [
        'Fewer wrong-level parks',
        'Each level has its own color and every row is labeled, so 2B and 3B stop getting mixed up.',
      ],
      [
        'Your manager edits it',
        "A layout change doesn't mean starting over. The site manager moves a row or renames a section in a few minutes.",
      ],
      [
        'The whole crew sees it',
        'Changes stay in draft until they hit publish. After that, every attendant on the site has the new map.',
      ],
      ['Event nights', 'Block off a section for a concert or a wedding, then put it back the next morning.'],
      [
        'Same standard at every site',
        'Ten locations can share the same symbols and numbering, so people can cover a shift somewhere else.',
      ],
      [
        'Less wasted labor',
        'Less time explaining the layout, less time looking for cars, and fewer moves to fix a bad park.',
      ],
    ],
    roles: [
      ['Regional managers', 'See and edit every site in the company.'],
      ['Site managers', 'Edit and publish maps for their own sites only.'],
      [
        'Valets and attendants',
        'View the published map for the site they work at. They join with a six-character site code.',
      ],
      ['Easy to build', 'Short how-to videos walk you through building the map.'],
    ],
    calc: {
      title: 'Minutes per retrieval become hours every month',
      lead: "Retrievals are where the minutes pile up. Plug in your site's numbers to see what a couple of minutes each is worth.",
      unit: 'retrievals',
      perDay: 150,
      minutes: 2,
      wage: 16,
    },
    incTitle: 'What your sites get',
    included: [
      ['Search by space', 'Attendants type a space number and go.'],
      ['Walking directions', 'Step by step from the entrance, stairs or elevator.'],
      ['Color-coded levels', 'Every floor of the garage gets its own color.'],
      ['Current for the crew', 'Attendants and site managers always see the latest published map.'],
      ['Site codes', 'Attendants join with a six-character code and only see their site.'],
    ],
    cta: 'Short how-to videos walk you through building your first map, and our team is here to help.',
  },
  {
    slug: 'warehouses',
    name: 'Warehouses',
    short: 'Warehouses',
    scene: 'warehouse',
    seo: {
      title: 'Warehouse Location Map Software | Bergeron Maps',
      description:
        'Searchable warehouse maps for every rack, aisle, bay and dock. Pickers find a location like C-07 from a phone, and leads update the layout the same day.',
    },
    pitch: 'Faster location identification, less training and smoother operations.',
    title: 'Every rack, aisle and dock, on one map.',
    intro:
      "Pickers shouldn't have to memorize the building. Put every rack, aisle, dock and staging lane on one map they can search, and keep it current as the layout shifts.",
    sample: {
      project: 'Sample Distribution Center',
      sheet: 'Main floor',
      count: '6 racks, 96 locations, 8 docks',
      find: 'C-07',
    },
    why: 'What changes on the floor',
    whySub: 'Less walking around looking, quicker onboarding, and fewer picks pulled from the wrong bay.',
    points: [
      ['Locations you can search', 'A picker types C-07 and sees which rack and which aisle it is in.'],
      [
        'Less hunting',
        'Pallet jacks, the returns cage, the charging station. Give it a place on the map and anyone can find it.',
      ],
      [
        'Faster onboarding',
        "Temps and new hires get a map instead of a half-hour walkthrough they'll forget by lunch.",
      ],
      [
        'Clear work areas',
        'Receiving, staging, shipping and storage are drawn out, so pallets land where they belong.',
      ],
      [
        'Re-slotting without the confusion',
        'When racks move or a zone changes, a lead updates the map and publishes it the same day.',
      ],
      [
        'Same naming in every building',
        'Use one location format across all your warehouses so people can cover another site.',
      ],
      ['Leads and the floor in sync', 'When a lead says "aisle 2, rack D", everyone is looking at the same drawing.'],
    ],
    incTitle: 'What your warehouse gets',
    included: [
      ['Search by location', 'Type a bay like C-07 and it lights up.'],
      ['Automatic bay numbering', 'Draw a row of bays and every one is numbered: A-01, A-02 and on.'],
      ['Docks and zones', 'Receiving, shipping and staging, drawn as clear zones.'],
      ['One current map', 'Pickers, receiving and leads always see the latest published map.'],
      ['Leads edit, the floor views', 'Only leads and managers can change the layout.'],
    ],
    cta: 'Short how-to videos walk you through building your first map, and our team is here to help.',
  },
  {
    slug: 'other',
    name: 'Other industries',
    short: 'Other industries',
    scene: 'office',
    seo: {
      title: 'Facility Maps for Hospitals, Hotels and More | Bergeron Maps',
      description:
        'Searchable 2D facility maps for hospitals, hotels, offices, event venues, manufacturing and more. Buildings, floors, rooms and parking on one map.',
    },
    pitch: 'If you manage a physical facility, Bergeron Maps can help.',
    title: 'If you manage a physical facility, we can map it.',
    intro:
      'We started with parking, but the same tools map buildings, floors, rooms and work areas. If your team ever has to ask "where is that?", it can probably help.',
    sample: {
      project: 'Sample Office Building',
      sheet: 'Floor 2',
      count: 'Offices, meeting rooms, shared spaces',
      find: 'Conference room',
    },
    why: 'Built for places like these',
    whySub: "A few examples. If yours isn't on the list, ask us.",
    points: [
      ['Hospitals', 'Departments, patient and visitor parking, and the way from the garage to the right wing.'],
      ['Hotels', 'Guest and valet parking, back-of-house areas, ballrooms and service entrances.'],
      ['Office buildings', 'Which department is on which floor, who sits where, and where the meeting rooms are.'],
      ['Event venues', 'Parking zones, gates, vendor load-in and staging, set up fresh for each event.'],
      ['Manufacturing', 'Workstations, production lines and where each piece of equipment lives.'],
      ['Shopping centers', 'Store locations, parking fields and the doors between them.'],
      ['Airports', 'Parking sections, shuttle stops and terminal facilities.'],
      ['Government facilities', 'Buildings, public and staff parking, and which office is in which building.'],
      ['Sports facilities', 'Fields, courts, locker rooms, gates and game-day parking.'],
    ],
    unique: true,
    incTitle: 'The same platform, for your space',
    included: [
      ['Search anything', 'Rooms, spaces, desks, doors, equipment.'],
      ['Floors and interiors', 'Buildings open up to their own floor plans.'],
      ['Hundreds of icons', 'Use the ready-made ones, or mark any area with one of thousands more.'],
      ['Publish when ready', 'Your team always sees the latest published map.'],
      ['You choose who edits', 'Everyone else just looks things up.'],
    ],
    cta: 'Short how-to videos walk you through building your first map, and our team is here to help.',
  },
];

const caret =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

/** `path`: this page's path from the site root, for the language picker; null on the 404 page (served at any path). */
function header(p, current, path) {
  const lang = (kind) => (path == null ? '' : picker(kind, path, 'en'));
  const ind = INDUSTRIES.map(
    (i) => `<a href="${p}industries/${i.slug}/"${current === i.slug ? ' aria-current="page"' : ''}>${esc(i.name)}</a>`,
  ).join('');
  const homeLink = p ? `${p}` : '#top';
  return `<header class="site-head sticky top-0 z-30 border-b border-white/15 bg-ink text-white">
    <div class="wrap flex h-16 items-center gap-4 sm:gap-8">
      <a href="${homeLink}" class="flex items-center gap-3" aria-label="Bergeron Maps home">
        ${MARK}
        <img src="${p}wordmark.svg" alt="" width="738" height="52" class="h-[11px] w-auto max-[479px]:hidden sm:h-[13px]" />
      </a>
      <nav class="ml-auto hidden items-center gap-5 whitespace-nowrap text-[15px] text-white/70 lg:flex xl:gap-8" aria-label="Main">
        <div class="nav-drop" data-menu>
          <button type="button" class="flex items-center gap-1 hover:text-white${current ? ' text-white' : ''}" aria-expanded="false" aria-controls="ind-menu">Industries ${caret}</button>
          <div class="nav-menu" id="ind-menu">${ind}</div>
        </div>
        <a class="hover:text-white" href="${p}#how">How it works</a>
        <a class="hover:text-white" href="${p}#platform">Platform</a>
        <a class="hover:text-white" href="${p}about/">About</a>
      </nav>
      <div class="ml-auto flex items-center gap-3 sm:gap-5 lg:ml-0">
        <div class="hidden text-[15px] text-white/70 lg:block">${lang('head')}</div>
        <a href="${p}app/" class="hidden whitespace-nowrap text-[15px] text-white/70 hover:text-white sm:inline">Sign in</a>
        <a href="${p}get-your-map/" class="btn btn-sign whitespace-nowrap !px-3 text-[14px] sm:!px-5 sm:text-[15px]" data-cta>Get your map now</a>
        <button type="button" class="nav-burger lg:hidden" aria-expanded="false" aria-controls="mnav" aria-label="Menu"><span></span><span></span><span></span></button>
      </div>
    </div>
    <nav class="mnav lg:hidden" id="mnav" aria-label="Menu">
      <div class="wrap py-4">
        ${lang('menu')}
        <p class="label text-white/50">Industries</p>
        <div class="mnav-ind">${ind}</div>
        <div class="mnav-main">
          <a href="${p}#how">How it works</a><a href="${p}#platform">Platform</a><a href="${p}about/">About</a><a href="${p}#contact">Contact us</a><a href="${p}app/">Sign in</a>
        </div>
      </div>
    </nav>
  </header>`;
}

// Laid out like enterprise software sites: a short company line and phone on the left, link columns,
// then a legal row. No raw email addresses as links (support is "Contact support").
function footer(p, path) {
  const link = (href, text) => `<a class="inline-block py-1 hover:text-white" href="${href}">${text}</a>`;
  const col = (label, links) =>
    `<nav class="flex flex-col gap-2 md:col-span-2" aria-label="${label}">
        <div class="label text-white/60">${label}</div>
        ${links.join('\n        ')}
      </nav>`;
  return `<footer class="border-t border-white/15 bg-ink text-white/60">
    <div class="wrap grid grid-cols-2 gap-10 py-14 text-sm md:grid-cols-12">
      <div class="col-span-2 md:col-span-4"><div class="flex items-center gap-3" role="img" aria-label="Bergeron Maps">${FOOT_MARK}<img src="${p}wordmark.svg" alt="" width="738" height="52" class="h-[13px] w-auto" /></div><p class="mt-4 max-w-xs">Interactive facility maps for schools, dealerships, valet operations and warehouses.</p><p class="mt-4"><a class="hover:text-white" href="tel:+18026355329">(802) 635-5329</a></p></div>
      ${col('Product', [link(`${p}#how`, 'How it works'), link(`${p}#platform`, 'Platform'), link(`${p}app/`, 'Sign in')])}
      ${col(
        'Industries',
        INDUSTRIES.map((i) => link(`${p}industries/${i.slug}/`, esc(i.name))),
      )}
      ${col('Company', [link(`${p}about/`, 'About'), link(`${p}#contact`, 'Contact sales'), link('mailto:support@bergeronmaps.com', 'Contact support')])}
    </div>
    <!-- The rule sits on an inner row so it spans the content width, not the page padding. -->
    <div class="wrap text-[13px] text-white/50">
      <div class="flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 py-6">
        <p>© <span data-year>2026</span> Bergeron Maps. All rights reserved.</p>
        <a class="hover:text-white" href="${p}accessibility/">Accessibility</a>
        <a class="hover:text-white" href="${p}privacy/">Privacy</a>
        <a class="hover:text-white" href="${p}terms/">Terms</a>
        <div class="w-full">${picker('foot', path, 'en')}</div>
      </div>
    </div>
  </footer>`;
}

const HEAD_ICONS = (p) => `<link rel="icon" href="${p}favicon.ico" sizes="48x48" />
  <link rel="icon" href="${p}favicon-32.png" type="image/png" sizes="32x32" />
  <link rel="icon" href="${p}favicon-16.png" type="image/png" sizes="16x16" />
  <link rel="apple-touch-icon" href="${p}apple-touch-icon.png" />`;

function calcBlock(c) {
  return `
    <section class="border-t border-ink/15 bg-paper text-ink">
      <div class="wrap grid gap-12 py-20 lg:grid-cols-12 lg:py-28">
        <div class="lg:col-span-5">
          <h2 class="h2">${esc(c.title)}</h2>
          <p class="mt-6 text-lg text-ink/70">${esc(c.lead)}</p>
        </div>
        <form class="calc lg:col-span-6 lg:col-start-7" data-calc>
          <div class="grid gap-6 sm:grid-cols-3">
            <label class="calc-l">${esc(c.unit[0].toUpperCase() + c.unit.slice(1))} per day<input class="calc-f" type="number" inputmode="numeric" min="0" max="100000" name="n" value="${c.perDay}" /></label>
            <label class="calc-l">Minutes saved on each<input class="calc-f" type="number" inputmode="decimal" min="0" max="120" step="0.5" name="m" value="${c.minutes}" /></label>
            <label class="calc-l">Hourly labor cost ($)<input class="calc-f" type="number" inputmode="decimal" min="0" max="1000" name="w" value="${c.wage}" /></label>
          </div>
          <dl class="mt-8 grid border-y border-ink/15 sm:grid-cols-2">
            <div class="py-5 sm:pr-5"><dt class="label">Labor hours a month</dt><dd class="calc-out" data-out="h">0</dd></div>
            <div class="border-t border-ink/15 py-5 sm:border-l sm:border-t-0 sm:pl-5"><dt class="label">Labor cost a month</dt><dd class="calc-out" data-out="d">$0</dd></div>
          </dl>
          <p class="mt-3 text-sm text-ink/60">Example figures, based on 30 days a month. Your results depend on your site and team.</p>
        </form>
      </div>
    </section>`;
}

// Breadcrumb trail for search results (Home > this page). The "Industries" step on the page is a
// section of the home page, not a page of its own, so it is left out here.
function breadcrumbs(ind, url) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Bergeron Maps', item: SITE },
      { '@type': 'ListItem', position: 2, name: ind.name, item: url },
    ],
  };
}

function industryPage(ind) {
  const p = '../../';
  const url = `${SITE}industries/${ind.slug}/`;
  const ask = `${p}get-your-map/?site=${ind.scene}`;
  const quote = `${ask}&quote=1`;
  const pts = ind.points
    .map(
      ([t, d]) =>
        `<div class="grid gap-2 py-5 sm:grid-cols-3"><dt class="font-semibold">${esc(t)}</dt><dd class="text-ink/70 sm:col-span-2">${esc(d)}</dd></div>`,
    )
    .join('\n          ');
  const others = INDUSTRIES.filter((i) => i !== ind)
    .map((i) => `<a href="${p}industries/${i.slug}/">${esc(i.name)}</a>`)
    .join('');
  const s = ind.sample;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(ind.seo.title)}</title>
  <meta name="description" content="${esc(ind.seo.description)}" />
  <meta property="og:title" content="${esc(ind.seo.title)}" />
  <meta property="og:description" content="${esc(ind.seo.description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Bergeron Maps" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${SITE}img/og/${ind.slug}.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Bergeron Maps showing ${esc(s.project.toLowerCase().replace('sample ', 'a sample '))} in the editor and on a phone" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="canonical" href="${url}" />
  <script type="application/ld+json">${JSON.stringify(breadcrumbs(ind, url)).replace(/</g, '\\u003c')}</script>
  <meta name="theme-color" content="#0b0b0b" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  ${HEAD_ICONS(p)}
  <link rel="stylesheet" href="${p}styles.css" />
  <script src="${p}display.js"></script>
  <link rel="preload" as="image" href="${p}img/industries/${ind.scene}-editor.webp" fetchpriority="high" />
</head>
<body>
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-sign focus:px-3 focus:py-2 focus:text-ink">Skip to content</a>
  <!-- Generated by scripts/site-pages.mjs. Edit the script, not this file. -->

  ${header(p, ind.slug, `industries/${ind.slug}/`)}

  <main id="main">
    <section class="bg-ink text-white">
      <div class="wrap grid gap-10 pb-14 pt-16 lg:grid-cols-12 lg:pt-24">
        <div class="lg:col-span-7">
          <h1 class="text-[clamp(2.4rem,5.6vw,4.6rem)] font-bold leading-[1.02] tracking-[-0.02em]">${esc(ind.title)}</h1>
        </div>
        <div class="flex flex-col justify-end gap-7 lg:col-span-5">
          <p class="text-lg leading-relaxed text-white/75">${esc(ind.intro)}</p>
          <div class="flex flex-wrap gap-3">
            <a href="${ask}" class="btn btn-sign">Get your map now</a>
            <a href="${p}#how" class="btn btn-line">See how it works</a>
          </div>
        </div>
      </div>

      <div class="wrap pb-20">
        <figure class="relative border border-white/25">
          <div class="grid items-center gap-6 p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_250px] lg:gap-8 lg:p-8">
            <video class="shot clip" src="${p}img/industries/${ind.scene}-editor.mp4" poster="${p}img/industries/${ind.scene}-editor.webp" width="1600" height="1000" muted loop playsinline preload="none" aria-label="Clip of the Bergeron Maps editor: ${esc(s.project.toLowerCase().replace('sample ', 'a sample '))}, where an item is found in the library, placed on the map and published"></video>
            <video class="shot shot-phone clip mx-auto w-full max-w-[250px]" src="${p}img/industries/${ind.scene}-phone.mp4" poster="${p}img/industries/${ind.scene}-phone.webp" width="624" height="1248" muted loop playsinline preload="none" aria-label="Clip of the same map on a phone: a search for ${esc(s.find)}, which lights up on the map, then walking directions to it"></video>
          </div>
          <figcaption class="titleblock grid grid-cols-2 border-t border-white/25 text-white/70 sm:grid-cols-4">
            <div><span>Project</span>${esc(s.project)}</div>
            <div><span>Map</span>${esc(s.sheet)}</div>
            <div class="hidden sm:block"><span>On this map</span>${esc(s.count)}</div>
            <div class="hidden sm:block"><span>Phone</span>Directions to ${esc(s.find)}</div>
          </figcaption>
        </figure>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-white/60">Recorded in the real app with a sample site. Not a real client.</p>
          <button type="button" class="btn btn-line clip-toggle" hidden>Pause</button>
        </div>
      </div>
    </section>

    <section class="bg-paper text-ink">
      <div class="wrap grid gap-12 py-24 lg:grid-cols-12 lg:py-32">
        <div class="lg:col-span-5">
          <h2 class="h2">${esc(ind.why)}</h2>
          <p class="mt-6 text-lg text-ink/70">${esc(ind.whySub)}</p>
          ${ind.note ? `<p class="mt-6 border-l-2 border-sign pl-4 text-ink/70">${esc(ind.note)}</p>` : ''}
          ${ind.unique ? `<div class="mt-10 flex flex-wrap gap-3"><a href="${ask}" class="btn btn-ink">Get your map now</a><a href="${quote}" class="btn border border-ink/40 hover:border-ink">Request a quote</a></div>` : ''}
        </div>
        <dl class="divide-y divide-ink/15 border-y border-ink/15 lg:col-span-6 lg:col-start-7">
          ${pts}
        </dl>
      </div>
    </section>
${ind.calc ? calcBlock(ind.calc) : ''}${
    ind.roles
      ? `
    <section class="border-t border-ink/15 bg-paper text-ink">
      <div class="wrap grid gap-12 py-20 lg:grid-cols-12 lg:py-28">
        <div class="lg:col-span-5">
          <h2 class="h2">Your site managers keep the map current</h2>
          <p class="mt-6 text-lg text-ink/70">No more redrawing the site every time operations change. Access is set by role, and maps stay with the site, not the person who made them.</p>
        </div>
        <dl class="divide-y divide-ink/15 border-y border-ink/15 lg:col-span-6 lg:col-start-7">
          ${ind.roles.map(([t, d]) => `<div class="grid gap-2 py-5 sm:grid-cols-3"><dt class="font-semibold">${esc(t)}</dt><dd class="text-ink/70 sm:col-span-2">${esc(d)}</dd></div>`).join('\n          ')}
        </dl>
      </div>
    </section>`
      : ''
  }

    <section class="bg-ink text-white">
      <div class="wrap py-20 lg:py-24">
        <div class="sec-head">
          <h2 class="h2">${esc(ind.incTitle)}</h2>
          <p class="text-lg text-white/70"><a class="underline decoration-sign decoration-2 underline-offset-4 hover:text-white" href="${p}#platform">See the full feature list</a></p>
        </div>
        <ul class="inc mt-12 grid border-t border-white/25 sm:grid-cols-2 lg:grid-cols-5">
          ${ind.included.map(([t, d]) => `<li><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('\n          ')}
        </ul>
      </div>
    </section>

    <section class="bg-sign text-ink">
      <div class="wrap grid gap-10 py-20 lg:grid-cols-12 lg:py-24">
        <div class="lg:col-span-7">
          <h2 class="h2">Get your map now</h2>
          <p class="mt-6 max-w-xl text-lg">${esc(ind.cta)}</p>
        </div>
        <div class="flex flex-col justify-end gap-4 lg:col-span-4 lg:col-start-9">
          <div class="flex flex-wrap gap-3"><a href="${ask}" class="btn btn-ink">Get your map now</a><a href="${quote}" class="btn border border-ink/50 hover:border-ink">Request a quote</a></div>
          <p class="text-sm text-ink/70">Also see maps for <span class="others">${others}</span></p>
        </div>
      </div>
    </section>
  </main>

  ${footer(p, `industries/${ind.slug}/`)}

  <script src="${p}nav.js" defer></script>
  <script src="${p}clips.js" defer></script>
</body>
</html>
`;
}

const cards = INDUSTRIES.map(
  (i) => `<li><a class="ind-card" href="industries/${i.slug}/">
            <img src="img/industries/${i.scene}-phone.webp" width="624" height="1248" loading="lazy" alt="" />
            <b>${esc(i.name)}</b><span class="ind-pitch">${esc(i.pitch)}</span><span class="ind-more">Learn more</span>
          </a></li>`,
).join('\n          ');

// Hero picker: one button per industry. The garage is the live, searchable map already in the hero;
// the others swap in that industry's recorded clips (site/try.js).
const heroPick = [
  `<button type="button" aria-pressed="true" data-scene="">Parking garage</button>`,
  ...INDUSTRIES.filter((i) => i.slug !== 'valet').map(
    (i) =>
      `<button type="button" aria-pressed="false" data-scene="${i.scene}" data-project="${esc(i.sample.project)}" data-map="${esc(i.sample.sheet)}" data-count="${esc(i.sample.count)}" data-find="${esc(i.sample.find)}">${esc(i.slug === 'other' ? 'Offices' : i.name)}</button>`,
  ),
].join('\n            ');

/** The shell every standalone page shares: head, header, footer. */
function page({ path, title, desc, main, noindex = false }) {
  const p = '../';
  const url = `${SITE}${path}`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Bergeron Maps" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:url" content="${url}" />
  <meta property="og:image" content="${SITE}img/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Bergeron Maps: a parking site map in the editor, with a space found by search on a phone" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="canonical" href="${url}" />${noindex ? '\n  <meta name="robots" content="noindex" />' : ''}
  <meta name="theme-color" content="#0b0b0b" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  ${HEAD_ICONS(p)}
  <link rel="stylesheet" href="${p}styles.css" />
  <script src="${p}display.js"></script>
</head>
<body>
  <a href="#main" class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-sign focus:px-3 focus:py-2 focus:text-ink">Skip to content</a>
  <!-- Generated by scripts/site-pages.mjs. Edit the script, not this file. -->

  ${header(p, '', path)}

  <main id="main">${main}</main>

  ${footer(p, path)}

  <script src="${p}nav.js" defer></script>
</body>
</html>
`;
}

/** About: who runs the company. Its own page, as on most company sites, not a home page section. */
function aboutPage() {
  return page({
    path: 'about/',
    title: 'About | Bergeron Maps',
    desc: 'Bergeron Maps is an independent company founded by Kegan and Alexander Bergeron. We make interactive facility maps that every person on a team can use.',
    main: `
    <section class="bg-ink text-white">
      <div class="wrap pb-14 pt-16 lg:pt-24">
        <h1 class="max-w-4xl text-[clamp(2.4rem,5.6vw,4.6rem)] font-bold leading-[1.02] tracking-[-0.02em]">Facility maps your whole team can use.</h1>
        <p class="mt-7 max-w-2xl text-lg leading-relaxed text-white/75" data-placeholder="about">Bergeron Maps is an independent company founded by cousins Kegan and Alexander Bergeron. Kegan builds the product. Alexander works with the operators who use it.</p>
      </div>
    </section>

    <section class="bg-paper text-ink">
      <div class="wrap grid gap-12 py-20 lg:grid-cols-12 lg:py-28">
        <h2 class="h2 lg:col-span-5">Leadership</h2>
        <div class="lg:col-span-6 lg:col-start-7">
          <div class="grid border-t border-ink/15 sm:grid-cols-2">
            <div class="border-b border-ink/15 py-5 sm:border-r sm:pr-6"><div class="font-semibold">Kegan Bergeron</div><div class="text-ink/60">Co-founder, product</div></div>
            <div class="border-b border-ink/15 py-5 sm:pl-6"><div class="font-semibold">Alexander Bergeron</div><div class="text-ink/60">Co-founder, partnerships</div></div>
          </div>
          <p class="mt-10 text-lg text-ink/80">To talk about a map for your site, call <a class="underline" href="tel:+18026355329">(802) 635-5329</a> or <a class="underline" href="../#contact">contact sales</a>.</p>
        </div>
      </div>
    </section>
  `,
  });
}

/** The accessibility statement: what the app supports, what it doesn't yet, and who to tell. */
function accessibilityPage() {
  const li = (items) => items.map((t) => `<li>${t}</li>`).join('\n            ');
  return page({
    path: 'accessibility/',
    title: 'Accessibility | Bergeron Maps',
    desc: 'How Bergeron Maps supports keyboard, screen reader and phone users, what we are still working on, and how to report a problem.',
    main: `
    <section class="bg-ink text-white">
      <div class="wrap pb-14 pt-16 lg:pt-24">
        <h1 class="max-w-4xl text-[clamp(2.4rem,5.6vw,4.6rem)] font-bold leading-[1.02] tracking-[-0.02em]">Maps everyone on your site can use.</h1>
        <p class="mt-7 max-w-2xl text-lg leading-relaxed text-white/75">Bergeron Maps aims to meet the Web Content Accessibility Guidelines (WCAG) 2.1 at level AA, in the map viewer your employees and visitors use, the editor, and this website. Schools, dealerships and public buildings often need that, and so do the people who work there.</p>
      </div>
    </section>

    <section class="bg-paper text-ink">
      <div class="wrap grid gap-14 py-20 lg:grid-cols-12 lg:py-28">
        <div class="lg:col-span-6">
          <h2 class="h2">What works today</h2>
          <ul class="mt-8 list-disc space-y-3 pl-5 text-lg text-ink/80">
            ${li([
              'Every space and place can be found by typing in the search box, and the result is read out by screen readers.',
              'A list view shows everything on a floor as text, grouped by row, for anyone who can&rsquo;t see or use the drawing.',
              'Walking directions are written out step by step, with an option to avoid stairs.',
              'The viewer, menus and dialogs work with a keyboard alone, with a visible focus outline in every color theme.',
              'Text and controls meet the WCAG AA contrast ratios in all three color themes, including the dark night theme.',
              'Buttons on phones are at least 44 pixels, and the map can be zoomed with two fingers.',
              'This website respects the reduced motion setting and sets no cookies.',
              'On this website, the language menu in the header (the globe), or the phone menu, also holds text size and contrast, to make the text larger and the colors stronger. A device set to increase contrast gets the stronger colors on its own.',
            ])}
          </ul>
        </div>
        <div class="lg:col-span-5 lg:col-start-8">
          <h2 class="h2">What we&rsquo;re still working on</h2>
          <ul class="mt-8 list-disc space-y-3 pl-5 text-lg text-ink/80">
            ${li([
              'In the editor, freehand drawing (dragging out a shape or a road) needs a mouse, pen or finger. Objects and rows of spaces can be added, picked, moved, sized and renamed from the keyboard.',
              'The map drawing itself can&rsquo;t be described in full by a screen reader. Search and the list view cover what&rsquo;s on it.',
              'Maps are drawn by each site&rsquo;s own managers, so names and labels are only as clear as they make them.',
            ])}
          </ul>
          <h2 class="h2 mt-14">Tell us about a problem</h2>
          <p class="mt-6 text-lg text-ink/80">If something on a map or this site doesn&rsquo;t work for you, email <a class="underline" href="mailto:support@bergeronmaps.com?subject=Accessibility">support@bergeronmaps.com</a> with the page and what happened, and we&rsquo;ll work on a fix.</p>
          <p class="mt-6 text-ink/60">Last reviewed November 2026, against WCAG 2.1 AA, with automated checks in every color theme and by hand with a keyboard.</p>
        </div>
      </div>
    </section>
  `,
  });
}

/**
 * A legal page (privacy policy, terms of use). The text lives in site/src/legal/<file>.html, as
 * the lawyer-reviewed wording, so this only wraps it in the site's header, footer and type styles
 * (the .legal rules in site/src/input.css).
 */
function legalPage({ path, title, heading, desc, effective, draft, noindex, file }) {
  const body = readFileSync(`site/src/legal/${file}`, 'utf8').replace(/<!--[\s\S]*?-->\s*/g, '');
  return page({
    path,
    title,
    desc,
    noindex,
    main: `
    <section class="bg-ink text-white">
      <div class="wrap pb-14 pt-16 lg:pt-24">
        <h1 class="max-w-4xl text-[clamp(2.4rem,5.6vw,4.6rem)] font-bold leading-[1.02] tracking-[-0.02em]">${heading}</h1>
        <p class="mt-7 max-w-2xl text-lg leading-relaxed text-white/75">${draft ? 'Bergeron Maps LLC. Draft, pending review by our attorney.' : `Bergeron Maps LLC. Effective ${effective}.`}</p>
      </div>
    </section>

    <section class="bg-paper text-ink">
      <div class="wrap py-16 lg:py-24">
        <div class="legal">
${body}
        </div>
      </div>
    </section>
  `,
  });
}

const LEGAL_PAGES = [
  {
    path: 'privacy/',
    file: 'privacy.html',
    title: 'Privacy Policy | Bergeron Maps',
    heading: 'Privacy Policy',
    desc: 'What information Bergeron Maps collects, how it is used and shared, and the choices you have.',
    effective: 'December 10, 2026',
  },
  {
    path: 'terms/',
    file: 'terms.html',
    title: 'Terms of Use | Bergeron Maps',
    heading: 'Terms of Use',
    desc: 'The terms for visiting the Bergeron Maps website and viewing maps hosted on Bergeron Maps.',
    draft: true,
  },
  {
    // The agreement a buyer accepts at checkout ("I agree" on the purchase page): the MSA. A contract,
    // so it names plan options (white-label) that are not built yet; it stays out of search and is
    // linked only from the purchase page (src/siteClaims.test.ts checks both).
    path: 'customer-agreement/',
    noindex: true,
    file: 'customer-agreement.html',
    title: 'Customer Agreement | Bergeron Maps',
    heading: 'Customer Agreement',
    desc: 'The Master White-Label Software License and SaaS Subscription Agreement between Bergeron Maps and its business customers.',
    draft: true,
  },
];

// Only write files when run directly (scripts/og-shots.mjs imports INDUSTRIES from here).
if (import.meta.url === pathToFileURL(process.argv[1]).href) build();

function build() {
  // Home page: shared header and footer, and the industry cards.
  let out = home
    .replace(
      /<!--IND-CARDS-->[\s\S]*?(<!--\/IND-CARDS-->|(?=\n\s*<\/ul>))/,
      `<!--IND-CARDS-->\n          ${cards}\n          <!--/IND-CARDS-->`,
    )
    .replace(
      /<!--HERO-PICK-->[\s\S]*?<!--\/HERO-PICK-->/,
      `<!--HERO-PICK-->\n            ${heroPick}\n            <!--/HERO-PICK-->`,
    )
    .replace(/<!--NAV-->[\s\S]*?<!--\/NAV-->/, `<!--NAV-->\n  ${header('', '', '')}\n  <!--/NAV-->`)
    .replace(/<!--FOOT-->[\s\S]*?<!--\/FOOT-->/, `<!--FOOT-->\n  ${footer('', '')}\n  <!--/FOOT-->`);
  if (!out.includes('<!--NAV-->') || !out.includes('<!--FOOT-->'))
    throw new Error('site/index.html needs <!--NAV--> and <!--FOOT--> markers');
  writeFileSync('site/index.html', out);

  // 404 page: same header as every other page, with root-relative links (it is served at any path).
  const notFound = readFileSync('site/404.html', 'utf8');
  const nf = notFound.replace(
    /<!--NAV-->[\s\S]*?<!--\/NAV-->/,
    `<!--NAV-->\n  ${header('/', '', null)}\n  <!--/NAV-->`,
  );
  if (!nf.includes('<!--NAV-->')) throw new Error('site/404.html needs <!--NAV--> markers');
  writeFileSync('site/404.html', nf);

  for (const ind of INDUSTRIES) {
    mkdirSync(`site/industries/${ind.slug}`, { recursive: true });
    writeFileSync(`site/industries/${ind.slug}/index.html`, industryPage(ind));
  }

  mkdirSync('site/accessibility', { recursive: true });
  writeFileSync('site/accessibility/index.html', accessibilityPage());
  mkdirSync('site/about', { recursive: true });
  writeFileSync('site/about/index.html', aboutPage());
  for (const legal of LEGAL_PAGES) {
    mkdirSync(`site/${legal.path}`, { recursive: true });
    writeFileSync(`site/${legal.path}index.html`, legalPage(legal));
  }

  // sitemap.xml is written by scripts/site-i18n.mjs, with every language of every page.
  console.log('site pages:', INDUSTRIES.map((i) => i.slug).join(', '));
}
