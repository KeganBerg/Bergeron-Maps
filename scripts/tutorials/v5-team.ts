import { USERS, type Video, addGarage } from './studio';

export const video: Video = {
  id: 'v5-team',
  number: 5,
  title: 'Get your team on the map',
  next: 'Find any object with search',
  // The map from the earlier videos, published.
  setup: (server) => addGarage(server, true),
  beats: [
    {
      cue: 'The title card has just faded to the Maps page. Nothing moves yet.',
      say: 'In this video you’ll get your team onto the map. Employees join with a site code. Managers get access by email.',
    },
    {
      cue: 'The pointer moves to Sites and people and clicks it.',
      say: 'Open Sites and people.',
      caption: 'Open Sites & people.',
      do: async (s) => {
        await s.pause(500);
        await s.click(
          s.page
            .getByRole('link', { name: 'Sites & people' })
            .or(s.page.getByRole('button', { name: 'Sites & people' })),
          1000,
        );
        await s.page.getByText('Give someone access').waitFor();
      },
    },
    {
      cue: 'The Sites and people page is open. The pointer moves to the code K7M2QX.',
      say: 'Every site has a six-character code, like this one for Sample Garage. Give it to your employees. They sign in, type the code, and they can view that site’s published maps. They can’t change anything.',
      do: async (s) => {
        await s.pause(1500);
        await s.moveTo(s.page.locator('.code-chip').first(), 1000);
      },
    },
    {
      cue: 'The pointer opens the menu with three dots next to Sample Garage, and moves to New join code.',
      say: 'If too many people have the code, open the menu with three dots next to the site, and choose New join code. The old code stops working. People who already joined keep their access.',
      do: async (s) => {
        await s.pause(1200);
        await s.click(s.page.getByTestId('more-site-Sample Garage'), 900);
        await s.pause(500);
        await s.moveTo(s.page.getByTestId('new-code-Sample Garage'), 800);
        await s.pause(2200);
        await s.page.keyboard.press('Escape');
      },
    },
    {
      cue: 'The pointer goes to the Email box and the address starts typing.',
      say: 'For managers, use Give someone access. Type their work email.',
      do: async (s) => {
        await s.type(s.page.getByPlaceholder('name@company.com'), 'night.manager@company.com', 70);
      },
    },
    {
      cue: 'The pointer moves to the Access drop-down.',
      say: 'Pick their access. A site manager can edit and publish maps at their own site. A regional manager can edit and publish maps at every site. An employee can only view.',
      do: async (s) => {
        await s.moveTo(s.page.getByRole('combobox').first(), 900);
        await s.pause(1500);
        await s.page.getByRole('combobox').first().selectOption({ label: 'Site manager' });
      },
    },
    {
      cue: 'The pointer moves to the Site drop-down, then Give access.',
      say: 'Pick the site, and choose Give access.',
      do: async (s) => {
        await s.moveTo(s.page.getByRole('combobox').nth(1), 800);
        await s.page.getByRole('combobox').nth(1).selectOption({ label: 'Sample Garage' });
        await s.pause(700);
        // The site's Worker sends the access email; the stand-in answers as if it went out.
        await s.page.route('**/api/access', (r) => r.fulfill({ json: { success: true } }));
        await s.click(s.page.getByRole('button', { name: 'Give access' }), 800);
      },
    },
    {
      cue: 'The green note shows. The pointer clicks Copy invite message.',
      say: 'We email them where to go and how to sign in. You can also choose Copy invite message, and send it to them yourself.',
      do: async (s) => {
        await s.pause(1000);
        await s.click(s.page.getByTestId('copy-invite'), 900);
      },
    },
    {
      cue: 'The pointer moves down to People, opens the menu next to manager@company.com, and moves to Remove access.',
      say: 'Everyone with access is listed under People. If someone leaves, open the menu next to their name, and choose Remove access. They lose access right away.',
      do: async (s) => {
        const people = s.page.getByRole('heading', { name: 'People', exact: true });
        await people.scrollIntoViewIfNeeded();
        await s.moveTo(people, 900);
        await s.pause(1500);
        await s.click(s.page.getByTestId('more-manager@company.com'), 900);
        await s.pause(500);
        await s.moveTo(s.page.getByTestId('remove-manager@company.com'), 800);
        await s.pause(2000);
        await s.page.keyboard.press('Escape');
      },
    },
    {
      cue: 'The pointer goes to the account menu at the top right and signs out.',
      say: 'Here’s what joining looks like for a new employee. After they sign in, they type the code under Join a site, and choose Join site.',
      do: async (s) => {
        // Become the new employee: sign out, then sign in with their email.
        await s.click(s.page.getByTestId('account-menu'), 900);
        await s.click(s.page.getByTestId('sign-out'), 700);
        await s.page.getByTestId('signin-email').waitFor();
        await s.page.getByTestId('signin-email').fill(USERS.newcomer.email);
        await s.page.getByTestId('signin-send').click();
        await s.page.getByTestId('signin-code').fill('123456');
        await s.page.getByTestId('signin-code-send').click();
        await s.page.getByTestId('join-code').waitFor();
        await s.pause(2500);
        await s.type(s.page.getByTestId('join-code'), 'K7M2QX', 220);
        await s.pause(600);
        await s.click(s.page.getByRole('button', { name: 'Join site' }), 800);
      },
    },
    {
      cue: 'The site code has been joined, and its map, Main garage, opens.',
      say: 'Sample Garage now shows up with its published map. They open it, search for a space, and choose Directions to see the way there.',
      do: async (s) => {
        // Joining a site now opens its live map straight away; older builds showed My Locations first.
        const card = s.page.getByTestId('view-Main garage');
        const search = s.page.getByTestId('viewer-search');
        await card.or(search).first().waitFor();
        if (await card.isVisible()) {
          await s.pause(1500);
          await s.click(card, 900);
        }
        await search.waitFor();
        await s.pause(800);
        await s.type(s.page.getByTestId('viewer-search'), '1B5', 200);
        await s.pause(500);
        await s.click(s.page.locator('[data-testid="search-results"] li:first-child button'), 700);
        await s.pause(900);
        await s.click(s.page.getByTestId('directions'), 800);
        await s.pause(700);
        await s.click(s.page.getByTestId('dir-start').first(), 800);
      },
    },
    {
      cue: 'The directions panel is open. Last line before the end card.',
      say: 'That’s it. Your map is built, published, and your team is on it.',
    },
  ],
};
