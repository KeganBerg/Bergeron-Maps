import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bergeron Maps University is the Training section inside the app (cloud/TrainingPage.tsx), not a
 * page of the public site. The purchase page still says it comes with every location, and old
 * links to bergeronmaps.com/university/ open it in the app.
 */
function htmlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'src' ? [] : htmlFiles(p);
    return p.endsWith('.html') ? [p] : [];
  });
}

describe('Bergeron Maps University', () => {
  it('is not on the public site, and no site page links to it', () => {
    for (const f of htmlFiles('site')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/href="[^"]*university\//);
    expect(readFileSync('site/sitemap.xml', 'utf8')).not.toContain('university');
  });

  it('the purchase page says every location includes it, inside the app', () => {
    const buy = readFileSync(join('site', 'get-your-map', 'index.html'), 'utf8');
    expect(buy).toContain('Bergeron Maps University, included');
    expect(buy).toContain('inside the app');
  });

  it('old links open Training in the app', () => {
    const redirects = readFileSync('deploy/cloudflare/_redirects', 'utf8');
    expect(redirects).toContain('/university/* /app/#/training 301');
    expect(readFileSync('scripts/build-deploy.sh', 'utf8')).toContain('_redirects');
  });

  it('the welcome email points to Training in the app', () => {
    expect(readFileSync('worker/accounts.js', 'utf8')).not.toContain('/university/');
  });
});
