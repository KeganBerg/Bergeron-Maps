import { type Studio, type Video, addGarage } from './studio';

/** Where the middle of the drawing area is on screen: a new object lands there. */
async function canvasMiddle(s: Studio) {
  const box = (await s.page.getByTestId('canvas').boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const search = (s: Studio) => s.page.getByTestId('asset-search');

export const video: Video = {
  id: 'v6-search-objects',
  number: 6,
  title: 'Find any object with search',
  end: 'Search, click to add, then drag it into place.',
  // The garage from the earlier videos, so there is a map to add objects to.
  setup: (server) => addGarage(server, true),
  beats: [
    {
      cue: 'The title card has just faded to the Maps page. Nothing moves yet.',
      say: 'In this video you’ll find objects for your map with the search box. There are hundreds of objects, so search is the fastest way.',
    },
    {
      cue: 'The pointer moves to Main garage and clicks it. The editor opens.',
      say: 'Open your map from the Maps page.',
      do: async (s) => {
        await s.pause(800);
        await s.click(s.page.getByText('Main garage').first(), 1000);
        await s.page.getByTestId('canvas').waitFor();
      },
    },
    {
      cue: 'The pointer moves to the search box at the top of the Add tab.',
      say: 'The search box is at the top of the Add tab. Click it and type what you need.',
      do: async (s) => {
        await s.pause(1200);
        await s.click(search(s), 1000);
      },
    },
    {
      cue: 'The word elevator types in. The list shrinks to three elevators.',
      say: 'For example, type elevator. Only the objects that match stay in the list.',
      do: async (s) => {
        await s.type(search(s), 'elevator', 140);
        await s.pause(1200);
        await s.moveTo(s.page.getByTestId('asset-elevator'), 900);
      },
    },
    {
      cue: 'The pointer clicks Elevator. It appears in the middle of the map.',
      say: 'Click an object to add it to the middle of your map. You can also drag it from the list straight onto the map.',
      do: async (s) => {
        await s.click(s.page.getByTestId('asset-elevator'), 600);
      },
    },
    {
      cue: 'The pointer drags the new elevator to the left side of the map.',
      say: 'Then drag it to where it goes.',
      do: async (s) => {
        await s.pause(600);
        const from = await canvasMiddle(s);
        await s.drag(from, { x: from.x + 190, y: from.y }, 1400);
        await s.pause(700);
        // Click an empty spot so the object's settings close and the list has room.
        const box = (await s.page.getByTestId('canvas').boundingBox())!;
        await s.click({ x: box.x + box.width * 0.9, y: box.y + box.height * 0.88 }, 700);
      },
    },
    {
      cue: 'The search box is cleared and the word toilet types in. Four restrooms show.',
      say: 'You don’t need the exact name. Type toilet, and you’ll find the restrooms.',
      do: async (s) => {
        await s.type(search(s), 'toilet', 140);
        await s.pause(900);
        await s.moveTo(s.page.getByTestId('asset-restroom'), 900);
      },
    },
    {
      cue: 'EV charging types in. Two objects show.',
      say: 'Type two words to make the list shorter. E V charging shows only the charging objects.',
      caption: 'Type two words to make the list shorter. EV charging shows only the charging objects.',
      do: async (s) => {
        await s.type(search(s), 'EV charging', 140);
        await s.pause(900);
        await s.moveTo(s.page.getByTestId('asset-ev-charger'), 900);
      },
    },
    {
      cue: 'Helicopter types in. The list says nothing matches.',
      say: 'If nothing matches, the list tells you. Try a simpler word, like sign or booth.',
      do: async (s) => {
        await s.type(search(s), 'helicopter', 120);
        await s.pause(700);
        await s.moveTo(s.page.locator('.asset-library .empty'), 900);
      },
    },
    {
      cue: 'Escape clears the box. All the groups show again, with Recently used at the top.',
      say: 'Press Escape to clear the search and see all the groups again.',
      do: async (s) => {
        await s.pause(600);
        await s.page.keyboard.press('Escape');
        await s.pause(600);
        await s.moveTo(s.page.getByRole('heading', { name: 'Recently used' }), 900);
      },
    },
    {
      cue: 'The pointer clicks the star on Elevator. A Favorites group appears at the top.',
      say: 'To keep an object close, click its star. Your favorites, and the objects you used last, stay at the top of the Add tab.',
      do: async (s) => {
        const tile = s.page
          .locator('.tile-wrap')
          .filter({ has: s.page.getByTestId('asset-elevator') })
          .first();
        await s.moveTo(tile, 800);
        await s.click(tile.locator('.fav'), 600);
        await s.pause(900);
        await s.moveTo(s.page.getByRole('heading', { name: 'Favorites' }), 900);
      },
    },
  ],
};
