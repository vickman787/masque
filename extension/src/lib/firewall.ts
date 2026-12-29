// Signature firewall: decode every signing request in the background and
// return a verdict before anything is signed. Block = drainer shape,
// review = show the plain-language preview, allow = safe to proceed.
import { decodeFunctionData, erc20Abi, formatEther, hexToString, isHex, type Address, type Hex } from 'viem';

export type Verdict = 'allow' | 'review' | 'block';

export interface Assessment {
  verdict: Verdict;
  title: string;
  reasons: string[];
  decoded?: {
    functionName?: string | undefined;
    spender?: Address | undefined;
    token?: Address | undefined;
    amount?: string | undefined;
    message?: string | undefined;
  };
  /** For a blocked unlimited approval: the exact amount we can offer instead. */
  exactRewrite?: { amount: string };
}

export interface FirewallContext {
  origin: string;
  strangerAddress: Address;
  strangerIndex: number;
  chainId: number;
}

const UNLIMITED = 1n << 255n;
const PERMIT2_UNLIMITED = (1n << 160n) - 1n;
const BNB_CHAINS = new Set([56, 97]);

const nftAbi = [
  { type: 'function', name: 'setApprovalForAll', stateMutability: 'nonpayable', inputs: [{ name: 'operator', type: 'address' }, { name: 'approved', type: 'bool' }], outputs: [] },
] as const;

const increaseAllowanceAbi = [
  { type: 'function', name: 'increaseAllowance', stateMutability: 'nonpayable', inputs: [{ name: 'spender', type: 'address' }, { name: 'addedValue', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
] as const;

function short(a: string): string {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function assessTransaction(tx: Record<string, unknown>, ctx: FirewallContext): Assessment {
  if (tx.type === '0x4' || tx.type === 4 || (Array.isArray(tx.authorizationList) && tx.authorizationList.length > 0)) {
    return {
      verdict: 'block',
      title: 'Account delegation blocked',
      reasons: ['This transaction would delegate your account to another contract (EIP-7702). Masque blocks delegation by default.'],
    };
  }

  const data = typeof tx.data === 'string' ? (tx.data as Hex) : undefined;
  const to = typeof tx.to === 'string' ? (tx.to as Address) : undefined;
  const value = typeof tx.value === 'string' ? BigInt(tx.value) : 0n;

  if (data && data.length > 10 && to) {
    try {
      const decoded = decodeFunctionData({ abi: [...erc20Abi, ...nftAbi, ...increaseAllowanceAbi], data });
      if (decoded.functionName === 'approve' || decoded.functionName === 'increaseAllowance') {
        const [spender, amount] = decoded.args as [Address, bigint];
        if (amount >= UNLIMITED) {
          return {
            verdict: 'block',
            title: 'Unlimited approval blocked',
            reasons: [
              `${new URL(ctx.origin).hostname} asked to spend ALL of this token, forever.`,
              `Spender ${short(spender)} · unknown`,
              'Your main wallet was never exposed. This site only knows this stranger.',
            ],
            decoded: { functionName: decoded.functionName, spender, token: to, amount: 'unlimited' },
            exactRewrite: { amount: (10n * 10n ** 18n).toString() },
          };
        }
        return {
          verdict: 'review',
          title: amount === 0n ? 'Revoke approval' : 'Approval: exactly the amount shown',
          reasons: [`Approves ${short(spender)} to spend exactly ${amount.toString()} base units of ${short(to)}.`],
          decoded: { functionName: decoded.functionName, spender, token: to, amount: amount.toString() },
        };
      }
      if (decoded.functionName === 'setApprovalForAll') {
        const [operator, approved] = decoded.args as [Address, boolean];
        return approved
          ? {
              verdict: 'block',
              title: 'Collection-wide approval blocked',
              reasons: [`This would let ${short(operator)} move every NFT in this collection, forever.`],
              decoded: { functionName: 'setApprovalForAll', spender: operator, token: to },
            }
          : {
              verdict: 'review',
              title: 'Revoke collection approval',
              reasons: [`Removes ${short(operator)}'s access to this collection.`],
              decoded: { functionName: 'setApprovalForAll', spender: operator, token: to },
            };
      }
      if (decoded.functionName === 'transfer' || decoded.functionName === 'transferFrom') {
        return {
          verdict: 'review',
          title: 'Token transfer',
          reasons: [`Decoded ${decoded.functionName} on ${short(to)}. Simulation runs before you confirm.`],
          decoded: { functionName: decoded.functionName, token: to },
        };
      }
    } catch {
      // Unknown calldata: fall through to generic review, labelled decoded-not-simulated upstream.
    }
    return {
      verdict: 'review',
      title: 'Review transaction',
      reasons: [`Contract call to ${short(to)}${value > 0n ? ` with ${formatEther(value)} BNB` : ''}. Decoded, not simulated yet.`],
      decoded: { token: to },
    };
  }

  return {
    verdict: 'review',
    title: 'Send BNB',
    reasons: [`Sends ${formatEther(value)} BNB to ${to ? short(to) : 'a new contract'}.`],
    decoded: { amount: value.toString() },
  };
}

function assessTypedData(params: unknown[]): Assessment {
  const raw = params[1];
  let parsed: { primaryType?: string; domain?: { name?: string; verifyingContract?: string }; message?: Record<string, unknown> };
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : (raw as typeof parsed);
  } catch {
    return { verdict: 'block', title: 'Unreadable typed data blocked', reasons: ['Masque could not decode this signature request, so it will not sign it.'] };
  }
  const msg = parsed.message ?? {};
  const spender = (msg.spender as Address | undefined) ?? undefined;

  if (parsed.primaryType === 'Permit') {
    const value = BigInt(String(msg.value ?? '0'));
    if (value >= UNLIMITED) {
      return {
        verdict: 'block',
        title: 'Unlimited permit blocked',
        reasons: [`This gasless permit would let ${spender ? short(spender) : 'an unknown spender'} spend ALL of this token.`],
        decoded: { functionName: 'Permit', spender, amount: 'unlimited' },
      };
    }
    return { verdict: 'review', title: 'Permit: exact amount', reasons: [`Gasless approval of exactly ${value.toString()} base units.`], decoded: { functionName: 'Permit', spender, amount: value.toString() } };
  }

  if (parsed.primaryType === 'PermitSingle' || parsed.primaryType === 'PermitBatch') {
    const details = (msg.details ?? {}) as { amount?: string; token?: Address };
    const amount = BigInt(String(details.amount ?? '0'));
    if (amount >= PERMIT2_UNLIMITED) {
      return {
        verdict: 'block',
        title: 'Unlimited Permit2 approval blocked',
        reasons: [`This Permit2 signature would let ${spender ? short(spender) : 'an unknown spender'} spend without limit.`],
        decoded: { functionName: parsed.primaryType, spender, amount: 'unlimited' },
      };
    }
    return { verdict: 'review', title: 'Permit2: exact amount', reasons: [`Permit2 approval of exactly ${amount.toString()} base units, with an expiry.`], decoded: { functionName: parsed.primaryType, spender, amount: amount.toString() } };
  }

  return {
    verdict: 'review',
    title: `Sign ${parsed.primaryType ?? 'typed data'}`,
    reasons: ['Check the spender and amount in the full request before signing.'],
    decoded: { functionName: parsed.primaryType, spender },
  };
}

export function assessRequest(req: { method: string; params?: unknown }, ctx: FirewallContext): Assessment {
  const params = Array.isArray(req.params) ? req.params : [];
  switch (req.method) {
    case 'eth_sign':
      return { verdict: 'block', title: 'Blind signing blocked', reasons: ['eth_sign signs data you cannot read. Masque never blind-signs.'] };
    case 'eth_signAuthorization':
    case 'wallet_signAuthorization':
      return { verdict: 'block', title: 'Account delegation blocked', reasons: ['This would delegate your account to another contract (EIP-7702).'] };
    case 'personal_sign': {
      const raw = String(params[0] ?? '');
      if (isHex(raw)) {
        try {
          const text = hexToString(raw as Hex);
          if (/^[\x20-\x7e\n\r\t]+$/.test(text)) {
            return { verdict: 'review', title: 'Sign message', reasons: ['This site asks you to sign the text below.'], decoded: { message: text } };
          }
        } catch { /* fall through */ }
        return { verdict: 'block', title: 'Suspicious signature blocked', reasons: ['This looks like a transaction disguised as a message. Masque will not sign it.'] };
      }
      return { verdict: 'review', title: 'Sign message', reasons: ['This site asks you to sign the text below.'], decoded: { message: raw } };
    }
    case 'eth_signTypedData_v4':
    case 'eth_signTypedData_v3':
      return assessTypedData(params);
    case 'eth_sendTransaction':
      return assessTransaction((params[0] ?? {}) as Record<string, unknown>, ctx);
    case 'wallet_switchEthereumChain': {
      const chainId = parseInt(String((params[0] as { chainId?: string })?.chainId ?? '0'), 16);
      return BNB_CHAINS.has(chainId)
        ? { verdict: 'allow', title: 'Switch network', reasons: [`BNB Chain ${chainId === 56 ? 'mainnet' : 'testnet'}.`] }
        : { verdict: 'block', title: 'Network not supported', reasons: ['Masque only connects to BNB Chain mainnet (56) and testnet (97).'] };
    }
    case 'wallet_addEthereumChain': {
      const chainId = parseInt(String((params[0] as { chainId?: string })?.chainId ?? '0'), 16);
      return BNB_CHAINS.has(chainId)
        ? { verdict: 'allow', title: 'BNB Chain already built in', reasons: ['No need to add it.'] }
        : { verdict: 'block', title: 'Unknown network blocked', reasons: ['A site tried to add a network with its own RPC endpoint. Masque only uses built-in BNB networks.'] };
    }
    default:
      return { verdict: 'review', title: req.method, reasons: ['Unrecognised request. Review carefully.'] };
  }
}
