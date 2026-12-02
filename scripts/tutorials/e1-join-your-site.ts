import { USERS, addGarage, type Video } from './studio';

/** Employee course, video 1: an employee signs in for the first time and joins their site with its code. */
export const video: Video = {
  id: 'e1-join-your-site',
  number: 1,
  title: 'Join your site',
  next: 'Find a space',
  phone: true,
  signedOut: true,
  start: '/app/',
  setup: (server) => {
    addGarage(server, true);
  },
  beats: [
    {
      cue: 'The title card has just faded to the sign-in screen on a phone. Nothing moves yet.',
      say: 'In this video you’ll sign in and join your site. You need your work email and your site’s code. Your manager gives you the code.',
    },
    {
      cue: 'The work email types in. Then Email me a sign-in link is tapped.',
      say: 'Type your work email. Then choose Email me a sign-in link. There is no password.',
      do: async (s) => {
        await s.pause(800);
        await s.type(s.page.getByTestId('signin-email'), USERS.newcomer.email, 110);
        await s.pause(700);
        await s.click(s.page.getByTestId('signin-send'));
      },
    },
    {
      cue: 'The Check your email screen. The code types in, then Sign in is tapped.',
      say: 'We email you a link and a six-digit code. Open the link, or type the code here, and choose Sign in.',
      do: async (s) => {
        await s.page.getByTestId('signin-code').waitFor();
        await s.pause(2500);
        await s.type(s.page.getByTestId('signin-code'), '123456', 220);
        await s.pause(500);
        await s.click(s.page.getByTestId('signin-code-send'), 600);
      },
    },
    {
      cue: 'My Locations is open, with the Site code box. The code K7M2QX types in.',
      say: 'This is My Locations. Under Join a site, type the six-character code from your manager.',
      do: async (s) => {
        await s.page.getByTestId('join-code').waitFor();
        await s.pause(1500);
        await s.type(s.page.getByTestId('join-code'), 'K7M2QX', 240);
      },
    },
    {
      cue: 'Join site is tapped. The site’s map, Main garage, opens.',
      say: 'Choose Join site. Your site’s map opens.',
      do: async (s) => {
        await s.pause(400);
        await s.click(s.page.getByRole('button', { name: 'Join site' }), 700);
        await s.page.getByTestId('viewer-search').waitFor();
      },
    },
    {
      cue: 'The map is open. Nothing moves.',
      say: 'You can look at the map, but you can’t change it. Only managers can change it.',
    },
    {
      cue: 'Nothing moves. Last line before the end card.',
      say: 'You stay signed in on this phone, and your map opens straight away next time.',
    },
  ],
};
