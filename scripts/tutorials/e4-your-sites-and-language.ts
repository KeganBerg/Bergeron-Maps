import { USERS, addGarage, type Video } from './studio';

/** Employee course, video 4: the map in your own language, My Locations, asking for manager access, leaving a site. */
export const video: Video = {
  id: 'e4-your-sites-and-language',
  number: 4,
  title: 'Your sites and your language',
  end: 'You’re ready to use the map.',
  phone: true,
  as: USERS.employee,
  setup: (server) => {
    addGarage(server, true);
  },
  beats: [
    {
      cue: 'The title card has just faded to the map on a phone. Nothing moves yet.',
      say: 'In this video you’ll change the language of the map, and see all your sites.',
      do: async (s) => {
        await s.page.getByTestId('viewer-search').waitFor();
      },
    },
    {
      cue: 'The globe button at the top is tapped and Español is chosen. The map’s words change to Spanish.',
      say: 'Tap the globe at the top, and pick your language. The search box, the space card and directions change to it.',
      do: async (s) => {
        await s.pause(600);
        const picker = s.page.getByTestId('language-picker');
        await s.moveTo(picker, 800);
        await s.pause(500);
        await picker.selectOption('es');
        await s.pause(1500);
        await s.type(s.page.getByTestId('viewer-search'), '1B5', 240);
        await s.pause(600);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
      },
    },
    {
      cue: 'The Spanish space card shows. The language goes back to English.',
      say: 'The names on the map stay as your manager typed them. Your phone remembers your language.',
      do: async (s) => {
        await s.pause(3000);
        await s.page.getByTestId('language-picker').selectOption('en');
      },
    },
    {
      cue: 'The back arrow at the top left is tapped. My Locations opens.',
      say: 'To see all your sites, tap the back arrow at the top left. This is My Locations.',
      do: async (s) => {
        await s.pause(600);
        await s.click(s.page.getByRole('button', { name: 'All maps' }), 800);
        await s.page.getByTestId('join-code').waitFor();
      },
    },
    {
      cue: 'The pointer moves down to Add another site and the Site code box.',
      say: 'If you work at another site too, type its code under Add another site.',
      do: async (s) => {
        await s.pause(800);
        await s.moveTo(s.page.getByTestId('join-code'), 900);
      },
    },
    {
      cue: 'Request Manager Status is tapped. The request box opens and is sent.',
      say: 'If you should be a manager at a site, choose Request Manager Status, and send the request. A manager approves it.',
      do: async (s) => {
        await s.pause(600);
        await s.click(s.page.getByTestId('request-manager-Sample Garage'), 900);
        await s.pause(1800);
        await s.click(s.page.getByTestId('send-request'), 800);
      },
    },
    {
      cue: 'The pointer moves to Leave this site, but does not tap it.',
      say: 'If you stop working at a site, choose Leave this site.',
      do: async (s) => {
        await s.pause(1200);
        await s.moveTo(s.page.getByRole('button', { name: 'Leave this site' }), 900);
      },
    },
    {
      cue: 'Nothing moves. Last line before the end card.',
      say: 'If you need help with the map, ask your manager.',
    },
  ],
};
