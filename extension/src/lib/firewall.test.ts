import { describe, expect, it } from 'vitest';
import { encodeFunctionData, erc20Abi, parseEther } from 'viem';
import { assessRequest } from './firewall';

const STRANGER = '0x1111111111111111111111111111111111111111' as const;
const TOKEN = '0x2222222222222222222222222222222222222222' as const;
const SPENDER = '0x3333333333333333333333333333333333333333' as const;
const MAX = (1n << 256n) - 1n;

const ctx = { origin: 'https://lucky-arcade.example', strangerAddress: STRANGER, strangerIndex: 0, chainId: 97 };

function approveTx(amount: bigint) {
  return {
    method: 'eth_sendTransaction',
    params: [{ from: STRANGER, to: TOKEN, data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [SPENDER, amount] }) }],
  };
}

describe('firewall: approvals', () => {
  it('blocks an unlimited ERC-20 approval and offers an exact rewrite', () => {
    const v = assessRequest(approveTx(MAX), ctx);
    expect(v.verdict).toBe('block');
    expect(v.title).toMatch(/unlimited approval/i);
    expect(v.decoded?.spender).toBe(SPENDER);
    expect(v.exactRewrite).toBeDefined();
  });

  it('blocks approval >= 2^255 even if not exactly MAX', () => {
    expect(assessRequest(approveTx(1n << 255n), ctx).verdict).toBe('block');
  });

  it('allows review of an exact approval', () => {
    const v = assessRequest(approveTx(10n * 10n ** 18n), ctx);
    expect(v.verdict).toBe('review');
    expect(v.title).toMatch(/exactly/i);
  });

  it('blocks setApprovalForAll(true), reviews false (revoke)', () => {
    const abi = [{ type: 'function', name: 'setApprovalForAll', stateMutability: 'nonpayable', inputs: [{ name: 'operator', type: 'address' }, { name: 'approved', type: 'bool' }], outputs: [] }] as const;
    const on = assessRequest({ method: 'eth_sendTransaction', params: [{ from: STRANGER, to: TOKEN, data: encodeFunctionData({ abi, functionName: 'setApprovalForAll', args: [SPENDER, true] }) }] }, ctx);
    const off = assessRequest({ method: 'eth_sendTransaction', params: [{ from: STRANGER, to: TOKEN, data: encodeFunctionData({ abi, functionName: 'setApprovalForAll', args: [SPENDER, false] }) }] }, ctx);
    expect(on.verdict).toBe('block');
    expect(off.verdict).toBe('review');
  });

  it('reviews a plain native transfer and shows the amount', () => {
    const v = assessRequest({ method: 'eth_sendTransaction', params: [{ from: STRANGER, to: SPENDER, value: '0x' + parseEther('0.1').toString(16) }] }, ctx);
    expect(v.verdict).toBe('review');
    expect(v.reasons.join(' ')).toMatch(/0\.1/);
  });
});

describe('firewall: signing methods', () => {
  it('blocks eth_sign blind signing', () => {
    expect(assessRequest({ method: 'eth_sign', params: [STRANGER, '0xdeadbeef'] }, ctx).verdict).toBe('block');
  });

  it('reviews personal_sign text, warns on hex that looks like a transaction', () => {
    const text = assessRequest({ method: 'personal_sign', params: ['0x' + Buffer.from('Sign in to Arcade').toString('hex'), STRANGER] }, ctx);
    expect(text.verdict).toBe('review');
    expect(text.decoded?.message).toBe('Sign in to Arcade');
    const hex = assessRequest({ method: 'personal_sign', params: ['0xf86c808504a817c800825208943535353535353535353535353535353535353535880de0b6b3a76400008080', STRANGER] }, ctx);
    expect(hex.verdict).toBe('block');
  });

  it('blocks EIP-7702 type-4 and authorizationList transactions', () => {
    expect(assessRequest({ method: 'eth_sendTransaction', params: [{ from: STRANGER, to: SPENDER, type: '0x4', authorizationList: [{ address: SPENDER }] }] }, ctx).verdict).toBe('block');
    expect(assessRequest({ method: 'eth_signAuthorization', params: [{ address: SPENDER }] }, ctx).verdict).toBe('block');
  });

  it('blocks unlimited Permit and Permit2 typed data', () => {
    const permit = {
      method: 'eth_signTypedData_v4',
      params: [STRANGER, JSON.stringify({ primaryType: 'Permit', domain: { name: 'USDT', verifyingContract: TOKEN }, message: { owner: STRANGER, spender: SPENDER, value: MAX.toString(), nonce: 0, deadline: 9999999999 } })],
    };
    expect(assessRequest(permit, ctx).verdict).toBe('block');
    const permit2 = {
      method: 'eth_signTypedData_v4',
      params: [STRANGER, JSON.stringify({ primaryType: 'PermitSingle', domain: { name: 'Permit2' }, message: { details: { token: TOKEN, amount: ((1n << 160n) - 1n).toString(), expiration: 9999999999, nonce: 0 }, spender: SPENDER, sigDeadline: 9999999999 } })],
    };
    expect(assessRequest(permit2, ctx).verdict).toBe('block');
  });

  it('reviews an exact Permit', () => {
    const permit = {
      method: 'eth_signTypedData_v4',
      params: [STRANGER, JSON.stringify({ primaryType: 'Permit', domain: { name: 'USDT', verifyingContract: TOKEN }, message: { owner: STRANGER, spender: SPENDER, value: (10n * 10n ** 18n).toString(), nonce: 0, deadline: 9999999999 } })],
    };
    expect(assessRequest(permit, ctx).verdict).toBe('review');
  });
});

describe('firewall: chains', () => {
  it('allows switching to BNB 56/97, blocks adding unknown chains', () => {
    expect(assessRequest({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x61' }] }, ctx).verdict).toBe('allow');
    expect(assessRequest({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x1' }] }, ctx).verdict).toBe('block');
    expect(assessRequest({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x1', rpcUrls: ['https://evil.example'] }] }, ctx).verdict).toBe('block');
  });
});
