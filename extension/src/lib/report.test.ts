import { describe, expect, it } from 'vitest';
import { buildRoutingReport } from './report';
import type { RouteEntry } from './routing';

const entries: RouteEntry[] = [
  { at: 1, host: 'bsc-dataseed.bnbchain.org', route: 'mixnet', latencyMs: 900, ok: true, kind: 'rpc' },
  { at: 2, host: 'api-v2.0xbow.io', route: 'mixnet', latencyMs: 1500, ok: true, kind: 'pools' },
  { at: 3, host: 'bsc-dataseed.bnbchain.org', route: 'blocked', latencyMs: 0, ok: false, kind: 'rpc' },
];

describe('routing report', () => {
  it('summarizes routes and names the wss limit honestly', () => {
    const { json, markdown } = buildRoutingReport(entries, { exitIp: '203.0.113.7', generatedAt: '2026-12-29' });
    expect(json.summary).toMatchObject({ total: 3, mixnet: 2, direct: 0, blocked: 1 });
    expect(json.exitIp).toBe('203.0.113.7');
    expect(markdown).toContain('shared exit');
    expect(markdown).toContain('wss:');
    expect(markdown).toContain('bsc-dataseed.bnbchain.org');
    expect(markdown).not.toContain('http://');
  });

  it('empty log reports unknown, not invented numbers', () => {
    const { json, markdown } = buildRoutingReport([], { exitIp: null, generatedAt: '2026-12-29' });
    expect(json.summary.medianLatencyMs).toBeNull();
    expect(markdown).toContain('—');
  });
});
