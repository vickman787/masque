import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const manifest = JSON.parse(
  readFileSync(resolve(__dirname, '../../manifest.json'), 'utf8'),
) as {
  manifest_version: number;
  content_security_policy?: { extension_pages?: string };
  permissions?: string[];
  host_permissions?: string[];
  content_scripts?: unknown[];
};

describe('manifest (Leak Guard baseline)', () => {
  it('is Manifest V3', () => {
    expect(manifest.manifest_version).toBe(3);
  });

  it('extension pages can only connect to self and the official BSC RPCs', () => {
    // Tier 1-2: background RPC to the two official BNB endpoints.
    // Tier 3 replaces these with the Nym hosts (Leak Guard).
    const csp = manifest.content_security_policy?.extension_pages ?? '';
    expect(csp).toContain("connect-src 'self' https://bsc-dataseed.bnbchain.org");
    expect(csp).toContain("https://api-v2.0xbow.io");
    expect(csp).not.toContain('https://*');
  });

  it('declares no auto-injected content scripts (hidden until enabled)', () => {
    expect(manifest.content_scripts ?? []).toHaveLength(0);
  });

  it('host permissions cover http/https only, for user-click injection', () => {
    // Needed so "Use Masque here" can inject the provider. Nothing runs
    // on a page until the user clicks: there are no content_scripts.
    expect(manifest.host_permissions).toEqual(['http://*/*', 'https://*/*']);
  });
});
