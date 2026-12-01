import { useState } from 'react';
import { courseMinutes, LESSONS, lessonUrl } from '../model/lessons';

const HIDDEN_KEY = 'bm-welcome-hidden';

/**
 * The account lead's first view after buying: two ways to start. Some people like to try things,
 * others want to learn properly first (Kegan, 2026-11-30). Shown until the first map exists, or
 * until hidden.
 */
export function Welcome({ hasMaps, onBuild }: { hasMaps: boolean; onBuild: () => void }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDDEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (hidden || hasMaps) return null;
  const hide = () => {
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {
      /* hidden for this visit */
    }
    setHidden(true);
  };
  return (
    <section className="welcome" aria-labelledby="welcome-title" data-testid="welcome">
      <div className="gs-head">
        <h3 id="welcome-title">Welcome to Bergeron Maps</h3>
        <button className="link small" onClick={hide}>
          Hide
        </button>
      </div>
      <p className="muted">Two ways to start. You can switch at any time.</p>
      <div className="welcome-choices">
        <div className="welcome-choice">
          <strong>Start building</strong>
          <span className="muted">Build your first map now. Each step below has a short video if you get stuck.</span>
          <button className="btn primary" onClick={onBuild} data-testid="welcome-build">
            Build my first map
          </button>
        </div>
        <div className="welcome-choice">
          <strong>Learn first</strong>
          <span className="muted">
            {LESSONS.length} short videos, about {courseMinutes()} minutes in all, from signing in to sharing your map
            with your team.
          </span>
          <a className="btn" href={lessonUrl(LESSONS[0])} target="_blank" rel="noopener" data-testid="welcome-learn">
            Start the course<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
