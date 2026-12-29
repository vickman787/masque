import { describe, expect, it } from 'vitest';
import { classifySender, providerOrigin } from './senderGuard';

const EXT = 'abcdefghijklmnopabcdefghijklmnop';
const popup = { id: EXT, url: `chrome-extension://${EXT}/src/popup/index.html` };
const options = { id: EXT, url: `chrome-extension://${EXT}/src/options/index.html` };
const content = { id: EXT, url: 'https://evil.example/page', tab: { id: 1 }, frameId: 0, origin: 'https://evil.example' };
const iframe = { ...content, frameId: 3 };

describe('background sender guard (FIX 1)', () => {
  it('popup and options may call extension actions', () => {
    expect(classifySender(popup, EXT, 'masque:sendPublic')).toBe('extension');
    expect(classifySender(options, EXT, 'masque:mixStatus')).toBe('extension');
  });

  it('a content script cannot call extension actions', () => {
    expect(classifySender(content, EXT, 'masque:sendPublic')).toBe('reject');
    expect(classifySender(content, EXT, 'masque:decide')).toBe('reject');
    expect(classifySender(content, EXT, 'masque:saveWallet')).toBe('reject');
    expect(classifySender(content, EXT, 'masque:revoke')).toBe('reject');
  });

  it('provider messages require a top-frame tab sender', () => {
    expect(classifySender(content, EXT, 'masque:provider')).toBe('provider');
    expect(classifySender(iframe, EXT, 'masque:provider')).toBe('reject');
    expect(classifySender(popup, EXT, 'masque:provider')).toBe('reject');
  });

  it('other extensions are rejected entirely', () => {
    expect(classifySender({ ...popup, id: 'other' }, EXT, 'masque:state')).toBe('reject');
    expect(classifySender({ ...content, id: 'other' }, EXT, 'masque:provider')).toBe('reject');
  });

  it('origin comes from the sender, never the message body', () => {
    expect(providerOrigin(content)).toBe('https://evil.example');
    expect(providerOrigin({ id: EXT, url: 'https://site.example/app?x=1', tab: { id: 2 }, frameId: 0 })).toBe('https://site.example');
  });
});
