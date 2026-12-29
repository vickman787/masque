// WebSocket Leak Guard (FIX 5). CSP must allow wss: broadly because
// Nym gateway hostnames come from topology at runtime, so the guard
// wraps WebSocket and allows only hosts in the live allowlist.
// Gateway hosts are learned as the mixnet client connects: the first
// gateway connection per tunnel is recorded, everything else blocked.
export function installWebSocketGuard<T extends new (url: string, protocols?: string | string[]) => unknown>(
  Original: T,
  allowlist: Set<string>,
  onBlocked: (host: string) => void,
): T {
  class Guarded extends (Original as new (url: string, protocols?: string | string[]) => object) {
    constructor(url: string, protocols?: string | string[]) {
      const host = new URL(url).host;
      if (!allowlist.has(host)) {
        onBlocked(host);
        throw new Error(`Leak Guard: direct WebSocket to ${host} blocked`);
      }
      super(url, protocols);
    }
  }
  return Guarded as unknown as T;
}

/** Runtime allowlist shared by extension contexts that host the tunnel. */
export const gatewayAllowlist = new Set<string>();

export function guardGlobalWebSocket(onBlocked: (host: string) => void): void {
  const original = globalThis.WebSocket;
  // Learn gateway hosts from the mixnet client's own connections is not
  // possible without allowing the first one; instead the offscreen host
  // pre-allows hosts it sees in validator topology responses. Until a
  // host is allowlisted, direct sockets are blocked and logged.
  globalThis.WebSocket = installWebSocketGuard(original, gatewayAllowlist, onBlocked) as typeof WebSocket;
}
