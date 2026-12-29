import { describe, expect, it } from 'vitest';
import { RoutedHttpClient, type RoutedTransport } from './poolHttp';

describe('RoutedHttpClient (Pools traffic through Leak Guard)', () => {
  it('get/post go through the transport and parse JSON', async () => {
    const calls: { url: string; method: string; body?: string | undefined }[] = [];
    const transport: RoutedTransport = async (url, init) => {
      calls.push({ url, method: init.method, body: init.body });
      return { status: 200, text: JSON.stringify({ ok: true, url }) };
    };
    const client = new RoutedHttpClient(transport);
    await expect(client.get('https://api-v2.0xbow.io/public-key')).resolves.toMatchObject({ ok: true });
    await expect(client.post('https://relayer.example/v1/relay', { a: 1 })).resolves.toMatchObject({ ok: true });
    expect(calls[0]?.method).toBe('GET');
    expect(calls[1]?.method).toBe('POST');
    expect(calls[1]?.body).toBe(JSON.stringify({ a: 1 }));
  });

  it('getBinary returns exact bytes via base64 transport', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    const transport: RoutedTransport = async (_url, init) => {
      expect(init.binary).toBe(true);
      return { status: 200, text: Buffer.from(bytes).toString('base64') };
    };
    const client = new RoutedHttpClient(transport);
    await expect(client.getBinary('https://ipfs.io/ipfs/cid')).resolves.toEqual(bytes);
  });

  it('non-2xx throws instead of returning garbage', async () => {
    const transport: RoutedTransport = async () => ({ status: 503, text: 'down' });
    const client = new RoutedHttpClient(transport);
    await expect(client.get('https://api-v2.0xbow.io/x')).rejects.toThrow(/503/);
  });
});
