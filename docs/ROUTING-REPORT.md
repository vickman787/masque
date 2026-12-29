# Masque routing report

Status: **fail-closed verified Dec 29, 2026; live tunnel round-trip
pending in a normal Chrome.** The build VM's egress proxy kills the
Nym gateway websocket, so the tunnel cannot complete there. In that
environment the route log shows requests **blocked** and **zero
direct**, which is the Leak Guard behaviour judges can reproduce by
disabling network access to the gateway.

Export a fresh report any time from the extension options page
(Privacy report → Export report): it downloads `ROUTING-REPORT.md`
and `routing-report.json` generated from the live route log, with
exit IP and median mixnet latency from real traffic.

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
  in the manifest.
- Privacy Pools traffic (ASP, relayer, IPFS circuit artifacts, chain
  reads) uses the same routed transport as wallet RPC.

## Verified Dec 29, 2026 (VM, fail-closed)

| Metric | Count |
| --- | --- |
| Total requests | 2 |
| Via mixnet | 0 |
| Blocked (fail-closed) | 2 |
| Direct | 0 |

Reproduce: `npm run build && node e2e/tier3.mjs`
