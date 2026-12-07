import { type Studio, type Video, addGarage } from './studio';

const access = (s: Studio) => s.page.getByTestId('access-Main garage');
const sharing = (s: Studio) => s.page.getByTestId('public-Main garage');

export const video: Video = {
  id: 'v7-public-or-private',
  number: 7,
  title: 'Choose who can see your map',
  end: 'Private: only your team. Public: anyone with the link.',
  // The garage, published and still private, as every map starts.
  setup: (server) => addGarage(server, true),
  beats: [
    {
      cue: 'The title card has just faded to the Maps page. Nothing moves yet.',
      say: 'In this video you’ll choose who can see your map. A map is private or public.',
    },
    {
      cue: 'The pointer moves to the line under the map that says Private: signed-in staff only.',
      say: 'Every map starts private. Only people who sign in and belong to your site can see it. The Maps page shows this under each map.',
      do: async (s) => {
        await s.pause(800);
        await s.moveTo(access(s), 1100);
      },
    },
    {
      cue: 'The pointer stays on the Private line.',
      say: 'Keep a map private if it shows areas only staff should know about, like offices, key rooms or security doors.',
      do: async (s) => {
        await s.pause(600);
      },
    },
    {
      cue: 'The pointer moves to Make public on the map card and clicks it. A window opens.',
      say: 'To let visitors see the map without signing in, first publish it. Then choose Make public.',
      do: async (s) => {
        await s.click(sharing(s), 1000);
        await s.page.getByTestId('public-understood').waitFor();
      },
    },
    {
      cue: 'The window explains who will see the map. The pointer moves over the text.',
      say: 'Read this carefully. Anyone with the public link can see the map. They can also share it, save it or print it.',
      do: async (s) => {
        await s.pause(600);
        await s.moveTo(s.page.locator('.dialog p').first(), 1200);
      },
    },
    {
      cue: 'The pointer ticks the box, then clicks Make public.',
      say: 'If nothing on the map must stay private, tick the box. Then choose Make public.',
      do: async (s) => {
        await s.click(s.page.getByTestId('public-understood'), 900);
        await s.pause(500);
        await s.click(s.page.getByTestId('make-public'), 900);
        await s.page.getByTestId('public-link').waitFor();
      },
    },
    {
      cue: 'The window now shows the public link. The pointer clicks Copy.',
      say: 'Now copy the public link. You can put it on your website or on a sign at the entrance.',
      do: async (s) => {
        await s.pause(600);
        await s.click(s.page.locator('.share-link .btn'), 1000);
      },
    },
    {
      cue: 'The pointer clicks Done. The line under the map now says Public: anyone with the link.',
      say: 'The map now says Public. Only the published map is shared. Your drafts stay private.',
      do: async (s) => {
        await s.click(s.page.getByRole('button', { name: 'Done' }), 800);
        await s.pause(400);
        await s.moveTo(access(s), 1000);
      },
    },
    {
      cue: 'The pointer clicks Public link on the card, then Make private.',
      say: 'To stop sharing, choose Public link, then Make private.',
      do: async (s) => {
        await s.click(sharing(s), 1000);
        await s.pause(700);
        await s.click(s.page.getByTestId('make-private'), 1000);
        await s.page.getByTestId('now-private').waitFor();
      },
    },
    {
      cue: 'The window says the map is private.',
      say: 'The public link stops showing the map right away. People who sign in to your site still see it.',
      do: async (s) => {
        await s.pause(500);
        await s.moveTo(s.page.getByTestId('now-private'), 1000);
      },
    },
    {
      cue: 'The pointer clicks Done. The map says Private again.',
      say: 'If you unpublish or delete a map, it also becomes private. To share it again, choose Make public again.',
      do: async (s) => {
        await s.click(s.page.getByRole('button', { name: 'Done' }), 800);
        await s.pause(400);
        await s.moveTo(access(s), 1000);
      },
    },
  ],
};
