'use strict';

var secp256k1_js = require('@noble/curves/secp256k1.js');
var sha3_js = require('@noble/hashes/sha3.js');
var viem = require('viem');

// src/stealth/derive.ts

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
var StealthAddressUnsupportedSchemeError = class extends StealthAddressError {
  constructor(received) {
    super(
      `Unsupported stealth scheme id 0x${received.toString(16)}. Recognised schemes: canonical (0x0001), FluidKey (0xfffe).`
    );
    this.name = "StealthAddressUnsupportedSchemeError";
  }
};
var StealthAddressSchemeMismatchError = class extends StealthAddressError {
  constructor(metaScheme, argScheme) {
    super(
      `Scheme mismatch: meta-address declares scheme 0x${metaScheme.toString(16)} but caller passed scheme 0x${argScheme.toString(16)}. STLTH-19 forbids cross-scheme dispatch. Pass the matching schemeId.`
    );
    this.name = "StealthAddressSchemeMismatchError";
  }
};
var StealthAddressAnnouncementError = class extends StealthAddressError {
  constructor(message) {
    super(message);
    this.name = "StealthAddressAnnouncementError";
  }
};
var StealthAddressScanIntegrityError = class extends StealthAddressError {
  constructor(message) {
    super(message);
    this.name = "StealthAddressScanIntegrityError";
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
var bigIntToBytes = (value, width) => {
  if (value < 0n) {
    throw new StealthAddressDeriveError("bigIntToBytes: negative not supported");
  }
  const out = new Uint8Array(width);
  let n = value;
  for (let i = width - 1; i >= 0; i--) {
    out[i] = Number(n & 0xffn);
    n >>= 8n;
  }
  if (n !== 0n) {
    throw new StealthAddressDeriveError(`bigIntToBytes: value overflows ${width} bytes`);
  }
  return out;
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
var asScalar32 = (hex) => {
  assertBranded(hex, 32, "Scalar32");
  return hex.toLowerCase();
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
var VIEW_TAG_BYTES = 1;
var computeViewTag = (sharedHash) => {
  if (sharedHash.length !== 32) {
    throw new StealthAddressDeriveError(
      `viewTag input must be 32 bytes (keccak256 output), got ${sharedHash.length}`
    );
  }
  return sharedHash[0];
};
var encodeViewTagAsMetadata = (viewTag) => {
  if (!Number.isInteger(viewTag) || viewTag < 0 || viewTag > 255) {
    throw new StealthAddressDeriveError(
      `viewTag must be an integer in [0, 256), got ${viewTag}`
    );
  }
  return `0x${viewTag.toString(16).padStart(2, "0")}`;
};

// src/stealth/derive-canonical.ts
var SECP256K1_ORDER = secp256k1_js.secp256k1.Point.CURVE().n;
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
var deriveStealthAddressCanonical = (metaAddress, ephemeral) => {
  const ephPubBytes = hexToBytes(ephemeral.publicKey);
  if (ephPubBytes.length !== 33 || ephPubBytes[0] !== 2 && ephPubBytes[0] !== 3) {
    throw new StealthAddressDeriveError(
      `canonical ephemeral pubkey must be 33-byte compressed, got len=${ephPubBytes.length}`
    );
  }
  const expectedEphPubBytes = secp256k1_js.secp256k1.getPublicKey(
    hexToBytes(ephemeral.privateKey),
    /* compressed */
    true
  );
  if (expectedEphPubBytes.length !== ephPubBytes.length || !expectedEphPubBytes.every((b, i) => b === ephPubBytes[i])) {
    throw new StealthAddressDeriveError(
      "canonical ephemeral keypair mismatch: publicKey is not derived from privateKey"
    );
  }
  const sharedHash = computeCanonicalSharedHash(ephemeral.privateKey, metaAddress.viewingPubKey);
  const hashScalar = bytesToBigInt(sharedHash) % SECP256K1_ORDER;
  if (hashScalar === 0n) {
    throw new StealthAddressDeriveError("canonical: derived scalar is zero");
  }
  const hashPoint = secp256k1_js.secp256k1.Point.BASE.multiply(hashScalar);
  const spendingPoint = secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(metaAddress.spendingPubKey));
  const stealthPoint = spendingPoint.add(hashPoint);
  stealthPoint.assertValidity();
  const stealthUncompressedBytes = stealthPoint.toBytes(false);
  const stealthAddress = uncompressedPubKeyToEvmAddress(stealthUncompressedBytes);
  const viewTag = computeViewTag(sharedHash);
  const announcement = {
    schemeId: SCHEME_CANONICAL,
    stealthAddress,
    ephemeralPubKey: ephemeral.publicKey,
    viewTag
  };
  return { stealthAddress, announcement };
};
var SECP256K1_ORDER2 = secp256k1_js.secp256k1.Point.CURVE().n;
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
var deriveStealthAddressFluidKey = (metaAddress, ephemeral) => {
  const ephPubBytes = hexToBytes(ephemeral.publicKey);
  if (ephPubBytes.length !== 65 || ephPubBytes[0] !== 4) {
    throw new StealthAddressDeriveError(
      `FluidKey ephemeral pubkey must be 65-byte uncompressed, got len=${ephPubBytes.length}`
    );
  }
  const sharedHash = computeFluidKeySharedHash(ephemeral.privateKey, metaAddress.spendingPubKey);
  const scalar = bytesToBigInt(sharedHash) % SECP256K1_ORDER2;
  if (scalar === 0n) {
    throw new StealthAddressDeriveError("FluidKey: derived scalar is zero");
  }
  const spendingPoint = secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(metaAddress.spendingPubKey));
  const stealthPoint = spendingPoint.multiply(scalar);
  stealthPoint.assertValidity();
  const stealthAddress = uncompressedPubKeyToEvmAddress(stealthPoint.toBytes(false));
  const viewTag = computeViewTag(sharedHash);
  const announcement = {
    schemeId: SCHEME_FLUIDKEY,
    stealthAddress,
    ephemeralPubKey: ephemeral.publicKey,
    viewTag
  };
  return { stealthAddress, announcement };
};

// src/stealth/internal/entropy.ts
var getRandomValuesBound = typeof globalThis !== "undefined" && "crypto" in globalThis && globalThis.crypto != null && typeof globalThis.crypto.getRandomValues === "function" ? globalThis.crypto.getRandomValues.bind(globalThis.crypto) : null;
var csprngBytes = (byteLength) => {
  if (!Number.isInteger(byteLength) || byteLength <= 0 || byteLength > 1024) {
    throw new StealthAddressDeriveError(
      `csprngBytes: byteLength must be a positive integer <= 1024, got ${byteLength}`
    );
  }
  if (getRandomValuesBound == null) {
    throw new StealthAddressDeriveError(
      "csprngBytes: no CSPRNG available. globalThis.crypto.getRandomValues was missing at module load. STLTH-13 forbids deterministic fallback. Stealth derivation refused."
    );
  }
  const out = new Uint8Array(byteLength);
  getRandomValuesBound(out);
  return out;
};

// src/stealth/derive.ts
var SECP256K1_ORDER3 = secp256k1_js.secp256k1.Point.CURVE().n;
var generateEphemeralKeyPair = (scheme) => {
  while (true) {
    const priv = csprngBytes(32);
    const scalar = bytesToBigInt(priv);
    if (scalar > 0n && scalar < SECP256K1_ORDER3) {
      switch (scheme) {
        case SCHEME_CANONICAL: {
          const pub = secp256k1_js.secp256k1.getPublicKey(
            priv,
            /* compressed */
            true
          );
          return {
            privateKey: asScalar32(bytesToHex(priv)),
            publicKey: asCompressedPubKey(bytesToHex(pub))
          };
        }
        case SCHEME_FLUIDKEY: {
          const pub = secp256k1_js.secp256k1.getPublicKey(
            priv,
            /* compressed */
            false
          );
          return {
            privateKey: asScalar32(bytesToHex(priv)),
            publicKey: asUncompressedPubKey(bytesToHex(pub))
          };
        }
        default:
          return assertNever(scheme);
      }
    }
  }
};
var deriveStealthAddress = (metaAddress, ephemeral, schemeId) => {
  if (schemeId !== SCHEME_CANONICAL && schemeId !== SCHEME_FLUIDKEY) {
    throw new StealthAddressUnsupportedSchemeError(schemeId);
  }
  if (metaAddress.scheme !== schemeId) {
    throw new StealthAddressSchemeMismatchError(metaAddress.scheme, schemeId);
  }
  switch (metaAddress.scheme) {
    case SCHEME_CANONICAL:
      return deriveStealthAddressCanonical(metaAddress, ephemeral);
    case SCHEME_FLUIDKEY:
      return deriveStealthAddressFluidKey(metaAddress, ephemeral);
    default:
      return assertNever(metaAddress);
  }
};
var deriveStealthSharedSecret = (metaAddress, ephemeral, schemeId) => {
  if (schemeId !== SCHEME_CANONICAL && schemeId !== SCHEME_FLUIDKEY) {
    throw new StealthAddressUnsupportedSchemeError(schemeId);
  }
  if (metaAddress.scheme !== schemeId) {
    throw new StealthAddressSchemeMismatchError(metaAddress.scheme, schemeId);
  }
  switch (metaAddress.scheme) {
    case SCHEME_CANONICAL:
      return computeCanonicalSharedHash(ephemeral.privateKey, metaAddress.viewingPubKey);
    case SCHEME_FLUIDKEY:
      return computeFluidKeySharedHash(ephemeral.privateKey, metaAddress.spendingPubKey);
    default:
      return assertNever(metaAddress);
  }
};

// src/stealth/depositPayload.ts
var encodeStealthDepositPayload = (payload) => {
  if (!Number.isInteger(payload.viewTag) || payload.viewTag < 0 || payload.viewTag > 255) {
    throw new StealthAddressDeriveError(
      `viewTag must be an integer in [0, 256), got ${payload.viewTag}`
    );
  }
  const ephemeralBytes = hexToBytes(payload.ephemeralPubKey);
  if (ephemeralBytes.length > 255) {
    throw new StealthAddressDeriveError(
      `ephemeralPubKey too long to length-prefix: ${ephemeralBytes.length} bytes`
    );
  }
  const secretBytes = hexToBytes(payload.encryptedNoteSecret);
  const out = new Uint8Array(2 + 1 + ephemeralBytes.length + 1 + secretBytes.length);
  out[0] = payload.schemeId >> 8 & 255;
  out[1] = payload.schemeId & 255;
  out[2] = ephemeralBytes.length;
  out.set(ephemeralBytes, 3);
  out[3 + ephemeralBytes.length] = payload.viewTag;
  out.set(secretBytes, 3 + ephemeralBytes.length + 1);
  return bytesToHex(out);
};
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
var scanAnnouncementCanonical = (announcement, viewingPrivateKey, spendingPublicKey) => {
  const candidateAddress = deriveCandidateCanonical(
    announcement.ephemeralPubKey,
    announcement.viewTag,
    viewingPrivateKey,
    spendingPublicKey
  );
  return candidateAddress?.toLowerCase() === announcement.stealthAddress.toLowerCase() ? candidateAddress : null;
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
var deriveStealthPrivateKeyCanonical = (announcement, viewingPrivateKey, spendingPrivateKey) => {
  const sharedHash = computeCanonicalSharedHash(viewingPrivateKey, announcement.ephemeralPubKey);
  const k = bytesToBigInt(sharedHash) % SECP256K1_ORDER4;
  if (k === 0n) {
    throw new StealthAddressDeriveError("canonical derive priv: hash scalar is zero");
  }
  const spendingScalar = bytesToBigInt(hexToBytes(spendingPrivateKey));
  const stealthScalar = (spendingScalar + k) % SECP256K1_ORDER4;
  if (stealthScalar === 0n) {
    throw new StealthAddressDeriveError("canonical derive priv: stealth scalar is zero");
  }
  const stealthPriv = asScalar32(bytesToHex(bigIntToBytes(stealthScalar, 32)));
  const stealthPub = secp256k1_js.secp256k1.getPublicKey(
    hexToBytes(stealthPriv),
    /* compressed */
    false
  );
  const recoveredAddress = uncompressedPubKeyToEvmAddress(stealthPub);
  if (recoveredAddress.toLowerCase() !== announcement.stealthAddress.toLowerCase()) {
    throw new StealthAddressScanIntegrityError(
      `canonical derived stealth private key does not control announced address; derived=${recoveredAddress}, announced=${announcement.stealthAddress}.`
    );
  }
  return stealthPriv;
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
var scanAnnouncementFluidKey = (announcement, spendingPrivateKey) => {
  const candidateAddress = deriveCandidateFluidKey(
    announcement.ephemeralPubKey,
    announcement.viewTag,
    spendingPrivateKey
  );
  return candidateAddress?.toLowerCase() === announcement.stealthAddress.toLowerCase() ? candidateAddress : null;
};
var scanDepositPayloadFluidKey = (ephemeralPubKey, viewTag, spendingPrivateKey) => {
  const stealthAddress = deriveCandidateFluidKey(ephemeralPubKey, viewTag, spendingPrivateKey);
  if (!stealthAddress) return null;
  const sharedHash = computeFluidKeySharedHash(spendingPrivateKey, ephemeralPubKey);
  return { stealthAddress, sharedHash };
};
var deriveStealthPrivateKeyFluidKey = (announcement, spendingPrivateKey) => {
  const sharedHash = computeFluidKeySharedHash(spendingPrivateKey, announcement.ephemeralPubKey);
  const k = bytesToBigInt(sharedHash) % SECP256K1_ORDER5;
  if (k === 0n) {
    throw new StealthAddressDeriveError("FluidKey derive priv: hash scalar is zero");
  }
  const spendingScalar = bytesToBigInt(hexToBytes(spendingPrivateKey));
  const stealthScalar = spendingScalar * k % SECP256K1_ORDER5;
  if (stealthScalar === 0n) {
    throw new StealthAddressDeriveError("FluidKey derive priv: stealth scalar is zero");
  }
  const stealthPriv = asScalar32(bytesToHex(bigIntToBytes(stealthScalar, 32)));
  const stealthPub = secp256k1_js.secp256k1.getPublicKey(
    hexToBytes(stealthPriv),
    /* compressed */
    false
  );
  const recoveredAddress = uncompressedPubKeyToEvmAddress(stealthPub);
  if (recoveredAddress.toLowerCase() !== announcement.stealthAddress.toLowerCase()) {
    throw new StealthAddressScanIntegrityError(
      `FluidKey derived stealth private key does not control announced address; derived=${recoveredAddress}, announced=${announcement.stealthAddress}.`
    );
  }
  return stealthPriv;
};

// src/stealth/scan.ts
var scanAnnouncement = (announcement, credentials) => {
  if (announcement.schemeId !== credentials.scheme) {
    throw new StealthAddressSchemeMismatchError(announcement.schemeId, credentials.scheme);
  }
  try {
    switch (credentials.scheme) {
      case SCHEME_CANONICAL:
        return scanAnnouncementCanonical(
          announcement,
          credentials.viewingPrivateKey,
          credentials.spendingPublicKey
        );
      case SCHEME_FLUIDKEY:
        return scanAnnouncementFluidKey(
          announcement,
          credentials.spendingPrivateKey
        );
      default:
        return assertNever(credentials);
    }
  } catch {
    return null;
  }
};
var recoverStealthSharedSecret = (announcement, credentials) => {
  if (announcement.schemeId !== credentials.scheme) {
    throw new StealthAddressSchemeMismatchError(announcement.schemeId, credentials.scheme);
  }
  switch (credentials.scheme) {
    case SCHEME_CANONICAL:
      return computeCanonicalSharedHash(
        credentials.viewingPrivateKey,
        announcement.ephemeralPubKey
      );
    case SCHEME_FLUIDKEY:
      return computeFluidKeySharedHash(
        credentials.spendingPrivateKey,
        announcement.ephemeralPubKey
      );
    default:
      return assertNever(credentials);
  }
};
var deriveStealthPrivateKey = (announcement, credentials) => {
  if (announcement.schemeId !== credentials.scheme) {
    throw new StealthAddressSchemeMismatchError(announcement.schemeId, credentials.scheme);
  }
  switch (credentials.scheme) {
    case SCHEME_CANONICAL:
      return deriveStealthPrivateKeyCanonical(
        announcement,
        credentials.viewingPrivateKey,
        credentials.spendingPrivateKey
      );
    case SCHEME_FLUIDKEY:
      return deriveStealthPrivateKeyFluidKey(
        announcement,
        credentials.spendingPrivateKey
      );
    default:
      return assertNever(credentials);
  }
};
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

// src/stealth/constants.ts
var CANONICAL_ANNOUNCER_ADDRESS = "0x55649e01b5df198d18d95b5cc5051630cfd45564";
var assertCanonicalAnnouncer = (announcer) => {
  if (announcer.toLowerCase() !== CANONICAL_ANNOUNCER_ADDRESS.toLowerCase()) {
    throw new StealthAddressAnnouncementError(
      `STLTH-20: announcer address must be the canonical EIP-5564 deployment (${CANONICAL_ANNOUNCER_ADDRESS}); got ${announcer}. Targeting any other Announcer narrows the anonymity set and is refused by the SDK.`
    );
  }
};

// src/stealth/announce.ts
var ERC5564_ANNOUNCE_ABI = [
  {
    type: "function",
    name: "announce",
    stateMutability: "nonpayable",
    inputs: [
      { name: "schemeId", type: "uint256" },
      { name: "stealthAddress", type: "address" },
      { name: "ephemeralPubKey", type: "bytes" },
      { name: "metadata", type: "bytes" }
    ],
    outputs: []
  }
];
var buildAnnounceCalldata = (announcement) => {
  try {
    secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(announcement.ephemeralPubKey)).assertValidity();
  } catch (e) {
    throw new StealthAddressDeriveError(
      `ephemeralPubKey is not a valid secp256k1 point: ${e.message}`
    );
  }
  const metadata = encodeViewTagAsMetadata(announcement.viewTag);
  const data = viem.encodeFunctionData({
    abi: ERC5564_ANNOUNCE_ABI,
    functionName: "announce",
    args: [
      BigInt(announcement.schemeId),
      announcement.stealthAddress,
      announcement.ephemeralPubKey,
      metadata
    ]
  });
  return data;
};
var buildAnnounceCall = (announcement, announcerAddress) => {
  assertCanonicalAnnouncer(announcerAddress);
  return {
    to: announcerAddress,
    data: buildAnnounceCalldata(announcement)
  };
};

// src/stealth/bundle.ts
var composeWithdrawalBundle = (withdrawCall, announcement, announcerAddress) => {
  if (withdrawCall.declaredDestination.toLowerCase() !== announcement.stealthAddress.toLowerCase()) {
    throw new StealthAddressAnnouncementError(
      `STLTH-18 binding violation: withdrawal destination (${withdrawCall.declaredDestination}) does not equal announcement stealth address (${announcement.stealthAddress}). Refusing to compose a bundle whose announcement and destination are decoupled.`
    );
  }
  return {
    withdraw: { to: withdrawCall.to, data: withdrawCall.data },
    announce: buildAnnounceCall(announcement, announcerAddress)
  };
};

// src/stealth/discoveryBinding.ts
var verifyAnnouncementBindsToWithdrawal = (announcementTxHash, announcement, withdrawalsInSameTx) => {
  const txLower = announcementTxHash.toLowerCase();
  for (const w of withdrawalsInSameTx) {
    if (w.txHash.toLowerCase() !== txLower) {
      throw new StealthAddressAnnouncementError(
        `verifyAnnouncementBindsToWithdrawal: withdrawal from tx ${w.txHash} does not belong to announcement tx ${announcementTxHash}. Caller must filter withdrawals by tx hash before passing them in.`
      );
    }
  }
  const announced = announcement.stealthAddress.toLowerCase();
  for (const w of withdrawalsInSameTx) {
    if (w.destination.toLowerCase() === announced) return true;
  }
  return false;
};
var resolveRecipient = (identifier) => {
  switch (identifier.kind) {
    case "raw": {
      const spendingPubKey = asUncompressedPubKey(
        identifier.spendingPubKey
      );
      try {
        secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(spendingPubKey)).assertValidity();
      } catch (e) {
        throw new StealthAddressDeriveError(
          `resolveRecipient (raw): spending pub key is not a valid secp256k1 point: ${e.message}`
        );
      }
      return { scheme: SCHEME_FLUIDKEY, spendingPubKey };
    }
    case "canonical": {
      const spendingPubKey = asCompressedPubKey(identifier.spendingPubKey);
      const viewingPubKey = asCompressedPubKey(identifier.viewingPubKey);
      for (const [label, key] of [
        ["spending", spendingPubKey],
        ["viewing", viewingPubKey]
      ]) {
        try {
          secp256k1_js.secp256k1.Point.fromBytes(hexToBytes(key)).assertValidity();
        } catch (e) {
          throw new StealthAddressDeriveError(
            `resolveRecipient (canonical): ${label} pub key is not a valid secp256k1 point: ${e.message}`
          );
        }
      }
      return { scheme: SCHEME_CANONICAL, spendingPubKey, viewingPubKey };
    }
    default: {
      const _exhaustive = identifier;
      throw new StealthAddressDeriveError(
        `resolveRecipient: unsupported identifier kind "${String(_exhaustive.kind)}"`
      );
    }
  }
};

// src/stealth/withdraw.ts
var prepareStealthWithdrawal = async (request) => {
  const metaAddress = resolveRecipient(request.recipient);
  const scheme = request.schemeId ?? metaAddress.scheme;
  const ephemeral = generateEphemeralKeyPair(scheme);
  const { stealthAddress, announcement } = deriveStealthAddress(metaAddress, ephemeral, scheme);
  const withdrawCall = await request.generateWithdrawCall(stealthAddress);
  return composeWithdrawalBundle(
    {
      to: withdrawCall.to,
      data: withdrawCall.data,
      declaredDestination: stealthAddress
    },
    announcement,
    request.announcerAddress
  );
};

// src/stealth/relayBridge.ts
var toStealthAnnouncementFields = (derivation) => {
  const { stealthAddress, announcement } = derivation;
  return {
    schemeId: `0x${announcement.schemeId.toString(16)}`,
    stealthAddress,
    ephemeralPubKey: announcement.ephemeralPubKey,
    metadata: encodeViewTagAsMetadata(
      announcement.viewTag
    )
  };
};

exports.CANONICAL_ANNOUNCER_ADDRESS = CANONICAL_ANNOUNCER_ADDRESS;
exports.ERC5564_ANNOUNCE_ABI = ERC5564_ANNOUNCE_ABI;
exports.SCHEME_CANONICAL = SCHEME_CANONICAL;
exports.SCHEME_FLUIDKEY = SCHEME_FLUIDKEY;
exports.StealthAddressAnnouncementError = StealthAddressAnnouncementError;
exports.StealthAddressDeriveError = StealthAddressDeriveError;
exports.StealthAddressError = StealthAddressError;
exports.StealthAddressScanIntegrityError = StealthAddressScanIntegrityError;
exports.StealthAddressSchemeMismatchError = StealthAddressSchemeMismatchError;
exports.StealthAddressUnsupportedSchemeError = StealthAddressUnsupportedSchemeError;
exports.VIEW_TAG_BYTES = VIEW_TAG_BYTES;
exports.assertCanonicalAnnouncer = assertCanonicalAnnouncer;
exports.assertNever = assertNever;
exports.buildAnnounceCall = buildAnnounceCall;
exports.composeWithdrawalBundle = composeWithdrawalBundle;
exports.computeViewTag = computeViewTag;
exports.decodeStealthDepositPayload = decodeStealthDepositPayload;
exports.deriveStealthAddress = deriveStealthAddress;
exports.deriveStealthPrivateKey = deriveStealthPrivateKey;
exports.deriveStealthSharedSecret = deriveStealthSharedSecret;
exports.encodeStealthDepositPayload = encodeStealthDepositPayload;
exports.encodeViewTagAsMetadata = encodeViewTagAsMetadata;
exports.generateEphemeralKeyPair = generateEphemeralKeyPair;
exports.prepareStealthWithdrawal = prepareStealthWithdrawal;
exports.recoverStealthSharedSecret = recoverStealthSharedSecret;
exports.resolveRecipient = resolveRecipient;
exports.scanAnnouncement = scanAnnouncement;
exports.scanDepositNoteData = scanDepositNoteData;
exports.toStealthAnnouncementFields = toStealthAnnouncementFields;
exports.verifyAnnouncementBindsToWithdrawal = verifyAnnouncementBindsToWithdrawal;
//# sourceMappingURL=stealth.cjs.map
//# sourceMappingURL=stealth.cjs.map