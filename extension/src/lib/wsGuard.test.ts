import { describe, expect, it } from 'vitest';
import { installWebSocketGuard } from './wsGuard';

class FakeWS {
  constructor(public url: string) {}
}

describe('WebSocket Leak Guard (FIX 5)', () => {
  it('blocks direct websockets, allows topology gateways', () => {
    const blocked: string[] = [];
    const allow = new Set<string>(['gateway.example:9001']);
    const Guarded = installWebSocketGuard(FakeWS as never, allow, (h) => blocked.push(h));
    expect(() => new Guarded('wss://evil.example/socket')).toThrow(/Leak Guard/);
    expect(blocked).toEqual(['evil.example']);
    expect(new Guarded('wss://gateway.example:9001/')).toBeInstanceOf(FakeWS);
  });

  it('allowlist is live: hosts added later pass', () => {
    const allow = new Set<string>();
    const Guarded = installWebSocketGuard(FakeWS as never, allow, () => undefined);
    expect(() => new Guarded('wss://gw2.example:9001/')).toThrow();
    allow.add('gw2.example:9001');
    expect(new Guarded('wss://gw2.example:9001/')).toBeInstanceOf(FakeWS);
  });
});
