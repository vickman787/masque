// Background message sender classification (FIX 1).
// Messages from content scripts are untrusted: a web page context must
// never trigger extension-only actions (send, decide, saveWallet…).
// Provider requests are attributed to the sender's origin, never to a
// value claimed in the message body.
export interface SenderLike {
  id?: string;
  url?: string;
  origin?: string;
  frameId?: number;
  tab?: unknown;
}

export type SenderClass = 'extension' | 'provider' | 'reject';

export function classifySender(sender: SenderLike, runtimeId: string, type: string): SenderClass {
  if (sender.id !== runtimeId) return 'reject';
  if (type === 'masque:provider') {
    return sender.tab && sender.frameId === 0 ? 'provider' : 'reject';
  }
  const ownPage = sender.url?.startsWith(`chrome-extension://${runtimeId}/`) ?? false;
  // Own extension pages (popup, options, offscreen) may live in a tab;
  // the boundary is the chrome-extension:// URL, which content scripts
  // in web pages never have.
  return ownPage ? 'extension' : 'reject';
}

export function providerOrigin(sender: SenderLike): string {
  if (sender.origin) return sender.origin;
  return new URL(sender.url ?? '').origin;
}
