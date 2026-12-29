// Leak Guard routing: every network request is decided here.
// Mixnet on + tunnel not up = blocked. There is no silent direct fallback.
export type TunnelState = 'down' | 'starting' | 'up' | 'error';
export type Route = 'mixnet' | 'direct' | 'blocked';

export function decideRoute(input: { mixnetEnabled: boolean; tunnelState: TunnelState }): Route {
  if (!input.mixnetEnabled) return 'direct';
  return input.tunnelState === 'up' ? 'mixnet' : 'blocked';
}

export interface RouteEntry {
  at: number;
  host: string;
  route: Route;
  latencyMs: number;
  ok: boolean;
  kind: string;
}

export class RouteLog {
  private entries: RouteEntry[] = [];
  constructor(private cap = 500) {}

  record(entry: Omit<RouteEntry, 'at'>): void {
    this.entries.push({ ...entry, at: Date.now() });
    if (this.entries.length > this.cap) {
      this.entries = this.entries.slice(this.entries.length - this.cap);
    }
  }

  list(): RouteEntry[] {
    return [...this.entries];
  }

  summary(): { total: number; mixnet: number; direct: number; blocked: number; medianLatencyMs: number | null } {
    const lat = this.entries.filter((e) => e.route === 'mixnet' && e.ok).map((e) => e.latencyMs).sort((a, b) => a - b);
    return {
      total: this.entries.length,
      mixnet: this.entries.filter((e) => e.route === 'mixnet').length,
      direct: this.entries.filter((e) => e.route === 'direct').length,
      blocked: this.entries.filter((e) => e.route === 'blocked').length,
      medianLatencyMs: lat.length ? (lat[Math.floor(lat.length / 2)] ?? null) : null,
    };
  }
}
