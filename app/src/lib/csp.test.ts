import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// vitest runs with cwd = app/
const read = (p: string) => readFileSync(resolve(process.cwd(), '..', p), 'utf8');
type Entry = { source: string; headers: { key: string; value: string }[] };
const entries: Entry[] = JSON.parse(read('firebase.json')).hosting.headers;
const value = (src: string, key: string) => entries.find((e) => e.source === src)?.headers.find((h) => h.key === key)?.value;

describe('Content-Security-Policy in firebase.json', () => {
  const csp = value('**', 'Content-Security-Policy') ?? '';

  it('is the enforcing header everywhere, never report-only', () => {
    expect(csp).not.toBe('');
    for (const e of entries) expect(e.headers.map((h) => h.key)).not.toContain('Content-Security-Policy-Report-Only');
  });
  it('allows the inline theme script by its current hash', () => {
    const m = /<script>([\s\S]*?)<\/script>/.exec(read('app/index.html'));
    expect(m).not.toBeNull();
    const hash = `'sha256-${createHash('sha256').update(m![1]!).digest('base64')}'`;
    expect(csp).toContain(hash);
  });
  it('has no eval, forbids framing and allows same-origin frames for the dryrun tool', () => {
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toMatch(/frame-src 'self'/);
  });
  it('lets App Check and Google sign-in work', () => {
    expect(csp).toContain('https://www.google.com/recaptcha/');
    expect(csp).toContain('https://content-firebaseappcheck.googleapis.com');
    expect(csp).toContain('https://apis.google.com');
    expect(csp).toContain('https://accounts.google.com');
    expect(value('**', 'Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups');
  });
  it('dryrun override is enforcing and frameable only by this site', () => {
    expect(value('/dryrun/**', 'Content-Security-Policy')).toContain("frame-ancestors 'self'");
  });
});
