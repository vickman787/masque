import { describe, expect, it } from 'vitest';
import { StrangerRegistry } from './strangers';

const MAIN = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const addr = (i: number) => `0x${String(i).padStart(40, '0')}` as const;

describe('stranger isolation', () => {
  it('never returns the main wallet or another stranger to a dapp', () => {
    const reg = new StrangerRegistry();
    const a = reg.create('https://arcade.example', addr(1));
    const b = reg.create('https://pancake.example', addr(2));
    reg.connect('https://arcade.example');
    reg.connect('https://pancake.example');

    const forA = reg.accountsFor('https://arcade.example');
    const forB = reg.accountsFor('https://pancake.example');
    expect(forA).toEqual([a.address]);
    expect(forB).toEqual([b.address]);
    expect(forA).not.toContain(MAIN);
    expect(forA).not.toContain(b.address);
    expect(forB).not.toContain(a.address);
  });

  it('eth_accounts is empty until connected, and after disconnect', () => {
    const reg = new StrangerRegistry();
    reg.create('https://arcade.example', addr(1));
    expect(reg.accountsFor('https://arcade.example')).toEqual([]);
    reg.connect('https://arcade.example');
    expect(reg.accountsFor('https://arcade.example')).toHaveLength(1);
    reg.disconnect('https://arcade.example');
    expect(reg.accountsFor('https://arcade.example')).toEqual([]);
    expect(reg.accountsFor('https://unknown.example')).toEqual([]);
  });

  it('assigns increasing indexes and reuses the stranger per origin', () => {
    const reg = new StrangerRegistry();
    expect(reg.create('https://a.example', addr(1)).index).toBe(0);
    expect(reg.create('https://b.example', addr(2)).index).toBe(1);
    expect(reg.create('https://a.example', addr(99)).address).toBe(addr(1));
    expect(reg.nextIndex()).toBe(2);
  });

  it('sessions expire after 24h', () => {
    const reg = new StrangerRegistry();
    reg.create('https://a.example', addr(1));
    const t0 = 1_700_000_000_000;
    reg.connect('https://a.example', t0);
    expect(reg.accountsFor('https://a.example', t0 + 23 * 3600_000)).toHaveLength(1);
    expect(reg.accountsFor('https://a.example', t0 + 25 * 3600_000)).toEqual([]);
  });

  it('serializes and restores the registry', () => {
    const reg = new StrangerRegistry();
    reg.create('https://a.example', addr(1));
    reg.connect('https://a.example');
    const restored = StrangerRegistry.deserialize(reg.serialize());
    expect(restored.accountsFor('https://a.example')).toEqual([addr(1)]);
    expect(restored.nextIndex()).toBe(1);
  });
});
