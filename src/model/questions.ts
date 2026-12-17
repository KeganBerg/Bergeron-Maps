/**
 * The common questions on the Training page (cloud/TrainingPage.tsx), in groups: [group, [question,
 * answer][]]. Every answer names the app's own buttons, so re-check it when a button it names changes.
 * Written for people who are not technical and may not speak English as a first language: short
 * sentences, everyday words.
 */
export type QuestionGroup = [group: string, items: [question: string, answer: string][]];

export const QUESTIONS: QuestionGroup[] = [
  [
    'Signing in',
    [
      [
        'Do I need a password?',
        'No. Type your work email on the sign-in page. We email you a sign-in link and a six-digit code. Open the link, or type the code. Both work for one hour.',
      ],
      [
        'I did not get the sign-in email.',
        'Wait a minute, then look in your spam or junk folder. Check that you typed the email your account was set up with. You can ask for a new email on the same page.',
      ],
      [
        'Do I need to install an app?',
        'No. Bergeron Maps works in the web browser on a phone, tablet or computer. Go to bergeronmaps.com and choose Sign in.',
      ],
    ],
  ],
  [
    'Building your map',
    [
      [
        'What is the fastest way to start a map?',
        'Choose Build it for me when you add a map. Answer four questions: floors, rows per floor, spaces per row and accessible spaces. Then change anything that is different at your site.',
      ],
      [
        'Can I use my paper drawing?',
        'Yes. Take a photo of it with your phone. Choose New map, then Draw over a photo. Draw one row along the sketch and type how many spaces it has. The photo resizes to fit. Then draw the rest.',
      ],
      ['Do I need to save?', 'No. The map saves as you work. You see Saved at the top of the editor.'],
      [
        'I made a mistake. Can I go back?',
        'Yes. Use Undo for a recent change. Version history in the editor lets you go back to an earlier saved point.',
      ],
    ],
  ],
  [
    'Publishing',
    [
      [
        'Why can my team not see my changes?',
        'Your changes stay in draft until you choose Publish changes. Your team keeps seeing the last published map until then.',
      ],
      [
        'How do I check the map before my team sees it?',
        'Choose Preview in the editor. It shows exactly what your employees will see.',
      ],
      [
        'Who can see my map? Is it public or private?',
        'Every map is private at first. Only people who sign in and belong to your site can see it. On the Maps page, each map says Private or Public. To let visitors see it without signing in, publish the map, then choose Make public. To stop that, choose Public link, then Make private. Unpublishing or deleting a map also makes it private.',
      ],
    ],
  ],
  [
    'Your team',
    [
      [
        'How do employees get on the map?',
        'Give them your site code. It has six characters. They sign in, type the code under Join a site, and choose Join site. Employees can look at the map but cannot change it.',
      ],
      [
        'How do I add a manager?',
        'Open Sites & people and choose Give someone access. Type their work email, pick their access and the site, and choose Give access. The app emails them where to go and how to sign in. If that email cannot be sent, the app shows a message for you to copy and send yourself.',
      ],
      [
        'Someone left the company. What do I do?',
        'Open Sites & people and find them in the People list. Open the More menu next to their name and choose Remove access. They lose access at once.',
      ],
      [
        'Our site code was shared too widely.',
        'Open Sites & people. Open the More menu next to the site and choose New join code, then Make new code. The old code stops working. People who already joined keep their access.',
      ],
    ],
  ],
];

/**
 * The common questions on the employees' course. Employees can only view the map, so every answer is
 * about finding a space, directions and their sites; nothing here names a manager's button.
 */
export const EMPLOYEE_QUESTIONS: QuestionGroup[] = [
  QUESTIONS[0],
  [
    'Using the map',
    [
      [
        'Where do I get the site code?',
        'Ask your manager. The site code has six characters, such as K7M2QX. Type it under Join a site on My Locations.',
      ],
      [
        'Why can I not change the map?',
        'Employees can look at the map and use it, but only managers can change it. If something on the map is wrong, tell your manager.',
      ],
      [
        'I cannot find a space.',
        'Type its number in the search box at the top, and tap it in the list. If it is not there, check the other floors, or ask your manager.',
      ],
      [
        'Can I get directions without stairs?',
        'Yes. After you choose Directions, turn on Avoid stairs. The route then uses ramps and elevators.',
      ],
      [
        'How do I change the language?',
        'Tap the globe at the top of the map and pick your language. Your phone remembers it. The names on the map stay as your manager typed them.',
      ],
      [
        'I should be a manager at my site.',
        'On My Locations, choose Request Manager Status under your site, and send the request. A manager approves or denies it.',
      ],
    ],
  ],
];
