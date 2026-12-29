import { IYieldTokenInteractor, Address, PreparedTransaction, IYieldRouterInteractor, IPoolSessionYieldDeposit, IPoolSessionYieldWithdraw, IPoolSessionYieldEarned, PoolSessionConfig, RelayerChainDetails, IPoolSessionDeposit, INoteManager, IKeystoreManager, INoteComputationService, ITransactOrchestrator, ILogger, Hex, PublicKey, HTTPClientConfig, LeafCacheSeed, Secret, RelayerInfo, CircuitManifest, IRPCInteractor, ReadContractParams, FinalizedBlockResult, TxReceipt, GetLogsParams, DecodedEventLog, NoteDiscoveryService, NoteEvent, DiscoveredNote, ISwapChainAdapter, SwapRouting, ParsedApprovalTx, SwapThenCallParams, ISwapQuoteProvider, ISwapAndDepositQuoteProvider, SwapStatusRequest, SwapStatusResult, SwapQuoteRequest, SwapQuoteResult, SwapAndDepositQuoteRequest, SwapAndDepositQuoteResult, AbstractCryptoService, KeyPair, DeriveFromSignatureConfig, DerivedKeyMaterial, AbstractProofService, EVMProof, ProofResult, IRelayerInteractor, RelayerInteractorConfig, RelayerInteractorDependencies, RelayerEndpoint, TransferQuoteParams, TransferRelayerQuote, WithdrawalQuoteParams, WithdrawalRelayerQuote, BatchWithdrawalQuoteParams, BatchWithdrawalRelayerQuote, TransferRelayParams, WithdrawalRelayParams, RegisterKeystoreRelayParams, RegisterAndWithdrawalRelayParams, RelayAndAnnounceRelayParams, SwapQuoteParams, SwapRelayerQuote, UncommittedQuote, SwapRelayParams, BatchWithdrawalRelayParams, PoolSession, ICryptoService, SwapExecutorAddresses, IHashService, IMerkleService, IHTTPClient, IEntrypointInteractor, IKeystoreInteractor, IPoolVaultInteractor, IASPRegistryInteractor, IASPDataProvider, IASPClient, ICircuitArtifacts, ICacheStore, IGroth16Prover, IProofService, IWitnessPreparationService, IStorageService, EncryptedStorageServiceConfig, IWalletInteractor, INoteStorageAdapter, IPaymentRequestStorageAdapter, INoteDiscoveryService, IPaymentRequestService, IYieldRouterCodec, YieldDeploymentConfig, PoolSessionYieldDeposit, PoolSessionYieldDepositDependencies, PoolSessionYieldEarned, PoolSessionYieldEarnedDependencies, PoolSessionYieldWithdraw, PoolSessionYieldWithdrawDependencies, IAddressEqualityComparator, IAddressFieldConverter, IContextHashService, NoteData, TransactParams, IPayoutRoutingCodec, DecodedPayoutRouting, IPreparedTxVerifier, PreparedTxOperation, PreparedTxVerification, IRelayBatchCodec, RelayBatchEncodeItem, TxLog, PoolSessionDependencies, IEntrypointChainAdapter, ContractInteractorConfig, ContractInteractorWriteDependencies, AssetConfig, EntrypointInteractor, IPoolVaultChainAdapter, PoolVaultInteractorDependencies, Hash, TransactedEvent, DepositedEvent, RagequitEvent, PoolVaultInteractor, IKeystoreChainAdapter, KeystoreInteractorDependencies, Eip712TypedData, RelayedRegistrationAuthorization, KeystoreInteractor, ContractInteractorReadDependencies, YieldQuote, PrepareDepositResult, YieldDepositForRecipient, YieldSwapDepositTarget } from '@privacy-pools-v2/core-sdk';
export * from '@privacy-pools-v2/core-sdk';
import { Chain, PublicClient, WalletClient, Transport, Account, Abi, ContractFunctionName, ContractFunctionArgs, ContractFunctionReturnType, Hex as Hex$1 } from 'viem';
import { S as ScanCredentials } from './scan-CT8Da9R-.cjs';
import z, { z as z$1 } from 'zod';

/**
 * Read-only interactions with the ppUSDC (`PPYieldToken`) ERC-4626 share wrapper.
 *
 * Core-sdk's {@link IYieldTokenInteractor} (reads used to size deposits and value notes) plus the
 * EVM-only direct `redeem` exit to the aToken.
 */
interface IPPYieldTokenInteractor extends IYieldTokenInteractor<Address> {
    /**
     * Encodes a direct wrapper `redeem(shares, receiver, owner)` — the always-available exit that
     * pays out the aToken (aUSDC) and never calls Aave. Requires the caller to hold `shares` of
     * ppUSDC in `owner` (e.g. after a ragequit unshields the note). Does not send.
     *
     * @param shares - ppUSDC shares to redeem, raw 18-decimal integer.
     * @param receiver - Address to receive the aUSDC. Must be non-zero.
     * @param owner - Address that holds the shares (whose allowance/balance is spent). Must be non-zero.
     * @returns A prepared transaction ready for submission.
     * @throws {YieldSessionBaseError}
     */
    encodeRedeem(shares: bigint, receiver: Address, owner: Address): PreparedTransaction;
}

/**
 * Encode surface for the `PPYieldTokenZap` — the stateless wrap/unwrap helper. Phase 1 exposes the
 * loose-ppShare→underlying exit (`redeemToUnderlying`), the one-call path a holder of loose ppUSDC
 * (notably after a ragequit) uses to get back to USDC without receiving the raw aToken.
 */
interface IPPYieldTokenZapInteractor {
    /**
     * Returns the zap contract address.
     *
     * @returns The zap contract address.
     */
    getAddress(): Address;
    /**
     * Encodes `PPYieldTokenZap.redeemToUnderlying(shares, receiver)`: unwrap `shares` loose ppUSDC to the
     * underlying (USDC) and send it to `receiver`.
     *
     * @param shares - The ppUSDC shares to redeem.
     * @param receiver - The address to receive the underlying.
     * @returns The prepared transaction (to/data/value).
     * @throws {ContractInteractorBaseError}
     */
    encodeRedeemToUnderlying(shares: bigint, receiver: Address): PreparedTransaction;
}

/**
 * Read-only interactions with the combined `PPRouter` (wraps USDC<->ppUSDC and shields/unshields
 * via the pool): core-sdk's {@link IYieldRouterInteractor} over Aave. `quoteWithdraw` redeems
 * ppUSDC to the aToken, ~1:1 with the underlying; `supplyBufferUnits` is the zap's constant
 * {@link ZAP_SUPPLY_BUFFER_UNITS}.
 */
type IPPRouterInteractor = IYieldRouterInteractor<Address>;

/**
 * Configuration for one Aave-yield (ppUSDC) deployment: the combined `PPRouter`, the ERC-4626
 * share wrapper (`ppUSDC` / `PPYieldToken`) that is the shielded asset, and the underlying ERC-20
 * (e.g. USDC) the user actually holds.
 *
 * Privacy Pools shields the *shares* (ppUSDC); the user deposits/withdraws the *underlying* (USDC).
 * The router bridges the two on the way in and out — see {@link IPPRouterInteractor}.
 */
interface YieldDeployment {
    /** Combined router that wraps USDC<->ppUSDC and shields/unshields via the pool. */
    ppRouter: Address;
    /** Use the payable native deposit entry. Supplied by configuration, not relayer details. */
    nativeMode?: boolean;
    /**
     * `PPYieldTokenZap` — the stateless wrap/unwrap helper. Optional: only the loose-ppShare→underlying
     * exit (`PPYieldTokenZapInteractor.encodeRedeemToUnderlying`, e.g. after a ragequit) needs it; the
     * shield/unshield deposit/withdraw flows route through `ppRouter`.
     */
    zap?: Address;
    /** ERC-4626-style yield-bearing wrapper share token (the shielded asset). */
    ppUSDC: Address;
    /** Decimals of the ppUSDC share token (always 18 for the current wrapper). */
    ppUSDCDecimals: number;
    /** Underlying ERC-20 the user holds/approves (the Aave-supplied asset, e.g. USDC). */
    underlying: Address;
    /** Underlying decimals (USDC = 6). */
    underlyingDecimals: number;
    /** Human label for the underlying (e.g. "USDC"). */
    underlyingSymbol: string;
    /** Optional headline APY source for UI display (informational only, e.g. "Aave"). */
    apyLabel?: string;
}
/**
 * `createEvmPoolSession`'s config: core-sdk's generic {@link PoolSessionConfig}, plus the
 * Aave-yield deployment(s) — dropped from core-sdk's own config type since yield is a specific EVM
 * smart-contract product feature, not a general chain capability (see
 * `PoolSessionConfig.buildChainExtensions`'s own doc). One namespace is built per deployment;
 * `yieldDeployment` (single) stays supported and comes first, `yieldDeployments` adds the rest —
 * the same share configured twice (by address) is a configuration error, not a silent override.
 */
type EvmPoolSessionConfig = PoolSessionConfig & {
    /** A single Aave-yield (ppUSDC) deployment to expose as `session.yield`. */
    yieldDeployment?: YieldDeployment;
    /** Additional Aave-yield deployments, each its own {@link YieldSessions} entry in `session.yields`. */
    yieldDeployments?: YieldDeployment[];
    /**
     * Share targets from the DESTINATION chain's session (`destinationSession.yields`): lets a
     * cross-chain reshield fund a yield-share output there. Each must be bound to
     * `destinationChainId`, else construction throws.
     */
    destinationYieldDepositTargets?: YieldDepositTarget[];
    /** `/v1/details` answers already fetched (`PoolSessionBuilder.withRelayerDetails`); seeds the cross-chain reshield's relayer-cap check. */
    relayerChainDetails?: RelayerChainDetails[];
};
/**
 * The optional yield namespace exposed on a {@link PoolSession} when a `yieldDeployment` is
 * configured: the two yield sessions plus the underlying interactors (for note valuation and the
 * direct aUSDC redeem).
 */
interface YieldSessions {
    /** Chain the deployment lives on: a swap flow accepts a share target only from its own chain
     *  (the DESTINATION chain for a cross-chain reshield). */
    chainId: number;
    /** The deployment these sessions serve; the key {@link PoolSession.yieldFor} matches on. */
    deployment: YieldDeployment;
    /** Deposit flow: USDC -> ppUSDC + shield. */
    deposit: IPoolSessionYieldDeposit;
    /** Withdraw flow: shielded ppUSDC -> USDC to a recipient. */
    withdraw: IPoolSessionYieldWithdraw;
    /**
     * Yield earned on this share position, from the two public ASP feeds the consumer fetches
     * on its own cadence (see {@link IYieldFeedProvider}) plus the live `exchangeRate()`.
     */
    earned: IPoolSessionYieldEarned;
    /** ppUSDC ERC-4626 interactor (reads + `encodeRedeem` aUSDC exit). */
    token: IPPYieldTokenInteractor;
    /** Router interactor (sizing quotes). */
    router: IPPRouterInteractor;
}
/** A configured share target with deposit sizing bound to its chain. Accepts a session.yields entry. */
type YieldDepositTarget = Pick<YieldSessions, "chainId" | "deployment" | "deposit">;
/** Configuration for {@link EvmPoolSessionYieldDeposit} construction. */
interface EvmPoolSessionYieldDepositConfig {
    /** The yield deployment (router, ppUSDC, and underlying addresses). */
    deployment: YieldDeployment;
    /** Base deposit session used to build the standard ppUSDC deposit proof. */
    deposit: IPoolSessionDeposit;
    /** Router interactor used to size the deposit spend cap. */
    router: IPPRouterInteractor;
    /**
     * Reads the owner's current underlying allowance for `spender`, so `prepareDeposit` can
     * plan a zero reset on a residual (vuln-mining #28). Optional: without it the allowance
     * is assumed zero and a single `approve(router, maxUnderlyingIn)` is emitted, as before.
     */
    allowanceOf?: (spender: Address) => Promise<bigint>;
    /** ppUSDC interactor used to estimate shares from an underlying budget. */
    yieldToken: IPPYieldTokenInteractor;
}
/** Configuration for {@link EvmPoolSessionYieldWithdraw} construction. */
interface EvmPoolSessionYieldWithdrawConfig {
    /** The yield deployment (router, ppUSDC, and underlying addresses). */
    deployment: YieldDeployment;
    /** Transact orchestrator used to build the standard withdraw (PoolVault.transact) proof. */
    orchestrator: ITransactOrchestrator;
    /** Router interactor used to size the recipient slippage floor. */
    router: IPPRouterInteractor;
}
/** Configuration for {@link EvmPoolSessionYieldEarned} construction. */
interface EvmPoolSessionYieldEarnedConfig {
    /** The yield deployment whose share is valued. */
    deployment: YieldDeployment;
    /** Source of the wallet's notes. */
    noteManager: INoteManager;
    /** Source of the nullifying key that finds the wallet's spends among the events. */
    keystoreManager: IKeystoreManager;
    /** Computes nullifiers. */
    noteComputationService: INoteComputationService;
    /** Reads the live `exchangeRate()`. The only request `compute` makes. */
    yieldToken: IPPYieldTokenInteractor;
}
/** Configuration for {@link EvmYieldRouterCodec} construction. */
interface EvmYieldRouterCodecConfig {
    /** Use the payable native deposit entry (`depositExactSharesNative`, cap sent as `msg.value`). */
    nativeMode?: boolean;
    /**
     * Reads the owner's current underlying allowance for `spender`, so funding can plan a zero
     * reset on a residual (vuln-mining #28). Without it the allowance is assumed zero.
     */
    allowanceOf?: (spender: Address) => Promise<bigint>;
}

/** Configuration for ViemRPCInteractor. */
interface ViemRPCInteractorConfig {
    publicClient: PublicClient;
    /**
     * Block-range size for each `eth_getLogs` chunk inside
     * `getLogsPaginated`. Must be strictly positive. Defaults to
     * `DEFAULT_LOGS_CHUNK_BLOCKS` when omitted. Sized per-instance because
     * RPC providers cap the range differently (Alchemy/Infura free tier:
     * 10k blocks; some private nodes go higher or lower).
     */
    chunkSize?: bigint;
    /**
     * Floor for `eth_getLogs` scans: every log query starts no earlier than this block. Set it to
     * the contracts' deployment block so historical scans (state-tree/note reconstruction) don't
     * sweep the whole chain from 0 — essential on a fork or L2, where blocks before the deployment
     * are either archive-gated (403 on free RPCs) or simply irrelevant. Omitted = scan from 0.
     */
    minFromBlock?: bigint;
}
/** Configuration for creating a ViemRPCInteractor with an internally-managed PublicClient. */
interface CreateViemRPCInteractorConfig {
    /** The RPC endpoint URL (e.g. "https://eth.llamarpc.com"). */
    rpcUrl: string;
    /** Optional chain definition for chain-aware features. */
    chain?: Chain;
    /** {@link ViemRPCInteractorConfig.minFromBlock} — floor for `eth_getLogs` scans. */
    minFromBlock?: bigint;
}
/** Optional dependencies for ViemRPCInteractor (logger). */
interface ViemRPCInteractorDependencies {
    /** Logger used for per-chunk debug output in `getLogsPaginated`, rate-limit retries, and bisection events. */
    logger?: ILogger;
}

/** Minimal EIP-1193 provider interface for sending transactions. */
interface EIP1193Provider {
    request(args: {
        method: string;
        params?: readonly unknown[] | object;
    }): Promise<unknown>;
}
/** Configuration for the {@link EIP1193WalletInteractor} service. */
interface EIP1193WalletInteractorConfig {
    /** An EIP-1193-compatible provider (e.g., MetaMask, WalletConnect). */
    provider: EIP1193Provider;
    /**
     * Optional. The chain every transaction from this interactor must go out on.
     *
     * A provider's active network changes whenever the user switches it, so a session that
     * checked the chain once at build time can still send to the same address on a different
     * chain. When set, the chain is re-read immediately before each send and the transaction
     * is refused on a mismatch. When omitted, behaviour is unchanged.
     */
    expectedChainId?: number;
}
/** Configuration for {@link ViemWalletInteractor}. */
interface ViemWalletInteractorConfig {
    /** A viem WalletClient with an account attached. */
    walletClient: WalletClient<Transport, Chain, Account>;
    /**
     * Optional. The chain every transaction from this interactor must go out on — see
     * {@link EIP1193WalletInteractorConfig.expectedChainId}. Both the chain configured on the
     * client (which is what a local account signs against) and the chain the client's
     * transport reports are checked before each send. When omitted, behaviour is unchanged.
     */
    expectedChainId?: number;
}

/**
 * Declarative persistent-storage selector for `NoteManager`.
 *
 * The builder translates this into an `IStorageService` + `NoteStorageAdapter`
 * pair internally. Integrators who need a custom storage backend can bypass
 * this and supply their own via `.withStorageService()` or
 * `.withNoteStorageAdapter()`.
 */
type PersistentStorageConfig = {
    /** File-backed storage (Node.js only). */
    type: "file";
    /** Directory where the JSON file is stored. Created if absent. */
    dirPath: string;
    /** Filename (without extension). Defaults to `"privacy-pool-notes"`. */
    filename?: string;
} | {
    /** Browser `window.localStorage`-backed storage. */
    type: "local";
    /** Key prefix. Defaults to `"privacy-pool"`. */
    prefix?: string;
} | {
    /** Ephemeral in-memory storage (lost on process exit — primarily for tests). */
    type: "memory";
};
/**
 * Declarative wallet interactor selecto for `ContractInteractors`.
 *
 * The builder translates this into a `IWalletInteractor`
 * Integrators who need a custom wallet interactor can bypass
 * this and supply their own via `.withWalletInteractor()
 */
type WalletInteractorConfig = {
    type: "viem";
    walletClient: WalletClient<Transport, Chain, Account>;
} | {
    type: "EIP1193";
    provider: EIP1193Provider;
};
/**
 * Canonical Privacy Pools V2 contract addresses for a given chain.
 *
 * Stored in the {@link DEPLOYMENTS} map keyed by chainId so
 * `PoolSessionBuilder` can derive all on-chain targets from `chainId` alone.
 */
interface DeploymentAddresses {
    /** PoolVault contract address. */
    poolAddress: Address;
    /** Entrypoint contract address. */
    entrypointAddress: Address;
    /** Keystore contract address. */
    keystoreAddress: Address;
    /** ASP registry contract address (used by the IPFS ASP data provider). */
    aspRegistryAddress: Address;
    /** RelaySwaps processor contract — used as the canonical router allowlist source. */
    relaySwapsAddress: Address;
}
/** Pre-derived key material required to initialize a `PoolSession`. */
interface ProtocolKeys {
    /** Private nullifying key used to derive nullifiers when spending notes. */
    privateNullifyingKey: Secret;
    /** Private revocable key used for authorization updates. */
    privateRevocableKey: Secret;
    /** Rotation index `n` matching `privateRevocableKey`, as 0x-prefixed hex. Pass `"0x0"` for a fresh account. */
    revocableKeyIndex: Hex;
    /** Private viewing key used to decrypt incoming note payloads. */
    viewingPrivateKey: Secret;
    /** Public viewing key published on-chain so others can encrypt notes for this account. */
    viewingPublicKey: PublicKey;
}
/**
 * Fields shared between {@link PoolSessionBuilderConfig} and
 * {@link PoolSessionSimpleConfig}. Every field listed here has the same
 * required/optional status in both variants — fields that flip between
 * required and optional live on the composing types instead.
 */
interface PoolSessionBuilderBaseConfig {
    /** Chain ID the session operates on. */
    chainId: number;
    /** JSON-RPC endpoint URL used by all contract interactors. */
    rpcUrl: string;
    /** Account owner's Ethereum address. */
    ownerAddress: Address;
    /** On-chain contract addresses for the target chain. When omitted, resolved from `DEPLOYMENTS[chainId]`. */
    deployment?: DeploymentAddresses;
    /** Earliest block to scan for contract events. Skips empty blocks before deployment. When omitted, scans from block 0. */
    deploymentBlock?: Hex;
    /** Optional ASP public key. When omitted, `ASPClient` fetches it from the provider on first use. */
    aspPublicKey?: PublicKey;
    /** Optional logger shared across all services and sub-sessions. */
    logger?: ILogger;
    /** Optional HTTP client configuration (timeouts, retries, default headers). */
    httpClientConfig?: HTTPClientConfig;
    /** Optional persistent-storage selector for `NoteManager`. Mutually exclusive with `.withStorageService()` / `.withNoteStorageAdapter()`. */
    persistentStorage?: PersistentStorageConfig;
    /** Optional wallet interactor selector. Mutually exclusive with `.withWalletInteractor() */
    walletInteractor?: WalletInteractorConfig;
    /**
     * Optional destination chain ID for `PoolSessionReshieldCrosschain`. When
     * provided, the builder wires a second Entrypoint interactor (its own RPC
     * connection — see `destinationRpcUrl`) so the session can validate and
     * target the destination chain's pool deployment. Omitted by default —
     * `reshieldCrosschain` is unavailable unless both this and
     * `destinationRpcUrl` are supplied.
     */
    destinationChainId?: number;
    /** JSON-RPC endpoint URL for `destinationChainId`. Required when `destinationChainId` is supplied. */
    destinationRpcUrl?: string;
    /** On-chain contract addresses for `destinationChainId`. When omitted, resolved from `DEPLOYMENTS[destinationChainId]`. */
    destinationDeployment?: DeploymentAddresses;
    /**
     * Optional source-chain attachment for cross-chain swap-and-deposit: the input
     * token, its approval, and the LiFi transaction execute on this chain while the
     * deposit lands in the session's pool. All fields are explicit — the wallet must
     * be connected to `chainId`, and `relaySwapsAddress` is that chain's RelaySwaps
     * deployment (its `approvedRouters` vets the LiFi contracts the wallet will
     * approve and call). Omitted → `swapAndDeposit` is same-chain only.
     */
    sourceChain?: {
        chainId: number;
        rpcUrl: string;
        walletInteractor: WalletInteractorConfig;
        relaySwapsAddress: Address;
    };
    /**
     * Pre-warms `KeystoreInteractor`'s leaf-scan cache from a previously
     * exported snapshot (see `PoolSession.exportKeystoreLeafCache()`) so the
     * first scan is a delta-fetch instead of a full from-`deploymentBlock`
     * scan. Ignored when a `KeystoreInteractor` override is supplied via
     * `.withKeystoreInteractor()` — the override already owns its own cache
     * state. The SDK never persists this itself; loading/saving the seed is
     * entirely the caller's concern.
     */
    keystoreLeafCacheSeed?: LeafCacheSeed;
    /** Same as `keystoreLeafCacheSeed`, for `PoolVaultInteractor`'s state-tree leaf cache. Ignored when a `PoolVaultInteractor` override is supplied via `.withVaultInteractor()`. */
    stateLeafCacheSeed?: LeafCacheSeed;
}
/**
 * Minimal config consumed by `PoolSessionBuilder.fromConfig(config)`.
 *
 * Contract addresses are derived from `chainId` via the `DEPLOYMENTS`
 * constant — integrators never pass raw addresses. Any dependency can be
 * overridden through the builder's fluent `.withX()` methods.
 */
type PoolSessionBuilderConfig = PoolSessionBuilderBaseConfig & {
    /** Pre-derived key material. Not required when a `KeystoreManager` override is supplied via `.withKeystoreManager()`. */
    protocolKeys?: ProtocolKeys;
    /** HTTP ASP base URL. Not required when an `AspClient` / `AspDataProvider` override is supplied, or when `ipfsGatewayUrl` is provided. */
    aspUrl?: string;
    /** Known relayers for submitting transfer/withdraw transactions. Not required when a `RelayerInteractor` override is supplied. Must contain at least one entry when supplied. */
    relayers?: RelayerInfo[];
    /** Optional filesystem path for `LocalCircuitArtifacts`. Mutually exclusive with `circuitGatewayUrls`. Not required when a `CircuitArtifacts` override is supplied. */
    circuitArtifactsDir?: string;
    /** Optional IPFS gateway URLs for `IpfsCircuitArtifacts`. Tried in order on fetch failure. Mutually exclusive with `circuitArtifactsDir`. Not required when a `CircuitArtifacts` override is supplied. */
    circuitGatewayUrls?: string[];
    /** Per-circuit CID manifest for `IpfsCircuitArtifacts`. Required on the IPFS path — there is no silent default (audit M-11): pass `DEFAULT_CIRCUIT_MANIFEST` explicitly to use the SDK-shipped pins, accepting that proof correctness is then tied to the SDK package version. */
    circuitManifest?: CircuitManifest;
    /** Optional IPFS gateway URL for `IpfsASPDataProvider`. When provided (without an `AspDataProvider` override), the builder uses the IPFS ASP data provider instead of HTTP. */
    ipfsGatewayUrl?: string;
};
/**
 * Narrowed config for the one-call `PoolSessionBuilder.create(config)` path.
 *
 * The simple path has no fluent `.withX()` overrides available, so every
 * dependency that the builder would otherwise resolve from an override MUST
 * come from config. Compared to {@link PoolSessionBuilderConfig}:
 *
 * - `protocolKeys`, `relayers` are required.
 * - Exactly one of `aspUrl` / `ipfsGatewayUrl` must be present (XOR).
 * - Exactly one of `circuitArtifactsDir` / `circuitGatewayUrls` must be
 *   present. The IPFS arm also requires `circuitManifest` — there is no
 *   silent default (audit M-11): pass `DEFAULT_CIRCUIT_MANIFEST` explicitly
 *   to use the SDK-shipped pins, accepting that proof correctness is then
 *   tied to the SDK package version.
 * - `deployment` stays optional — `DEPLOYMENTS[chainId]` is the fallback.
 */
type PoolSessionSimpleConfig = PoolSessionBuilderBaseConfig & {
    /** Pre-derived key material. */
    protocolKeys: ProtocolKeys;
    /** Known relayers for submitting transfer/withdraw transactions. Must contain at least one entry. */
    relayers: RelayerInfo[];
} & ({
    aspUrl: string;
    ipfsGatewayUrl?: never;
} | {
    aspUrl?: never;
    ipfsGatewayUrl: string;
}) & ({
    /** Filesystem path for `LocalCircuitArtifacts`. */
    circuitArtifactsDir: string;
    circuitGatewayUrls?: never;
    circuitManifest?: never;
} | {
    /** IPFS gateway URLs for `IpfsCircuitArtifacts`. */
    circuitArtifactsDir?: never;
    circuitGatewayUrls: string[];
    /** Per-circuit CID manifest. See {@link PoolSessionBuilderConfig.circuitManifest} for why this is required. */
    circuitManifest: CircuitManifest;
});

/**
 * Configuration for the LiFi swap quote provider.
 */
interface LiFiSwapQuoteProviderConfig {
    /** Integrator identifier sent with LiFi API requests. */
    integrator?: string;
    /** Fee percentage to include in LiFi quotes. */
    fee?: number;
    /** LiFi API base URL. Defaults to "https://li.quest/v1". */
    apiUrl?: string;
    /** LiFi API key for authenticated access. */
    apiKey?: string;
    /**
     * Bridges LiFi may use for a CROSS-CHAIN quote (LiFi bridge keys, e.g.
     * `["across"]`). Unset lets LiFi choose. Same-chain quotes are never
     * restricted. Use it to keep routes off a bridge whose extra native fee the
     * flow does not fund (Stargate's LayerZero fee on a native-token input).
     */
    allowBridges?: string[];
}
/**
 * Optional dependencies for the LiFi swap quote provider.
 */
interface LiFiSwapQuoteProviderDependencies {
    logger?: ILogger;
    /**
     * The fetch every LiFi request goes through: quotes, contract-call quotes
     * and status. Defaults to the global `fetch`. A host passes its own to send
     * LiFi traffic over a proxy or an anonymizing network.
     */
    fetch?: typeof fetch;
}

interface ViemReadContractParams<TAbi extends Abi, TFunctionName extends ContractFunctionName<TAbi, "pure" | "view">> {
    address: Address;
    abi: TAbi;
    functionName: TFunctionName;
    args?: ContractFunctionArgs<TAbi, "pure" | "view", TFunctionName>;
}
/** Viem-backed implementation of {@link IRPCInteractor}. */
declare class ViemRPCInteractor implements IRPCInteractor {
    /**
     * Creates a ViemRPCInteractor with an internally-managed PublicClient.
     *
     * @param config - RPC URL and optional chain.
     * @returns A new ViemRPCInteractor instance.
     * @throws {InvalidRpcUrl} When the RPC URL is malformed or uses an unsupported protocol.
     * @throws {InvalidChain} When the chain config is invalid or unsupported.
     */
    static create(config: CreateViemRPCInteractorConfig, deps?: ViemRPCInteractorDependencies): ViemRPCInteractor;
    private readonly publicClient;
    private readonly chunkSize;
    private readonly minFromBlock;
    private readonly logger?;
    constructor(config: ViemRPCInteractorConfig, deps?: ViemRPCInteractorDependencies);
    /** Floors a requested log-scan start block at the configured {@link minFromBlock}. */
    private floorFromBlock;
    /**
     * @inheritdoc IRPCInteractor.readContract
     * @throws {InvalidContractAddress} When the contract address is invalid.
     * @throws {InvalidABIFunctionName} When the function name is not found in the ABI.
     * @throws {ContractReadError} When the contract read fails.
     */
    readContract<const TAbi extends Abi, TFunctionName extends ContractFunctionName<TAbi, "pure" | "view">>(params: ViemReadContractParams<TAbi, TFunctionName>): Promise<ContractFunctionReturnType<TAbi, "pure" | "view", TFunctionName>>;
    readContract(params: ReadContractParams): Promise<unknown>;
    /**
     * @inheritdoc IRPCInteractor.getBlockNumber
     *
     * Always asks the node: viem otherwise caches the head for the client's `cacheTime`
     * (4 s by default), and a scan bounded by a cached head misses the blocks a caller
     * just waited for — a note deposited or a key rotated in the last few seconds.
     * @throws {GetBlockNumberError} When the RPC call fails.
     */
    getBlockNumber(): Promise<Hex>;
    /**
     * @inheritdoc IRPCInteractor.getFinalizedBlockNumber
     *
     * Never throws. A provider that does not serve the `finalized` tag is an
     * ordinary configuration, not an error, and it must not be able to fail the
     * whole discovery pass that asks for the boundary.
     *
     * Classification is deliberately conservative: `unsupported` only on wording
     * that actually indicates the node does not know the tag, and `unavailable` for
     * everything else. Guessing wrong toward `unsupported` is the harmful direction
     * — it hands a caller a weaker rule on the strength of one failed request, which
     * is exactly what anyone able to induce a timeout would want.
     */
    getFinalizedBlockNumber(): Promise<FinalizedBlockResult>;
    /**
     * @inheritdoc IRPCInteractor.waitForTransactionReceipt
     * @throws {WaitForReceiptError} When the RPC call fails.
     */
    waitForTransactionReceipt(hash: Hex): Promise<TxReceipt>;
    /**
     * @inheritdoc IRPCInteractor.getLogs
     * @throws {InvalidContractAddress} When the contract address is invalid.
     * @throws {EventReadError} When the log fetch fails.
     */
    getLogs(params: GetLogsParams): Promise<DecodedEventLog[]>;
    /**
     * @inheritdoc IRPCInteractor.getLogsPaginated
     * @throws {InvalidContractAddress} When the contract address is invalid.
     * @throws {EventReadError} When a chunk fails for a reason that bisection cannot resolve.
     */
    getLogsPaginated(params: GetLogsParams): Promise<DecodedEventLog[]>;
    /**
     * Fetches logs for `[start, end]` (with rate-limit retry via
     * {@link getLogsWithRateLimitRetry}) and appends them to `out`. On a
     * provider response-cap error (`LimitExceededRpcError`,
     * `InvalidParamsRpcError` preserved on `EventReadError.cause`), bisects
     * the range and retries each half. Bottoms out at a one-block range.
     *
     * Any other error propagates immediately — bisection cannot fix
     * transport, auth, or method errors.
     */
    private fetchRangeWithShrink;
    /**
     * Calls `getLogs` and retries on HTTP 429 with linear backoff
     * (`RATE_LIMIT_RETRY_BASE_MS * attempt`). Gives up after
     * {@link MAX_RATE_LIMIT_RETRIES} retries and rethrows the last error.
     * Non-429 errors propagate on the first attempt.
     */
    private getLogsWithRateLimitRetry;
    /**
     * Returns true when an error from `getLogs` is one of the viem RPC error
     * classes that providers use to signal block-range / response-size limits.
     * `EventReadError` preserves the upstream viem error on `.cause`.
     *
     * - `LimitExceededRpcError` (-32005): Infura emits this for "query returned
     *   more than X results" and similar caps.
     * - `InvalidParamsRpcError` (-32602): Alchemy emits this for "block range
     *   is too wide" / "Log response size exceeded".
     *
     * Other classes (`InvalidRequestRpcError`, `InternalRpcError`,
     * `HttpRequestError`) are deliberately not bisected on — they signal
     * malformed requests or transport failures rather than provider caps, and
     * retrying with a smaller window cannot resolve them.
     */
    private static isProviderLimitError;
    /**
     * Returns true when the upstream viem error preserved on `EventReadError.cause`
     * is an `HttpRequestError` with HTTP status 429 (rate limit). Used by
     * `fetchRangeWithShrink` to distinguish rate-limit errors (retry the same
     * range after a sleep) from response-cap errors (bisect the range).
     */
    private static isRateLimitError;
    private validateFunctionInAbi;
}

/**
 * EVM `NoteDiscoveryService` — adds `scanStealthDeposits` (ERC-5564 stealth-address deposit
 * scanning), the one discovery mode core-sdk's own `NoteDiscoveryService` deliberately omits
 * (see its own doc comment): the stealth address is *computed* via secp256k1 point addition,
 * bound to a pinned Announcer contract, so it's inherently EVM-shaped, not a generic chain
 * capability. Reuses `decryptNotePayload`/`computeNoteCommitment` from the base class rather
 * than duplicating commitment computation.
 */
declare class EvmNoteDiscoveryService extends NoteDiscoveryService<Address> {
    /**
     * @inheritdoc INoteDiscoveryService.scanStealthDeposits
     */
    scanStealthDeposits(events: NoteEvent[], credentials: ScanCredentials): DiscoveredNote[];
    /**
     * Attempts to match a Note event's `noteData.data` against a stealth scan (see
     * `scanStealthDeposits`). `event.ephemeralPubKey`/`event.encryptedPayload` are core-sdk's
     * own generic split of the raw on-chain `data` bytes at a fixed 32-byte offset
     * (`decodeNoteData`), reconstructed back into the original bytes here, since the stealth
     * payload's own layout (`depositPayload.ts`) is unrelated to that split and must be parsed
     * from the whole, undivided `data`.
     *
     * `match.encryptedNoteSecret` carries the same encrypted, versioned NotePayload RLP blob
     * `decryptNotePayload` already knows how to decode — reused as-is, just supplied the
     * stealth-derived shared secret and stealth address instead of a registered viewing key.
     */
    private tryDecryptStealthDepositEvent;
}

/** Configuration for EvmSwapChainAdapter construction. */
interface EvmSwapChainAdapterConfig {
    /** RPC interactor for on-chain reads (router allowlist, calldata verification, allowance). */
    rpcInteractor: IRPCInteractor;
}
/**
 * EVM implementation of core-sdk's {@link ISwapChainAdapter}, backed by viem ABI encode/decode
 * against the RelaySwaps/LiFi-Diamond/ERC-20 ABI fragments. The one concrete implementation of
 * this interface today — see the interface's own doc for why core-sdk keeps it chain-agnostic
 * regardless.
 */
declare class EvmSwapChainAdapter implements ISwapChainAdapter<PreparedTransaction, Address> {
    private readonly rpcInteractor;
    private readonly routerAllowlist;
    private readonly zapAllowlist;
    private readonly routingLayoutVerified;
    private readonly executorProbe;
    constructor(config: EvmSwapChainAdapterConfig);
    /**
     * @inheritdoc ISwapChainAdapter.decodeSwapRouting
     * @throws {InvalidTransactParams} If the blob cannot be decoded.
     */
    decodeSwapRouting(data: Hex): SwapRouting<Address>;
    /** @inheritdoc ISwapChainAdapter.isApprovedRouter */
    isApprovedRouter(address: Address, relaySwapsAddress: Address): Promise<boolean>;
    /**
     * @inheritdoc ISwapChainAdapter.assertRoutingLayoutMatches
     * @throws {RelaySwapsLayoutMismatch} If the deployed contract's ROUTING_TYPEHASH disagrees with RELAY_SWAP_ROUTING_TYPEHASH.
     */
    assertRoutingLayoutMatches(relaySwapsAddress: Address, chainId: number): Promise<void>;
    /** @inheritdoc ISwapChainAdapter.isApprovedZap */
    isApprovedZap(zap: Address, relaySwapsAddress: Address): Promise<boolean>;
    /**
     * @inheritdoc ISwapChainAdapter.extractEmbeddedRecipient
     *
     * Queries the LiFi Diamond's CalldataVerificationFacet: `extractMainParameters` (reads
     * `BridgeData.receiver`) for cross-chain paths, `extractGenericSwapParameters` (reads the
     * GenericSwapFacet receiver param) for same-chain paths. Both return a tuple where the
     * receiver address is at index 2.
     */
    extractEmbeddedRecipient(transactionData: Hex, transactionTo: Address, isCrossChain: boolean): Promise<Address>;
    /** @inheritdoc ISwapChainAdapter.buildTokenApprovalTxs */
    buildTokenApprovalTxs(params: {
        token: Address;
        owner: Address;
        spender: Address;
        amount: Hex;
    }): Promise<PreparedTransaction[]>;
    /** @inheritdoc ISwapChainAdapter.parseApprovalTx */
    parseApprovalTx(tx: PreparedTransaction): ParsedApprovalTx<Address>;
    /** @inheritdoc ISwapChainAdapter.isSameToken */
    isSameToken(a: Address, b: Address): boolean;
    /**
     * @inheritdoc ISwapChainAdapter.isAddressEmbeddedInCalldata
     *
     * Solidity's `abi.encode(address)` left-pads a 20-byte address with 12 zero bytes to a
     * 32-byte word — this is how LiFi embeds `toContractAddress` inside the ABI-encoded
     * `contractCalls` struct. Checking for the padded form (not just the raw address bytes)
     * confirms the correct contract is targeted rather than a coincidental byte match elsewhere.
     */
    isAddressEmbeddedInCalldata(transactionData: Hex, address: Address): boolean;
    /** @inheritdoc ISwapChainAdapter.getDestinationDeliveryBudget */
    getDestinationDeliveryBudget(transactionData: Hex): bigint | undefined;
    /** @inheritdoc ISwapChainAdapter.getDestinationCallAmount */
    getDestinationCallAmount(transactionData: Hex, depositCallData: Hex): bigint | undefined;
    /**
     * @inheritdoc ISwapChainAdapter.encodeSwapThenCall
     *
     * `swapAndExecute` takes `inputAmount` of the input: an ERC-20 through the Executor's
     * ERC20Proxy (the user's approval), the native coin as the transaction's value (LibSwap then
     * forwards it to the swap). The first call swaps it into `outputToken`; the second is handed
     * exactly `callValue` of it, as its value for the native coin or as an Executor approval to
     * `callTarget` for an ERC-20. The second call names the native coin as its output, so the
     * Executor returns leftover native coin, leftover input token and, through `noLeftovers`,
     * leftover output token to `receiver`. Native is LiFi's `address(0)` in every slot; with a
     * native output and an ERC-20 input this is byte-identical to the original two-step layout.
     */
    encodeSwapThenCall(params: SwapThenCallParams<Address>): Hex;
    /** @inheritdoc ISwapChainAdapter.decodeSwapThenCall */
    decodeSwapThenCall(transactionData: Hex): SwapThenCallParams<Address> | undefined;
    /** @inheritdoc ISwapChainAdapter.isSwapExecutorCall */
    isSwapExecutorCall(transactionData: Hex): boolean;
    /**
     * @inheritdoc ISwapChainAdapter.isSwapExecutor
     *
     * See {@link isLiFiExecutor}; the `erc20Proxy()` probe result is cached per address;
     * a probe that fails (see above) throws and is not cached.
     */
    isSwapExecutor(address: Address): Promise<boolean>;
}

/**
 * LiFi-backed implementation of {@link ISwapQuoteProvider}.
 *
 * Calls the LiFi REST API to obtain swap quotes and extract the transaction
 * calldata needed for on-chain execution. Every request goes through the
 * injected `fetch`, so a host can route LiFi traffic as it routes its own. The calldata
 * can then be passed to {@link PoolSessionWithdrawAndSwap.relayWithdrawAndSwap} for
 * relayer-mediated withdraw-and-swap operations.
 */
declare class LiFiSwapQuoteProvider implements ISwapQuoteProvider, ISwapAndDepositQuoteProvider {
    private readonly integrator;
    private readonly fee?;
    private readonly apiUrl;
    private readonly apiKey?;
    private readonly allowBridges?;
    private readonly logger?;
    private readonly fetchFn;
    constructor(config: LiFiSwapQuoteProviderConfig, deps?: LiFiSwapQuoteProviderDependencies);
    /**
     * @inheritdoc ISwapProvider.getSwapStatus
     * @throws {SwapStatusFailed} If the LiFi status API call fails or returns an unparseable response.
     */
    getSwapStatus(params: SwapStatusRequest): Promise<SwapStatusResult>;
    /**
     * @inheritdoc ISwapQuoteProvider.getSwapQuote
     * @throws {SwapQuoteFailed} If the LiFi API call fails or returns no transaction data.
     */
    getSwapQuote(params: SwapQuoteRequest): Promise<SwapQuoteResult>;
    /**
     * @inheritdoc ISwapAndDepositQuoteProvider.getSwapAndDepositQuote
     * @throws {SwapQuoteFailed} If the LiFi API call fails or returns no transaction data.
     */
    getSwapAndDepositQuote(params: SwapAndDepositQuoteRequest): Promise<SwapAndDepositQuoteResult>;
    /** The configured bridge allowlist, applied to cross-chain quotes only. */
    private bridgeFilter;
    private fetchQuote;
    private extractContractCallsResult;
    /**
     * Re-quotes an Across route whose destination swap fixes its own amount, for the input less
     * the fill headroom, and combines the two quotes (utils/LiFiAcrossHeadroom.ts): the full
     * input leaves the source chain, the destination side is LiFi's own build for the smaller
     * delivery, and the filler keeps the difference.
     *
     * @throws {SwapQuoteFailed} If the re-quote cannot be combined with the first quote (a
     *   different bridge, router or bridged token), so nothing is signed on a route that would
     *   leave the filler no headroom.
     */
    private spliceAcrossFillHeadroom;
    private extractSwapResult;
    private mapStatusResponse;
    private isSwapStatus;
    private mapTransactionInfo;
    private requestContractCallsQuote;
    /**
     * One LiFi API request, sent as `@lifi/sdk` sends it: the integrator and
     * API key headers, and one retry after 500 ms on an HTTP 500.
     */
    private requestLiFi;
}

/**
 * EVM implementation of {@link ICryptoService} (via {@link AbstractCryptoService}). Uses
 * X25519 for ECDH and the viewing-key curve, XChaCha20-Poly1305 for symmetric encryption
 * (inherited), and derives protocol keys from an EIP-712 ECDSA signature.
 */
declare class CryptoService extends AbstractCryptoService {
    /**
     * @inheritdoc ICryptoService.ecdh
     * @throws {InvalidPrivateKey} When private key format is invalid.
     * @throws {InvalidPublicKey} When public key format is invalid or point not on curve.
     * @throws {ECDHComputationError} When ECDH computation fails or yields an
     *   all-zero shared secret (contributory check per RFC 7748 §6.1).
     */
    ecdh(privateKey: Secret, publicKey: string): Secret;
    /** @inheritdoc ICryptoService.generateEphemeralKeyPair */
    generateEphemeralKeyPair(): KeyPair;
    /**
     * @inheritdoc ICryptoService.deriveKeysFromSignature
     * @throws {InvalidSignature} When the signature is not 65 bytes.
     * @throws {InvalidAddress} When the signer address is not 20 bytes.
     * @throws {PayloadAddressHashMismatch} When `config.addressHash` does not equal
     *   `keccak256(signerAddress)`.
     */
    deriveKeysFromSignature(config: DeriveFromSignatureConfig): DerivedKeyMaterial;
    /**
     * Stage 1 of the signature-based derivation: validates the signature/address, binds the
     * signature to `config.signerAddress` (spec Step 4), extracts the ECDSA `r` value as IKM,
     * then rootSecret = HKDF-SHA256(ikm=r, salt=signerAddress, info=ROOT_DERIVATION_INFO, L=32).
     * Output is ephemeral and MUST be zeroized by the caller.
     */
    protected deriveRootSecret(config: DeriveFromSignatureConfig): Uint8Array;
    /**
     * Turns 32 raw HKDF-derived bytes into an X25519 keypair (RFC 7748 clamping).
     */
    protected keyPairFromBytes(rawBytes: Uint8Array): KeyPair;
}

/**
 * EVM implementation of {@link IProofService} (via {@link AbstractProofService}).
 * Generates and verifies Groth16 ZK proofs using snarkjs (inherited), and reshapes a proof
 * into Solidity verifier calldata.
 */
declare class ProofService extends AbstractProofService<EVMProof> {
    /**
     * @inheritdoc IProofService.formatForChain
     */
    formatForChain(proofResult: ProofResult): EVMProof;
}

/**
 * Handles communication with transaction relayers.
 * Manages the relayer interaction lifecycle: discovering available relayers,
 * requesting fee quotes, submitting transactions, and polling for confirmation.
 */
declare class RelayerInteractor<TAddress = Address> implements IRelayerInteractor<TAddress> {
    private readonly relayers;
    private readonly httpClient;
    private readonly logger?;
    private readonly schemas;
    private readonly chainDetailsSchemas;
    /**
     * Creates a new RelayerInteractor instance.
     * @param config - The configuration containing relayers, httpClient, and optional settings.
     * @param dependencies - Optional dependencies (logger).
     * @throws {InvalidRelayerConfig} If the configuration is invalid.
     */
    constructor(config: RelayerInteractorConfig<TAddress>, dependencies?: RelayerInteractorDependencies);
    /**
     * @inheritdoc IRelayerInteractor.getRelayers
     */
    getRelayers(): Promise<RelayerInfo<TAddress>[]>;
    /**
     * @inheritdoc IRelayerInteractor.getChainDetails
     * @throws {RelayerRequestFailed} If the request fails or the response is malformed.
     */
    getChainDetails(relayer: RelayerEndpoint): Promise<RelayerChainDetails<TAddress>>;
    /**
     * @inheritdoc IRelayerInteractor.getTransferQuote
     * @throws {RelayerRequestFailed} If the quote request fails.
     */
    getTransferQuote(relayer: RelayerInfo<TAddress>, params: TransferQuoteParams<TAddress>): Promise<TransferRelayerQuote<TAddress>>;
    /**
     * @inheritdoc IRelayerInteractor.getWithdrawalQuote
     * @throws {RelayerRequestFailed} If the quote request fails.
     */
    getWithdrawalQuote(relayer: RelayerInfo<TAddress>, params: WithdrawalQuoteParams<TAddress>): Promise<WithdrawalRelayerQuote<TAddress>>;
    /**
     * @inheritdoc IRelayerInteractor.getBatchWithdrawalQuote
     * @throws {RelayerRequestFailed} If the quote request fails.
     */
    getBatchWithdrawalQuote(relayer: RelayerInfo<TAddress>, params: BatchWithdrawalQuoteParams<TAddress>): Promise<BatchWithdrawalRelayerQuote>;
    /**
     * @inheritdoc IRelayerInteractor.relayTransfer
     * @throws {RelayerRejected} If the relayer rejects the transaction.
     * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
     */
    relayTransfer(relayer: RelayerInfo<TAddress>, params: TransferRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.relayWithdrawal
     * @throws {RelayerRejected} If the relayer rejects the transaction.
     * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
     */
    relayWithdrawal(relayer: RelayerInfo<TAddress>, params: WithdrawalRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.submitRelayedRegistration
     * @throws {RelayerRequestFailed} The standalone relayed-registration endpoint is not yet
     *   supported by the relayer (INTL-05 deferral) — use `relayRegisterAndWithdrawal` instead.
     * @throws {RelayerRejected} If the params are invalid or the relayer rejects the registration.
     */
    submitRelayedRegistration(_relayer: RelayerInfo<TAddress>, _params: RegisterKeystoreRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.relayRegisterAndWithdrawal
     * @throws {RelayerRejected} If the params are invalid or the relayer rejects the transaction.
     * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
     */
    relayRegisterAndWithdrawal(relayer: RelayerInfo<TAddress>, params: RegisterAndWithdrawalRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.relayWithAnnounce
     * @throws {RelayerRejected} If the params are invalid or the relayer rejects the transaction.
     * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
     */
    relayWithAnnounce(relayer: RelayerInfo<TAddress>, params: RelayAndAnnounceRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.getSwapQuote
     * @throws {RelayerRequestFailed} If the quote request fails.
     */
    getSwapQuote(relayer: RelayerInfo<TAddress>, params: SwapQuoteParams<TAddress> & {
        commit: true;
    }): Promise<SwapRelayerQuote<TAddress>>;
    getSwapQuote(relayer: RelayerInfo<TAddress>, params: SwapQuoteParams<TAddress> & {
        commit: false;
    }): Promise<UncommittedQuote>;
    getSwapQuote(relayer: RelayerInfo<TAddress>, params: SwapQuoteParams<TAddress>): Promise<SwapRelayerQuote<TAddress> | UncommittedQuote>;
    /**
     * @inheritdoc IRelayerInteractor.relaySwap
     * @throws {RelayerRejected} If the relayer rejects the transaction.
     * @throws {FeeCommitmentExpired} If the signed swap commitment has expired before submission.
     */
    relaySwap(relayer: RelayerInfo<TAddress>, params: SwapRelayParams<TAddress>): Promise<Hex>;
    /**
     * @inheritdoc IRelayerInteractor.relayBatchWithdrawal
     * @throws {RelayerRejected} If the relayer rejects the batch.
     * @throws {FeeCommitmentExpired} If the signed batch fee commitment has expired before submission.
     */
    relayBatchWithdrawal(relayer: RelayerInfo<TAddress>, params: BatchWithdrawalRelayParams): Promise<Hex>;
}

/**
 * Branded string type used in `this`-parameter conflict checks. When the
 * corresponding field is present in the stored config, the override method's
 * `this` type resolves to this brand and TS rejects the call with the
 * embedded message surfaced in the error.
 */
type ConflictError<Msg extends string> = Msg;
/**
 * Fluent builder for {@link PoolSession} initialization.
 *
 * Two entry points:
 *
 * - **Simple** — `await PoolSessionBuilder.create(config)` constructs a fully
 *   wired session with default implementations for every dependency. This is
 *   sugar for `PoolSessionBuilder.fromConfig(config).create()`.
 * - **Advanced** — `PoolSessionBuilder.fromConfig(config).withX(instance).create()`
 *   seeds the builder with atomic config then injects pre-built dependencies
 *   (custom crypto, hardware signing, test mocks). `.withX()` methods whose
 *   config sibling is already present in `config` are type errors at the call
 *   site — config comes first, overrides follow.
 *
 * Contract addresses default to `DEPLOYMENTS[config.chainId]`. Consumers on
 * chains not yet in the canonical manifest can supply `config.deployment`
 * explicitly, or override individual contract interactors via `.withX()`.
 * The two strategies are mutually exclusive: presence of `deployment` in
 * config disables the 4 contract-interactor `.withX()` methods at the type
 * level.
 *
 * **Escape hatch.** The builder is a convenience wrapper; it is *not* required.
 * Consumers needing finer control (partial sessions, custom service graphs,
 * isolated sub-session usage) should bypass it and call
 * {@link createEvmPoolSession} directly with a hand-assembled
 * `PoolSessionConfig`. It already tolerates missing
 * `poolVaultInteractor` / `aspClient` / `rpcInteractor` and omits the
 * corresponding sub-sessions from the returned `PoolSession`.
 */
declare class PoolSessionBuilder<Cfg extends PoolSessionBuilderConfig = PoolSessionBuilderConfig> {
    #private;
    /**
     * One-call constructor. Equivalent to `PoolSessionBuilder.fromConfig(config).create()`,
     * but accepts a narrowed {@link PoolSessionSimpleConfig} that enforces — at
     * the type level — every field the simple path cannot otherwise resolve
     * through a `.withX()` override (required `protocolKeys` / `relayers` /
     * `circuitArtifactsDir`, and XOR between `aspUrl` / `ipfsGatewayUrl`).
     *
     * @param config - Simple-path configuration for the session.
     * @returns A fully initialized PoolSession.
     * @throws {InvalidBuilderConfig} When the config fails structural validation or cross-field constraints.
     * @throws {UnsupportedChainId} When `config.deployment` is omitted and `config.chainId` has no entry in `DEPLOYMENTS`.
     */
    static create(config: PoolSessionSimpleConfig): Promise<PoolSession>;
    /**
     * Seeds a builder with an atomic config. Call `.withX()` for overrides
     * and terminate with `.create()`.
     *
     * @param config - Full session configuration.
     */
    static fromConfig<Cfg extends PoolSessionBuilderConfig>(config: Cfg): PoolSessionBuilder<Cfg>;
    private constructor();
    /**
     * Assembles every SDK service (using overrides where provided and defaults
     * otherwise) and returns a fully wired {@link PoolSession}.
     *
     * @returns A fully initialized PoolSession.
     * @throws {InvalidBuilderConfig} When the config fails structural validation or cross-field constraints.
     * @throws {UnsupportedChainId} When `config.deployment` is omitted and `config.chainId` has no entry in `DEPLOYMENTS`.
     */
    create(): Promise<PoolSession>;
    withCryptoService(cryptoService: ICryptoService): this;
    /**
     * Enables the Aave-yield namespace (`session.yield`) and makes the withdraw-and-swap session
     * quote this wrapper's shares on their underlying (RelaySwaps unwrap path).
     */
    withYieldDeployment(yieldDeployment: YieldDeployment): this;
    /** Enables one yield namespace per deployment (`session.yieldFor(...)`); see `PoolSessionConfig.yieldDeployments`. */
    withYieldDeployments(yieldDeployments: YieldDeployment[]): this;
    /** Use the destination session's yields (`destinationSession.yields`) for cross-chain share deposits and sizing. */
    withDestinationYieldDepositTargets(targets: YieldDepositTarget[]): this;
    /**
     * Derives every relayer-side address from the relayer's own `/v1/details` answer
     * (`IRelayerInteractor.getChainDetails`) instead of hand-copied config: the RelaySwaps
     * address (unless the deployment already pins one) and one yield deployment per published
     * wrapper, whose `router` is the processor yield withdrawals bind into their proof. A
     * wrong processor fails every relay of that note with `PoolVault_ProofContextMismatch`
     * (minr #30). Explicit `withYieldDeployment(s)` calls still win. The details are also kept
     * (one entry per call) to seed the cross-chain reshield's relayer-cap check, so it does not
     * re-fetch `/v1/details` for a relayer the caller already asked.
     */
    withRelayerDetails(details: RelayerChainDetails): this;
    withSwapQuoteProvider(swapQuoteProvider: ISwapQuoteProvider): this;
    withSwapAndDepositQuoteProvider(swapAndDepositQuoteProvider: ISwapAndDepositQuoteProvider): this;
    /**
     * Sets the swap executor the same-chain swap-and-deposit and reshield sessions compose their
     * executor transactions through, in place of `LIFI_SWAP_EXECUTORS[chainId]` (which lists only the chains LiFi's Executor is
     * deployed on). It must answer `erc20Proxy()` like LiFi's Executor, and both addresses must be
     * on the RelaySwaps router allowlist.
     */
    withSwapExecutor(swapExecutor: SwapExecutorAddresses): this;
    withHashService(hashService: IHashService): this;
    withMerkleService(merkleService: IMerkleService): this;
    withHttpClient(httpClient: IHTTPClient): this;
    withRpcInteractor(rpcInteractor: IRPCInteractor): this;
    withEntrypointInteractor(this: Cfg extends {
        deployment: DeploymentAddresses;
    } ? ConflictError<"ERROR: remove `deployment` from config before calling .with*Interactor() (interactor overrides and explicit `deployment` are mutually exclusive — rely on DEPLOYMENTS[chainId] for the non-overridden addresses)"> : PoolSessionBuilder<Cfg>, entrypointInteractor: IEntrypointInteractor): PoolSessionBuilder<Cfg>;
    /**
     * Overrides the destination-chain Entrypoint interactor used by
     * `PoolSessionReshieldCrosschain`. Requires `destinationChainId` in
     * config; conflicts with `destinationDeployment` (runtime-checked —
     * unlike the primary chain's `.with*Interactor()` overrides, this one
     * does not use the compile-time `this`-parameter conflict brand).
     */
    withDestinationEntrypointInteractor(destinationEntrypointInteractor: IEntrypointInteractor): this;
    withKeystoreInteractor(this: Cfg extends {
        deployment: DeploymentAddresses;
    } ? ConflictError<"ERROR: remove `deployment` from config before calling .with*Interactor() (interactor overrides and explicit `deployment` are mutually exclusive — rely on DEPLOYMENTS[chainId] for the non-overridden addresses)"> : PoolSessionBuilder<Cfg>, keystoreInteractor: IKeystoreInteractor): PoolSessionBuilder<Cfg>;
    withVaultInteractor(this: Cfg extends {
        deployment: DeploymentAddresses;
    } ? ConflictError<"ERROR: remove `deployment` from config before calling .with*Interactor() (interactor overrides and explicit `deployment` are mutually exclusive — rely on DEPLOYMENTS[chainId] for the non-overridden addresses)"> : PoolSessionBuilder<Cfg>, vaultInteractor: IPoolVaultInteractor): PoolSessionBuilder<Cfg>;
    withAspRegistryInteractor(this: Cfg extends {
        deployment: DeploymentAddresses;
    } ? ConflictError<"ERROR: remove `deployment` from config before calling .with*Interactor() (interactor overrides and explicit `deployment` are mutually exclusive — rely on DEPLOYMENTS[chainId] for the non-overridden addresses)"> : PoolSessionBuilder<Cfg>, aspRegistryInteractor: IASPRegistryInteractor): PoolSessionBuilder<Cfg>;
    withAspDataProvider(this: Cfg extends {
        aspUrl: string;
    } | {
        ipfsGatewayUrl: string;
    } ? ConflictError<"ERROR: remove `aspUrl`/`ipfsGatewayUrl` from config before calling .withAspDataProvider()"> : PoolSessionBuilder<Cfg>, aspDataProvider: IASPDataProvider): PoolSessionBuilder<Cfg>;
    withAspClient(this: Cfg extends {
        aspPublicKey: string;
    } ? ConflictError<"ERROR: remove `aspPublicKey` from config before calling .withAspClient() (the provided client owns its own public key)"> : PoolSessionBuilder<Cfg>, aspClient: IASPClient): PoolSessionBuilder<Cfg>;
    withRelayerInteractor(this: Cfg extends {
        relayers: RelayerInfo[];
    } ? ConflictError<"ERROR: remove `relayers` from config before calling .withRelayerInteractor()"> : PoolSessionBuilder<Cfg>, relayerInteractor: IRelayerInteractor): PoolSessionBuilder<Cfg>;
    withCircuitArtifacts(this: Cfg extends {
        circuitArtifactsDir: string;
    } | {
        circuitGatewayUrls: string[];
    } ? ConflictError<"ERROR: remove `circuitArtifactsDir`/`circuitGatewayUrls` from config before calling .withCircuitArtifacts()"> : PoolSessionBuilder<Cfg>, circuitArtifacts: ICircuitArtifacts): PoolSessionBuilder<Cfg>;
    withCircuitCacheStore(cacheStore: ICacheStore): this;
    withGroth16Prover(groth16Prover: IGroth16Prover): this;
    withProofService(proofService: IProofService): this;
    withWitnessPreparationService(witnessPreparationService: IWitnessPreparationService): this;
    withNoteComputationService(noteComputationService: INoteComputationService): this;
    withNoteManager(noteManager: INoteManager): this;
    withKeystoreManager(this: Cfg extends {
        protocolKeys: object;
    } ? ConflictError<"ERROR: remove `protocolKeys` from config before calling .withKeystoreManager()"> : PoolSessionBuilder<Cfg>, keystoreManager: IKeystoreManager): PoolSessionBuilder<Cfg>;
    withStorageService(this: Cfg extends {
        persistentStorage: PersistentStorageConfig;
    } ? ConflictError<"ERROR: remove `persistentStorage` from config before calling .withStorageService() (declarative storage and explicit IStorageService override are mutually exclusive)"> : PoolSessionBuilder<Cfg>, storageService: IStorageService): PoolSessionBuilder<Cfg>;
    /**
     * Opt-in AEAD-sealed at-rest storage (RC-03 #281/#360). Convenience sugar for
     * `.withStorageService(new EncryptedStorageService(config))`: wraps the given
     * `inner` store so every persisted value is XChaCha20-Poly1305-encrypted under
     * a key derived from `config.passphrase` via scrypt. The passphrase is never
     * persisted. Mutually exclusive with declarative `persistentStorage` config
     * (that path builds an unencrypted store) — the sealed store is entirely opt-in
     * and never the default.
     *
     * @param config - Encrypted-storage configuration (`inner`, `passphrase`, optional `kdfParams`).
     */
    withEncryptedStorage(this: Cfg extends {
        persistentStorage: PersistentStorageConfig;
    } ? ConflictError<"ERROR: remove `persistentStorage` from config before calling .withEncryptedStorage() (declarative storage and explicit encrypted storage are mutually exclusive)"> : PoolSessionBuilder<Cfg>, config: EncryptedStorageServiceConfig): PoolSessionBuilder<Cfg>;
    withWalletInteractor(this: Cfg extends {
        walletInteractor: WalletInteractorConfig;
    } ? ConflictError<"ERROR: remove `walletInteractor` from config before calling .withWalletInteractor() (declarative wallet interactor and explicit IWalletInteractor override are mutually exclusive)"> : PoolSessionBuilder<Cfg>, walletInteractor: IWalletInteractor): PoolSessionBuilder<Cfg>;
    withNoteStorageAdapter(this: Cfg extends {
        persistentStorage: PersistentStorageConfig;
    } ? ConflictError<"ERROR: remove `persistentStorage` from config before calling .withNoteStorageAdapter() (declarative storage and explicit INoteStorageAdapter override are mutually exclusive)"> : PoolSessionBuilder<Cfg>, noteStorageAdapter: INoteStorageAdapter): PoolSessionBuilder<Cfg>;
    withPaymentRequestStorageAdapter(this: Cfg extends {
        persistentStorage: PersistentStorageConfig;
    } ? ConflictError<"ERROR: remove `persistentStorage` from config before calling .withPaymentRequestStorageAdapter() (declarative storage and explicit IPaymentRequestStorageAdapter override are mutually exclusive)"> : PoolSessionBuilder<Cfg>, paymentRequestStorageAdapter: IPaymentRequestStorageAdapter): PoolSessionBuilder<Cfg>;
    withNoteDiscoveryService(noteDiscoveryService: INoteDiscoveryService): this;
    withPaymentRequestService(paymentRequestService: IPaymentRequestService): this;
    private assertNoConflictingOverrides;
    private resolveDeployment;
    /** Mirrors {@link resolveDeployment} for `destinationChainId`. Only called when `destinationChainId` is set. */
    private resolveDestinationDeployment;
    private resolveAspDataProvider;
    private resolveCircuitArtifacts;
    private resolveCircuitGatewayUrls;
    private resolveKeystoreManager;
    private resolveRelayerInteractor;
    private resolveNoteStorageAdapter;
    private resolvePaymentRequestStorageAdapter;
    /**
     * Returns a single `IStorageService` instance shared by every adapter in
     * this builder. Critical for file-backed persistence: two adapters
     * pointing at the same JSON file via independent `FileStorageService`
     * instances would race on the shared `.tmp` rename (lost updates, or
     * `ENOENT` poisoning one instance's write queue for the rest of the
     * process — sub-866 second half).
     */
    private resolveSharedStorageService;
    private buildStorageService;
    private resolveWalletInteractor;
    /**
     * Builds a wallet interactor bound to `expectedChainId`.
     *
     * The binding is what makes the chain check hold for the session's whole life:
     * `assertWalletMatchesAccountAndChain` runs once, at build, while the user's wallet can
     * switch networks at any point afterwards, and a prepared transaction names an address
     * and never a chain.
     */
    private buildWalletInteractor;
    /**
     * Verifies the wallet's active account + chain match the session config
     * before any state-changing write goes out.
     *
     * @throws {InvalidBuilderConfig} On account or chain mismatch.
     */
    private assertWalletMatchesSession;
    /**
     * Verifies a wallet's active account and chain match the expected pair — used for
     * both the pool-chain wallet and the cross-chain swap-deposit source wallet.
     *
     * @throws {InvalidBuilderConfig} On account or chain mismatch.
     */
    private assertWalletMatchesAccountAndChain;
}

/**
 * EVM implementation of {@link IYieldRouterCodec}: lifts `(proof, noteData, aspCiphertext)` out of
 * `Entrypoint.deposit` calldata and `(proof, transactParams, noteData)` out of `PoolVault.transact`
 * calldata, and re-encodes them as `PPRouter.depositExactShares` / `PPRouter.withdrawToUnderlying`.
 * The router forwards the identical arguments to the pool, so the proof context is unchanged.
 *
 * Funding is an ERC-20 `approve(router, maxUnderlyingIn)`, preceded by `approve(router, 0)` when a
 * residual allowance exists (mainnet USDT reverts a non-zero re-approve — vuln-mining #28); none in
 * native mode (the router takes `msg.value`) or when an executor funds the deposit.
 */
declare class EvmYieldRouterCodec implements IYieldRouterCodec<PreparedTransaction, Address> {
    private readonly nativeMode;
    private readonly allowanceOf?;
    constructor(config?: EvmYieldRouterCodecConfig);
    /**
     * @inheritdoc IYieldRouterCodec.encodeDepositExactShares
     * @throws {UnexpectedDepositCalldata} When `depositTx.data` is not `Entrypoint.deposit`.
     */
    encodeDepositExactShares(depositTx: PreparedTransaction, args: {
        deployment: YieldDeploymentConfig<Address>;
        sharesValue: bigint;
        maxUnderlyingIn: bigint;
    }): Promise<PreparedTransaction>;
    /** @inheritdoc IYieldRouterCodec.planDepositFunding */
    planDepositFunding(args: {
        deployment: YieldDeploymentConfig<Address>;
        maxUnderlyingIn: bigint;
        fundingSource: "wallet" | "executor";
    }): Promise<PreparedTransaction[]>;
    /**
     * @inheritdoc IYieldRouterCodec.encodeWithdrawToUnderlying
     * @throws {UnexpectedWithdrawCalldata} When `transactTx.data` is not `PoolVault.transact`.
     */
    encodeWithdrawToUnderlying(transactTx: PreparedTransaction, args: {
        deployment: YieldDeploymentConfig<Address>;
        minUnderlyingOut: bigint;
        nativeGas: bigint;
    }): Promise<PreparedTransaction>;
}

/**
 * The core-sdk view of an EVM yield deployment. `YieldDeployment` keeps its pre-split field names
 * (`ppRouter`, `ppUSDC`, `ppUSDCDecimals`) because they are this package's public configuration.
 */
declare function toYieldDeploymentConfig(deployment: YieldDeployment): YieldDeploymentConfig<Address>;
/**
 * The Aave-yield (ppUSDC) deposit session: core-sdk's chain-agnostic {@link PoolSessionYieldDeposit}
 * over {@link EvmYieldRouterCodec} (`Entrypoint.deposit` -> `PPRouter.depositExactShares[Native]`,
 * plus the ERC-20 approvals), configured from an EVM {@link YieldDeployment}.
 */
declare class EvmPoolSessionYieldDeposit extends PoolSessionYieldDeposit {
    constructor(config: EvmPoolSessionYieldDepositConfig, deps?: PoolSessionYieldDepositDependencies);
}
/**
 * The Aave-yield (ppUSDC) withdraw session: core-sdk's chain-agnostic
 * {@link PoolSessionYieldWithdraw} over {@link EvmYieldRouterCodec}
 * (`PoolVault.transact` -> `PPRouter.withdrawToUnderlying`) and the ABI `PayoutRouting` codec.
 */
declare class EvmPoolSessionYieldWithdraw extends PoolSessionYieldWithdraw {
    constructor(config: EvmPoolSessionYieldWithdrawConfig, deps?: PoolSessionYieldWithdrawDependencies);
}
/** The Aave-yield (ppUSDC) earned session, configured from an EVM {@link YieldDeployment}. */
declare class EvmPoolSessionYieldEarned extends PoolSessionYieldEarned {
    constructor(config: EvmPoolSessionYieldEarnedConfig, deps?: PoolSessionYieldEarnedDependencies);
}

/**
 * EVM implementation of {@link IAddressEqualityComparator} — case-insensitive comparison,
 * since EIP-55 checksum casing is cosmetic and two differently-cased strings can name the same
 * address.
 */
declare class EvmAddressEqualityComparator implements IAddressEqualityComparator {
    /** @inheritdoc IAddressEqualityComparator.equals */
    equals(a: Address, b: Address): boolean;
}

/**
 * EVM implementation of {@link IAddressFieldConverter} — an identity conversion. An EVM address
 * is already a valid BN254 field element (160 bits, well under the field's ~254-bit width), so
 * no real transformation is needed; this class exists to give the seam an explicit, injectable
 * home rather than leaving `TAddress` values cast through `Address` ad hoc at each call site.
 */
declare class EvmAddressFieldConverter implements IAddressFieldConverter {
    /** @inheritdoc IAddressFieldConverter.toField */
    toField(address: Address): Hex;
    /** @inheritdoc IAddressFieldConverter.toTokenIdField */
    toTokenIdField(tokenId: Address): Hex;
}

/**
 * EVM implementation of {@link IContextHashService} — ABI-encodes and `keccak256`-hashes the
 * same way the PoolVault contract does. Extracted verbatim from `PoolSessionDeposit` and
 * `TransactOrchestrator`'s previously-inline computations; behavior is unchanged, only relocated.
 */
declare class EvmContextHashService implements IContextHashService {
    /** @inheritdoc IContextHashService.computeDepositContext */
    computeDepositContext(noteData: NoteData): Hex;
    /** @inheritdoc IContextHashService.computeTransactContext */
    computeTransactContext(transactParams: TransactParams, noteData: NoteData[]): Hex;
}

/**
 * EVM implementation of {@link IPayoutRoutingCodec} — ABI-encodes/decodes the `PayoutRouting`
 * tuple the same way `IPrivacyPoolRelay.PayoutRouting` does on-chain. Extracted verbatim from
 * `TransactOrchestrator.getTransactParams`'s previously-inline `encodeAbiParameters` call and
 * `payoutRoutingGuard.ts`'s `decodeAbiParameters` call; behavior is unchanged, only relocated.
 */
declare class EvmPayoutRoutingCodec implements IPayoutRoutingCodec {
    /** @inheritdoc IPayoutRoutingCodec.encode */
    encode(routing: DecodedPayoutRouting): Hex;
    /** @inheritdoc IPayoutRoutingCodec.decode */
    decode(data: Hex): DecodedPayoutRouting;
    /** @inheritdoc IPayoutRoutingCodec.decodeArray */
    decodeArray(data: Hex): DecodedPayoutRouting[];
}

/**
 * EVM implementation of {@link IPreparedTxVerifier} — delegates to the existing
 * `assertPreparedTxMatches` ABI-decode guard, resolving each opaque {@link PreparedTxOperation}
 * to its concrete `{abi, functionName}` pair. Extracted from what were previously direct,
 * un-injected calls in each `PoolSession*` orchestrator; behavior is unchanged, only relocated.
 */
declare class EvmPreparedTxVerifier implements IPreparedTxVerifier {
    /** @inheritdoc IPreparedTxVerifier.assertMatches */
    assertMatches(tx: PreparedTransaction, expected: {
        to: Address;
        operation: PreparedTxOperation;
    }): PreparedTxVerification;
}

/**
 * EVM implementation of {@link IRelayBatchCodec} — ABI-encodes a `PrivacyPoolRelay.relayBatch`
 * call. Extracted verbatim from `TransactOrchestrator.encodeRelayBatch`'s previously-inline
 * `encodeFunctionData` call; behavior is unchanged, only relocated.
 */
declare class EvmRelayBatchCodec implements IRelayBatchCodec<PreparedTransaction> {
    /** @inheritdoc IRelayBatchCodec.encodeRelayBatch */
    encodeRelayBatch(relayAddress: Address, items: RelayBatchEncodeItem[]): Promise<PreparedTransaction>;
}

/**
 * Decodes a relayer-signed `PayoutRouting` tuple and asserts each slot the caller
 * cares about matches the user's intent, BEFORE a proof is authorized over it.
 * EVM-only (ABI-decodes directly via viem) — see {@link assertDecodedPayoutRoutingMatchesQuote}
 * for the chain-agnostic comparison this wraps.
 *
 * Shared by the plain (`PoolSessionWithdraw`) and yield (`PoolSessionYieldWithdraw`)
 * relayed-withdraw paths so the theft guard cannot drift between them.
 *
 * @param data - The relayer's ABI-encoded `PayoutRouting` (`feeCommitment.data`).
 * @param expectedRecipient - The recipient the caller intends to pay.
 * @param expectedFeeAmount - The fee the caller agreed to in the quote.
 * @param expectedNativeGas - The exact native-gas amount the caller expects, or
 *   `{ requested }` to assert only whether a top-up is present.
 * @throws {InvalidTransactParams} If decoding fails or any field diverges.
 */
declare function assertPayoutRoutingMatchesQuote(data: Hex, expectedRecipient: Address, expectedFeeAmount: bigint, expectedNativeGas: bigint | {
    requested: boolean;
}): void;

/** Opaque chain-extensions bag `EvmPoolSession` reads — built by `createEvmPoolSession`. */
interface EvmChainExtensions {
    yield?: YieldSessions;
    yields?: YieldSessions[];
}
/**
 * EVM `PoolSession` — extends core-sdk's chain-agnostic `PoolSession` with the Aave-yield
 * (ppUSDC) namespace, a specific EVM smart-contract product feature (an ERC-4626 Aave-backed
 * vault) that isn't a general chain capability core-sdk's own `PoolSession` doesn't know about.
 * `reshieldTransfer`/`reshieldTransferCrosschain` (withdraw + swap + deposit-for-a-recipient) are
 * NOT redeclared here — they're generic `ChainSessionExtensions` slots now (see
 * `EvmPoolSessionFactory`'s `buildChainExtensions`), inherited from the base `PoolSession` class
 * like `reshield`/`reshieldCrosschain` already were. Built by `createEvmPoolSession`, never
 * constructed directly.
 */
declare class EvmPoolSession extends PoolSession<PreparedTransaction, Address, EVMProof, TxLog, EvmChainExtensions> {
    /**
     * The Aave-yield (ppUSDC) sessions and interactors — present only when a `yieldDeployment` was
     * supplied in the config. Undefined otherwise.
     */
    get yield(): YieldSessions | undefined;
    /**
     * Every yield namespace this session serves, in configuration order (`yieldDeployment` first,
     * then `yieldDeployments`). Empty when yield is not configured; `yield` is `yields[0]`.
     */
    get yields(): readonly YieldSessions[];
    /**
     * The yield namespace serving `tokenAddress`, matched (case-insensitively) against each
     * deployment's share token (`ppUSDC`) or its underlying. Undefined when none serves it.
     */
    yieldFor(tokenAddress: Address): YieldSessions | undefined;
}

/**
 * Builds a fully-wired EVM {@link EvmPoolSession}: supplies EVM defaults for every chain-specific
 * codec/comparator/schema {@link PoolSessionFactory.create} otherwise requires explicitly
 * (including the now-generic swap/reshield/swap-deposit sessions' `swapChainAdapter`), builds the
 * EVM-only extensions (reshield/reshieldCrosschain/swapDeposit — gated behind
 * `buildChainExtensions` purely because their concrete classes need a `TTx` shape not every
 * chain's `TTx` satisfies, not because they're EVM-specific in meaning — plus yield, which IS
 * genuinely EVM-only), then delegates to `PoolSessionFactory.create`. The EVM counterpart to
 * `createEvmPoolVaultInteractor`/`createEvmEntrypointInteractor`/`createEvmKeystoreInteractor` —
 * same "one factory function per chain, generic core untouched" split, kept in its own file so
 * importing `PoolSessionFactory` alone never pulls viem/ABI constants into a Stellar-only bundle.
 *
 * This function is synchronous, so it cannot `await` any service's `loadFromStorage`. The only
 * stateful default it builds — `PaymentRequestService` — is therefore always an in-memory one,
 * never a persistent one: a persistent service it could not hydrate would silently start empty
 * and overwrite saved requests on the next persist. Callers needing persistence construct the
 * service, call `loadFromStorage`, and pass it via `config.paymentRequestService` — which is what
 * `PoolSessionBuilder` (an async wrapper around this function) does.
 *
 * @param config - Unified configuration; every chain-specific field is optional here and
 *   defaults to its EVM implementation when omitted.
 * @param deps - Optional shared dependencies (e.g. logger).
 * @returns A fully initialized EvmPoolSession.
 */
declare function createEvmPoolSession(config: EvmPoolSessionConfig, deps?: PoolSessionDependencies): EvmPoolSession;

/**
 * EVM implementation of {@link IEntrypointChainAdapter} — viem-backed reads and ABI calldata
 * encoding for the Entrypoint contract. Extracted verbatim from the pre-genericization
 * `EntrypointInteractor`; behavior is unchanged, only relocated.
 */
declare class EvmEntrypointChainAdapter implements IEntrypointChainAdapter<PreparedTransaction> {
    private readonly rpcInteractor;
    private readonly contractAddress;
    private readonly walletInteractor?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: ContractInteractorWriteDependencies);
    getAddress(): Address;
    getPoolVaultAddressRaw(): Promise<Address>;
    getASPRegistryAddressRaw(): Promise<Address>;
    getAssetConfigRaw(asset: Address): Promise<AssetConfig>;
    getAllowanceRaw(token: Address, owner: Address, spender: Address): Promise<bigint>;
    encodeDeposit(proof: EVMProof, noteData: NoteData, aspCiphertext: Hex, msgValue: Hex, _asset: Address): Promise<PreparedTransaction>;
    encodeApprove(token: Address, amount: Hex): Promise<PreparedTransaction>;
    /**
     * @throws {WalletNotAvailable} When walletInteractor is not configured.
     */
    submit(tx: PreparedTransaction): Promise<Hex>;
}
/**
 * Constructs an `EntrypointInteractor` bound to the EVM Entrypoint contract — wraps
 * {@link EvmEntrypointChainAdapter} around today's `ContractInteractorConfig`/
 * `ContractInteractorWriteDependencies` shape, so existing callers only rename their construction
 * call (`new EntrypointInteractor(cfg, deps)` → `createEvmEntrypointInteractor(cfg, deps)`).
 *
 * Standalone function, not a static method on `EntrypointInteractor` — see
 * `createEvmPoolVaultInteractor`'s doc comment for why (keeps a Stellar-only bundle free of viem).
 *
 * @throws {InvalidInteractorAddress} When the contract address is invalid.
 */
declare function createEvmEntrypointInteractor(config: ContractInteractorConfig, deps?: ContractInteractorWriteDependencies): EntrypointInteractor<PreparedTransaction>;

/**
 * EVM implementation of {@link IPoolVaultChainAdapter} — viem-backed reads, ABI calldata
 * encoding, and event log decoding for the PoolVault contract. Extracted verbatim from the
 * pre-genericization `PoolVaultInteractor`; behavior is unchanged, only relocated.
 */
declare class EvmPoolVaultChainAdapter implements IPoolVaultChainAdapter<PreparedTransaction> {
    private readonly rpcInteractor;
    private readonly contractAddress;
    private readonly deploymentBlock?;
    private readonly logger?;
    private readonly walletInteractor?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: PoolVaultInteractorDependencies);
    getAddress(): Address;
    getCommitmentValue(commitmentHash: Hash): Promise<bigint>;
    getNullifierValue(nullifierHash: Hash): Promise<bigint>;
    isKnownRootRaw(root: Hash): Promise<boolean>;
    getCurrentCursor(): Promise<bigint>;
    /**
     * @inheritdoc IPoolVaultChainAdapter.resolveTokenId
     * EVM's `toTokenIdField` is the identity — `fieldValue` already numerically equals the real
     * address, just missing its fixed-width `0x`-prefixed 20-byte formatting.
     */
    resolveTokenId(fieldValue: Hash): Promise<Address>;
    /**
     * Fetches and decodes `LeavesInserted` events in `[fromCursor, toCursor]` into validated
     * `{startIndex, newLeaves}` deltas. Walks chain history in fixed block windows via
     * {@link IRPCInteractor.getLogsPaginated} to stay under common RPC providers' `eth_getLogs`
     * block-range / log-count caps.
     *
     * @throws {InvalidContractResult} When event log args fail validation.
     * @throws {ContractCallError} When the RPC call fails.
     */
    fetchLeafInsertions(fromCursor: bigint | undefined, toCursor: bigint): Promise<{
        startIndex: number;
        newLeaves: Hash[];
    }[]>;
    fetchNoteEvents(fromBlock?: Hex, toBlock?: Hex): Promise<NoteEvent[]>;
    fetchTransactedEvents(fromBlock?: Hex, toBlock?: Hex): Promise<TransactedEvent[]>;
    fetchDepositedEvents(fromBlock?: Hex, toBlock?: Hex): Promise<DepositedEvent[]>;
    fetchRagequitEvents(fromBlock?: Hex, toBlock?: Hex): Promise<RagequitEvent[]>;
    extractSpentNullifiers(logs: TxLog[]): Hex[];
    encodeRagequit(proof: EVMProof, _asset: Address): Promise<PreparedTransaction>;
    encodeTransact(proof: EVMProof, transactPubSignals: bigint[][], transactParams: TransactParams, noteData: NoteData[], _asset: Address): Promise<PreparedTransaction>;
    /**
     * @throws {WalletNotAvailable} When walletInteractor is not configured.
     */
    submit(tx: PreparedTransaction): Promise<Hex>;
    private parseNoteEventLogs;
    private parseTransactedEventLogs;
    private parseDepositedEventLogs;
    private parseRagequitEventLogs;
}
/**
 * Constructs a `PoolVaultInteractor` bound to the EVM PoolVault contract — wraps
 * {@link EvmPoolVaultChainAdapter} around today's `ContractInteractorConfig`/
 * `PoolVaultInteractorDependencies` shape, so existing callers only rename their construction
 * call (`new PoolVaultInteractor(cfg, deps)` → `createEvmPoolVaultInteractor(cfg, deps)`); the
 * config/mock shape they already pass is unchanged.
 *
 * Deliberately a standalone function here, not a static method on `PoolVaultInteractor` itself —
 * a static factory would force every consumer of the generic class (including a Stellar-only
 * bundle) to statically import this file, pulling in viem and every PoolVault ABI constant even
 * when `.forEvm()`/this function is never called. Keeping the wiring here instead means importing
 * `PoolVaultInteractor` alone stays free of any concrete chain adapter.
 *
 * @throws {InvalidInteractorAddress} When the contract address is invalid.
 */
declare function createEvmPoolVaultInteractor(config: ContractInteractorConfig, deps?: PoolVaultInteractorDependencies): PoolVaultInteractor<PreparedTransaction>;

/**
 * EVM implementation of {@link IKeystoreChainAdapter} — viem-backed reads, ABI calldata
 * encoding, and event log decoding for the Keystore contract. Extracted verbatim from the
 * pre-genericization `KeystoreInteractor`; behavior is unchanged, only relocated.
 */
declare class EvmKeystoreChainAdapter implements IKeystoreChainAdapter<PreparedTransaction> {
    private readonly rpcInteractor;
    private readonly contractAddress;
    private readonly deploymentBlock?;
    private readonly walletInteractor?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: KeystoreInteractorDependencies);
    getAddress(): Address;
    getNullifyingKeyHashRaw(account: Address): Promise<Hash>;
    getViewingKeyRaw(account: Address): Promise<Hash>;
    isKnownRootRaw(root: Hash): Promise<boolean>;
    getCurrentCursor(): Promise<bigint>;
    fetchLeafDeltas(fromCursor: bigint | undefined, toCursor: bigint): Promise<{
        inserted: {
            leafIndex: number;
            newLeaf: Hash;
        }[];
        updated: {
            leafIndex: number;
            newLeaf: Hash;
        }[];
    }>;
    getCurrentAuthorizerDigestRaw(account: Address): Promise<Hash | null>;
    encodeSetAuthPolicy(authDigest: Hash, nullifyingKeyHash: Hash): Promise<PreparedTransaction>;
    encodeUpdateAuthPolicy(oldAuthDigest: Hash, newAuthDigest: Hash, siblingNodes: Hash[]): Promise<PreparedTransaction>;
    /**
     * @throws {InvalidHashArgument} When the viewing key is not a valid 32-byte X25519 public key.
     */
    encodeSetViewingKey(viewingKey: Hex): Promise<PreparedTransaction>;
    /**
     * @throws {WalletNotAvailable} When walletInteractor is not configured.
     */
    submit(tx: PreparedTransaction): Promise<Hex>;
    /**
     * @throws {WalletNotAvailable} When walletInteractor is not configured.
     */
    signTypedData(typedData: Eip712TypedData): Promise<Hex>;
    /**
     * @inheritdoc IKeystoreChainAdapter.buildRegistrationAuthorization
     *
     * The EIP-712 `SetAuthPolicy` payload `Keystore.setAuthPolicyWithSig` and
     * `PrivacyPoolRelay.registerAndRelay` verify, bound to this keystore and chain.
     */
    buildRegistrationAuthorization(args: {
        account: Address;
        nullifyingKeyHash: Hash;
        authDigest: Hash;
        deadline: Hex;
        chainId: number;
    }): Promise<RelayedRegistrationAuthorization>;
    /**
     * @inheritdoc IKeystoreChainAdapter.signRegistrationAuthorization
     * @throws {WalletNotAvailable} When walletInteractor is not configured.
     * @throws {InvalidAddressArgument} When handed a non-EIP-712 (Soroban) authorization.
     */
    signRegistrationAuthorization(authorization: RelayedRegistrationAuthorization): Promise<Hex>;
}
/**
 * Constructs a `KeystoreInteractor` bound to the EVM Keystore contract — wraps
 * {@link EvmKeystoreChainAdapter} around today's `ContractInteractorConfig`/
 * `KeystoreInteractorDependencies` shape, so existing callers only rename their construction call
 * (`new KeystoreInteractor(cfg, deps)` → `createEvmKeystoreInteractor(cfg, deps)`).
 *
 * Standalone function, not a static method on `KeystoreInteractor` — see
 * `createEvmPoolVaultInteractor`'s doc comment for why (keeps a Stellar-only bundle free of viem).
 *
 * @throws {InvalidInteractorAddress} When the contract address is invalid.
 */
declare function createEvmKeystoreInteractor(config: ContractInteractorConfig, deps?: KeystoreInteractorDependencies): KeystoreInteractor<PreparedTransaction>;

/** Viem-backed implementation of {@link IPPYieldTokenInteractor} (read-only ERC-4626 views). */
declare class PPYieldTokenInteractor implements IPPYieldTokenInteractor {
    private readonly rpcInteractor;
    private readonly contractAddress;
    private readonly logger?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: ContractInteractorReadDependencies);
    /** @inheritdoc IPPYieldTokenInteractor.getAddress */
    getAddress(): Address;
    /**
     * @inheritdoc IPPYieldTokenInteractor.exchangeRate
     * @throws {InvalidContractResult} When the result is not a bigint.
     * @throws {ContractCallError} When the RPC call fails.
     */
    exchangeRate(): Promise<bigint>;
    /**
     * @inheritdoc IPPYieldTokenInteractor.previewDeposit
     * @throws {InvalidContractResult} When the result is not a bigint.
     * @throws {ContractCallError} When the RPC call fails.
     */
    previewDeposit(assets: bigint): Promise<bigint>;
    /**
     * @inheritdoc IPPYieldTokenInteractor.previewRedeem
     * @throws {InvalidContractResult} When the result is not a bigint.
     * @throws {ContractCallError} When the RPC call fails.
     */
    previewRedeem(shares: bigint): Promise<bigint>;
    /**
     * @inheritdoc IPPYieldTokenInteractor.encodeRedeem
     * @throws {InvalidYieldAddress} When `receiver` or `owner` is the zero address (a zero receiver
     *   would burn the redeemed aToken).
     */
    encodeRedeem(shares: bigint, receiver: Address, owner: Address): PreparedTransaction;
    /**
     * Reads a single-uint256 view function and validates the result.
     *
     * @throws {InvalidContractResult} When the result is not a bigint.
     * @throws {ContractCallError} When the RPC call fails.
     */
    private readUint;
}

/** Viem-backed implementation of {@link IPPYieldTokenZapInteractor} (calldata encoding). */
declare class PPYieldTokenZapInteractor implements IPPYieldTokenZapInteractor {
    private readonly contractAddress;
    private readonly logger?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: ContractInteractorReadDependencies);
    /** @inheritdoc IPPYieldTokenZapInteractor.getAddress */
    getAddress(): Address;
    /**
     * @inheritdoc IPPYieldTokenZapInteractor.encodeRedeemToUnderlying
     * @throws {InvalidYieldAddress} When `receiver` is the zero address (a zero receiver would burn the
     *   redeemed underlying).
     */
    encodeRedeemToUnderlying(shares: bigint, receiver: Address): PreparedTransaction;
}

/** Viem-backed implementation of {@link IPPRouterInteractor} (read-only sizing quotes). */
declare class PPRouterInteractor implements IPPRouterInteractor {
    private readonly rpcInteractor;
    private readonly contractAddress;
    private readonly logger?;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig, deps?: ContractInteractorReadDependencies);
    /** @inheritdoc IPPRouterInteractor.getAddress */
    getAddress(): Address;
    /**
     * @inheritdoc IPPRouterInteractor.quote
     * @throws {InvalidContractResult} When the result is not a (uint256, uint256) tuple.
     * @throws {ContractCallError} When the RPC call fails.
     */
    quote(value: bigint): Promise<YieldQuote>;
    /**
     * @inheritdoc IPPRouterInteractor.quoteWithdraw
     * @throws {InvalidContractResult} When the result is not a bigint.
     * @throws {ContractCallError} When the RPC call fails.
     */
    quoteWithdraw(shares: bigint): Promise<bigint>;
    /**
     * @inheritdoc IYieldRouterInteractor.supplyBufferUnits
     *
     * The zap's `_SUPPLY_ROUNDING_BUFFER` is a contract constant, so this makes no request.
     */
    supplyBufferUnits(): Promise<bigint>;
}

/** Viem-backed implementation of {@link IASPRegistryInteractor}. */
declare class ASPRegistryInteractor implements IASPRegistryInteractor {
    private readonly rpcInteractor;
    private readonly contractAddress;
    /**
     * @throws {InvalidInteractorAddress} When the contract address is invalid.
     */
    constructor(config: ContractInteractorConfig);
    /**
     * @inheritdoc IASPRegistryInteractor.getLatestASPRoot
     * @throws {ContractCallError} When the RPC call fails.
     */
    getLatestASPRoot(): Promise<Hash>;
    /**
     * @inheritdoc IASPRegistryInteractor.getLatestAssociationSetData
     * @throws {ContractCallError} When the RPC call fails.
     */
    getLatestAssociationSetData(): Promise<{
        root: Hash;
        ipfsCID: string;
    }>;
}

/**
 * {@link IWalletInteractor} implementation backed by an EIP-1193 provider.
 *
 * Wraps any EIP-1193-compatible provider (MetaMask, WalletConnect, viem,
 * ethers BrowserProvider, etc.) into the SDK's wallet interface.
 */
declare class EIP1193WalletInteractor implements IWalletInteractor {
    private readonly provider;
    private readonly expectedChainId?;
    constructor(config: EIP1193WalletInteractorConfig);
    /**
     * @inheritdoc IWalletInteractor.sendTransaction
     * @throws {WalletSendTransactionFailed} When the provider rejects or returns an invalid hash.
     */
    sendTransaction(tx: PreparedTransaction): Promise<Hex>;
    /**
     * Re-reads the provider's active chain and refuses to send when it is not the chain
     * this interactor was built for. No-op when no chain was configured.
     *
     * The check belongs immediately before the send rather than once at session build:
     * the provider is the user's wallet and its network moves underneath a built session.
     * A prepared transaction names an address and never a chain, so a deposit prepared for
     * the pool chain would otherwise go out unchanged to whatever occupies that address on
     * the chain the wallet moved to.
     *
     * @throws {WalletChainMismatch} When the provider reports a different chain.
     */
    private assertExpectedChain;
    /**
     * @inheritdoc IWalletInteractor.signTypedData
     * @throws {WalletSignTypedDataFailed} When the provider rejects or returns an invalid signature.
     */
    signTypedData(typedData: Eip712TypedData): Promise<Hex>;
    /**
     * @inheritdoc IWalletInteractor.getAccounts
     * @throws {WalletNoAccountsError} When the provider returns no accounts.
     */
    getAccounts(): Promise<Address[]>;
    /**
     * @inheritdoc IWalletInteractor.getChainId
     * @throws {WalletSendTransactionFailed} When the provider rejects or
     *   returns an invalid chain id.
     */
    getChainId(): Promise<number>;
}

/**
 * {@link IWalletInteractor} implementation backed by a viem WalletClient.
 *
 * Uses `walletClient.sendTransaction()` which handles local signing
 * for private key accounts and wallet popups for injected providers.
 */
declare class ViemWalletInteractor implements IWalletInteractor {
    private readonly walletClient;
    private readonly expectedChainId?;
    constructor(config: ViemWalletInteractorConfig);
    /**
     * @inheritdoc IWalletInteractor.sendTransaction
     * @throws {WalletSendTransactionFailed} When the wallet rejects or the transaction fails.
     */
    sendTransaction(tx: PreparedTransaction): Promise<Hex>;
    /**
     * Re-reads the wallet's active chain and refuses to send when it is not the chain this
     * interactor was built for. No-op when no chain was configured.
     *
     * A session checks the chain once at build time, but the wallet's network moves
     * independently afterwards and a contract address is the same string on every chain,
     * so the send is what has to be checked.
     *
     * Both chains are checked, because they can differ: a local (private key) account signs
     * against `walletClient.chain`, which is configured locally and never re-read, while
     * `getChainId()` asks the transport what the node is actually serving. A client
     * configured for one chain but pointed at another node would sign for one and broadcast
     * to the other.
     *
     * @throws {WalletChainMismatch} When either chain differs from the expected one.
     */
    private assertExpectedChain;
    /**
     * @inheritdoc IWalletInteractor.signTypedData
     * @throws {WalletSignTypedDataFailed} When the wallet rejects or returns an invalid signature.
     */
    signTypedData(typedData: Eip712TypedData): Promise<Hex>;
    /**
     * @inheritdoc IWalletInteractor.getAccounts
     */
    getAccounts(): Promise<Address[]>;
    /**
     * @inheritdoc IWalletInteractor.getChainId
     */
    getChainId(): Promise<number>;
}

declare const GetAccountsResultSchema: z.ZodArray<z.ZodPipe<z.ZodString, z.ZodTransform<`0x${string}`, string>>>;

declare const RpcUrlSchema: z$1.ZodURL;
declare const ChainSchema: z$1.ZodObject<{
    id: z$1.ZodNumber;
    name: z$1.ZodString;
}, z$1.core.$loose>;

declare const PoolSessionBuilderConfigSchema: z$1.ZodObject<{
    chainId: z$1.ZodNumber;
    deployment: z$1.ZodOptional<z$1.ZodObject<{
        poolAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        entrypointAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        keystoreAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        aspRegistryAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
    }, z$1.core.$strip>>;
    rpcUrl: z$1.ZodURL;
    ownerAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
    protocolKeys: z$1.ZodOptional<z$1.ZodObject<{
        privateNullifyingKey: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        privateRevocableKey: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        revocableKeyIndex: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        viewingPrivateKey: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        viewingPublicKey: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
    }, z$1.core.$strip>>;
    aspUrl: z$1.ZodOptional<z$1.ZodURL>;
    relayers: z$1.ZodOptional<z$1.ZodArray<z$1.ZodObject<{
        url: z$1.ZodURL;
        name: z$1.ZodString;
        chainId: z$1.ZodNumber;
        chainType: z$1.ZodString;
        status: z$1.ZodEnum<{
            active: "active";
            inactive: "inactive";
        }>;
        address: z$1.ZodType<`0x${string}`, unknown, z$1.core.$ZodTypeInternals<`0x${string}`, unknown>>;
        processorAddress: z$1.ZodType<`0x${string}`, unknown, z$1.core.$ZodTypeInternals<`0x${string}`, unknown>>;
    }, z$1.core.$strip>>>;
    circuitArtifactsDir: z$1.ZodOptional<z$1.ZodString>;
    circuitGatewayUrls: z$1.ZodOptional<z$1.ZodArray<z$1.ZodURL>>;
    circuitManifest: z$1.ZodOptional<z$1.ZodRecord<z$1.ZodString, z$1.ZodObject<{
        wasm: z$1.ZodString;
        wasmSha256: z$1.ZodOptional<z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>>;
        provingKey: z$1.ZodString;
        provingKeySha256: z$1.ZodOptional<z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>>;
        verificationKey: z$1.ZodString;
        verificationKeySha256: z$1.ZodOptional<z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>>;
    }, z$1.core.$strip>>>;
    ipfsGatewayUrl: z$1.ZodOptional<z$1.ZodURL>;
    aspPublicKey: z$1.ZodOptional<z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>>;
    logger: z$1.ZodOptional<z$1.ZodAny>;
    httpClientConfig: z$1.ZodOptional<z$1.ZodAny>;
    persistentStorage: z$1.ZodOptional<z$1.ZodDiscriminatedUnion<[z$1.ZodObject<{
        type: z$1.ZodLiteral<"file">;
        dirPath: z$1.ZodString;
        filename: z$1.ZodOptional<z$1.ZodString>;
    }, z$1.core.$strip>, z$1.ZodObject<{
        type: z$1.ZodLiteral<"local">;
        prefix: z$1.ZodOptional<z$1.ZodString>;
    }, z$1.core.$strip>, z$1.ZodObject<{
        type: z$1.ZodLiteral<"memory">;
    }, z$1.core.$strip>], "type">>;
    walletInteractor: z$1.ZodOptional<z$1.ZodDiscriminatedUnion<[z$1.ZodObject<{
        type: z$1.ZodLiteral<"viem">;
        walletClient: z$1.ZodUnknown & z$1.ZodType<{}, unknown, z$1.core.$ZodTypeInternals<{}, unknown>>;
    }, z$1.core.$strip>, z$1.ZodObject<{
        type: z$1.ZodLiteral<"EIP1193">;
        provider: z$1.ZodUnknown & z$1.ZodType<{}, unknown, z$1.core.$ZodTypeInternals<{}, unknown>>;
    }, z$1.core.$strip>], "type">>;
    deploymentBlock: z$1.ZodOptional<z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>>;
    destinationChainId: z$1.ZodOptional<z$1.ZodNumber>;
    destinationRpcUrl: z$1.ZodOptional<z$1.ZodURL>;
    destinationDeployment: z$1.ZodOptional<z$1.ZodObject<{
        poolAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        entrypointAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        keystoreAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
        aspRegistryAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
    }, z$1.core.$strip>>;
    sourceChain: z$1.ZodOptional<z$1.ZodObject<{
        chainId: z$1.ZodNumber;
        rpcUrl: z$1.ZodURL;
        walletInteractor: z$1.ZodDiscriminatedUnion<[z$1.ZodObject<{
            type: z$1.ZodLiteral<"viem">;
            walletClient: z$1.ZodUnknown & z$1.ZodType<{}, unknown, z$1.core.$ZodTypeInternals<{}, unknown>>;
        }, z$1.core.$strip>, z$1.ZodObject<{
            type: z$1.ZodLiteral<"EIP1193">;
            provider: z$1.ZodUnknown & z$1.ZodType<{}, unknown, z$1.core.$ZodTypeInternals<{}, unknown>>;
        }, z$1.core.$strip>], "type">;
        relaySwapsAddress: z$1.ZodPipe<z$1.ZodString, z$1.ZodTransform<`0x${string}`, string>>;
    }, z$1.core.$strip>>;
}, z$1.core.$strip>;

/** Sepolia chain ID (EIP-155). */
declare const SEPOLIA_CHAIN_ID = 11155111;
/**
 * Canonical Privacy Pools V2 contract addresses by chainId.
 *
 * `PoolSessionBuilder` reads this map when no `deployment` is supplied in
 * config. Consumers can still override by passing `config.deployment`
 * explicitly.
 *
 * Sepolia entry is the V9 deployment (proxy addresses — they survive
 * implementation upgrades). Source of truth: `sepolia-deployment-v9.md` at
 * the repo root; update this map whenever a re-deployment doc lands.
 * Mainnet is not yet deployed.
 */
declare const DEPLOYMENTS: Readonly<Record<number, DeploymentAddresses>>;

/**
 * Aave-yield (ppUSDC) constants: on-chain ABIs, per-chain deployment addresses, and the sizing
 * margins the deposit/withdraw flows apply.
 *
 * ppUSDC is an ERC-4626-style yield-bearing wrapper around Aave-supplied USDC. The pool shields
 * the *shares*; the user holds/withdraws the *underlying* (USDC). The combined `PPRouter` bridges
 * the two — `depositExactShares` (USDC -> ppUSDC + shield) and `withdrawToUnderlying`
 * (shielded ppUSDC -> USDC -> recipient). See docs and the `scripts/e2e-yield` reference flows.
 */
/**
 * ppUSDC (PPYieldToken) ERC-4626 read surface:
 *   - `exchangeRate()`     — live underlying value of one whole ppUSDC (10**18 shares),
 *                            asset-denominated (scaled to 10**underlyingDecimals).
 *   - `previewDeposit(a)`  — shares minted for depositing `a` underlying (USDC->ppUSDC, fee-excl).
 *   - `previewRedeem(s)`   — underlying redeemable for `s` shares (ppUSDC->USDC); the value of a note.
 *   - `decimals()`         — share decimals (18); usually read from {@link YieldDeployment} instead.
 */
declare const PP_YIELD_TOKEN_ABI: readonly [{
    readonly type: "function";
    readonly name: "exchangeRate";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "previewDeposit";
    readonly inputs: readonly [{
        readonly name: "assets";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "shares";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "previewRedeem";
    readonly inputs: readonly [{
        readonly name: "shares";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "assets";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "decimals";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint8";
    }];
    readonly stateMutability: "view";
}];
/**
 * ppUSDC (PPYieldToken) ERC-4626 `redeem` write surface. Redeems `shares` directly at the wrapper
 * for the aToken (aUSDC) — the always-available exit that never calls Aave, so it cannot be blocked
 * by Aave liquidity or the pool. Use it to exit to aUSDC instead of unwrapping to USDC via the zap.
 */
declare const PP_YIELD_TOKEN_REDEEM_ABI: readonly [{
    readonly type: "function";
    readonly name: "redeem";
    readonly inputs: readonly [{
        readonly name: "shares";
        readonly type: "uint256";
    }, {
        readonly name: "receiver";
        readonly type: "address";
    }, {
        readonly name: "owner";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "assets";
        readonly type: "uint256";
    }];
    readonly stateMutability: "nonpayable";
}];
/**
 * `PPYieldTokenZap.redeemToUnderlying(shares, receiver)` — the one-call exit for a holder of LOOSE
 * ppUSDC shares (notably after a ragequit) back to the UNDERLYING (USDC), unwrapping the aToken via
 * Aave. Distinct from `PPYieldToken.redeem`, which yields the aToken, not the underlying.
 */
declare const PP_YIELD_TOKEN_ZAP_REDEEM_ABI: readonly [{
    readonly type: "function";
    readonly name: "redeemToUnderlying";
    readonly inputs: readonly [{
        readonly name: "shares";
        readonly type: "uint256";
    }, {
        readonly name: "receiver";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "underlyingOut";
        readonly type: "uint256";
    }];
    readonly stateMutability: "nonpayable";
}];
/**
 * `PPRouter` read surface used to size deposits and withdrawals:
 *   - `quote(value)`         — (underlyingNeeded, total) to mint `value` ppUSDC shares.
 *   - `quoteWithdraw(shares)`— underlying redeemable for `shares` (aToken is ~1:1 with underlying).
 */
declare const PP_ROUTER_ABI: readonly [{
    readonly type: "function";
    readonly name: "quote";
    readonly inputs: readonly [{
        readonly name: "value";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "underlyingNeeded";
        readonly type: "uint256";
    }, {
        readonly name: "total";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "quoteWithdraw";
    readonly inputs: readonly [{
        readonly name: "shares";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "underlyingOut";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}];
/**
 * `PPRouter.depositExactShares` write surface. Mints exactly `value` ppUSDC shares (bound in the
 * deposit proof) and shields them, pulling at most `maxUnderlyingIn` of the underlying from the
 * caller. The proof/noteData/aspCiphertext are forwarded verbatim to `Entrypoint.deposit`, so they
 * are the same args a standard SDK deposit produces — the router only adds the wrap + the spend cap.
 */
declare const PP_ROUTER_DEPOSIT_ABI: readonly [{
    readonly type: "function";
    readonly name: "depositExactShares";
    readonly inputs: readonly [{
        readonly name: "proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[4]";
        }];
    }, {
        readonly name: "noteData";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "aspCiphertext";
        readonly type: "bytes";
    }, {
        readonly name: "maxUnderlyingIn";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
    readonly stateMutability: "nonpayable";
}];
/** Payable exact-share deposit. The native value is the spend cap. */
declare const PP_ROUTER_DEPOSIT_NATIVE_ABI: readonly [{
    readonly name: "depositExactSharesNative";
    readonly inputs: readonly [{
        readonly name: "proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[4]";
        }];
    }, {
        readonly name: "noteData";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "aspCiphertext";
        readonly type: "bytes";
    }];
    readonly stateMutability: "payable";
    readonly type: "function";
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
}];
/**
 * `PPRouter.withdrawToUnderlying` write surface. Unshields `proof.amountOut` ppUSDC shares to the
 * router (bound as processor in the transact proof), unwraps them to the underlying, and forwards
 * at least `minUnderlyingOut` to the recipient. The proof/transactParams/noteData are the same args
 * a standard SDK withdraw (`PoolVault.transact`) produces; the router adds the unwrap + slippage floor.
 */
declare const PP_ROUTER_WITHDRAW_ABI: readonly [{
    readonly type: "function";
    readonly name: "withdrawToUnderlying";
    readonly inputs: readonly [{
        readonly name: "proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[][]";
        }];
    }, {
        readonly name: "transactParams";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "processor";
            readonly type: "address";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "noteData";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "minUnderlyingOut";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "toRecipient";
        readonly type: "uint256";
    }, {
        readonly name: "fee";
        readonly type: "uint256";
    }];
    readonly stateMutability: "payable";
}];
/**
 * Underlying units the zap supplies to Aave on top of `previewMint` on every deposit, as a rounding
 * buffer (`PPYieldTokenZap._SUPPLY_ROUNDING_BUFFER`). The router quote includes them; a cap or a
 * budget sized from anything OTHER than the router quote must add them.
 */
declare const ZAP_SUPPLY_BUFFER_UNITS = 2n;
/**
 * @deprecated No discount is applied to the shares any more: `sharesForUnderlying` returns
 * `previewDeposit(underlying)` exactly and the headroom lives in the spend cap
 * ({@link DEPOSIT_RATE_HEADROOM_PPM}). Kept exported, at 0, so callers that mirrored the old
 * formula compute the same figure the SDK does.
 */
declare const DEPOSIT_SHARES_DISCOUNT_BPS = 0n;
/**
 * @deprecated The SDK no longer pads `maxUnderlyingIn` by a slippage margin; see
 * {@link DEPOSIT_RATE_HEADROOM_PPM}. Kept exported for source compatibility only.
 */
declare const DEPOSIT_SLIPPAGE_BPS = 1000n;
/**
 * Canonical per-chain yield deployments.
 *
 * Empty by design: the Aave-yield module is not deployed to a public network yet. Supply your own
 * {@link YieldDeployment} (see {@link getYieldDeployment}'s `deployments` argument), or use
 * {@link LOCAL_FORK_YIELD_DEPLOYMENT} for the local anvil Sepolia fork.
 */
declare const YIELD_DEPLOYMENTS: Readonly<Record<number, YieldDeployment>>;
/**
 * Local anvil Sepolia fork deployment — DEV/TEST ONLY.
 *
 * These addresses come from `docs/deployments.local.json` and are deterministic for the documented
 * deploy sequence, but are only valid while that fork runs. They are NOT a public Sepolia or
 * mainnet deployment; never treat them as canonical. Kept here as the reference the `e2e-yield`
 * scripts and the frontend exercise.
 */
declare const LOCAL_FORK_YIELD_DEPLOYMENT: YieldDeployment;
/**
 * Display symbol for a shielded Aave-yield position. The note holds ppUSDC *shares*, but the user
 * thinks in USDC — so the UI presents the position as "USDC · Aave yield". The raw `ppUSDC` symbol
 * must never be shown to the user as a deposit/withdraw asset.
 */
declare const YIELD_DISPLAY_SYMBOL = "USDC";
declare const YIELD_DISPLAY_BADGE = "Aave yield";
/**
 * Looks up the yield deployment for `chainId`.
 *
 * @param chainId - EIP-155 chain id.
 * @param deployments - Deployment map to read; defaults to the (empty) canonical {@link YIELD_DEPLOYMENTS}.
 *   Pass your own map (e.g. `{ 11155111: LOCAL_FORK_YIELD_DEPLOYMENT }`) until yield ships publicly.
 * @returns The deployment, or undefined if the chain has none.
 */
declare function getYieldDeployment(chainId: number, deployments?: Readonly<Record<number, YieldDeployment>>): YieldDeployment | undefined;
/**
 * True if `tokenAddress` is the ppUSDC share token for `chainId` in `deployments` — i.e. a deposit
 * or withdraw that must route through the `PPRouter` rather than the plain Entrypoint/relay path.
 */
declare function isYieldToken(chainId: number, tokenAddress: string, deployments?: Readonly<Record<number, YieldDeployment>>): boolean;
/** True if `symbol` is the internal share-token symbol for a yield note (note bookkeeping only). */
declare function isPpUsdcSymbol(symbol: string): boolean;

/**
 * Minimal ABI fragment for read-only Entrypoint calls.
 *
 * NOTE: The `assets` tuple field order is (enabled, minAmount, vettingFeeBPS, maxRelayFee)
 * and all numeric fields are uint256. Earlier SDK versions used uint16 for vettingFeeBPS,
 * which returned `number`; the current version returns `bigint` via uint256. External
 * consumers of the `AssetConfig` type should account for this.
 */
declare const ENTRYPOINT_ABI: readonly [{
    readonly type: "function";
    readonly name: "poolVault";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "_poolVault";
        readonly type: "address";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "aspRegistry";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "_aspRegistry";
        readonly type: "address";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "assets";
    readonly inputs: readonly [{
        readonly name: "_asset";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "config_";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "enabled";
            readonly type: "bool";
        }, {
            readonly name: "minAmount";
            readonly type: "uint256";
        }, {
            readonly name: "vettingFeeBPS";
            readonly type: "uint256";
        }, {
            readonly name: "maxRelayFee";
            readonly type: "uint256";
        }];
    }];
    readonly stateMutability: "view";
}];
/** Minimal ABI fragment for read-only PoolVault calls. */
declare const POOL_VAULT_ABI: readonly [{
    readonly type: "function";
    readonly name: "commitments";
    readonly inputs: readonly [{
        readonly name: "_commitmentHash";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "createdAt_";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "spentNullifiers";
    readonly inputs: readonly [{
        readonly name: "_nullifierHash";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "when_";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "isKnownRoot";
    readonly inputs: readonly [{
        readonly name: "_root";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "isKnown_";
        readonly type: "bool";
    }];
    readonly stateMutability: "view";
}];
/** Minimal ABI fragment for read-only Keystore calls. */
declare const KEYSTORE_ABI: readonly [{
    readonly type: "function";
    readonly name: "nullifyingKeys";
    readonly inputs: readonly [{
        readonly name: "_account";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "nullifyingKeyHash_";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "viewingKeys";
    readonly inputs: readonly [{
        readonly name: "_account";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "viewingKey_";
        readonly type: "bytes32";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "isKnownRoot";
    readonly inputs: readonly [{
        readonly name: "_root";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "isKnown_";
        readonly type: "bool";
    }];
    readonly stateMutability: "view";
}];
/** ABI event fragments for Keystore tree leaf updates (from ITreeUpdates). */
declare const KEYSTORE_EVENTS_ABI: readonly [{
    readonly type: "event";
    readonly name: "LeafInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "LeafUpdated";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/** ABI event fragments for per-account auth-policy lifecycle (used by revocable-key index discovery). */
declare const KEYSTORE_AUTH_EVENTS_ABI: readonly [{
    readonly type: "event";
    readonly name: "AuthPolicySet";
    readonly inputs: readonly [{
        readonly name: "_account";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "_nullifyingKeyHash";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_authDigest";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "AuthPolicyUpdated";
    readonly inputs: readonly [{
        readonly name: "_account";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "_oldAuthDigest";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_authDigest";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/** Minimal ABI fragment for read-only ASPRegistry calls. */
declare const ASP_REGISTRY_ABI: readonly [{
    readonly type: "function";
    readonly name: "latestASPRoot";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "root_";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}, {
    readonly type: "function";
    readonly name: "latestIPFSCID";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "ipfsCID_";
        readonly type: "bytes";
    }];
    readonly stateMutability: "view";
}];
/** Minimal ABI fragment for the Entrypoint deposit function. */
declare const ENTRYPOINT_DEPOSIT_ABI: readonly [{
    readonly type: "function";
    readonly name: "deposit";
    readonly inputs: readonly [{
        readonly name: "_proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[4]";
        }];
    }, {
        readonly name: "_noteData";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "_aspCiphertext";
        readonly type: "bytes";
    }];
    readonly outputs: readonly [];
    readonly stateMutability: "payable";
}];
/** Minimal ABI fragment for the PoolVault ragequit function. */
declare const POOL_VAULT_RAGEQUIT_ABI: readonly [{
    readonly type: "function";
    readonly name: "ragequit";
    readonly inputs: readonly [{
        readonly name: "_proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[7]";
        }];
    }];
    readonly outputs: readonly [];
    readonly stateMutability: "nonpayable";
}];
/** ABI event fragments for PoolVault state tree leaf updates (from ITreeUpdates). */
declare const POOL_VAULT_EVENTS_ABI: readonly [{
    readonly type: "event";
    readonly name: "LeafInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "LeavesInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaves";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_startIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "LeafUpdated";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/**
 * Narrow ABI for state-tree leaf reconstruction. PoolVault emits
 * `LeavesInserted` for every tree mutation (deposit, transact, ragequit), so
 * this single event is sufficient to rebuild the leaf array. Used by the
 * paginated leaf-fetch path; keeping the ABI narrow reduces per-chunk response
 * size and lowers the chance of hitting RPC log-count limits.
 */
declare const POOL_VAULT_LEAVES_INSERTED_ABI: readonly [{
    readonly type: "event";
    readonly name: "LeavesInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaves";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_startIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/**
 * Combined ABI event fragments covering all PoolVault tree-mutation events.
 * Retained for callers that need the full event set; leaf reconstruction uses
 * {@link POOL_VAULT_LEAVES_INSERTED_ABI} instead.
 */
declare const POOL_VAULT_ALL_EVENTS_ABI: readonly [{
    readonly type: "event";
    readonly name: "LeafInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "LeavesInserted";
    readonly inputs: readonly [{
        readonly name: "_newLeaves";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_startIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "LeafUpdated";
    readonly inputs: readonly [{
        readonly name: "_newLeaf";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_root";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "_leafIndex";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}, {
    readonly type: "event";
    readonly name: "Transacted";
    readonly inputs: readonly [{
        readonly name: "outputCommitments";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "nullifierHashes";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "asset";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "withdrawnValue";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "caller";
        readonly type: "address";
        readonly indexed: true;
    }];
}, {
    readonly type: "event";
    readonly name: "Ragequit";
    readonly inputs: readonly [{
        readonly name: "ragequitter";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "asset";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "value";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "commitment";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "nullifierHash";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "label";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/** ABI event fragment for the PoolVault Note event (emitted per output note). */
declare const POOL_VAULT_NOTE_EVENT_ABI: readonly [{
    readonly type: "event";
    readonly name: "Note";
    readonly inputs: readonly [{
        readonly name: "hint";
        readonly type: "bytes32";
        readonly indexed: true;
    }, {
        readonly name: "data";
        readonly type: "bytes";
        readonly indexed: false;
    }];
}];
/** ABI event fragment for the PoolVault Transacted event (emitted per successful transact call). */
declare const POOL_VAULT_TRANSACTED_EVENT_ABI: readonly [{
    readonly type: "event";
    readonly name: "Transacted";
    readonly inputs: readonly [{
        readonly name: "outputCommitments";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "nullifierHashes";
        readonly type: "uint256[]";
        readonly indexed: false;
    }, {
        readonly name: "asset";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "withdrawnValue";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "caller";
        readonly type: "address";
        readonly indexed: true;
    }];
}];
/** ABI event fragment for the PoolVault Deposited event (emitted per successful deposit). */
declare const POOL_VAULT_DEPOSITED_EVENT_ABI: readonly [{
    readonly type: "event";
    readonly name: "Deposited";
    readonly inputs: readonly [{
        readonly name: "outputCommitment";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "asset";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "depositedValue";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "caller";
        readonly type: "address";
        readonly indexed: true;
    }];
}];
/** ABI event fragment for the PoolVault Ragequit event (emitted per successful ragequit call). */
declare const POOL_VAULT_RAGEQUIT_EVENT_ABI: readonly [{
    readonly type: "event";
    readonly name: "Ragequit";
    readonly inputs: readonly [{
        readonly name: "ragequitter";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "asset";
        readonly type: "address";
        readonly indexed: true;
    }, {
        readonly name: "value";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "commitment";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "nullifierHash";
        readonly type: "uint256";
        readonly indexed: false;
    }, {
        readonly name: "label";
        readonly type: "uint256";
        readonly indexed: false;
    }];
}];
/** Minimal ABI fragment for the PoolVault transact function. */
declare const POOL_VAULT_TRANSACT_ABI: readonly [{
    readonly type: "function";
    readonly name: "transact";
    readonly inputs: readonly [{
        readonly name: "_proof";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[][]";
        }];
    }, {
        readonly name: "_transactParams";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "processor";
            readonly type: "address";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "_noteData";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }];
    readonly outputs: readonly [];
    readonly stateMutability: "nonpayable";
}];
/**
 * Minimal ABI for `PrivacyPoolRelay.relayBatch` — the array form of transact used by
 * the self-submit batch path (a gas-paying user submits their own atomic batch with a
 * zero fee, instead of routing through a relayer). Mirrors the on-chain
 * `relayBatch(TransactProof[], TransactParams[], NoteData[][])`; each `TransactProof`
 * tuple is identical to the single `transact` proof, just wrapped in an array.
 */
declare const PP_RELAY_BATCH_ABI: readonly [{
    readonly type: "function";
    readonly name: "relayBatch";
    readonly inputs: readonly [{
        readonly name: "_proofs";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "pA";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pB";
            readonly type: "uint256[2][2]";
        }, {
            readonly name: "pC";
            readonly type: "uint256[2]";
        }, {
            readonly name: "pubSignals";
            readonly type: "uint256[][]";
        }];
    }, {
        readonly name: "_transactParams";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "processor";
            readonly type: "address";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }, {
        readonly name: "_noteData";
        readonly type: "tuple[][]";
        readonly components: readonly [{
            readonly name: "hint";
            readonly type: "bytes32";
        }, {
            readonly name: "data";
            readonly type: "bytes";
        }];
    }];
    readonly outputs: readonly [];
    readonly stateMutability: "payable";
}];
/** Minimal ABI fragment for ERC20 allowance reads. */
declare const ERC20_ABI: readonly [{
    readonly type: "function";
    readonly name: "allowance";
    readonly inputs: readonly [{
        readonly name: "owner";
        readonly type: "address";
    }, {
        readonly name: "spender";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "uint256";
    }];
    readonly stateMutability: "view";
}];
/** Minimal ABI fragment for ERC20 approve writes. */
declare const ERC20_APPROVE_ABI: readonly [{
    readonly type: "function";
    readonly name: "approve";
    readonly inputs: readonly [{
        readonly name: "spender";
        readonly type: "address";
    }, {
        readonly name: "amount";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bool";
    }];
    readonly stateMutability: "nonpayable";
}];

/** Set of chain IDs supported by the SDK. */
declare const SUPPORTED_CHAIN_IDS: ReadonlySet<number>;

/**
 * ABI type definition for the PayoutRouting struct encoded as processor data.
 * Must match `IPrivacyPoolRelay.PayoutRouting` field-for-field: PrivacyPoolRelay
 * decodes this tuple from `transactParams.data` and reverts if `msg.value`
 * does not equal `nativeGas`.
 */
declare const PAYOUT_ROUTING_ABI: readonly [{
    readonly type: "tuple";
    readonly components: readonly [{
        readonly name: "recipient";
        readonly type: "address";
    }, {
        readonly name: "feeRecipient";
        readonly type: "address";
    }, {
        readonly name: "feeAmount";
        readonly type: "uint256";
    }, {
        readonly name: "nativeGas";
        readonly type: "uint256";
    }];
}];
/**
 * ABI type definition for the WHOLE batch of {@link PAYOUT_ROUTING_ABI} routings,
 * ABI-encoded as `PayoutRouting[]`. The relayer carries this array in the batch
 * fee commitment's `data`; the batch withdraw orchestrator decodes it to recover
 * each item's relayer-authoritative fee split before proof generation.
 */
declare const PAYOUT_ROUTING_ARRAY_ABI: readonly [{
    readonly type: "tuple[]";
    readonly components: readonly [{
        readonly name: "recipient";
        readonly type: "address";
    }, {
        readonly name: "feeRecipient";
        readonly type: "address";
    }, {
        readonly name: "feeAmount";
        readonly type: "uint256";
    }, {
        readonly name: "nativeGas";
        readonly type: "uint256";
    }];
}];
/**
 * ABI type definition for the RelaySwaps.SwapRouting struct encoded as processor data.
 * Must match `RelaySwaps.SwapRouting` field-for-field: includes the full swapCalldata,
 * proof-bound to the ZK proof via the context hash over `transactParams.data`.
 */
declare const RELAY_SWAP_ROUTING_ABI: readonly [{
    readonly type: "tuple";
    readonly components: readonly [{
        readonly name: "swapTarget";
        readonly type: "address";
    }, {
        readonly name: "approvalAddress";
        readonly type: "address";
    }, {
        readonly name: "outputToken";
        readonly type: "address";
    }, {
        readonly name: "recipient";
        readonly type: "address";
    }, {
        readonly name: "feeRecipient";
        readonly type: "address";
    }, {
        readonly name: "fallbackAddress";
        readonly type: "address";
    }, {
        readonly name: "dustRecipient";
        readonly type: "address";
    }, {
        readonly name: "feeAmount";
        readonly type: "uint256";
    }, {
        readonly name: "minOutputAmount";
        readonly type: "uint256";
    }, {
        readonly name: "nativeGas";
        readonly type: "uint256";
    }, {
        readonly name: "swapValue";
        readonly type: "uint256";
    }, {
        readonly name: "gasSwapMaxInput";
        readonly type: "uint256";
    }, {
        readonly name: "gasSwapCalldata";
        readonly type: "bytes";
    }, {
        readonly name: "swapCalldata";
        readonly type: "bytes";
    }, {
        readonly name: "dustRescue";
        readonly type: "tuple";
        readonly components: readonly [{
            readonly name: "chainId";
            readonly type: "uint256";
        }, {
            readonly name: "tokenId";
            readonly type: "address";
        }, {
            readonly name: "isCanonical";
            readonly type: "bool";
        }, {
            readonly name: "spendingPubKey";
            readonly type: "bytes";
        }, {
            readonly name: "viewingPubKey";
            readonly type: "bytes";
        }];
    }];
}];
/**
 * keccak256 of SwapRouting's EIP-712-style encodeType string, mirroring
 * `RelaySwaps.ROUTING_TYPEHASH()` — see that function's NatSpec (RelaySwaps.sol) for the
 * string this hashes and RoutingLayout.t.sol (packages/swaps/contracts/test) for the test
 * that keeps it honest against the struct's actual compiled shape. Read the deployed
 * contract's `ROUTING_TYPEHASH()` and compare against this constant before proving — a
 * mismatch means this SDK build and that specific RelaySwaps deployment disagree on
 * SwapRouting's shape (RC-32).
 */
declare const RELAY_SWAP_ROUTING_TYPEHASH: Hex;

/** Default LiFi integrator identifier sent with API requests. */
declare const DEFAULT_LIFI_INTEGRATOR = "privacy-pools-v2";
/**
 * Minimal ABI fragment for RelaySwaps.approvedRouters(address).
 * Used by both PoolSessionSwapDeposit and PoolSessionReshield to validate
 * that a LiFi quote's transactionTo / approvalAddress is on the protocol
 * owner's vetted router allowlist before submitting or proof-binding it.
 */
declare const RELAY_SWAPS_APPROVED_ROUTERS_ABI: readonly [{
    readonly name: "approvedRouters";
    readonly type: "function";
    readonly stateMutability: "view";
    readonly inputs: readonly [{
        readonly name: "";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bool";
    }];
}];
/**
 * Minimal ABI fragment for RelaySwaps.ROUTING_TYPEHASH(). RC-32: SwapRouting is never part
 * of any external function's ABI (execute() decodes it from opaque bytes), so a client and
 * an older deployed RelaySwaps can silently disagree on its shape until a proof has already
 * been spent on a call that panics mid-decode. Read alongside RELAY_SWAPS_APPROVED_ROUTERS_ABI
 * before proving and compare against RELAY_SWAP_ROUTING_TYPEHASH.
 */
declare const RELAY_SWAPS_ROUTING_TYPEHASH_ABI: readonly [{
    readonly name: "ROUTING_TYPEHASH";
    readonly type: "function";
    readonly stateMutability: "pure";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bytes32";
    }];
}];
/**
 * `RelaySwaps.approvedZaps(zap)` — the owner allowlist of PPYieldTokenZaps that
 * `executeUnwrapped()` may redeem yield shares through. The SDK reads it pre-proof so a yield
 * note is never bound to a swap the processor will refuse.
 */
declare const RELAY_SWAPS_APPROVED_ZAPS_ABI: readonly [{
    readonly type: "function";
    readonly name: "approvedZaps";
    readonly stateMutability: "view";
    readonly inputs: readonly [{
        readonly name: "zap";
        readonly type: "address";
    }];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "bool";
    }];
}];
/**
 * ABI fragment for CalldataVerificationFacet.extractMainParameters.
 * Used by PoolSessionWithdrawAndSwap to verify the swap output recipient
 * on cross-chain paths by decoding BridgeData.receiver from transactionData.
 * Confirmed live on the LiFi Diamond on Arbitrum mainnet (2026-07-23).
 */
declare const CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI: readonly [{
    readonly name: "extractMainParameters";
    readonly type: "function";
    readonly stateMutability: "pure";
    readonly inputs: readonly [{
        readonly name: "data";
        readonly type: "bytes";
    }];
    readonly outputs: readonly [{
        readonly name: "bridge";
        readonly type: "string";
    }, {
        readonly name: "sendingAssetId";
        readonly type: "address";
    }, {
        readonly name: "receiver";
        readonly type: "address";
    }, {
        readonly name: "amount";
        readonly type: "uint256";
    }, {
        readonly name: "destinationChainId";
        readonly type: "uint256";
    }, {
        readonly name: "hasSourceSwaps";
        readonly type: "bool";
    }, {
        readonly name: "hasDestinationCall";
        readonly type: "bool";
    }];
}];
/**
 * ABI fragment for CalldataVerificationFacet.extractGenericSwapParameters.
 * Used by PoolSessionWithdrawAndSwap to verify the swap output recipient
 * on same-chain paths by decoding the GenericSwapFacet receiver param.
 * Confirmed live on the LiFi Diamond on Arbitrum mainnet (2026-07-23).
 */
declare const CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI: readonly [{
    readonly name: "extractGenericSwapParameters";
    readonly type: "function";
    readonly stateMutability: "pure";
    readonly inputs: readonly [{
        readonly name: "data";
        readonly type: "bytes";
    }];
    readonly outputs: readonly [{
        readonly name: "sendingAssetId";
        readonly type: "address";
    }, {
        readonly name: "amount";
        readonly type: "uint256";
    }, {
        readonly name: "receiver";
        readonly type: "address";
    }, {
        readonly name: "receivingAssetId";
        readonly type: "address";
    }, {
        readonly name: "receivingAmount";
        readonly type: "uint256";
    }];
}];
/**
 * LiFi's Executor and the ERC20Proxy it pulls the caller's tokens through, by chain id
 * (lifinance/contracts `deployments/<chain>.json`; each `Executor.erc20Proxy()` read on-chain
 * 2026-10-02). Used to compose a same-chain swap into a native-coin deposit as one
 * `swapAndExecute` call. A chain absent here refuses that deposit.
 */
declare const LIFI_SWAP_EXECUTORS: Readonly<Record<number, {
    executor: Address;
    erc20Proxy: Address;
}>>;
/** `Executor.swapAndExecute`: each `LibSwap.SwapData` call is sent its `fromAmount` as `msg.value` when native. */
declare const LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI: readonly [{
    readonly name: "swapAndExecute";
    readonly type: "function";
    readonly stateMutability: "payable";
    readonly inputs: readonly [{
        readonly name: "_transactionId";
        readonly type: "bytes32";
    }, {
        readonly name: "_swapData";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "callTo";
            readonly type: "address";
        }, {
            readonly name: "approveTo";
            readonly type: "address";
        }, {
            readonly name: "sendingAssetId";
            readonly type: "address";
        }, {
            readonly name: "receivingAssetId";
            readonly type: "address";
        }, {
            readonly name: "fromAmount";
            readonly type: "uint256";
        }, {
            readonly name: "callData";
            readonly type: "bytes";
        }, {
            readonly name: "requiresDeposit";
            readonly type: "bool";
        }];
    }, {
        readonly name: "_transferredAssetId";
        readonly type: "address";
    }, {
        readonly name: "_receiver";
        readonly type: "address";
    }, {
        readonly name: "_amount";
        readonly type: "uint256";
    }];
    readonly outputs: readonly [];
}];
/**
 * The rest of LiFi's Executor surface the SDK screens for. `swapAndCompleteBridgeTokens` pulls
 * the caller's whole allowance to the Executor itself; `erc20Proxy()` identifies an Executor
 * on-chain (the Diamond and the ERC20Proxy revert on it).
 */
declare const LIFI_EXECUTOR_SCREENING_ABI: readonly [{
    readonly name: "swapAndCompleteBridgeTokens";
    readonly type: "function";
    readonly stateMutability: "payable";
    readonly inputs: readonly [{
        readonly name: "_transactionId";
        readonly type: "bytes32";
    }, {
        readonly name: "_swapData";
        readonly type: "tuple[]";
        readonly components: readonly [{
            readonly name: "callTo";
            readonly type: "address";
        }, {
            readonly name: "approveTo";
            readonly type: "address";
        }, {
            readonly name: "sendingAssetId";
            readonly type: "address";
        }, {
            readonly name: "receivingAssetId";
            readonly type: "address";
        }, {
            readonly name: "fromAmount";
            readonly type: "uint256";
        }, {
            readonly name: "callData";
            readonly type: "bytes";
        }, {
            readonly name: "requiresDeposit";
            readonly type: "bool";
        }];
    }, {
        readonly name: "_transferredAssetId";
        readonly type: "address";
    }, {
        readonly name: "_receiver";
        readonly type: "address";
    }];
    readonly outputs: readonly [];
}, {
    readonly name: "erc20Proxy";
    readonly type: "function";
    readonly stateMutability: "view";
    readonly inputs: readonly [];
    readonly outputs: readonly [{
        readonly name: "";
        readonly type: "address";
    }];
}];

/**
 * Extracts the bridge's guaranteed destination delivery (`sendParams.minAmountLD`)
 * from a Stargate-V2 main-leg diamond calldata. LiFi caps the destination
 * contract-call's budget at this amount, so a destination deposit costing more can
 * never succeed — even at full delivery.
 *
 * @param data - The full LiFi diamond calldata (`transactionRequest.data`).
 * @returns The minAmountLD, or `undefined` when the calldata is not a recognized
 *   Stargate-V2 facet call (e.g. an Across route — no LZ fee, no such cap).
 */
declare function decodeStargateDestBudget(data: Hex$1): bigint | undefined;

/**
 * Extracts the `fromAmount` LiFi encoded for OUR destination contract call from a LiFi
 * diamond calldata (`transactionRequest.data`), by locating the destination payload that
 * embeds `depositCallData` verbatim.
 *
 * Measured 2026-09-23/24 against li.quest on mainnet → Optimism / Base / Arbitrum / BSC:
 * LiFi ignores `contractCalls[].fromAmount` and always encodes the route's guaranteed
 * delivery (the last swap step's `toAmountMin`, or the bridge's minimum when there is no
 * destination swap). For a native-coin call the Executor sends exactly this value as
 * `msg.value`; for an ERC-20 call it only sizes the approval (LiFi max-approves), the
 * call may pull up to the Executor's full balance.
 *
 * @param transactionData - The full LiFi diamond calldata.
 * @param depositCallData - Our destination call's calldata (the one embedded in the quote).
 * @returns The encoded `fromAmount`, or `undefined` when no destination payload embedding
 *   `depositCallData` is found (a same-chain quote, or an unrecognised payload layout).
 */
declare function decodeLiFiDestinationCallAmount(transactionData: Hex$1, depositCallData: Hex$1): bigint | undefined;

/**
 * Extra relayer gas allowance on an Across leg that ends in our destination call, as a share
 * of the relayer gas fee LiFi quoted (5_000 = half that fee again). The filler keeps every unit
 * of it and nothing is refunded, so it is sized to the miss measured below with room for gas to
 * move between the quote and the fill, not more.
 *
 * LiFi builds the Across deposit with no headroom: `outputAmount` is the input minus exactly the
 * fee Across suggested at quote time. A fill that runs our deposit (a Groth16 verify and a
 * LeanIMT insert) is gas-heavy, and when the filler's own estimate at fill time comes out above
 * the quote, no relayer fills, the deposit expires and Across refunds the RelaySwaps processor.
 * Measured on an Optimism to BNB Chain reshield (deposit 3815725, 2026-10-13): the deposit left
 * the filler 0.0339 USDT, about 0.0204 of it for gas, while Across's suggested-fees for that
 * exact message asks 0.0393 of which 0.0258 is gas (27% over the quote's gas allowance), and it
 * was never filled.
 */
declare const ACROSS_RELAYER_GAS_HEADROOM_BPS = 5000n;
/**
 * Lowers what an Across leg delivers by `headroom` (destination token units), so the filler
 * keeps that much more, and lowers our destination call's encoded `fromAmount` by the same
 * amount so LiFi's Executor still holds what the call asks for.
 *
 * `swapAndStartBridgeTokensViaAcrossV4` recomputes `outputAmount` on chain as
 * `minAmount * outputAmountMultiplier / 1e18` after its source swaps, so the multiplier is
 * scaled with it; `startBridgeTokensViaAcrossV4` uses `outputAmount` as given.
 *
 * Returns `undefined`, leaving the quote as LiFi built it, when the calldata is not an
 * AcrossFacetV4 call, when the destination payload is anything other than our call alone
 * (a destination swap sits between the bridge and the call and owns its own amounts; see
 * {@link spliceAcrossFillHeadroom}), or when the headroom would consume the whole delivery.
 *
 * @param transactionData - The full LiFi diamond calldata.
 * @param depositCallData - Our destination call's calldata, embedded in the payload.
 * @param headroom - What to leave the filler on top of LiFi's quote, in destination token units.
 * @returns The patched calldata and the call's new encoded `fromAmount`, and
 *   `reduction`, how much less the leg now delivers (destination token units).
 */
declare function applyAcrossFillHeadroom(transactionData: Hex$1, depositCallData: Hex$1, headroom: bigint): {
    transactionData: Hex$1;
    destinationCallAmount: bigint;
    reduction: bigint;
} | undefined;
/**
 * Whether `transactionData` is an AcrossFacetV4 call whose destination payload runs at least one
 * swap before our call. {@link applyAcrossFillHeadroom} cannot patch that layout: the swap's
 * amount is fixed in the aggregator's calldata, and a smaller delivery reverts it and sends the
 * bridged funds to the fallback address. {@link spliceAcrossFillHeadroom} covers it instead.
 */
declare function hasAcrossDestinationSwap(transactionData: Hex$1, depositCallData: Hex$1): boolean;
/**
 * Leaves an Across filler headroom on a route LiFi cannot lower after the fact, by combining two
 * quotes for the same request: `full` for the whole input, and `reduced` for the input less the
 * headroom. The source side (BridgeData and source swaps) comes from `full`, so the whole input
 * is deposited; the Across leg and the destination payload come from `reduced`, so the filler
 * delivers what LiFi priced for the smaller input and the destination swap and our call are
 * built by LiFi for exactly that delivery. The filler keeps the difference: its quoted fee plus
 * the headroom.
 *
 * `swapAndStartBridgeTokensViaAcrossV4` recomputes the delivery on chain as
 * `minAmount * outputAmountMultiplier / 1e18`, so the multiplier is set against `full`'s
 * `minAmount`, rounded up so the delivery is at least `reduced`'s. A larger post-swap amount
 * raises the delivery proportionally, as it would on either quote alone; the Executor returns
 * whatever the destination swap does not consume to the payload's receiver.
 *
 * `BridgeData.transactionId` is taken from `reduced`, so it matches the destination payload
 * LiFi encoded with it (each quote carries its own id, the same in both places).
 *
 * Returns `undefined` when the two quotes cannot be combined: either is not an AcrossFacetV4
 * call ending in our call, they bridge a different token on either side, between different
 * chains, or through a different receiver, refund address or fallback, either quote's ids
 * disagree, the combined delivery would not cover the destination's first step, or it leaves
 * the filler no more than `full` did.
 *
 * @param full - LiFi diamond calldata quoted for the whole input.
 * @param reduced - LiFi diamond calldata quoted for the input less the headroom.
 * @param depositCallData - Our destination call's calldata, embedded in both payloads.
 * @returns The combined calldata and the call's encoded `fromAmount` in it.
 */
declare function spliceAcrossFillHeadroom(full: Hex$1, reduced: Hex$1, depositCallData: Hex$1): {
    transactionData: Hex$1;
    destinationCallAmount: bigint;
} | undefined;
/**
 * The fill headroom for a LiFi step whose bridge is Across: the relayer gas fee LiFi quoted
 * for the Across leg, scaled by {@link ACROSS_RELAYER_GAS_HEADROOM_BPS} and converted to the
 * destination token at the leg's own quoted rate. `undefined` when the step has no Across leg
 * or its fee breakdown does not carry the gas fee in the leg's input token.
 */
declare function acrossFillHeadroomFor(includedSteps: readonly AcrossHeadroomStep[] | undefined): bigint | undefined;
/**
 * The same headroom as {@link acrossFillHeadroomFor}, in the units of the step's own input
 * (`stepFromAmount`), converted at the ratio of that input to what reaches the Across leg.
 * This is what {@link spliceAcrossFillHeadroom}'s reduced quote takes off the input.
 */
declare function acrossFillHeadroomInputFor(includedSteps: readonly AcrossHeadroomStep[] | undefined, stepFromAmount: bigint): bigint | undefined;
/** The subset of a LiFi `includedSteps` entry {@link acrossFillHeadroomFor} reads. */
interface AcrossHeadroomStep {
    tool: string;
    action: {
        fromToken: {
            address: string;
        };
    };
    estimate: {
        fromAmount: string;
        toAmount: string;
        feeCosts?: readonly {
            name: string;
            amount: string;
            token: {
                address: string;
            };
        }[];
    };
}

/**
 * Asserts that the LiFi `transactionData` blob contains the deposit calldata and
 * Entrypoint address verbatim at the raw byte level, before the quote is proof-bound.
 *
 * Passing this check is necessary but not sufficient for a safe payload — it is one
 * layer in a comprehensive validation suite. The check operates below the ABI layer
 * because Diamond proxies re-encode the outer facet call while preserving the inner
 * `contractCalls` struct bytes verbatim; ABI decoding alone cannot reliably cover
 * that boundary.
 *
 * @param lifiTransactionData - The `transactionData` field from the LiFi quote.
 * @param depositCallData - The `Entrypoint.deposit()` calldata from `PrepareDepositResult`.
 * @param depositTargetAddress - The Entrypoint address from `PrepareDepositResult.to`.
 * @param chainId - Chain ID, included in error messages for diagnostic context.
 *
 * @throws {LiFiDepositCalldataNotFound} If `depositCallData` is not found verbatim.
 * @throws {LiFiDepositTargetNotFound} If `depositTargetAddress` (ABI-padded) is not found.
 */
declare function assertDepositEmbeddedInLiFiCalldata(lifiTransactionData: Hex, depositCallData: Hex, depositTargetAddress: Address, chainId: number): void;

/**
 * Whether `transactionData` calls one of LiFi Executor's entry points, whatever contract it targets.
 * The Executor runs arbitrary calls for anyone, so such a transaction can move funds anywhere.
 */
declare function isLiFiExecutorCall(transactionData: Hex): boolean;
/**
 * Whether `address` is a LiFi Executor: any one in {@link LIFI_SWAP_EXECUTORS}, on any chain, or any
 * contract answering `erc20Proxy()` with a non-zero address (how every Executor version identifies
 * itself; the Diamond and the ERC20Proxy revert on it). Any allowance granted to it, or balance left
 * in it, can be taken by anyone. An `erc20Proxy()` revert or empty return means "not an executor";
 * any other read failure (transport, RPC, decoding) is rethrown so screening fails closed rather
 * than passing an unlisted Executor.
 *
 * @param readErc20Proxy - Reads `erc20Proxy()` on `address` (abi: {@link LIFI_EXECUTOR_SCREENING_ABI}).
 * @throws On read failures other than an `erc20Proxy()` revert or empty return.
 */
declare function isLiFiExecutor(address: Address, readErc20Proxy: (address: Address) => Promise<unknown>): Promise<boolean>;

/**
 * LiFi's spelling of the native coin. Privacy Pools uses `NATIVE_ASSET_ADDRESS`
 * (0xEeee…EEeE) in entrypoint asset config, notes, and RelaySwaps; LiFi uses the
 * zero address. LiFi accepts either on a request but always ECHOES the zero
 * address in `step.action.fromToken/toToken`.
 */
declare const LIFI_NATIVE_TOKEN_ADDRESS: Address;
/**
 * Rewrites any spelling of the native coin to Privacy Pools' canonical
 * `NATIVE_ASSET_ADDRESS`; every other address passes through unchanged.
 *
 * Applied at the provider boundary (`LiFiSwapQuoteProvider`'s result extractors)
 * so a `SwapQuoteResult` / `SwapAndDepositQuoteResult` never carries LiFi's
 * zero-address spelling of native downstream — every consumer of
 * `fromTokenAddress` / `toTokenAddress`, now and later, sees one canonical form.
 * With this in place the session-level `isSameToken` cross-check (below) is
 * belt-and-suspenders against a hand-built or future non-normalized quote, not
 * the sole fix.
 */
declare function canonicalTokenAddress(address: string): Address;
/**
 * Whether two token addresses denote the same asset: case-insensitive, and
 * treating both spellings of the native coin as one token.
 *
 * Used by the swap sessions to cross-check the route LiFi echoes against the
 * route that was requested. A literal compare there rejected every quote with
 * native on either leg — the request carried 0xEeee…, the echo came back
 * 0x0000… — so ETH-pool exits, receive-as-ETH and ETH-funded swap-deposits all
 * failed with `SwapQuoteMismatch` before any calldata was bound. The check's
 * purpose (never proof-bind a route to the WRONG token) is unchanged: a real
 * ERC20 answered with the zero address, or native answered with some other
 * token, is still a mismatch.
 */
declare function isSameToken(a: string, b: string): boolean;

/**
 * Asserts a prepared transaction targets the expected contract and calls the
 * expected function before it is handed to a wallet for signing. Defends the
 * prepare/execute split: an attacker-supplied or tampered `PrepareXResult`
 * could otherwise carry an arbitrary `to` + calldata (e.g. `to: token,
 * data: approve(attacker, MAX)`), and the execute step would sign it blindly.
 *
 * @returns The decoded function name and args. Callers that need argument
 *   values at execute time must read them from this return value, not from
 *   loose result fields — only the calldata has been validated.
 * @throws {UnexpectedTransactionTarget} If `tx.to` differs from `expected.to`
 *   (case-insensitive), the calldata fails to decode against `expected.abi`,
 *   or the decoded function name differs from `expected.functionName`.
 */
declare function assertPreparedTxMatches(tx: PreparedTransaction, expected: {
    to: Address;
    abi: Abi;
    functionName: string;
}): {
    functionName: string;
    args: readonly unknown[];
};

/**
 * Builds a {@link RelayerInfo} from what the relayer itself publishes on `/v1/details`, so
 * neither `address` (its signer) nor `processorAddress` (PrivacyPoolRelay — the processor
 * plain relayed withdrawals/transfers bind into their proof) is hand-copied (minr #30).
 *
 * @throws {InvalidRelayerConfig} If the relayer predates discovery and publishes no `relayerAddress`.
 */
declare function relayerInfoFromDetails(relayer: {
    url: string;
    name: string;
    status?: RelayerInfo["status"];
}, details: RelayerChainDetails): RelayerInfo;
/**
 * Maps the relayer's published `yield[]` wrappers onto {@link YieldDeployment}s, one per
 * share, so `PoolSessionBuilder.withRelayerDetails()` can enable every wrapper the relayer
 * actually relays (router = the processor bound into yield withdrawal proofs).
 */
declare function yieldDeploymentsFromDetails(details: RelayerChainDetails): YieldDeployment[];
/** The RelaySwaps address the relayer relays swaps through, or undefined when it supports none. */
declare function relaySwapsAddressFromDetails(details: RelayerChainDetails): Address | undefined;

/** Resolve by share only. An underlying address remains a plain deposit target. */
declare function yieldDepositTargetFor(targets: YieldDepositTarget[], share: Address): YieldDepositTarget | undefined;
/** Token LiFi delivers to the configured router. */
declare function yieldDepositFundingToken(target: YieldDepositTarget): Address;
/**
 * Size and prepare a router deposit funded by LiFi. Never returns wallet approvals.
 *
 * @param recipient - Optional third-party recipient identity (reshield-and-transfer's yield-share
 *   output). Omitted: self-deposit, unchanged from before. Present: routes through
 *   `prepareYieldDepositFor` instead, and the returned `noteSecret` (when the out-of-band fallback
 *   fired) is forwarded on the result.
 */
declare function prepareYieldSwapDeposit(target: YieldDepositTarget, budget: bigint, headroomPpm?: bigint, recipient?: YieldDepositForRecipient): Promise<PrepareDepositResult<PreparedTransaction, Address>>;
/** Check the proof's share/value and the encoded cap against the prepared metadata. */
declare function assertYieldDepositMatches(target: YieldDepositTarget, result: Pick<PrepareDepositResult<PreparedTransaction, Address>, "depositTx" | "pendingNote">, budget?: bigint): void;
/**
 * Adapts an EVM {@link YieldDepositTarget} (a `session.yields` entry) to core-sdk's chain-agnostic
 * {@link YieldSwapDepositTarget}, so core's swap/reshield/swap-deposit sessions can size, prepare
 * and verify a router deposit without touching the router ABI.
 */
declare function toYieldSwapDepositTarget(target: YieldDepositTarget): YieldSwapDepositTarget<PreparedTransaction, Address>;

export { ACROSS_RELAYER_GAS_HEADROOM_BPS, ASPRegistryInteractor, ASP_REGISTRY_ABI, type AcrossHeadroomStep, CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI, CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI, ChainSchema, type CreateViemRPCInteractorConfig, CryptoService, DEFAULT_LIFI_INTEGRATOR, DEPLOYMENTS, DEPOSIT_SHARES_DISCOUNT_BPS, DEPOSIT_SLIPPAGE_BPS, type DeploymentAddresses, type EIP1193Provider, EIP1193WalletInteractor, type EIP1193WalletInteractorConfig, ENTRYPOINT_ABI, ENTRYPOINT_DEPOSIT_ABI, ERC20_ABI, ERC20_APPROVE_ABI, EvmAddressEqualityComparator, EvmAddressFieldConverter, type EvmChainExtensions, EvmContextHashService, EvmEntrypointChainAdapter, EvmKeystoreChainAdapter, EvmNoteDiscoveryService, EvmPayoutRoutingCodec, EvmPoolSession, type EvmPoolSessionConfig, EvmPoolSessionYieldDeposit, type EvmPoolSessionYieldDepositConfig, EvmPoolSessionYieldEarned, type EvmPoolSessionYieldEarnedConfig, EvmPoolSessionYieldWithdraw, type EvmPoolSessionYieldWithdrawConfig, EvmPoolVaultChainAdapter, EvmPreparedTxVerifier, EvmRelayBatchCodec, EvmSwapChainAdapter, type EvmSwapChainAdapterConfig, EvmYieldRouterCodec, type EvmYieldRouterCodecConfig, GetAccountsResultSchema, type IPPRouterInteractor, type IPPYieldTokenInteractor, type IPPYieldTokenZapInteractor, KEYSTORE_ABI, KEYSTORE_AUTH_EVENTS_ABI, KEYSTORE_EVENTS_ABI, LIFI_EXECUTOR_SCREENING_ABI, LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI, LIFI_NATIVE_TOKEN_ADDRESS, LIFI_SWAP_EXECUTORS, LOCAL_FORK_YIELD_DEPLOYMENT, LiFiSwapQuoteProvider, type LiFiSwapQuoteProviderConfig, type LiFiSwapQuoteProviderDependencies, PAYOUT_ROUTING_ABI, PAYOUT_ROUTING_ARRAY_ABI, POOL_VAULT_ABI, POOL_VAULT_ALL_EVENTS_ABI, POOL_VAULT_DEPOSITED_EVENT_ABI, POOL_VAULT_EVENTS_ABI, POOL_VAULT_LEAVES_INSERTED_ABI, POOL_VAULT_NOTE_EVENT_ABI, POOL_VAULT_RAGEQUIT_ABI, POOL_VAULT_RAGEQUIT_EVENT_ABI, POOL_VAULT_TRANSACTED_EVENT_ABI, POOL_VAULT_TRANSACT_ABI, PPRouterInteractor, PPYieldTokenInteractor, PPYieldTokenZapInteractor, PP_RELAY_BATCH_ABI, PP_ROUTER_ABI, PP_ROUTER_DEPOSIT_ABI, PP_ROUTER_DEPOSIT_NATIVE_ABI, PP_ROUTER_WITHDRAW_ABI, PP_YIELD_TOKEN_ABI, PP_YIELD_TOKEN_REDEEM_ABI, PP_YIELD_TOKEN_ZAP_REDEEM_ABI, type PersistentStorageConfig, PoolSessionBuilder, type PoolSessionBuilderConfig, PoolSessionBuilderConfigSchema, type PoolSessionSimpleConfig, ProofService, type ProtocolKeys, RELAY_SWAPS_APPROVED_ROUTERS_ABI, RELAY_SWAPS_APPROVED_ZAPS_ABI, RELAY_SWAPS_ROUTING_TYPEHASH_ABI, RELAY_SWAP_ROUTING_ABI, RELAY_SWAP_ROUTING_TYPEHASH, RelayerInteractor, RpcUrlSchema, SEPOLIA_CHAIN_ID, SUPPORTED_CHAIN_IDS, ViemRPCInteractor, type ViemRPCInteractorConfig, type ViemRPCInteractorDependencies, ViemWalletInteractor, type ViemWalletInteractorConfig, type WalletInteractorConfig, YIELD_DEPLOYMENTS, YIELD_DISPLAY_BADGE, YIELD_DISPLAY_SYMBOL, type YieldDeployment, type YieldDepositTarget, type YieldSessions, ZAP_SUPPLY_BUFFER_UNITS, acrossFillHeadroomFor, acrossFillHeadroomInputFor, applyAcrossFillHeadroom, assertDepositEmbeddedInLiFiCalldata, assertPayoutRoutingMatchesQuote, assertPreparedTxMatches, assertYieldDepositMatches, canonicalTokenAddress, createEvmEntrypointInteractor, createEvmKeystoreInteractor, createEvmPoolSession, createEvmPoolVaultInteractor, decodeLiFiDestinationCallAmount, decodeStargateDestBudget, getYieldDeployment, hasAcrossDestinationSwap, isLiFiExecutor, isLiFiExecutorCall, isPpUsdcSymbol, isSameToken, isYieldToken, prepareYieldSwapDeposit, relaySwapsAddressFromDetails, relayerInfoFromDetails, spliceAcrossFillHeadroom, toYieldDeploymentConfig, toYieldSwapDepositTarget, yieldDeploymentsFromDetails, yieldDepositFundingToken, yieldDepositTargetFor };
