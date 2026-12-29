'use strict';

// src/errors/BatchWithdraw.ts
var BatchWithdrawBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "BatchWithdrawBaseError";
  }
};
var AssetNotRelayable = class extends BatchWithdrawBaseError {
  /** Both the cap and the relay cost are quoted in the asset being withdrawn. */
  amounts;
  /**
   * @param maxRelayFee - The asset's configured nominal cap.
   * @param relayCost - The relay cost the cap fails to cover.
   */
  constructor(maxRelayFee, relayCost) {
    super(
      `Asset not relayable: maxRelayFee ${maxRelayFee} is below the relay cost ${relayCost}`
    );
    this.name = "AssetNotRelayable";
    this.amounts = {
      code: "assetNotRelayable",
      side: "spent",
      values: { maxRelayFee: BigInt(maxRelayFee), relayCost: BigInt(relayCost) }
    };
  }
};
var InfeasibleBatchFee = class extends BatchWithdrawBaseError {
  /** A batch is single-asset, so the fee and the item amount share the spent token. */
  amounts;
  /**
   * @param fee - The computed per-item fee.
   * @param amountOut - The item's withdrawn amount, which cannot cover the fee.
   */
  constructor(fee, amountOut) {
    super(`Item fee ${fee} exceeds its withdrawn amount ${amountOut}`);
    this.name = "InfeasibleBatchFee";
    this.amounts = {
      code: "infeasibleBatchFee",
      side: "spent",
      values: { fee: BigInt(fee), amountOut: BigInt(amountOut) }
    };
  }
};

// src/services/poolSessions/computeBatchFees.ts
function computeBatchItemFee(args) {
  const { relayCost, feeBps, flatFee, amountOut, maxRelayFee } = args;
  const variableFee = feeBps > 0n ? amountOut * feeBps / 10000n : flatFee;
  const rawFee = relayCost + variableFee;
  let fee;
  if (maxRelayFee === 0n) {
    fee = rawFee;
  } else if (maxRelayFee < relayCost) {
    throw new AssetNotRelayable(maxRelayFee.toString(), relayCost.toString());
  } else {
    fee = rawFee < maxRelayFee ? rawFee : maxRelayFee;
  }
  if (fee > amountOut) {
    throw new InfeasibleBatchFee(fee.toString(), amountOut.toString());
  }
  return fee;
}
function computeBatchFees(args) {
  const { relayCost, feeBps, flatFee, amountOuts, maxRelayFee } = args;
  return amountOuts.map(
    (amountOut) => computeBatchItemFee({ relayCost, feeBps, flatFee, amountOut, maxRelayFee })
  );
}

// src/constant/BatchWithdraw.ts
var MAX_BATCH = 10;

exports.MAX_BATCH = MAX_BATCH;
exports.computeBatchFees = computeBatchFees;
exports.computeBatchItemFee = computeBatchItemFee;
//# sourceMappingURL=batchFee.cjs.map
//# sourceMappingURL=batchFee.cjs.map