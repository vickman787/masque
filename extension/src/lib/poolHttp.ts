// IHTTPClient for the Privacy Pools SDK, backed by the Leak Guard
// routed transport: ASP, relayer and IPFS circuit fetches go through
// the Nym mixnet when it is on, and fail closed when the tunnel is down.
export interface RoutedTransportInit {
  method: string;
  headers: Record<string, string>;
  body?: string | undefined;
  binary?: boolean;
}
export type RoutedTransport = (
  url: string,
  init: RoutedTransportInit,
) => Promise<{ status: number; text: string }>;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class RoutedHttpClient {
  constructor(private transport: RoutedTransport) {}

  async get<T>(url: string, options?: { headers?: Record<string, string> }): Promise<T> {
    const res = await this.transport(url, { method: 'GET', headers: options?.headers ?? {} });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`);
    return JSON.parse(res.text) as T;
  }

  async post<T>(url: string, body: unknown, options?: { headers?: Record<string, string> }): Promise<T> {
    const res = await this.transport(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(options?.headers ?? {}) },
      body: JSON.stringify(body),
    });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`);
    return JSON.parse(res.text) as T;
  }

  async getBinary(url: string, options?: { headers?: Record<string, string> }): Promise<Uint8Array> {
    const res = await this.transport(url, { method: 'GET', headers: options?.headers ?? {}, binary: true });
    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status} for ${new URL(url).host}`);
    return base64ToBytes(res.text);
  }
}
