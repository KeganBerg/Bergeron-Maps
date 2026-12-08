import type { MapDocument } from '../../src/model/types';
import { ORIGIN, USERS, addGarage, type Video } from './studio';

/** The map the video uses, kept so a step can open a "You are here" sign's link to its elevator. */
let garage: MapDocument | null = null;

/** Employee course, video 3: walking directions, Avoid stairs, tapping the start, and "You are here" signs. */
export const video: Video = {
  id: 'e3-get-directions',
  number: 3,
  title: 'Get directions',
  next: 'Your sites and your language',
  phone: true,
  as: USERS.employee,
  setup: (server) => {
    garage = addGarage(server, true);
  },
  beats: [
    {
      cue: 'The title card has just faded to the map on a phone. Nothing moves yet.',
      say: 'In this video you’ll get walking directions to a space.',
      do: async (s) => {
        await s.page.getByTestId('viewer-search').waitFor();
      },
    },
    {
      cue: '1B5 types into the search box and the result is tapped. Then Directions is tapped.',
      say: 'Find the space, then choose Directions.',
      do: async (s) => {
        await s.pause(400);
        await s.type(s.page.getByTestId('viewer-search'), '1B5', 240);
        await s.pause(600);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
        await s.pause(900);
        await s.click(s.page.getByTestId('directions'), 800);
      },
    },
    {
      cue: 'The list of starting places is open. Entrance is tapped.',
      say: 'Pick where you’re starting from, like the entrance.',
      do: async (s) => {
        await s.pause(1300);
        await s.click(s.page.getByTestId('dir-start').filter({ hasText: 'Entrance' }).first(), 800);
      },
    },
    {
      cue: 'The route is drawn. The pointer rests on the distance and time.',
      say: 'The route shows on the map, with how far it is and about how long it takes to walk.',
      do: async (s) => {
        await s.pause(1000);
        await s.moveTo(s.page.getByTestId('dir-summary'), 800);
      },
    },
    {
      cue: 'Avoid stairs is tapped.',
      say: 'If you can’t take the stairs, turn on Avoid stairs. The route then uses ramps and elevators.',
      do: async (s) => {
        await s.pause(500);
        await s.click(s.page.getByTestId('dir-avoid-stairs'), 800);
      },
    },
    {
      cue: 'Change start is tapped, then Tap where you are on the map, then the floor (on maps with several), then a spot on the lane.',
      say: 'Not at the entrance? Choose Change start, then Tap where you are on the map.',
      do: async (s) => {
        await s.pause(800);
        await s.click(s.page.getByTestId('dir-change-start'), 800);
        await s.pause(900);
        await s.click(s.page.getByTestId('dir-tap'), 800);
        // On a map with more than one floor: which floor you're on comes first.
        const floors = s.page.getByTestId('dir-floor');
        if (await floors.count()) await s.click(floors.first(), 800);
        await s.pause(1200);
        const box = (await s.page.locator('main.viewer canvas').first().boundingBox())!;
        await s.click({ x: box.x + box.width * 0.55, y: box.y + box.height * 0.42 }, 800);
      },
    },
    {
      cue: 'The map opens from a sign link: Floor 2, with You are here on the elevator.',
      say: 'Some sites have You are here signs with a QR code. Scan one with your phone’s camera. The map opens with your spot marked.',
      do: async (s) => {
        await s.pause(1500);
        const floor = garage!.floors[1];
        const lift = floor.objects.find((o) => o.name === 'Elevator 1')!;
        await s.page.goto(`${ORIGIN}/app/#/view/${garage!.id}?from=${lift.id}`);
        await s.page.getByTestId('viewer-search').waitFor();
      },
    },
    {
      cue: '2B5 is found and Directions tapped: the route starts at You are here.',
      say: 'Then find your space and choose Directions. The route starts from the sign.',
      do: async (s) => {
        await s.pause(1200);
        await s.type(s.page.getByTestId('viewer-search'), '2B5', 240);
        await s.pause(600);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
        await s.pause(900);
        await s.click(s.page.getByTestId('directions'), 800);
      },
    },
    {
      cue: 'The route from the sign is drawn. Last line before the end card.',
      say: 'Close the directions with the X when you’re done.',
    },
  ],
};
