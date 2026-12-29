// Stranger registry: one fresh address per origin. The isolation rule is
// enforced here, in one place: accountsFor(origin) can only ever return
// that origin's own stranger, and only while its session is live.
import type { Address } from 'viem';

export interface Stranger {
  origin: string;
  index: number;
  address: Address;
  createdAt: number;
  fundedVia: 'private' | 'public' | 'none';
  maxLossUsd: number | null;
  connectedAt: number | null;
}

export const SESSION_MS = 24 * 3600_000;

export class StrangerRegistry {
  private byOrigin = new Map<string, Stranger>();

  create(origin: string, address: Address, now = Date.now()): Stranger {
    const existing = this.byOrigin.get(origin);
    if (existing) return existing;
    const stranger: Stranger = {
      origin,
      index: this.nextIndex(),
      address,
      createdAt: now,
      fundedVia: 'none',
      maxLossUsd: null,
      connectedAt: null,
    };
    this.byOrigin.set(origin, stranger);
    return stranger;
  }

  get(origin: string): Stranger | undefined {
    return this.byOrigin.get(origin);
  }

  list(): Stranger[] {
    return [...this.byOrigin.values()].sort((a, b) => a.index - b.index);
  }

  nextIndex(): number {
    return this.byOrigin.size === 0 ? 0 : Math.max(...[...this.byOrigin.values()].map((s) => s.index)) + 1;
  }

  connect(origin: string, now = Date.now()): void {
    const s = this.byOrigin.get(origin);
    if (s) s.connectedAt = now;
  }

  disconnect(origin: string): void {
    const s = this.byOrigin.get(origin);
    if (s) s.connectedAt = null;
  }

  isConnected(origin: string, now = Date.now()): boolean {
    const s = this.byOrigin.get(origin);
    return !!s && s.connectedAt !== null && now - s.connectedAt < SESSION_MS;
  }

  /** The only account list a dapp may ever see. */
  accountsFor(origin: string, now = Date.now()): Address[] {
    const s = this.byOrigin.get(origin);
    if (!s || !this.isConnected(origin, now)) return [];
    return [s.address];
  }

  serialize(): string {
    return JSON.stringify(this.list());
  }

  static deserialize(json: string): StrangerRegistry {
    const reg = new StrangerRegistry();
    for (const s of JSON.parse(json) as Stranger[]) reg.byOrigin.set(s.origin, s);
    return reg;
  }
}
