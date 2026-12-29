import { describe, expect, it } from 'vitest';
import { RouteLog, decideRoute } from './routing';

describe('Leak Guard routing decision', () => {
  it('mixnet on + tunnel up routes through mixnet', () => {
    expect(decideRoute({ mixnetEnabled: true, tunnelState: 'up' })).toBe('mixnet');
  });

  it('mixnet on + tunnel down fails closed, never direct', () => {
    expect(decideRoute({ mixnetEnabled: true, tunnelState: 'down' })).toBe('blocked');
    expect(decideRoute({ mixnetEnabled: true, tunnelState: 'starting' })).toBe('blocked');
    expect(decideRoute({ mixnetEnabled: true, tunnelState: 'error' })).toBe('blocked');
  });

  it('mixnet off is the only direct path, and it is explicit', () => {
    expect(decideRoute({ mixnetEnabled: false, tunnelState: 'down' })).toBe('direct');
  });
});

describe('routing log (report evidence)', () => {
  it('records host, route, latency, outcome; never full URLs or bodies', () => {
    const log = new RouteLog();
    log.record({ host: 'bsc-dataseed.bnbchain.org', route: 'mixnet', latencyMs: 1200, ok: true, kind: 'rpc' });
    log.record({ host: 'api-v2.0xbow.io', route: 'blocked', latencyMs: 0, ok: false, kind: 'asp' });
    const entries = log.list();
    expect(entries).toHaveLength(2);
    expect(JSON.stringify(entries)).not.toContain('http');
    expect(log.summary()).toEqual({ total: 2, mixnet: 1, direct: 0, blocked: 1, medianLatencyMs: 1200 });
  });

  it('caps the log so it cannot grow without bound', () => {
    const log = new RouteLog(3);
    for (let i = 0; i < 10; i++) log.record({ host: 'h', route: 'mixnet', latencyMs: i, ok: true, kind: 'rpc' });
    expect(log.list()).toHaveLength(3);
    expect(log.list()[0]?.latencyMs).toBe(7);
  });
});
