/**
 * Marks English kept in a list or table (a menu's items, a status's words) so
 * the dictionary check (appText.test.ts) finds it. It returns the English
 * unchanged: translate it where it is shown, with t() from useTr(). Kept apart
 * from appText.ts so map logic in src/model can use it without the app's state.
 */
export const msg = (english: string) => english;
