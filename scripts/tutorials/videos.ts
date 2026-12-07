// The tutorial series, in order. Each file holds one video's narration and what happens on screen.
import { video as v1 } from './v1-sign-in';
import { video as v2 } from './v2-build-a-lot';
import { video as v3 } from './v3-trace-sketch';
import { video as v4 } from './v4-publish';
import { video as v5 } from './v5-team';
import { video as v6 } from './v6-search-objects';
import { video as v7 } from './v7-public-or-private';
import { video as e1 } from './e1-join-your-site';
import { video as e2 } from './e2-find-a-space';
import { video as e3 } from './e3-get-directions';
import { video as e4 } from './e4-your-sites-and-language';

/** The course for managers: building a map and getting the team on it. */
export const MANAGER_VIDEOS = [v1, v2, v3, v4, v5, v6, v7];
/** The course for employees: only what an employee can do (view maps, never change them). */
export const EMPLOYEE_VIDEOS = [e1, e2, e3, e4];
export const VIDEOS = [...MANAGER_VIDEOS, ...EMPLOYEE_VIDEOS];
