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

  it('extension pages cannot connect anywhere except self', () => {
    const csp = manifest.content_security_policy?.extension_pages ?? '';
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toMatch(/https?:/);
  });

  it('declares no auto-injected content scripts (hidden until enabled)', () => {
    expect(manifest.content_scripts ?? []).toHaveLength(0);
  });

  it('requests no broad host permissions', () => {
    expect(manifest.host_permissions ?? []).toHaveLength(0);
  });
});
