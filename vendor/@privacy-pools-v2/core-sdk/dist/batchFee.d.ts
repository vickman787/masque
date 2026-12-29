/** Inputs for computing one batch item's standalone (normal single-tx) fee. */
interface ComputeBatchItemFeeArgs {
    /** The single-tx relay gas cost, converted to token units (same for every item). */
    relayCost: bigint;
    /** The proportional fee rate in basis points; `0` selects the flat-fee model. */
    feeBps: bigint;
    /** The flat fee, in token units; used only when `feeBps === 0`. */
    flatFee: bigint;
    /** This item's withdrawn value (its `amountOut`). */
    amountOut: bigint;
    /** The per-item nominal maximum relay fee cap (asset `maxRelayFee`); `0` = no maximum (uncapped). */
    maxRelayFee: bigint;
}
/** Inputs for computing every batch item's standalone fee, in selection order. */
type ComputeBatchFeesArgs = Omit<ComputeBatchItemFeeArgs, "amountOut"> & {
    /** Each item's withdrawn value (its `amountOut`), in selection order. */
    amountOuts: bigint[];
};
/**
 * Computes the fee a single batch item pays as if it were a STANDALONE withdrawal:
 * `min(maxRelayFee, relayCost + (feeBps > 0 ? amountOut·feeBps/10000 : flatFee))`.
 *
 * This mirrors the relayer's single-tx fee math byte-for-byte (`applyBPS` floor +
 * `capFee` min), so a relayer that cherry-picks and submits one proof of a batch
 * via the single `relay()` earns only the fair per-item fee — it can never
 * re-concentrate the whole batch fee onto one item.
 *
 * @param args - The shared relay cost / fee model plus this item's `amountOut`.
 * @returns The fee this item pays, in token units.
 * @throws {AssetNotRelayable} When a nonzero `maxRelayFee` is below `relayCost`.
 * @throws {InfeasibleBatchFee} When the computed fee exceeds the item's own `amountOut`.
 */
declare function computeBatchItemFee(args: ComputeBatchItemFeeArgs): bigint;
/**
 * Maps {@link computeBatchItemFee} over every item so each pays its own
 * standalone single-tx fee. The sum of the returned values is the batch total.
 *
 * @param args - The shared relay cost / fee model plus the per-item `amountOuts`.
 * @returns The fee for each item, in the same order as `amountOuts`.
 * @throws {InfeasibleBatchFee} When any item's fee exceeds its own `amountOut`.
 */
declare function computeBatchFees(args: ComputeBatchFeesArgs): bigint[];

/**
 * Maximum number of transacts (single-label note groups) a single batch
 * withdrawal may contain.
 *
 * This value MUST match the relay contract's `MAX_BATCH` (the contract sums and
 * caps per-item fees over exactly this many items) and MUST stay strictly below
 * the pool's `rootHistorySize`: every item proves against a state root that has
 * to remain in the pool's root history when the batch settles, so a batch larger
 * than the history window could have an early item's root evicted before the
 * batch lands and revert on-chain.
 */
declare const MAX_BATCH = 10;

export { type ComputeBatchFeesArgs, type ComputeBatchItemFeeArgs, MAX_BATCH, computeBatchFees, computeBatchItemFee };
