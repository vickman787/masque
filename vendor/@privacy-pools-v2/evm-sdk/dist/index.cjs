'use strict';

var core_sdk_star2 = require('@privacy-pools-v2/core-sdk');
var viem = require('viem');
var utils_js = require('@noble/ciphers/utils.js');
var secp256k1_js = require('@noble/curves/secp256k1.js');
var sha3_js = require('@noble/hashes/sha3.js');
var ed25519_js = require('@noble/curves/ed25519.js');
var hkdf_js = require('@noble/hashes/hkdf.js');
var sha2_js = require('@noble/hashes/sha2.js');
var z = require('zod');
var chains = require('viem/chains');

function _interopDefault (e) { return e && e.__esModule ? e : { default: e }; }

function _interopNamespace(e) {
  if (e && e.__esModule) return e;
  var n = Object.create(null);
  if (e) {
    Object.keys(e).forEach(function (k) {
      if (k !== 'default') {
        var d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: function () { return e[k]; }
        });
      }
    });
  }
  n.default = e;
  return Object.freeze(n);
}

var core_sdk_star2__namespace = /*#__PURE__*/_interopNamespace(core_sdk_star2);
var z__default = /*#__PURE__*/_interopDefault(z);

var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __reExport = (target, mod, secondTarget) => (__copyProps(target, mod, "default"), secondTarget);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  ASPRegistryInteractor: () => ASPRegistryInteractor,
  CryptoService: () => CryptoService,
  DEPLOYMENTS: () => DEPLOYMENTS,
  DEPOSIT_SHARES_DISCOUNT_BPS: () => DEPOSIT_SHARES_DISCOUNT_BPS,
  DEPOSIT_SLIPPAGE_BPS: () => DEPOSIT_SLIPPAGE_BPS,
  EIP1193WalletInteractor: () => EIP1193WalletInteractor,
  ENTRYPOINT_DEPOSIT_ABI: () => ENTRYPOINT_DEPOSIT_ABI,
  EvmAddressEqualityComparator: () => EvmAddressEqualityComparator,
  EvmAddressFieldConverter: () => EvmAddressFieldConverter,
  EvmContextHashService: () => EvmContextHashService,
  EvmEntrypointChainAdapter: () => EvmEntrypointChainAdapter,
  EvmKeystoreChainAdapter: () => EvmKeystoreChainAdapter,
  EvmNoteDiscoveryService: () => EvmNoteDiscoveryService,
  EvmPayoutRoutingCodec: () => EvmPayoutRoutingCodec,
  EvmPoolSession: () => EvmPoolSession,
  EvmPoolSessionYieldDeposit: () => EvmPoolSessionYieldDeposit,
  EvmPoolSessionYieldEarned: () => EvmPoolSessionYieldEarned,
  EvmPoolSessionYieldWithdraw: () => EvmPoolSessionYieldWithdraw,
  EvmPoolVaultChainAdapter: () => EvmPoolVaultChainAdapter,
  EvmPreparedTxVerifier: () => EvmPreparedTxVerifier,
  EvmRelayBatchCodec: () => EvmRelayBatchCodec,
  EvmSwapChainAdapter: () => EvmSwapChainAdapter,
  EvmYieldRouterCodec: () => EvmYieldRouterCodec,
  LIFI_EXECUTOR_SCREENING_ABI: () => LIFI_EXECUTOR_SCREENING_ABI,
  LIFI_NATIVE_TOKEN_ADDRESS: () => LIFI_NATIVE_TOKEN_ADDRESS,
  LOCAL_FORK_YIELD_DEPLOYMENT: () => LOCAL_FORK_YIELD_DEPLOYMENT,
  LiFiSwapQuoteProvider: () => LiFiSwapQuoteProvider,
  PAYOUT_ROUTING_ABI: () => PAYOUT_ROUTING_ABI,
  PAYOUT_ROUTING_ARRAY_ABI: () => PAYOUT_ROUTING_ARRAY_ABI,
  PPRouterInteractor: () => PPRouterInteractor,
  PPYieldTokenInteractor: () => PPYieldTokenInteractor,
  PPYieldTokenZapInteractor: () => PPYieldTokenZapInteractor,
  PP_RELAY_BATCH_ABI: () => PP_RELAY_BATCH_ABI,
  PP_ROUTER_ABI: () => PP_ROUTER_ABI,
  PP_ROUTER_DEPOSIT_ABI: () => PP_ROUTER_DEPOSIT_ABI,
  PP_ROUTER_DEPOSIT_NATIVE_ABI: () => PP_ROUTER_DEPOSIT_NATIVE_ABI,
  PP_ROUTER_WITHDRAW_ABI: () => PP_ROUTER_WITHDRAW_ABI,
  PP_YIELD_TOKEN_ABI: () => PP_YIELD_TOKEN_ABI,
  PP_YIELD_TOKEN_REDEEM_ABI: () => PP_YIELD_TOKEN_REDEEM_ABI,
  PP_YIELD_TOKEN_ZAP_REDEEM_ABI: () => PP_YIELD_TOKEN_ZAP_REDEEM_ABI,
  PoolSessionBuilder: () => PoolSessionBuilder,
  ProofService: () => ProofService,
  RELAY_SWAP_ROUTING_ABI: () => RELAY_SWAP_ROUTING_ABI,
  RelayerInteractor: () => RelayerInteractor,
  SEPOLIA_CHAIN_ID: () => SEPOLIA_CHAIN_ID,
  ViemRPCInteractor: () => ViemRPCInteractor,
  ViemWalletInteractor: () => ViemWalletInteractor,
  YIELD_DEPLOYMENTS: () => YIELD_DEPLOYMENTS,
  YIELD_DISPLAY_BADGE: () => YIELD_DISPLAY_BADGE,
  YIELD_DISPLAY_SYMBOL: () => YIELD_DISPLAY_SYMBOL,
  ZAP_SUPPLY_BUFFER_UNITS: () => ZAP_SUPPLY_BUFFER_UNITS,
  assertDepositEmbeddedInLiFiCalldata: () => assertDepositEmbeddedInLiFiCalldata,
  assertYieldDepositMatches: () => assertYieldDepositMatches,
  canonicalTokenAddress: () => canonicalTokenAddress,
  createEvmEntrypointInteractor: () => createEvmEntrypointInteractor,
  createEvmKeystoreInteractor: () => createEvmKeystoreInteractor,
  createEvmPoolSession: () => createEvmPoolSession,
  createEvmPoolVaultInteractor: () => createEvmPoolVaultInteractor,
  decodeStargateDestBudget: () => decodeStargateDestBudget,
  getYieldDeployment: () => getYieldDeployment,
  isLiFiExecutor: () => isLiFiExecutor,
  isLiFiExecutorCall: () => isLiFiExecutorCall,
  isPpUsdcSymbol: () => isPpUsdcSymbol,
  isSameToken: () => isSameToken,
  isYieldToken: () => isYieldToken,
  prepareYieldSwapDeposit: () => prepareYieldSwapDeposit,
  relaySwapsAddressFromDetails: () => relaySwapsAddressFromDetails,
  relayerInfoFromDetails: () => relayerInfoFromDetails,
  toYieldDeploymentConfig: () => toYieldDeploymentConfig,
  toYieldSwapDepositTarget: () => toYieldSwapDepositTarget,
  yieldDeploymentsFromDetails: () => yieldDeploymentsFromDetails,
  yieldDepositFundingToken: () => yieldDepositFundingToken,
  yieldDepositTargetFor: () => yieldDepositTargetFor
});

// src/external.ts
var external_exports = {};
__export(external_exports, {
  ASPRegistryInteractor: () => ASPRegistryInteractor,
  CryptoService: () => CryptoService,
  DEPLOYMENTS: () => DEPLOYMENTS,
  DEPOSIT_SHARES_DISCOUNT_BPS: () => DEPOSIT_SHARES_DISCOUNT_BPS,
  DEPOSIT_SLIPPAGE_BPS: () => DEPOSIT_SLIPPAGE_BPS,
  EIP1193WalletInteractor: () => EIP1193WalletInteractor,
  ENTRYPOINT_DEPOSIT_ABI: () => ENTRYPOINT_DEPOSIT_ABI,
  EvmAddressEqualityComparator: () => EvmAddressEqualityComparator,
  EvmAddressFieldConverter: () => EvmAddressFieldConverter,
  EvmContextHashService: () => EvmContextHashService,
  EvmEntrypointChainAdapter: () => EvmEntrypointChainAdapter,
  EvmKeystoreChainAdapter: () => EvmKeystoreChainAdapter,
  EvmNoteDiscoveryService: () => EvmNoteDiscoveryService,
  EvmPayoutRoutingCodec: () => EvmPayoutRoutingCodec,
  EvmPoolSession: () => EvmPoolSession,
  EvmPoolSessionYieldDeposit: () => EvmPoolSessionYieldDeposit,
  EvmPoolSessionYieldEarned: () => EvmPoolSessionYieldEarned,
  EvmPoolSessionYieldWithdraw: () => EvmPoolSessionYieldWithdraw,
  EvmPoolVaultChainAdapter: () => EvmPoolVaultChainAdapter,
  EvmPreparedTxVerifier: () => EvmPreparedTxVerifier,
  EvmRelayBatchCodec: () => EvmRelayBatchCodec,
  EvmSwapChainAdapter: () => EvmSwapChainAdapter,
  EvmYieldRouterCodec: () => EvmYieldRouterCodec,
  LIFI_EXECUTOR_SCREENING_ABI: () => LIFI_EXECUTOR_SCREENING_ABI,
  LIFI_NATIVE_TOKEN_ADDRESS: () => LIFI_NATIVE_TOKEN_ADDRESS,
  LOCAL_FORK_YIELD_DEPLOYMENT: () => LOCAL_FORK_YIELD_DEPLOYMENT,
  LiFiSwapQuoteProvider: () => LiFiSwapQuoteProvider,
  PAYOUT_ROUTING_ABI: () => PAYOUT_ROUTING_ABI,
  PAYOUT_ROUTING_ARRAY_ABI: () => PAYOUT_ROUTING_ARRAY_ABI,
  PPRouterInteractor: () => PPRouterInteractor,
  PPYieldTokenInteractor: () => PPYieldTokenInteractor,
  PPYieldTokenZapInteractor: () => PPYieldTokenZapInteractor,
  PP_RELAY_BATCH_ABI: () => PP_RELAY_BATCH_ABI,
  PP_ROUTER_ABI: () => PP_ROUTER_ABI,
  PP_ROUTER_DEPOSIT_ABI: () => PP_ROUTER_DEPOSIT_ABI,
  PP_ROUTER_DEPOSIT_NATIVE_ABI: () => PP_ROUTER_DEPOSIT_NATIVE_ABI,
  PP_ROUTER_WITHDRAW_ABI: () => PP_ROUTER_WITHDRAW_ABI,
  PP_YIELD_TOKEN_ABI: () => PP_YIELD_TOKEN_ABI,
  PP_YIELD_TOKEN_REDEEM_ABI: () => PP_YIELD_TOKEN_REDEEM_ABI,
  PP_YIELD_TOKEN_ZAP_REDEEM_ABI: () => PP_YIELD_TOKEN_ZAP_REDEEM_ABI,
  PoolSessionBuilder: () => PoolSessionBuilder,
  ProofService: () => ProofService,
  RELAY_SWAP_ROUTING_ABI: () => RELAY_SWAP_ROUTING_ABI,
  RelayerInteractor: () => RelayerInteractor,
  SEPOLIA_CHAIN_ID: () => SEPOLIA_CHAIN_ID,
  ViemRPCInteractor: () => ViemRPCInteractor,
  ViemWalletInteractor: () => ViemWalletInteractor,
  YIELD_DEPLOYMENTS: () => YIELD_DEPLOYMENTS,
  YIELD_DISPLAY_BADGE: () => YIELD_DISPLAY_BADGE,
  YIELD_DISPLAY_SYMBOL: () => YIELD_DISPLAY_SYMBOL,
  ZAP_SUPPLY_BUFFER_UNITS: () => ZAP_SUPPLY_BUFFER_UNITS,
  assertDepositEmbeddedInLiFiCalldata: () => assertDepositEmbeddedInLiFiCalldata,
  assertYieldDepositMatches: () => assertYieldDepositMatches,
  canonicalTokenAddress: () => canonicalTokenAddress,
  createEvmEntrypointInteractor: () => createEvmEntrypointInteractor,
  createEvmKeystoreInteractor: () => createEvmKeystoreInteractor,
  createEvmPoolSession: () => createEvmPoolSession,
  createEvmPoolVaultInteractor: () => createEvmPoolVaultInteractor,
  decodeStargateDestBudget: () => decodeStargateDestBudget,
  getYieldDeployment: () => getYieldDeployment,
  isLiFiExecutor: () => isLiFiExecutor,
  isLiFiExecutorCall: () => isLiFiExecutorCall,
  isPpUsdcSymbol: () => isPpUsdcSymbol,
  isSameToken: () => isSameToken,
  isYieldToken: () => isYieldToken,
  prepareYieldSwapDeposit: () => prepareYieldSwapDeposit,
  relaySwapsAddressFromDetails: () => relaySwapsAddressFromDetails,
  relayerInfoFromDetails: () => relayerInfoFromDetails,
  toYieldDeploymentConfig: () => toYieldDeploymentConfig,
  toYieldSwapDepositTarget: () => toYieldSwapDepositTarget,
  yieldDeploymentsFromDetails: () => yieldDeploymentsFromDetails,
  yieldDepositFundingToken: () => yieldDepositFundingToken,
  yieldDepositTargetFor: () => yieldDepositTargetFor
});
__reExport(external_exports, core_sdk_star2__namespace);

// src/internal.ts
var internal_exports = {};
__export(internal_exports, {
  ACROSS_RELAYER_GAS_HEADROOM_BPS: () => ACROSS_RELAYER_GAS_HEADROOM_BPS,
  ASPRegistryInteractor: () => ASPRegistryInteractor,
  ASP_REGISTRY_ABI: () => ASP_REGISTRY_ABI,
  CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI: () => CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI,
  CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI: () => CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI,
  ChainSchema: () => ChainSchema,
  CryptoService: () => CryptoService,
  DEFAULT_LIFI_INTEGRATOR: () => DEFAULT_LIFI_INTEGRATOR,
  DEPLOYMENTS: () => DEPLOYMENTS,
  DEPOSIT_SHARES_DISCOUNT_BPS: () => DEPOSIT_SHARES_DISCOUNT_BPS,
  DEPOSIT_SLIPPAGE_BPS: () => DEPOSIT_SLIPPAGE_BPS,
  EIP1193WalletInteractor: () => EIP1193WalletInteractor,
  ENTRYPOINT_ABI: () => ENTRYPOINT_ABI,
  ENTRYPOINT_DEPOSIT_ABI: () => ENTRYPOINT_DEPOSIT_ABI,
  ERC20_ABI: () => ERC20_ABI,
  ERC20_APPROVE_ABI: () => ERC20_APPROVE_ABI,
  EvmAddressEqualityComparator: () => EvmAddressEqualityComparator,
  EvmAddressFieldConverter: () => EvmAddressFieldConverter,
  EvmContextHashService: () => EvmContextHashService,
  EvmEntrypointChainAdapter: () => EvmEntrypointChainAdapter,
  EvmKeystoreChainAdapter: () => EvmKeystoreChainAdapter,
  EvmNoteDiscoveryService: () => EvmNoteDiscoveryService,
  EvmPayoutRoutingCodec: () => EvmPayoutRoutingCodec,
  EvmPoolSession: () => EvmPoolSession,
  EvmPoolSessionYieldDeposit: () => EvmPoolSessionYieldDeposit,
  EvmPoolSessionYieldEarned: () => EvmPoolSessionYieldEarned,
  EvmPoolSessionYieldWithdraw: () => EvmPoolSessionYieldWithdraw,
  EvmPoolVaultChainAdapter: () => EvmPoolVaultChainAdapter,
  EvmPreparedTxVerifier: () => EvmPreparedTxVerifier,
  EvmRelayBatchCodec: () => EvmRelayBatchCodec,
  EvmSwapChainAdapter: () => EvmSwapChainAdapter,
  EvmYieldRouterCodec: () => EvmYieldRouterCodec,
  GetAccountsResultSchema: () => GetAccountsResultSchema,
  KEYSTORE_ABI: () => KEYSTORE_ABI,
  KEYSTORE_AUTH_EVENTS_ABI: () => KEYSTORE_AUTH_EVENTS_ABI,
  KEYSTORE_EVENTS_ABI: () => KEYSTORE_EVENTS_ABI,
  LIFI_EXECUTOR_SCREENING_ABI: () => LIFI_EXECUTOR_SCREENING_ABI,
  LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI: () => LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI,
  LIFI_NATIVE_TOKEN_ADDRESS: () => LIFI_NATIVE_TOKEN_ADDRESS,
  LIFI_SWAP_EXECUTORS: () => LIFI_SWAP_EXECUTORS,
  LOCAL_FORK_YIELD_DEPLOYMENT: () => LOCAL_FORK_YIELD_DEPLOYMENT,
  LiFiSwapQuoteProvider: () => LiFiSwapQuoteProvider,
  PAYOUT_ROUTING_ABI: () => PAYOUT_ROUTING_ABI,
  PAYOUT_ROUTING_ARRAY_ABI: () => PAYOUT_ROUTING_ARRAY_ABI,
  POOL_VAULT_ABI: () => POOL_VAULT_ABI,
  POOL_VAULT_ALL_EVENTS_ABI: () => POOL_VAULT_ALL_EVENTS_ABI,
  POOL_VAULT_DEPOSITED_EVENT_ABI: () => POOL_VAULT_DEPOSITED_EVENT_ABI,
  POOL_VAULT_EVENTS_ABI: () => POOL_VAULT_EVENTS_ABI,
  POOL_VAULT_LEAVES_INSERTED_ABI: () => POOL_VAULT_LEAVES_INSERTED_ABI,
  POOL_VAULT_NOTE_EVENT_ABI: () => POOL_VAULT_NOTE_EVENT_ABI,
  POOL_VAULT_RAGEQUIT_ABI: () => POOL_VAULT_RAGEQUIT_ABI,
  POOL_VAULT_RAGEQUIT_EVENT_ABI: () => POOL_VAULT_RAGEQUIT_EVENT_ABI,
  POOL_VAULT_TRANSACTED_EVENT_ABI: () => POOL_VAULT_TRANSACTED_EVENT_ABI,
  POOL_VAULT_TRANSACT_ABI: () => POOL_VAULT_TRANSACT_ABI,
  PPRouterInteractor: () => PPRouterInteractor,
  PPYieldTokenInteractor: () => PPYieldTokenInteractor,
  PPYieldTokenZapInteractor: () => PPYieldTokenZapInteractor,
  PP_RELAY_BATCH_ABI: () => PP_RELAY_BATCH_ABI,
  PP_ROUTER_ABI: () => PP_ROUTER_ABI,
  PP_ROUTER_DEPOSIT_ABI: () => PP_ROUTER_DEPOSIT_ABI,
  PP_ROUTER_DEPOSIT_NATIVE_ABI: () => PP_ROUTER_DEPOSIT_NATIVE_ABI,
  PP_ROUTER_WITHDRAW_ABI: () => PP_ROUTER_WITHDRAW_ABI,
  PP_YIELD_TOKEN_ABI: () => PP_YIELD_TOKEN_ABI,
  PP_YIELD_TOKEN_REDEEM_ABI: () => PP_YIELD_TOKEN_REDEEM_ABI,
  PP_YIELD_TOKEN_ZAP_REDEEM_ABI: () => PP_YIELD_TOKEN_ZAP_REDEEM_ABI,
  PoolSessionBuilder: () => PoolSessionBuilder,
  PoolSessionBuilderConfigSchema: () => PoolSessionBuilderConfigSchema,
  ProofService: () => ProofService,
  RELAY_SWAPS_APPROVED_ROUTERS_ABI: () => RELAY_SWAPS_APPROVED_ROUTERS_ABI,
  RELAY_SWAPS_APPROVED_ZAPS_ABI: () => RELAY_SWAPS_APPROVED_ZAPS_ABI,
  RELAY_SWAPS_ROUTING_TYPEHASH_ABI: () => RELAY_SWAPS_ROUTING_TYPEHASH_ABI,
  RELAY_SWAP_ROUTING_ABI: () => RELAY_SWAP_ROUTING_ABI,
  RELAY_SWAP_ROUTING_TYPEHASH: () => RELAY_SWAP_ROUTING_TYPEHASH,
  RelayerInteractor: () => RelayerInteractor,
  RpcUrlSchema: () => RpcUrlSchema,
  SEPOLIA_CHAIN_ID: () => SEPOLIA_CHAIN_ID,
  SUPPORTED_CHAIN_IDS: () => SUPPORTED_CHAIN_IDS,
  ViemRPCInteractor: () => ViemRPCInteractor,
  ViemWalletInteractor: () => ViemWalletInteractor,
  YIELD_DEPLOYMENTS: () => YIELD_DEPLOYMENTS,
  YIELD_DISPLAY_BADGE: () => YIELD_DISPLAY_BADGE,
  YIELD_DISPLAY_SYMBOL: () => YIELD_DISPLAY_SYMBOL,
  ZAP_SUPPLY_BUFFER_UNITS: () => ZAP_SUPPLY_BUFFER_UNITS,
  acrossFillHeadroomFor: () => acrossFillHeadroomFor,
  acrossFillHeadroomInputFor: () => acrossFillHeadroomInputFor,
  applyAcrossFillHeadroom: () => applyAcrossFillHeadroom,
  assertDepositEmbeddedInLiFiCalldata: () => assertDepositEmbeddedInLiFiCalldata,
  assertPayoutRoutingMatchesQuote: () => assertPayoutRoutingMatchesQuote,
  assertPreparedTxMatches: () => assertPreparedTxMatches,
  assertYieldDepositMatches: () => assertYieldDepositMatches,
  canonicalTokenAddress: () => canonicalTokenAddress,
  createEvmEntrypointInteractor: () => createEvmEntrypointInteractor,
  createEvmKeystoreInteractor: () => createEvmKeystoreInteractor,
  createEvmPoolSession: () => createEvmPoolSession,
  createEvmPoolVaultInteractor: () => createEvmPoolVaultInteractor,
  decodeLiFiDestinationCallAmount: () => decodeLiFiDestinationCallAmount,
  decodeStargateDestBudget: () => decodeStargateDestBudget,
  getYieldDeployment: () => getYieldDeployment,
  hasAcrossDestinationSwap: () => hasAcrossDestinationSwap,
  isLiFiExecutor: () => isLiFiExecutor,
  isLiFiExecutorCall: () => isLiFiExecutorCall,
  isPpUsdcSymbol: () => isPpUsdcSymbol,
  isSameToken: () => isSameToken,
  isYieldToken: () => isYieldToken,
  prepareYieldSwapDeposit: () => prepareYieldSwapDeposit,
  relaySwapsAddressFromDetails: () => relaySwapsAddressFromDetails,
  relayerInfoFromDetails: () => relayerInfoFromDetails,
  spliceAcrossFillHeadroom: () => spliceAcrossFillHeadroom,
  toYieldDeploymentConfig: () => toYieldDeploymentConfig,
  toYieldSwapDepositTarget: () => toYieldSwapDepositTarget,
  yieldDeploymentsFromDetails: () => yieldDeploymentsFromDetails,
  yieldDepositFundingToken: () => yieldDepositFundingToken,
  yieldDepositTargetFor: () => yieldDepositTargetFor
});
__reExport(internal_exports, core_sdk_star2__namespace);
var DEFAULT_LOGS_CHUNK_BLOCKS = 10000n;
var RATE_LIMIT_RETRY_BASE_MS = 1e3;
var MAX_RATE_LIMIT_RETRIES = 3;
function isUnknownBlockTagError(reason) {
  const text = reason.toLowerCase();
  return text.includes("unknown block") || text.includes("invalid block tag") || text.includes("unsupported block tag") || text.includes("safe and finalized") || text.includes("finalized block not found") || text.includes("method not found") || text.includes("not supported");
}
var ViemRPCInteractor = class _ViemRPCInteractor {
  /**
   * Creates a ViemRPCInteractor with an internally-managed PublicClient.
   *
   * @param config - RPC URL and optional chain.
   * @returns A new ViemRPCInteractor instance.
   * @throws {InvalidRpcUrl} When the RPC URL is malformed or uses an unsupported protocol.
   * @throws {InvalidChain} When the chain config is invalid or unsupported.
   */
  static create(config, deps) {
    const urlResult = RpcUrlSchema.safeParse(config.rpcUrl);
    if (!urlResult.success) {
      throw new internal_exports.InvalidRpcUrl(urlResult.error.issues[0].message);
    }
    if (config.chain !== void 0) {
      const chainResult = ChainSchema.safeParse(config.chain);
      if (!chainResult.success) {
        throw new internal_exports.InvalidChain(chainResult.error.issues[0].message);
      }
    }
    const publicClient = viem.createPublicClient({
      transport: viem.http(config.rpcUrl),
      chain: config.chain
    });
    return new _ViemRPCInteractor({ publicClient, minFromBlock: config.minFromBlock }, deps);
  }
  publicClient;
  chunkSize;
  minFromBlock;
  logger;
  constructor(config, deps) {
    this.publicClient = config.publicClient;
    const chunkSize = config.chunkSize ?? DEFAULT_LOGS_CHUNK_BLOCKS;
    if (chunkSize <= 0n) {
      throw new internal_exports.InvalidViemRPCInteractorConfig(`chunkSize must be > 0, got ${chunkSize}`);
    }
    this.chunkSize = chunkSize;
    this.minFromBlock = config.minFromBlock ?? 0n;
    this.logger = deps?.logger;
  }
  /** Floors a requested log-scan start block at the configured {@link minFromBlock}. */
  floorFromBlock(fromBlock) {
    const from = fromBlock ?? 0n;
    return from > this.minFromBlock ? from : this.minFromBlock;
  }
  async readContract(params) {
    const addressResult = internal_exports.AddressSchema.safeParse(params.address);
    if (!addressResult.success) {
      throw new internal_exports.InvalidContractAddress(addressResult.error.issues[0].message);
    }
    this.validateFunctionInAbi(params.abi, params.functionName);
    try {
      return await this.publicClient.readContract({
        address: params.address,
        abi: params.abi,
        functionName: params.functionName,
        args: params.args
      });
    } catch (error) {
      throw new internal_exports.ContractReadError(error instanceof Error ? error.message : String(error), error);
    }
  }
  /**
   * @inheritdoc IRPCInteractor.getBlockNumber
   *
   * Always asks the node: viem otherwise caches the head for the client's `cacheTime`
   * (4 s by default), and a scan bounded by a cached head misses the blocks a caller
   * just waited for — a note deposited or a key rotated in the last few seconds.
   * @throws {GetBlockNumberError} When the RPC call fails.
   */
  async getBlockNumber() {
    try {
      const blockNumber = await this.publicClient.getBlockNumber({ cacheTime: 0 });
      return viem.numberToHex(blockNumber);
    } catch (error) {
      throw new internal_exports.GetBlockNumberError(error instanceof Error ? error.message : String(error));
    }
  }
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
  async getFinalizedBlockNumber() {
    try {
      const block = await this.publicClient.getBlock({ blockTag: "finalized" });
      if (block.number === null || block.number === void 0) {
        return { status: "unsupported" };
      }
      return { status: "finalized", blockNumber: viem.numberToHex(block.number) };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      return isUnknownBlockTagError(reason) ? { status: "unsupported" } : { status: "unavailable", reason };
    }
  }
  /**
   * @inheritdoc IRPCInteractor.waitForTransactionReceipt
   * @throws {WaitForReceiptError} When the RPC call fails.
   */
  async waitForTransactionReceipt(hash) {
    try {
      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash
      });
      const logs = receipt.logs.map((log) => ({
        address: log.address,
        topics: log.topics.map((t) => t),
        data: log.data,
        blockNumber: viem.numberToHex(log.blockNumber),
        transactionHash: log.transactionHash,
        logIndex: log.logIndex
      }));
      return {
        txHash: receipt.transactionHash,
        status: receipt.status === "success",
        blockNumber: viem.numberToHex(receipt.blockNumber),
        logs
      };
    } catch (error) {
      if (error instanceof internal_exports.RPCInteractorBaseError) throw error;
      throw new internal_exports.WaitForReceiptError(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * @inheritdoc IRPCInteractor.getLogs
   * @throws {InvalidContractAddress} When the contract address is invalid.
   * @throws {EventReadError} When the log fetch fails.
   */
  async getLogs(params) {
    const addressResult = internal_exports.AddressSchema.safeParse(params.address);
    if (!addressResult.success) {
      throw new internal_exports.InvalidContractAddress(addressResult.error.issues[0].message);
    }
    try {
      const logs = await this.publicClient.getLogs({
        address: params.address,
        events: params.events,
        fromBlock: this.floorFromBlock(params.fromBlock),
        toBlock: params.toBlock ?? "latest"
      });
      return logs.map((log) => ({
        eventName: log.eventName,
        args: log.args,
        blockNumber: viem.numberToHex(log.blockNumber),
        transactionHash: log.transactionHash
      }));
    } catch (error) {
      throw new internal_exports.EventReadError(error instanceof Error ? error.message : String(error), error);
    }
  }
  /**
   * @inheritdoc IRPCInteractor.getLogsPaginated
   * @throws {InvalidContractAddress} When the contract address is invalid.
   * @throws {EventReadError} When a chunk fails for a reason that bisection cannot resolve.
   */
  async getLogsPaginated(params) {
    const fromBlock = this.floorFromBlock(params.fromBlock);
    const toBlock = params.toBlock ?? BigInt(await this.getBlockNumber());
    const totalChunks = ((toBlock - fromBlock) / this.chunkSize + 1n).toString();
    this.logger?.debug("getLogsPaginated start", {
      address: params.address,
      fromBlock: fromBlock.toString(),
      toBlock: toBlock.toString(),
      chunkSize: this.chunkSize.toString(),
      totalChunks
    });
    const all = [];
    let chunkIndex = 0;
    for (let start = fromBlock; start <= toBlock; start += this.chunkSize) {
      const end = start + this.chunkSize - 1n < toBlock ? start + this.chunkSize - 1n : toBlock;
      ++chunkIndex;
      await this.fetchRangeWithShrink(params, start, end, all);
    }
    this.logger?.debug("getLogsPaginated done", {
      chunks: chunkIndex,
      totalLogs: all.length
    });
    return all;
  }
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
  async fetchRangeWithShrink(params, start, end, out) {
    try {
      const logs = await this.getLogsWithRateLimitRetry({
        ...params,
        fromBlock: start,
        toBlock: end
      });
      for (const log of logs) out.push(log);
    } catch (err) {
      if (!_ViemRPCInteractor.isProviderLimitError(err)) throw err;
      if (end <= start) throw err;
      const mid = start + (end - start) / 2n;
      this.logger?.warn("getLogs response cap \u2014 bisecting range", {
        from: start.toString(),
        to: end.toString(),
        mid: mid.toString()
      });
      await this.fetchRangeWithShrink(params, start, mid, out);
      await this.fetchRangeWithShrink(params, mid + 1n, end, out);
    }
  }
  /**
   * Calls `getLogs` and retries on HTTP 429 with linear backoff
   * (`RATE_LIMIT_RETRY_BASE_MS * attempt`). Gives up after
   * {@link MAX_RATE_LIMIT_RETRIES} retries and rethrows the last error.
   * Non-429 errors propagate on the first attempt.
   */
  async getLogsWithRateLimitRetry(params) {
    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
      try {
        return await this.getLogs(params);
      } catch (err) {
        const exhausted = attempt === MAX_RATE_LIMIT_RETRIES;
        if (!_ViemRPCInteractor.isRateLimitError(err) || exhausted) throw err;
        const waitMs = RATE_LIMIT_RETRY_BASE_MS * (attempt + 1);
        this.logger?.warn("getLogs rate-limited \u2014 backing off", {
          attempt: attempt + 1,
          maxAttempts: MAX_RATE_LIMIT_RETRIES + 1,
          waitMs
        });
        await (0, internal_exports.sleep)(waitMs);
      }
    }
    throw new Error("getLogsWithRateLimitRetry: unreachable");
  }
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
  static isProviderLimitError(err) {
    const cause = err?.cause;
    return cause instanceof viem.LimitExceededRpcError || cause instanceof viem.InvalidParamsRpcError;
  }
  /**
   * Returns true when the upstream viem error preserved on `EventReadError.cause`
   * is an `HttpRequestError` with HTTP status 429 (rate limit). Used by
   * `fetchRangeWithShrink` to distinguish rate-limit errors (retry the same
   * range after a sleep) from response-cap errors (bisect the range).
   */
  static isRateLimitError(err) {
    const cause = err?.cause;
    return cause instanceof viem.HttpRequestError && cause.status === 429;
  }
  validateFunctionInAbi(abi, functionName) {
    const hasFunction = abi.some(
      (entry) => entry["type"] === "function" && entry["name"] === functionName
    );
    if (!hasFunction) {
      throw new internal_exports.InvalidABIFunctionName(
        `Function "${functionName}" not found in provided ABI`
      );
    }
  }
};

// src/stealth/errors.ts
var StealthAddressError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "StealthAddressError";
  }
};
var StealthAddressDeriveError = class extends StealthAddressError {
  constructor(message) {
    super(message);
    this.name = "StealthAddressDeriveError";
  }
};
var HEX_BODY_REGEX = /^[0-9a-fA-F]*$/;
var hexToBytes = (hex) => {
  if (typeof hex !== "string") {
    throw new StealthAddressDeriveError(`expected hex string, got ${typeof hex}`);
  }
  const stripped = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (stripped.length === 0 || stripped.length % 2 !== 0) {
    throw new StealthAddressDeriveError(`hex length must be even and non-zero: "${hex}"`);
  }
  if (!HEX_BODY_REGEX.test(stripped)) {
    throw new StealthAddressDeriveError(`invalid hex character in "${hex}"`);
  }
  const out = new Uint8Array(stripped.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(stripped.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
};
var bytesToHex = (bytes) => {
  let s = "0x";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
};
var bytesToBigInt = (bytes) => {
  let n = 0n;
  for (const b of bytes) n = n << 8n | BigInt(b);
  return n;
};
var assertBranded = (hex, expectedByteCount, brandName) => {
  if (!hex.startsWith("0x")) {
    throw new StealthAddressDeriveError(
      `${brandName} must be 0x-prefixed lowercase hex, got "${hex}"`
    );
  }
  const body = hex.slice(2);
  if (body.length !== expectedByteCount * 2) {
    throw new StealthAddressDeriveError(
      `${brandName} must be ${expectedByteCount} bytes, got ${body.length / 2}`
    );
  }
  if (!HEX_BODY_REGEX.test(body)) {
    throw new StealthAddressDeriveError(
      `${brandName} body must be hex characters only, got "${hex}"`
    );
  }
  return body;
};
var asEvmAddress = (hex) => {
  assertBranded(hex, 20, "EvmAddress");
  return hex.toLowerCase();
};
var asCompressedPubKey = (hex) => {
  const body = assertBranded(hex, 33, "CompressedPubKey");
  const firstByte = body.slice(0, 2).toLowerCase();
  if (firstByte !== "02" && firstByte !== "03") {
    throw new StealthAddressDeriveError(
      `CompressedPubKey must begin with 0x02 or 0x03, got 0x${firstByte}`
    );
  }
  return hex.toLowerCase();
};
var asUncompressedPubKey = (hex) => {
  const body = assertBranded(hex, 65, "UncompressedPubKey");
  const firstByte = body.slice(0, 2).toLowerCase();
  if (firstByte !== "04") {
    throw new StealthAddressDeriveError(
      `UncompressedPubKey must begin with 0x04, got 0x${firstByte}`
    );
  }
  return hex.toLowerCase();
};
var uncompressedPubKeyToEvmAddress = (bytes) => {
  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new StealthAddressDeriveError(
      `expected 65-byte uncompressed public key with 0x04 prefix, got len=${bytes.length}`
    );
  }
  const hash = sha3_js.keccak_256(bytes.slice(1));
  return asEvmAddress(bytesToHex(hash.slice(12)));
};

// src/stealth/types.ts
var SCHEME_CANONICAL = 1;
var SCHEME_FLUIDKEY = 65534;
var assertNever = (x) => {
  throw new Error(`Unhandled dispatch case: ${JSON.stringify(x)}`);
};

// src/stealth/viewTag.ts
var computeViewTag = (sharedHash) => {
  if (sharedHash.length !== 32) {
    throw new StealthAddressDeriveError(
      `viewTag input must be 32 bytes (keccak256 output), got ${sharedHash.length}`
    );
  }
  return sharedHash[0];
};

// src/stealth/derive-canonical.ts
secp256k1_js.secp256k1.Point.CURVE().n;
var computeCanonicalSharedHash = (privateKey, otherPubKey) => {
  const privBytes = hexToBytes(privateKey);
  const pubBytes = hexToBytes(otherPubKey);
  const sharedUncompressed = secp256k1_js.secp256k1.getSharedSecret(
    privBytes,
    pubBytes,
    /* isCompressed */
    false
  );
  if (sharedUncompressed.length !== 65 || sharedUncompressed[0] !== 4) {
    throw new StealthAddressDeriveError(
      `expected 65-byte uncompressed shared point with 0x04 prefix, got len=${sharedUncompressed.length}`
    );
  }
  return sha3_js.keccak_256(sharedUncompressed);
};
secp256k1_js.secp256k1.Point.CURVE().n;
var computeFluidKeySharedHash = (privateKey, otherPubKey) => {
  const privBytes = hexToBytes(privateKey);
  const pubBytes = hexToBytes(otherPubKey);
  const sharedUncompressed = secp256k1_js.secp256k1.getSharedSecret(
    privBytes,
    pubBytes,
    /* isCompressed */
    false
  );
  if (sharedUncompressed.length !== 65 || sharedUncompressed[0] !== 4) {
    throw new StealthAddressDeriveError(
      `expected 65-byte uncompressed shared point with 0x04 prefix, got len=${sharedUncompressed.length}`
    );
  }
  return sha3_js.keccak_256(sharedUncompressed.slice(1));
};

// src/stealth/internal/entropy.ts
typeof globalThis !== "undefined" && "crypto" in globalThis && globalThis.crypto != null && typeof globalThis.crypto.getRandomValues === "function" ? globalThis.crypto.getRandomValues.bind(globalThis.crypto) : null;

// src/stealth/derive.ts
secp256k1_js.secp256k1.Point.CURVE().n;

// src/stealth/depositPayload.ts
var decodeStealthDepositPayload = (data) => {
  let bytes;
  try {
    bytes = hexToBytes(data);
  } catch {
    return null;
  }
  if (bytes.length < 4) return null;
  const schemeId = bytes[0] << 8 | bytes[1];
  if (schemeId !== SCHEME_CANONICAL && schemeId !== SCHEME_FLUIDKEY) return null;
  const ephemeralLen = bytes[2];
  const headerEnd = 3 + ephemeralLen + 1;
  if (bytes.length < headerEnd) return null;
  const viewTag = bytes[3 + ephemeralLen];
  const encryptedNoteSecret = bytesToHex(bytes.slice(headerEnd));
  try {
    const ephemeralHex = bytesToHex(bytes.slice(3, 3 + ephemeralLen));
    const ephemeralPubKey = schemeId === SCHEME_CANONICAL ? asCompressedPubKey(ephemeralHex) : asUncompressedPubKey(ephemeralHex);
    return { schemeId, ephemeralPubKey, viewTag, encryptedNoteSecret };
  } catch {
    return null;
  }
};
var SECP256K1_ORDER4 = secp256k1_js.secp256k1.Point.CURVE().n;
var deriveCandidateCanonical = (ephemeralPubKey, viewTag, viewingPrivateKey, spendingPublicKey) => {
  const sharedHash = computeCanonicalSharedHash(viewingPrivateKey, ephemeralPubKey);
  const candidateTag = computeViewTag(sharedHash);
  if (candidateTag !== viewTag) {
    return null;
  }
  const hashScalar = bytesToBigInt(sharedHash) % SECP256K1_ORDER4;
  if (hashScalar === 0n) {
    throw new StealthAddressDeriveError("canonical scan: derived scalar is zero");
  }
  const spendingPoint = secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(spendingPublicKey));
  const hashPoint = secp256k1_js.secp256k1.Point.BASE.multiply(hashScalar);
  const candidatePoint = spendingPoint.add(hashPoint);
  candidatePoint.assertValidity();
  return uncompressedPubKeyToEvmAddress(candidatePoint.toBytes(false));
};
var scanDepositPayloadCanonical = (ephemeralPubKey, viewTag, viewingPrivateKey, spendingPublicKey) => {
  const stealthAddress = deriveCandidateCanonical(
    ephemeralPubKey,
    viewTag,
    viewingPrivateKey,
    spendingPublicKey
  );
  if (!stealthAddress) return null;
  const sharedHash = computeCanonicalSharedHash(viewingPrivateKey, ephemeralPubKey);
  return { stealthAddress, sharedHash };
};
var SECP256K1_ORDER5 = secp256k1_js.secp256k1.Point.CURVE().n;
var deriveCandidateFluidKey = (ephemeralPubKey, viewTag, spendingPrivateKey) => {
  const sharedHash = computeFluidKeySharedHash(spendingPrivateKey, ephemeralPubKey);
  const candidateTag = computeViewTag(sharedHash);
  if (candidateTag !== viewTag) {
    return null;
  }
  const scalar = bytesToBigInt(sharedHash) % SECP256K1_ORDER5;
  if (scalar === 0n) {
    throw new StealthAddressDeriveError("FluidKey scan: derived scalar is zero");
  }
  const spendingPub = secp256k1_js.secp256k1.getPublicKey(
    hexToBytes(spendingPrivateKey),
    /* compressed */
    false
  );
  const spendingPoint = secp256k1_js.secp256k1.Point.fromBytes(spendingPub);
  const candidatePoint = spendingPoint.multiply(scalar);
  candidatePoint.assertValidity();
  return uncompressedPubKeyToEvmAddress(candidatePoint.toBytes(false));
};
var scanDepositPayloadFluidKey = (ephemeralPubKey, viewTag, spendingPrivateKey) => {
  const stealthAddress = deriveCandidateFluidKey(ephemeralPubKey, viewTag, spendingPrivateKey);
  if (!stealthAddress) return null;
  const sharedHash = computeFluidKeySharedHash(spendingPrivateKey, ephemeralPubKey);
  return { stealthAddress, sharedHash };
};

// src/stealth/scan.ts
var scanDepositNoteData = (data, credentials) => {
  const payload = decodeStealthDepositPayload(data);
  if (!payload || payload.schemeId !== credentials.scheme) {
    return null;
  }
  try {
    switch (credentials.scheme) {
      case SCHEME_CANONICAL: {
        const match = scanDepositPayloadCanonical(
          payload.ephemeralPubKey,
          payload.viewTag,
          credentials.viewingPrivateKey,
          credentials.spendingPublicKey
        );
        return match ? {
          stealthAddress: match.stealthAddress,
          sharedSecret: match.sharedHash,
          encryptedNoteSecret: payload.encryptedNoteSecret
        } : null;
      }
      case SCHEME_FLUIDKEY: {
        const match = scanDepositPayloadFluidKey(
          payload.ephemeralPubKey,
          payload.viewTag,
          credentials.spendingPrivateKey
        );
        return match ? {
          stealthAddress: match.stealthAddress,
          sharedSecret: match.sharedHash,
          encryptedNoteSecret: payload.encryptedNoteSecret
        } : null;
      }
      default:
        return assertNever(credentials);
    }
  } catch {
    return null;
  }
};

// src/services/EvmNoteDiscoveryService.ts
var EvmNoteDiscoveryService = class extends internal_exports.NoteDiscoveryService {
  /**
   * @inheritdoc INoteDiscoveryService.scanStealthDeposits
   */
  scanStealthDeposits(events, credentials) {
    if (events.length === 0) {
      return [];
    }
    const discovered = [];
    for (const event of events) {
      const note = this.tryDecryptStealthDepositEvent(event, credentials);
      if (note) discovered.push(note);
    }
    return discovered;
  }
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
  tryDecryptStealthDepositEvent(event, credentials) {
    try {
      const rawData = event.ephemeralPubKey + event.encryptedPayload.slice(2);
      const match = scanDepositNoteData(rawData, credentials);
      if (!match) return null;
      const sharedSecretHex = `0x${utils_js.bytesToHex(match.sharedSecret)}`;
      const payload = this.decryptNotePayload(
        match.encryptedNoteSecret,
        sharedSecretHex
      );
      const ownerAddress = match.stealthAddress;
      const commitment = this.computeNoteCommitment(ownerAddress, payload);
      return {
        commitment,
        ...payload,
        contact: null,
        blockNumber: event.blockNumber,
        txHash: event.txHash,
        ownerAddress
      };
    } catch {
      return null;
    }
  }
};
var EvmSwapChainAdapter = class {
  rpcInteractor;
  routerAllowlist = /* @__PURE__ */ new Map();
  zapAllowlist = /* @__PURE__ */ new Map();
  routingLayoutVerified = /* @__PURE__ */ new Set();
  executorProbe = /* @__PURE__ */ new Map();
  constructor(config) {
    this.rpcInteractor = config.rpcInteractor;
  }
  /**
   * @inheritdoc ISwapChainAdapter.decodeSwapRouting
   * @throws {InvalidTransactParams} If the blob cannot be decoded.
   */
  decodeSwapRouting(data) {
    try {
      const [tuple] = viem.decodeAbiParameters(RELAY_SWAP_ROUTING_ABI, data);
      return tuple;
    } catch (error) {
      throw new internal_exports.InvalidTransactParams(
        `Failed to decode relayer swapCommitment.data: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  /** @inheritdoc ISwapChainAdapter.isApprovedRouter */
  async isApprovedRouter(address, relaySwapsAddress) {
    const key = `${relaySwapsAddress.toLowerCase()}:${address.toLowerCase()}`;
    if (!this.routerAllowlist.has(key)) {
      const approved = await this.rpcInteractor.readContract({
        address: relaySwapsAddress,
        abi: RELAY_SWAPS_APPROVED_ROUTERS_ABI,
        functionName: "approvedRouters",
        args: [address]
      });
      this.routerAllowlist.set(key, approved);
    }
    return this.routerAllowlist.get(key);
  }
  /**
   * @inheritdoc ISwapChainAdapter.assertRoutingLayoutMatches
   * @throws {RelaySwapsLayoutMismatch} If the deployed contract's ROUTING_TYPEHASH disagrees with RELAY_SWAP_ROUTING_TYPEHASH.
   */
  async assertRoutingLayoutMatches(relaySwapsAddress, chainId) {
    const key = relaySwapsAddress.toLowerCase();
    if (this.routingLayoutVerified.has(key)) return;
    const onChainTypehash = await this.rpcInteractor.readContract({
      address: relaySwapsAddress,
      abi: RELAY_SWAPS_ROUTING_TYPEHASH_ABI,
      functionName: "ROUTING_TYPEHASH"
    });
    if (onChainTypehash.toLowerCase() !== RELAY_SWAP_ROUTING_TYPEHASH.toLowerCase()) {
      throw new internal_exports.RelaySwapsLayoutMismatch(
        relaySwapsAddress,
        RELAY_SWAP_ROUTING_TYPEHASH,
        onChainTypehash,
        chainId
      );
    }
    this.routingLayoutVerified.add(key);
  }
  /** @inheritdoc ISwapChainAdapter.isApprovedZap */
  async isApprovedZap(zap, relaySwapsAddress) {
    const key = `${relaySwapsAddress.toLowerCase()}:${zap.toLowerCase()}`;
    if (!this.zapAllowlist.has(key)) {
      const approved = await this.rpcInteractor.readContract({
        address: relaySwapsAddress,
        abi: RELAY_SWAPS_APPROVED_ZAPS_ABI,
        functionName: "approvedZaps",
        args: [zap]
      });
      this.zapAllowlist.set(key, approved);
    }
    return this.zapAllowlist.get(key);
  }
  /**
   * @inheritdoc ISwapChainAdapter.extractEmbeddedRecipient
   *
   * Queries the LiFi Diamond's CalldataVerificationFacet: `extractMainParameters` (reads
   * `BridgeData.receiver`) for cross-chain paths, `extractGenericSwapParameters` (reads the
   * GenericSwapFacet receiver param) for same-chain paths. Both return a tuple where the
   * receiver address is at index 2.
   */
  async extractEmbeddedRecipient(transactionData, transactionTo, isCrossChain) {
    const decoded = await this.rpcInteractor.readContract({
      address: transactionTo,
      abi: isCrossChain ? CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI : CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI,
      functionName: isCrossChain ? "extractMainParameters" : "extractGenericSwapParameters",
      args: [transactionData]
    });
    return decoded[2];
  }
  /** @inheritdoc ISwapChainAdapter.buildTokenApprovalTxs */
  async buildTokenApprovalTxs(params) {
    const { token, owner, spender, amount } = params;
    const currentAllowance = await this.rpcInteractor.readContract({
      address: token,
      abi: ERC20_ABI,
      functionName: "allowance",
      args: [owner, spender]
    });
    return (0, internal_exports.planApprovals)(BigInt(currentAllowance), BigInt(amount), (value) => ({
      to: token,
      data: viem.encodeFunctionData({
        abi: ERC20_APPROVE_ABI,
        functionName: "approve",
        args: [spender, value]
      }),
      value: "0x0"
    }));
  }
  /** @inheritdoc ISwapChainAdapter.parseApprovalTx */
  parseApprovalTx(tx) {
    const { args } = viem.decodeFunctionData({ abi: ERC20_APPROVE_ABI, data: tx.data });
    return {
      target: tx.to,
      spender: args[0],
      amount: args[1]
    };
  }
  /** @inheritdoc ISwapChainAdapter.isSameToken */
  isSameToken(a, b) {
    return isSameToken(a, b);
  }
  /**
   * @inheritdoc ISwapChainAdapter.isAddressEmbeddedInCalldata
   *
   * Solidity's `abi.encode(address)` left-pads a 20-byte address with 12 zero bytes to a
   * 32-byte word — this is how LiFi embeds `toContractAddress` inside the ABI-encoded
   * `contractCalls` struct. Checking for the padded form (not just the raw address bytes)
   * confirms the correct contract is targeted rather than a coincidental byte match elsewhere.
   */
  isAddressEmbeddedInCalldata(transactionData, address) {
    const paddedAddress = address.toLowerCase().slice(2).padStart(64, "0");
    return transactionData.toLowerCase().slice(2).includes(paddedAddress);
  }
  /** @inheritdoc ISwapChainAdapter.getDestinationDeliveryBudget */
  getDestinationDeliveryBudget(transactionData) {
    return decodeStargateDestBudget(transactionData);
  }
  /** @inheritdoc ISwapChainAdapter.getDestinationCallAmount */
  getDestinationCallAmount(transactionData, depositCallData) {
    return decodeLiFiDestinationCallAmount(transactionData, depositCallData);
  }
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
  encodeSwapThenCall(params) {
    const inputAsset = toLiFiAsset(params.inputToken);
    const outputAsset = toLiFiAsset(params.outputToken);
    return viem.encodeFunctionData({
      abi: LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI,
      functionName: "swapAndExecute",
      args: [
        LIFI_NATIVE_ZERO_BYTES32,
        [
          {
            callTo: params.swapTarget,
            approveTo: params.swapApprovalAddress,
            sendingAssetId: inputAsset,
            receivingAssetId: outputAsset,
            fromAmount: params.inputAmount,
            callData: params.swapCallData,
            requiresDeposit: false
          },
          {
            callTo: params.callTarget,
            approveTo: params.callTarget,
            sendingAssetId: outputAsset,
            receivingAssetId: LIFI_NATIVE_ASSET,
            fromAmount: params.callValue,
            callData: params.callData,
            requiresDeposit: false
          }
        ],
        inputAsset,
        params.receiver,
        params.inputAmount
      ]
    });
  }
  /** @inheritdoc ISwapChainAdapter.decodeSwapThenCall */
  decodeSwapThenCall(transactionData) {
    try {
      const { args } = viem.decodeFunctionData({
        abi: LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI,
        data: transactionData
      });
      const [, swaps, inputToken, receiver, inputAmount] = args;
      if (swaps.length !== 2) return void 0;
      const params = {
        swapTarget: swaps[0].callTo,
        swapApprovalAddress: swaps[0].approveTo,
        swapCallData: swaps[0].callData,
        inputToken: canonicalTokenAddress(inputToken),
        inputAmount,
        outputToken: canonicalTokenAddress(swaps[0].receivingAssetId),
        callTarget: swaps[1].callTo,
        callData: swaps[1].callData,
        callValue: swaps[1].fromAmount,
        receiver
      };
      return this.encodeSwapThenCall(params).toLowerCase() === transactionData.toLowerCase() ? params : void 0;
    } catch {
      return void 0;
    }
  }
  /** @inheritdoc ISwapChainAdapter.isSwapExecutorCall */
  isSwapExecutorCall(transactionData) {
    return isLiFiExecutorCall(transactionData);
  }
  /**
   * @inheritdoc ISwapChainAdapter.isSwapExecutor
   *
   * See {@link isLiFiExecutor}; the `erc20Proxy()` probe result is cached per address;
   * a probe that fails (see above) throws and is not cached.
   */
  async isSwapExecutor(address) {
    const key = address.toLowerCase();
    if (!this.executorProbe.has(key)) {
      const isExecutor = await isLiFiExecutor(
        address,
        (target) => this.rpcInteractor.readContract({
          address: target,
          abi: LIFI_EXECUTOR_SCREENING_ABI,
          functionName: "erc20Proxy"
        })
      );
      this.executorProbe.set(key, isExecutor);
    }
    return this.executorProbe.get(key);
  }
};
var LIFI_NATIVE_ASSET = "0x0000000000000000000000000000000000000000";
function toLiFiAsset(token) {
  return isSameToken(token, LIFI_NATIVE_ASSET) ? LIFI_NATIVE_ASSET : token;
}
var LIFI_NATIVE_ZERO_BYTES32 = `0x${"00".repeat(32)}`;

// src/services/LiFiSwapQuoteProvider.ts
var LiFiSwapQuoteProvider = class {
  integrator;
  fee;
  apiUrl;
  apiKey;
  allowBridges;
  logger;
  fetchFn;
  constructor(config, deps) {
    this.integrator = config.integrator || DEFAULT_LIFI_INTEGRATOR;
    this.fee = config.fee;
    this.apiUrl = config.apiUrl ?? "https://li.quest/v1";
    this.apiKey = config.apiKey;
    this.allowBridges = config.allowBridges?.length ? [...config.allowBridges] : void 0;
    this.logger = deps?.logger;
    const injected = deps?.fetch;
    this.fetchFn = injected ? (input, init) => injected(input, init) : (input, init) => fetch(input, init);
  }
  /**
   * @inheritdoc ISwapProvider.getSwapStatus
   * @throws {SwapStatusFailed} If the LiFi status API call fails or returns an unparseable response.
   */
  async getSwapStatus(params) {
    this.logger?.debug("Requesting LiFi swap status...", {
      txHash: params.txHash,
      fromChainId: params.fromChainId,
      toChainId: params.toChainId
    });
    const url = new URL(`${this.apiUrl}/status`);
    url.searchParams.set("txHash", params.txHash);
    url.searchParams.set("fromChain", params.fromChainId.toString());
    url.searchParams.set("toChain", params.toChainId.toString());
    if (params.bridge) {
      url.searchParams.set("bridge", params.bridge);
    }
    try {
      const response = await this.fetchFn(url.toString(), {
        headers: this.apiKey ? { "x-lifi-api-key": this.apiKey } : {}
      });
      if (!response.ok) {
        const retryable = response.status === 429 || response.status === 404 || response.status >= 500;
        throw new internal_exports.SwapStatusFailed(
          `LiFi status API returned ${response.status}: ${response.statusText}`,
          retryable
        );
      }
      const data = await response.json();
      return this.mapStatusResponse(data);
    } catch (error) {
      if (error instanceof internal_exports.SwapStatusFailed) {
        throw error;
      }
      this.logger?.error("LiFi swap status request failed", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.SwapStatusFailed(message, true);
    }
  }
  /**
   * @inheritdoc ISwapQuoteProvider.getSwapQuote
   * @throws {SwapQuoteFailed} If the LiFi API call fails or returns no transaction data.
   */
  async getSwapQuote(params) {
    this.logger?.debug("Requesting LiFi swap quote...", {
      fromToken: params.fromToken,
      toToken: params.toToken,
      amount: params.amount,
      amountType: params.amountType,
      denyExchanges: params.denyExchanges
    });
    const defaultSlippage = params.fromChainId === params.toChainId ? 5e-3 : 0.03;
    const slippage = params.slippage ?? defaultSlippage;
    const baseParams = {
      fromChain: params.fromChainId,
      fromToken: params.fromToken,
      toChain: params.toChainId,
      toToken: params.toToken,
      fromAddress: params.fromAddress,
      slippage,
      ...params.toAddress ? { toAddress: params.toAddress } : {},
      ...params.fallbackAddress ? { toFallbackAddress: params.fallbackAddress } : {},
      ...this.integrator ? { integrator: this.integrator } : {},
      ...this.fee !== void 0 ? { fee: this.fee } : {},
      ...params.denyExchanges ? { denyExchanges: params.denyExchanges } : {},
      ...this.bridgeFilter(params.fromChainId, params.toChainId)
    };
    try {
      const step = await this.fetchQuote(baseParams, params.amount, params.amountType);
      return this.extractSwapResult(step);
    } catch (error) {
      if (error instanceof internal_exports.SwapQuoteFailed) {
        throw error;
      }
      this.logger?.error("LiFi swap quote failed", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.SwapQuoteFailed(message);
    }
  }
  /**
   * @inheritdoc ISwapAndDepositQuoteProvider.getSwapAndDepositQuote
   * @throws {SwapQuoteFailed} If the LiFi API call fails or returns no transaction data.
   */
  async getSwapAndDepositQuote(params) {
    this.logger?.debug("Requesting LiFi swap-and-deposit quote...", {
      fromToken: params.fromToken,
      toToken: params.toToken,
      depositAmount: params.depositAmount,
      denyExchanges: params.denyExchanges,
      fallbackAddress: params.fallbackAddress
    });
    const defaultSlippage = params.fromChainId === params.toChainId ? 5e-3 : 0.03;
    const slippage = params.slippage ?? defaultSlippage;
    const quoteRequest = {
      fromChain: params.fromChainId,
      fromToken: params.fromToken,
      toChain: params.toChainId,
      toToken: params.toToken,
      fromAddress: params.fromAddress,
      // fromAmount mode: LiFi takes the full available net budget, routes it,
      // passes depositAmount to the contractCall, and sends surplus to fallbackAddress.
      // Required for cross-asset swaps where a toAmount quote would inflate the needed
      // source input above the available net (e.g. USDC→USDT cross-chain).
      // toAmount mode: LiFi targets an exact destination amount, computing required input.
      ...params.netFromAmount ? { fromAmount: params.netFromAmount } : { toAmount: params.depositAmount },
      slippage,
      ...this.integrator ? { integrator: this.integrator } : {},
      ...this.fee !== void 0 ? { fee: this.fee } : {},
      ...params.denyExchanges ? { denyExchanges: params.denyExchanges } : {},
      ...this.bridgeFilter(params.fromChainId, params.toChainId),
      ...params.fallbackAddress ? { toFallbackAddress: params.fallbackAddress } : {},
      contractCalls: [
        {
          fromAmount: params.depositAmount,
          fromTokenAddress: params.toToken,
          toContractAddress: params.poolAddress,
          toApprovalAddress: params.poolAddress,
          toContractCallData: params.depositCalldata,
          toContractGasLimit: params.depositGasLimit ?? "300000"
        }
      ]
    };
    try {
      const step = await this.requestContractCallsQuote(quoteRequest);
      return await this.extractContractCallsResult(
        step,
        params.depositCalldata,
        quoteRequest
      );
    } catch (error) {
      if (error instanceof internal_exports.SwapQuoteFailed) {
        throw error;
      }
      this.logger?.error("LiFi swap-and-deposit quote failed", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.SwapQuoteFailed(message);
    }
  }
  /** The configured bridge allowlist, applied to cross-chain quotes only. */
  bridgeFilter(fromChainId, toChainId) {
    if (!this.allowBridges || fromChainId === toChainId) return {};
    return { allowBridges: this.allowBridges };
  }
  async fetchQuote(baseParams, amount, amountType) {
    if (amountType === "to") {
      return this.requestLiFi(
        `quote/toAmount?${toQueryString({ ...baseParams, toAmount: amount })}`
      );
    }
    return this.requestLiFi(`quote?${toQueryString({ ...baseParams, fromAmount: amount })}`);
  }
  async extractContractCallsResult(step, depositCalldata, quoteRequest) {
    const { transactionRequest } = step;
    let estimate = step.estimate;
    if (!transactionRequest?.data || !transactionRequest?.to) {
      throw new internal_exports.SwapQuoteFailed("LiFi contract-calls quote did not return transaction data.");
    }
    const customStep = step.includedSteps?.find(
      (s) => s.tool === "custom" && s.action?.fromChainId === step.action.toChainId
    );
    let transactionData = transactionRequest.data;
    let destinationCallAmount = customStep?.estimate?.fromAmount;
    if (step.action.fromChainId !== step.action.toChainId) {
      const headroom = acrossFillHeadroomFor(step.includedSteps);
      const patched = headroom !== void 0 ? applyAcrossFillHeadroom(transactionData, depositCalldata, headroom) : void 0;
      if (patched) {
        transactionData = patched.transactionData;
        destinationCallAmount = patched.destinationCallAmount.toString();
        const less = (v) => v === void 0 ? v : (BigInt(v) > patched.reduction ? BigInt(v) - patched.reduction : 0n).toString();
        estimate = {
          ...step.estimate,
          toAmount: less(step.estimate.toAmount) ?? step.estimate.toAmount,
          ...step.estimate.toAmountMin !== void 0 ? { toAmountMin: less(step.estimate.toAmountMin) } : {}
        };
      } else if (headroom !== void 0 && hasAcrossDestinationSwap(transactionData, depositCalldata)) {
        const spliced = await this.spliceAcrossFillHeadroom(
          step,
          depositCalldata,
          quoteRequest
        );
        transactionData = spliced.transactionData;
        destinationCallAmount = spliced.destinationCallAmount.toString();
        estimate = {
          ...step.estimate,
          toAmount: spliced.estimate.toAmount,
          toAmountMin: spliced.estimate.toAmountMin,
          toAmountUSD: spliced.estimate.toAmountUSD
        };
      } else if (step.includedSteps?.some((s) => s.tool === "across")) {
        this.logger?.warn("Across leg left without fill headroom", {
          headroom: headroom?.toString()
        });
      }
    }
    const result = {
      fromAmount: estimate.fromAmount,
      toAmount: estimate.toAmount,
      ...estimate.toAmountMin ? { toAmountMin: estimate.toAmountMin } : {},
      ...destinationCallAmount ? { destinationCallAmount } : {},
      fromAmountUSD: estimate.fromAmountUSD,
      toAmountUSD: estimate.toAmountUSD,
      approvalAddress: estimate.approvalAddress ?? transactionRequest.to,
      transactionData,
      transactionTo: transactionRequest.to,
      transactionValue: transactionRequest.value ?? "0x0",
      estimatedDuration: estimate.executionDuration,
      tool: step.tool,
      // Canonicalise LiFi's zero-address spelling of native to NATIVE_ASSET_ADDRESS
      // here, at the boundary, so no SwapQuoteResult carries it downstream (see
      // utils/TokenIdentity.ts). ERC20 addresses pass through untouched.
      fromTokenAddress: canonicalTokenAddress(step.action.fromToken.address),
      toTokenAddress: canonicalTokenAddress(step.action.toToken.address),
      fromChainId: step.action.fromChainId,
      toChainId: step.action.toChainId
    };
    this.logger?.debug("LiFi swap-and-deposit quote received", {
      fromAmount: result.fromAmount,
      toAmount: result.toAmount,
      toAmountMin: result.toAmountMin,
      destinationCallAmount: result.destinationCallAmount
    });
    return result;
  }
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
  async spliceAcrossFillHeadroom(step, depositCalldata, quoteRequest) {
    const fromAmount = BigInt(step.estimate.fromAmount);
    const inputHeadroom = acrossFillHeadroomInputFor(step.includedSteps, fromAmount);
    if (inputHeadroom === void 0 || inputHeadroom <= 0n || inputHeadroom >= fromAmount) {
      throw new internal_exports.SwapQuoteFailed(
        "Across route: no fill headroom could be sized for its input."
      );
    }
    const { contractCalls, ...rest } = quoteRequest;
    const {
      toAmount: _toAmount,
      fromAmount: _fromAmount,
      ...base2
    } = rest;
    const reduced = await this.requestContractCallsQuote({
      ...base2,
      contractCalls,
      fromAmount: (fromAmount - inputHeadroom).toString()
    });
    const spliced = reduced.transactionRequest?.data && reduced.transactionRequest.to?.toLowerCase() === step.transactionRequest?.to?.toLowerCase() ? spliceAcrossFillHeadroom(
      step.transactionRequest?.data,
      reduced.transactionRequest.data,
      depositCalldata
    ) : void 0;
    if (!spliced) {
      this.logger?.warn("Across re-quote for fill headroom could not be combined", {
        tool: reduced.tool,
        inputHeadroom: inputHeadroom.toString()
      });
      throw new internal_exports.SwapQuoteFailed(
        `Across route: the re-quote for fill headroom (${reduced.tool}) cannot be combined with the first quote; request a new quote.`
      );
    }
    return { ...spliced, estimate: reduced.estimate };
  }
  extractSwapResult(step) {
    const { estimate, transactionRequest } = step;
    if (!transactionRequest?.data || !transactionRequest?.to) {
      throw new internal_exports.SwapQuoteFailed(
        "LiFi quote did not return transaction data. Multi-step routes are not supported for withdraw-and-swap."
      );
    }
    const result = {
      fromAmount: estimate.fromAmount,
      toAmount: estimate.toAmount,
      toAmountMin: estimate.toAmountMin,
      fromAmountUSD: estimate.fromAmountUSD,
      toAmountUSD: estimate.toAmountUSD,
      approvalAddress: estimate.approvalAddress ?? transactionRequest.to,
      transactionData: transactionRequest.data,
      transactionTo: transactionRequest.to,
      estimatedDuration: estimate.executionDuration,
      tool: step.tool,
      // Canonicalise LiFi's zero-address spelling of native to NATIVE_ASSET_ADDRESS
      // here, at the boundary, so no SwapQuoteResult carries it downstream (see
      // utils/TokenIdentity.ts). ERC20 addresses pass through untouched.
      fromTokenAddress: canonicalTokenAddress(step.action.fromToken.address),
      toTokenAddress: canonicalTokenAddress(step.action.toToken.address),
      fromChainId: step.action.fromChainId,
      toChainId: step.action.toChainId,
      // Symbol + decimals, so a caller can tell a same-asset bridge from a
      // genuine swap. Addresses cannot: the same asset has different
      // addresses on different chains, which is exactly the case that
      // matters (USDC on Optimism vs USDC on Ethereum).
      fromTokenSymbol: step.action.fromToken.symbol,
      toTokenSymbol: step.action.toToken.symbol,
      fromTokenDecimals: step.action.fromToken.decimals,
      toTokenDecimals: step.action.toToken.decimals
    };
    this.logger?.debug("LiFi swap quote received", {
      fromAmount: result.fromAmount,
      toAmount: result.toAmount,
      toAmountMin: result.toAmountMin
    });
    return result;
  }
  mapStatusResponse(data) {
    const rawStatus = data.status;
    if (!this.isSwapStatus(rawStatus)) {
      throw new internal_exports.SwapStatusFailed(`LiFi status API returned an unknown status: ${rawStatus}`);
    }
    const status = rawStatus;
    const result = {
      status,
      substatus: data.substatus,
      substatusMessage: data.substatusMessage
    };
    if (data.sending && typeof data.sending === "object") {
      result.sending = this.mapTransactionInfo(data.sending);
    }
    if (data.receiving && typeof data.receiving === "object") {
      result.receiving = this.mapTransactionInfo(data.receiving);
    }
    if (typeof data.bridgeExplorerLink === "string") {
      result.explorerLink = data.bridgeExplorerLink;
    }
    return result;
  }
  isSwapStatus(value) {
    return value === "NOT_FOUND" || value === "PENDING" || value === "DONE" || value === "FAILED" || value === "INVALID";
  }
  mapTransactionInfo(data) {
    return {
      txHash: data.txHash,
      chainId: data.chainId,
      txLink: data.txLink,
      amount: data.amount,
      amountUSD: data.amountUSD
    };
  }
  requestContractCallsQuote(request) {
    return this.requestLiFi("quote/contractCalls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request)
    });
  }
  /**
   * One LiFi API request, sent as `@lifi/sdk` sends it: the integrator and
   * API key headers, and one retry after 500 ms on an HTTP 500.
   */
  async requestLiFi(path, init = {}, retries = 1) {
    const response = await this.fetchFn(`${this.apiUrl}/${path}`, {
      ...init,
      headers: {
        ...init.headers,
        ...this.apiKey ? { "x-lifi-api-key": this.apiKey } : {},
        "x-lifi-integrator": this.integrator
      }
    });
    if (response.ok) return await response.json();
    if (response.status === 500 && retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return this.requestLiFi(path, init, retries - 1);
    }
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (body?.message !== void 0) detail = String(body.message);
    } catch {
    }
    throw new Error(`LiFi API returned ${response.status}: ${detail}`);
  }
};
function toQueryString(params) {
  return Object.entries(params).flatMap(([key, value]) => {
    if (value === void 0 || value === null) return [];
    const text = Array.isArray(value) ? value.join(",") : String(value);
    return [`${key}=${encodeURIComponent(text)}`];
  }).join("&");
}
var CryptoService = class extends core_sdk_star2.AbstractCryptoService {
  /**
   * @inheritdoc ICryptoService.ecdh
   * @throws {InvalidPrivateKey} When private key format is invalid.
   * @throws {InvalidPublicKey} When public key format is invalid or point not on curve.
   * @throws {ECDHComputationError} When ECDH computation fails or yields an
   *   all-zero shared secret (contributory check per RFC 7748 §6.1).
   */
  ecdh(privateKey, publicKey) {
    const validatedPrivKey = internal_exports.ViewingPrivateKeySchema.safeParse(privateKey);
    if (!validatedPrivKey.success) {
      throw new internal_exports.InvalidPrivateKey(
        `Invalid Private Key: ${validatedPrivKey.error.issues[0].message}`
      );
    }
    const validatedPubKey = internal_exports.PublicKeySchema.safeParse(publicKey);
    if (!validatedPubKey.success) {
      throw new internal_exports.InvalidPublicKey(
        `Invalid Public Key: ${validatedPubKey.error.issues[0].message}`
      );
    }
    let sharedSecret;
    try {
      sharedSecret = ed25519_js.x25519.getSharedSecret(validatedPrivKey.data, validatedPubKey.data);
    } catch (error) {
      throw new internal_exports.ECDHComputationError(error instanceof Error ? error.message : String(error));
    }
    if (sharedSecret.every((byte) => byte === 0)) {
      throw new internal_exports.ECDHComputationError(
        "ECDH produced all-zero shared secret \u2014 public key is low-order or non-contributory"
      );
    }
    return "0x" + utils_js.bytesToHex(sharedSecret);
  }
  /** @inheritdoc ICryptoService.generateEphemeralKeyPair */
  generateEphemeralKeyPair() {
    const { publicKey, secretKey } = ed25519_js.x25519.keygen();
    const privateKeyHex = "0x" + utils_js.bytesToHex(secretKey);
    secretKey.fill(0);
    const publicKeyHex = "0x" + utils_js.bytesToHex(publicKey);
    return { privateKey: privateKeyHex, publicKey: publicKeyHex };
  }
  /**
   * @inheritdoc ICryptoService.deriveKeysFromSignature
   * @throws {InvalidSignature} When the signature is not 65 bytes.
   * @throws {InvalidAddress} When the signer address is not 20 bytes.
   * @throws {PayloadAddressHashMismatch} When `config.addressHash` does not equal
   *   `keccak256(signerAddress)`.
   */
  deriveKeysFromSignature(config) {
    const rootSecret = this.deriveRootSecret(config);
    const appSecretBytes = this.deriveAppSecret(rootSecret, utils_js.utf8ToBytes(internal_exports.APP_IDENTIFIER));
    try {
      return this.deriveKeys(appSecretBytes, BigInt(config.revocableKeyIndex));
    } finally {
      rootSecret.fill(0);
      appSecretBytes.fill(0);
    }
  }
  /**
   * Stage 1 of the signature-based derivation: validates the signature/address, binds the
   * signature to `config.signerAddress` (spec Step 4), extracts the ECDSA `r` value as IKM,
   * then rootSecret = HKDF-SHA256(ikm=r, salt=signerAddress, info=ROOT_DERIVATION_INFO, L=32).
   * Output is ephemeral and MUST be zeroized by the caller.
   */
  deriveRootSecret(config) {
    const sigValidation = internal_exports.SignatureSchema.safeParse(config.signature);
    if (!sigValidation.success) {
      throw new internal_exports.InvalidSignature(sigValidation.error.issues[0].message);
    }
    const addrValidation = internal_exports.AddressSchema.safeParse(config.signerAddress);
    if (!addrValidation.success) {
      throw new internal_exports.InvalidAddress(addrValidation.error.issues[0].message);
    }
    const expectedAddressHash = viem.keccak256(viem.toBytes(config.signerAddress));
    if (config.addressHash !== expectedAddressHash) {
      throw new internal_exports.PayloadAddressHashMismatch(
        "EIP-712 message.addressHash does not equal keccak256(signerAddress)"
      );
    }
    const sig = viem.parseSignature(config.signature);
    const rValue = sig.r;
    sig.s = null;
    sig.v = null;
    const rBytes = utils_js.hexToBytes(rValue.slice(2));
    const saltBytes = utils_js.hexToBytes(config.signerAddress.slice(2));
    const infoBytes = utils_js.utf8ToBytes(internal_exports.ROOT_DERIVATION_INFO);
    try {
      return hkdf_js.hkdf(sha2_js.sha256, rBytes, saltBytes, infoBytes, 32);
    } finally {
      rBytes.fill(0);
    }
  }
  /**
   * Turns 32 raw HKDF-derived bytes into an X25519 keypair (RFC 7748 clamping).
   */
  keyPairFromBytes(rawBytes) {
    const privateKey = (0, internal_exports.clampToCurve25519)(rawBytes);
    const privBytes = utils_js.hexToBytes(privateKey.slice(2));
    const publicKeyBytes = ed25519_js.x25519.getPublicKey(privBytes);
    const publicKey = "0x" + utils_js.bytesToHex(publicKeyBytes);
    privBytes.fill(0);
    return { privateKey, publicKey };
  }
};
var ProofService = class extends core_sdk_star2.AbstractProofService {
  /**
   * @inheritdoc IProofService.formatForChain
   */
  formatForChain(proofResult) {
    const { proof, publicSignals } = proofResult;
    const pA = [BigInt(proof.pi_a[0]), BigInt(proof.pi_a[1])];
    const pB = [
      [BigInt(proof.pi_b[0][1]), BigInt(proof.pi_b[0][0])],
      [BigInt(proof.pi_b[1][1]), BigInt(proof.pi_b[1][0])]
    ];
    const pC = [BigInt(proof.pi_c[0]), BigInt(proof.pi_c[1])];
    const pubSignals = publicSignals.map((s) => BigInt(s));
    return { pA, pB, pC, pubSignals };
  }
};

// src/services/RelayerInteractor.ts
var RelayerInteractor = class {
  relayers;
  httpClient;
  logger;
  schemas;
  chainDetailsSchemas;
  /**
   * Creates a new RelayerInteractor instance.
   * @param config - The configuration containing relayers, httpClient, and optional settings.
   * @param dependencies - Optional dependencies (logger).
   * @throws {InvalidRelayerConfig} If the configuration is invalid.
   */
  constructor(config, dependencies) {
    this.schemas = (0, internal_exports.makeRelayerAddressSchemas)(config.addressSchema);
    this.chainDetailsSchemas = (0, internal_exports.makeRelayerChainDetailsSchemas)(config.addressSchema);
    const validated = this.schemas.relayerInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidRelayerConfig(
        `RelayerInteractor initialization error: ${validated.error.issues[0].message}`
      );
    }
    this.relayers = config.relayers;
    this.httpClient = config.httpClient;
    this.logger = dependencies?.logger;
    this.logger?.debug("RelayerInteractor initialized", {
      relayerCount: this.relayers.length
    });
  }
  /**
   * @inheritdoc IRelayerInteractor.getRelayers
   */
  async getRelayers() {
    return this.relayers;
  }
  /**
   * @inheritdoc IRelayerInteractor.getChainDetails
   * @throws {RelayerRequestFailed} If the request fails or the response is malformed.
   */
  async getChainDetails(relayer) {
    try {
      this.logger?.debug("Requesting chain details from relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.get(
        `${relayer.url}/v1/details/${relayer.chainType}/${relayer.chainId}`
      );
      const parsed = this.chainDetailsSchemas.relayerChainDetailsSchema.safeParse(response);
      if (!parsed.success) {
        throw new internal_exports.RelayerRequestFailed(
          `Invalid chain details response: ${parsed.error.issues[0].message}`
        );
      }
      if (parsed.data.id !== relayer.chainId) {
        throw new internal_exports.RelayerRequestFailed(
          `Relayer answered for chain ${parsed.data.id}, asked for ${relayer.chainId}`
        );
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRequestFailed) {
        throw error;
      }
      this.logger?.error("Failed to request chain details", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRequestFailed(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.getTransferQuote
   * @throws {RelayerRequestFailed} If the quote request fails.
   */
  async getTransferQuote(relayer, params) {
    const validatedParams = this.schemas.transferQuoteParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRequestFailed(
        `Invalid transfer quote params: ${validatedParams.error.issues[0].message}`
      );
    }
    try {
      this.logger?.debug("Requesting transfer quote from relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/quote/${relayer.chainType}/${relayer.chainId}/transfer`,
        validatedParams.data
      );
      const parsed = this.schemas.transferRelayerQuoteSchema.safeParse(response);
      if (!parsed.success) {
        throw new internal_exports.RelayerRequestFailed(
          `Invalid transfer quote response: ${parsed.error.issues[0].message}`
        );
      }
      this.logger?.debug("Transfer quote received", {
        txCost: parsed.data.txCost
      });
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRequestFailed) {
        throw error;
      }
      this.logger?.error("Failed to request transfer quote", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRequestFailed(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.getWithdrawalQuote
   * @throws {RelayerRequestFailed} If the quote request fails.
   */
  async getWithdrawalQuote(relayer, params) {
    const validatedParams = this.schemas.withdrawalQuoteParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRequestFailed(
        `Invalid withdrawal quote params: ${validatedParams.error.issues[0].message}`
      );
    }
    try {
      this.logger?.debug("Requesting withdrawal quote from relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/quote/${relayer.chainType}/${relayer.chainId}/receive`,
        validatedParams.data
      );
      const parsed = this.schemas.withdrawalRelayerQuoteSchema.safeParse(response);
      if (!parsed.success) {
        this.logger?.error("Invalid withdrawal quote response", { response });
        throw new internal_exports.RelayerRequestFailed(
          `Invalid withdrawal quote response: ${parsed.error.issues[0].message}`
        );
      }
      this.logger?.debug("Withdrawal quote received", {
        txCost: parsed.data.txCost
      });
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRequestFailed) {
        throw error;
      }
      this.logger?.error("Failed to request withdrawal quote", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRequestFailed(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.getBatchWithdrawalQuote
   * @throws {RelayerRequestFailed} If the quote request fails.
   */
  async getBatchWithdrawalQuote(relayer, params) {
    const validatedParams = this.schemas.batchWithdrawalQuoteParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRequestFailed(
        `Invalid batch withdrawal quote params: ${validatedParams.error.issues[0].message}`
      );
    }
    try {
      this.logger?.debug("Requesting batch withdrawal quote from relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/quote/${relayer.chainType}/${relayer.chainId}/batch`,
        validatedParams.data
      );
      const parsed = internal_exports.BatchWithdrawalRelayerQuoteSchema.safeParse(response);
      if (!parsed.success) {
        this.logger?.error("Invalid batch withdrawal quote response", { response });
        throw new internal_exports.RelayerRequestFailed(
          `Invalid batch withdrawal quote response: ${parsed.error.issues[0].message}`
        );
      }
      this.logger?.debug("Batch withdrawal quote received", {
        totalFee: parsed.data.totalFee
      });
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRequestFailed) {
        throw error;
      }
      this.logger?.error("Failed to request batch withdrawal quote", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRequestFailed(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.relayTransfer
   * @throws {RelayerRejected} If the relayer rejects the transaction.
   * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
   */
  async relayTransfer(relayer, params) {
    const validatedParams = this.schemas.transferRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid transfer relay params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedFeeCommitment.expiration);
    try {
      this.logger?.debug("Submitting transfer to relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/transfer`,
        {
          ...validatedParams.data,
          proof: {
            ...validatedParams.data.proof.proof,
            publicSignals: validatedParams.data.proof.publicSignals
          }
        }
      );
      this.logger?.debug("Transfer submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected transfer", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.relayWithdrawal
   * @throws {RelayerRejected} If the relayer rejects the transaction.
   * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
   */
  async relayWithdrawal(relayer, params) {
    const validatedParams = this.schemas.withdrawalRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid withdrawal relay params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedFeeCommitment.expiration);
    try {
      this.logger?.debug("Submitting withdrawal to relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/withdrawal`,
        {
          ...validatedParams.data,
          proof: {
            ...validatedParams.data.proof.proof,
            publicSignals: validatedParams.data.proof.publicSignals
          }
        }
      );
      this.logger?.debug("Withdrawal submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected withdrawal", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.submitRelayedRegistration
   * @throws {RelayerRequestFailed} The standalone relayed-registration endpoint is not yet
   *   supported by the relayer (INTL-05 deferral) — use `relayRegisterAndWithdrawal` instead.
   * @throws {RelayerRejected} If the params are invalid or the relayer rejects the registration.
   */
  async submitRelayedRegistration(_relayer, _params) {
    throw new internal_exports.RelayerRequestFailed(
      "Standalone relayed registration is not yet supported by the relayer (INTL-05). Use relayRegisterAndWithdrawal for the atomic register-and-withdraw path."
    );
  }
  /**
   * @inheritdoc IRelayerInteractor.relayRegisterAndWithdrawal
   * @throws {RelayerRejected} If the params are invalid or the relayer rejects the transaction.
   * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
   */
  async relayRegisterAndWithdrawal(relayer, params) {
    const validatedParams = this.schemas.registerAndWithdrawalRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid register-and-withdraw relay params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedFeeCommitment.expiration);
    try {
      this.logger?.debug("Submitting register-and-withdrawal to relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/register-and-withdrawal`,
        {
          ...validatedParams.data,
          proof: {
            ...validatedParams.data.proof.proof,
            publicSignals: validatedParams.data.proof.publicSignals
          }
        }
      );
      this.logger?.debug("Register-and-withdrawal submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected register-and-withdrawal", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.relayWithAnnounce
   * @throws {RelayerRejected} If the params are invalid or the relayer rejects the transaction.
   * @throws {FeeCommitmentExpired} If the signed fee commitment has expired before submission.
   */
  async relayWithAnnounce(relayer, params) {
    const validatedParams = this.schemas.relayAndAnnounceRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid relay-and-announce params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedFeeCommitment.expiration);
    try {
      this.logger?.debug("Submitting relay-and-announce to relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/relay-and-announce`,
        {
          ...validatedParams.data,
          proof: {
            ...validatedParams.data.proof.proof,
            publicSignals: validatedParams.data.proof.publicSignals
          }
        }
      );
      this.logger?.debug("Relay-and-announce submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected relay-and-announce", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
  async getSwapQuote(relayer, params) {
    const validatedParams = this.schemas.swapQuoteParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRequestFailed(
        `Invalid swap quote params: ${validatedParams.error.issues[0].message}`
      );
    }
    try {
      this.logger?.debug("Requesting swap quote from relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/quote/${relayer.chainType}/${relayer.chainId}/swap`,
        validatedParams.data
      );
      const schema = params.commit ? internal_exports.SwapRelayerQuoteSchema : internal_exports.UncommittedQuoteSchema;
      const parsed = schema.safeParse(response);
      if (!parsed.success) {
        this.logger?.error("Invalid swap quote response", { response });
        throw new internal_exports.RelayerRequestFailed(
          `Invalid swap quote response: ${parsed.error.issues[0].message}`
        );
      }
      this.logger?.debug("Swap quote received", {
        txCost: parsed.data.txCost
      });
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRequestFailed) {
        throw error;
      }
      this.logger?.error("Failed to request swap quote", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRequestFailed(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.relaySwap
   * @throws {RelayerRejected} If the relayer rejects the transaction.
   * @throws {FeeCommitmentExpired} If the signed swap commitment has expired before submission.
   */
  async relaySwap(relayer, params) {
    const validatedParams = this.schemas.swapRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid relay swap params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedSwapCommitment.expiration);
    try {
      this.logger?.debug("Submitting relay-swap to relayer...", {
        relayerUrl: relayer.url
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/relay-swap`,
        {
          ...validatedParams.data,
          proof: {
            ...validatedParams.data.proof.proof,
            publicSignals: validatedParams.data.proof.publicSignals
          }
        }
      );
      this.logger?.debug("Relay-swap submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected relay-swap", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
  /**
   * @inheritdoc IRelayerInteractor.relayBatchWithdrawal
   * @throws {RelayerRejected} If the relayer rejects the batch.
   * @throws {FeeCommitmentExpired} If the signed batch fee commitment has expired before submission.
   */
  async relayBatchWithdrawal(relayer, params) {
    const validatedParams = internal_exports.BatchWithdrawalRelayParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new internal_exports.RelayerRejected(
        `Invalid batch withdrawal relay params: ${validatedParams.error.issues[0].message}`
      );
    }
    (0, internal_exports.assertFeeCommitmentLive)(validatedParams.data.signedBatchFeeCommitment.expiration);
    try {
      this.logger?.debug("Submitting batch withdrawal to relayer...", {
        relayerUrl: relayer.url,
        itemCount: validatedParams.data.items.length
      });
      const response = await this.httpClient.post(
        `${relayer.url}/v1/relay/${relayer.chainType}/${relayer.chainId}/batch`,
        {
          ...validatedParams.data,
          items: validatedParams.data.items.map((item) => ({
            ...item,
            proof: {
              ...item.proof.proof,
              publicSignals: item.proof.publicSignals
            }
          }))
        }
      );
      this.logger?.debug("Batch withdrawal submitted", { txHash: response.txHash });
      return response.txHash;
    } catch (error) {
      if (error instanceof internal_exports.RelayerRejected) {
        throw error;
      }
      this.logger?.error("Relayer rejected batch withdrawal", { error });
      const message = error instanceof Error ? error.message : String(error);
      throw new internal_exports.RelayerRejected(message);
    }
  }
};

// src/utils/RelayerDetails.ts
function relayerInfoFromDetails(relayer, details) {
  if (!details.relayerAddress) {
    throw new internal_exports.InvalidRelayerConfig(
      `Relayer ${relayer.url} publishes no relayerAddress on /v1/details (predates discovery); pass RelayerInfo explicitly`
    );
  }
  return {
    url: relayer.url,
    name: relayer.name,
    status: relayer.status ?? "active",
    chainId: details.id,
    chainType: details.type,
    address: details.relayerAddress,
    processorAddress: details.contracts.relay
  };
}
function yieldDeploymentsFromDetails(details) {
  return (details.yield ?? []).map((w) => ({
    ppRouter: w.router,
    nativeMode: void 0,
    zap: w.zap,
    ppUSDC: w.ppToken,
    ppUSDCDecimals: w.ppDecimals,
    underlying: w.underlying,
    underlyingDecimals: w.underlyingDecimals,
    underlyingSymbol: w.underlyingSymbol
  }));
}
function relaySwapsAddressFromDetails(details) {
  return details.swapsSupported ? details.contracts.relaySwaps : void 0;
}

// src/services/poolSessions/PoolSessionBuilder.ts
function manifestHasPinnedCIDs(manifest) {
  for (const cids of Object.values(manifest)) {
    if (cids.wasm !== "" || cids.provingKey !== "" || cids.verificationKey !== "") {
      return true;
    }
  }
  return false;
}
var isZeroAddress = (a) => /^0x0{40}$/i.test(a);
var PoolSessionBuilder = class _PoolSessionBuilder {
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
  static async create(config) {
    return _PoolSessionBuilder.fromConfig(config).create();
  }
  /**
   * Seeds a builder with an atomic config. Call `.withX()` for overrides
   * and terminate with `.create()`.
   *
   * @param config - Full session configuration.
   */
  static fromConfig(config) {
    return new _PoolSessionBuilder(config);
  }
  // ECMAScript #private, not TS `private`: TS `private` is compile-time only, so the fields stay
  // enumerable at runtime and a retained builder (the `fromConfig().create()` path returns one)
  // would leak `protocolKeys` via JSON.stringify / Object.keys / spread / structured clone / a
  // crash-reporter dump. `#` excludes them from all of those. `#config` is cleared on successful
  // create() so the builder drops its reference to the keys (they still live in the session's
  // KeystoreManager — unavoidable); a consequence is the builder is single-use.
  #config;
  #overrides = {};
  #sharedStorageService;
  constructor(config) {
    this.#config = config;
  }
  /**
   * Assembles every SDK service (using overrides where provided and defaults
   * otherwise) and returns a fully wired {@link PoolSession}.
   *
   * @returns A fully initialized PoolSession.
   * @throws {InvalidBuilderConfig} When the config fails structural validation or cross-field constraints.
   * @throws {UnsupportedChainId} When `config.deployment` is omitted and `config.chainId` has no entry in `DEPLOYMENTS`.
   */
  async create() {
    const config = this.#config;
    if (config === void 0) {
      throw new internal_exports.InvalidBuilderConfig(
        "This builder was already consumed by create(); construct a new one."
      );
    }
    const parsed = PoolSessionBuilderConfigSchema.safeParse(config);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const at = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
      throw new internal_exports.InvalidBuilderConfig(`${at}${issue.message}`);
    }
    this.assertNoConflictingOverrides(config);
    const deployment = this.resolveDeployment(config);
    const logger = config.logger;
    const overrides = this.#overrides;
    const cryptoService = overrides.cryptoService ?? new CryptoService();
    const httpClient = overrides.httpClient ?? new internal_exports.HTTPClient(config.httpClientConfig, { logger });
    const hashService = overrides.hashService ?? await internal_exports.PoseidonHashService.create();
    const rpcInteractor = overrides.rpcInteractor ?? ViemRPCInteractor.create({ rpcUrl: config.rpcUrl }, { logger });
    const walletInteractor = this.resolveWalletInteractor(config);
    if (walletInteractor) {
      await this.assertWalletMatchesSession(walletInteractor, config);
    }
    const entrypointInteractor = overrides.entrypointInteractor ?? createEvmEntrypointInteractor(
      {
        rpcInteractor,
        contractAddress: deployment.entrypointAddress
      },
      {
        walletInteractor
      }
    );
    const deploymentBlock = config.deploymentBlock ? BigInt(config.deploymentBlock) : void 0;
    let swapDepositSourceChain;
    if (config.sourceChain !== void 0) {
      if (config.sourceChain.chainId === config.chainId) {
        throw new internal_exports.InvalidBuilderConfig(
          `sourceChain.chainId ${config.sourceChain.chainId} equals the pool chainId \u2014 omit sourceChain for same-chain swap-and-deposit`
        );
      }
      const sourceWallet = this.buildWalletInteractor(
        config.sourceChain.walletInteractor,
        config.sourceChain.chainId
      );
      await this.assertWalletMatchesAccountAndChain(
        sourceWallet,
        config.ownerAddress,
        config.sourceChain.chainId
      );
      const sourceRpcInteractor = ViemRPCInteractor.create(
        { rpcUrl: config.sourceChain.rpcUrl },
        { logger }
      );
      swapDepositSourceChain = {
        chainId: config.sourceChain.chainId,
        walletInteractor: sourceWallet,
        rpcInteractor: sourceRpcInteractor,
        relaySwapsAddress: config.sourceChain.relaySwapsAddress,
        swapChainAdapter: new EvmSwapChainAdapter({ rpcInteractor: sourceRpcInteractor })
      };
    }
    let destinationEntrypointInteractor;
    if (config.destinationChainId !== void 0) {
      const destinationDeployment = overrides.destinationEntrypointInteractor === void 0 ? this.resolveDestinationDeployment(config) : void 0;
      const destinationRpcInteractor = ViemRPCInteractor.create(
        { rpcUrl: config.destinationRpcUrl },
        { logger }
      );
      destinationEntrypointInteractor = overrides.destinationEntrypointInteractor ?? createEvmEntrypointInteractor(
        {
          rpcInteractor: destinationRpcInteractor,
          contractAddress: destinationDeployment.entrypointAddress
        },
        { walletInteractor }
      );
    }
    const keystoreInteractor = overrides.keystoreInteractor ?? createEvmKeystoreInteractor(
      {
        rpcInteractor,
        contractAddress: deployment.keystoreAddress,
        deploymentBlock
      },
      { walletInteractor, seed: config.keystoreLeafCacheSeed }
    );
    void keystoreInteractor.getKeystoreLeaves().catch(() => {
    });
    const poolVaultInteractor = overrides.vaultInteractor ?? createEvmPoolVaultInteractor(
      { rpcInteractor, contractAddress: deployment.poolAddress, deploymentBlock },
      { logger, walletInteractor, seed: config.stateLeafCacheSeed }
    );
    void poolVaultInteractor.getStateLeaves().catch(() => {
    });
    const aspRegistryInteractor = overrides.aspRegistryInteractor ?? new ASPRegistryInteractor({
      rpcInteractor,
      contractAddress: deployment.aspRegistryAddress
    });
    const merkleService = overrides.merkleService ?? new internal_exports.MerkleService({ hashService }, { logger });
    const noteComputationService = overrides.noteComputationService ?? new internal_exports.NoteComputationService({ hashService, cryptoService }, { logger });
    const aspDataProvider = this.resolveAspDataProvider(config, {
      httpClient,
      aspRegistryInteractor,
      entrypointAddress: deployment.entrypointAddress,
      logger
    });
    const aspClient = overrides.aspClient ?? new internal_exports.ASPClient(
      {
        providers: [aspDataProvider],
        merkleService,
        aspRegistryInteractor,
        publicKey: config.aspPublicKey
      },
      { logger }
    );
    const circuitArtifacts = this.resolveCircuitArtifacts(config, { httpClient, logger });
    const groth16Prover = overrides.groth16Prover ?? new internal_exports.Groth16Prover();
    const proofService = overrides.proofService ?? new ProofService({ circuitArtifacts, groth16Prover }, { logger });
    const witnessPreparationService = overrides.witnessPreparationService ?? new internal_exports.WitnessPreparationService(
      { noteComputationService, hashService, merkleService },
      { logger }
    );
    const keystoreManager = this.resolveKeystoreManager(config);
    const storageAdapter = this.resolveNoteStorageAdapter(config);
    const paymentRequestStorageAdapter = this.resolvePaymentRequestStorageAdapter(config);
    const noteManager = overrides.noteManager ?? new internal_exports.NoteManager({}, { logger, storageAdapter });
    const paymentRequestService = overrides.paymentRequestService ?? new internal_exports.PaymentRequestService(
      {
        ownerAddress: config.ownerAddress,
        cryptoService,
        hashService,
        noteComputationService,
        keystoreManager,
        storageAdapter: paymentRequestStorageAdapter ?? new internal_exports.PaymentRequestStorageAdapter(
          config.chainId,
          new internal_exports.InMemoryStorageService(),
          config.ownerAddress
        )
      },
      { logger }
    );
    if (storageAdapter) {
      await noteManager.loadFromStorage();
    }
    if (paymentRequestStorageAdapter) {
      await paymentRequestService.loadFromStorage();
    }
    const relayerInteractor = this.resolveRelayerInteractor(config, httpClient);
    const session = createEvmPoolSession(
      {
        ownerAddress: config.ownerAddress,
        chainId: config.chainId,
        cryptoService,
        witnessPreparationService,
        proofService,
        entrypointInteractor,
        noteManager,
        keystoreManager,
        keystoreInteractor,
        hashService,
        merkleService,
        poolVaultInteractor,
        aspClient,
        relayerInteractor,
        rpcInteractor,
        aspDataProvider,
        noteComputationService,
        noteDiscoveryService: overrides.noteDiscoveryService,
        paymentRequestService,
        swapQuoteProvider: overrides.swapQuoteProvider,
        swapAndDepositQuoteProvider: overrides.swapAndDepositQuoteProvider,
        swapExecutor: overrides.swapExecutor,
        // Order: deployment config pins RelaySwaps when set; otherwise the relayer's own
        // /details answer (withRelayerDetails). Never a hand-copied default.
        relaySwapsAddress: deployment.relaySwapsAddress && !isZeroAddress(deployment.relaySwapsAddress) ? deployment.relaySwapsAddress : overrides.relaySwapsAddress ?? deployment.relaySwapsAddress,
        yieldDeployment: overrides.yieldDeployment,
        yieldDeployments: overrides.yieldDeployments,
        destinationYieldDepositTargets: overrides.destinationYieldDepositTargets,
        relayerChainDetails: overrides.relayerChainDetails,
        swapDepositSourceChain,
        destinationChainId: config.destinationChainId,
        destinationEntrypointInteractor
      },
      { logger }
    );
    this.#config = void 0;
    return session;
  }
  withCryptoService(cryptoService) {
    this.#overrides.cryptoService = cryptoService;
    return this;
  }
  /**
   * Enables the Aave-yield namespace (`session.yield`) and makes the withdraw-and-swap session
   * quote this wrapper's shares on their underlying (RelaySwaps unwrap path).
   */
  withYieldDeployment(yieldDeployment) {
    this.#overrides.yieldDeployment = yieldDeployment;
    return this;
  }
  /** Enables one yield namespace per deployment (`session.yieldFor(...)`); see `PoolSessionConfig.yieldDeployments`. */
  withYieldDeployments(yieldDeployments) {
    this.#overrides.yieldDeployments = yieldDeployments;
    return this;
  }
  /** Use the destination session's yields (`destinationSession.yields`) for cross-chain share deposits and sizing. */
  withDestinationYieldDepositTargets(targets) {
    this.#overrides.destinationYieldDepositTargets = targets;
    return this;
  }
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
  withRelayerDetails(details) {
    this.#overrides.relayerChainDetails = [...this.#overrides.relayerChainDetails ?? [], details];
    const relaySwapsAddress = relaySwapsAddressFromDetails(details);
    if (relaySwapsAddress && !this.#overrides.relaySwapsAddress) {
      this.#overrides.relaySwapsAddress = relaySwapsAddress;
    }
    if (!this.#overrides.yieldDeployments && !this.#overrides.yieldDeployment) {
      const derived = yieldDeploymentsFromDetails(details);
      if (derived.length > 0) this.#overrides.yieldDeployments = derived;
    }
    return this;
  }
  withSwapQuoteProvider(swapQuoteProvider) {
    this.#overrides.swapQuoteProvider = swapQuoteProvider;
    return this;
  }
  withSwapAndDepositQuoteProvider(swapAndDepositQuoteProvider) {
    this.#overrides.swapAndDepositQuoteProvider = swapAndDepositQuoteProvider;
    return this;
  }
  /**
   * Sets the swap executor the same-chain swap-and-deposit and reshield sessions compose their
   * executor transactions through, in place of `LIFI_SWAP_EXECUTORS[chainId]` (which lists only the chains LiFi's Executor is
   * deployed on). It must answer `erc20Proxy()` like LiFi's Executor, and both addresses must be
   * on the RelaySwaps router allowlist.
   */
  withSwapExecutor(swapExecutor) {
    this.#overrides.swapExecutor = swapExecutor;
    return this;
  }
  withHashService(hashService) {
    this.#overrides.hashService = hashService;
    return this;
  }
  withMerkleService(merkleService) {
    this.#overrides.merkleService = merkleService;
    return this;
  }
  withHttpClient(httpClient) {
    this.#overrides.httpClient = httpClient;
    return this;
  }
  withRpcInteractor(rpcInteractor) {
    this.#overrides.rpcInteractor = rpcInteractor;
    return this;
  }
  withEntrypointInteractor(entrypointInteractor) {
    const self = this;
    self.#overrides.entrypointInteractor = entrypointInteractor;
    return self;
  }
  /**
   * Overrides the destination-chain Entrypoint interactor used by
   * `PoolSessionReshieldCrosschain`. Requires `destinationChainId` in
   * config; conflicts with `destinationDeployment` (runtime-checked —
   * unlike the primary chain's `.with*Interactor()` overrides, this one
   * does not use the compile-time `this`-parameter conflict brand).
   */
  withDestinationEntrypointInteractor(destinationEntrypointInteractor) {
    this.#overrides.destinationEntrypointInteractor = destinationEntrypointInteractor;
    return this;
  }
  withKeystoreInteractor(keystoreInteractor) {
    const self = this;
    self.#overrides.keystoreInteractor = keystoreInteractor;
    return self;
  }
  withVaultInteractor(vaultInteractor) {
    const self = this;
    self.#overrides.vaultInteractor = vaultInteractor;
    return self;
  }
  withAspRegistryInteractor(aspRegistryInteractor) {
    const self = this;
    self.#overrides.aspRegistryInteractor = aspRegistryInteractor;
    return self;
  }
  withAspDataProvider(aspDataProvider) {
    const self = this;
    self.#overrides.aspDataProvider = aspDataProvider;
    return self;
  }
  withAspClient(aspClient) {
    const self = this;
    self.#overrides.aspClient = aspClient;
    return self;
  }
  withRelayerInteractor(relayerInteractor) {
    const self = this;
    self.#overrides.relayerInteractor = relayerInteractor;
    return self;
  }
  withCircuitArtifacts(circuitArtifacts) {
    const self = this;
    self.#overrides.circuitArtifacts = circuitArtifacts;
    return self;
  }
  withCircuitCacheStore(cacheStore) {
    this.#overrides.circuitCacheStore = cacheStore;
    return this;
  }
  withGroth16Prover(groth16Prover) {
    this.#overrides.groth16Prover = groth16Prover;
    return this;
  }
  withProofService(proofService) {
    this.#overrides.proofService = proofService;
    return this;
  }
  withWitnessPreparationService(witnessPreparationService) {
    this.#overrides.witnessPreparationService = witnessPreparationService;
    return this;
  }
  withNoteComputationService(noteComputationService) {
    this.#overrides.noteComputationService = noteComputationService;
    return this;
  }
  withNoteManager(noteManager) {
    this.#overrides.noteManager = noteManager;
    return this;
  }
  withKeystoreManager(keystoreManager) {
    const self = this;
    self.#overrides.keystoreManager = keystoreManager;
    return self;
  }
  withStorageService(storageService) {
    const self = this;
    self.#overrides.storageService = storageService;
    return self;
  }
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
  withEncryptedStorage(config) {
    const self = this;
    self.#overrides.storageService = new internal_exports.EncryptedStorageService(config);
    return self;
  }
  withWalletInteractor(walletInteractor) {
    const self = this;
    self.#overrides.walletInteractor = walletInteractor;
    return self;
  }
  withNoteStorageAdapter(noteStorageAdapter) {
    const self = this;
    self.#overrides.noteStorageAdapter = noteStorageAdapter;
    return self;
  }
  withPaymentRequestStorageAdapter(paymentRequestStorageAdapter) {
    const self = this;
    self.#overrides.paymentRequestStorageAdapter = paymentRequestStorageAdapter;
    return self;
  }
  withNoteDiscoveryService(noteDiscoveryService) {
    this.#overrides.noteDiscoveryService = noteDiscoveryService;
    return this;
  }
  withPaymentRequestService(paymentRequestService) {
    this.#overrides.paymentRequestService = paymentRequestService;
    return this;
  }
  assertNoConflictingOverrides(config) {
    const overrides = this.#overrides;
    const interactorOverridden = overrides.entrypointInteractor !== void 0 || overrides.keystoreInteractor !== void 0 || overrides.vaultInteractor !== void 0 || overrides.aspRegistryInteractor !== void 0;
    const conflicts = [
      [
        config.protocolKeys !== void 0 && overrides.keystoreManager !== void 0,
        "`protocolKeys` and a `KeystoreManager` override"
      ],
      [
        config.relayers !== void 0 && overrides.relayerInteractor !== void 0,
        "`relayers` and a `RelayerInteractor` override"
      ],
      [
        config.circuitArtifactsDir !== void 0 && overrides.circuitArtifacts !== void 0,
        "`circuitArtifactsDir` and a `CircuitArtifacts` override"
      ],
      [
        config.circuitGatewayUrls !== void 0 && overrides.circuitArtifacts !== void 0,
        "`circuitGatewayUrls` and a `CircuitArtifacts` override"
      ],
      [
        overrides.circuitCacheStore !== void 0 && (overrides.circuitArtifacts !== void 0 || config.circuitArtifactsDir !== void 0),
        "a `CircuitCacheStore` override and a local circuit path (cache store applies only to the IPFS circuit path)"
      ],
      [
        (config.aspUrl !== void 0 || config.ipfsGatewayUrl !== void 0) && overrides.aspDataProvider !== void 0,
        "`aspUrl`/`ipfsGatewayUrl` and an `AspDataProvider` override"
      ],
      [
        config.aspPublicKey !== void 0 && overrides.aspClient !== void 0,
        "`aspPublicKey` and an `AspClient` override"
      ],
      [
        config.deployment !== void 0 && interactorOverridden,
        "`deployment` and a contract-interactor override (`.with*Interactor()`)"
      ],
      [
        config.persistentStorage !== void 0 && overrides.storageService !== void 0,
        "`persistentStorage` and a `StorageService` override"
      ],
      [
        config.persistentStorage !== void 0 && overrides.noteStorageAdapter !== void 0,
        "`persistentStorage` and a `NoteStorageAdapter` override"
      ],
      [
        overrides.storageService !== void 0 && overrides.noteStorageAdapter !== void 0,
        "a `StorageService` override and a `NoteStorageAdapter` override"
      ],
      [
        config.persistentStorage !== void 0 && overrides.paymentRequestStorageAdapter !== void 0,
        "`persistentStorage` and a `PaymentRequestStorageAdapter` override"
      ],
      [
        overrides.storageService !== void 0 && overrides.paymentRequestStorageAdapter !== void 0,
        "a `StorageService` override and a `PaymentRequestStorageAdapter` override"
      ],
      [
        overrides.paymentRequestService !== void 0 && overrides.paymentRequestStorageAdapter !== void 0,
        "a `PaymentRequestService` override and a `PaymentRequestStorageAdapter` override (the service owns its own adapter)"
      ],
      [
        config.walletInteractor !== void 0 && overrides.walletInteractor !== void 0,
        "a `WalletInteractor` overrides `walletInteractor`"
      ],
      [
        config.destinationDeployment !== void 0 && overrides.destinationEntrypointInteractor !== void 0,
        "`destinationDeployment` and a `.withDestinationEntrypointInteractor()` override (rely on DEPLOYMENTS[destinationChainId] when overriding the interactor directly)"
      ],
      [
        overrides.destinationEntrypointInteractor !== void 0 && config.destinationChainId === void 0,
        "a `.withDestinationEntrypointInteractor()` override without `destinationChainId` set in config"
      ]
    ];
    for (const [triggered, fields] of conflicts) {
      if (triggered) {
        throw new internal_exports.InvalidBuilderConfig(
          `Supply either ${fields}, not both \u2014 remove one to avoid ambiguity`
        );
      }
    }
  }
  resolveDeployment(config) {
    if (config.deployment) {
      return config.deployment;
    }
    const preset = DEPLOYMENTS[config.chainId];
    if (!preset) {
      throw new internal_exports.UnsupportedChainId(config.chainId);
    }
    return preset;
  }
  /** Mirrors {@link resolveDeployment} for `destinationChainId`. Only called when `destinationChainId` is set. */
  resolveDestinationDeployment(config) {
    if (config.destinationDeployment) {
      return config.destinationDeployment;
    }
    const preset = DEPLOYMENTS[config.destinationChainId];
    if (!preset) {
      throw new internal_exports.UnsupportedChainId(config.destinationChainId);
    }
    return preset;
  }
  resolveAspDataProvider(config, deps) {
    if (this.#overrides.aspDataProvider) {
      return this.#overrides.aspDataProvider;
    }
    if (config.ipfsGatewayUrl !== void 0) {
      return new internal_exports.IpfsASPDataProvider(
        {
          ipfsGatewayUrl: config.ipfsGatewayUrl,
          aspRegistryInteractor: deps.aspRegistryInteractor,
          httpClient: deps.httpClient
        },
        { logger: deps.logger }
      );
    }
    if (config.aspUrl === void 0) {
      throw new internal_exports.InvalidBuilderConfig(
        "aspUrl or ipfsGatewayUrl is required unless an AspDataProvider override is supplied"
      );
    }
    return new internal_exports.HttpASPDataProvider(
      {
        aspUrl: config.aspUrl,
        chainId: config.chainId,
        entrypointAddress: deps.entrypointAddress,
        httpClient: deps.httpClient
      },
      { logger: deps.logger }
    );
  }
  resolveCircuitArtifacts(config, deps) {
    if (this.#overrides.circuitArtifacts) {
      return this.#overrides.circuitArtifacts;
    }
    if (config.circuitArtifactsDir !== void 0) {
      return new internal_exports.LocalCircuitArtifacts({ baseDir: config.circuitArtifactsDir });
    }
    if (config.circuitManifest === void 0) {
      throw new internal_exports.InvalidBuilderConfig(
        "circuitManifest must be supplied explicitly. Pass `circuitArtifactsDir` (LocalCircuitArtifacts), an explicit `circuitManifest` with pinned CIDs (import DEFAULT_CIRCUIT_MANIFEST if you want the SDK-shipped one \u2014 but be aware that locks proof correctness to the SDK package version), or a `.withCircuitArtifacts()` override."
      );
    }
    const circuitManifest = config.circuitManifest;
    if (!manifestHasPinnedCIDs(circuitManifest)) {
      throw new internal_exports.InvalidBuilderConfig(
        "circuitManifest has no pinned CIDs (all entries are empty). Supply real pinned CIDs or use `circuitArtifactsDir` for local artifacts."
      );
    }
    const ipfsGatewayUrls = this.resolveCircuitGatewayUrls(config);
    return new internal_exports.IpfsCircuitArtifacts(
      {
        ipfsGatewayUrls,
        circuitManifest,
        httpClient: deps.httpClient
      },
      {
        cacheStore: this.#overrides.circuitCacheStore,
        logger: deps.logger
      }
    );
  }
  resolveCircuitGatewayUrls(config) {
    return config.circuitGatewayUrls ?? [...internal_exports.DEFAULT_IPFS_GATEWAY_URLS];
  }
  resolveKeystoreManager(config) {
    if (this.#overrides.keystoreManager) {
      return this.#overrides.keystoreManager;
    }
    if (config.protocolKeys === void 0) {
      throw new internal_exports.InvalidBuilderConfig(
        "protocolKeys is required unless a KeystoreManager override is supplied"
      );
    }
    return new internal_exports.KeystoreManager(config.protocolKeys);
  }
  resolveRelayerInteractor(config, httpClient) {
    if (this.#overrides.relayerInteractor) {
      return this.#overrides.relayerInteractor;
    }
    if (config.relayers === void 0 || config.relayers.length === 0) {
      throw new internal_exports.InvalidBuilderConfig(
        "At least one relayer is required unless a RelayerInteractor override is supplied"
      );
    }
    return new RelayerInteractor(
      { relayers: config.relayers, httpClient, addressSchema: internal_exports.AddressSchema },
      { logger: config.logger }
    );
  }
  resolveNoteStorageAdapter(config) {
    if (this.#overrides.noteStorageAdapter) {
      return this.#overrides.noteStorageAdapter;
    }
    const storage = this.resolveSharedStorageService(config);
    if (!storage) return void 0;
    return new internal_exports.NoteStorageAdapter(config.chainId, storage, config.ownerAddress);
  }
  resolvePaymentRequestStorageAdapter(config) {
    if (this.#overrides.paymentRequestStorageAdapter) {
      return this.#overrides.paymentRequestStorageAdapter;
    }
    const storage = this.resolveSharedStorageService(config);
    if (!storage) return void 0;
    return new internal_exports.PaymentRequestStorageAdapter(config.chainId, storage, config.ownerAddress);
  }
  /**
   * Returns a single `IStorageService` instance shared by every adapter in
   * this builder. Critical for file-backed persistence: two adapters
   * pointing at the same JSON file via independent `FileStorageService`
   * instances would race on the shared `.tmp` rename (lost updates, or
   * `ENOENT` poisoning one instance's write queue for the rest of the
   * process — sub-866 second half).
   */
  resolveSharedStorageService(config) {
    if (this.#overrides.storageService) return this.#overrides.storageService;
    if (this.#sharedStorageService) return this.#sharedStorageService;
    const built = this.buildStorageService(config.persistentStorage);
    this.#sharedStorageService = built;
    return built;
  }
  buildStorageService(cfg) {
    switch (cfg?.type) {
      case "file":
        return new internal_exports.FileStorageService({
          dirPath: cfg.dirPath,
          filename: cfg.filename ?? "privacy-pool-notes"
        });
      case "local":
        return new internal_exports.LocalStorageService({ prefix: cfg.prefix });
      case "memory":
        return new internal_exports.InMemoryStorageService();
    }
  }
  resolveWalletInteractor(config) {
    if (this.#overrides.walletInteractor) {
      return this.#overrides.walletInteractor;
    }
    if (!config.walletInteractor) return void 0;
    return this.buildWalletInteractor(config.walletInteractor, config.chainId);
  }
  /**
   * Builds a wallet interactor bound to `expectedChainId`.
   *
   * The binding is what makes the chain check hold for the session's whole life:
   * `assertWalletMatchesAccountAndChain` runs once, at build, while the user's wallet can
   * switch networks at any point afterwards, and a prepared transaction names an address
   * and never a chain.
   */
  buildWalletInteractor(cfg, expectedChainId) {
    switch (cfg.type) {
      case "EIP1193":
        return new EIP1193WalletInteractor({ provider: cfg.provider, expectedChainId });
      case "viem":
        return new ViemWalletInteractor({
          walletClient: cfg.walletClient,
          expectedChainId
        });
    }
  }
  /**
   * Verifies the wallet's active account + chain match the session config
   * before any state-changing write goes out.
   *
   * @throws {InvalidBuilderConfig} On account or chain mismatch.
   */
  async assertWalletMatchesSession(walletInteractor, config) {
    await this.assertWalletMatchesAccountAndChain(
      walletInteractor,
      config.ownerAddress,
      config.chainId
    );
  }
  /**
   * Verifies a wallet's active account and chain match the expected pair — used for
   * both the pool-chain wallet and the cross-chain swap-deposit source wallet.
   *
   * @throws {InvalidBuilderConfig} On account or chain mismatch.
   */
  async assertWalletMatchesAccountAndChain(walletInteractor, ownerAddress, expectedChainId) {
    const accounts = await walletInteractor.getAccounts();
    const activeAccount = accounts[0];
    if (!activeAccount) {
      throw new internal_exports.InvalidBuilderConfig("Wallet returned no accounts");
    }
    if (activeAccount.toLowerCase() !== ownerAddress.toLowerCase()) {
      throw new internal_exports.InvalidBuilderConfig(
        `Wallet account ${activeAccount} does not match session ownerAddress ${ownerAddress}`
      );
    }
    const walletChainId = await walletInteractor.getChainId();
    if (walletChainId !== expectedChainId) {
      throw new internal_exports.InvalidBuilderConfig(
        `Wallet chain ${walletChainId} does not match expected chainId ${expectedChainId}`
      );
    }
  }
};
var EvmYieldRouterCodec = class {
  nativeMode;
  allowanceOf;
  constructor(config = {}) {
    this.nativeMode = config.nativeMode ?? false;
    this.allowanceOf = config.allowanceOf;
  }
  /**
   * @inheritdoc IYieldRouterCodec.encodeDepositExactShares
   * @throws {UnexpectedDepositCalldata} When `depositTx.data` is not `Entrypoint.deposit`.
   */
  async encodeDepositExactShares(depositTx, args) {
    let decoded;
    try {
      decoded = viem.decodeFunctionData({ abi: ENTRYPOINT_DEPOSIT_ABI, data: depositTx.data });
    } catch (error) {
      throw new internal_exports.UnexpectedDepositCalldata(
        `could not decode as Entrypoint.deposit: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (decoded.functionName !== "deposit" || !decoded.args) {
      throw new internal_exports.UnexpectedDepositCalldata(
        `expected Entrypoint.deposit, decoded ${String(decoded.functionName)}`
      );
    }
    const [proof, noteData, aspCiphertext] = decoded.args;
    return {
      to: args.deployment.router,
      data: this.nativeMode ? viem.encodeFunctionData({
        abi: PP_ROUTER_DEPOSIT_NATIVE_ABI,
        functionName: "depositExactSharesNative",
        args: [proof, noteData, aspCiphertext]
      }) : viem.encodeFunctionData({
        abi: PP_ROUTER_DEPOSIT_ABI,
        functionName: "depositExactShares",
        args: [proof, noteData, aspCiphertext, args.maxUnderlyingIn]
      }),
      value: this.nativeMode ? (0, internal_exports.bigintToHex)(args.maxUnderlyingIn) : "0x0"
    };
  }
  /** @inheritdoc IYieldRouterCodec.planDepositFunding */
  async planDepositFunding(args) {
    if (this.nativeMode || args.fundingSource === "executor") return [];
    const router = args.deployment.router;
    const currentAllowance = this.allowanceOf ? await this.allowanceOf(router) : 0n;
    return (0, internal_exports.planApprovals)(currentAllowance, args.maxUnderlyingIn, (amount) => ({
      to: args.deployment.underlying,
      data: viem.encodeFunctionData({
        abi: ERC20_APPROVE_ABI,
        functionName: "approve",
        args: [router, amount]
      }),
      value: "0x0"
    }));
  }
  /**
   * @inheritdoc IYieldRouterCodec.encodeWithdrawToUnderlying
   * @throws {UnexpectedWithdrawCalldata} When `transactTx.data` is not `PoolVault.transact`.
   */
  async encodeWithdrawToUnderlying(transactTx, args) {
    let decoded;
    try {
      decoded = viem.decodeFunctionData({ abi: POOL_VAULT_TRANSACT_ABI, data: transactTx.data });
    } catch (error) {
      throw new internal_exports.UnexpectedWithdrawCalldata(
        `could not decode as PoolVault.transact: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (decoded.functionName !== "transact" || !decoded.args) {
      throw new internal_exports.UnexpectedWithdrawCalldata(
        `expected PoolVault.transact, decoded ${String(decoded.functionName)}`
      );
    }
    const [proof, transactParams, noteData] = decoded.args;
    return {
      to: args.deployment.router,
      data: viem.encodeFunctionData({
        abi: PP_ROUTER_WITHDRAW_ABI,
        functionName: "withdrawToUnderlying",
        args: [proof, transactParams, noteData, args.minUnderlyingOut]
      }),
      value: `0x${args.nativeGas.toString(16)}`
    };
  }
};

// src/services/poolSessions/EvmYieldSessions.ts
function toYieldDeploymentConfig(deployment) {
  return {
    router: deployment.ppRouter,
    shareToken: deployment.ppUSDC,
    shareDecimals: deployment.ppUSDCDecimals,
    underlying: deployment.underlying,
    underlyingDecimals: deployment.underlyingDecimals,
    underlyingSymbol: deployment.underlyingSymbol
  };
}
var EvmPoolSessionYieldDeposit = class extends internal_exports.PoolSessionYieldDeposit {
  constructor(config, deps) {
    super(
      {
        deployment: toYieldDeploymentConfig(config.deployment),
        deposit: config.deposit,
        router: config.router,
        yieldToken: config.yieldToken,
        codec: new EvmYieldRouterCodec({
          nativeMode: config.deployment.nativeMode,
          allowanceOf: config.allowanceOf
        })
      },
      deps
    );
  }
};
var EvmPoolSessionYieldWithdraw = class extends internal_exports.PoolSessionYieldWithdraw {
  constructor(config, deps) {
    super(
      {
        deployment: toYieldDeploymentConfig(config.deployment),
        orchestrator: config.orchestrator,
        router: config.router,
        codec: new EvmYieldRouterCodec({ nativeMode: config.deployment.nativeMode }),
        payoutRoutingCodec: new EvmPayoutRoutingCodec(),
        addressEqualityComparator: new EvmAddressEqualityComparator(),
        emptyAddress: internal_exports.EMPTY_ADDRESS
      },
      deps
    );
  }
};
var EvmPoolSessionYieldEarned = class extends internal_exports.PoolSessionYieldEarned {
  constructor(config, deps) {
    super({ ...config, deployment: toYieldDeploymentConfig(config.deployment) }, deps);
  }
};

// src/services/poolSessions/EvmAddressEqualityComparator.ts
var EvmAddressEqualityComparator = class {
  /** @inheritdoc IAddressEqualityComparator.equals */
  equals(a, b) {
    return a.toLowerCase() === b.toLowerCase();
  }
};

// src/services/poolSessions/EvmAddressFieldConverter.ts
var EvmAddressFieldConverter = class {
  /** @inheritdoc IAddressFieldConverter.toField */
  toField(address) {
    return address;
  }
  /** @inheritdoc IAddressFieldConverter.toTokenIdField */
  toTokenIdField(tokenId) {
    return tokenId;
  }
};
var EvmContextHashService = class {
  /** @inheritdoc IContextHashService.computeDepositContext */
  computeDepositContext(noteData) {
    const encoded = viem.encodeAbiParameters(
      [
        {
          type: "tuple",
          components: [
            { name: "hint", type: "bytes32" },
            { name: "data", type: "bytes" }
          ]
        }
      ],
      [{ hint: noteData.hint, data: noteData.data }]
    );
    return viem.keccak256(encoded);
  }
  /** @inheritdoc IContextHashService.computeTransactContext */
  computeTransactContext(transactParams, noteData) {
    const encoded = viem.encodeAbiParameters(
      [
        {
          type: "tuple",
          components: [
            { name: "processor", type: "address" },
            { name: "data", type: "bytes" }
          ]
        },
        {
          type: "tuple[]",
          components: [
            { name: "hint", type: "bytes32" },
            { name: "data", type: "bytes" }
          ]
        }
      ],
      [{ processor: transactParams.processor, data: transactParams.data }, noteData]
    );
    return viem.keccak256(encoded);
  }
};
var EvmPayoutRoutingCodec = class {
  /** @inheritdoc IPayoutRoutingCodec.encode */
  encode(routing) {
    return viem.encodeAbiParameters(PAYOUT_ROUTING_ABI, [
      {
        recipient: routing.recipient,
        feeRecipient: routing.feeRecipient,
        feeAmount: routing.feeAmount,
        nativeGas: routing.nativeGas
      }
    ]);
  }
  /** @inheritdoc IPayoutRoutingCodec.decode */
  decode(data) {
    const [tuple] = viem.decodeAbiParameters(PAYOUT_ROUTING_ABI, data);
    return tuple;
  }
  /** @inheritdoc IPayoutRoutingCodec.decodeArray */
  decodeArray(data) {
    const [routings] = viem.decodeAbiParameters(PAYOUT_ROUTING_ARRAY_ABI, data);
    return routings;
  }
};

// src/services/poolSessions/EvmPreparedTxVerifier.ts
function operationAbi(operation) {
  switch (operation) {
    case "deposit":
      return { abi: ENTRYPOINT_DEPOSIT_ABI, functionName: "deposit" };
    case "approve":
      return { abi: ERC20_APPROVE_ABI, functionName: "approve" };
    case "ragequit":
      return { abi: POOL_VAULT_RAGEQUIT_ABI, functionName: "ragequit" };
    case "transact":
      return { abi: POOL_VAULT_TRANSACT_ABI, functionName: "transact" };
    case "relayBatch":
      return { abi: PP_RELAY_BATCH_ABI, functionName: "relayBatch" };
    case "setAuthPolicy":
      return { abi: internal_exports.KEYSTORE_WRITE_ABI, functionName: "setAuthPolicy" };
    case "setViewingKey":
      return { abi: internal_exports.KEYSTORE_WRITE_ABI, functionName: "setViewingKey" };
    case "updateAuthPolicy":
      return { abi: internal_exports.KEYSTORE_WRITE_ABI, functionName: "updateAuthPolicy" };
  }
}
function assertSelfSubmitRelayBatch(tx, args) {
  if (BigInt(tx.value) !== 0n) {
    throw new internal_exports.UnexpectedTransactionTarget(
      `self-submit batch carries value ${tx.value}, expected 0`
    );
  }
  const transactParams = args[1];
  if (!transactParams || transactParams.length === 0) {
    throw new internal_exports.UnexpectedTransactionTarget("relayBatch calldata carries no transactParams");
  }
  for (const params of transactParams) {
    if (params.processor.toLowerCase() !== tx.to.toLowerCase()) {
      throw new internal_exports.UnexpectedTransactionTarget(
        `relayBatch item routes to processor ${params.processor}, but the transaction targets ${tx.to}`
      );
    }
  }
}
var EvmPreparedTxVerifier = class {
  /** @inheritdoc IPreparedTxVerifier.assertMatches */
  assertMatches(tx, expected) {
    const { abi, functionName } = operationAbi(expected.operation);
    const decoded = assertPreparedTxMatches(tx, { to: expected.to, abi, functionName });
    if (expected.operation === "relayBatch") {
      assertSelfSubmitRelayBatch(tx, decoded.args);
    }
    return { operation: expected.operation, args: decoded.args };
  }
};
var EvmRelayBatchCodec = class {
  /** @inheritdoc IRelayBatchCodec.encodeRelayBatch */
  async encodeRelayBatch(relayAddress, items) {
    const proofArgs = items.map((item) => ({
      pA: item.proof.pA,
      pB: item.proof.pB,
      pC: item.proof.pC,
      pubSignals: item.pubSignals
    }));
    const transactParamsArgs = items.map((item) => ({
      processor: item.transactParams.processor,
      data: item.transactParams.data
    }));
    const noteDataArgs = items.map((item) => item.noteData);
    return {
      to: relayAddress,
      data: viem.encodeFunctionData({
        abi: PP_RELAY_BATCH_ABI,
        functionName: "relayBatch",
        args: [proofArgs, transactParamsArgs, noteDataArgs]
      }),
      value: "0x0"
    };
  }
};
function assertPayoutRoutingMatchesQuote(data, expectedRecipient, expectedFeeAmount, expectedNativeGas) {
  let decoded;
  try {
    const [tuple] = viem.decodeAbiParameters(PAYOUT_ROUTING_ABI, data);
    decoded = tuple;
  } catch (error) {
    throw new internal_exports.InvalidTransactParams(
      `Failed to decode relayer feeCommitment.data: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  (0, internal_exports.assertDecodedPayoutRoutingMatchesQuote)(
    decoded,
    expectedRecipient,
    expectedFeeAmount,
    expectedNativeGas
  );
}

// src/services/poolSessions/EvmPoolSession.ts
var EvmPoolSession = class extends internal_exports.PoolSession {
  /**
   * The Aave-yield (ppUSDC) sessions and interactors — present only when a `yieldDeployment` was
   * supplied in the config. Undefined otherwise.
   */
  get yield() {
    return this.chainExtensions?.yield;
  }
  /**
   * Every yield namespace this session serves, in configuration order (`yieldDeployment` first,
   * then `yieldDeployments`). Empty when yield is not configured; `yield` is `yields[0]`.
   */
  get yields() {
    return this.chainExtensions?.yields ?? [];
  }
  /**
   * The yield namespace serving `tokenAddress`, matched (case-insensitively) against each
   * deployment's share token (`ppUSDC`) or its underlying. Undefined when none serves it.
   */
  yieldFor(tokenAddress) {
    const key = tokenAddress.toLowerCase();
    return this.yields.find(
      (y) => y.deployment.ppUSDC.toLowerCase() === key || y.deployment.underlying.toLowerCase() === key
    );
  }
};

// src/services/poolSessions/EvmPoolSessionFactory.ts
function createEvmPoolSession(config, deps) {
  const logger = deps?.logger;
  const paymentRequestService = config.paymentRequestService ?? new internal_exports.PaymentRequestService(
    {
      ownerAddress: config.ownerAddress,
      cryptoService: config.cryptoService,
      hashService: config.hashService,
      noteComputationService: config.noteComputationService,
      keystoreManager: config.keystoreManager,
      storageAdapter: new internal_exports.PaymentRequestStorageAdapter(
        config.chainId,
        new internal_exports.InMemoryStorageService(),
        config.ownerAddress
      )
    },
    { logger }
  );
  const evmRpcInteractor = config.rpcInteractor;
  const swapChainAdapter = config.swapChainAdapter ?? new EvmSwapChainAdapter({ rpcInteractor: evmRpcInteractor });
  const addressFieldConverter = config.addressFieldConverter ?? new EvmAddressFieldConverter();
  const noteDiscoveryService = config.noteDiscoveryService ?? new EvmNoteDiscoveryService(
    {
      cryptoService: config.cryptoService,
      hashService: config.hashService,
      noteComputationService: config.noteComputationService,
      addressFieldConverter
    },
    { logger }
  );
  return internal_exports.PoolSessionFactory.create(
    {
      ...config,
      preparedTxVerifier: config.preparedTxVerifier ?? new EvmPreparedTxVerifier(),
      payoutRoutingCodec: config.payoutRoutingCodec ?? new EvmPayoutRoutingCodec(),
      addressFieldConverter,
      addressEqualityComparator: config.addressEqualityComparator ?? new EvmAddressEqualityComparator(),
      contextHashService: config.contextHashService ?? new EvmContextHashService(),
      relayBatchCodec: config.relayBatchCodec ?? new EvmRelayBatchCodec(),
      addressSchema: config.addressSchema ?? internal_exports.AddressSchema,
      emptyAddress: config.emptyAddress ?? internal_exports.EMPTY_ADDRESS,
      nativeAssetAddress: config.nativeAssetAddress ?? internal_exports.NATIVE_ASSET_ADDRESS,
      swapChainAdapter,
      paymentRequestService,
      noteDiscoveryService,
      buildChainExtensions: (ctx) => {
        const extensions = {};
        const yieldDeployments = [
          ...config.yieldDeployment ? [config.yieldDeployment] : [],
          ...config.yieldDeployments ?? []
        ];
        const yieldTokens = /* @__PURE__ */ new Map();
        for (const yieldDeployment of yieldDeployments) {
          const shareKey = yieldDeployment.ppUSDC.toLowerCase();
          if (yieldTokens.has(shareKey)) {
            throw new internal_exports.DuplicateYieldDeployment(
              `yield deployment for share ${yieldDeployment.ppUSDC} configured twice on chain ${config.chainId}`
            );
          }
          yieldTokens.set(
            shareKey,
            new PPYieldTokenInteractor(
              { rpcInteractor: evmRpcInteractor, contractAddress: yieldDeployment.ppUSDC },
              { logger }
            )
          );
        }
        const yieldTokenFor = (d) => yieldTokens.get(d.ppUSDC.toLowerCase());
        const yieldWrappers = yieldDeployments.map((d) => ({
          shareToken: d.ppUSDC,
          underlying: d.underlying,
          zap: d.zap,
          previewRedeem: (shares) => yieldTokenFor(d).previewRedeem(shares)
        }));
        const yields = [];
        if (yieldDeployments.length > 0 && ctx.deposit && ctx.transactCore) {
          const deposit = ctx.deposit;
          const transactCore = ctx.transactCore;
          for (const yieldDeployment of yieldDeployments) {
            const router = new PPRouterInteractor(
              { rpcInteractor: evmRpcInteractor, contractAddress: yieldDeployment.ppRouter },
              { logger }
            );
            const token = yieldTokenFor(yieldDeployment);
            yields.push({
              chainId: config.chainId,
              deployment: yieldDeployment,
              deposit: new EvmPoolSessionYieldDeposit(
                {
                  deployment: yieldDeployment,
                  deposit,
                  router,
                  yieldToken: token,
                  allowanceOf: async (spender) => BigInt(
                    await config.entrypointInteractor.getAllowance(
                      yieldDeployment.underlying,
                      config.ownerAddress,
                      spender
                    )
                  )
                },
                { logger }
              ),
              withdraw: new EvmPoolSessionYieldWithdraw(
                { deployment: yieldDeployment, orchestrator: transactCore, router },
                { logger }
              ),
              earned: new EvmPoolSessionYieldEarned(
                {
                  deployment: yieldDeployment,
                  noteManager: config.noteManager,
                  keystoreManager: config.keystoreManager,
                  noteComputationService: config.noteComputationService,
                  yieldToken: token
                },
                { logger }
              ),
              token,
              router
            });
          }
          extensions.chainExtensions = {
            yield: yields[0],
            yields
          };
        }
        if (ctx.transactCore) {
          const adaptedYieldDepositTargets = yields.map(toYieldSwapDepositTarget);
          const evmAddressEqualityComparator = config.addressEqualityComparator ?? new EvmAddressEqualityComparator();
          extensions.reshield = new internal_exports.PoolSessionReshield(
            {
              chainId: config.chainId,
              core: ctx.transactCore,
              relayerInteractor: config.relayerInteractor,
              rpcInteractor: config.rpcInteractor,
              entrypointInteractor: config.entrypointInteractor,
              addressEqualityComparator: evmAddressEqualityComparator,
              emptyAddress: config.emptyAddress ?? internal_exports.EMPTY_ADDRESS,
              swapQuoteProvider: config.swapQuoteProvider,
              swapAndDepositQuoteProvider: config.swapAndDepositQuoteProvider,
              swapChainAdapter,
              yieldWrappers,
              yieldDepositTargets: adaptedYieldDepositTargets,
              relaySwapsAddress: config.relaySwapsAddress,
              swapExecutor: config.swapExecutor ?? LIFI_SWAP_EXECUTORS[config.chainId],
              nativeAssetAddress: config.nativeAssetAddress ?? internal_exports.NATIVE_ASSET_ADDRESS
            },
            { logger }
          );
          if (adaptedYieldDepositTargets.length > 0 || ctx.deposit) {
            extensions.reshieldTransfer = new internal_exports.PoolSessionReshieldTransfer(
              {
                reshieldDelegate: extensions.reshield,
                yieldDepositTargets: adaptedYieldDepositTargets,
                ...ctx.deposit ? { depositDelegate: ctx.deposit } : {},
                addressEqualityComparator: evmAddressEqualityComparator
              },
              { logger }
            );
          }
          if (config.destinationChainId !== void 0 && config.destinationEntrypointInteractor) {
            const adaptedDestinationYieldDepositTargets = (config.destinationYieldDepositTargets ?? []).map(toYieldSwapDepositTarget);
            extensions.reshieldCrosschain = new internal_exports.PoolSessionReshieldCrosschain(
              {
                chainId: config.chainId,
                destinationChainId: config.destinationChainId,
                destinationChainType: config.destinationChainType ?? "evm",
                core: ctx.transactCore,
                relayerInteractor: config.relayerInteractor,
                rpcInteractor: config.rpcInteractor,
                entrypointInteractor: config.entrypointInteractor,
                destinationEntrypointInteractor: config.destinationEntrypointInteractor,
                addressEqualityComparator: evmAddressEqualityComparator,
                emptyAddress: config.emptyAddress ?? internal_exports.EMPTY_ADDRESS,
                nativeAssetAddress: config.nativeAssetAddress ?? internal_exports.NATIVE_ASSET_ADDRESS,
                swapQuoteProvider: config.swapQuoteProvider,
                swapAndDepositQuoteProvider: config.swapAndDepositQuoteProvider,
                swapChainAdapter,
                yieldWrappers,
                destinationYieldDepositTargets: adaptedDestinationYieldDepositTargets,
                relayerChainDetails: config.relayerChainDetails
              },
              { logger }
            );
            if (adaptedDestinationYieldDepositTargets.length > 0) {
              extensions.reshieldTransferCrosschain = new internal_exports.PoolSessionReshieldTransferCrosschain(
                {
                  reshieldCrosschainDelegate: extensions.reshieldCrosschain,
                  destinationYieldDepositTargets: adaptedDestinationYieldDepositTargets,
                  addressEqualityComparator: evmAddressEqualityComparator
                },
                { logger }
              );
            }
          }
          if (yieldWrappers.length > 0) {
            extensions.withdrawAndSwap = new internal_exports.PoolSessionWithdrawAndSwap(
              {
                chainId: config.chainId,
                core: ctx.transactCore,
                relayerInteractor: config.relayerInteractor,
                rpcInteractor: config.rpcInteractor,
                entrypointInteractor: config.entrypointInteractor,
                addressEqualityComparator: config.addressEqualityComparator ?? new EvmAddressEqualityComparator(),
                emptyAddress: config.emptyAddress ?? internal_exports.EMPTY_ADDRESS,
                swapQuoteProvider: config.swapQuoteProvider,
                swapChainAdapter,
                yieldWrappers,
                relaySwapsAddress: config.relaySwapsAddress
              },
              { logger }
            );
          }
        }
        if (ctx.deposit && config.swapAndDepositQuoteProvider && config.poolVaultInteractor && config.relaySwapsAddress) {
          extensions.swapDeposit = new internal_exports.PoolSessionSwapDeposit(
            {
              ownerAddress: config.ownerAddress,
              chainId: config.chainId,
              depositDelegate: ctx.deposit,
              swapAndDepositQuoteProvider: config.swapAndDepositQuoteProvider,
              swapQuoteProvider: config.swapQuoteProvider,
              swapExecutor: config.swapExecutor ?? LIFI_SWAP_EXECUTORS[config.chainId],
              entrypointInteractor: config.entrypointInteractor,
              rpcInteractor: config.rpcInteractor,
              noteManager: config.noteManager,
              poolVaultInteractor: config.poolVaultInteractor,
              relaySwapsAddress: config.relaySwapsAddress,
              nativeAssetAddress: config.nativeAssetAddress ?? internal_exports.NATIVE_ASSET_ADDRESS,
              emptyAddress: config.emptyAddress ?? internal_exports.EMPTY_ADDRESS,
              addressEqualityComparator: config.addressEqualityComparator ?? new EvmAddressEqualityComparator(),
              addressSchema: config.addressSchema ?? internal_exports.AddressSchema,
              swapChainAdapter,
              yieldDepositTargets: yields.map(toYieldSwapDepositTarget),
              sourceChain: config.swapDepositSourceChain
            },
            { logger }
          );
        }
        return extensions;
      }
    },
    deps,
    EvmPoolSession
  );
}
var EvmEntrypointChainAdapter = class {
  rpcInteractor;
  contractAddress;
  walletInteractor;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
    this.walletInteractor = deps?.walletInteractor;
  }
  getAddress() {
    return this.contractAddress;
  }
  async getPoolVaultAddressRaw() {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: ENTRYPOINT_ABI,
        functionName: "poolVault"
      });
      const safeResult = internal_exports.AddressSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getASPRegistryAddressRaw() {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: ENTRYPOINT_ABI,
        functionName: "aspRegistry"
      });
      const safeResult = internal_exports.AddressSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getAssetConfigRaw(asset) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: ENTRYPOINT_ABI,
        functionName: "assets",
        args: [asset]
      });
      const safeResult = internal_exports.AssetConfigSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return {
        enabled: safeResult.data.enabled,
        vettingFeeBPS: (0, internal_exports.bigintToHex)(safeResult.data.vettingFeeBPS),
        minAmount: (0, internal_exports.bigintToHex)(safeResult.data.minAmount),
        maxRelayFee: (0, internal_exports.bigintToHex)(safeResult.data.maxRelayFee)
      };
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getAllowanceRaw(token, owner, spender) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: token,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [owner, spender]
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async encodeDeposit(proof, noteData, aspCiphertext, msgValue, _asset) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: ENTRYPOINT_DEPOSIT_ABI,
        functionName: "deposit",
        args: [
          {
            pA: proof.pA,
            pB: proof.pB,
            pC: proof.pC,
            pubSignals: proof.pubSignals
          },
          { hint: noteData.hint, data: noteData.data },
          aspCiphertext
        ]
      }),
      value: msgValue
    };
  }
  async encodeApprove(token, amount) {
    return {
      to: token,
      data: viem.encodeFunctionData({
        abi: ERC20_APPROVE_ABI,
        functionName: "approve",
        args: [this.contractAddress, BigInt(amount)]
      }),
      value: "0x0"
    };
  }
  /**
   * @throws {WalletNotAvailable} When walletInteractor is not configured.
   */
  async submit(tx) {
    if (!this.walletInteractor) {
      throw new internal_exports.WalletNotAvailable(
        "EntrypointInteractor requires a walletInteractor for write operations"
      );
    }
    return this.walletInteractor.sendTransaction(tx);
  }
};
function createEvmEntrypointInteractor(config, deps) {
  const adapter = new EvmEntrypointChainAdapter(config, deps);
  return new internal_exports.EntrypointInteractor({ adapter, addressSchema: internal_exports.AddressSchema });
}
var EvmPoolVaultChainAdapter = class {
  rpcInteractor;
  contractAddress;
  deploymentBlock;
  logger;
  walletInteractor;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
    this.deploymentBlock = config.deploymentBlock;
    this.logger = deps?.logger;
    this.walletInteractor = deps?.walletInteractor;
  }
  getAddress() {
    return this.contractAddress;
  }
  async getCommitmentValue(commitmentHash) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: POOL_VAULT_ABI,
        functionName: "commitments",
        args: [BigInt(commitmentHash)]
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getNullifierValue(nullifierHash) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: POOL_VAULT_ABI,
        functionName: "spentNullifiers",
        args: [BigInt(nullifierHash)]
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async isKnownRootRaw(root) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: POOL_VAULT_ABI,
        functionName: "isKnownRoot",
        args: [BigInt(root)]
      });
      const safeResult = internal_exports.BooleanSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getCurrentCursor() {
    return BigInt(await this.rpcInteractor.getBlockNumber());
  }
  /**
   * @inheritdoc IPoolVaultChainAdapter.resolveTokenId
   * EVM's `toTokenIdField` is the identity — `fieldValue` already numerically equals the real
   * address, just missing its fixed-width `0x`-prefixed 20-byte formatting.
   */
  async resolveTokenId(fieldValue) {
    return `0x${BigInt(fieldValue).toString(16).padStart(40, "0")}`;
  }
  /**
   * Fetches and decodes `LeavesInserted` events in `[fromCursor, toCursor]` into validated
   * `{startIndex, newLeaves}` deltas. Walks chain history in fixed block windows via
   * {@link IRPCInteractor.getLogsPaginated} to stay under common RPC providers' `eth_getLogs`
   * block-range / log-count caps.
   *
   * @throws {InvalidContractResult} When event log args fail validation.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async fetchLeafInsertions(fromCursor, toCursor) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: POOL_VAULT_LEAVES_INSERTED_ABI,
        fromBlock: fromCursor,
        toBlock: toCursor
      });
      const deltas = [];
      for (const log of logs) {
        if (log.eventName !== "LeavesInserted") continue;
        const validatedArgs = internal_exports.LeavesInsertedEventArgsSchema.safeParse(log.args);
        if (!validatedArgs.success) {
          throw new internal_exports.InvalidContractResult(validatedArgs.error.issues[0].message);
        }
        deltas.push({
          startIndex: validatedArgs.data._startIndex,
          newLeaves: validatedArgs.data._newLeaves.map((leaf) => (0, internal_exports.bigintToHex)(leaf))
        });
      }
      return deltas;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async fetchNoteEvents(fromBlock, toBlock) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: POOL_VAULT_NOTE_EVENT_ABI,
        fromBlock: fromBlock ? BigInt(fromBlock) : this.deploymentBlock,
        toBlock: toBlock ? BigInt(toBlock) : void 0
      });
      return this.parseNoteEventLogs(logs);
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async fetchTransactedEvents(fromBlock, toBlock) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: POOL_VAULT_TRANSACTED_EVENT_ABI,
        fromBlock: fromBlock ? BigInt(fromBlock) : this.deploymentBlock,
        toBlock: toBlock ? BigInt(toBlock) : void 0
      });
      return this.parseTransactedEventLogs(logs);
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async fetchDepositedEvents(fromBlock, toBlock) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: POOL_VAULT_DEPOSITED_EVENT_ABI,
        fromBlock: fromBlock ? BigInt(fromBlock) : this.deploymentBlock,
        toBlock: toBlock ? BigInt(toBlock) : void 0
      });
      return this.parseDepositedEventLogs(logs);
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async fetchRagequitEvents(fromBlock, toBlock) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: POOL_VAULT_RAGEQUIT_EVENT_ABI,
        fromBlock: fromBlock ? BigInt(fromBlock) : this.deploymentBlock,
        toBlock: toBlock ? BigInt(toBlock) : void 0
      });
      return this.parseRagequitEventLogs(logs);
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  extractSpentNullifiers(logs) {
    const nullifiers = [];
    for (const log of logs) {
      if (log.address.toLowerCase() !== this.contractAddress.toLowerCase()) continue;
      let decoded;
      try {
        decoded = viem.decodeEventLog({
          abi: POOL_VAULT_TRANSACTED_EVENT_ABI,
          data: log.data,
          topics: log.topics
        });
      } catch {
        continue;
      }
      if (decoded.eventName !== "Transacted") continue;
      const validated = internal_exports.TransactedEventArgsSchema.safeParse(decoded.args);
      if (!validated.success) {
        this.logger?.debug("Skipping malformed Transacted receipt log", {
          txHash: log.transactionHash
        });
        continue;
      }
      for (const nullifierHash of validated.data.nullifierHashes) {
        nullifiers.push((0, internal_exports.bigintToHex)(nullifierHash));
      }
    }
    return nullifiers;
  }
  async encodeRagequit(proof, _asset) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: POOL_VAULT_RAGEQUIT_ABI,
        functionName: "ragequit",
        args: [
          {
            pA: proof.pA,
            pB: proof.pB,
            pC: proof.pC,
            pubSignals: proof.pubSignals
          }
        ]
      }),
      value: "0x0"
    };
  }
  async encodeTransact(proof, transactPubSignals, transactParams, noteData, _asset) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: POOL_VAULT_TRANSACT_ABI,
        functionName: "transact",
        args: [
          { pA: proof.pA, pB: proof.pB, pC: proof.pC, pubSignals: transactPubSignals },
          { processor: transactParams.processor, data: transactParams.data },
          noteData
        ]
      }),
      value: "0x0"
    };
  }
  /**
   * @throws {WalletNotAvailable} When walletInteractor is not configured.
   */
  async submit(tx) {
    if (!this.walletInteractor) {
      throw new internal_exports.WalletNotAvailable(
        "PoolVaultInteractor requires a walletInteractor for write operations"
      );
    }
    return this.walletInteractor.sendTransaction(tx);
  }
  parseNoteEventLogs(logs) {
    const events = [];
    for (const log of logs) {
      if (log.eventName !== "Note") continue;
      const noteArgs = internal_exports.NoteDataSchema.safeParse(log.args);
      if (!noteArgs.success) {
        this.logger?.debug("Skipping malformed Note event", {
          txHash: log.transactionHash
        });
        continue;
      }
      try {
        const { ephemeralPubKey, encryptedPayload } = (0, internal_exports.decodeNoteData)(
          noteArgs.data.data
        );
        events.push({
          blockNumber: log.blockNumber,
          txHash: log.transactionHash,
          hint: noteArgs.data.hint,
          ephemeralPubKey,
          encryptedPayload
        });
      } catch {
        this.logger?.debug("Skipping Note with undecodable data", {
          txHash: log.transactionHash
        });
      }
    }
    return events;
  }
  parseTransactedEventLogs(logs) {
    const events = [];
    for (const log of logs) {
      if (log.eventName !== "Transacted") continue;
      const validated = internal_exports.TransactedEventArgsSchema.safeParse(log.args);
      if (!validated.success) {
        this.logger?.debug("Skipping malformed Transacted event", {
          txHash: log.transactionHash
        });
        continue;
      }
      events.push({
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
        outputCommitments: validated.data.outputCommitments.map((c) => (0, internal_exports.bigintToHex)(c)),
        nullifierHashes: validated.data.nullifierHashes.map((n) => (0, internal_exports.bigintToHex)(n)),
        asset: validated.data.asset,
        withdrawnValue: (0, internal_exports.bigintToHex)(validated.data.withdrawnValue),
        caller: validated.data.caller
      });
    }
    return events;
  }
  parseDepositedEventLogs(logs) {
    const events = [];
    for (const log of logs) {
      if (log.eventName !== "Deposited") continue;
      const validated = internal_exports.DepositedEventArgsSchema.safeParse(log.args);
      if (!validated.success) {
        this.logger?.debug("Skipping malformed Deposited event", {
          txHash: log.transactionHash
        });
        continue;
      }
      events.push({
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
        outputCommitment: (0, internal_exports.bigintToHex)(validated.data.outputCommitment),
        asset: validated.data.asset,
        depositedValue: (0, internal_exports.bigintToHex)(validated.data.depositedValue),
        caller: validated.data.caller
      });
    }
    return events;
  }
  parseRagequitEventLogs(logs) {
    const events = [];
    for (const log of logs) {
      if (log.eventName !== "Ragequit") continue;
      const validated = internal_exports.RagequitEventArgsSchema.safeParse(log.args);
      if (!validated.success) {
        this.logger?.debug("Skipping malformed Ragequit event", {
          txHash: log.transactionHash
        });
        continue;
      }
      events.push({
        blockNumber: log.blockNumber,
        txHash: log.transactionHash,
        ragequitter: validated.data.ragequitter,
        asset: validated.data.asset,
        commitment: (0, internal_exports.bigintToHex)(validated.data.commitment),
        nullifierHash: (0, internal_exports.bigintToHex)(validated.data.nullifierHash),
        label: (0, internal_exports.bigintToHex)(validated.data.label)
      });
    }
    return events;
  }
};
function createEvmPoolVaultInteractor(config, deps) {
  const adapter = new EvmPoolVaultChainAdapter(config, deps);
  return new internal_exports.PoolVaultInteractor(
    { adapter, deploymentBlock: config.deploymentBlock },
    { seed: deps?.seed }
  );
}
var EvmKeystoreChainAdapter = class {
  rpcInteractor;
  contractAddress;
  deploymentBlock;
  walletInteractor;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
    this.deploymentBlock = config.deploymentBlock;
    this.walletInteractor = deps?.walletInteractor;
  }
  getAddress() {
    return this.contractAddress;
  }
  async getNullifyingKeyHashRaw(account) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: KEYSTORE_ABI,
        functionName: "nullifyingKeys",
        args: [account]
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return (0, internal_exports.bigintToHex)(safeResult.data);
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getViewingKeyRaw(account) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: KEYSTORE_ABI,
        functionName: "viewingKeys",
        args: [account]
      });
      const safeResult = internal_exports.HexSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async isKnownRootRaw(root) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: KEYSTORE_ABI,
        functionName: "isKnownRoot",
        args: [BigInt(root)]
      });
      const safeResult = internal_exports.BooleanSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getCurrentCursor() {
    return BigInt(await this.rpcInteractor.getBlockNumber());
  }
  async fetchLeafDeltas(fromCursor, toCursor) {
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: KEYSTORE_EVENTS_ABI,
        fromBlock: fromCursor,
        toBlock: toCursor
      });
      const inserted = [];
      for (const log of logs) {
        if (log.eventName !== "LeafInserted") continue;
        const validatedArgs = internal_exports.KeystoreEventLogArgsSchema.safeParse(log.args);
        if (!validatedArgs.success) {
          throw new internal_exports.InvalidContractResult(validatedArgs.error.issues[0].message);
        }
        inserted.push({
          leafIndex: validatedArgs.data._leafIndex,
          newLeaf: (0, internal_exports.bigintToHex)(validatedArgs.data._newLeaf)
        });
      }
      const updated = [];
      for (const log of logs) {
        if (log.eventName !== "LeafUpdated") continue;
        const validatedArgs = internal_exports.KeystoreEventLogArgsSchema.safeParse(log.args);
        if (!validatedArgs.success) {
          throw new internal_exports.InvalidContractResult(validatedArgs.error.issues[0].message);
        }
        updated.push({
          leafIndex: validatedArgs.data._leafIndex,
          newLeaf: (0, internal_exports.bigintToHex)(validatedArgs.data._newLeaf)
        });
      }
      return { inserted, updated };
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async getCurrentAuthorizerDigestRaw(account) {
    const normalizedAccount = account.toLowerCase();
    try {
      const logs = await this.rpcInteractor.getLogsPaginated({
        address: this.contractAddress,
        events: KEYSTORE_AUTH_EVENTS_ABI,
        fromBlock: this.deploymentBlock
      });
      let latestDigest = null;
      for (const log of logs) {
        const validated = internal_exports.KeystoreAuthEventLogArgsSchema.safeParse(log.args);
        if (!validated.success) {
          throw new internal_exports.InvalidContractResult(validated.error.issues[0].message);
        }
        if (validated.data._account.toLowerCase() !== normalizedAccount) continue;
        latestDigest = (0, internal_exports.bigintToHex)(validated.data._authDigest);
      }
      return latestDigest;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  async encodeSetAuthPolicy(authDigest, nullifyingKeyHash) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: internal_exports.KEYSTORE_WRITE_ABI,
        functionName: "setAuthPolicy",
        args: [BigInt(authDigest), BigInt(nullifyingKeyHash)]
      }),
      value: "0x0"
    };
  }
  async encodeUpdateAuthPolicy(oldAuthDigest, newAuthDigest, siblingNodes) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: internal_exports.KEYSTORE_WRITE_ABI,
        functionName: "updateAuthPolicy",
        args: [
          BigInt(oldAuthDigest),
          BigInt(newAuthDigest),
          siblingNodes.map((s) => BigInt(s))
        ]
      }),
      value: "0x0"
    };
  }
  /**
   * @throws {InvalidHashArgument} When the viewing key is not a valid 32-byte X25519 public key.
   */
  async encodeSetViewingKey(viewingKey) {
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: internal_exports.KEYSTORE_WRITE_ABI,
        functionName: "setViewingKey",
        args: [viewingKey]
      }),
      value: "0x0"
    };
  }
  /**
   * @throws {WalletNotAvailable} When walletInteractor is not configured.
   */
  async submit(tx) {
    if (!this.walletInteractor) {
      throw new internal_exports.WalletNotAvailable(
        "KeystoreInteractor requires a walletInteractor for write operations"
      );
    }
    return this.walletInteractor.sendTransaction(tx);
  }
  /**
   * @throws {WalletNotAvailable} When walletInteractor is not configured.
   */
  async signTypedData(typedData) {
    if (!this.walletInteractor) {
      throw new internal_exports.WalletNotAvailable(
        "KeystoreInteractor requires a walletInteractor to sign typed data"
      );
    }
    return this.walletInteractor.signTypedData(typedData);
  }
  /**
   * @inheritdoc IKeystoreChainAdapter.buildRegistrationAuthorization
   *
   * The EIP-712 `SetAuthPolicy` payload `Keystore.setAuthPolicyWithSig` and
   * `PrivacyPoolRelay.registerAndRelay` verify, bound to this keystore and chain.
   */
  async buildRegistrationAuthorization(args) {
    return (0, internal_exports.buildSetAuthPolicyTypedData)({
      keystoreAddress: this.getAddress(),
      chainId: args.chainId,
      account: args.account,
      authDigest: args.authDigest,
      nullifyingKeyHash: args.nullifyingKeyHash,
      deadline: args.deadline
    });
  }
  /**
   * @inheritdoc IKeystoreChainAdapter.signRegistrationAuthorization
   * @throws {WalletNotAvailable} When walletInteractor is not configured.
   * @throws {InvalidAddressArgument} When handed a non-EIP-712 (Soroban) authorization.
   */
  async signRegistrationAuthorization(authorization) {
    if ("kind" in authorization) {
      throw new internal_exports.InvalidAddressArgument("an EVM keystore signs EIP-712 typed data, not a Soroban auth entry");
    }
    return this.signTypedData(authorization);
  }
};
function createEvmKeystoreInteractor(config, deps) {
  const adapter = new EvmKeystoreChainAdapter(config, deps);
  return new internal_exports.KeystoreInteractor(
    { adapter, deploymentBlock: config.deploymentBlock, addressSchema: internal_exports.AddressSchema },
    { seed: deps?.seed }
  );
}
var PPYieldTokenInteractor = class {
  rpcInteractor;
  contractAddress;
  logger;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
    this.logger = deps?.logger;
  }
  /** @inheritdoc IPPYieldTokenInteractor.getAddress */
  getAddress() {
    return this.contractAddress;
  }
  /**
   * @inheritdoc IPPYieldTokenInteractor.exchangeRate
   * @throws {InvalidContractResult} When the result is not a bigint.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async exchangeRate() {
    return this.readUint("exchangeRate", []);
  }
  /**
   * @inheritdoc IPPYieldTokenInteractor.previewDeposit
   * @throws {InvalidContractResult} When the result is not a bigint.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async previewDeposit(assets) {
    return this.readUint("previewDeposit", [assets]);
  }
  /**
   * @inheritdoc IPPYieldTokenInteractor.previewRedeem
   * @throws {InvalidContractResult} When the result is not a bigint.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async previewRedeem(shares) {
    return this.readUint("previewRedeem", [shares]);
  }
  /**
   * @inheritdoc IPPYieldTokenInteractor.encodeRedeem
   * @throws {InvalidYieldAddress} When `receiver` or `owner` is the zero address (a zero receiver
   *   would burn the redeemed aToken).
   */
  encodeRedeem(shares, receiver, owner) {
    if (BigInt(receiver) === 0n) {
      throw new internal_exports.InvalidYieldAddress(
        "redeem receiver is the zero address (would burn assets)"
      );
    }
    if (BigInt(owner) === 0n) {
      throw new internal_exports.InvalidYieldAddress("redeem owner is the zero address");
    }
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: PP_YIELD_TOKEN_REDEEM_ABI,
        functionName: "redeem",
        args: [shares, receiver, owner]
      }),
      value: "0x0"
    };
  }
  /**
   * Reads a single-uint256 view function and validates the result.
   *
   * @throws {InvalidContractResult} When the result is not a bigint.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async readUint(functionName, args) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: PP_YIELD_TOKEN_ABI,
        functionName,
        args
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) {
        throw error;
      }
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
};
var PPYieldTokenZapInteractor = class {
  contractAddress;
  logger;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.contractAddress = config.contractAddress;
    this.logger = deps?.logger;
  }
  /** @inheritdoc IPPYieldTokenZapInteractor.getAddress */
  getAddress() {
    return this.contractAddress;
  }
  /**
   * @inheritdoc IPPYieldTokenZapInteractor.encodeRedeemToUnderlying
   * @throws {InvalidYieldAddress} When `receiver` is the zero address (a zero receiver would burn the
   *   redeemed underlying).
   */
  encodeRedeemToUnderlying(shares, receiver) {
    if (BigInt(receiver) === 0n) {
      throw new internal_exports.InvalidYieldAddress(
        "redeemToUnderlying receiver is the zero address (would burn assets)"
      );
    }
    return {
      to: this.contractAddress,
      data: viem.encodeFunctionData({
        abi: PP_YIELD_TOKEN_ZAP_REDEEM_ABI,
        functionName: "redeemToUnderlying",
        args: [shares, receiver]
      }),
      value: "0x0"
    };
  }
};

// src/services/contractInteractors/PPRouterInteractor.ts
var PPRouterInteractor = class {
  rpcInteractor;
  contractAddress;
  logger;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config, deps) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
    this.logger = deps?.logger;
  }
  /** @inheritdoc IPPRouterInteractor.getAddress */
  getAddress() {
    return this.contractAddress;
  }
  /**
   * @inheritdoc IPPRouterInteractor.quote
   * @throws {InvalidContractResult} When the result is not a (uint256, uint256) tuple.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async quote(value) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: PP_ROUTER_ABI,
        functionName: "quote",
        args: [value]
      });
      if (!Array.isArray(result) || result.length < 2) {
        throw new internal_exports.InvalidContractResult("quote did not return a (uint256, uint256) tuple");
      }
      const underlyingNeeded = internal_exports.BigIntSchema.safeParse(result[0]);
      const total = internal_exports.BigIntSchema.safeParse(result[1]);
      if (!underlyingNeeded.success) {
        throw new internal_exports.InvalidContractResult(underlyingNeeded.error.issues[0].message);
      }
      if (!total.success) {
        throw new internal_exports.InvalidContractResult(total.error.issues[0].message);
      }
      return { underlyingNeeded: underlyingNeeded.data, total: total.data };
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) {
        throw error;
      }
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * @inheritdoc IPPRouterInteractor.quoteWithdraw
   * @throws {InvalidContractResult} When the result is not a bigint.
   * @throws {ContractCallError} When the RPC call fails.
   */
  async quoteWithdraw(shares) {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: PP_ROUTER_ABI,
        functionName: "quoteWithdraw",
        args: [shares]
      });
      const safeResult = internal_exports.BigIntSchema.safeParse(result);
      if (!safeResult.success) {
        throw new internal_exports.InvalidContractResult(safeResult.error.issues[0].message);
      }
      return safeResult.data;
    } catch (error) {
      if (error instanceof internal_exports.ContractInteractorBaseError) {
        throw error;
      }
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * @inheritdoc IYieldRouterInteractor.supplyBufferUnits
   *
   * The zap's `_SUPPLY_ROUNDING_BUFFER` is a contract constant, so this makes no request.
   */
  async supplyBufferUnits() {
    return ZAP_SUPPLY_BUFFER_UNITS;
  }
};

// src/services/contractInteractors/ASPRegistryInteractor.ts
var ASPRegistryInteractor = class {
  rpcInteractor;
  contractAddress;
  /**
   * @throws {InvalidInteractorAddress} When the contract address is invalid.
   */
  constructor(config) {
    const validated = internal_exports.ContractInteractorConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new internal_exports.InvalidInteractorAddress(validated.error.issues[0].message);
    }
    this.rpcInteractor = config.rpcInteractor;
    this.contractAddress = config.contractAddress;
  }
  /**
   * @inheritdoc IASPRegistryInteractor.getLatestASPRoot
   * @throws {ContractCallError} When the RPC call fails.
   */
  async getLatestASPRoot() {
    try {
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: ASP_REGISTRY_ABI,
        functionName: "latestASPRoot"
      });
      if (typeof result !== "bigint") {
        throw new internal_exports.ContractCallError(
          `latestASPRoot returned ${typeof result}, expected bigint`
        );
      }
      return (0, internal_exports.bigintToHex)(result);
    } catch (error) {
      if (error instanceof internal_exports.ContractCallError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * @inheritdoc IASPRegistryInteractor.getLatestAssociationSetData
   * @throws {ContractCallError} When the RPC call fails.
   */
  async getLatestAssociationSetData() {
    try {
      const root = await this.getLatestASPRoot();
      const result = await this.rpcInteractor.readContract({
        address: this.contractAddress,
        abi: ASP_REGISTRY_ABI,
        functionName: "latestIPFSCID"
      });
      const cidValidation = internal_exports.HexSchema.safeParse(result);
      if (!cidValidation.success) {
        throw new internal_exports.ContractCallError(
          `latestIPFSCID returned non-hex: ${cidValidation.error.issues[0].message}`
        );
      }
      const cidHex = cidValidation.data.slice(2);
      const cidByteGroups = cidHex.match(/.{1,2}/g);
      if (!cidByteGroups) {
        throw new internal_exports.ContractCallError("latestIPFSCID returned empty bytes");
      }
      const ipfsCID = new TextDecoder().decode(
        Uint8Array.from(cidByteGroups.map((byte) => parseInt(byte, 16)))
      );
      return { root, ipfsCID };
    } catch (error) {
      if (error instanceof internal_exports.ContractCallError) throw error;
      throw new internal_exports.ContractCallError(error instanceof Error ? error.message : String(error));
    }
  }
};
var GetAccountsResultSchema = z__default.default.array(internal_exports.AddressSchema).min(1);

// src/services/walletInteractors/EIP1193WalletInteractor.ts
var EIP712_DOMAIN_TYPE = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" }
];
var EIP1193WalletInteractor = class {
  provider;
  expectedChainId;
  constructor(config) {
    this.provider = config.provider;
    this.expectedChainId = config.expectedChainId;
  }
  /**
   * @inheritdoc IWalletInteractor.sendTransaction
   * @throws {WalletSendTransactionFailed} When the provider rejects or returns an invalid hash.
   */
  async sendTransaction(tx) {
    try {
      const [account] = await this.getAccounts();
      await this.assertExpectedChain();
      const result = await this.provider.request({
        method: "eth_sendTransaction",
        params: [
          {
            from: account,
            to: tx.to,
            data: tx.data,
            value: tx.value
          }
        ]
      });
      const parsed = internal_exports.TxHashSchema.safeParse(result);
      if (!parsed.success) {
        throw new internal_exports.WalletSendTransactionFailed(
          "Invalid transaction hash returned by provider"
        );
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletSendTransactionFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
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
  async assertExpectedChain() {
    if (this.expectedChainId === void 0) return;
    const chainId = await this.getChainId();
    if (chainId !== this.expectedChainId) {
      throw new internal_exports.WalletChainMismatch(chainId, this.expectedChainId);
    }
  }
  /**
   * @inheritdoc IWalletInteractor.signTypedData
   * @throws {WalletSignTypedDataFailed} When the provider rejects or returns an invalid signature.
   */
  async signTypedData(typedData) {
    try {
      const [account] = await this.getAccounts();
      const envelope = {
        domain: typedData.domain,
        types: { EIP712Domain: EIP712_DOMAIN_TYPE, ...typedData.types },
        primaryType: typedData.primaryType,
        message: typedData.message
      };
      const json = JSON.stringify(
        envelope,
        (_key, value) => typeof value === "bigint" ? value.toString() : value
      );
      const result = await this.provider.request({
        method: "eth_signTypedData_v4",
        params: [account, json]
      });
      const parsed = internal_exports.SignatureSchema.safeParse(result);
      if (!parsed.success) {
        throw new internal_exports.WalletSignTypedDataFailed("Invalid signature returned by provider");
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletSignTypedDataFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  /**
   * @inheritdoc IWalletInteractor.getAccounts
   * @throws {WalletNoAccountsError} When the provider returns no accounts.
   */
  async getAccounts() {
    try {
      const accounts = await this.provider.request({
        method: "eth_requestAccounts"
      });
      const validatedAccounts = GetAccountsResultSchema.safeParse(accounts);
      if (!validatedAccounts.success) {
        throw new internal_exports.WalletNoAccountsError();
      }
      return validatedAccounts.data;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletNoAccountsError();
    }
  }
  /**
   * @inheritdoc IWalletInteractor.getChainId
   * @throws {WalletSendTransactionFailed} When the provider rejects or
   *   returns an invalid chain id.
   */
  async getChainId() {
    try {
      const raw = await this.provider.request({ method: "eth_chainId" });
      if (typeof raw !== "string") {
        throw new internal_exports.WalletSendTransactionFailed(
          `eth_chainId returned ${typeof raw}, expected hex string`
        );
      }
      const chainId = Number(BigInt(raw));
      if (!Number.isInteger(chainId) || chainId <= 0) {
        throw new internal_exports.WalletSendTransactionFailed(`eth_chainId returned invalid value ${raw}`);
      }
      return chainId;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletSendTransactionFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
};

// src/services/walletInteractors/ViemWalletInteractor.ts
var ViemWalletInteractor = class {
  walletClient;
  expectedChainId;
  constructor(config) {
    this.walletClient = config.walletClient;
    this.expectedChainId = config.expectedChainId;
  }
  /**
   * @inheritdoc IWalletInteractor.sendTransaction
   * @throws {WalletSendTransactionFailed} When the wallet rejects or the transaction fails.
   */
  async sendTransaction(tx) {
    try {
      await this.assertExpectedChain();
      const hash = await this.walletClient.sendTransaction({
        to: tx.to,
        data: tx.data,
        value: BigInt(tx.value),
        chain: this.walletClient.chain,
        account: this.walletClient.account
      });
      const parsed = internal_exports.TxHashSchema.safeParse(hash);
      if (!parsed.success) {
        throw new internal_exports.WalletSendTransactionFailed(
          "Invalid transaction hash returned by wallet client"
        );
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletSendTransactionFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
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
  async assertExpectedChain() {
    if (this.expectedChainId === void 0) return;
    const configuredChainId = this.walletClient.chain?.id;
    if (configuredChainId !== void 0 && configuredChainId !== this.expectedChainId) {
      throw new internal_exports.WalletChainMismatch(configuredChainId, this.expectedChainId);
    }
    const chainId = await this.getChainId();
    if (chainId !== this.expectedChainId) {
      throw new internal_exports.WalletChainMismatch(chainId, this.expectedChainId);
    }
  }
  /**
   * @inheritdoc IWalletInteractor.signTypedData
   * @throws {WalletSignTypedDataFailed} When the wallet rejects or returns an invalid signature.
   */
  async signTypedData(typedData) {
    try {
      const signature = await this.walletClient.signTypedData({
        account: this.walletClient.account,
        domain: typedData.domain,
        types: typedData.types,
        primaryType: typedData.primaryType,
        message: typedData.message
      });
      const parsed = internal_exports.SignatureSchema.safeParse(signature);
      if (!parsed.success) {
        throw new internal_exports.WalletSignTypedDataFailed("Invalid signature returned by wallet client");
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof internal_exports.WalletInteractorBaseError) throw error;
      throw new internal_exports.WalletSignTypedDataFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  /**
   * @inheritdoc IWalletInteractor.getAccounts
   */
  async getAccounts() {
    const addresses = await this.walletClient.getAddresses();
    return addresses;
  }
  /**
   * @inheritdoc IWalletInteractor.getChainId
   */
  async getChainId() {
    const chainId = await this.walletClient.getChainId();
    return chainId;
  }
};

// src/constant/deployments.ts
var SEPOLIA_CHAIN_ID = 11155111;
var DEPLOYMENTS = Object.freeze({
  [SEPOLIA_CHAIN_ID]: {
    poolAddress: "0x09b94d3127019298757A6ceeB7911922085f7C01",
    entrypointAddress: "0xEB3e3961008952348445513e418ad6F43C23ca9a",
    keystoreAddress: "0x6d264aCb9C3A7A3105c29470AfE2F5F1EC203C73",
    aspRegistryAddress: "0x35D29EFDCf067599ab4A53cf40229477f0b1cA9c",
    // TODO: populate with the deployed RelaySwaps address once Sepolia deployment lands.
    relaySwapsAddress: "0x0000000000000000000000000000000000000000"
  }
});

// src/constant/Yield.ts
var PP_YIELD_TOKEN_ABI = [
  {
    type: "function",
    name: "exchangeRate",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "previewDeposit",
    inputs: [{ name: "assets", type: "uint256" }],
    outputs: [{ name: "shares", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "previewRedeem",
    inputs: [{ name: "shares", type: "uint256" }],
    outputs: [{ name: "assets", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "decimals",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
    stateMutability: "view"
  }
];
var PP_YIELD_TOKEN_REDEEM_ABI = [
  {
    type: "function",
    name: "redeem",
    inputs: [
      { name: "shares", type: "uint256" },
      { name: "receiver", type: "address" },
      { name: "owner", type: "address" }
    ],
    outputs: [{ name: "assets", type: "uint256" }],
    stateMutability: "nonpayable"
  }
];
var PP_YIELD_TOKEN_ZAP_REDEEM_ABI = [
  {
    type: "function",
    name: "redeemToUnderlying",
    inputs: [
      { name: "shares", type: "uint256" },
      { name: "receiver", type: "address" }
    ],
    outputs: [{ name: "underlyingOut", type: "uint256" }],
    stateMutability: "nonpayable"
  }
];
var PP_ROUTER_ABI = [
  {
    type: "function",
    name: "quote",
    inputs: [{ name: "value", type: "uint256" }],
    outputs: [
      { name: "underlyingNeeded", type: "uint256" },
      { name: "total", type: "uint256" }
    ],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "quoteWithdraw",
    inputs: [{ name: "shares", type: "uint256" }],
    outputs: [{ name: "underlyingOut", type: "uint256" }],
    stateMutability: "view"
  }
];
var PP_ROUTER_DEPOSIT_ABI = [
  {
    type: "function",
    name: "depositExactShares",
    inputs: [
      {
        name: "proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[4]" }
        ]
      },
      {
        name: "noteData",
        type: "tuple",
        components: [
          { name: "hint", type: "bytes32" },
          { name: "data", type: "bytes" }
        ]
      },
      { name: "aspCiphertext", type: "bytes" },
      { name: "maxUnderlyingIn", type: "uint256" }
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "nonpayable"
  }
];
var PP_ROUTER_DEPOSIT_NATIVE_ABI = [
  {
    ...PP_ROUTER_DEPOSIT_ABI[0],
    name: "depositExactSharesNative",
    inputs: [
      PP_ROUTER_DEPOSIT_ABI[0].inputs[0],
      PP_ROUTER_DEPOSIT_ABI[0].inputs[1],
      PP_ROUTER_DEPOSIT_ABI[0].inputs[2]
    ],
    stateMutability: "payable"
  }
];
var PP_ROUTER_WITHDRAW_ABI = [
  {
    type: "function",
    name: "withdrawToUnderlying",
    inputs: [
      {
        name: "proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[][]" }
        ]
      },
      {
        name: "transactParams",
        type: "tuple",
        components: [
          { name: "processor", type: "address" },
          { name: "data", type: "bytes" }
        ]
      },
      {
        name: "noteData",
        type: "tuple[]",
        components: [
          { name: "hint", type: "bytes32" },
          { name: "data", type: "bytes" }
        ]
      },
      { name: "minUnderlyingOut", type: "uint256" }
    ],
    outputs: [
      { name: "toRecipient", type: "uint256" },
      { name: "fee", type: "uint256" }
    ],
    stateMutability: "payable"
  }
];
var ZAP_SUPPLY_BUFFER_UNITS = 2n;
var DEPOSIT_SHARES_DISCOUNT_BPS = 0n;
var DEPOSIT_SLIPPAGE_BPS = 1000n;
var YIELD_DEPLOYMENTS = Object.freeze({});
var LOCAL_FORK_YIELD_DEPLOYMENT = {
  ppRouter: "0x08e984a00E5575b366310f3dE7f53135e139F1b1",
  ppUSDC: "0x305E689dc6659273CAD6F5b43Ae4001f39D2519d",
  ppUSDCDecimals: 18,
  underlying: "0x94a9D9AC8a22534E3FaCa9F4e7F2E2cf85d5E4C8",
  underlyingDecimals: 6,
  underlyingSymbol: "USDC",
  apyLabel: "Aave"
};
var YIELD_DISPLAY_SYMBOL = "USDC";
var YIELD_DISPLAY_BADGE = "Aave yield";
function getYieldDeployment(chainId, deployments = YIELD_DEPLOYMENTS) {
  return deployments[chainId];
}
function isYieldToken(chainId, tokenAddress, deployments = YIELD_DEPLOYMENTS) {
  const dep = deployments[chainId];
  return !!dep && tokenAddress.toLowerCase() === dep.ppUSDC.toLowerCase();
}
function isPpUsdcSymbol(symbol) {
  return symbol.toUpperCase() === "PPUSDC";
}

// src/constant/ContractInteractor.ts
var ENTRYPOINT_ABI = [
  {
    type: "function",
    name: "poolVault",
    inputs: [],
    outputs: [{ name: "_poolVault", type: "address" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "aspRegistry",
    inputs: [],
    outputs: [{ name: "_aspRegistry", type: "address" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "assets",
    inputs: [{ name: "_asset", type: "address" }],
    outputs: [
      {
        name: "config_",
        type: "tuple",
        components: [
          { name: "enabled", type: "bool" },
          { name: "minAmount", type: "uint256" },
          { name: "vettingFeeBPS", type: "uint256" },
          { name: "maxRelayFee", type: "uint256" }
        ]
      }
    ],
    stateMutability: "view"
  }
];
var POOL_VAULT_ABI = [
  {
    type: "function",
    name: "commitments",
    inputs: [{ name: "_commitmentHash", type: "uint256" }],
    outputs: [{ name: "createdAt_", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "spentNullifiers",
    inputs: [{ name: "_nullifierHash", type: "uint256" }],
    outputs: [{ name: "when_", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "isKnownRoot",
    inputs: [{ name: "_root", type: "uint256" }],
    outputs: [{ name: "isKnown_", type: "bool" }],
    stateMutability: "view"
  }
];
var KEYSTORE_ABI = [
  {
    type: "function",
    name: "nullifyingKeys",
    inputs: [{ name: "_account", type: "address" }],
    outputs: [{ name: "nullifyingKeyHash_", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "viewingKeys",
    inputs: [{ name: "_account", type: "address" }],
    outputs: [{ name: "viewingKey_", type: "bytes32" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "isKnownRoot",
    inputs: [{ name: "_root", type: "uint256" }],
    outputs: [{ name: "isKnown_", type: "bool" }],
    stateMutability: "view"
  }
];
var KEYSTORE_EVENTS_ABI = [
  {
    type: "event",
    name: "LeafInserted",
    inputs: [
      { name: "_newLeaf", type: "uint256", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_leafIndex", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "LeafUpdated",
    inputs: [
      { name: "_newLeaf", type: "uint256", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_leafIndex", type: "uint256", indexed: false }
    ]
  }
];
var KEYSTORE_AUTH_EVENTS_ABI = [
  {
    type: "event",
    name: "AuthPolicySet",
    inputs: [
      { name: "_account", type: "address", indexed: true },
      { name: "_nullifyingKeyHash", type: "uint256", indexed: false },
      { name: "_authDigest", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "AuthPolicyUpdated",
    inputs: [
      { name: "_account", type: "address", indexed: true },
      { name: "_oldAuthDigest", type: "uint256", indexed: false },
      { name: "_authDigest", type: "uint256", indexed: false }
    ]
  }
];
var ASP_REGISTRY_ABI = [
  {
    type: "function",
    name: "latestASPRoot",
    inputs: [],
    outputs: [{ name: "root_", type: "uint256" }],
    stateMutability: "view"
  },
  {
    type: "function",
    name: "latestIPFSCID",
    inputs: [],
    outputs: [{ name: "ipfsCID_", type: "bytes" }],
    stateMutability: "view"
  }
];
var ENTRYPOINT_DEPOSIT_ABI = [
  {
    type: "function",
    name: "deposit",
    inputs: [
      {
        name: "_proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[4]" }
        ]
      },
      {
        name: "_noteData",
        type: "tuple",
        components: [
          { name: "hint", type: "bytes32" },
          { name: "data", type: "bytes" }
        ]
      },
      { name: "_aspCiphertext", type: "bytes" }
    ],
    outputs: [],
    stateMutability: "payable"
  }
];
var POOL_VAULT_RAGEQUIT_ABI = [
  {
    type: "function",
    name: "ragequit",
    inputs: [
      {
        name: "_proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[7]" }
        ]
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  }
];
var POOL_VAULT_EVENTS_ABI = [
  {
    type: "event",
    name: "LeafInserted",
    inputs: [
      { name: "_newLeaf", type: "uint256", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_leafIndex", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "LeavesInserted",
    inputs: [
      { name: "_newLeaves", type: "uint256[]", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_startIndex", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "LeafUpdated",
    inputs: [
      { name: "_newLeaf", type: "uint256", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_leafIndex", type: "uint256", indexed: false }
    ]
  }
];
var POOL_VAULT_LEAVES_INSERTED_ABI = [
  {
    type: "event",
    name: "LeavesInserted",
    inputs: [
      { name: "_newLeaves", type: "uint256[]", indexed: false },
      { name: "_root", type: "uint256", indexed: false },
      { name: "_startIndex", type: "uint256", indexed: false }
    ]
  }
];
var POOL_VAULT_ALL_EVENTS_ABI = [
  ...POOL_VAULT_EVENTS_ABI,
  {
    type: "event",
    name: "Transacted",
    inputs: [
      { name: "outputCommitments", type: "uint256[]", indexed: false },
      { name: "nullifierHashes", type: "uint256[]", indexed: false },
      { name: "asset", type: "address", indexed: true },
      { name: "withdrawnValue", type: "uint256", indexed: false },
      { name: "caller", type: "address", indexed: true }
    ]
  },
  {
    type: "event",
    name: "Ragequit",
    inputs: [
      { name: "ragequitter", type: "address", indexed: true },
      { name: "asset", type: "address", indexed: true },
      { name: "value", type: "uint256", indexed: false },
      { name: "commitment", type: "uint256", indexed: false },
      { name: "nullifierHash", type: "uint256", indexed: false },
      { name: "label", type: "uint256", indexed: false }
    ]
  }
];
var POOL_VAULT_NOTE_EVENT_ABI = [
  {
    type: "event",
    name: "Note",
    inputs: [
      { name: "hint", type: "bytes32", indexed: true },
      { name: "data", type: "bytes", indexed: false }
    ]
  }
];
var POOL_VAULT_TRANSACTED_EVENT_ABI = [
  {
    type: "event",
    name: "Transacted",
    inputs: [
      { name: "outputCommitments", type: "uint256[]", indexed: false },
      { name: "nullifierHashes", type: "uint256[]", indexed: false },
      { name: "asset", type: "address", indexed: true },
      { name: "withdrawnValue", type: "uint256", indexed: false },
      { name: "caller", type: "address", indexed: true }
    ]
  }
];
var POOL_VAULT_DEPOSITED_EVENT_ABI = [
  {
    type: "event",
    name: "Deposited",
    inputs: [
      { name: "outputCommitment", type: "uint256", indexed: false },
      { name: "asset", type: "address", indexed: true },
      { name: "depositedValue", type: "uint256", indexed: false },
      { name: "caller", type: "address", indexed: true }
    ]
  }
];
var POOL_VAULT_RAGEQUIT_EVENT_ABI = [
  {
    type: "event",
    name: "Ragequit",
    inputs: [
      { name: "ragequitter", type: "address", indexed: true },
      { name: "asset", type: "address", indexed: true },
      { name: "value", type: "uint256", indexed: false },
      { name: "commitment", type: "uint256", indexed: false },
      { name: "nullifierHash", type: "uint256", indexed: false },
      { name: "label", type: "uint256", indexed: false }
    ]
  }
];
var POOL_VAULT_TRANSACT_ABI = [
  {
    type: "function",
    name: "transact",
    inputs: [
      {
        name: "_proof",
        type: "tuple",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[][]" }
        ]
      },
      {
        name: "_transactParams",
        type: "tuple",
        components: [
          { name: "processor", type: "address" },
          { name: "data", type: "bytes" }
        ]
      },
      {
        name: "_noteData",
        type: "tuple[]",
        components: [
          { name: "hint", type: "bytes32" },
          { name: "data", type: "bytes" }
        ]
      }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  }
];
var PP_RELAY_BATCH_ABI = [
  {
    type: "function",
    name: "relayBatch",
    inputs: [
      {
        name: "_proofs",
        type: "tuple[]",
        components: [
          { name: "pA", type: "uint256[2]" },
          { name: "pB", type: "uint256[2][2]" },
          { name: "pC", type: "uint256[2]" },
          { name: "pubSignals", type: "uint256[][]" }
        ]
      },
      {
        name: "_transactParams",
        type: "tuple[]",
        components: [
          { name: "processor", type: "address" },
          { name: "data", type: "bytes" }
        ]
      },
      {
        name: "_noteData",
        type: "tuple[][]",
        components: [
          { name: "hint", type: "bytes32" },
          { name: "data", type: "bytes" }
        ]
      }
    ],
    outputs: [],
    stateMutability: "payable"
  }
];
var ERC20_ABI = [
  {
    type: "function",
    name: "allowance",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" }
    ],
    outputs: [{ name: "", type: "uint256" }],
    stateMutability: "view"
  }
];
var ERC20_APPROVE_ABI = [
  {
    type: "function",
    name: "approve",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bool" }],
    stateMutability: "nonpayable"
  }
];
var SUPPORTED_CHAIN_IDS = /* @__PURE__ */ new Set([chains.sepolia.id, chains.arbitrum.id, chains.base.id]);

// src/constant/PoolSessionTransact.ts
var PAYOUT_ROUTING_ABI = [
  {
    type: "tuple",
    components: [
      { name: "recipient", type: "address" },
      { name: "feeRecipient", type: "address" },
      { name: "feeAmount", type: "uint256" },
      { name: "nativeGas", type: "uint256" }
    ]
  }
];
var PAYOUT_ROUTING_ARRAY_ABI = [
  {
    type: "tuple[]",
    components: [
      { name: "recipient", type: "address" },
      { name: "feeRecipient", type: "address" },
      { name: "feeAmount", type: "uint256" },
      { name: "nativeGas", type: "uint256" }
    ]
  }
];
var RELAY_SWAP_ROUTING_ABI = [
  {
    type: "tuple",
    components: [
      { name: "swapTarget", type: "address" },
      { name: "approvalAddress", type: "address" },
      { name: "outputToken", type: "address" },
      { name: "recipient", type: "address" },
      { name: "feeRecipient", type: "address" },
      { name: "fallbackAddress", type: "address" },
      { name: "dustRecipient", type: "address" },
      { name: "feeAmount", type: "uint256" },
      { name: "minOutputAmount", type: "uint256" },
      { name: "nativeGas", type: "uint256" },
      // B2 — self-funded bridge msg.value (Mainnet-destination reshield). 0 / "0x"
      // on every other path; see RelaySwaps.sol SwapRouting NatSpec.
      { name: "swapValue", type: "uint256" },
      { name: "gasSwapMaxInput", type: "uint256" },
      { name: "gasSwapCalldata", type: "bytes" },
      { name: "swapCalldata", type: "bytes" },
      // RC-10: opt-in cross-chain "dust rescue", carried here purely to inherit this
      // struct's proof-context binding — RelaySwaps.sol never reads it. chainId === 0
      // means none was requested; viewingPubKey is empty unless isCanonical is true.
      {
        name: "dustRescue",
        type: "tuple",
        components: [
          { name: "chainId", type: "uint256" },
          { name: "tokenId", type: "address" },
          { name: "isCanonical", type: "bool" },
          { name: "spendingPubKey", type: "bytes" },
          { name: "viewingPubKey", type: "bytes" }
        ]
      }
    ]
  }
];
var RELAY_SWAP_ROUTING_TYPEHASH = "0xe11f9c010588c4c3c1b43d85f2825f9bb06ba076295d1e7b89d5e0a8b3ad1f7e";

// src/constant/LiFiSwapQuoteProvider.ts
var DEFAULT_LIFI_INTEGRATOR = "privacy-pools-v2";
var RELAY_SWAPS_APPROVED_ROUTERS_ABI = [
  {
    name: "approvedRouters",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "", type: "address" }],
    outputs: [{ name: "", type: "bool" }]
  }
];
var RELAY_SWAPS_ROUTING_TYPEHASH_ABI = [
  {
    name: "ROUTING_TYPEHASH",
    type: "function",
    stateMutability: "pure",
    inputs: [],
    outputs: [{ name: "", type: "bytes32" }]
  }
];
var RELAY_SWAPS_APPROVED_ZAPS_ABI = [
  {
    type: "function",
    name: "approvedZaps",
    stateMutability: "view",
    inputs: [{ name: "zap", type: "address" }],
    outputs: [{ name: "", type: "bool" }]
  }
];
var CALLDATA_VERIFICATION_EXTRACT_MAIN_ABI = [
  {
    name: "extractMainParameters",
    type: "function",
    stateMutability: "pure",
    inputs: [{ name: "data", type: "bytes" }],
    outputs: [
      { name: "bridge", type: "string" },
      { name: "sendingAssetId", type: "address" },
      { name: "receiver", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "destinationChainId", type: "uint256" },
      { name: "hasSourceSwaps", type: "bool" },
      { name: "hasDestinationCall", type: "bool" }
    ]
  }
];
var CALLDATA_VERIFICATION_EXTRACT_SWAP_ABI = [
  {
    name: "extractGenericSwapParameters",
    type: "function",
    stateMutability: "pure",
    inputs: [{ name: "data", type: "bytes" }],
    outputs: [
      { name: "sendingAssetId", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "receiver", type: "address" },
      { name: "receivingAssetId", type: "address" },
      { name: "receivingAmount", type: "uint256" }
    ]
  }
];
var LIFI_SWAP_EXECUTORS = {
  1: {
    executor: "0xd9B2Da9C45b118e4e93A004FB1452bCDB6cC0E88",
    erc20Proxy: "0x68E1Acfa805dcA813116Ed6507E01c38D44318f0"
  },
  10: {
    executor: "0xC9E66aa9b08EB667e450e072E96F7086AD9f2c91",
    erc20Proxy: "0x314bE5fcf0A204837896e6028C47A9e1FC2919c7"
  },
  56: {
    executor: "0x2dfaDAB8266483beD9Fd9A292Ce56596a2D1378D",
    erc20Proxy: "0x5741A7FfE7c39Ca175546a54985fA79211290b51"
  },
  8453: {
    executor: "0x4DaC9d1769b9b304cb04741DCDEb2FC14aBdF110",
    erc20Proxy: "0x74a55CaDb12501A3707E9F3C5dfd8b563C6A5940"
  }
};
var LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI = [
  {
    name: "swapAndExecute",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "_transactionId", type: "bytes32" },
      {
        name: "_swapData",
        type: "tuple[]",
        components: [
          { name: "callTo", type: "address" },
          { name: "approveTo", type: "address" },
          { name: "sendingAssetId", type: "address" },
          { name: "receivingAssetId", type: "address" },
          { name: "fromAmount", type: "uint256" },
          { name: "callData", type: "bytes" },
          { name: "requiresDeposit", type: "bool" }
        ]
      },
      { name: "_transferredAssetId", type: "address" },
      { name: "_receiver", type: "address" },
      { name: "_amount", type: "uint256" }
    ],
    outputs: []
  }
];
var LIFI_EXECUTOR_SCREENING_ABI = [
  {
    name: "swapAndCompleteBridgeTokens",
    type: "function",
    stateMutability: "payable",
    inputs: [
      { name: "_transactionId", type: "bytes32" },
      {
        name: "_swapData",
        type: "tuple[]",
        components: [
          { name: "callTo", type: "address" },
          { name: "approveTo", type: "address" },
          { name: "sendingAssetId", type: "address" },
          { name: "receivingAssetId", type: "address" },
          { name: "fromAmount", type: "uint256" },
          { name: "callData", type: "bytes" },
          { name: "requiresDeposit", type: "bool" }
        ]
      },
      { name: "_transferredAssetId", type: "address" },
      { name: "_receiver", type: "address" }
    ],
    outputs: []
  },
  {
    name: "erc20Proxy",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "address" }]
  }
];

// src/schemas/RPCInteractor.ts
var RpcUrlSchema = z.z.url("Must be a valid URL").refine((url) => /^https?:\/\//i.test(url), {
  message: "RPC URL must use http or https protocol"
});
var ChainSchema = z.z.object({
  id: z.z.number().int().positive("Chain ID must be a positive integer").refine((id) => SUPPORTED_CHAIN_IDS.has(id), {
    message: "Unsupported chain ID"
  }),
  name: z.z.string().min(1, "Chain name must not be empty")
}).passthrough();
var Hex32Schema = internal_exports.HexSchema.refine((val) => val.length === 66, {
  message: "Must be a 32-byte 0x-prefixed hex value (66 chars)"
});
var ProtocolKeysSchema = z.z.object({
  privateNullifyingKey: Hex32Schema,
  privateRevocableKey: Hex32Schema,
  revocableKeyIndex: internal_exports.HexSchema,
  viewingPrivateKey: Hex32Schema,
  viewingPublicKey: Hex32Schema
});
var HttpUrlSchema = z.z.url("Must be a valid URL").refine((url) => url.startsWith("http://") || url.startsWith("https://"), {
  message: "URL must use http or https protocol"
});
var DeploymentAddressesSchema = z.z.object({
  poolAddress: internal_exports.AddressSchema,
  entrypointAddress: internal_exports.AddressSchema,
  keystoreAddress: internal_exports.AddressSchema,
  aspRegistryAddress: internal_exports.AddressSchema
});
var PersistentStorageConfigSchema = z.z.discriminatedUnion("type", [
  z.z.object({
    type: z.z.literal("file"),
    dirPath: z.z.string().min(1, "dirPath must not be empty"),
    // Same rule as the FileStorageService constructor (see SAFE_STORAGE_FILENAME_PATTERN);
    // checked here too so a bad filename surfaces as InvalidBuilderConfig like any other field.
    filename: z.z.string().regex(
      internal_exports.SAFE_STORAGE_FILENAME_PATTERN,
      "filename must contain only [A-Za-z0-9._-] and not be dots-only"
    ).optional()
  }),
  z.z.object({
    type: z.z.literal("local"),
    prefix: z.z.string().min(1, "prefix must not be empty").optional()
  }),
  z.z.object({ type: z.z.literal("memory") })
]);
var CircuitCidSchema = z.z.string().refine(
  (cid) => {
    if (cid === "") return true;
    try {
      (0, internal_exports.parseCID)(cid);
      return true;
    } catch {
      return false;
    }
  },
  { message: "Must be empty or a valid SHA-256 IPFS CID" }
);
var CircuitArtifactCIDsSchema = z.z.object({
  wasm: CircuitCidSchema,
  wasmSha256: internal_exports.HexSchema.optional(),
  provingKey: CircuitCidSchema,
  provingKeySha256: internal_exports.HexSchema.optional(),
  verificationKey: CircuitCidSchema,
  verificationKeySha256: internal_exports.HexSchema.optional()
});
var CircuitManifestSchema = z.z.record(z.z.string(), CircuitArtifactCIDsSchema);
var WalletInteractorConfigSchema = z.z.discriminatedUnion("type", [
  z.z.object({
    type: z.z.literal("viem"),
    walletClient: z.z.unknown().refine((v) => v != null, "walletClient is required")
  }),
  z.z.object({
    type: z.z.literal("EIP1193"),
    provider: z.z.unknown().refine((v) => v != null, "provider is required")
  })
]);
var PoolSessionBuilderConfigSchema = z.z.object({
  chainId: z.z.number().int().positive("Chain ID must be a positive integer"),
  deployment: DeploymentAddressesSchema.optional(),
  rpcUrl: RpcUrlSchema,
  ownerAddress: internal_exports.AddressSchema,
  protocolKeys: ProtocolKeysSchema.optional(),
  aspUrl: HttpUrlSchema.optional(),
  relayers: z.z.array(internal_exports.RelayerInfoSchema).min(1, "At least one relayer is required").optional(),
  circuitArtifactsDir: z.z.string().min(1, "circuitArtifactsDir must not be empty").optional(),
  circuitGatewayUrls: z.z.array(HttpUrlSchema).min(1, "circuitGatewayUrls must contain at least one URL").optional(),
  circuitManifest: CircuitManifestSchema.optional(),
  ipfsGatewayUrl: HttpUrlSchema.optional(),
  aspPublicKey: internal_exports.HexSchema.optional(),
  logger: z.z.any().optional(),
  httpClientConfig: z.z.any().optional(),
  persistentStorage: PersistentStorageConfigSchema.optional(),
  walletInteractor: WalletInteractorConfigSchema.optional(),
  deploymentBlock: internal_exports.HexSchema.optional(),
  destinationChainId: z.z.number().int().positive().optional(),
  destinationRpcUrl: RpcUrlSchema.optional(),
  destinationDeployment: DeploymentAddressesSchema.optional(),
  sourceChain: z.z.object({
    chainId: z.z.number().int().positive(),
    rpcUrl: RpcUrlSchema,
    walletInteractor: WalletInteractorConfigSchema,
    relaySwapsAddress: internal_exports.AddressSchema
  }).optional()
}).superRefine((cfg, ctx) => {
  if (cfg.sourceChain !== void 0 && cfg.sourceChain.chainId === cfg.chainId) {
    ctx.addIssue({
      code: "custom",
      path: ["sourceChain", "chainId"],
      message: "sourceChain.chainId must differ from chainId \u2014 omit sourceChain for same-chain swap-and-deposit"
    });
  }
  if (cfg.destinationChainId !== void 0 && cfg.destinationRpcUrl === void 0) {
    ctx.addIssue({
      code: "custom",
      path: ["destinationRpcUrl"],
      message: "destinationRpcUrl is required when destinationChainId is supplied"
    });
  }
  if (cfg.destinationChainId === cfg.chainId) {
    ctx.addIssue({
      code: "custom",
      path: ["destinationChainId"],
      message: "destinationChainId must differ from chainId \u2014 use PoolSessionReshield for same-chain reshield"
    });
  }
  if (cfg.relayers) {
    for (const [i, relayer] of cfg.relayers.entries()) {
      if (relayer.chainId !== cfg.chainId) {
        ctx.addIssue({
          code: "custom",
          path: ["relayers", i, "chainId"],
          message: `Relayer chainId ${relayer.chainId} does not match session chainId ${cfg.chainId}`
        });
      }
    }
  }
  if (cfg.circuitArtifactsDir !== void 0 && cfg.circuitGatewayUrls !== void 0) {
    ctx.addIssue({
      code: "custom",
      path: ["circuitGatewayUrls"],
      message: "Supply either `circuitArtifactsDir` or `circuitGatewayUrls`, not both"
    });
  }
});
var BRIDGE_DATA_COMPONENTS = [
  { name: "transactionId", type: "bytes32" },
  { name: "bridge", type: "string" },
  { name: "integrator", type: "string" },
  { name: "referrer", type: "address" },
  { name: "sendingAssetId", type: "address" },
  { name: "receiver", type: "address" },
  { name: "minAmount", type: "uint256" },
  { name: "destinationChainId", type: "uint256" },
  { name: "hasSourceSwaps", type: "bool" },
  { name: "hasDestinationCall", type: "bool" }
];
var SWAP_DATA_COMPONENTS = [
  { name: "callTo", type: "address" },
  { name: "approveTo", type: "address" },
  { name: "sendingAssetId", type: "address" },
  { name: "receivingAssetId", type: "address" },
  { name: "fromAmount", type: "uint256" },
  { name: "callData", type: "bytes" },
  { name: "requiresDeposit", type: "bool" }
];
var STARGATE_DATA_COMPONENTS = [
  { name: "assetId", type: "uint16" },
  {
    name: "sendParams",
    type: "tuple",
    components: [
      { name: "dstEid", type: "uint32" },
      { name: "to", type: "bytes32" },
      { name: "amountLD", type: "uint256" },
      { name: "minAmountLD", type: "uint256" },
      { name: "extraOptions", type: "bytes" },
      { name: "composeMsg", type: "bytes" },
      { name: "oftCmd", type: "bytes" }
    ]
  },
  {
    name: "fee",
    type: "tuple",
    components: [
      { name: "nativeFee", type: "uint256" },
      { name: "lzTokenFee", type: "uint256" }
    ]
  },
  { name: "refundAddress", type: "address" }
];
var STARGATE_FACET_ABI = [
  {
    type: "function",
    name: "swapAndStartBridgeTokensViaStargate",
    stateMutability: "payable",
    inputs: [
      { name: "_bridgeData", type: "tuple", components: BRIDGE_DATA_COMPONENTS },
      { name: "_swapData", type: "tuple[]", components: SWAP_DATA_COMPONENTS },
      { name: "_stargateData", type: "tuple", components: STARGATE_DATA_COMPONENTS }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "startBridgeTokensViaStargate",
    stateMutability: "payable",
    inputs: [
      { name: "_bridgeData", type: "tuple", components: BRIDGE_DATA_COMPONENTS },
      { name: "_stargateData", type: "tuple", components: STARGATE_DATA_COMPONENTS }
    ],
    outputs: []
  }
];
function decodeStargateDestBudget(data) {
  let args;
  try {
    ({ args } = viem.decodeFunctionData({ abi: STARGATE_FACET_ABI, data }));
  } catch {
    return void 0;
  }
  if (!args || args.length === 0) return void 0;
  const stargateData = args[args.length - 1];
  return stargateData.sendParams.minAmountLD;
}
var DESTINATION_PAYLOAD = viem.parseAbiParameters(
  "bytes32 transactionId, (address callTo, address approveTo, address sendingAssetId, address receivingAssetId, uint256 fromAmount, bytes callData, bool requiresDeposit)[] swaps, address receiver"
);
var MAX_DESTINATION_SWAPS = 8;
function decodeLiFiDestinationCallAmount(transactionData, depositCallData) {
  const hex = transactionData.slice(2);
  const needle = depositCallData.slice(2).toLowerCase();
  if (needle.length === 0) return void 0;
  for (let offset = 8; offset + 64 * 4 <= hex.length; offset += 64) {
    let swaps;
    try {
      [, swaps] = viem.decodeAbiParameters(DESTINATION_PAYLOAD, `0x${hex.slice(offset)}`);
    } catch {
      continue;
    }
    if (swaps.length === 0 || swaps.length > MAX_DESTINATION_SWAPS) continue;
    const ours = swaps.find((s) => s.callData.slice(2).toLowerCase() === needle);
    if (ours) return ours.fromAmount;
  }
  return void 0;
}
var ACROSS_RELAYER_GAS_HEADROOM_BPS = 5000n;
var ACROSS_FACET_V4_ABI = viem.parseAbi([
  "struct BridgeData { bytes32 transactionId; string bridge; string integrator; address referrer; address sendingAssetId; address receiver; uint256 minAmount; uint256 destinationChainId; bool hasSourceSwaps; bool hasDestinationCall; }",
  "struct SwapData { address callTo; address approveTo; address sendingAssetId; address receivingAssetId; uint256 fromAmount; bytes callData; bool requiresDeposit; }",
  "struct AcrossV4Data { bytes32 receiverAddress; bytes32 refundAddress; bytes32 sendingAssetId; bytes32 receivingAssetId; uint256 outputAmount; uint128 outputAmountMultiplier; bytes32 exclusiveRelayer; uint32 quoteTimestamp; uint32 fillDeadline; uint32 exclusivityParameter; bytes message; }",
  "function startBridgeTokensViaAcrossV4(BridgeData _bridgeData, AcrossV4Data _acrossData)",
  "function swapAndStartBridgeTokensViaAcrossV4(BridgeData _bridgeData, SwapData[] _swapData, AcrossV4Data _acrossData)"
]);
var MULTIPLIER_BASE = 10n ** 18n;
var DESTINATION_PAYLOAD2 = viem.parseAbiParameters(
  "bytes32 transactionId, (address callTo, address approveTo, address sendingAssetId, address receivingAssetId, uint256 fromAmount, bytes callData, bool requiresDeposit)[] swaps, address receiver"
);
function decodeAcrossCall(transactionData) {
  let decoded;
  try {
    decoded = viem.decodeFunctionData({
      abi: ACROSS_FACET_V4_ABI,
      data: transactionData
    });
  } catch {
    return void 0;
  }
  const sourceSwaps = decoded.functionName === "swapAndStartBridgeTokensViaAcrossV4" ? decoded.args[1] : void 0;
  const across = decoded.functionName === "swapAndStartBridgeTokensViaAcrossV4" ? decoded.args[2] : decoded.args[1];
  let txId;
  let swaps;
  let receiver;
  try {
    [txId, swaps, receiver] = viem.decodeAbiParameters(DESTINATION_PAYLOAD2, across.message);
  } catch {
    return void 0;
  }
  return {
    bridgeData: decoded.args[0],
    sourceSwaps,
    across,
    payload: { txId, swaps, receiver }
  };
}
function encodeAcrossCall(call, bridgeData, across) {
  return call.sourceSwaps ? viem.encodeFunctionData({
    abi: ACROSS_FACET_V4_ABI,
    functionName: "swapAndStartBridgeTokensViaAcrossV4",
    args: [bridgeData, call.sourceSwaps, across]
  }) : viem.encodeFunctionData({
    abi: ACROSS_FACET_V4_ABI,
    functionName: "startBridgeTokensViaAcrossV4",
    args: [bridgeData, across]
  });
}
function ourCall(call, depositCallData) {
  const last = call.payload.swaps.at(-1);
  return last && last.callData.toLowerCase() === depositCallData.toLowerCase() ? last : void 0;
}
function applyAcrossFillHeadroom(transactionData, depositCallData, headroom) {
  if (headroom <= 0n) return void 0;
  const call = decodeAcrossCall(transactionData);
  if (!call) return void 0;
  const { bridgeData, across, payload } = call;
  const outputAmount = across.outputAmount;
  if (headroom >= outputAmount) return void 0;
  const reducedTarget = outputAmount - headroom;
  let newMultiplier = across.outputAmountMultiplier;
  let newOutput = reducedTarget;
  if (call.sourceSwaps) {
    newMultiplier = across.outputAmountMultiplier * reducedTarget / outputAmount;
    newOutput = bridgeData.minAmount * newMultiplier / MULTIPLIER_BASE;
  }
  const ours = ourCall(call, depositCallData);
  if (payload.swaps.length !== 1 || !ours || ours.fromAmount > outputAmount) {
    return void 0;
  }
  const callAmount = ours.fromAmount - (outputAmount - newOutput);
  if (callAmount <= 0n) return void 0;
  const message = viem.encodeAbiParameters(DESTINATION_PAYLOAD2, [
    payload.txId,
    [{ ...ours, fromAmount: callAmount }],
    payload.receiver
  ]);
  const patched = encodeAcrossCall(call, bridgeData, {
    ...across,
    outputAmount: newOutput,
    outputAmountMultiplier: newMultiplier,
    message
  });
  return {
    transactionData: patched,
    destinationCallAmount: callAmount,
    reduction: outputAmount - newOutput
  };
}
function hasAcrossDestinationSwap(transactionData, depositCallData) {
  const call = decodeAcrossCall(transactionData);
  return !!call && call.payload.swaps.length > 1 && !!ourCall(call, depositCallData);
}
function spliceAcrossFillHeadroom(full, reduced, depositCallData) {
  const source = decodeAcrossCall(full);
  const leg = decodeAcrossCall(reduced);
  if (!source || !leg) return void 0;
  const ours = ourCall(leg, depositCallData);
  const [first] = leg.payload.swaps;
  if (!ourCall(source, depositCallData) || !ours || !first) return void 0;
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  if (source.payload.txId !== source.bridgeData.transactionId || leg.payload.txId !== leg.bridgeData.transactionId || !same(source.bridgeData.sendingAssetId, leg.bridgeData.sendingAssetId) || source.bridgeData.destinationChainId !== leg.bridgeData.destinationChainId || !source.bridgeData.hasDestinationCall || !leg.bridgeData.hasDestinationCall || !same(source.across.sendingAssetId, leg.across.sendingAssetId) || !same(source.across.receivingAssetId, leg.across.receivingAssetId) || !same(source.across.receiverAddress, leg.across.receiverAddress) || !same(source.across.refundAddress, leg.across.refundAddress) || !same(source.payload.receiver, leg.payload.receiver)) {
    return void 0;
  }
  const minAmount = source.bridgeData.minAmount;
  const target = leg.across.outputAmount;
  if (minAmount <= 0n || target <= 0n) return void 0;
  let outputAmount = target;
  let outputAmountMultiplier = source.across.outputAmountMultiplier;
  if (source.sourceSwaps) {
    const multiplier = (target * MULTIPLIER_BASE + minAmount - 1n) / minAmount;
    if (multiplier >= 1n << 128n) return void 0;
    outputAmountMultiplier = multiplier;
    outputAmount = minAmount * multiplier / MULTIPLIER_BASE;
  }
  if (outputAmount < first.fromAmount || outputAmount >= source.across.outputAmount) {
    return void 0;
  }
  const transactionData = encodeAcrossCall(
    source,
    { ...source.bridgeData, transactionId: leg.bridgeData.transactionId },
    { ...leg.across, outputAmount, outputAmountMultiplier }
  );
  return { transactionData, destinationCallAmount: ours.fromAmount };
}
function acrossFillHeadroomFor(includedSteps) {
  const leg = acrossLeg(includedSteps);
  if (!leg) return void 0;
  return leg.gasFee * leg.legOut * ACROSS_RELAYER_GAS_HEADROOM_BPS / (leg.legIn * 10000n);
}
function acrossFillHeadroomInputFor(includedSteps, stepFromAmount) {
  const leg = acrossLeg(includedSteps);
  if (!leg) return void 0;
  return leg.gasFee * stepFromAmount * ACROSS_RELAYER_GAS_HEADROOM_BPS / (leg.legIn * 10000n);
}
function acrossLeg(includedSteps) {
  const leg = includedSteps?.find((s) => s.tool === "across");
  if (!leg) return void 0;
  const gasFee = leg.estimate.feeCosts?.find((c) => c.name === "Relayer gas fee");
  if (!gasFee || gasFee.token.address.toLowerCase() !== leg.action.fromToken.address.toLowerCase()) {
    return void 0;
  }
  const legIn = BigInt(leg.estimate.fromAmount);
  const legOut = BigInt(leg.estimate.toAmount);
  if (legIn <= 0n || legOut <= 0n) return void 0;
  return { legIn, legOut, gasFee: BigInt(gasFee.amount) };
}

// src/utils/LiFiContainmentCheck.ts
function hexByteContains(haystack, needle) {
  const haystackHex = haystack.toLowerCase().slice(2);
  const needleHex = needle.toLowerCase().slice(2);
  return needleHex.length > 0 && haystackHex.includes(needleHex);
}
function abiPadAddress(address) {
  return address.toLowerCase().slice(2).padStart(64, "0");
}
function assertDepositCalldataIsEmbedded(lifiTransactionData, depositCallData, chainId) {
  if (!hexByteContains(lifiTransactionData, depositCallData)) {
    throw new internal_exports.LiFiDepositCalldataNotFound(chainId);
  }
}
function assertDepositTargetIsEmbedded(lifiTransactionData, depositTargetAddress, chainId) {
  const paddedAddress = `0x${abiPadAddress(depositTargetAddress)}`;
  if (!hexByteContains(lifiTransactionData, paddedAddress)) {
    throw new internal_exports.LiFiDepositTargetNotFound(depositTargetAddress, chainId);
  }
}
function assertDepositEmbeddedInLiFiCalldata(lifiTransactionData, depositCallData, depositTargetAddress, chainId) {
  assertDepositCalldataIsEmbedded(lifiTransactionData, depositCallData, chainId);
  assertDepositTargetIsEmbedded(lifiTransactionData, depositTargetAddress, chainId);
}
var screening;
function lifiExecutorScreening() {
  screening ??= {
    selectors: /* @__PURE__ */ new Set([
      viem.toFunctionSelector(LIFI_EXECUTOR_SWAP_AND_EXECUTE_ABI[0]),
      viem.toFunctionSelector(LIFI_EXECUTOR_SCREENING_ABI[0])
    ]),
    executors: new Set(Object.values(LIFI_SWAP_EXECUTORS).map(({ executor }) => executor.toLowerCase()))
  };
  return screening;
}
var ERC20_PROXY_REVERT_NAMES = /* @__PURE__ */ new Set([
  "ContractFunctionRevertedError",
  "ExecutionRevertedError",
  "ContractFunctionZeroDataError"
]);
function isErc20ProxyRevert(error) {
  let current = error;
  while (current instanceof Error) {
    if (ERC20_PROXY_REVERT_NAMES.has(current.name)) return true;
    current = current.cause;
  }
  return false;
}
function isLiFiExecutorCall(transactionData) {
  return lifiExecutorScreening().selectors.has(transactionData.slice(0, 10).toLowerCase());
}
async function isLiFiExecutor(address, readErc20Proxy) {
  if (lifiExecutorScreening().executors.has(address.toLowerCase())) return true;
  try {
    const proxy = await readErc20Proxy(address);
    return typeof proxy === "string" && viem.isAddress(proxy) && BigInt(proxy) !== 0n;
  } catch (error) {
    if (isErc20ProxyRevert(error)) return false;
    throw error;
  }
}

// src/utils/TokenIdentity.ts
var LIFI_NATIVE_TOKEN_ADDRESS = internal_exports.EMPTY_ADDRESS;
function isNativeToken(address) {
  const lower = address.toLowerCase();
  return lower === internal_exports.NATIVE_ASSET_ADDRESS.toLowerCase() || lower === LIFI_NATIVE_TOKEN_ADDRESS.toLowerCase();
}
function canonicalTokenAddress(address) {
  return isNativeToken(address) ? internal_exports.NATIVE_ASSET_ADDRESS : address;
}
function isSameToken(a, b) {
  if (a.toLowerCase() === b.toLowerCase()) return true;
  return isNativeToken(a) && isNativeToken(b);
}
function assertPreparedTxMatches(tx, expected) {
  if (tx.to.toLowerCase() !== expected.to.toLowerCase()) {
    throw new internal_exports.UnexpectedTransactionTarget(
      `transaction to ${tx.to} does not match expected ${expected.to}`
    );
  }
  let decoded;
  try {
    const result = viem.decodeFunctionData({ abi: expected.abi, data: tx.data });
    decoded = { functionName: result.functionName, args: result.args ?? [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new internal_exports.UnexpectedTransactionTarget(
      `failed to decode calldata as "${expected.functionName}": ${message}`
    );
  }
  if (decoded.functionName !== expected.functionName) {
    throw new internal_exports.UnexpectedTransactionTarget(
      `calldata calls "${decoded.functionName}", expected "${expected.functionName}"`
    );
  }
  return decoded;
}
function yieldDepositTargetFor(targets, share) {
  return targets.find(
    ({ deployment }) => deployment.ppUSDC.toLowerCase() === share.toLowerCase()
  );
}
function yieldDepositFundingToken(target) {
  return target.deployment.nativeMode ? internal_exports.NATIVE_ASSET_ADDRESS : target.deployment.underlying;
}
async function prepareYieldSwapDeposit(target, budget, headroomPpm, recipient) {
  const sized = await target.deposit.sizeSharesForBudget(budget, headroomPpm);
  const sizing = {
    value: sized.shares,
    maxUnderlyingIn: sized.maxUnderlyingIn,
    fundingSource: "executor"
  };
  const prepared = recipient ? recipient.noteAddressHash ? await target.deposit.prepareYieldDepositFor({
    ...sizing,
    noteAddressHash: recipient.noteAddressHash,
    noteData: recipient.noteData,
    depositSecret: recipient.depositSecret
  }) : await target.deposit.prepareYieldDepositFor({
    ...sizing,
    discoveryData: recipient.discoveryData
  }) : await target.deposit.prepareYieldDeposit(sizing);
  return {
    pendingNote: prepared.pendingNote,
    depositTx: prepared.depositTx,
    approvalTxs: [],
    approvalTx: null,
    noteSecret: prepared.noteSecret
  };
}
function assertYieldDepositMatches(target, result, budget) {
  const { deployment } = target;
  const { depositTx, pendingNote } = result;
  if (depositTx.to.toLowerCase() !== deployment.ppRouter.toLowerCase()) {
    throw new internal_exports.InvalidTransactParams(
      "Yield deposit target does not match the configured router."
    );
  }
  let signals;
  let cap;
  try {
    if (deployment.nativeMode) {
      const decoded = viem.decodeFunctionData({
        abi: PP_ROUTER_DEPOSIT_NATIVE_ABI,
        data: depositTx.data
      });
      signals = decoded.args[0].pubSignals;
      cap = BigInt(depositTx.value);
    } else {
      const decoded = viem.decodeFunctionData({
        abi: PP_ROUTER_DEPOSIT_ABI,
        data: depositTx.data
      });
      signals = decoded.args[0].pubSignals;
      cap = decoded.args[3];
      if (BigInt(depositTx.value) !== 0n) throw new Error("ERC-20 deposit carries native value.");
    }
  } catch {
    throw new internal_exports.InvalidTransactParams(
      "Yield deposit calldata or native value does not match the configured router mode."
    );
  }
  if (signals[1] !== BigInt(deployment.ppUSDC) || signals[1] !== BigInt(pendingNote.tokenId) || signals[2] !== BigInt(pendingNote.value)) {
    throw new internal_exports.InvalidTransactParams("Yield deposit proof does not match the share note.");
  }
  if (cap <= 0n || budget !== void 0 && cap !== budget) {
    throw new internal_exports.InvalidTransactParams("Yield deposit cap does not match totalDepositCost.");
  }
}
function toYieldSwapDepositTarget(target) {
  return {
    chainId: target.chainId,
    shareToken: target.deployment.ppUSDC,
    router: target.deployment.ppRouter,
    fundingToken: yieldDepositFundingToken(target),
    sizeSharesForBudget: (budget, headroomPpm) => target.deposit.sizeSharesForBudget(budget, headroomPpm),
    prepareSwapDeposit: (budget, headroomPpm, recipient) => prepareYieldSwapDeposit(target, budget, headroomPpm, recipient),
    assertDepositMatches: (result, budget) => assertYieldDepositMatches(target, result, budget)
  };
}

// src/index.ts
__reExport(index_exports, external_exports);

exports.ASPRegistryInteractor = ASPRegistryInteractor;
exports.CryptoService = CryptoService;
exports.DEPLOYMENTS = DEPLOYMENTS;
exports.DEPOSIT_SHARES_DISCOUNT_BPS = DEPOSIT_SHARES_DISCOUNT_BPS;
exports.DEPOSIT_SLIPPAGE_BPS = DEPOSIT_SLIPPAGE_BPS;
exports.EIP1193WalletInteractor = EIP1193WalletInteractor;
exports.ENTRYPOINT_DEPOSIT_ABI = ENTRYPOINT_DEPOSIT_ABI;
exports.EvmAddressEqualityComparator = EvmAddressEqualityComparator;
exports.EvmAddressFieldConverter = EvmAddressFieldConverter;
exports.EvmContextHashService = EvmContextHashService;
exports.EvmEntrypointChainAdapter = EvmEntrypointChainAdapter;
exports.EvmKeystoreChainAdapter = EvmKeystoreChainAdapter;
exports.EvmNoteDiscoveryService = EvmNoteDiscoveryService;
exports.EvmPayoutRoutingCodec = EvmPayoutRoutingCodec;
exports.EvmPoolSession = EvmPoolSession;
exports.EvmPoolSessionYieldDeposit = EvmPoolSessionYieldDeposit;
exports.EvmPoolSessionYieldEarned = EvmPoolSessionYieldEarned;
exports.EvmPoolSessionYieldWithdraw = EvmPoolSessionYieldWithdraw;
exports.EvmPoolVaultChainAdapter = EvmPoolVaultChainAdapter;
exports.EvmPreparedTxVerifier = EvmPreparedTxVerifier;
exports.EvmRelayBatchCodec = EvmRelayBatchCodec;
exports.EvmSwapChainAdapter = EvmSwapChainAdapter;
exports.EvmYieldRouterCodec = EvmYieldRouterCodec;
exports.LIFI_EXECUTOR_SCREENING_ABI = LIFI_EXECUTOR_SCREENING_ABI;
exports.LIFI_NATIVE_TOKEN_ADDRESS = LIFI_NATIVE_TOKEN_ADDRESS;
exports.LOCAL_FORK_YIELD_DEPLOYMENT = LOCAL_FORK_YIELD_DEPLOYMENT;
exports.LiFiSwapQuoteProvider = LiFiSwapQuoteProvider;
exports.PAYOUT_ROUTING_ABI = PAYOUT_ROUTING_ABI;
exports.PAYOUT_ROUTING_ARRAY_ABI = PAYOUT_ROUTING_ARRAY_ABI;
exports.PPRouterInteractor = PPRouterInteractor;
exports.PPYieldTokenInteractor = PPYieldTokenInteractor;
exports.PPYieldTokenZapInteractor = PPYieldTokenZapInteractor;
exports.PP_RELAY_BATCH_ABI = PP_RELAY_BATCH_ABI;
exports.PP_ROUTER_ABI = PP_ROUTER_ABI;
exports.PP_ROUTER_DEPOSIT_ABI = PP_ROUTER_DEPOSIT_ABI;
exports.PP_ROUTER_DEPOSIT_NATIVE_ABI = PP_ROUTER_DEPOSIT_NATIVE_ABI;
exports.PP_ROUTER_WITHDRAW_ABI = PP_ROUTER_WITHDRAW_ABI;
exports.PP_YIELD_TOKEN_ABI = PP_YIELD_TOKEN_ABI;
exports.PP_YIELD_TOKEN_REDEEM_ABI = PP_YIELD_TOKEN_REDEEM_ABI;
exports.PP_YIELD_TOKEN_ZAP_REDEEM_ABI = PP_YIELD_TOKEN_ZAP_REDEEM_ABI;
exports.PoolSessionBuilder = PoolSessionBuilder;
exports.ProofService = ProofService;
exports.RELAY_SWAP_ROUTING_ABI = RELAY_SWAP_ROUTING_ABI;
exports.RelayerInteractor = RelayerInteractor;
exports.SEPOLIA_CHAIN_ID = SEPOLIA_CHAIN_ID;
exports.ViemRPCInteractor = ViemRPCInteractor;
exports.ViemWalletInteractor = ViemWalletInteractor;
exports.YIELD_DEPLOYMENTS = YIELD_DEPLOYMENTS;
exports.YIELD_DISPLAY_BADGE = YIELD_DISPLAY_BADGE;
exports.YIELD_DISPLAY_SYMBOL = YIELD_DISPLAY_SYMBOL;
exports.ZAP_SUPPLY_BUFFER_UNITS = ZAP_SUPPLY_BUFFER_UNITS;
exports.assertDepositEmbeddedInLiFiCalldata = assertDepositEmbeddedInLiFiCalldata;
exports.assertYieldDepositMatches = assertYieldDepositMatches;
exports.canonicalTokenAddress = canonicalTokenAddress;
exports.createEvmEntrypointInteractor = createEvmEntrypointInteractor;
exports.createEvmKeystoreInteractor = createEvmKeystoreInteractor;
exports.createEvmPoolSession = createEvmPoolSession;
exports.createEvmPoolVaultInteractor = createEvmPoolVaultInteractor;
exports.decodeStargateDestBudget = decodeStargateDestBudget;
exports.getYieldDeployment = getYieldDeployment;
exports.isLiFiExecutor = isLiFiExecutor;
exports.isLiFiExecutorCall = isLiFiExecutorCall;
exports.isPpUsdcSymbol = isPpUsdcSymbol;
exports.isSameToken = isSameToken;
exports.isYieldToken = isYieldToken;
exports.prepareYieldSwapDeposit = prepareYieldSwapDeposit;
exports.relaySwapsAddressFromDetails = relaySwapsAddressFromDetails;
exports.relayerInfoFromDetails = relayerInfoFromDetails;
exports.toYieldDeploymentConfig = toYieldDeploymentConfig;
exports.toYieldSwapDepositTarget = toYieldSwapDepositTarget;
exports.yieldDeploymentsFromDetails = yieldDeploymentsFromDetails;
exports.yieldDepositFundingToken = yieldDepositFundingToken;
exports.yieldDepositTargetFor = yieldDepositTargetFor;
Object.keys(core_sdk_star2).forEach(function (k) {
  if (k !== 'default' && !Object.prototype.hasOwnProperty.call(exports, k)) Object.defineProperty(exports, k, {
    enumerable: true,
    get: function () { return core_sdk_star2[k]; }
  });
});
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map