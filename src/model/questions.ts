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
        'Yes. Take a photo of it with your phone. In the editor, open the Layers tab and choose Upload site plan or aerial photo. Then draw over it.',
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
