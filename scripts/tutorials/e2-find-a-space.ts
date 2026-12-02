import { USERS, addGarage, type Video } from './studio';

/** Employee course, video 2: search for a space or place, switch floors, the side view and the list. */
export const video: Video = {
  id: 'e2-find-a-space',
  number: 2,
  title: 'Find a space',
  next: 'Get directions',
  phone: true,
  as: USERS.employee,
  setup: (server) => {
    addGarage(server, true);
  },
  beats: [
    {
      cue: 'The title card has just faded to the map on a phone. Nothing moves yet.',
      say: 'In this video you’ll find a parking space on the map, and look at each floor.',
      do: async (s) => {
        await s.page.getByTestId('viewer-search').waitFor();
      },
    },
    {
      cue: 'The search box is tapped and 1B5 types in. The result Space 1B5 is tapped.',
      say: 'Type the space number in the search box at the top, like 1 B 5. Then tap it in the list.',
      caption: 'Type the space number in the search box at the top, like 1B5. Then tap it in the list.',
      do: async (s) => {
        await s.pause(600);
        await s.type(s.page.getByTestId('viewer-search'), '1B5', 260);
        await s.pause(700);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
      },
    },
    {
      cue: 'Space 1B5 is highlighted. The pointer rests on the card at the bottom.',
      say: 'The map shows where it is. The card at the bottom says the space and its floor.',
      do: async (s) => {
        await s.pause(900);
        await s.moveTo(s.page.getByTestId('info-card'), 800);
      },
    },
    {
      cue: 'The card is closed. Floor 2 is tapped, then Floor 1.',
      say: 'To see another floor, tap it at the bottom of the screen.',
      do: async (s) => {
        await s.click(s.page.getByTestId('info-card').getByRole('button', { name: 'Close' }), 700);
        await s.pause(400);
        await s.click(s.page.locator('button', { hasText: 'Floor 2' }).last(), 800);
        await s.pause(1800);
        await s.click(s.page.locator('button', { hasText: 'Floor 1' }).last(), 800);
      },
    },
    {
      cue: 'All floors is tapped. The side view opens, and Floor 2 is tapped in it.',
      say: 'All floors shows every floor from the side. Tap a floor to open it.',
      do: async (s) => {
        await s.pause(500);
        await s.click(s.page.locator('button', { hasText: 'All floors' }).last(), 800);
        await s.pause(1800);
        await s.click(s.page.locator('.sv-floor[role="button"]').first(), 800);
      },
    },
    {
      cue: 'The list button at the top is tapped. The list of spaces and places opens.',
      say: 'The list button at the top shows every space and place on the floor. Tap one to see it on the map.',
      do: async (s) => {
        await s.pause(900);
        await s.click(s.page.getByRole('button', { name: 'List of spaces and places' }), 800);
        await s.pause(2500);
        await s.click(s.page.getByRole('button', { name: 'Close list' }), 700);
      },
    },
    {
      cue: 'The search box is cleared and Elevator types in. The result is tapped.',
      say: 'You can also search for places, like an elevator or the stairs.',
      do: async (s) => {
        await s.pause(500);
        await s.type(s.page.getByTestId('viewer-search'), 'Elevator', 160);
        await s.pause(700);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
      },
    },
    {
      cue: 'Nothing moves. Last line before the end card.',
      say: 'Pinch with two fingers to zoom in and out, and drag to move around the map.',
    },
  ],
};
