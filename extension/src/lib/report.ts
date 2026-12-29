// Routing report: judge-facing evidence that wallet traffic travels
// inside the Nym tunnel, generated from the real route log.
import { RouteLog, type RouteEntry } from './routing';

export interface RoutingReportJson {
  generatedAt: string;
  exitIp: string | null;
  summary: ReturnType<RouteLog['summary']>;
  entries: RouteEntry[];
}

export function buildRoutingReport(
  entries: RouteEntry[],
  opts: { exitIp: string | null; generatedAt: string },
): { json: RoutingReportJson; markdown: string } {
  const log = new RouteLog(Math.max(entries.length, 1));
  for (const e of entries) log.record(e);
  const summary = log.summary();
  const json: RoutingReportJson = { generatedAt: opts.generatedAt, exitIp: opts.exitIp, summary, entries };

  const rows = entries
    .map((e) => `| ${new Date(e.at).toISOString()} | ${e.kind} | ${e.host} | ${e.route} | ${e.ok ? 'ok' : 'failed'} | ${e.route === 'blocked' ? '—' : `${e.latencyMs} ms`} |`)
    .join('\n');
  const markdown = `# Masque routing report

Generated: ${opts.generatedAt}
Exit IP (through tunnel): ${opts.exitIp ?? '—'}
Median mixnet latency: ${summary.medianLatencyMs != null ? `${summary.medianLatencyMs} ms` : '—'}

| Metric | Count |
| --- | --- |
| Total requests | ${summary.total} |
| Via mixnet | ${summary.mixnet} |
| Blocked (fail-closed) | ${summary.blocked} |
| Direct | ${summary.direct} |
| Direct WebSocket attempts blocked | ${entries.filter((e) => e.kind === 'websocket').length} |

## How routing works

- One Nym tunnel in the offscreen document; every stranger shares one
  exit IP (shared exit). Dapps and RPC providers see the exit, never
  the user's IP. Per-stranger routes do not exist in mix-fetch; we do
  not claim them.
- Leak Guard: with mixnet on and the tunnel down, requests are blocked,
  never sent direct. The extension CSP allows direct connections only
  to validator.nymtech.net, the gateway websocket (wss:), and the IP
  check host. The broad wss: allowance is a known limit: gateway
  hostnames come from Nym topology at runtime and cannot be enumerated
  in the manifest. Direct WebSockets are blocked by a runtime guard in
  every extension context except the offscreen tunnel host itself.
- Privacy Pools traffic (ASP, relayer, IPFS circuit artifacts, chain
  reads) uses the same routed transport as wallet RPC.

## Requests

| Time | Kind | Host | Route | Outcome | Latency |
| --- | --- | --- | --- | --- | --- |
${rows || '| — | — | — | — | — | — |'}
`;
  return { json, markdown };
}
