'use strict';

var chacha_js = require('@noble/ciphers/chacha.js');
var utils_js = require('@noble/ciphers/utils.js');
var hkdf_js = require('@noble/hashes/hkdf.js');
var sha2_js = require('@noble/hashes/sha2.js');
var snarkjs = require('snarkjs');
var leanImt = require('@zk-kit/lean-imt');
var circomlibjs = require('circomlibjs');
var ed25519_js = require('@noble/curves/ed25519.js');
var secp256k1_js = require('@noble/curves/secp256k1.js');
var pino = require('pino');
var rlp = require('@ethereumjs/rlp');
var scrypt_js = require('@noble/hashes/scrypt.js');
var z6 = require('zod');

function _interopDefault (e) { return e && e.__esModule ? e : { default: e }; }

var pino__default = /*#__PURE__*/_interopDefault(pino);
var z6__default = /*#__PURE__*/_interopDefault(z6);

// src/types/NoteStatus.ts
var NoteStatus = /* @__PURE__ */ ((NoteStatus2) => {
  NoteStatus2["INACTIVE"] = "INACTIVE";
  NoteStatus2["PENDING"] = "PENDING";
  NoteStatus2["ACTIVE"] = "ACTIVE";
  NoteStatus2["SPENT"] = "SPENT";
  NoteStatus2["EXIT_PENDING"] = "EXIT_PENDING";
  NoteStatus2["EXITED"] = "EXITED";
  NoteStatus2["REJECTED"] = "REJECTED";
  return NoteStatus2;
})(NoteStatus || {});
var AbstractCryptoService = class {
  /**
   * @inheritdoc ICryptoService.encrypt
   * @throws {InvalidSecret} When the secret hex is invalid.
   */
  encrypt(data, secret, associatedData) {
    const key = this.secretToKey(secret);
    const chacha = utils_js.managedNonce(chacha_js.xchacha20poly1305)(key, associatedData);
    const ciphertext = chacha.encrypt(data);
    return "0x" + utils_js.bytesToHex(ciphertext);
  }
  /**
   * @inheritdoc ICryptoService.decrypt
   * @throws {InvalidCipherText} When the hex is invalid or too short.
   * @throws {InvalidSecret} When the secret hex is invalid.
   */
  decrypt(ciphertext, secret, associatedData) {
    const validation = CiphertextSchema.safeParse(ciphertext);
    if (!validation.success) {
      throw new InvalidCipherText(validation.error.issues[0].message);
    }
    const hex = ciphertext.slice(2);
    const bytes = utils_js.hexToBytes(hex);
    const key = this.secretToKey(secret);
    const chacha = utils_js.managedNonce(chacha_js.xchacha20poly1305)(key, associatedData);
    return chacha.decrypt(bytes);
  }
  /** @inheritdoc ICryptoService.generateSecret */
  generateSecret() {
    const bytes = utils_js.randomBytes(48);
    return reduceToBN254Scalar(bytes);
  }
  /**
   * @inheritdoc ICryptoService.derivePaymentRequestKeyPair
   * @throws {InvalidPrivateKey} When viewing private key format is invalid.
   * @throws {InvalidAddress} When the owner address field is not a 20-byte address or a 32-byte field element.
   */
  derivePaymentRequestKeyPair(viewingPrivateKey, ownerAddressField, paymentId) {
    const validatedPriv = ViewingPrivateKeySchema.safeParse(viewingPrivateKey);
    if (!validatedPriv.success) {
      throw new InvalidPrivateKey(
        `Invalid Viewing Private Key: ${validatedPriv.error.issues[0].message}`
      );
    }
    const validatedOwner = OwnerAddressFieldSchema.safeParse(ownerAddressField);
    if (!validatedOwner.success) {
      throw new InvalidAddress(
        `Invalid Owner Address: ${validatedOwner.error.issues[0].message}`
      );
    }
    const ikm = utils_js.hexToBytes(viewingPrivateKey.slice(2));
    const salt = utils_js.hexToBytes(ownerAddressField.slice(2));
    const info = utils_js.utf8ToBytes(`${PAYMENT_REQUEST_KEY_INFO}${paymentId}`);
    const raw = hkdf_js.hkdf(sha2_js.sha256, ikm, salt, info, KEY_BYTES);
    try {
      return this.keyPairFromBytes(raw);
    } finally {
      ikm.fill(0);
      raw.fill(0);
    }
  }
  /**
   * Runs the layered HKDF tree from a 32-byte appSecret to produce the three protocol keys.
   * Private by design — appSecret is ephemeral and MUST NOT cross the public API surface.
   * Chain-specific only in the viewing-key step, delegated to {@link keyPairFromBytes}.
   */
  deriveKeys(appSecretBytes, revocableKeyIndex) {
    const masterPRK = hkdf_js.extract(sha2_js.sha256, appSecretBytes, utils_js.utf8ToBytes(PROTOCOL_SALT));
    const identityPRK = hkdf_js.expand(sha2_js.sha256, masterPRK, utils_js.utf8ToBytes(IDENTITY_DOMAIN), 32);
    const viewingPRK = hkdf_js.expand(sha2_js.sha256, masterPRK, utils_js.utf8ToBytes(VIEWING_DOMAIN), 32);
    const nullifyingBytes = hkdf_js.expand(sha2_js.sha256, identityPRK, utils_js.utf8ToBytes(NULLIFYING_INFO), 48);
    const privateNullifyingKey = reduceToBN254Scalar(nullifyingBytes);
    const revocableInfo = new Uint8Array([
      ...utils_js.utf8ToBytes(AUTH0_REVOCABLE_PREFIX),
      ...u64beCounter(revocableKeyIndex)
    ]);
    const revocableBytes = hkdf_js.expand(sha2_js.sha256, identityPRK, revocableInfo, 48);
    const privateRevocableKey = reduceToBN254Scalar(revocableBytes);
    const viewingBytes = hkdf_js.expand(sha2_js.sha256, viewingPRK, utils_js.utf8ToBytes(VIEWING_KEY_INFO), 32);
    const { privateKey: viewingPrivateKey, publicKey: viewingPublicKey } = this.keyPairFromBytes(viewingBytes);
    masterPRK.fill(0);
    identityPRK.fill(0);
    viewingPRK.fill(0);
    nullifyingBytes.fill(0);
    revocableBytes.fill(0);
    viewingBytes.fill(0);
    return { privateNullifyingKey, privateRevocableKey, viewingPrivateKey, viewingPublicKey };
  }
  /**
   * Stage 2 of the signature-based derivation: appSecret = HKDF-SHA256(ikm=rootSecret,
   * salt=appIdentifierSalt, info=APP_DERIVATION_INFO, L=32). Output is ephemeral and
   * MUST be zeroized by the caller.
   */
  deriveAppSecret(rootSecret, appIdentifierSalt) {
    return hkdf_js.hkdf(sha2_js.sha256, rootSecret, appIdentifierSalt, utils_js.utf8ToBytes(APP_DERIVATION_INFO), 32);
  }
  /**
   * Derives a 32-byte key from a secret hex string via SHA-256. Used internally by encrypt/decrypt.
   * @throws {InvalidSecret} When hex length is &lt2; or without 0x as prefix.
   */
  secretToKey(secret) {
    const validation = SecretSchema.safeParse(secret);
    if (!validation.success) {
      throw new InvalidSecret(validation.error.issues[0].message);
    }
    const hex = secret.slice(2);
    const bytes = utils_js.hexToBytes(hex);
    return sha2_js.sha256(bytes).slice(0, KEY_BYTES);
  }
};
var Groth16Prover = class {
  /** @inheritdoc IGroth16Prover.fullProve */
  async fullProve(input, wasm, provingKey) {
    return snarkjs.groth16.fullProve(input, wasm, provingKey);
  }
  /** @inheritdoc IGroth16Prover.verify */
  async verify(verificationKey, publicSignals, proof) {
    return snarkjs.groth16.verify(verificationKey, publicSignals, proof);
  }
};
var MerkleService = class {
  hashService;
  logger;
  /**
   * Creates a new MerkleService instance.
   * @param config - The configuration for the MerkleService.
   * @param config.hashService - The hash service to use.
   * @param dependencies - Optional dependencies for the MerkleService.
   * @param dependencies.logger - The logger to use.
   */
  constructor(config, dependencies) {
    this.hashService = config.hashService;
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc IMerkleService.generateMerkleProof
   * @throws {InvalidLeaves} If the leaves array fails schema validation.
   * @throws {InvalidLeaf} If the leaf fails schema validation.
   * @throws {LeafNotFound} If the leaf is not present in the tree.
   * @throws {TreeGenerationError} If tree construction fails.
   */
  async generateMerkleProof(leaves, leaf) {
    const validatedLeaves = LeavesSchema.safeParse(leaves);
    if (!validatedLeaves.success) {
      throw new InvalidLeaves(validatedLeaves.error.issues[0].message);
    }
    const validatedLeaf = HexSchema.safeParse(leaf);
    if (!validatedLeaf.success) {
      throw new InvalidLeaf(validatedLeaf.error.issues[0].message);
    }
    const tree = this.generateTree(validatedLeaves.data);
    const leafIndex = tree.indexOf(validatedLeaf.data);
    if (leafIndex === -1) {
      throw new LeafNotFound(`Leaf ${validatedLeaf.data} not found in tree`);
    }
    this.logger?.debug("Leaf index found", { leafIndex });
    const proof = tree.generateProof(leafIndex);
    this.logger?.debug("Merkle proof generated successfully", { proof });
    return proof;
  }
  /**
   * @inheritdoc IMerkleService.padSiblings
   */
  padSiblings(siblings, maxDepth) {
    return [
      ...siblings,
      ...Array(Math.max(0, maxDepth - siblings.length)).fill("0x0")
    ];
  }
  /**
   * @inheritdoc IMerkleService.computeRoot
   * @throws {InvalidLeaves} If the leaves array fails schema validation.
   * @throws {TreeGenerationError} If tree construction fails.
   */
  async computeRoot(leaves) {
    if (leaves.length === 0) return "0x0";
    const validatedLeaves = LeavesSchema.safeParse(leaves);
    if (!validatedLeaves.success) {
      throw new InvalidLeaves(validatedLeaves.error.issues[0].message);
    }
    const tree = this.generateTree(validatedLeaves.data);
    return tree.root;
  }
  /**
   * @inheritdoc IMerkleService.verifyMerkleProof
   * @throws {InvalidMerkleProof} If the proof fails schema validation.
   * @throws {MerkleProofVerificationFailed} If the underlying verification throws.
   */
  async verifyMerkleProof(proof) {
    const validatedProof = MerkleProofSchema.safeParse(proof);
    if (!validatedProof.success) {
      throw new InvalidMerkleProof(validatedProof.error.issues[0].message);
    }
    try {
      this.logger?.debug("Verifying proof...", { proof });
      const verified = leanImt.LeanIMT.verifyProof(proof, this.hashFn.bind(this));
      this.logger?.debug("Proof verified successfully", { verified });
      return verified;
    } catch (error) {
      this.logger?.error("Error verifying proof", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new MerkleProofVerificationFailed(errorMessage || "Unknown error");
    }
  }
  /**
   * Hashes two hex values using the hash service.
   * @param a - The first hex value.
   * @param b - The second hex value.
   * @returns The hash of the two hex values.
   */
  hashFn(a, b) {
    return this.hashService.hash([a, b]);
  }
  /**
   * Generates a LeanIMT tree from the given leaves.
   * @param leaves - The leaves to generate the tree from.
   * @returns The generated tree.
   */
  generateTree(leaves) {
    try {
      const tree = new leanImt.LeanIMT(this.hashFn.bind(this));
      this.logger?.debug("Generating tree...", { leaves });
      tree.insertMany(leaves);
      this.logger?.debug("Tree generated successfully", { tree });
      return tree;
    } catch (error) {
      this.logger?.error("Error generating tree", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new TreeGenerationError(errorMessage || "Unknown error");
    }
  }
};

// src/services/NoteManager.ts
function defaultNoteIdentityComparator(a, b) {
  return BigInt(a.noteAddressHash) === BigInt(b.noteAddressHash) && BigInt(a.tokenId) === BigInt(b.tokenId) && BigInt(a.value) === BigInt(b.value) && BigInt(a.label) === BigInt(b.label) && BigInt(a.ownerAddress) === BigInt(b.ownerAddress) && BigInt(a.noteSecret) === BigInt(b.noteSecret);
}
var NoteManager = class {
  notes;
  lineages;
  syncCursor = 0n;
  logger;
  storageAdapter;
  noteIdentityComparator;
  noteSchema;
  noteManagerStateSchema;
  /**
   * Creates a new NoteManager instance.
   * @param config - The configuration for the NoteManager.
   * @param dependencies - Optional dependencies for the NoteManager.
   * @param dependencies.logger - The logger to use.
   */
  constructor(config, dependencies) {
    this.notes = /* @__PURE__ */ new Map();
    this.lineages = /* @__PURE__ */ new Map();
    this.logger = dependencies?.logger;
    this.storageAdapter = dependencies?.storageAdapter;
    this.noteIdentityComparator = dependencies?.noteIdentityComparator ?? defaultNoteIdentityComparator;
    const addressSchema = config.addressSchema ?? AddressSchema;
    this.noteSchema = makeNoteSchema(addressSchema);
    this.noteManagerStateSchema = makeNoteManagerStateSchema(addressSchema);
    this.logger?.debug("NoteManager initialized", { config });
  }
  /**
   * Loads existing state from storage into this instance, if available.
   * No-op when no storage adapter is configured or no persisted state exists.
   */
  async loadFromStorage() {
    const state = await this.storageAdapter?.getState();
    if (state) {
      this.syncCursor = BigInt(state.syncCursor);
      this.rebuildState(state.notes);
      this.logger?.debug("Loaded NoteManager state from storage", {
        lineageCount: this.lineages.size,
        noteCount: this.notes.size
      });
    } else {
      this.logger?.debug("No existing NoteManager state found in storage");
    }
  }
  /**
   * @inheritdoc INoteManager.addNote
   * @throws {InvalidNoteError} If the note fails schema validation.
   * @throws {NoteConflictError} If a different note already holds this commitment.
   */
  addNote(note) {
    const validation = this.noteSchema.safeParse(note);
    if (!validation.success) {
      throw new InvalidNoteError(`Add Note: ${validation.error.issues[0].message}`);
    }
    const existing = this.notes.get(note.commitment);
    if (existing) {
      if (this.noteIdentityComparator(existing, note)) return;
      throw new NoteConflictError(note.commitment);
    }
    this.notes.set(note.commitment, note);
    const existingLineage = this.lineages.get(note.label);
    if (existingLineage) {
      existingLineage.noteHashes.push(note.commitment);
      this.recomputeAggregates(existingLineage);
    } else {
      const lineage = {
        label: note.label,
        tokenId: note.tokenId,
        depositSecret: note.depositSecret,
        noteHashes: [note.commitment],
        activeNoteHashes: [],
        totalValue: "0x0"
      };
      this.lineages.set(note.label, lineage);
      this.recomputeAggregates(lineage);
      this.logger?.debug("Created new lineage", { label: note.label });
    }
  }
  /**
   * @inheritdoc INoteManager.updateNoteStatus
   * @throws {NoteNotFoundError} If the note with the given commitment hash doesn't exist.
   * @throws {InvalidStatusTransitionError} If the status transition is not allowed.
   */
  updateNoteStatus(commitmentHash, status, currentBlock) {
    const note = this.notes.get(commitmentHash);
    if (!note) throw new NoteNotFoundError(commitmentHash);
    const allowed = VALID_STATUS_TRANSITIONS[note.status];
    if (!allowed.has(status)) {
      throw new InvalidStatusTransitionError(note.status, status);
    }
    const previous = note.status;
    note.status = status;
    if (status === "EXIT_PENDING" /* EXIT_PENDING */) {
      note.spentAtBlock = currentBlock ?? bigintToHex(this.syncCursor);
    } else if (status === "SPENT" /* SPENT */ || status === "EXITED" /* EXITED */) {
      if (previous === "EXIT_PENDING" /* EXIT_PENDING */ && currentBlock !== void 0) {
        note.spentAtBlock = currentBlock;
      } else {
        note.spentAtBlock ??= currentBlock ?? bigintToHex(this.syncCursor);
      }
    } else if (status === "ACTIVE" /* ACTIVE */) {
      note.spentAtBlock = null;
    }
    const lineage = this.lineages.get(note.label);
    if (lineage) this.recomputeAggregates(lineage);
    this.logger?.debug("Updated note status", { commitmentHash, status });
  }
  /**
   * @inheritdoc INoteManager.deleteNote
   * @throws {NoteNotFoundError} If the note with the given commitment hash doesn't exist.
   */
  deleteNote(commitmentHash) {
    const note = this.notes.get(commitmentHash);
    if (!note) throw new NoteNotFoundError(commitmentHash);
    this.notes.delete(commitmentHash);
    const lineage = this.lineages.get(note.label);
    if (lineage) {
      lineage.noteHashes = lineage.noteHashes.filter((h) => h !== commitmentHash);
      if (lineage.noteHashes.length === 0) {
        this.lineages.delete(note.label);
      } else {
        this.recomputeAggregates(lineage);
      }
    }
    this.logger?.debug("Deleted note", { commitmentHash });
  }
  /**
   * @inheritdoc INoteManager.updateNote
   * @throws {NoteNotFoundError} If the note with the given old commitment hash doesn't exist.
   */
  updateNote(oldCommitment, newCommitment, newValue) {
    const note = this.notes.get(oldCommitment);
    if (!note) throw new NoteNotFoundError(oldCommitment);
    if (newCommitment !== oldCommitment) {
      this.notes.set(newCommitment, note);
      this.notes.delete(oldCommitment);
    }
    note.commitment = newCommitment;
    note.value = newValue;
    const lineage = this.lineages.get(note.label);
    if (lineage) {
      const idx = lineage.noteHashes.indexOf(oldCommitment);
      if (idx !== -1) lineage.noteHashes[idx] = newCommitment;
      this.recomputeAggregates(lineage);
    }
    this.logger?.debug("Updated note", { oldCommitment, newCommitment, newValue });
  }
  /**
   * @inheritdoc INoteManager.getNotes
   */
  getNotes(filters) {
    const allNotes = Array.from(this.notes.values());
    if (!filters) return allNotes;
    return allNotes.filter((note) => {
      if (filters.status !== void 0 && note.status !== filters.status) return false;
      if (filters.label !== void 0 && note.label !== filters.label) return false;
      if (filters.tokenId !== void 0 && note.tokenId !== filters.tokenId) return false;
      return true;
    });
  }
  /**
   * @inheritdoc INoteManager.getNote
   * @throws {NoteNotFoundError} If the note with the given commitment hash doesn't exist.
   */
  getNote(commitmentHash) {
    const note = this.notes.get(commitmentHash);
    if (!note) throw new NoteNotFoundError(commitmentHash);
    return note;
  }
  /**
   * @inheritdoc INoteManager.getNoteLineage
   * @throws {InvalidLineageError} If the lineage for the given label doesn't exist.
   */
  getNoteLineage(label) {
    const internal = this.lineages.get(label);
    if (!internal) throw new InvalidLineageError(label);
    return this.buildOutputLineage(internal);
  }
  /**
   * @inheritdoc INoteManager.getAllLineages
   */
  getAllLineages() {
    return Array.from(this.lineages.values()).map(
      (internal) => this.buildOutputLineage(internal)
    );
  }
  /**
   * @inheritdoc INoteManager.computeAggregates
   */
  computeAggregates(lineage) {
    lineage.activeNotes = lineage.notes.filter((n) => n.status === "ACTIVE" /* ACTIVE */);
    const totalBigInt = lineage.activeNotes.reduce((sum, n) => sum + BigInt(n.value), 0n);
    lineage.totalValue = `0x${totalBigInt.toString(16)}`;
  }
  /** @inheritdoc INoteManager.getSyncCursor */
  getSyncCursor() {
    return `0x${this.syncCursor.toString(16)}`;
  }
  /** @inheritdoc INoteManager.setSyncCursor */
  setSyncCursor(blockNumber) {
    this.syncCursor = BigInt(blockNumber);
    this.logger?.debug("Updated sync cursor", { blockNumber });
  }
  /**
   * @inheritdoc INoteManager.flush
   */
  async flush() {
    await this.storageAdapter?.saveState(this.currentState());
  }
  /**
   * @inheritdoc INoteManager.exportState
   */
  exportState() {
    return this.currentState();
  }
  /**
   * @inheritdoc INoteManager.importState
   */
  async importState(data, options) {
    const hasCursor = data.syncCursor != null;
    const hasNotes = Array.isArray(data.notes);
    if (!hasCursor || !hasNotes) {
      this.logger?.warn("Legacy NoteManager export \u2014 resetting to full rescan", {
        hasCursor,
        hasNotes
      });
      this.syncCursor = 0n;
      this.rebuildState([]);
    } else {
      const parsed = this.noteManagerStateSchema.safeParse({
        notes: data.notes,
        syncCursor: data.syncCursor
      });
      if (!parsed.success) {
        throw new InvalidNoteError(parsed.error.issues[0].message);
      }
      this.syncCursor = BigInt(parsed.data.syncCursor);
      this.rebuildState(parsed.data.notes);
    }
    if (options?.overwrite === true) {
      await this.storageAdapter?.saveState(this.currentState());
    }
    this.logger?.debug("Imported state", { lineageCount: this.lineages.size });
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  rebuildState(notes) {
    this.notes.clear();
    this.lineages.clear();
    for (const note of notes) {
      this.notes.set(note.commitment, note);
    }
    const notesByLabel = /* @__PURE__ */ new Map();
    for (const note of notes) {
      const group = notesByLabel.get(note.label) ?? [];
      group.push(note);
      notesByLabel.set(note.label, group);
    }
    for (const [label, labelNotes] of notesByLabel) {
      const depositSecret = labelNotes.find(
        (n) => n.depositSecret !== void 0
      )?.depositSecret;
      const lineage = {
        label,
        tokenId: labelNotes[0].tokenId,
        depositSecret,
        noteHashes: labelNotes.map((n) => n.commitment),
        activeNoteHashes: [],
        totalValue: "0x0"
      };
      this.lineages.set(label, lineage);
      this.recomputeAggregates(lineage);
    }
  }
  /**
   * Recomputes aggregate values for an internal lineage using the notes Map.
   * @param lineage - The internal lineage to update.
   */
  recomputeAggregates(lineage) {
    lineage.activeNoteHashes = lineage.noteHashes.filter((hash) => {
      const note = this.notes.get(hash);
      return note?.status === "ACTIVE" /* ACTIVE */;
    });
    const totalBigInt = lineage.activeNoteHashes.reduce((sum, hash) => {
      const note = this.notes.get(hash);
      return sum + (note ? BigInt(note.value) : 0n);
    }, 0n);
    lineage.totalValue = `0x${totalBigInt.toString(16)}`;
  }
  /**
   * Builds a full NoteLineage (output type) from an InternalLineage.
   * Resolves all commitment hashes to Note objects from the notes Map.
   */
  buildOutputLineage(internal) {
    const notes = internal.noteHashes.map((hash) => this.notes.get(hash)).filter(Boolean);
    const activeNotes = internal.activeNoteHashes.map((hash) => this.notes.get(hash)).filter(Boolean);
    return {
      label: internal.label,
      tokenId: internal.tokenId,
      depositSecret: internal.depositSecret,
      notes,
      activeNotes,
      totalValue: internal.totalValue
    };
  }
  /** Builds the current NoteManagerExport snapshot for persistence. */
  currentState() {
    return {
      notes: Array.from(this.notes.values()),
      syncCursor: `0x${this.syncCursor.toString(16)}`
    };
  }
};
var PoseidonHashService = class _PoseidonHashService {
  /**
   * The Poseidon instance.
   * It is built lazily to avoid unnecessary initialization overhead.
   */
  poseidonInstance = null;
  logger;
  /**
   * @param dependencies - Optional dependencies for the PoseidonHashService.
   * @param dependencies.logger - The logger to use.
   */
  constructor(dependencies) {
    this.logger = dependencies?.logger;
  }
  async initialize() {
    try {
      this.logger?.debug("Initializing Poseidon hash service...");
      this.poseidonInstance = await circomlibjs.buildPoseidon();
      this.logger?.debug("Poseidon hash service initialized successfully");
      return this;
    } catch (error) {
      this.logger?.error("Error initializing Poseidon hash service", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FailedToInitializePoseidon(
        `Failed to initialize Poseidon hash service: ${errorMessage || "Unknown error"}`
      );
    }
  }
  /**
   * @inheritdoc IHashService.hash
   */
  hash(inputs) {
    if (!this.poseidonInstance) {
      throw new HashServiceNotInitialized("Poseidon instance not initialized");
    }
    const validatedInputs = HashInputSchema.safeParse(inputs);
    if (!validatedInputs.success) {
      throw new InvalidHashInputs(
        `Invalid inputs: ${validatedInputs.error.issues[0].message}`
      );
    }
    try {
      this.logger?.debug("Hashing inputs...", { inputCount: inputs.length });
      const montgomeryHash = this.poseidonInstance(inputs);
      const hash = this.poseidonInstance.F.toObject(montgomeryHash);
      this.logger?.debug("Hashed inputs successfully", { hash });
      return `0x${hash.toString(16).padStart(64, "0")}`;
    } catch (error) {
      this.logger?.error("Error hashing inputs", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FailedToHashInputs(
        `Failed to hash inputs: ${errorMessage || "Unknown error"}`
      );
    }
  }
  static async create() {
    return new _PoseidonHashService().initialize();
  }
};

// src/services/NoteDiscoveryService.ts
var NoteDiscoveryService = class {
  cryptoService;
  hashService;
  noteComputationService;
  addressFieldConverter;
  logger;
  /**
   * Creates a new NoteDiscoveryService instance.
   * @param config - Required service dependencies.
   * @param config.cryptoService - CryptoService for ECDH and decryption.
   * @param config.hashService - HashService for Poseidon tag computation.
   * @param config.noteComputationService - NoteComputationService for commitment computation and payload decoding.
   * @param config.addressFieldConverter - Converts `TAddress` into the field-sized `Hex` `noteComputationService` expects.
   * @param dependencies - Optional dependencies.
   * @param dependencies.logger - Optional logger for debug output.
   */
  constructor(config, dependencies) {
    this.cryptoService = config.cryptoService;
    this.hashService = config.hashService;
    this.noteComputationService = config.noteComputationService;
    this.addressFieldConverter = config.addressFieldConverter;
    this.logger = dependencies?.logger;
    this.logger?.debug("NoteDiscoveryService initialized");
  }
  /**
   * @inheritdoc INoteDiscoveryService.scanTargeted
   * @remarks MAC/decrypt failures are the "not mine" signal and are skipped silently —
   * tag collisions (Poseidon outputs can collide across viewing keys) mean a matched tag
   * does not guarantee the payload was encrypted for this viewer.
   */
  scanTargeted(events, contacts, viewingPrivKey, ownerAddress) {
    if (events.length === 0 || contacts.length === 0) {
      return [];
    }
    const tagMap = this.buildTagMap(contacts, viewingPrivKey);
    this.logger?.debug("Built tag map", {
      tagCount: tagMap.size,
      contactCount: contacts.length,
      eventCount: events.length
    });
    const discovered = [];
    for (const event of events) {
      const note = this.processTargetedEvent(event, tagMap, ownerAddress);
      if (note) discovered.push(note);
    }
    return discovered;
  }
  /**
   * @inheritdoc INoteDiscoveryService.decryptNotePayload
   * @throws {DecryptionError} If symmetric decryption fails.
   * @throws {PayloadParseError} If decrypted bytes fail binary NotePayload decoding.
   */
  decryptNotePayload(encryptedPayload, sharedSecret) {
    const decryptedBytes = this.decryptToBytes(encryptedPayload, sharedSecret);
    try {
      return this.noteComputationService.decodeNotePayload(decryptedBytes);
    } catch (error) {
      throw new PayloadParseError(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * @inheritdoc INoteDiscoveryService.scanCatchAll
   */
  scanCatchAll(events, viewingPrivKey, ownerAddress) {
    if (events.length === 0) {
      return [];
    }
    this.logger?.debug("Starting catch-all scan", { eventCount: events.length });
    const discovered = [];
    for (const event of events) {
      const note = this.tryDecryptEvent(event, viewingPrivKey, ownerAddress);
      if (note) discovered.push(note);
    }
    this.logger?.debug("Catch-all scan complete", { discoveredCount: discovered.length });
    return discovered;
  }
  /**
   * @inheritdoc INoteDiscoveryService.scanPaymentRequests
   */
  scanPaymentRequests(events, requests) {
    if (events.length === 0 || requests.length === 0) return [];
    const tagMap = /* @__PURE__ */ new Map();
    for (const r of requests) tagMap.set(r.tag, r);
    this.logger?.debug("Built payment-request tag map", {
      tagCount: tagMap.size,
      eventCount: events.length
    });
    const discovered = [];
    for (const event of events) {
      const note = this.processPaymentRequestEvent(event, tagMap);
      if (note) discovered.push(note);
    }
    this.logger?.debug("Payment-request scan complete", { discoveredCount: discovered.length });
    return discovered;
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  /**
   * Attempts to match a Note event against the tag map, decrypt the payload, compute
   * commitment, and return a DiscoveredNote. MAC/decrypt/parse failures are treated as
   * tag collisions ("not mine") and return null — MUST NOT surface as errors.
   */
  processTargetedEvent(event, tagMap, ownerAddress) {
    const match = tagMap.get(event.hint);
    if (!match) return null;
    try {
      const payload = this.decryptNotePayload(event.encryptedPayload, match.sharedSecret);
      const commitment = this.computeNoteCommitment(
        this.addressFieldConverter.toField(ownerAddress),
        payload
      );
      this.logger?.debug("Discovered targeted note", {
        commitment,
        contact: match.contact.label ?? match.contact.address,
        blockNumber: event.blockNumber
      });
      return {
        commitment,
        ...payload,
        contact: match.contact,
        blockNumber: event.blockNumber,
        txHash: event.txHash
      };
    } catch {
      return null;
    }
  }
  /**
   * Attempts to decrypt a Note event via trial ECDH. Returns a
   * `DiscoveredNote` when the event was encrypted to `viewingPrivKey`, or
   * `null` on any failure (ECDH, AEAD-auth, or payload decode).
   *
   * No hint-based pre-filter: anonymous-discovery notes carry random hints
   * (introduced 2026-05-15, commit 66c1cb8) so the constant-zero sentinel
   * is no longer a reliable signal. The ECDH-then-decrypt path is the only
   * correct rejection criterion — the try/catch fails fast on non-matching
   * events (ECDH bytes won't decrypt; AEAD auth tag fails).
   */
  tryDecryptEvent(event, viewingPrivKey, ownerAddress) {
    try {
      const sharedSecret = this.cryptoService.ecdh(viewingPrivKey, event.ephemeralPubKey);
      const bytes = this.cryptoService.decrypt(event.encryptedPayload, sharedSecret);
      const payload = this.noteComputationService.decodeNotePayload(bytes);
      const commitment = this.computeNoteCommitment(
        this.addressFieldConverter.toField(ownerAddress),
        payload
      );
      this.logger?.debug("Discovered catch-all note", {
        commitment,
        blockNumber: event.blockNumber
      });
      return {
        commitment,
        ...payload,
        contact: null,
        blockNumber: event.blockNumber,
        txHash: event.txHash
      };
    } catch {
      return null;
    }
  }
  /**
   * Attempts to match a Note event against the payment-request tag map, decrypt the
   * v2 payload with the request's `paymentPrivKey`, and validate that the decoded
   * `noteAddressHash` is one of the request's pre-allocated slots. The spendable
   * `noteSecret` is looked up from the request's recipient-local map (it never
   * travels on-chain) and injected into the discovered note.
   *
   * Returns null on any failure (tag collision, decrypt error, or unknown
   * noteAddressHash) — MUST NOT surface as errors.
   */
  processPaymentRequestEvent(event, tagMap) {
    const match = tagMap.get(event.hint);
    if (!match) return null;
    try {
      const sharedSecret = this.cryptoService.ecdh(
        match.paymentPrivKey,
        event.ephemeralPubKey
      );
      const bytes = this.decryptToBytes(event.encryptedPayload, sharedSecret);
      const payload = this.noteComputationService.decodePaymentRequestNotePayload(bytes);
      const noteSecret = match.noteSecretsMap.get(payload.noteAddressHash);
      if (!noteSecret) return null;
      const commitment = this.noteComputationService.computeFullCommitment({
        noteAddressHash: payload.noteAddressHash,
        tokenId: payload.tokenId,
        value: payload.value,
        label: payload.label
      });
      this.logger?.debug("Discovered payment-request note", {
        commitment,
        paymentId: match.paymentId,
        blockNumber: event.blockNumber
      });
      return {
        commitment,
        noteSecret,
        value: payload.value,
        tokenId: payload.tokenId,
        label: payload.label,
        contact: null,
        blockNumber: event.blockNumber,
        txHash: event.txHash,
        paymentId: match.paymentId
      };
    } catch {
      return null;
    }
  }
  /**
   * Computes the note commitment from the owner address and decrypted payload
   * using NoteComputationService.
   *
   * @param ownerAddressField - The owner address, already converted to the field-sized `Hex`
   *   the Poseidon-hash layer expects (via `addressFieldConverter.toField` for the generic
   *   scan paths, or used as-is by a chain-specific `scanStealthDeposits` implementation).
   *
   * Protected (not private) so a chain-specific subclass implementing the optional
   * `scanStealthDeposits` (e.g. evm-sdk's `EvmNoteDiscoveryService`) can reuse it instead of
   * duplicating commitment computation.
   */
  computeNoteCommitment(ownerAddressField, payload) {
    const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
      ownerAddressField,
      payload.noteSecret
    );
    return this.noteComputationService.computeFullCommitment({
      noteAddressHash,
      tokenId: payload.tokenId,
      value: payload.value,
      label: payload.label
    });
  }
  /**
   * Builds a lookup map from tag → { contact, sharedSecret }.
   * Computes one tag per contact using index 0: tag = Poseidon(sharedSecret, 0x0).
   */
  buildTagMap(contacts, viewingPrivKey) {
    const tagMap = /* @__PURE__ */ new Map();
    for (const contact of contacts) {
      const sharedSecret = this.cryptoService.ecdh(viewingPrivKey, contact.viewingPublicKey);
      const tag = this.hashService.hash([sharedSecret, "0x0"]);
      tagMap.set(tag, { contact, sharedSecret });
    }
    return tagMap;
  }
  /** Decrypts ciphertext into raw bytes. */
  decryptToBytes(encryptedPayload, sharedSecret) {
    try {
      return this.cryptoService.decrypt(encryptedPayload, sharedSecret);
    } catch (error) {
      throw new DecryptionError(error instanceof Error ? error.message : String(error));
    }
  }
};

// src/services/AbstractProofService.ts
var AbstractProofService = class {
  logger;
  groth16Prover;
  circuitArtifacts;
  artifactCache = /* @__PURE__ */ new Map();
  vkeyCache = /* @__PURE__ */ new Map();
  /**
   * Constructs a new AbstractProofService.
   * @param config - The configuration for the ProofService.
   * @param config.circuitArtifacts - The circuit artifacts to use.
   * @param config.groth16Prover - The Groth16 prover/verifier to use.
   * @param dependencies - Optional dependencies for the ProofService.
   * @param dependencies.logger - The logger to use.
   */
  constructor(config, dependencies) {
    this.circuitArtifacts = config.circuitArtifacts;
    this.groth16Prover = config.groth16Prover;
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc IProofService.proveDeposit
   * @throws {InvalidWitness} If the witness fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If circuit artifacts cannot be loaded.
   * @throws {ProofGenerationFailed} If snarkjs proof generation fails.
   */
  async proveDeposit(witness) {
    return this.generateProof("deposit", witness);
  }
  /**
   * @inheritdoc IProofService.proveTransact
   * @throws {InvalidTransactDimensions} If nInputs or mOutputs are out of range.
   * @throws {InvalidWitness} If the witness fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If circuit artifacts cannot be loaded.
   * @throws {ProofGenerationFailed} If snarkjs proof generation fails.
   */
  async proveTransact(witness, nInputs, mOutputs) {
    this.validateTransactDimensions(nInputs, mOutputs);
    return this.generateProof(`transact_${nInputs}x${mOutputs}`, witness);
  }
  /**
   * @inheritdoc IProofService.proveRagequit
   * @throws {InvalidWitness} If the witness fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If circuit artifacts cannot be loaded.
   * @throws {ProofGenerationFailed} If snarkjs proof generation fails.
   */
  async proveRagequit(witness) {
    return this.generateProof("ragequit", witness);
  }
  /**
   * @inheritdoc IProofService.verifyDeposit
   * @throws {InvalidProof} If the proof structure fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If the verification key cannot be loaded.
   * @throws {ProofVerificationFailed} If snarkjs verification throws.
   */
  async verifyDeposit(proof) {
    return this.verifyProof("deposit", proof);
  }
  /**
   * @inheritdoc IProofService.verifyTransact
   * @throws {InvalidTransactDimensions} If nInputs or mOutputs are out of range.
   * @throws {InvalidProof} If the proof structure fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If the verification key cannot be loaded.
   * @throws {ProofVerificationFailed} If snarkjs verification throws.
   */
  async verifyTransact(proof, nInputs, mOutputs) {
    this.validateTransactDimensions(nInputs, mOutputs);
    return this.verifyProof(`transact_${nInputs}x${mOutputs}`, proof);
  }
  /**
   * @inheritdoc IProofService.verifyRagequit
   * @throws {InvalidProof} If the proof structure fails schema validation.
   * @throws {CircuitArtifactLoadFailed} If the verification key cannot be loaded.
   * @throws {ProofVerificationFailed} If snarkjs verification throws.
   */
  async verifyRagequit(proof) {
    return this.verifyProof("ragequit", proof);
  }
  /**
   * @inheritdoc IProofService.loadCircuit
   * @throws {CircuitArtifactLoadFailed} If the artifacts cannot be loaded.
   */
  async loadCircuit(circuitName) {
    await this.loadArtifacts(circuitName);
  }
  validateTransactDimensions(nInputs, mOutputs) {
    this.logger?.debug("Validating transact dimensions...", { nInputs, mOutputs });
    const result = TransactDimensionsSchema.safeParse({ nInputs, mOutputs });
    if (!result.success) {
      throw new InvalidTransactDimensions(
        `Invalid transact dimensions: nInputs=${nInputs}, mOutputs=${mOutputs}. Both must be integers between 1 and 5.`
      );
    }
    this.logger?.debug("Transact dimensions validated successfully", { nInputs, mOutputs });
  }
  async generateProof(circuitName, witness) {
    this.logger?.debug("Generating proof...", {
      circuitName,
      witnessFields: Object.keys(witness)
    });
    this.validateWitness(witness);
    const { wasm, provingKey } = await this.loadArtifacts(circuitName);
    try {
      const { proof, publicSignals } = await this.groth16Prover.fullProve(
        witness,
        wasm,
        provingKey
      );
      this.logger?.info("Proof generated successfully");
      this.logger?.debug("Public signals", { circuitName, publicSignals });
      return {
        proof: this.grothProofToHex(proof),
        publicSignals: this.publicSignalsToHex(publicSignals)
      };
    } catch (error) {
      this.logger?.error("Error generating proof", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new ProofGenerationFailed(
        `Failed to generate proof for circuit "${circuitName}": ${errorMessage}`
      );
    }
  }
  validateWitness(witness) {
    this.logger?.debug("Validating witness...");
    const result = CircuitInputsSchema.safeParse(witness);
    if (!result.success) {
      throw new InvalidWitness(`Invalid witness: ${result.error.issues[0].message}`);
    }
    this.logger?.debug("Witness validated successfully");
  }
  async loadArtifacts(circuitName) {
    this.logger?.debug("Loading artifacts...", { circuitName });
    const cached = this.artifactCache.get(circuitName);
    if (cached) {
      this.logger?.debug("Artifacts loaded from cache", { circuitName });
      return cached;
    }
    try {
      const [wasm, provingKey] = await Promise.all([
        this.circuitArtifacts.getWasm(circuitName),
        this.circuitArtifacts.getProvingKey(circuitName)
      ]);
      this.logger?.info("Artifacts loaded successfully", { circuitName });
      const artifacts = { wasm, provingKey };
      this.logger?.debug("Artifacts set in cache", { circuitName });
      this.artifactCache.set(circuitName, artifacts);
      return artifacts;
    } catch (error) {
      this.logger?.error("Error loading artifacts", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new CircuitArtifactLoadFailed(
        `Failed to load artifacts for circuit "${circuitName}": ${errorMessage}`
      );
    }
  }
  grothProofToHex(proof) {
    const result = Groth16ProofSchema.safeParse(proof);
    if (!result.success) {
      throw new InvalidProof(`Invalid Groth16 proof: ${result.error.issues[0].message}`);
    }
    this.logger?.debug("Groth16 proof converted to hex", { proof });
    return {
      pi_a: proof.pi_a.map((p) => this.numericStringToHex(p)),
      pi_b: proof.pi_b.map((p) => p.map((p2) => this.numericStringToHex(p2))),
      pi_c: proof.pi_c.map((p) => this.numericStringToHex(p)),
      protocol: proof.protocol,
      curve: proof.curve
    };
  }
  publicSignalsToHex(publicSignals) {
    this.logger?.debug("Converting public signals to hex...", { publicSignals });
    const result = Groth16PublicSignalsSchema.safeParse(publicSignals);
    if (!result.success) {
      throw new InvalidProof(
        `Invalid Groth16 public signals: ${result.error.issues[0].message}`
      );
    }
    return publicSignals.map((s) => this.numericStringToHex(s));
  }
  async verifyProof(circuitName, proofResult) {
    this.logger?.debug("Verifying proof...", { circuitName, proofResult });
    this.validateProofResult(proofResult);
    this.logger?.debug("Loading verification key...", { circuitName });
    const vkey = await this.loadVerificationKey(circuitName);
    this.logger?.debug("Verification key loaded successfully", { circuitName });
    try {
      const verified = await this.groth16Prover.verify(
        vkey,
        this.publicSignalsFromHex(proofResult.publicSignals),
        this.grothProofFromHex(proofResult.proof)
      );
      this.logger?.info("Proof verified successfully", { circuitName });
      this.logger?.debug("Verification result", { circuitName, verified });
      return verified;
    } catch (error) {
      this.logger?.error("Error verifying proof", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new ProofVerificationFailed(
        `Failed to verify proof for circuit "${circuitName}": ${errorMessage}`
      );
    }
  }
  validateProofResult(proofResult) {
    const result = ProofResultSchema.safeParse(proofResult);
    if (!result.success) {
      throw new InvalidProof(`Invalid proof structure: ${result.error.issues[0].message}`);
    }
  }
  async loadVerificationKey(circuitName) {
    this.logger?.debug("Loading verification key...", { circuitName });
    const cached = this.vkeyCache.get(circuitName);
    if (cached) {
      this.logger?.debug("Verification key loaded from cache", { circuitName });
      return cached;
    }
    try {
      const vkeyBytes = await this.circuitArtifacts.getVerificationKey(circuitName);
      this.logger?.info("Verification key bytes loaded successfully", { circuitName });
      this.logger?.debug("Decoding verification key bytes...", { circuitName });
      const vkeyJson = new TextDecoder().decode(vkeyBytes);
      const vkey = JSON.parse(vkeyJson);
      this.logger?.debug("Verification key parsed successfully", { circuitName, vkey });
      this.vkeyCache.set(circuitName, vkey);
      this.logger?.debug("Verification key set in cache", { circuitName });
      return vkey;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new CircuitArtifactLoadFailed(
        `Failed to load verification key for circuit "${circuitName}": ${errorMessage}`
      );
    }
  }
  grothProofFromHex(proof) {
    return {
      pi_a: proof.pi_a.map((p) => this.numericStringFromHex(p)),
      pi_b: proof.pi_b.map((p) => p.map((p2) => this.numericStringFromHex(p2))),
      pi_c: proof.pi_c.map((p) => this.numericStringFromHex(p)),
      protocol: proof.protocol,
      curve: proof.curve
    };
  }
  publicSignalsFromHex(publicSignals) {
    return publicSignals.map((s) => this.numericStringFromHex(s));
  }
  numericStringToHex(numericString) {
    return `0x${BigInt(numericString).toString(16)}`;
  }
  numericStringFromHex(hex) {
    return BigInt(hex).toString(10);
  }
};

// src/services/WitnessPreparationService.ts
var WitnessPreparationService = class {
  noteComputationService;
  hashService;
  merkleService;
  buildTransactWitnessInputsSchema;
  buildRagequitWitnessInputsSchema;
  logger;
  /**
   * Creates a new WitnessPreparationService instance.
   * @param config - The configuration for the WitnessPreparationService.
   * @param config.noteComputationService - The note computation service for shared hash chain computations.
   * @param config.hashService - The hash service for witness-internal Poseidon hashes (commitment, nullifier, keystore leaf, timestamped leaf, label hash).
   * @param config.merkleService - The merkle service to use for proof generation.
   * @param config.addressSchema - Validates embedded notes' `tokenId`/`ownerAddress` against the chain's real address shape.
   * @param dependencies - Optional dependencies for the WitnessPreparationService.
   * @param dependencies.logger - The logger to use.
   */
  constructor(config, dependencies) {
    this.noteComputationService = config.noteComputationService;
    this.hashService = config.hashService;
    this.merkleService = config.merkleService;
    const addressSchema = config.addressSchema ?? AddressSchema;
    this.buildTransactWitnessInputsSchema = makeBuildTransactWitnessInputsSchema(addressSchema);
    this.buildRagequitWitnessInputsSchema = makeBuildRagequitWitnessInputsSchema(addressSchema);
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc IWitnessPreparationService.buildDepositWitness
   * @throws {InvalidDepositWitnessInputs} If the inputs fail schema validation.
   * @throws {WitnessPreparationFailed} If witness construction fails.
   */
  async buildDepositWitness(inputs) {
    const validated = BuildDepositWitnessInputsSchema.safeParse(inputs);
    if (!validated.success) {
      throw new InvalidDepositWitnessInputs(
        "Invalid deposit witness inputs: " + validated.error.issues[0].message
      );
    }
    const { tokenId, value, context, depositSecret, noteAddressHash } = validated.data;
    return {
      tokenId,
      value,
      context,
      noteAddressHash,
      depositSecret
    };
  }
  /**
   * @inheritdoc IWitnessPreparationService.buildTransactWitness
   * @throws {InvalidTransactWitnessInputs} If the inputs fail schema validation.
   * @throws {WitnessPreparationFailed} If witness construction fails.
   */
  async buildTransactWitness(inputs) {
    const validated = this.buildTransactWitnessInputsSchema.safeParse(inputs);
    if (!validated.success) {
      const issue = validated.error.issues[0];
      const path = issue.path.length > 0 ? ` (at ${issue.path.join(".")})` : "";
      throw new InvalidTransactWitnessInputs(
        `Invalid transact witness inputs: ${issue.message}${path}`
      );
    }
    const {
      inputNotes,
      changeNotes,
      recipientNotes,
      ownerAddress,
      privateNullifyingKey,
      privateRevocableKey,
      tokenId,
      amountOut,
      tokenIdOut,
      context,
      stateLeaves,
      keystoreLeaves,
      aspLeaves,
      pendingKeystoreRegistration
    } = validated.data;
    const outputNotes = [...changeNotes, ...recipientNotes ?? []];
    this.logger?.debug("Building transact witness...", {
      inputCount: inputNotes.length,
      outputCount: outputNotes.length
    });
    try {
      const authDigest = this.noteComputationService.computeAuthDigest(privateRevocableKey);
      const keystoreLeaf = this.computeKeystoreLeaf(
        ownerAddress,
        privateNullifyingKey,
        authDigest
      );
      const keystoreLeavesForProof = pendingKeystoreRegistration ? [...keystoreLeaves, keystoreLeaf] : keystoreLeaves;
      const keystoreProof = await this.merkleService.generateMerkleProof(
        keystoreLeavesForProof,
        keystoreLeaf
      );
      const stateProofs = [];
      const aspProofs = [];
      const noteSecrets = [];
      const values = [];
      const labels = [];
      const timestamps = [];
      for (const note of inputNotes) {
        const commitment = note.commitment;
        const timestampedLeaf = this.computeTimestampedLeaf(
          commitment,
          note.createdAtBlock
        );
        const labelHash = this.noteComputationService.computeLabelHash(note.label);
        noteSecrets.push(note.noteSecret);
        values.push(note.value);
        labels.push(note.label);
        timestamps.push(note.createdAtBlock);
        const stateProof = await this.merkleService.generateMerkleProof(
          stateLeaves,
          timestampedLeaf
        );
        stateProofs.push(stateProof);
        const aspProof = await this.merkleService.generateMerkleProof(aspLeaves, labelHash);
        aspProofs.push(aspProof);
      }
      const witness = {
        // Public inputs (roots from proofs)
        stateRoot: stateProofs[0].root,
        keystoreRoot: keystoreProof.root,
        associationSetRoot: aspProofs[0].root,
        amountOut,
        tokenIdOut,
        context,
        // Authorization
        ownerAddress,
        privateNullifyingKey,
        privateRevocableKey,
        keystoreLeafIndex: this.numberToHex(keystoreProof.index),
        keystoreSiblings: this.merkleService.padSiblings(
          keystoreProof.siblings,
          KEYSTORE_MAX_DEPTH
        ),
        keystoreTreeDepth: this.numberToHex(keystoreProof.siblings.length),
        // Per input note
        noteSecret: noteSecrets,
        value: values,
        tokenId,
        label: labels,
        stateLeafIndex: stateProofs.map((p) => this.numberToHex(p.index)),
        stateSiblings: stateProofs.map(
          (p) => this.merkleService.padSiblings(p.siblings, STATE_MAX_DEPTH)
        ),
        stateTreeDepth: stateProofs.map((p) => this.numberToHex(p.siblings.length)),
        associationSetLeafIndex: aspProofs.map((p) => this.numberToHex(p.index)),
        associationSetSiblings: aspProofs.map(
          (p) => this.merkleService.padSiblings(p.siblings, ASSOCIATION_SET_MAX_DEPTH)
        ),
        associationSetTreeDepth: aspProofs.map((p) => this.numberToHex(p.siblings.length)),
        timestamp: timestamps,
        // Per output note
        outputNoteAddressHash: outputNotes.map((o) => o.noteAddressHash),
        outputValue: outputNotes.map((o) => o.value),
        outputLabel: outputNotes.map((o) => o.label)
      };
      return witness;
    } catch (error) {
      this.logger?.error("Error building transact witness", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new WitnessPreparationFailed(`Failed to build transact witness: ${errorMessage}`);
    }
  }
  /**
   * @inheritdoc IWitnessPreparationService.buildRagequitWitness
   * @throws {InvalidRagequitWitnessInputs} If the inputs fail schema validation.
   * @throws {WitnessPreparationFailed} If witness construction fails.
   */
  async buildRagequitWitness(inputs) {
    const validated = this.buildRagequitWitnessInputsSchema.safeParse(inputs);
    if (!validated.success) {
      throw new InvalidRagequitWitnessInputs(
        "Invalid ragequit witness inputs: " + validated.error.issues[0].message
      );
    }
    const {
      note,
      ownerAddress,
      privateNullifyingKey,
      privateRevocableKey,
      tokenId,
      label,
      keystoreLeaves
    } = validated.data;
    this.logger?.debug("Building ragequit witness...", { ownerAddress, tokenId });
    try {
      const authDigest = this.noteComputationService.computeAuthDigest(privateRevocableKey);
      const keystoreLeaf = this.computeKeystoreLeaf(
        ownerAddress,
        privateNullifyingKey,
        authDigest
      );
      const keystoreProof = await this.merkleService.generateMerkleProof(
        keystoreLeaves,
        keystoreLeaf
      );
      const commitment = note.commitment;
      const nullifierHash = this.noteComputationService.computeNullifier(
        privateNullifyingKey,
        commitment
      );
      const witness = {
        // Public inputs
        keystoreRoot: keystoreProof.root,
        ownerAddress,
        value: note.value,
        tokenId,
        label,
        // Private inputs
        noteSecret: note.noteSecret,
        metadata: METADATA_STANDARD,
        privateNullifyingKey,
        privateRevocableKey,
        keystoreLeafIndex: this.numberToHex(keystoreProof.index),
        keystoreSiblings: this.merkleService.padSiblings(
          keystoreProof.siblings,
          KEYSTORE_MAX_DEPTH
        ),
        keystoreTreeDepth: this.numberToHex(keystoreProof.siblings.length)
      };
      this.logger?.debug("Ragequit witness built successfully", {
        nullifierHash,
        commitment
      });
      return { witness, nullifierHash, commitment };
    } catch (error) {
      this.logger?.error("Error building ragequit witness", { error });
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new WitnessPreparationFailed(`Failed to build ragequit witness: ${errorMessage}`);
    }
  }
  /** Computes the note commitment: Poseidon(precommitment, label). */
  computeCommitment(precommitment, label) {
    return this.hashService.hash([precommitment, label]);
  }
  /** Computes the keystore leaf: Poseidon(ownerAddress, Poseidon(privateNullifyingKey), authDigest). */
  computeKeystoreLeaf(ownerAddress, privateNullifyingKey, authDigest) {
    const nullKeyHash = this.hashService.hash([privateNullifyingKey]);
    return this.hashService.hash([ownerAddress, nullKeyHash, authDigest]);
  }
  /** Computes the domain-tagged timestamped leaf: Poseidon(COMMITMENT_LEAF_TAG, commitment, timestamp). */
  computeTimestampedLeaf(commitment, timestamp) {
    return this.hashService.hash([COMMITMENT_LEAF_TAG, commitment, timestamp]);
  }
  numberToHex(n) {
    return `0x${n.toString(16)}`;
  }
};
var NoteComputationService = class {
  hashService;
  cryptoService;
  tokenIdFieldSchema;
  logger;
  /**
   * Creates a new NoteComputationService instance.
   * @param config - Required service dependencies.
   * @param config.hashService - The hash service for Poseidon computations.
   * @param config.cryptoService - The crypto service for ECDH, ephemeral keys, and encryption.
   * @param config.tokenIdFieldSchema - Validates a decoded payload's tokenId field.
   * @param dependencies - Optional dependencies.
   * @param dependencies.logger - Optional logger for debug output.
   */
  constructor(config, dependencies) {
    this.hashService = config.hashService;
    this.cryptoService = config.cryptoService;
    this.tokenIdFieldSchema = config.tokenIdFieldSchema ?? AddressSchema;
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc INoteComputationService.computeNoteAddressHash
   */
  computeNoteAddressHash(ownerAddressField, noteSecret) {
    return this.hashService.hash([ownerAddressField, noteSecret]);
  }
  /**
   * @inheritdoc INoteComputationService.computePrecommitment
   */
  computePrecommitment(noteAddressHash, tokenIdField, value) {
    return this.hashService.hash([noteAddressHash, tokenIdField, value, METADATA_STANDARD]);
  }
  /**
   * @inheritdoc INoteComputationService.computeLabel
   */
  computeLabel(precommitment, depositSecret) {
    return this.hashService.hash([precommitment, depositSecret]);
  }
  /**
   * @inheritdoc INoteComputationService.computeFullCommitment
   */
  computeFullCommitment(params) {
    const precommitment = this.computePrecommitment(
      params.noteAddressHash,
      params.tokenId,
      params.value
    );
    return this.hashService.hash([precommitment, params.label]);
  }
  /**
   * @inheritdoc INoteComputationService.computeAuthDigest
   */
  computeAuthDigest(privateRevocableKey) {
    return this.hashService.hash([AUTH_TYPE_DIRECT_KEY, privateRevocableKey]);
  }
  /**
   * @inheritdoc INoteComputationService.computeNullifier
   */
  computeNullifier(privateNullifyingKey, commitment) {
    return this.hashService.hash([privateNullifyingKey, commitment]);
  }
  /**
   * @inheritdoc INoteComputationService.computeLabelHash
   */
  computeLabelHash(label) {
    return this.hashService.hash([label]);
  }
  /**
   * @inheritdoc INoteComputationService.encodeNotePayload
   */
  encodeNotePayload(payload) {
    const rlpHex = encodeHexListRlp([
      NOTE_PAYLOAD_VERSION_HEX,
      KIND_FULL_HEX,
      payload.noteSecret,
      payload.value,
      payload.tokenId,
      payload.label
    ]);
    return utils_js.hexToBytes(rlpHex.slice(2));
  }
  /**
   * @inheritdoc INoteComputationService.decodeNotePayload
   * @throws {PayloadDecodeError} If the RLP structure is invalid, the version
   *   is not supported, the v2 kind isn't {@link KIND_FULL}, or the field
   *   count is wrong for the detected version.
   */
  decodeNotePayload(bytes) {
    try {
      const items = decodeHexListRlp(`0x${utils_js.bytesToHex(bytes)}`);
      if (items.length === 0) {
        throw new PayloadDecodeError("expected a non-empty RLP list");
      }
      const version = Number(items[0]);
      switch (version) {
        case 1:
          return this.deserializeV1(items);
        case NOTE_PAYLOAD_VERSION:
          return this.deserializeV2(items);
        default:
          throw new PayloadDecodeError(`unsupported NotePayload version ${version}`);
      }
    } catch (error) {
      if (error instanceof PayloadDecodeError) throw error;
      throw new PayloadDecodeError(
        `invalid RLP: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  /**
   * @inheritdoc INoteComputationService.generateNoteData
   */
  generateNoteData(payload, recipientViewingPubKey, hint) {
    const plaintext = this.encodeNotePayload(payload);
    return this.encryptAndWrap(plaintext, recipientViewingPubKey, hint);
  }
  /**
   * @inheritdoc INoteComputationService.encodePaymentRequestNotePayload
   */
  encodePaymentRequestNotePayload(payload) {
    const rlpHex = encodeHexListRlp([
      NOTE_PAYLOAD_VERSION_HEX,
      KIND_BLIND_HEX,
      payload.noteAddressHash,
      payload.value,
      payload.tokenId,
      payload.label
    ]);
    return utils_js.hexToBytes(rlpHex.slice(2));
  }
  /**
   * @inheritdoc INoteComputationService.decodePaymentRequestNotePayload
   * @throws {PayloadDecodeError} If the RLP structure is invalid or the
   *   payload fails {@link BlindNoteRlpSchema} validation (wrong version,
   *   non-blind kind, or wrong field count).
   */
  decodePaymentRequestNotePayload(bytes) {
    try {
      const decoded = decodeHexListRlp(`0x${utils_js.bytesToHex(bytes)}`);
      const parsed = BlindNoteRlpSchema.safeParse(decoded);
      if (!parsed.success) {
        throw new PayloadDecodeError(parsed.error.issues[0].message);
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof PayloadDecodeError) throw error;
      throw new PayloadDecodeError(
        `invalid RLP: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  /**
   * @inheritdoc INoteComputationService.generatePaymentRequestNoteData
   */
  generatePaymentRequestNoteData(payload, recipientViewingPubKey, hint) {
    const plaintext = this.encodePaymentRequestNotePayload(payload);
    return this.encryptAndWrap(plaintext, recipientViewingPubKey, hint);
  }
  /**
   * Encrypts an encoded payload to the recipient's viewing key via a fresh
   * ephemeral X25519 keypair and wraps it as on-chain `NoteData`. Shared by
   * the full-kind (`generateNoteData`) and blind-kind
   * (`generatePaymentRequestNoteData`) paths.
   *
   * No associated data is passed, so the ciphertext is bound to the secret alone and to no
   * chain, vault or event. `ICryptoService.encrypt` accepts one, but supplying it here is a
   * WIRE change rather than a local one: the reader must pass byte-identical bytes, and
   * every payload already on-chain was written without them and is immutable. Requiring the
   * binding on the read side would make those notes undiscoverable, and accepting both
   * forms would leave it unenforced permanently, since the old payloads never age out.
   * Turning it on needs a per-chain block below which the unbound form is still read, agreed
   * with the senders — an SDK release decision, not a change to make from one call site.
   */
  encryptAndWrap(plaintext, recipientViewingPubKey, hint) {
    const ephemeralKey = this.cryptoService.generateEphemeralKeyPair();
    const sharedSecret = this.cryptoService.ecdh(
      ephemeralKey.privateKey,
      recipientViewingPubKey
    );
    const encrypted = this.cryptoService.encrypt(plaintext, sharedSecret);
    const data = "0x" + ephemeralKey.publicKey.slice(2) + encrypted.slice(2);
    this.logger?.debug("Generated NoteData", { dataLength: data.length });
    const resolvedHint = hint ?? "0x" + utils_js.bytesToHex(utils_js.randomBytes(32));
    return { hint: resolvedHint, data };
  }
  /**
   * Decodes the legacy v1 layout (kept decode-only for backward compatibility
   * with notes already on-chain): `RLP([0x01, noteSecret, value, tokenId, label])`.
   * No kind byte. The SDK no longer emits this version; see
   * {@link encodeNotePayload} for the v2 layout used by new payloads.
   */
  deserializeV1(items) {
    const fields = items.slice(1);
    if (fields.length !== 4) {
      throw new PayloadDecodeError(`v1 expects 4 fields, got ${fields.length}`);
    }
    return this.toNotePayload(fields);
  }
  /**
   * Validates the four decoded fields by shape before trusting them. RLP strips leading zeros,
   * so a short `tokenId` would otherwise be cast to `Address` and only fail later in `addNote` —
   * which, with the discovery cursor left un-advanced, retries the same bad event forever. A
   * `PayloadDecodeError` here is caught by the scan as "not mine" and skipped cleanly instead.
   *
   * `tokenId` here is always the FIELD-CONVERTED value (`IAddressFieldConverter.toTokenIdField`),
   * not a literal chain address — EVM's converter is the identity, so it happens to always be a
   * full 20-byte `Address`, but Stellar's is a 160-bit-masked field element whose RLP encoding
   * legitimately strips to fewer than 40 hex chars whenever its high byte is zero. The check
   * below keeps the same "reject obviously-garbage RLP" defense (bounded to the same 160-bit /
   * 20-byte width `Num2Bits(160)` enforces in the shared circuit) without assuming every chain's
   * converted value is exactly that width.
   */
  toNotePayload(fields) {
    const noteSecret = SecretSchema.safeParse(fields[0]);
    if (!noteSecret.success) {
      throw new PayloadDecodeError(
        `invalid noteSecret: ${noteSecret.error.issues[0].message}`
      );
    }
    const value = HexSchema.safeParse(fields[1]);
    if (!value.success) {
      throw new PayloadDecodeError(`invalid value: ${value.error.issues[0].message}`);
    }
    const tokenId = this.tokenIdFieldSchema.safeParse(fields[2]);
    if (!tokenId.success) {
      throw new PayloadDecodeError(`invalid tokenId: ${tokenId.error.issues[0].message}`);
    }
    const label = HexSchema.safeParse(fields[3]);
    if (!label.success || label.data.length !== 66) {
      throw new PayloadDecodeError("invalid label: expected a 32-byte hash (64 hex chars)");
    }
    return {
      noteSecret: noteSecret.data,
      value: value.data,
      tokenId: tokenId.data,
      label: label.data
    };
  }
  /**
   * Decodes the current v2 layout: `RLP([0x02, kind, noteSecret, value, tokenId, label])`.
   * Asserts `kind === KIND_FULL`; rejects `KIND_BLIND` (payment-request) so a
   * cross-kind event silent-skips through the discovery path. Symmetric with
   * the blind-kind dispatch in {@link decodePaymentRequestNotePayload}.
   */
  deserializeV2(items) {
    const kind = Number(items[1]);
    if (kind !== KIND_FULL) {
      throw new PayloadDecodeError(`expected kind ${KIND_FULL} (full), got ${kind}`);
    }
    const fields = items.slice(2);
    if (fields.length !== 4) {
      throw new PayloadDecodeError(`full kind expects 4 fields, got ${fields.length}`);
    }
    return this.toNotePayload(fields);
  }
};

// src/services/PaymentRequestService.ts
var DEFAULT_SLOT_COUNT = 5;
var PaymentRequestService = class {
  ownerAddress;
  ownerAddressField;
  cryptoService;
  hashService;
  noteComputationService;
  keystoreManager;
  storageAdapter;
  schemas;
  expiryMs;
  logger;
  requests;
  constructor(config, dependencies) {
    this.ownerAddress = config.ownerAddress;
    this.ownerAddressField = config.addressFieldConverter ? config.addressFieldConverter.toField(config.ownerAddress) : config.ownerAddress;
    this.schemas = makePaymentRequestSchemas(
      config.addressSchema ?? AddressSchema
    );
    this.cryptoService = config.cryptoService;
    this.hashService = config.hashService;
    this.noteComputationService = config.noteComputationService;
    this.keystoreManager = config.keystoreManager;
    this.storageAdapter = config.storageAdapter;
    this.expiryMs = config.requestExpiryMs ?? DEFAULT_REQUEST_EXPIRY_MS;
    if (!Number.isSafeInteger(this.expiryMs) || this.expiryMs <= 0) {
      throw new InvalidPaymentRequestParams(
        `requestExpiryMs must be a positive safe integer (got ${String(config.requestExpiryMs)})`
      );
    }
    this.logger = dependencies?.logger;
    this.requests = /* @__PURE__ */ new Map();
    this.logger?.debug("PaymentRequestService initialized");
  }
  /**
   * @inheritdoc IPaymentRequestService.loadFromStorage
   */
  async loadFromStorage() {
    const state = await this.storageAdapter.getState();
    if (!state) {
      this.logger?.debug("No existing PaymentRequestService state found in storage");
      return;
    }
    this.requests = new Map(state.requests.map((r) => [r.paymentId, this.hydrate(r)]));
    this.logger?.debug("Loaded PaymentRequestService state from storage", {
      requestCount: this.requests.size
    });
  }
  /**
   * @inheritdoc IPaymentRequestService.generate
   * @throws {InvalidPaymentRequestParams} If the parameters fail schema validation.
   */
  async generate(params) {
    const validated = this.schemas.generatePaymentRequestParamsSchema.safeParse(params);
    if (!validated.success) {
      throw new InvalidPaymentRequestParams(validated.error.issues[0].message);
    }
    const slotCount = validated.data.slots ?? DEFAULT_SLOT_COUNT;
    const createdAt = bigintToHex(BigInt(Date.now()));
    const paymentId = this.cryptoService.generateSecret();
    const paymentKeyPair = this.derivePaymentKeyPair(paymentId);
    const tag = this.hashService.hash([paymentId]);
    const noteSecretsMap = /* @__PURE__ */ new Map();
    for (let i = 0; i < slotCount; i++) {
      const noteSecret = this.cryptoService.generateSecret();
      const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
        this.ownerAddressField,
        noteSecret
      );
      noteSecretsMap.set(noteAddressHash, noteSecret);
    }
    const record = {
      paymentId,
      noteAddressHashes: Array.from(noteSecretsMap.keys()),
      noteSecretsMap,
      amount: validated.data.amount,
      tokenId: validated.data.tokenId,
      tag,
      paymentPubKey: paymentKeyPair.publicKey,
      paymentPrivKey: paymentKeyPair.privateKey,
      recipientAddress: this.ownerAddress,
      status: "OPEN",
      createdAt,
      // Stamped at creation rather than recomputed from `createdAt` on every scan. A record
      // written before scan-expiry existed carries no `expiresAt` and is therefore never
      // expired — see `isPastDeadline`. Recomputing instead would retroactively drop every
      // pre-existing request older than the window out of the scan set on upgrade.
      expiresAt: bigintToHex(BigInt(createdAt) + BigInt(this.expiryMs)),
      fulfilledByCommitments: [],
      consumedSlots: []
    };
    this.requests.set(paymentId, record);
    await this.persist();
    this.logger?.debug("Generated payment request", {
      paymentId,
      tag,
      slots: slotCount
    });
    return record;
  }
  /**
   * @inheritdoc IPaymentRequestService.list
   */
  async list(filter) {
    const all = Array.from(this.requests.values());
    if (!filter?.status) return all;
    return all.filter((r) => r.status === filter.status);
  }
  /**
   * @inheritdoc IPaymentRequestService.getOpenRequests
   */
  async getOpenRequests() {
    return this.list({ status: "OPEN" });
  }
  /**
   * @inheritdoc IPaymentRequestService.getScannableRequests
   */
  async getScannableRequests() {
    return Array.from(this.requests.values()).filter(
      (r) => r.status !== "ARCHIVED" && r.scanRetiredAt === void 0
    );
  }
  /**
   * @inheritdoc IPaymentRequestService.markScanRetired
   */
  async markScanRetired(coveredThroughMs) {
    const coveredMs = BigInt(coveredThroughMs);
    const retired = [];
    for (const record of this.requests.values()) {
      if (record.scanRetiredAt !== void 0) continue;
      if (!this.isPastDeadline(record, coveredMs)) continue;
      record.scanRetiredAt = coveredThroughMs;
      retired.push(record.paymentId);
    }
    if (retired.length === 0) return;
    try {
      await this.persist();
    } catch (error) {
      for (const paymentId of retired) {
        const record = this.requests.get(paymentId);
        if (record?.scanRetiredAt === coveredThroughMs) delete record.scanRetiredAt;
      }
      throw error;
    }
    this.logger?.debug("Retired payment requests from the scan set", {
      coveredThroughMs,
      paymentIds: retired
    });
  }
  /**
   * @inheritdoc IPaymentRequestService.markFulfilled
   * @throws {PaymentRequestNotFoundError} If no request exists with the given paymentId.
   */
  async markFulfilled(paymentId, fulfillment) {
    const record = this.requests.get(paymentId);
    if (!record) throw new PaymentRequestNotFoundError(paymentId);
    const { commitment, noteAddressHash, value } = fulfillment;
    if (record.fulfilledByCommitments.includes(commitment)) {
      this.logger?.debug("Skipping duplicate fulfillment", { paymentId, commitment });
      return;
    }
    record.fulfilledByCommitments.push(commitment);
    const isGenuineSlotConsumption = BigInt(value) > 0n && record.noteSecretsMap.has(noteAddressHash) && !record.consumedSlots.includes(noteAddressHash);
    if (isGenuineSlotConsumption) {
      record.consumedSlots.push(noteAddressHash);
      if (record.status === "OPEN") record.status = "FULFILLED";
    }
    await this.persist();
    this.logger?.debug("Marked payment request fulfillment", {
      paymentId,
      commitment,
      consumedSlot: isGenuineSlotConsumption,
      consumedSlots: record.consumedSlots.length,
      totalCommitments: record.fulfilledByCommitments.length
    });
  }
  /**
   * @inheritdoc IPaymentRequestService.archive
   * @throws {PaymentRequestNotFoundError} If no request exists with the given paymentId.
   */
  async archive(paymentId) {
    const record = this.requests.get(paymentId);
    if (!record) throw new PaymentRequestNotFoundError(paymentId);
    if (record.status === "ARCHIVED") {
      this.logger?.debug("Skipping archive of already-archived request", { paymentId });
      return;
    }
    record.status = "ARCHIVED";
    await this.persist();
    this.logger?.debug("Archived payment request", { paymentId });
  }
  /**
   * @inheritdoc IPaymentRequestService.clear
   */
  async clear() {
    this.requests.clear();
    await this.storageAdapter.clearState();
    this.logger?.debug("Cleared PaymentRequestService state");
  }
  /**
   * @inheritdoc IPaymentRequestService.exportState
   */
  exportState() {
    return Array.from(this.requests.values()).map((r) => {
      const stored = this.dehydrate(r);
      return { ...stored, noteSecretsMap: Array.from(stored.noteSecretsMap.entries()) };
    });
  }
  /**
   * @inheritdoc IPaymentRequestService.importState
   * @throws {InvalidPaymentRequestState} If the snapshot fails schema validation.
   */
  async importState(records) {
    const parsed = this.schemas.paymentRequestServiceStateSchema.safeParse({ requests: records });
    if (!parsed.success) {
      throw new InvalidPaymentRequestState(parsed.error.issues[0].message);
    }
    this.requests = new Map(
      parsed.data.requests.map((r) => [
        r.paymentId,
        this.hydrate(r)
      ])
    );
    await this.persist();
    this.logger?.debug("Imported PaymentRequestService state", {
      requestCount: this.requests.size
    });
  }
  async persist() {
    const stripped = Array.from(this.requests.values()).map((r) => this.dehydrate(r));
    await this.storageAdapter.saveState({ requests: stripped });
  }
  /**
   * Whether `nowMs` is past the request's scan deadline: `expiresAt` plus
   * {@link SCAN_EXPIRY_GRACE_MS}.
   *
   * This is no longer, by itself, what removes a request from the scan set. The clock
   * passing says nothing about whether a payment made before the deadline was looked for,
   * and that payment is on-chain and matchable forever, so a recipient who scans late
   * would otherwise never find it. `markScanRetired` applies this to a timestamp the scan
   * has actually covered, and the resulting `scanRetiredAt` stamp is what
   * `getScannableRequests` consults.
   *
   * `createdAt` and the configured window are NOT consulted here — see the body for why, and note the consequence: changing `requestExpiryMs` never
   * re-dates an existing record.
   *
   * This is deliberately LATER than the sender-side deadline enforced by
   * `PoolSessionTransfer.prepareFulfillPaymentRequest`, which refuses at `expiresAt` exactly.
   * The two are not meant to agree: the grace covers the interval between a sender passing
   * that check and their transaction actually landing.
   */
  isPastDeadline(record, nowMs) {
    if (record.expiresAt === void 0) return false;
    return nowMs > BigInt(record.expiresAt) + BigInt(SCAN_EXPIRY_GRACE_MS);
  }
  /** Stored record → in-memory record: re-derive the non-persisted private key. */
  hydrate(stored) {
    return {
      ...stored,
      // Pre-#600 snapshots persisted without `consumedSlots`; default so they hydrate cleanly.
      consumedSlots: stored.consumedSlots ?? [],
      paymentPrivKey: this.derivePaymentPrivKey(stored.paymentId)
    };
  }
  /** In-memory record → stored record: drop the re-derivable private key. */
  dehydrate({
    paymentPrivKey: _omit,
    ...stored
  }) {
    return stored;
  }
  derivePaymentKeyPair(paymentId) {
    const viewingKeyPair = this.keystoreManager.getViewingKeyPair();
    return this.cryptoService.derivePaymentRequestKeyPair(
      viewingKeyPair.privateKey,
      this.ownerAddressField,
      paymentId
    );
  }
  derivePaymentPrivKey(paymentId) {
    return this.derivePaymentKeyPair(paymentId).privateKey;
  }
};
var KeystoreManager = class _KeystoreManager {
  privateNullifyingKey;
  privateRevocableKey;
  revocableKeyIndex;
  viewingPrivateKey;
  viewingPublicKey;
  registeredChains = /* @__PURE__ */ new Set();
  /**
   * Creates a KeystoreManager by deriving all three protocol keys from a wallet signature.
   * Delegates to {@link ICryptoService.deriveKeysFromSignature} (two-stage HKDF).
   * @param config - `{ signature, signerAddress, revocableKeyIndex }`. `revocableKeyIndex` MUST
   *   be supplied — pass `0n` for a fresh account, or the persisted value when re-hydrating an
   *   account that has rotated. The SDK does not discover the index from chain; it is the
   *   integrator's responsibility to persist it alongside the rest of the account state.
   * @param dependencies - Required dependencies; must include a `cryptoService` instance.
   * @throws {InvalidSignature} When the signature is not 65 bytes.
   * @throws {InvalidAddress} When the signer address is not 20 bytes.
   */
  static fromSignature(config, dependencies) {
    const derived = dependencies.cryptoService.deriveKeysFromSignature(config);
    return new _KeystoreManager({
      privateNullifyingKey: derived.privateNullifyingKey,
      privateRevocableKey: derived.privateRevocableKey,
      viewingPrivateKey: derived.viewingPrivateKey,
      viewingPublicKey: derived.viewingPublicKey,
      revocableKeyIndex: config.revocableKeyIndex
    });
  }
  /**
   * Creates a new KeystoreManager instance.
   * @param config - The keystore configuration with all pre-derived keys.
   * @throws {InvalidKeystoreManagerConfig} If the config fails schema
   *   validation, or if `viewingPublicKey` does not match the recomputed public key on
   *   `config.curve` (`"x25519"` by default; Stellar passes `"secp256k1"`) — a mismatched pair
   *   would break note decryption and ASP ciphertext processing (incoming notes encrypted to
   *   the wrong public key are undecryptable; deposit ASP ciphertexts the ASP cannot decrypt
   *   are dropped from the association set, blocking spends).
   */
  constructor(config) {
    const result = KeystoreManagerConfigSchema.safeParse(config);
    if (!result.success) {
      throw new InvalidKeystoreManagerConfig(result.error.issues[0].message);
    }
    const curve = config.curve ?? "x25519";
    const privateKeyBytes = utils_js.hexToBytes(config.viewingPrivateKey.slice(2));
    const derivedPub = curve === "x25519" ? ed25519_js.x25519.getPublicKey(privateKeyBytes) : secp256k1_js.secp256k1.getPublicKey(privateKeyBytes, true);
    const suppliedPub = utils_js.hexToBytes(config.viewingPublicKey.slice(2));
    if (bytesToBigIntBE(derivedPub) !== bytesToBigIntBE(suppliedPub)) {
      throw new InvalidKeystoreManagerConfig(
        `viewingPublicKey does not match ${curve}.getPublicKey(viewingPrivateKey)`
      );
    }
    this.privateNullifyingKey = config.privateNullifyingKey;
    this.privateRevocableKey = config.privateRevocableKey;
    this.revocableKeyIndex = BigInt(config.revocableKeyIndex);
    this.viewingPrivateKey = config.viewingPrivateKey;
    this.viewingPublicKey = config.viewingPublicKey;
  }
  /** @inheritdoc IKeystoreManager.getPrivateNullifyingKey */
  getPrivateNullifyingKey() {
    return this.privateNullifyingKey;
  }
  /** @inheritdoc IKeystoreManager.getPrivateRevocableKey */
  getPrivateRevocableKey() {
    return this.privateRevocableKey;
  }
  /** @inheritdoc IKeystoreManager.getRevocableKeyIndex */
  getRevocableKeyIndex() {
    return bigintToHex(this.revocableKeyIndex);
  }
  /** @inheritdoc IKeystoreManager.getViewingKeyPair */
  getViewingKeyPair() {
    return {
      privateKey: this.viewingPrivateKey,
      publicKey: this.viewingPublicKey
    };
  }
  /**
   * @inheritdoc IKeystoreManager.applyRotation
   * @throws {InvalidRotationIndex} When `newIndex` is not strictly greater than the current index.
   */
  applyRotation(newIndex, newKey) {
    const newIndexBig = BigInt(newIndex);
    if (newIndexBig <= this.revocableKeyIndex) {
      throw new InvalidRotationIndex(this.revocableKeyIndex, newIndexBig);
    }
    this.privateRevocableKey = newKey;
    this.revocableKeyIndex = newIndexBig;
  }
  /** @inheritdoc IKeystoreManager.isRegistered */
  isRegistered(chainId) {
    return this.registeredChains.has(chainId);
  }
  /** @inheritdoc IKeystoreManager.markRegistered */
  markRegistered(chainId) {
    if (this.registeredChains.has(chainId)) {
      throw new AlreadyRegistered(chainId);
    }
    this.registeredChains.add(chainId);
  }
};

// src/services/ASPClient.ts
var ASPClient = class {
  providers;
  merkleService;
  aspRegistryInteractor;
  publicKey;
  logger;
  /**
   * Cached on-chain `latestASPRoot` with a wall-clock TTL. The root is the
   * trust anchor for `getAssociationSetLeaves` verification; re-reading it
   * via `eth_call` on every leaves fetch would multiply RPC pressure under
   * burst. TTL is short enough that a stale anchor can't shadow new ASP
   * updates for long.
   */
  cachedASPRoot = null;
  /**
   * @throws {InvalidASPClientConfig} When the configuration is invalid.
   */
  constructor(config, dependencies) {
    const validated = ASPClientConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidASPClientConfig(validated.error.issues[0].message);
    }
    this.providers = config.providers;
    this.merkleService = config.merkleService;
    this.aspRegistryInteractor = config.aspRegistryInteractor;
    this.publicKey = config.publicKey;
    this.logger = dependencies?.logger;
    this.logger?.debug("ASPClient initialized", { providerCount: this.providers.length });
  }
  /**
   * @inheritdoc IASPClient.getAssociationSetRoot
   * @throws {ASPUnavailable} When all providers fail.
   */
  async getAssociationSetRoot() {
    return this.tryProviders((provider) => provider.getRoot());
  }
  /**
   * @inheritdoc IASPClient.getAssociationSetLeaves
   * @throws {ASPLeavesRootMismatch} When the LeanIMT root of the returned leaves
   *   does not match the on-chain `latestASPRoot`. Subclass of {@link ASPUnavailable}
   *   so `tryProviders` falls through to the next provider on mismatch.
   * @throws {ASPUnavailable} When all providers fail (fetch or verification).
   */
  async getAssociationSetLeaves() {
    return this.tryProviders(async (provider) => {
      const leaves = await provider.getLeaves();
      const maxLeaves = 2 ** ASSOCIATION_SET_MAX_DEPTH;
      if (leaves.length > maxLeaves) {
        throw new ASPUnavailable(
          `ASP returned ${leaves.length} leaves, exceeds the maximum of ${maxLeaves}`
        );
      }
      const computedRoot = await this.merkleService.computeRoot(leaves);
      await this.assertLeavesMatchChainRoot(computedRoot, leaves.length);
      return leaves;
    });
  }
  /**
   * @inheritdoc IASPClient.getMerkleProof
   * @throws {LabelNotInSet} When the label is not found in the association set.
   * @throws {ASPUnavailable} When all providers fail to return leaves.
   */
  async getMerkleProof(labelHash) {
    const leaves = await this.getAssociationSetLeaves();
    try {
      return await this.merkleService.generateMerkleProof(leaves, labelHash);
    } catch (error) {
      if (error instanceof LeafNotFound) {
        throw new LabelNotInSet(error.message);
      }
      throw error;
    }
  }
  /**
   * @inheritdoc IASPClient.getLabelStatus
   * @throws {ASPUnavailable} When all providers fail.
   */
  async getLabelStatus(label) {
    return this.tryProviders((provider) => provider.getLabelStatus(label));
  }
  /**
   * @inheritdoc IASPClient.getASPPublicKey
   * @throws {ASPUnavailable} When all providers fail and no public key is configured.
   */
  async getASPPublicKey() {
    if (this.publicKey) {
      return this.publicKey;
    }
    return this.tryProviders((provider) => provider.getASPPublicKey());
  }
  /**
   * Asserts the provider-computed leaves root matches the on-chain
   * `latestASPRoot`. Compares against the cached root first; on mismatch
   * forces one bypass-cache re-read of the on-chain root and retries
   * before declaring tampering, since the cache may be stale across a
   * legitimate on-chain root advance. Fresh on-chain root is
   * authoritative either way.
   *
   * @throws {ASPLeavesRootMismatch} When both cached and fresh on-chain
   *   roots disagree with the computed leaves root.
   */
  async assertLeavesMatchChainRoot(computedRoot, leafCount) {
    const computed = computedRoot.toLowerCase();
    const cachedRoot = await this.getCachedASPRoot();
    if (computed === cachedRoot.toLowerCase()) return;
    const freshRoot = await this.refreshCachedASPRoot();
    if (computed === freshRoot.toLowerCase()) return;
    throw new ASPLeavesRootMismatch(
      `expected ${freshRoot}, got ${computedRoot} over ${leafCount} leaves`
    );
  }
  async tryProviders(fn) {
    const errors = [];
    for (const provider of this.providers) {
      try {
        return await fn(provider);
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        this.logger?.warn("Provider failed, trying next", {
          error: err.message
        });
        errors.push(err);
      }
    }
    const messages = errors.map((e) => e.message).join("; ");
    throw new ASPUnavailable(`All providers failed: ${messages}`);
  }
  /**
   * Returns the on-chain `latestASPRoot`, served from a short TTL cache.
   * The cache exists because every `getAssociationSetLeaves` call now needs
   * the root for verification — without caching, that's an extra `eth_call`
   * per leaves fetch (and per-provider retry inside `tryProviders`).
   */
  async getCachedASPRoot() {
    const now = Date.now();
    if (this.cachedASPRoot !== null && now - this.cachedASPRoot.fetchedAtMs < ASP_ROOT_CACHE_TTL_MS) {
      return this.cachedASPRoot.value;
    }
    return this.refreshCachedASPRoot();
  }
  /**
   * Force-fetches `latestASPRoot` from the chain, bypassing the TTL cache,
   * and replaces the cached value. Used by the leaves-verification path
   * when a comparison against the cached root fails — the cache may be
   * stale across an on-chain root advance, so re-reading bypasses the
   * spurious-failure window before declaring tampering.
   */
  async refreshCachedASPRoot() {
    const value = await this.aspRegistryInteractor.getLatestASPRoot();
    this.cachedASPRoot = { value, fetchedAtMs: Date.now() };
    return value;
  }
};

// src/services/HTTPClient.ts
var HTTPClient = class {
  timeout;
  retryAttempts;
  retryDelay;
  headers;
  logger;
  /**
   * Creates a new DefaultHTTPClient instance.
   * @param config - Optional configuration for timeout, retries, and default headers.
   * @param dependencies - Optional dependencies (logger).
   * @throws {HTTPRequestFailed} If the configuration is invalid.
   */
  constructor(config, dependencies) {
    const validated = HTTPClientConfigSchema.safeParse(config ?? {});
    if (!validated.success) {
      throw new HTTPRequestFailed(
        `DefaultHTTPClient initialization error: ${validated.error.issues[0].message}`
      );
    }
    this.timeout = validated.data.timeout;
    this.retryAttempts = validated.data.retryAttempts;
    this.retryDelay = validated.data.retryDelay;
    this.headers = validated.data.headers ?? { "Content-Type": "application/json" };
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc IHTTPClient.get
   * @throws {HTTPRequestFailed} If the request fails after all retry attempts.
   * @throws {HTTPResponseError} If the server returns a non-ok status code.
   */
  async get(url, options) {
    return this.request(url, { method: "GET" }, options);
  }
  /**
   * @inheritdoc IHTTPClient.post
   * @throws {HTTPRequestFailed} If the request fails after all retry attempts.
   * @throws {HTTPResponseError} If the server returns a non-ok status code.
   */
  async post(url, body, options) {
    return this.request(
      url,
      {
        method: "POST",
        body: JSON.stringify(body)
      },
      options
    );
  }
  /**
   * @inheritdoc IHTTPClient.getBinary
   * @throws {HTTPRequestFailed} If the request fails after all retry attempts.
   * @throws {HTTPResponseError} If the server returns a non-ok status code.
   */
  async getBinary(url, options) {
    return this.request(url, { method: "GET" }, options, "binary");
  }
  async request(url, init, options, parseAs = "json") {
    let lastError;
    const requestTimeout = options?.timeout ?? this.timeout;
    const mergedHeaders = { ...this.headers, ...options?.headers };
    for (let attempt = 0; attempt <= this.retryAttempts; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), requestTimeout);
        if (options?.signal) {
          if (options.signal.aborted) {
            controller.abort();
          } else {
            options.signal.addEventListener("abort", () => controller.abort(), {
              once: true
            });
          }
        }
        const response = await fetch(url, {
          ...init,
          headers: mergedHeaders,
          signal: controller.signal,
          // Per-request, not blanket. Freshness-sensitive callers (ASP root/leaves) pass
          // "no-store" so a browser HTTP cache cannot serve a stale set; content-addressed
          // IPFS fetches leave it unset so immutable bytes stay cacheable. Undefined means
          // the platform default.
          cache: options?.cache
        });
        if (!response.ok) {
          const errorBody = await response.text().catch(() => void 0);
          clearTimeout(timeoutId);
          throw new HTTPResponseError(response.status, response.statusText, errorBody);
        }
        try {
          if (parseAs === "binary") {
            return new Uint8Array(await response.arrayBuffer());
          }
          return await response.json();
        } finally {
          clearTimeout(timeoutId);
        }
      } catch (error) {
        if (error instanceof HTTPResponseError) {
          throw error;
        }
        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < this.retryAttempts) {
          this.logger?.debug("Request failed, retrying...", {
            attempt: attempt + 1,
            url,
            error: lastError.message
          });
          await sleep(this.retryDelay);
        }
      }
    }
    throw new HTTPRequestFailed(lastError.message);
  }
};

// src/services/keystoreEip712.ts
function buildSetAuthPolicyTypedData(args) {
  return {
    domain: {
      name: KEYSTORE_EIP712_DOMAIN_NAME,
      version: KEYSTORE_EIP712_DOMAIN_VERSION,
      chainId: args.chainId,
      verifyingContract: args.keystoreAddress
    },
    types: SET_AUTH_POLICY_TYPES,
    primaryType: SET_AUTH_POLICY_PRIMARY_TYPE,
    message: {
      account: args.account,
      authDigest: BigInt(args.authDigest),
      nullifyingKeyHash: BigInt(args.nullifyingKeyHash),
      deadline: BigInt(args.deadline)
    }
  };
}

// src/utils/Erc20Approval.ts
function planApprovals(current, needed, encode3) {
  if (current >= needed) return [];
  return current === 0n ? [encode3(needed)] : [encode3(0n), encode3(needed)];
}

// src/services/poolSessions/PoolSessionDeposit.ts
var PoolSessionDeposit = class {
  ownerAddress;
  cryptoService;
  witnessPreparationService;
  proofService;
  entrypointInteractor;
  noteManager;
  aspClient;
  keystoreManager;
  noteComputationService;
  keystoreInteractor;
  poolVaultInteractor;
  rpcInteractor;
  contextHashService;
  preparedTxVerifier;
  addressFieldConverter;
  addressEqualityComparator;
  schemas;
  logger;
  /**
   * @throws {InvalidPoolSessionConfig} When the owner or entrypoint address is invalid.
   */
  constructor(config, deps) {
    this.schemas = makePoolSessionDepositSchemas(config.addressSchema);
    const validated = this.schemas.poolSessionDepositConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidPoolSessionConfig(validated.error.issues[0].message);
    }
    this.ownerAddress = config.ownerAddress;
    this.cryptoService = config.cryptoService;
    this.witnessPreparationService = config.witnessPreparationService;
    this.proofService = config.proofService;
    this.entrypointInteractor = config.entrypointInteractor;
    this.noteManager = config.noteManager;
    this.aspClient = config.aspClient;
    this.keystoreManager = config.keystoreManager;
    this.noteComputationService = config.noteComputationService;
    this.keystoreInteractor = config.keystoreInteractor;
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.contextHashService = config.contextHashService;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.addressFieldConverter = config.addressFieldConverter;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionDeposit.prepareDeposit
   * @throws {InvalidDepositParams} When tokenId or value fails validation.
   * @throws {AssetNotEnabled} When the asset is disabled in the Entrypoint config.
   * @throws {BelowMinimumAmount} When the deposit amount is below the configured minimum.
   * @throws {DepositWitnessFailed} When witness building fails.
   * @throws {DepositProofFailed} When proof generation fails.
   * @throws {AllowanceCheckFailed} When the ERC-2 allowance check fails.
   */
  async prepareDeposit(params) {
    const validatedParams = this.schemas.depositParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new InvalidDepositParams(validatedParams.error.issues[0].message);
    }
    const { tokenId, value } = params;
    const noteSecret = this.cryptoService.generateSecret();
    const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
      this.addressFieldConverter.toField(this.ownerAddress),
      noteSecret
    );
    const viewingKeyPair = this.keystoreManager.getViewingKeyPair();
    const result = await this.prepareDepositInternal({
      tokenId,
      value,
      noteAddressHash,
      noteSecret,
      publicViewingKey: viewingKeyPair.publicKey,
      ownerAddress: this.ownerAddress
    });
    return {
      ...result,
      pendingNote: { ...result.pendingNote, isOwned: true }
    };
  }
  /**
   * @inheritdoc IPoolSessionDeposit.prepareDepositFor
   * @throws {InvalidDepositParams} When params fail validation.
   * @throws {AssetNotEnabled} When the asset is disabled in the Entrypoint config.
   * @throws {BelowMinimumAmount} When the deposit amount is below the configured minimum.
   * @throws {DepositWitnessFailed} When witness building fails.
   * @throws {DepositProofFailed} When proof generation fails.
   * @throws {AllowanceCheckFailed} When the ERC-20 allowance check fails.
   * @throws {DepositRecipientViewingKeyUnregistered} When `discoveryData.evmAddress` has no
   *   registered viewing key and `allowOutOfBandFallback` was not set.
   */
  async prepareDepositFor(params) {
    const validatedParams = this.schemas.depositForParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new InvalidDepositParams(validatedParams.error.issues[0].message);
    }
    const resolvedParams = await this.resolveDepositForParams(params);
    const result = await this.prepareDepositInternal(resolvedParams);
    if (resolvedParams.noteSecret && !resolvedParams.publicViewingKey) {
      return { ...result, noteSecret: resolvedParams.noteSecret };
    }
    return result;
  }
  /**
   * @inheritdoc IPoolSessionDeposit.deposit
   */
  async deposit(params) {
    const result = await this.prepareDeposit(params);
    return this.executeDeposit(result);
  }
  /**
   * @inheritdoc IPoolSessionDeposit.executeDeposit
   */
  async executeDeposit(result) {
    const identity = (tx) => JSON.stringify(
      tx,
      (_key, value) => typeof value === "bigint" ? value.toString() : value
    );
    const approvals = [
      ...result.approvalTxs ?? [],
      ...result.approvalTx ? [result.approvalTx] : []
    ].filter((tx, i, all) => all.findIndex((o) => identity(o) === identity(tx)) === i);
    for (const approvalTx of approvals) {
      this.assertApprovalTx(approvalTx, result.pendingNote.tokenId);
    }
    this.preparedTxVerifier.assertMatches(result.depositTx, {
      to: this.entrypointInteractor.getAddress(),
      operation: "deposit"
    });
    for (const approvalTx of approvals) {
      const approvalHash = await this.entrypointInteractor.submitTransaction(approvalTx);
      const approvalReceipt = await this.rpcInteractor.waitForTransactionReceipt(approvalHash);
      if (!approvalReceipt.status) {
        throw new PoolSessionDepositBaseError("ERC-20 approval transaction reverted");
      }
    }
    const txHash = await this.entrypointInteractor.submitTransaction(result.depositTx);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    if (txReceipt.status && result.pendingNote.isOwned) {
      const blockTimestamp = await resolveCommitmentTimestamp(
        this.poolVaultInteractor,
        result.pendingNote.commitment,
        { logger: this.logger }
      );
      if (blockTimestamp === null) {
        this.logger?.warn(
          "Deposit succeeded but commitment timestamp could not be resolved; note not persisted locally \u2014 discoverNotes() will recover it",
          {
            commitment: result.pendingNote.commitment,
            txHash: txReceipt.txHash
          }
        );
      } else {
        this.noteManager.addNote({
          ...result.pendingNote,
          noteSecret: result.pendingNote.noteSecret,
          status: "PENDING" /* PENDING */,
          createdAtBlock: blockTimestamp,
          spentAtBlock: null,
          txHash: txReceipt.txHash
        });
      }
    }
    return txReceipt;
  }
  /**
   * @inheritdoc IPoolSessionDeposit.depositFor
   * @throws {InvalidDepositParams} When `discoveryData.allowOutOfBandFallback` is set — this
   *   one-shot method returns only a `TxReceipt`, with no channel to hand back a recovered
   *   `noteSecret` if the fallback fires. Use `prepareDepositFor` + `executeDeposit` instead
   *   and deliver `PrepareDepositResult.noteSecret` yourself.
   */
  async depositFor(params) {
    if (params.discoveryData && "evmAddress" in params.discoveryData && params.discoveryData.allowOutOfBandFallback) {
      throw new InvalidDepositParams(
        "depositFor() cannot honor allowOutOfBandFallback \u2014 it returns only a TxReceipt, with no channel to hand back a recovered noteSecret. Use prepareDepositFor() + executeDeposit() and deliver PrepareDepositResult.noteSecret yourself."
      );
    }
    const result = await this.prepareDepositFor(params);
    return this.executeDeposit(result);
  }
  /**
   * Shared deposit pipeline used by both self-deposit and deposit-for flows.
   * Computes the commitment hash chain (precommitment → label → commitment),
   * generates the ZK proof, encrypts the note data when discovery info is available,
   * and builds the calldata.
   *
   * @param params - Resolved deposit parameters with noteAddressHash and optional discovery fields.
   * @returns The prepared deposit result with calldata, pending note, and optional approval tx.
   */
  async prepareDepositInternal(params) {
    const { noteAddressHash, tokenId, value, noteSecret, publicViewingKey, ownerAddress } = params;
    const tokenIdField = this.addressFieldConverter.toTokenIdField(tokenId);
    const depositSecret = params.depositSecret ?? this.cryptoService.generateSecret();
    const assetConfig = await this.validateAssetConfig(tokenId, value);
    const precommitment = this.noteComputationService.computePrecommitment(
      noteAddressHash,
      tokenIdField,
      value
    );
    const label = this.noteComputationService.computeLabel(precommitment, depositSecret);
    const commitment = this.noteComputationService.computeFullCommitment({
      noteAddressHash,
      tokenId: tokenIdField,
      value,
      label
    });
    const suppliedNoteData = typeof params.noteData === "function" ? this.resolveNoteDataBuilder(params.noteData, {
      tokenId,
      value,
      noteAddressHash,
      depositSecret,
      label,
      commitment
    }) : params.noteData;
    const noteData = suppliedNoteData ?? (noteSecret && publicViewingKey ? this.noteComputationService.generateNoteData(
      { noteSecret, value, tokenId: tokenIdField, label },
      publicViewingKey
    ) : EMPTY_NOTE_DATA);
    const context = this.contextHashService.computeDepositContext(noteData);
    const witness = await this.witnessPreparationService.buildDepositWitness({
      noteAddressHash,
      tokenId: tokenIdField,
      value,
      context,
      depositSecret
    });
    const proofResult = await this.proofService.proveDeposit(witness);
    const aspCiphertext = await this.generateASPCipherText({
      noteAddressHash: witness.noteAddressHash,
      tokenId: tokenIdField,
      value,
      depositSecret,
      metadata: "0x0"
    });
    const msgValue = this.computeMsgValue(tokenId, value, assetConfig.vettingFeeBPS);
    const formattedProof = this.proofService.formatForChain(proofResult);
    const depositTx = await this.entrypointInteractor.encodeDeposit(
      formattedProof,
      noteData,
      aspCiphertext,
      msgValue,
      tokenId
    );
    const approvalTxs = await this.buildApprovalTxs(tokenId, value, assetConfig.vettingFeeBPS);
    this.logger?.info("Deposit prepared", { commitment, label });
    const pendingNote = {
      noteAddressHash,
      commitment,
      value,
      tokenId,
      label,
      status: "PENDING" /* PENDING */,
      isOwned: false,
      ownerAddress: ownerAddress ?? EMPTY_ADDRESS,
      noteSecret: noteSecret ?? EMPTY_BYTES32,
      depositSecret
    };
    return {
      pendingNote,
      depositTx,
      approvalTxs,
      approvalTx: approvalTxs[approvalTxs.length - 1] ?? null
    };
  }
  /**
   * Resolves `DepositForParams` into the flat `DepositInternalParams` consumed by the pipeline.
   *
   * - Path A (`noteAddressHash` only): blind cold-start, no note announcement.
   * - Path B variant 1 (`evmAddress`): SDK fetches viewing key, generates noteSecret if absent,
   *   computes noteAddressHash. Unregistered recipient throws
   *   `DepositRecipientViewingKeyUnregistered` by default; `allowOutOfBandFallback: true` opts
   *   into resolving with `noteSecret` set and no `publicViewingKey` (no on-chain announcement —
   *   `prepareDepositFor` surfaces the secret via `PrepareDepositResult.noteSecret`).
   * - Path B variant 2 (`publicViewingKey`): caller provides everything.
   *
   * @param params - The validated depositFor parameters.
   * @returns The resolved internal parameters.
   * @throws {DepositRecipientViewingKeyUnregistered} See Path B variant 1 above.
   * @throws {InvalidDepositParams} When `discoveryData.evmAddress` is this session's own address.
   */
  async resolveDepositForParams(params) {
    if (params.noteAddressHash) {
      return {
        tokenId: params.tokenId,
        value: params.value,
        noteAddressHash: params.noteAddressHash,
        noteData: params.noteData,
        depositSecret: params.depositSecret
      };
    }
    const { discoveryData } = params;
    if ("evmAddress" in discoveryData) {
      if (this.addressEqualityComparator.equals(discoveryData.evmAddress, this.ownerAddress)) {
        throw new InvalidDepositParams(
          "discoveryData.evmAddress is this session's own address. Use prepareDeposit to deposit for yourself"
        );
      }
      const noteSecret = discoveryData.noteSecret ?? this.cryptoService.generateSecret();
      const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
        this.addressFieldConverter.toField(discoveryData.evmAddress),
        noteSecret
      );
      const resolved = await resolveRecipientViewingKey(
        discoveryData.evmAddress,
        this.keystoreInteractor,
        {
          allowOutOfBandFallback: discoveryData.allowOutOfBandFallback,
          onUnregistered: (evmAddress) => new DepositRecipientViewingKeyUnregistered(`${evmAddress}`)
        }
      );
      if (resolved.kind === "outOfBand") {
        this.logger?.warn(
          "Recipient viewing key not registered \u2014 falling back to out-of-band (caller opted in)",
          { recipientEvmAddress: discoveryData.evmAddress }
        );
        return {
          tokenId: params.tokenId,
          value: params.value,
          noteAddressHash,
          noteSecret,
          ownerAddress: discoveryData.evmAddress
        };
      }
      return {
        tokenId: params.tokenId,
        value: params.value,
        noteAddressHash,
        noteSecret,
        publicViewingKey: resolved.publicViewingKey,
        ownerAddress: discoveryData.evmAddress
      };
    }
    return {
      tokenId: params.tokenId,
      value: params.value,
      noteAddressHash: discoveryData.noteAddressHash,
      noteSecret: discoveryData.noteSecret,
      publicViewingKey: discoveryData.publicViewingKey
    };
  }
  /**
   * Calls a caller-supplied {@link NoteDataBuilder} with the fixed note and validates what it
   * returns.
   *
   * @throws {InvalidDepositParams} When the builder throws or returns a malformed payload.
   */
  resolveNoteDataBuilder(builder, note) {
    let built;
    try {
      built = builder(note);
    } catch (error) {
      throw new InvalidDepositParams(
        `noteData builder failed: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (typeof built?.then === "function") {
      throw new InvalidDepositParams(
        "noteData builder returned a Promise. The builder must be synchronous"
      );
    }
    const validated = this.schemas.noteDataPayloadSchema.safeParse(built);
    if (!validated.success) {
      throw new InvalidDepositParams(
        `noteData builder returned an invalid payload: ${validated.error.issues[0].message}`
      );
    }
    const payload = built;
    return { hint: payload.hint, data: payload.data };
  }
  /**
   * Fetches the on-chain asset config and rejects disabled assets or amounts below minimum.
   *
   * @param tokenId - The token address to validate.
   * @param value - The deposit amount to check against the minimum.
   * @returns The validated asset configuration.
   */
  async validateAssetConfig(tokenId, value) {
    try {
      const config = await this.entrypointInteractor.getAssetConfig(tokenId);
      if (!config.enabled) {
        throw new AssetNotEnabled(`${tokenId}`);
      }
      if (BigInt(value) < BigInt(config.minAmount)) {
        throw new BelowMinimumAmount(`value ${value} is below minimum ${config.minAmount}`);
      }
      return config;
    } catch (error) {
      if (error instanceof PoolSessionDepositBaseError) {
        throw error;
      }
      throw new InvalidDepositParams(error instanceof Error ? error.message : String(error));
    }
  }
  /**
   * Returns `value + vettingFee` for native ETH deposits, `0x0` for ERC-20s.
   *
   * @param tokenId - The token address (native ETH or ERC-20).
   * @param value - The deposit amount.
   * @param vettingFeeBPS - The vetting fee in basis points.
   * @returns The msg.value to send with the transaction.
   */
  computeMsgValue(tokenId, value, vettingFeeBPS) {
    if (this.addressEqualityComparator.equals(tokenId, NATIVE_ASSET_ADDRESS)) {
      const valueBigInt = BigInt(value);
      const feeBPS = BigInt(vettingFeeBPS);
      const fee = valueBigInt * feeBPS / 10000n;
      return bigintToHex(valueBigInt + fee);
    }
    return bigintToHex(0n);
  }
  /**
   * Builds an ERC-20 `approve` tx for `value + fee` if the current allowance is insufficient.
   *
   * @param tokenId - The ERC-20 token address.
   * @param value - The deposit amount.
   * @param vettingFeeBPS - The vetting fee in basis points.
   * @returns A prepared approval transaction, or null if allowance is sufficient or token is native ETH.
   */
  async buildApprovalTxs(tokenId, value, vettingFeeBPS) {
    if (this.addressEqualityComparator.equals(tokenId, NATIVE_ASSET_ADDRESS)) {
      return [];
    }
    const currentAllowance = await this.entrypointInteractor.getAllowance(
      tokenId,
      this.ownerAddress,
      this.entrypointInteractor.getAddress()
    );
    const valueBigInt = BigInt(value);
    const feeBPS = BigInt(vettingFeeBPS ?? 0n);
    const fee = valueBigInt * feeBPS / 10000n;
    const totalAmount = valueBigInt + fee;
    const amounts = planApprovals(BigInt(currentAllowance), totalAmount, (amount) => amount);
    const approvals = [];
    for (const amount of amounts) {
      approvals.push(await this.entrypointInteractor.encodeApprove(tokenId, bigintToHex(amount)));
    }
    return approvals;
  }
  /**
   * Validates a prepared ERC-20 approval before signing: it must target the
   * deposit token, call `approve`, and name the Entrypoint as the spender.
   * The spender check is the load-bearing one — a tampered `approvalTx` that
   * kept the right token + selector but swapped in an attacker spender would
   * otherwise have the wallet grant the attacker an allowance. The approved
   * amount is intentionally not pinned: over-approving the Entrypoint (a
   * trusted contract) is not a theft vector.
   *
   * @throws {UnexpectedTransactionTarget} On token, selector, or spender mismatch.
   */
  assertApprovalTx(approvalTx, token) {
    const { args } = this.preparedTxVerifier.assertMatches(approvalTx, {
      to: token,
      operation: "approve"
    });
    const expectedSpender = this.entrypointInteractor.getAddress();
    const spender = args[0];
    if (!this.addressEqualityComparator.equals(spender, expectedSpender)) {
      throw new UnexpectedTransactionTarget(
        `approval spender ${spender} does not match Entrypoint ${expectedSpender}`
      );
    }
  }
  /**
   * Encrypts the deposit payload for the ASP using an ephemeral X25519
   * keypair (ECDH with the ASP's public key). The ciphertext prefix is the
   * ephemeral public key — not the depositor's long-term viewing key —
   * so the on-chain `LabelRegistered` event cannot be joined with the
   * keystore's `setViewingKey` registrations to deanonymize the depositor.
   *
   * @param payload - The deposit metadata to encrypt (noteAddressHash, tokenId, value, depositSecret).
   * @returns The ASP ciphertext as `ephemeralPublicKey ‖ encrypted`.
   */
  async generateASPCipherText(payload) {
    const aspPublicKey = await this.aspClient.getASPPublicKey();
    return encodeASPCipherText(
      payload,
      { aspPublicKey },
      { cryptoService: this.cryptoService, logger: this.logger }
    );
  }
};

// src/services/poolSessions/TransactOrchestrator.ts
var TransactOrchestrator = class {
  ownerAddress;
  poolAddress;
  noteManager;
  keystoreManager;
  witnessPreparationService;
  proofService;
  keystoreInteractor;
  poolVaultInteractor;
  aspClient;
  cryptoService;
  noteComputationService;
  rpcInteractor;
  contextHashService;
  payoutRoutingCodec;
  relayBatchCodec;
  addressFieldConverter;
  addressEqualityComparator;
  logger;
  /**
   * @throws {InvalidPoolSessionTransactConfig} When the config is invalid.
   */
  constructor(config, deps) {
    const configSchema = makeTransactOrchestratorConfigSchema(config.addressSchema);
    const validated = configSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidPoolSessionTransactConfig(validated.error.issues[0].message);
    }
    this.ownerAddress = config.ownerAddress;
    this.poolAddress = config.poolVaultInteractor.getAddress();
    this.noteManager = config.noteManager;
    this.keystoreManager = config.keystoreManager;
    this.witnessPreparationService = config.witnessPreparationService;
    this.proofService = config.proofService;
    this.keystoreInteractor = config.keystoreInteractor;
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.aspClient = config.aspClient;
    this.cryptoService = config.cryptoService;
    this.noteComputationService = config.noteComputationService;
    this.rpcInteractor = config.rpcInteractor;
    this.contextHashService = config.contextHashService;
    this.payoutRoutingCodec = config.payoutRoutingCodec;
    this.relayBatchCodec = config.relayBatchCodec;
    this.addressFieldConverter = config.addressFieldConverter;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.logger = deps?.logger;
  }
  /** Submits a prepared transaction to the PoolVault. */
  async submit(tx) {
    return this.poolVaultInteractor.submitTransaction(tx);
  }
  /** @inheritdoc ITransactOrchestrator.warmMerkleCaches */
  async warmMerkleCaches() {
    await Promise.all([
      this.keystoreInteractor.getKeystoreLeaves(),
      this.poolVaultInteractor.getStateLeaves()
    ]);
  }
  /**
   * @inheritdoc ITransactOrchestrator.previewOutputCount
   * @throws {InvalidTransactParams} If the input count is out of range or a commitment repeats.
   * @throws {TransactNoteNotActive} If an input note is not ACTIVE.
   */
  previewOutputCount(inputCommitments, amount, withRecipient) {
    const notesByLabel = groupByLabel(this.resolveAndValidateInputNotes(inputCommitments));
    if (!withRecipient) return notesByLabel.size;
    let remaining = BigInt(amount);
    let recipientNotes = 0;
    for (const notes of notesByLabel.values()) {
      if (remaining <= 0n) break;
      const total = this.computeTotalNoteValue(notes);
      remaining -= total >= remaining ? remaining : total;
      recipientNotes++;
    }
    return notesByLabel.size + recipientNotes;
  }
  /**
   * Unified transact pipeline used by both transfer and withdraw flows.
   * Resolves inputs, builds output notes, generates the witness + proof, and
   * returns everything the caller needs for submission and deferred persistence.
   *
   * Recipient noteData is encrypted and published only when
   * `params.recipient?.kind === "discoverable"`. `blind` and `outOfBand` produce
   * the same on-chain footprint (no recipient Note event).
   *
   * @throws {KeystoreNotRegistered} When the owner has no registered keystore and the call is not a
   *   register-and-withdraw bundle (`pendingKeystoreRegistration`). Registered accounts whose session
   *   keys still miss the tree fail later, in witness building.
   * @throws {RegistrationCheckFailed} When the on-chain registration read fails.
   */
  async prepareTransact(params) {
    const {
      inputCommitments,
      amount,
      tokenId,
      relayAddress,
      processorAddress,
      feeAmount,
      transactParams,
      amountOut,
      recipient,
      recipientAddress,
      nativeGas,
      feeRecipient,
      pendingKeystoreRegistration
    } = params;
    const totalSpent = BigInt(amount) + BigInt(feeAmount);
    this.logger?.debug("Preparing transact", {
      inputCommitments,
      amount,
      hasRecipient: !!recipient,
      recipientDiscoverable: !!recipient?.publicViewingKey
    });
    const { inputNotes } = this.resolveAndValidateTransactInputs(
      inputCommitments,
      bigintToHex(totalSpent),
      tokenId
    );
    const { changeNotes, recipientNotes } = this.getTransactOutputNotes(
      inputNotes,
      amount,
      feeAmount,
      tokenId,
      recipient
    );
    const computedTransactParams = transactParams ?? this.getTransactParams({
      recipient: recipientAddress,
      feeRecipient: feeRecipient ?? relayAddress,
      processorAddress,
      feeAmount: BigInt(feeAmount),
      nativeGas: BigInt(nativeGas ?? "0x0")
    });
    const notesData = this.buildNotesData(changeNotes, recipientNotes, tokenId, recipient);
    const nInputs = inputNotes.length;
    const mOutputs = changeNotes.length + recipientNotes.length;
    if (!pendingKeystoreRegistration) {
      await assertKeystoreRegistered(this.keystoreInteractor, this.ownerAddress);
    }
    const [stateLeaves, keystoreLeaves, aspLeaves] = await this.fetchMerkleLeaves();
    const privateNullifyingKey = this.keystoreManager.getPrivateNullifyingKey();
    const privateRevocableKey = this.keystoreManager.getPrivateRevocableKey();
    const context = this.computeTransactContext(computedTransactParams, notesData);
    const isInternalTransfer = BigInt(amountOut) === 0n;
    const witnessInputs = {
      inputNotes,
      changeNotes,
      recipientNotes,
      ownerAddress: this.addressFieldConverter.toField(this.ownerAddress),
      privateNullifyingKey,
      privateRevocableKey,
      tokenId: this.addressFieldConverter.toTokenIdField(tokenId),
      amountOut,
      tokenIdOut: isInternalTransfer ? EMPTY_ADDRESS : this.addressFieldConverter.toTokenIdField(tokenId),
      context,
      stateLeaves,
      keystoreLeaves,
      aspLeaves,
      pendingKeystoreRegistration
    };
    const { transactTx, proof } = await this.buildWitnessAndProve(
      witnessInputs,
      nInputs,
      mOutputs,
      computedTransactParams,
      notesData,
      tokenId,
      // A register-and-withdraw proof is anchored to a keystore root that only exists once
      // the bundled registration lands: nothing can simulate it before then.
      pendingKeystoreRegistration !== void 0
    );
    const spentNullifiers = proof.publicSignals.slice(0, nInputs).map((signal) => bigintToHex(BigInt(signal)));
    return {
      changePendingNotes: changeNotes,
      recipientPendingNotes: recipientNotes,
      transactTx,
      spentNotes: inputNotes,
      spentNullifiers,
      notesData,
      proof
    };
  }
  /**
   * @inheritdoc ITransactOrchestrator.persistNoteUpdates
   */
  async persistNoteUpdates(spentNotes, pendingOutputNotes, txHash, verification) {
    if (!verification) {
      this.logger?.warn(
        "Skipping note SPENT persistence \u2014 persistNoteUpdates was called without the required receipt verification. Relying on discoverNotes() as the backstop.",
        { txHash }
      );
      return false;
    }
    if (!this.receiptConfirmsSpentNullifiers(verification, txHash)) {
      return false;
    }
    for (const note of spentNotes) {
      this.noteManager.updateNoteStatus(note.commitment, "SPENT" /* SPENT */);
    }
    for (const pending of pendingOutputNotes) {
      const commitmentTimeStamp = await resolveCommitmentTimestamp(
        this.poolVaultInteractor,
        pending.commitment,
        { logger: this.logger }
      );
      if (commitmentTimeStamp === null) {
        this.logger?.warn("Skipping note persistence \u2014 commitment timestamp unresolved", {
          commitment: pending.commitment,
          txHash
        });
        continue;
      }
      this.noteManager.addNote({
        ...pending,
        noteSecret: pending.noteSecret,
        status: "ACTIVE" /* ACTIVE */,
        createdAtBlock: commitmentTimeStamp,
        spentAtBlock: null,
        txHash
      });
    }
    await this.noteManager.flush();
    return true;
  }
  async prepareRecipientNotes(recipientNotes, txHash) {
    const resolved = await Promise.all(
      recipientNotes.map(async (note) => {
        const timestamp = await resolveCommitmentTimestamp(
          this.poolVaultInteractor,
          note.commitment,
          { logger: this.logger }
        );
        if (timestamp === null) {
          this.logger?.warn(
            "Dropping recipient note from result \u2014 commitment timestamp unresolved",
            { commitment: note.commitment, txHash }
          );
          return null;
        }
        return {
          ...note,
          createdAtBlock: timestamp,
          spentAtBlock: null,
          txHash
        };
      })
    );
    return resolved.filter((n) => n !== null);
  }
  /**
   * @inheritdoc ITransactOrchestrator.encodeRelayBatch
   */
  async encodeRelayBatch(relayAddress, items, asset) {
    const encodeItems = items.map((item) => ({
      proof: this.proofService.formatForChain(item.proof),
      pubSignals: this.restructureTransactPubSignals(item.proof, item.nInputs, item.mOutputs),
      transactParams: item.transactParams,
      noteData: item.noteData
    }));
    return this.relayBatchCodec.encodeRelayBatch(relayAddress, encodeItems, asset);
  }
  /**
   * Parses the confirmed receipt's PoolVault-emitted `Transacted` logs and checks that
   * every expected spent nullifier was actually consumed (AW-L-02 / #1070). Returns true
   * when all are present; on any miss it logs a warning identifying the unconfirmed
   * nullifiers and returns false so the caller skips persistence (verify-and-WARN, not a
   * hard gate — see {@link persistNoteUpdates}).
   */
  receiptConfirmsSpentNullifiers(verification, txHash) {
    const confirmed = new Set(
      this.poolVaultInteractor.extractSpentNullifiers(verification.receiptLogs).map((nullifier) => nullifier.toLowerCase())
    );
    const unconfirmed = verification.expectedNullifiers.filter(
      (nullifier) => !confirmed.has(nullifier.toLowerCase())
    );
    if (unconfirmed.length > 0) {
      this.logger?.warn(
        "Skipping note SPENT persistence \u2014 the confirmed receipt's PoolVault Transacted logs did not consume the expected nullifiers (possible bogus/unrelated relayer txHash). Relying on discoverNotes() as the backstop.",
        { txHash, unconfirmed, confirmedCount: confirmed.size }
      );
      return false;
    }
    return true;
  }
  /**
   * Builds the on-chain noteData array. Sender's change notes are always encrypted to
   * the sender's own viewing key. Recipient notes are encrypted only when the resolved
   * recipient carries a `publicViewingKey` (the discoverable variant).
   */
  buildNotesData(changeNotes, recipientNotes, tokenId, recipient) {
    const senderViewingKey = this.keystoreManager.getViewingKeyPair().publicKey;
    const tokenIdField = this.addressFieldConverter.toTokenIdField(tokenId);
    const changeNotesData = changeNotes.map(
      (note) => this.noteComputationService.generateNoteData(
        {
          noteSecret: note.noteSecret,
          value: note.value,
          tokenId: tokenIdField,
          label: note.label
        },
        senderViewingKey
      )
    );
    if (!recipient?.publicViewingKey) return changeNotesData;
    if (!recipient.noteSecretsMap) {
      const recipientNotesData2 = recipientNotes.map(
        (note) => this.noteComputationService.generatePaymentRequestNoteData(
          {
            noteAddressHash: note.noteAddressHash,
            value: note.value,
            tokenId: tokenIdField,
            label: note.label
          },
          recipient.publicViewingKey,
          recipient.hint
        )
      );
      return changeNotesData.concat(recipientNotesData2);
    }
    const recipientNotesData = recipientNotes.map(
      (note) => this.noteComputationService.generateNoteData(
        {
          noteSecret: recipient.noteSecretsMap.get(note.noteAddressHash),
          value: note.value,
          tokenId: tokenIdField,
          label: note.label
        },
        recipient.publicViewingKey,
        recipient.hint
      )
    );
    return changeNotesData.concat(recipientNotesData);
  }
  /**
   * Validates input commitment dimensions up-front, dedups, and fetches each
   * note asserting ACTIVE status.
   *
   * Dimension bounds are enforced before any witness/Merkle work — previously
   * `ProofService.proveTransact` rejected oversized inputs *after* the
   * orchestrator had already built per-input state and ASP Merkle proofs,
   * letting an attacker burn CPU on duplicated/oversized arrays before
   * hitting the cheap bounds check (M-2 / line 157). Duplicate commitments
   * are likewise rejected at the boundary: PoolVault enforces nullifier
   * uniqueness on-chain, so any pair of duplicates is guaranteed to revert,
   * but the SDK was happy to build the witness first.
   */
  resolveAndValidateInputNotes(commitments) {
    if (commitments.length < MIN_INPUTS || commitments.length > MAX_INPUTS) {
      throw new InvalidTransactParams(
        `inputCommitments length ${commitments.length} out of range [${MIN_INPUTS}, ${MAX_INPUTS}]`
      );
    }
    const seen = /* @__PURE__ */ new Set();
    for (const commitment of commitments) {
      const key = commitment.toLowerCase();
      if (seen.has(key)) {
        throw new InvalidTransactParams(
          `Duplicate inputCommitment ${commitment} \u2014 nullifier reuse would revert on-chain`
        );
      }
      seen.add(key);
    }
    const notes = [];
    for (const commitment of commitments) {
      const note = this.noteManager.getNote(commitment);
      if (note.status !== "ACTIVE" /* ACTIVE */) {
        throw new TransactNoteNotActive(commitment);
      }
      notes.push(note);
    }
    return notes;
  }
  /** Fetches state, keystore, and ASP leaves in parallel. */
  async fetchMerkleLeaves() {
    this.logger?.debug("Fetching on-chain data for witness");
    return Promise.all([
      this.poolVaultInteractor.getStateLeaves(),
      this.keystoreInteractor.getKeystoreLeaves(),
      this.aspClient.getAssociationSetLeaves()
    ]);
  }
  /**
   * Resolves input commitments to notes, verifies sufficient value, and verifies
   * a single tokenId across the input set.
   */
  resolveAndValidateTransactInputs(inputCommitments, amount, tokenId) {
    const inputNotes = this.resolveAndValidateInputNotes(inputCommitments);
    const totalInputValue = this.computeTotalNoteValue(inputNotes);
    const notesTokenId = this.getNotesTokenId(inputNotes);
    if (totalInputValue < BigInt(amount)) {
      throw new InsufficientTransactValue(`0x${totalInputValue.toString(16)}`, amount);
    }
    if (!this.addressEqualityComparator.equals(notesTokenId, tokenId)) {
      throw new InvalidTransactParams(
        `Input notes have tokenId ${notesTokenId} but transact tokenId is ${tokenId}`
      );
    }
    return { inputNotes, totalInputValue };
  }
  /**
   * Builds a transact witness, generates a ZK proof, formats it for the chain, and
   * encodes the transact calldata.
   */
  async buildWitnessAndProve(witnessInputs, nInputs, mOutputs, transactParams, noteData, asset, deferSimulation = false) {
    this.logger?.debug("Building transact witness", { nInputs, mOutputs });
    const witness = await this.witnessPreparationService.buildTransactWitness(witnessInputs);
    this.logger?.debug("Generating transact proof", { nInputs, mOutputs });
    const proof = await this.proofService.proveTransact(witness, nInputs, mOutputs);
    const formattedProof = this.proofService.formatForChain(proof);
    const transactPubSignals = this.restructureTransactPubSignals(proof, nInputs, mOutputs);
    const transactTx = await this.poolVaultInteractor.encodeTransact(
      formattedProof,
      transactPubSignals,
      transactParams,
      noteData,
      asset,
      { deferSimulation }
    );
    return { proof, transactTx };
  }
  getTransactOutputNotes(inputNotes, amount, feeAmount, tokenId, recipient) {
    const changeNotes = [];
    const recipientNotes = [];
    const notesByLabel = groupByLabel(inputNotes);
    let remainingSentAmount = BigInt(amount);
    let remainingTotalAmount = BigInt(amount) + BigInt(feeAmount);
    const recipientNoteSecretsMap = recipient?.noteSecretsMap;
    const hashByLabel = this.resolveHashByLabel(recipient, notesByLabel);
    for (const [label, notes] of notesByLabel) {
      const totalLabelValue = this.computeTotalNoteValue(notes);
      const deductAmount = remainingTotalAmount >= totalLabelValue ? totalLabelValue : remainingTotalAmount;
      const sentAmount = remainingSentAmount >= totalLabelValue ? totalLabelValue : remainingSentAmount;
      const changeValue = totalLabelValue - deductAmount;
      const noteAddressHash = hashByLabel?.get(label);
      changeNotes.push(this.generatePendingNote(tokenId, label, bigintToHex(changeValue)));
      if (noteAddressHash && remainingSentAmount > 0n) {
        recipientNotes.push(
          this.generatePendingNote(
            tokenId,
            label,
            bigintToHex(sentAmount),
            noteAddressHash,
            recipientNoteSecretsMap
          )
        );
        remainingSentAmount -= sentAmount;
      }
      remainingTotalAmount -= deductAmount;
    }
    if (hashByLabel && remainingSentAmount > 0n) {
      throw new InvalidTransactParams(
        `Transfer truncated: ${remainingSentAmount} units of amount could not be assigned to a recipient note. This indicates the input commitments do not provide enough value at recipient-mapped labels.`
      );
    }
    return { changeNotes, recipientNotes };
  }
  /**
   * Normalises the recipient's hash material into a single `Map<Label, Hash>`
   * keyed by label name, regardless of whether the caller supplied the new
   * `noteAddressHashByLabel` Map or the deprecated positional `noteAddressHash`
   * array.
   *
   * - **New path:** requires strict keyset equality with the unique labels
   *   in `notesByLabel` (no missing entries, no extras).
   * - **Deprecated path:** preserves the historical first-occurrence
   *   iteration order by zipping the positional array against
   *   `notesByLabel`'s key order. The previous strict-`>` length guard is
   *   preserved (throws when fewer hashes than unique labels).
   */
  resolveHashByLabel(recipient, notesByLabel) {
    if (!recipient) return void 0;
    const uniqueLabels = [...notesByLabel.keys()];
    if (recipient.noteAddressHashByLabel) {
      const provided = recipient.noteAddressHashByLabel;
      for (const label of uniqueLabels) {
        if (!provided.has(label)) {
          throw new InvalidTransactParams(
            `recipientNoteAddressHashByLabel missing entry for input label ${label}`
          );
        }
      }
      for (const label of provided.keys()) {
        if (!notesByLabel.has(label)) {
          throw new InvalidTransactParams(
            `recipientNoteAddressHashByLabel contains label ${label} not present in input commitments`
          );
        }
      }
      return provided;
    }
    const hashes = recipient.noteAddressHash;
    if (!hashes || hashes.length === 0) return void 0;
    if (hashes.length < uniqueLabels.length) {
      throw new InvalidTransactParams(
        `Too few noteAddressHashes for recipient notes: ${uniqueLabels.length} > ${hashes.length}`
      );
    }
    return new Map(uniqueLabels.map((label, i) => [label, hashes[i]]));
  }
  generatePendingNote(tokenId, label, value, noteAddressHash, recipientNoteSecretsMap) {
    const noteSecret = this.cryptoService.generateSecret();
    const computedNoteAddressHash = noteAddressHash ?? this.noteComputationService.computeNoteAddressHash(
      this.addressFieldConverter.toField(this.ownerAddress),
      noteSecret
    );
    const commitment = this.noteComputationService.computeFullCommitment({
      noteAddressHash: computedNoteAddressHash,
      value,
      tokenId: this.addressFieldConverter.toTokenIdField(tokenId),
      label
    });
    if (!noteAddressHash) {
      return {
        noteAddressHash: computedNoteAddressHash,
        commitment,
        value,
        tokenId,
        label,
        isOwned: true,
        noteSecret,
        ownerAddress: this.ownerAddress,
        status: "PENDING" /* PENDING */
      };
    }
    const recipientNoteSecret = this.resolveRecipientNoteSecret(
      computedNoteAddressHash,
      recipientNoteSecretsMap
    );
    return {
      noteAddressHash: computedNoteAddressHash,
      commitment,
      value,
      tokenId,
      label,
      isOwned: false,
      ownerAddress: EMPTY_ADDRESS,
      status: "PENDING" /* PENDING */,
      noteSecret: recipientNoteSecret
    };
  }
  /**
   * Resolves the `noteSecret` field for a recipient's pending note.
   *
   * - Blind variant supplies no map: the recipient owns the secret
   *   out-of-band and the SDK never sees it. `EMPTY_BYTES32` is the
   *   documented placeholder.
   * - Non-blind variants (outOfBand / discoverable) must carry an entry
   *   for every computed hash. A miss means the supplied (hashes, map)
   *   are inconsistent and the recipient note would be unspendable —
   *   throw loudly instead of silently substituting `EMPTY_BYTES32`.
   *
   * @throws {InvalidTransactParams} When a `noteSecretsMap` is supplied
   *     but does not contain the requested hash.
   */
  resolveRecipientNoteSecret(noteAddressHash, recipientNoteSecretsMap) {
    if (recipientNoteSecretsMap === void 0) return EMPTY_BYTES32;
    const found = recipientNoteSecretsMap.get(noteAddressHash);
    if (found === void 0) {
      throw new InvalidTransactParams(
        `noteSecretsMap is missing an entry for noteAddressHash ${noteAddressHash} \u2014 supplied (hashes, map) are inconsistent`
      );
    }
    return found;
  }
  computeTotalNoteValue(notes) {
    return notes.reduce((sum, note) => sum + BigInt(note.value), 0n);
  }
  getNotesTokenId(notes) {
    const tokenId = notes.reduce((tokenId2, note) => {
      if (tokenId2 === null) {
        return note.tokenId;
      }
      if (!this.addressEqualityComparator.equals(note.tokenId, tokenId2)) {
        throw new InvalidTransactParams(
          `All input notes must have the same tokenId. Found mismatch: ${tokenId2} vs ${note.tokenId}`
        );
      }
      return tokenId2;
    }, null);
    if (tokenId === null) {
      throw new InvalidTransactParams("No notes provided to determine token ID");
    }
    return tokenId;
  }
  /**
   * Encodes the PayoutRouting tuple into TransactParams.processor/data. Layout
   * matches `IPrivacyPoolRelay.PayoutRouting` (recipient, feeRecipient,
   * feeAmount, nativeGas) so PrivacyPoolRelay.relay can decode it.
   */
  getTransactParams(args) {
    const payoutRoutingData = this.payoutRoutingCodec.encode({
      recipient: args.recipient,
      feeRecipient: args.feeRecipient,
      feeAmount: args.feeAmount,
      nativeGas: args.nativeGas
    });
    return {
      processor: args.processorAddress,
      data: payoutRoutingData
    };
  }
  computeTransactContext(transactParams, noteData) {
    return this.contextHashService.computeTransactContext(transactParams, noteData);
  }
  /**
   * Restructures flat public signals from the transact proof into a 2D array
   * matching the on-chain struct layout: [nullifiers, outputCommitments, stateRoot,
   * keystoreRoot, associationSetRoot, amountOut, tokenIdOut, context].
   */
  restructureTransactPubSignals(proofResult, nInputs, mOutputs) {
    const { publicSignals } = proofResult;
    const nullifiers = publicSignals.slice(0, nInputs).map((s) => BigInt(s));
    const outputCommitments = publicSignals.slice(nInputs, nInputs + mOutputs).map((s) => BigInt(s));
    const pubInputBase = nInputs + mOutputs;
    const stateRoot = BigInt(publicSignals[pubInputBase]);
    const keystoreRoot = BigInt(publicSignals[pubInputBase + 1]);
    const associationSetRoot = BigInt(publicSignals[pubInputBase + 2]);
    const amountOut = BigInt(publicSignals[pubInputBase + 3]);
    const tokenIdOut = BigInt(publicSignals[pubInputBase + 4]);
    const context = BigInt(publicSignals[pubInputBase + 5]);
    return [
      nullifiers,
      outputCommitments,
      [stateRoot],
      [keystoreRoot],
      [associationSetRoot],
      [amountOut],
      [tokenIdOut],
      [context]
    ];
  }
};

// src/services/poolSessions/BatchWithdrawOrchestrator.ts
var BatchWithdrawOrchestrator = class {
  core;
  noteManager;
  payoutRoutingCodec;
  addressEqualityComparator;
  preparedTxVerifier;
  emptyAddress;
  logger;
  constructor(config, deps) {
    this.core = config.core;
    this.noteManager = config.noteManager;
    this.payoutRoutingCodec = config.payoutRoutingCodec;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.emptyAddress = config.emptyAddress ?? EMPTY_ADDRESS;
    this.logger = deps?.logger;
  }
  /** @inheritdoc IBatchWithdrawOrchestrator.warmMerkleCaches */
  async warmMerkleCaches() {
    await this.core.warmMerkleCaches();
  }
  /**
   * @inheritdoc IBatchWithdrawOrchestrator.prepareBatchWithdraw
   * @throws {EmptyBatchSelection} When the asset has no active notes to withdraw.
   * @throws {BatchTooLarge} When the selection needs more transacts than MAX_BATCH.
   * @throws {BatchRoutingMismatch} When the quote's PayoutRouting[] length does not match the note groups.
   * @throws {BatchRoutingInvalid} When a routing's recipient differs, or its feeAmount does not equal the recomputed single-tx fee.
   * @throws {InfeasibleBatchFee} When a group's recomputed single-tx fee exceeds its own amountOut.
   */
  async prepareBatchWithdraw(params) {
    const { tokenId, recipientAddress, relayAddress, quote } = params;
    const groups = params.groups ?? selectNotesForFullWithdraw({
      notes: this.noteManager.getNotes({ status: "ACTIVE" /* ACTIVE */, tokenId }),
      tokenId,
      maxInputs: MAX_INPUTS
    });
    if (groups.length === 0) {
      throw new EmptyBatchSelection(tokenId);
    }
    if (groups.length > MAX_BATCH) {
      throw new BatchTooLarge(groups.length, MAX_BATCH);
    }
    const routings = this.payoutRoutingCodec.decodeArray(quote.feeCommitment.data);
    if (routings.length !== groups.length) {
      throw new BatchRoutingMismatch(routings.length, groups.length);
    }
    const relayCost = BigInt(quote.feeCommitment.relayCost);
    const feeBps = BigInt(quote.feeCommitment.feeBps);
    const flatFee = BigInt(quote.feeCommitment.flatFee);
    const maxRelayFee = BigInt(quote.feeCommitment.maxRelayFee);
    this.logger?.debug("Preparing batch withdraw", {
      tokenId,
      groupCount: groups.length,
      totalFee: quote.totalFee
    });
    const items = [];
    const spentNotes = [];
    const spentNullifiers = [];
    const changePendingNotes = [];
    let totalAmountOut = 0n;
    let totalFee = 0n;
    const expectedFeeRecipient = routings[0].feeRecipient;
    for (let i = 0; i < groups.length; i++) {
      const routing = routings[i];
      if (!this.addressEqualityComparator.equals(routing.recipient, recipientAddress)) {
        throw new BatchRoutingInvalid(
          i,
          `routing recipient ${routing.recipient} does not match requested recipient ${recipientAddress}`
        );
      }
      if (!this.addressEqualityComparator.equals(routing.feeRecipient, expectedFeeRecipient)) {
        throw new BatchRoutingInvalid(
          i,
          `routing feeRecipient ${routing.feeRecipient} is not consistent across the batch (item 0 uses ${expectedFeeRecipient})`
        );
      }
    }
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i];
      const routing = routings[i];
      const expectedFee = computeBatchItemFee({
        relayCost,
        feeBps,
        flatFee,
        amountOut: group.amountOut,
        maxRelayFee
      });
      if (routing.feeAmount !== expectedFee) {
        throw new BatchRoutingInvalid(
          i,
          `routing feeAmount ${routing.feeAmount} does not match the recomputed single-tx fee ${expectedFee}`
        );
      }
      const feeAmount = routing.feeAmount;
      const nativeGas = bigintToHex(routing.nativeGas);
      const transactParams = this.buildPayoutRoutingParams(
        routing.recipient,
        routing.feeRecipient,
        relayAddress,
        feeAmount,
        routing.nativeGas
      );
      const result = await this.core.prepareTransact({
        inputCommitments: group.inputCommitments,
        tokenId,
        amount: bigintToHex(group.amountOut - feeAmount),
        amountOut: bigintToHex(group.amountOut),
        feeAmount: bigintToHex(feeAmount),
        recipientAddress,
        relayAddress,
        processorAddress: relayAddress,
        transactParams,
        nativeGas
      });
      items.push({
        proof: result.proof,
        transactParams,
        noteData: result.notesData,
        amountOut: bigintToHex(group.amountOut),
        feeAmount: bigintToHex(feeAmount),
        inputNullifierNumber: group.inputCommitments.length,
        outputCommitmentNumber: result.changePendingNotes.length
      });
      spentNotes.push(...result.spentNotes);
      spentNullifiers.push(...result.spentNullifiers);
      changePendingNotes.push(...result.changePendingNotes);
      totalAmountOut += group.amountOut;
      totalFee += feeAmount;
    }
    return {
      items,
      totalAmountOut: bigintToHex(totalAmountOut),
      totalFee: bigintToHex(totalFee),
      spentNotes,
      spentNullifiers,
      changePendingNotes
    };
  }
  /**
   * @inheritdoc IBatchWithdrawOrchestrator.persistBatchNoteUpdates
   * @throws {NoteManagerBaseError} When a note status transition or store operation fails.
   */
  async persistBatchNoteUpdates(spentNotes, changePendingNotes, txHash, verification) {
    await this.core.persistNoteUpdates(spentNotes, changePendingNotes, txHash, verification);
  }
  /**
   * @inheritdoc IBatchWithdrawOrchestrator.prepareSelfSubmitBatch
   * @throws {EmptyBatchSelection} When the asset has no active notes to withdraw.
   * @throws {BatchTooLarge} When the selection needs more transacts than MAX_BATCH.
   */
  async prepareSelfSubmitBatch(params) {
    const { tokenId, recipientAddress, relayContractAddress } = params;
    const groups = params.groups ?? selectNotesForFullWithdraw({
      notes: this.noteManager.getNotes({ status: "ACTIVE" /* ACTIVE */, tokenId }),
      tokenId,
      maxInputs: MAX_INPUTS
    });
    if (groups.length === 0) {
      throw new EmptyBatchSelection(tokenId);
    }
    if (groups.length > MAX_BATCH) {
      throw new BatchTooLarge(groups.length, MAX_BATCH);
    }
    this.logger?.debug("Preparing self-submit batch", { tokenId, groupCount: groups.length });
    const items = [];
    const spentNotes = [];
    const spentNullifiers = [];
    const changePendingNotes = [];
    for (const group of groups) {
      const transactParams = this.buildPayoutRoutingParams(
        recipientAddress,
        this.emptyAddress,
        relayContractAddress,
        0n,
        0n
      );
      const result = await this.core.prepareTransact({
        inputCommitments: group.inputCommitments,
        tokenId,
        amount: bigintToHex(group.amountOut),
        amountOut: bigintToHex(group.amountOut),
        feeAmount: bigintToHex(0n),
        recipientAddress,
        relayAddress: relayContractAddress,
        processorAddress: relayContractAddress,
        transactParams,
        nativeGas: bigintToHex(0n)
      });
      items.push({
        proof: result.proof,
        transactParams,
        noteData: result.notesData,
        nInputs: group.inputCommitments.length,
        mOutputs: result.changePendingNotes.length
      });
      spentNotes.push(...result.spentNotes);
      spentNullifiers.push(...result.spentNullifiers);
      changePendingNotes.push(...result.changePendingNotes);
    }
    const relayBatchTx = await this.core.encodeRelayBatch(relayContractAddress, items, tokenId);
    return {
      relayBatchTx,
      relayContractAddress,
      spentNotes,
      spentNullifiers,
      changePendingNotes
    };
  }
  /**
   * @inheritdoc IBatchWithdrawOrchestrator.submitSelfSubmitBatch
   */
  async submitSelfSubmitBatch(prepared) {
    this.preparedTxVerifier.assertMatches(prepared.relayBatchTx, {
      to: prepared.relayContractAddress,
      operation: "relayBatch"
    });
    return this.core.submit(prepared.relayBatchTx);
  }
  /**
   * Encodes the PayoutRouting tuple into TransactParams.processor/data, matching
   * `IPrivacyPoolRelay.PayoutRouting` (recipient, feeRecipient, feeAmount,
   * nativeGas) exactly as PoolSessionWithdraw / TransactOrchestrator do, so the
   * relay contract can decode each item's routing.
   */
  buildPayoutRoutingParams(recipient, feeRecipient, processor, feeAmount, nativeGas) {
    const data = this.payoutRoutingCodec.encode({
      recipient,
      feeRecipient,
      feeAmount,
      nativeGas
    });
    return { processor, data };
  }
};

// src/services/poolSessions/PoolSessionTransfer.ts
var PoolSessionTransfer = class {
  ownerAddress;
  core;
  relayerInteractor;
  rpcInteractor;
  relayedTxConfirmer;
  cryptoService;
  noteComputationService;
  keystoreInteractor;
  paymentRequestService;
  preparedTxVerifier;
  addressFieldConverter;
  schemas;
  fulfillPaymentRequestParamsSchema;
  logger;
  hasWarnedDeprecatedNoteAddressHash = false;
  constructor(config, deps) {
    this.core = config.core;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.relayedTxConfirmer = config.relayedTxConfirmer;
    this.cryptoService = config.cryptoService;
    this.noteComputationService = config.noteComputationService;
    this.keystoreInteractor = config.keystoreInteractor;
    this.paymentRequestService = config.paymentRequestService;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.addressFieldConverter = config.addressFieldConverter;
    this.ownerAddress = config.ownerAddress;
    this.schemas = makePoolSessionTransferSchemas(
      config.addressSchema,
      EMPTY_ADDRESS
    );
    this.fulfillPaymentRequestParamsSchema = makePaymentRequestSchemas(
      config.addressSchema
    ).fulfillPaymentRequestParamsSchema;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareColdStartTransfer
   * @throws {InvalidTransactParams} When the parameters fail validation.
   * @throws {TransactNoteNotActive} When an input note is not ACTIVE.
   * @throws {InsufficientTransactValue} When input notes don't cover the transfer amount.
   */
  async prepareColdStartTransfer(params) {
    const validated = this.schemas.coldStartTransferParamsSchema.safeParse(params);
    if (!validated.success) {
      throw new InvalidTransactParams(validated.error.issues[0].message);
    }
    const noteSecretsMap = this.generateNoteSecretsMap(
      params.inputCommitments,
      params.recipientEvmAddress
    );
    const recipient = {
      noteAddressHash: Array.from(noteSecretsMap.keys()),
      noteSecretsMap
    };
    return this.buildPrepareTransferResult(params, recipient, params.recipientEvmAddress);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareTransfer
   * @throws {InvalidTransactParams} When the parameters fail validation.
   * @throws {TransactNoteNotActive} When an input note is not ACTIVE.
   * @throws {InsufficientTransactValue} When input notes don't cover the transfer amount.
   */
  async prepareTransfer(params) {
    const validated = this.schemas.transferParamsSchema.safeParse(params);
    if (!validated.success) {
      throw new InvalidTransactParams(validated.error.issues[0].message);
    }
    const recipient = await this.resolveRecipient(params);
    return this.buildPrepareTransferResult(
      params,
      recipient,
      params.recipientDiscoveryData && "evmAddress" in params.recipientDiscoveryData ? params.recipientDiscoveryData.evmAddress : void 0
    );
  }
  /**
   * @inheritdoc IPoolSessionTransfer.relayTransfer
   * @throws {PoolSessionTransactBaseError} When relay execution fails.
   */
  async relayTransfer(params) {
    assertFeeCommitmentLive(params.selectedQuote.quote.feeCommitment.expiration);
    const quotedAsset = params.selectedQuote.quote.feeCommitment.asset;
    if (String(quotedAsset).toLowerCase() !== String(params.tokenId).toLowerCase()) {
      throw new InvalidTransactParams(
        `feeCommitment.asset ${quotedAsset} does not match transfer tokenId ${params.tokenId}`
      );
    }
    const transactParams = {
      processor: params.selectedQuote.relayerInfo.address,
      data: params.selectedQuote.quote.feeCommitment.data
    };
    const feeAmount = bigintToHex(BigInt(params.selectedQuote.quote.feeCommitment.feeAmount));
    const transact = await this.runPrepareTransact(
      { ...params, feeAmount },
      params.recipient,
      transactParams,
      params.selectedQuote.relayerInfo.address,
      params.selectedQuote.relayerInfo.address
    );
    const txReceipt = await relayAndAwaitReceipt(
      { rpcInteractor: this.rpcInteractor, relayedTxConfirmer: this.relayedTxConfirmer },
      transact.spentNullifiers,
      () => this.relayerInteractor.relayTransfer(params.selectedQuote.relayerInfo, {
        signedFeeCommitment: params.selectedQuote.quote.feeCommitment,
        proof: transact.proof,
        noteData: transact.notesData,
        inputNullifierNumber: transact.spentNotes.length,
        outputCommitmentNumber: transact.changePendingNotes.length + transact.recipientPendingNotes.length
      })
    );
    return this.finalizeTransfer(
      transact.spentNotes,
      transact.spentNullifiers,
      transact.changePendingNotes,
      transact.recipientPendingNotes,
      txReceipt,
      params.recipient,
      params.recipientEvmAddress
    );
  }
  /**
   * @inheritdoc IPoolSessionTransfer.transfer
   */
  async transfer(params) {
    const result = await this.prepareTransfer(params);
    return this.executeTransfer(result.executeOptions);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.executeTransfer
   */
  async executeTransfer(opts) {
    this.preparedTxVerifier.assertMatches(opts.transactTx, {
      to: this.core.poolAddress,
      operation: "transact"
    });
    const txHash = await this.core.submit(opts.transactTx);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    return this.finalizeTransfer(
      opts.spentNotes,
      opts.spentNullifiers,
      opts.changePendingNotes,
      opts.recipientPendingNotes,
      txReceipt,
      opts.recipient,
      opts.recipientEvmAddress
    );
  }
  /**
   * @inheritdoc IPoolSessionTransfer.generatePaymentRequest
   * @throws {InvalidPaymentRequestParams} When parameters fail validation.
   */
  async generatePaymentRequest(params) {
    const record = await this.paymentRequestService.generate(params);
    return {
      paymentId: record.paymentId,
      noteAddressHashes: record.noteAddressHashes,
      amount: record.amount,
      tokenId: record.tokenId,
      tag: record.tag,
      paymentPubKey: record.paymentPubKey,
      // Carried, not dropped: this is the ONLY path that produces a shareable request, so
      // omitting the stamp here would silently make every request the SDK hands out
      // unexpirable to the sender (`undefined` means "predates the policy") while the
      // recipient still drops it from the scan set shortly after `expiresAt` — reintroducing
      // the invisible-payment loss #600 exists to prevent. Spread conditionally so a legacy
      // record with no stamp yields no key at all rather than an explicit `undefined`,
      // which would survive into the QR/link encoding as a spurious field.
      ...record.expiresAt !== void 0 ? { expiresAt: record.expiresAt } : {}
    };
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareFulfillPaymentRequest
   * @throws {InvalidTransactParams} When parameters fail validation.
   * @throws {PaymentRequestExpired} When the request's `expiresAt` has passed.
   */
  async prepareFulfillPaymentRequest(params) {
    const validated = this.fulfillPaymentRequestParamsSchema.safeParse(params);
    if (!validated.success) {
      throw new InvalidTransactParams(validated.error.issues[0].message);
    }
    const { paymentRequest, inputCommitments, relayAddress, feeAmount, processorAddress } = validated.data;
    if (paymentRequest.expiresAt !== void 0) {
      const nowMs = BigInt(Date.now());
      if (nowMs > BigInt(paymentRequest.expiresAt)) {
        throw new PaymentRequestExpired(paymentRequest.expiresAt, nowMs);
      }
    }
    return this.prepareTransfer({
      inputCommitments,
      amount: paymentRequest.amount,
      tokenId: paymentRequest.tokenId,
      relayAddress,
      feeAmount,
      processorAddress,
      recipientDiscoveryData: {
        publicViewingKey: paymentRequest.paymentPubKey,
        noteAddressHashes: paymentRequest.noteAddressHashes,
        hint: paymentRequest.tag
      }
    });
  }
  /**
   * Resolves the user-supplied recipient identity into the canonical
   * {@link ResolvedTransferRecipient} consumed by the orchestrator.
   *
   * For the `evmAddress` branch, an unregistered viewing key (returned as
   * `0x0` by the on-chain keystore mapping) throws
   * {@link RecipientViewingKeyUnregistered} by default. Callers can opt into
   * the silent out-of-band downgrade by setting
   * `recipientDiscoveryData.allowOutOfBandFallback = true`; when they do,
   * they are responsible for delivering `recipientNotes` to the recipient
   * — discarding them locks the funds permanently.
   * RPC errors propagate.
   */
  async resolveRecipient(params) {
    if (params.recipientNoteAddressHash) {
      this.warnDeprecatedNoteAddressHash();
      return { noteAddressHash: params.recipientNoteAddressHash };
    }
    if (params.recipientNoteAddressHashByLabel) {
      const noteAddressHashByLabel = params.recipientNoteAddressHashByLabel;
      return {
        noteAddressHash: Array.from(noteAddressHashByLabel.values()),
        noteAddressHashByLabel
      };
    }
    const data = params.recipientDiscoveryData;
    if ("publicViewingKey" in data) {
      if ("noteAddressHashes" in data) {
        return {
          noteAddressHash: data.noteAddressHashes,
          publicViewingKey: data.publicViewingKey,
          hint: data.hint
        };
      }
      return {
        noteAddressHash: Array.from(data.noteSecretsMap.keys()),
        noteSecretsMap: data.noteSecretsMap,
        publicViewingKey: data.publicViewingKey,
        hint: data.hint
      };
    }
    const noteSecretsMap = data.noteSecretsMap ?? this.generateNoteSecretsMap(params.inputCommitments, data.evmAddress);
    this.assertNoteSecretsMapBinding(noteSecretsMap, data.evmAddress);
    const noteAddressHash = Array.from(noteSecretsMap.keys());
    const resolved = await resolveRecipientViewingKey(
      data.evmAddress,
      this.keystoreInteractor,
      {
        allowOutOfBandFallback: data.allowOutOfBandFallback,
        onUnregistered: (evmAddress) => new RecipientViewingKeyUnregistered(`${evmAddress}`)
      }
    );
    if (resolved.kind === "outOfBand") {
      this.logger?.warn(
        "Recipient viewing key not registered \u2014 falling back to out-of-band (caller opted in)",
        { recipientEvmAddress: data.evmAddress }
      );
      return {
        noteAddressHash,
        noteSecretsMap
      };
    }
    return {
      noteAddressHash,
      noteSecretsMap,
      publicViewingKey: resolved.publicViewingKey
    };
  }
  /**
   * Emits a once-per-instance deprecation warning for the positional
   * `recipientNoteAddressHash: Hash[]` input. Callers should migrate to
   * {@link TransferParams.recipientNoteAddressHashByLabel}, which keys by
   * label name and removes the implicit-ordering footgun.
   */
  warnDeprecatedNoteAddressHash() {
    if (this.hasWarnedDeprecatedNoteAddressHash) return;
    this.hasWarnedDeprecatedNoteAddressHash = true;
    this.logger?.warn(
      "TransferParams.recipientNoteAddressHash is deprecated \u2014 use recipientNoteAddressHashByLabel (Map<Label, Hash>) instead. The positional array silently misaligns recipient hashes when callers do not match the SDK's internal first-occurrence label iteration order."
    );
  }
  /**
   * Single shared pipeline behind prepareTransfer and prepareColdStartTransfer:
   * fetches relayer quotes, runs the orchestrator, and bundles the executeOptions
   * + per-relayer relayOptions.
   */
  async buildPrepareTransferResult(base2, recipient, recipientEvmAddress) {
    await this.core.warmMerkleCaches();
    const quotes = await this.getTransferRelayerQuotes(
      base2.tokenId,
      base2.inputCommitments.length,
      this.core.previewOutputCount(base2.inputCommitments, base2.amount, true)
    );
    const transact = await this.runPrepareTransact(base2, recipient);
    return {
      executeOptions: {
        transactTx: transact.transactTx,
        spentNotes: transact.spentNotes,
        spentNullifiers: transact.spentNullifiers,
        changePendingNotes: transact.changePendingNotes,
        recipientPendingNotes: this.enrichRecipientPendingNotes(
          transact.recipientPendingNotes,
          recipient,
          recipientEvmAddress
        ),
        recipient,
        recipientEvmAddress
      },
      relayOptions: quotes.map((selectedQuote) => ({
        inputCommitments: base2.inputCommitments,
        amount: base2.amount,
        tokenId: base2.tokenId,
        relayAddress: base2.relayAddress,
        feeAmount: base2.feeAmount,
        processorAddress: base2.processorAddress,
        recipient,
        recipientEvmAddress,
        selectedQuote
      }))
    };
  }
  /** Wraps {@link ITransactOrchestrator.prepareTransact} with shared default-resolution. */
  async runPrepareTransact(base2, recipient, transactParams, relayAddress, processorAddress) {
    const resolvedRelay = relayAddress ?? base2.relayAddress ?? this.ownerAddress;
    const resolvedProcessor = processorAddress ?? base2.processorAddress ?? this.ownerAddress;
    const feeAmount = base2.feeAmount ?? "0x0";
    return this.core.prepareTransact({
      inputCommitments: base2.inputCommitments,
      amount: base2.amount,
      tokenId: base2.tokenId,
      relayAddress: resolvedRelay,
      processorAddress: resolvedProcessor,
      recipientAddress: resolvedRelay,
      amountOut: feeAmount,
      feeAmount,
      transactParams,
      recipient
    });
  }
  /**
   * Persists post-tx state and, when the recipient is non-blind, returns the
   * recipient notes enriched with the on-chain block timestamp so the caller
   * can deliver them out-of-band or hand them to {@link IPoolSessionExport.importReceivedNote}.
   */
  async finalizeTransfer(spentNotes, spentNullifiers, changePendingNotes, recipientPendingNotes, txReceipt, recipient, recipientEvmAddress) {
    if (!txReceipt.status) return { txReceipt };
    const spentNullifiersConfirmed = await this.core.persistNoteUpdates(
      spentNotes,
      changePendingNotes,
      txReceipt.txHash,
      {
        expectedNullifiers: spentNullifiers,
        receiptLogs: txReceipt.logs
      }
    );
    if (!recipient.noteSecretsMap) return { txReceipt, spentNullifiersConfirmed };
    const enriched = this.enrichRecipientPendingNotes(
      recipientPendingNotes,
      recipient,
      recipientEvmAddress
    );
    const recipientNotes = await this.core.prepareRecipientNotes(enriched, txReceipt.txHash);
    return { txReceipt, recipientNotes, spentNullifiersConfirmed };
  }
  /**
   * Decorates recipient pending notes with the noteSecret from the resolved recipient
   * and the supplied address (so an out-of-band recipient can import the note
   * with a valid `ownerAddress` for downstream flows like ragequit). No-op for the
   * blind variant (no `noteSecretsMap`).
   */
  enrichRecipientPendingNotes(recipientPendingNotes, recipient, recipientEvmAddress) {
    const noteSecretsMap = recipient.noteSecretsMap;
    if (!noteSecretsMap) return recipientPendingNotes;
    const ownerAddress = recipientEvmAddress ?? EMPTY_ADDRESS;
    return recipientPendingNotes.map((note) => ({
      ...note,
      isOwned: true,
      ownerAddress,
      noteSecret: noteSecretsMap.get(note.noteAddressHash) ?? EMPTY_BYTES32
    }));
  }
  // The relayer prices gas per input and output note; under-quoting gets the relay refused.
  getTransferRelayerQuotes = (tokenId, inputs, outputs) => settleTransferRelayerQuotes(
    this.relayerInteractor,
    { asset: tokenId, commit: true, inputs, outputs },
    this.logger
  );
  /**
   * Throws when any (key, secret) pair in the supplied map does not satisfy
   * `key == Poseidon(evmAddress, secret)`. The recipient's discovery flow
   * recomputes the commitment from its decrypted secret; a mismatched map
   * would create on-chain commitments the recipient cannot spend.
   *
   * @throws {InvalidTransactParams} If any entry is mismatched.
   */
  assertNoteSecretsMapBinding(noteSecretsMap, evmAddress) {
    for (const [providedHash, secret] of noteSecretsMap.entries()) {
      const expected = this.noteComputationService.computeNoteAddressHash(
        this.addressFieldConverter.toField(evmAddress),
        secret
      );
      if (BigInt(expected) !== BigInt(providedHash)) {
        throw new InvalidTransactParams(
          `noteSecretsMap key ${providedHash} does not equal Poseidon(${evmAddress}, secret)`
        );
      }
    }
  }
  generateNoteSecretsMap(inputCommitments, evmAddress) {
    return new Map(
      inputCommitments.map(() => {
        const noteSecret = this.cryptoService.generateSecret();
        const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
          this.addressFieldConverter.toField(evmAddress),
          noteSecret
        );
        return [noteAddressHash, noteSecret];
      })
    );
  }
};

// src/services/poolSessions/PoolSessionWithdraw.ts
var PoolSessionWithdraw = class {
  core;
  relayerInteractor;
  rpcInteractor;
  keystore;
  preparedTxVerifier;
  payoutRoutingCodec;
  relayedTxConfirmer;
  withdrawParamsSchema;
  logger;
  constructor(config, deps) {
    this.core = config.core;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.keystore = config.keystore;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.payoutRoutingCodec = config.payoutRoutingCodec;
    this.relayedTxConfirmer = config.relayedTxConfirmer;
    this.withdrawParamsSchema = makeWithdrawParamsSchema(
      config.addressSchema,
      config.emptyAddress
    );
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.prepareWithdraw
   * @throws {InvalidTransactParams} When the parameters fail validation.
   * @throws {TransactNoteNotActive} When an input note is not ACTIVE.
   * @throws {InsufficientTransactValue} When input notes don't cover the withdrawal amount.
   */
  async prepareWithdraw(params) {
    const validatedParams = this.withdrawParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new InvalidTransactParams(validatedParams.error.issues[0].message);
    }
    const { tokenId, amount, recipientAddress, feeAmount, extraGas } = validatedParams.data;
    await this.core.warmMerkleCaches();
    const relayerQuotes = await this.getWithdrawRelayerQuotes(
      tokenId,
      recipientAddress,
      amount,
      extraGas,
      validatedParams.data.inputCommitments.length,
      this.core.previewOutputCount(validatedParams.data.inputCommitments, amount, false)
    );
    const amountOut = bigintToHex(BigInt(amount) + BigInt(feeAmount ?? "0x0"));
    const { changePendingNotes, transactTx, spentNotes, spentNullifiers } = await this.core.prepareTransact({
      ...validatedParams.data,
      amountOut
    });
    return {
      changePendingNotes,
      transactTx,
      spentNotes,
      spentNullifiers,
      relayerOptions: this.prepareWithdrawRelayerOptions(params, relayerQuotes)
    };
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.relayWithdraw
   * @throws {PoolSessionTransactBaseError} When relay execution fails.
   */
  async relayWithdraw(params) {
    const { selectedQuote } = params;
    const { proof, notesData, changePendingNotes, spentNotes, spentNullifiers } = await this.buildGuardedWithdrawTransact(params, false);
    const txRecipt = await relayAndAwaitReceipt(
      this.receiptDeps(),
      spentNullifiers,
      () => this.relayerInteractor.relayWithdrawal(selectedQuote.relayerInfo, {
        signedFeeCommitment: selectedQuote.quote.feeCommitment,
        proof,
        noteData: notesData,
        inputNullifierNumber: spentNotes.length,
        outputCommitmentNumber: changePendingNotes.length
      })
    );
    if (!txRecipt.status) return txRecipt;
    await this.core.persistNoteUpdates(spentNotes, changePendingNotes, txRecipt.txHash, {
      expectedNullifiers: spentNullifiers,
      receiptLogs: txRecipt.logs
    });
    return txRecipt;
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.prepareRegisterAndWithdrawRelay
   * @throws {InvalidTransactParams} When the registration is unsigned, the quote is invalid, or
   *   the quoted asset does not match the withdrawn token.
   * @throws {RegistrationDeadlineInPast} When the registration signature's deadline has passed.
   * @throws {FeeCommitmentExpired} When the signed fee commitment has already expired.
   */
  async prepareRegisterAndWithdrawRelay(params, registration) {
    if (registration.signature === null) {
      throw new InvalidTransactParams(
        "Relayed registration is unsigned; sign the typed-data payload before assembling registerAndRelay"
      );
    }
    const nowSeconds = Math.floor(Date.now() / 1e3);
    if (BigInt(registration.deadline) <= BigInt(nowSeconds)) {
      throw new RegistrationDeadlineInPast(registration.deadline, nowSeconds);
    }
    const { selectedQuote } = params;
    const { proof, notesData, changePendingNotes, spentNotes } = await this.buildGuardedWithdrawTransact(params, true);
    const relayParams = {
      signedFeeCommitment: selectedQuote.quote.feeCommitment,
      proof,
      noteData: notesData,
      inputNullifierNumber: spentNotes.length,
      outputCommitmentNumber: changePendingNotes.length,
      registration: {
        account: registration.account,
        authDigest: registration.authDigest,
        nullifyingKeyHash: registration.nullifyingKeyHash,
        deadline: registration.deadline,
        signature: registration.signature
      }
    };
    return {
      relayer: selectedQuote.relayerInfo,
      relayParams,
      spentNotes,
      changePendingNotes
    };
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.registerAndWithdraw
   * @throws {InvalidTransactParams} When no keystore is wired, the account is already
   *   registered, the quote is stale/mismatched, or the fee commitment asset differs from token.
   * @throws {RegistrationDeadlineInPast} When the registration signature's deadline has passed.
   * @throws {FeeCommitmentExpired} When the signed fee commitment has already expired.
   */
  async registerAndWithdraw(params) {
    const { selectedQuote, signature, deadline } = params;
    if (!this.keystore) {
      throw new InvalidTransactParams(
        "registerAndWithdraw requires a keystore session; construct PoolSessionWithdraw with a keystore"
      );
    }
    if (await this.keystore.isKeystoreRegistered()) {
      throw new InvalidTransactParams(
        "Account is already registered; use relayWithdraw instead of registerAndWithdraw"
      );
    }
    const nowSeconds = Math.floor(Date.now() / 1e3);
    if (BigInt(deadline) <= BigInt(nowSeconds)) {
      throw new RegistrationDeadlineInPast(deadline, nowSeconds);
    }
    const { proof, notesData, changePendingNotes, spentNotes, spentNullifiers } = await this.buildGuardedWithdrawTransact(params, true);
    const { message } = this.keystore.buildSetAuthPolicyTypedData(deadline);
    const registration = {
      account: message.account,
      authDigest: bigintToHex(message.authDigest),
      nullifyingKeyHash: bigintToHex(message.nullifyingKeyHash),
      deadline,
      signature
    };
    const txReceipt = await relayAndAwaitReceipt(
      this.receiptDeps(),
      spentNullifiers,
      () => this.relayerInteractor.relayRegisterAndWithdrawal(selectedQuote.relayerInfo, {
        signedFeeCommitment: selectedQuote.quote.feeCommitment,
        proof,
        noteData: notesData,
        inputNullifierNumber: spentNotes.length,
        outputCommitmentNumber: changePendingNotes.length,
        registration
      })
    );
    if (!txReceipt.status) return txReceipt;
    await this.core.persistNoteUpdates(spentNotes, changePendingNotes, txReceipt.txHash, {
      expectedNullifiers: spentNullifiers,
      receiptLogs: txReceipt.logs
    });
    return txReceipt;
  }
  /** What {@link relayAndAwaitReceipt} needs to confirm a relayed transaction. */
  receiptDeps() {
    return { rpcInteractor: this.rpcInteractor, relayedTxConfirmer: this.relayedTxConfirmer };
  }
  /**
   * Runs the shared fee/routing guards on the selected relayer quote and builds the withdrawal
   * transact proof. `pendingKeystoreRegistration` selects the predicted-post-insertion keystore
   * root (bundled registerAndRelay) vs. the current on-chain root (plain relayed withdrawal).
   *
   * @throws {FeeCommitmentExpired} When the fee commitment has expired.
   * @throws {InvalidTransactParams} When routing/amount/asset checks fail.
   */
  async buildGuardedWithdrawTransact(params, pendingKeystoreRegistration) {
    const { inputCommitments, amount, tokenId, recipientAddress, selectedQuote, extraGas } = params;
    assertFeeCommitmentLive(selectedQuote.quote.feeCommitment.expiration);
    const transactParams = {
      processor: selectedQuote.relayerInfo.processorAddress,
      data: selectedQuote.quote.feeCommitment.data
    };
    const decodedPayoutRouting = this.payoutRoutingCodec.decode(
      selectedQuote.quote.feeCommitment.data
    );
    assertDecodedPayoutRoutingMatchesQuote(
      decodedPayoutRouting,
      recipientAddress,
      BigInt(selectedQuote.quote.feeAmount),
      { requested: extraGas ?? false }
    );
    this.assertAmountSentMatchesAmountPlusFee(
      selectedQuote.quote.amountSent,
      amount,
      selectedQuote.quote.feeAmount
    );
    const quotedAsset = selectedQuote.quote.feeCommitment.asset;
    if (String(quotedAsset).toLowerCase() !== String(tokenId).toLowerCase()) {
      throw new InvalidTransactParams(
        `feeCommitment.asset ${quotedAsset} does not match withdraw tokenId ${tokenId}`
      );
    }
    const feeAmount = bigintToHex(BigInt(selectedQuote.quote.feeAmount));
    const amountOut = bigintToHex(BigInt(selectedQuote.quote.amountSent));
    return this.core.prepareTransact({
      inputCommitments,
      amount,
      tokenId,
      recipientAddress,
      relayAddress: selectedQuote.relayerInfo.address,
      feeAmount,
      processorAddress: selectedQuote.relayerInfo.processorAddress,
      amountOut,
      transactParams,
      pendingKeystoreRegistration
    });
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.withdraw
   */
  async withdraw(params) {
    if (params.extraGas) {
      throw new InvalidTransactParams(
        "extraGas is relayer-funded and cannot be honoured by a self-submitted withdrawal; use prepareWithdraw + relayWithdraw"
      );
    }
    const result = await this.prepareWithdraw(params);
    return this.executeWithdraw(result);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.executeWithdraw
   */
  async executeWithdraw(result) {
    this.preparedTxVerifier.assertMatches(result.transactTx, {
      to: this.core.poolAddress,
      operation: "transact"
    });
    const txHash = await this.core.submit(result.transactTx);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    if (!txReceipt.status) return txReceipt;
    await this.core.persistNoteUpdates(
      result.spentNotes,
      result.changePendingNotes.filter((p) => p.isOwned),
      txReceipt.txHash,
      { expectedNullifiers: result.spentNullifiers, receiptLogs: txReceipt.logs }
    );
    return txReceipt;
  }
  /**
   * Asserts the relayer-quoted `amountSent` (the value the user's proof
   * commits to releasing from the pool) equals `amount + feeAmount`. A
   * mismatch means a malicious relayer inflated `amountSent` so the proof
   * authorizes a larger pool outflow than the caller intended; if the
   * relayer also inflates the encoded `data.feeAmount` symmetrically, the
   * recipient still receives `amount` but the relayer skims the inflation
   * delta as fee — and the caller's change note is silently smaller.
   * Strict equality matches the self-submit path's local computation.
   *
   * @throws {InvalidTransactParams} If `amountSent !== amount + feeAmount`.
   */
  assertAmountSentMatchesAmountPlusFee(amountSent, amount, feeAmount) {
    const expected = BigInt(amount) + BigInt(feeAmount);
    const actual = BigInt(amountSent);
    if (actual !== expected) {
      throw new InvalidTransactParams(
        `Relayer quote.amountSent ${actual} does not match caller amount + quote.feeAmount ${expected}`,
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: { amountSent: actual, expected }
        }
      );
    }
  }
  getWithdrawRelayerQuotes = (tokenId, recipient, amount, extraGas, inputs, outputs) => settleWithdrawRelayerQuotes(
    this.relayerInteractor,
    {
      asset: tokenId,
      commit: true,
      recipient,
      extraGas,
      amount: BigInt(amount).toString(),
      inputs,
      outputs
    },
    this.logger
  );
  prepareWithdrawRelayerOptions(inputParams, relayerQuotes) {
    const extraGas = inputParams.extraGas ?? false;
    return relayerQuotes.map(({ relayerInfo, quote }) => ({
      inputCommitments: inputParams.inputCommitments,
      amount: inputParams.amount,
      tokenId: inputParams.tokenId,
      recipientAddress: inputParams.recipientAddress,
      selectedQuote: { relayerInfo, quote },
      extraGas
    }));
  }
};

// src/services/poolSessions/PoolSessionBatchWithdraw.ts
var PoolSessionBatchWithdraw = class {
  orchestrator;
  noteManager;
  relayerInteractor;
  rpcInteractor;
  relayedTxConfirmer;
  logger;
  constructor(config, deps) {
    this.orchestrator = config.orchestrator;
    this.noteManager = config.noteManager;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.relayedTxConfirmer = config.relayedTxConfirmer;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.prepareBatchWithdraw
   * @throws {EmptyBatchSelection} When the asset has no active notes to withdraw.
   * @throws {BatchTooLarge} When the selection needs more transacts than MAX_BATCH.
   * @throws {BatchRoutingMismatch} When the quote's PayoutRouting[] length does not match the note groups.
   * @throws {BatchRoutingInvalid} When a routing's recipient or feeAmount does not fit its paired note group.
   * @throws {RelayerRequestFailed} When no relayer is available to quote the batch.
   * @throws {FeeCommitmentExpired} When the relayer returns an already-expired quote.
   */
  async prepareBatchWithdraw(params) {
    const { tokenId, recipientAddress } = params;
    const notes = this.noteManager.getNotes({ status: "ACTIVE" /* ACTIVE */, tokenId });
    const groups = selectNotesForFullWithdraw({
      notes,
      tokenId,
      maxInputs: MAX_INPUTS
    });
    if (groups.length > MAX_BATCH) {
      throw new BatchTooLarge(groups.length, MAX_BATCH);
    }
    const amounts = groups.map((group) => group.amountOut.toString());
    const relayer = await this.selectRelayer();
    await this.orchestrator.warmMerkleCaches();
    const quote = await this.relayerInteractor.getBatchWithdrawalQuote(relayer, {
      asset: tokenId,
      commit: true,
      recipient: recipientAddress,
      extraGas: false,
      amounts
    });
    assertFeeCommitmentLive(quote.feeCommitment.expiration);
    const prepared = await this.orchestrator.prepareBatchWithdraw({
      tokenId,
      recipientAddress,
      relayAddress: relayer.processorAddress,
      quote,
      groups
    });
    return { ...prepared, relayerInfo: relayer, quote };
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.relayBatchWithdraw
   * @throws {FeeCommitmentExpired} When the signed batch quote expired before submission.
   * @throws {RelayerRejected} When the relayer rejects the batch.
   */
  async relayBatchWithdraw(params) {
    const { relayerInfo, quote, items, spentNotes, spentNullifiers, changePendingNotes } = params;
    assertFeeCommitmentLive(quote.feeCommitment.expiration);
    const txReceipt = await relayAndAwaitReceipt(
      { rpcInteractor: this.rpcInteractor, relayedTxConfirmer: this.relayedTxConfirmer },
      spentNullifiers,
      () => this.relayerInteractor.relayBatchWithdrawal(relayerInfo, {
        items: items.map((item) => ({
          proof: item.proof,
          noteData: item.noteData,
          inputNullifierNumber: item.inputNullifierNumber,
          outputCommitmentNumber: item.outputCommitmentNumber
        })),
        signedBatchFeeCommitment: quote.feeCommitment
      })
    );
    if (!txReceipt.status) return txReceipt;
    await this.orchestrator.persistBatchNoteUpdates(
      spentNotes,
      changePendingNotes,
      txReceipt.txHash,
      { expectedNullifiers: spentNullifiers, receiptLogs: txReceipt.logs }
    );
    return txReceipt;
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.selfSubmitBatchWithdraw
   * @throws {EmptyBatchSelection} When the asset has no active notes to withdraw.
   * @throws {BatchTooLarge} When the selection needs more transacts than MAX_BATCH.
   */
  async selfSubmitBatchWithdraw(params) {
    const prepared = await this.prepareSelfSubmitBatch(params);
    return this.executeSelfSubmitBatch(prepared);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.prepareSelfSubmitBatch
   * @throws {EmptyBatchSelection} When the asset has no active notes to withdraw.
   * @throws {BatchTooLarge} When the selection needs more transacts than MAX_BATCH.
   */
  async prepareSelfSubmitBatch(params) {
    return this.orchestrator.prepareSelfSubmitBatch(params);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.executeSelfSubmitBatch
   */
  async executeSelfSubmitBatch(prepared) {
    const txHash = await this.orchestrator.submitSelfSubmitBatch(prepared);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    if (!txReceipt.status) return txReceipt;
    await this.orchestrator.persistBatchNoteUpdates(
      prepared.spentNotes,
      prepared.changePendingNotes,
      txReceipt.txHash,
      {
        expectedNullifiers: prepared.spentNullifiers,
        receiptLogs: txReceipt.logs
      }
    );
    return txReceipt;
  }
  /**
   * Resolves a relayer to sign and submit the batch, preferring an active one.
   *
   * @throws {RelayerRequestFailed} When no relayer is configured.
   */
  async selectRelayer() {
    const relayers = await this.relayerInteractor.getRelayers();
    const relayer = relayers.find((candidate) => candidate.status === "active") ?? relayers[0];
    if (!relayer) {
      this.logger?.error("No relayer available for batch withdrawal");
      throw new RelayerRequestFailed("No relayer available for batch withdrawal");
    }
    return relayer;
  }
};

// src/services/poolSessions/PoolSessionKeystore.ts
var PoolSessionKeystore = class {
  ownerAddress;
  chainId;
  keystoreManager;
  keystoreInteractor;
  noteComputationService;
  hashService;
  merkleService;
  cryptoService;
  rpcInteractor;
  preparedTxVerifier;
  addressFieldConverter;
  logger;
  /**
   * @throws {InvalidPoolSessionKeystoreConfig} When config validation fails.
   */
  constructor(config, deps) {
    const configSchema = makePoolSessionKeystoreConfigSchema(config.addressSchema);
    const validated = configSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidPoolSessionKeystoreConfig(validated.error.issues[0].message);
    }
    this.ownerAddress = config.ownerAddress;
    this.chainId = config.chainId;
    this.keystoreManager = config.keystoreManager;
    this.keystoreInteractor = config.keystoreInteractor;
    this.noteComputationService = config.noteComputationService;
    this.hashService = config.hashService;
    this.merkleService = config.merkleService;
    this.cryptoService = config.cryptoService;
    this.rpcInteractor = config.rpcInteractor;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.addressFieldConverter = config.addressFieldConverter;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionKeystore.isKeystoreRegistered
   * @throws {RegistrationCheckFailed} When the RPC call fails.
   */
  async isKeystoreRegistered() {
    this.logger?.debug("Checking keystore registration", {
      owner: this.ownerAddress
    });
    return isKeystoreRegisteredOnChain(this.keystoreInteractor, this.ownerAddress);
  }
  /**
   * @inheritdoc IPoolSessionKeystore.prepareRegisterKeystore
   * @throws {RegistrationCheckFailed} When the on-chain check fails.
   */
  async prepareRegisterKeystore(options) {
    const includeViewingKey = options?.includeViewingKey ?? true;
    this.logger?.debug("Preparing keystore registration", {
      includeViewingKey
    });
    const privateNullifyingKey = this.keystoreManager.getPrivateNullifyingKey();
    const privateRevocableKey = this.keystoreManager.getPrivateRevocableKey();
    const { publicKey: viewingPublicKey } = this.keystoreManager.getViewingKeyPair();
    const nullifyingKeyHash = this.computeNullifyingKeyHash(privateNullifyingKey);
    const authDigest = this.noteComputationService.computeAuthDigest(privateRevocableKey);
    const alreadyAuthRegistered = await this.isKeystoreRegistered();
    const alreadyViewingKeySet = includeViewingKey ? await this.isViewingKeySet() : true;
    if (alreadyAuthRegistered && alreadyViewingKeySet) {
      this.logger?.info("Keystore already registered, skipping");
      return {
        alreadyRegistered: true,
        keystoreCalldata: null,
        viewingKeyCalldata: null,
        nullifyingKeyHash,
        authDigest
      };
    }
    const keystoreCalldata = await this.buildAuthPolicyCalldata(
      alreadyAuthRegistered,
      authDigest,
      nullifyingKeyHash
    );
    const viewingKeyCalldata = await this.buildViewingKeyCalldata(
      includeViewingKey,
      alreadyViewingKeySet,
      viewingPublicKey,
      keystoreCalldata !== null ? 2 : 1
    );
    this.logger?.info("Keystore registration prepared", {
      nullifyingKeyHash,
      authDigest,
      includeViewingKey,
      partialResumption: alreadyAuthRegistered
    });
    return {
      alreadyRegistered: false,
      keystoreCalldata,
      viewingKeyCalldata,
      nullifyingKeyHash,
      authDigest
    };
  }
  /**
   * @inheritdoc IPoolSessionKeystore.prepareRelayedRegistration
   * @throws {KeystoreAlreadyRegistered} When the account is already registered on-chain.
   * @throws {RegistrationDeadlineInPast} When `deadline` is not in the future.
   * @throws {RegistrationCheckFailed} When the on-chain registration check fails.
   * @throws {WalletNotAvailable} When `sign` is requested but no wallet is wired.
   */
  async prepareRelayedRegistration(options) {
    const { deadline } = options;
    const sign = options.sign ?? true;
    if (await this.isKeystoreRegistered()) {
      throw new KeystoreAlreadyRegistered(`${this.ownerAddress}`);
    }
    const now = Math.floor(Date.now() / 1e3);
    if (BigInt(deadline) <= BigInt(now)) {
      throw new RegistrationDeadlineInPast(deadline, now);
    }
    const privateNullifyingKey = this.keystoreManager.getPrivateNullifyingKey();
    const privateRevocableKey = this.keystoreManager.getPrivateRevocableKey();
    const nullifyingKeyHash = this.computeNullifyingKeyHash(privateNullifyingKey);
    const authDigest = this.noteComputationService.computeAuthDigest(privateRevocableKey);
    const typedData = await this.keystoreInteractor.buildRegistrationAuthorization({
      account: this.ownerAddress,
      chainId: this.chainId,
      authDigest,
      nullifyingKeyHash,
      deadline
    });
    const signature = sign ? await this.keystoreInteractor.signRegistrationAuthorization(typedData) : null;
    this.logger?.info("Prepared relayed keystore registration", {
      account: this.ownerAddress,
      nullifyingKeyHash,
      authDigest,
      deadline,
      signed: signature !== null
    });
    return {
      typedData,
      account: this.ownerAddress,
      nullifyingKeyHash,
      authDigest,
      deadline,
      signature
    };
  }
  /** @inheritdoc IPoolSessionKeystore.buildSetAuthPolicyTypedData */
  buildSetAuthPolicyTypedData(deadline) {
    const nullifyingKeyHash = this.computeNullifyingKeyHash(
      this.keystoreManager.getPrivateNullifyingKey()
    );
    const authDigest = this.noteComputationService.computeAuthDigest(
      this.keystoreManager.getPrivateRevocableKey()
    );
    return {
      domain: {
        name: KEYSTORE_EIP712_DOMAIN_NAME,
        version: KEYSTORE_EIP712_DOMAIN_VERSION,
        chainId: this.chainId,
        verifyingContract: this.keystoreInteractor.getAddress()
      },
      types: {
        SetAuthPolicy: [
          { name: "account", type: "address" },
          { name: "authDigest", type: "uint256" },
          { name: "nullifyingKeyHash", type: "uint256" },
          { name: "deadline", type: "uint256" }
        ]
      },
      primaryType: "SetAuthPolicy",
      message: {
        account: this.ownerAddress,
        authDigest: BigInt(authDigest),
        nullifyingKeyHash: BigInt(nullifyingKeyHash),
        deadline: BigInt(deadline)
      }
    };
  }
  /**
   * Reads the on-chain viewing key for this owner. Unset slots read as zero;
   * `Poseidon` is never zero for any preimage, so a zero result unambiguously
   * means "not set". Used to detect partial registration where setAuthPolicy
   * succeeded but setViewingKey failed (or hasn't run yet).
   *
   * @throws {RegistrationCheckFailed} When the on-chain read fails.
   */
  async isViewingKeySet() {
    try {
      const onChain = await this.keystoreInteractor.getViewingKey(this.ownerAddress);
      return BigInt(onChain) !== 0n;
    } catch (error) {
      if (error instanceof ContractInteractorBaseError) {
        throw new RegistrationCheckFailed(error.message);
      }
      throw new RegistrationCheckFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  /**
   * Returns the auth-policy calldata, or `null` when the policy is already
   * registered on-chain (partial-resumption path).
   */
  async buildAuthPolicyCalldata(alreadyAuthRegistered, authDigest, nullifyingKeyHash) {
    if (alreadyAuthRegistered) return null;
    return this.keystoreInteractor.encodeSetAuthPolicy(authDigest, nullifyingKeyHash);
  }
  /**
   * Returns the viewing-key calldata, or `null` when viewing-key registration
   * is opted out of or already present on-chain.
   */
  async buildViewingKeyCalldata(includeViewingKey, alreadyViewingKeySet, viewingPublicKey, sequenceOffset) {
    if (!includeViewingKey) return null;
    if (alreadyViewingKeySet) return null;
    return this.keystoreInteractor.encodeSetViewingKey(viewingPublicKey, sequenceOffset);
  }
  /**
   * @inheritdoc IPoolSessionKeystore.registerKeystore
   */
  async registerKeystore(options) {
    const result = await this.prepareRegisterKeystore(options);
    return this.executeRegisterKeystore(result);
  }
  /**
   * @inheritdoc IPoolSessionKeystore.executeRegisterKeystore
   * @throws {UnexpectedTransactionTarget} If `keystoreCalldata` or `viewingKeyCalldata`
   *   does not call the expected Keystore function on the configured contract.
   */
  async executeRegisterKeystore(result) {
    if (result.alreadyRegistered) return [];
    if (result.keystoreCalldata) {
      this.preparedTxVerifier.assertMatches(result.keystoreCalldata, {
        to: this.keystoreInteractor.getAddress(),
        operation: "setAuthPolicy"
      });
    }
    if (result.viewingKeyCalldata) {
      this.preparedTxVerifier.assertMatches(result.viewingKeyCalldata, {
        to: this.keystoreInteractor.getAddress(),
        operation: "setViewingKey"
      });
    }
    const receipts = [];
    if (result.keystoreCalldata) {
      const authHash = await this.keystoreInteractor.submitTransaction(
        result.keystoreCalldata
      );
      const authReceipt = await this.rpcInteractor.waitForTransactionReceipt(authHash);
      receipts.push(authReceipt);
      if (!authReceipt.status) {
        throw new PoolSessionKeystoreBaseError("setAuthPolicy transaction reverted");
      }
    }
    if (result.viewingKeyCalldata) {
      const vkHash = await this.keystoreInteractor.submitTransaction(
        result.viewingKeyCalldata
      );
      const vkReceipt = await this.rpcInteractor.waitForTransactionReceipt(vkHash);
      receipts.push(vkReceipt);
      if (!vkReceipt.status) {
        throw new PoolSessionKeystoreBaseError("setViewingKey transaction reverted");
      }
    }
    if (!this.keystoreManager.isRegistered(this.chainId)) {
      this.keystoreManager.markRegistered(this.chainId);
    }
    return receipts;
  }
  /** @inheritdoc IPoolSessionKeystore.getRevocableKeyIndex */
  getRevocableKeyIndex() {
    return this.keystoreManager.getRevocableKeyIndex();
  }
  /**
   * @inheritdoc IPoolSessionKeystore.discoverRevocableKeyIndex
   * @throws {KeystoreNotRegistered} If the account has never registered on-chain.
   * @throws {RevocableKeyIndexNotFound} If no candidate index in `[0, gapLimit)` matches.
   */
  async discoverRevocableKeyIndex(config, gapLimit = DEFAULT_REVOCABLE_KEY_GAP_LIMIT) {
    this.logger?.debug("Discovering revocable key index", {
      owner: this.ownerAddress,
      gapLimit
    });
    const onChainDigest = await this.keystoreInteractor.getCurrentAuthorizerDigest(
      this.ownerAddress
    );
    if (onChainDigest === null) {
      throw new KeystoreNotRegistered(`${this.ownerAddress}`);
    }
    for (let n = 0n; n < BigInt(gapLimit); n++) {
      const candidateIndex = bigintToHex(n);
      const derived = this.cryptoService.deriveKeysFromSignature({
        ...config,
        revocableKeyIndex: candidateIndex
      });
      const candidateDigest = this.noteComputationService.computeAuthDigest(
        derived.privateRevocableKey
      );
      if (BigInt(candidateDigest) === BigInt(onChainDigest)) {
        this.logger?.info("Revocable key index discovered", { index: n.toString() });
        return candidateIndex;
      }
    }
    throw new RevocableKeyIndexNotFound(gapLimit);
  }
  /**
   * @inheritdoc IPoolSessionKeystore.prepareRotateRevocableKey
   * @throws {KeystoreNotRegistered} If the account has not yet registered on-chain.
   * @throws {CurrentLeafNotFound} If the current leaf cannot be located in the on-chain tree.
   */
  async prepareRotateRevocableKey(config) {
    const newIndex = bigintToHex(BigInt(this.keystoreManager.getRevocableKeyIndex()) + 1n);
    this.logger?.debug("Preparing revocable key rotation", { newIndex });
    const ownerAddress = this.ownerAddress;
    const currentRevocableKey = this.keystoreManager.getPrivateRevocableKey();
    const nullifyingKeyHashOnChain = await this.keystoreInteractor.getNullifyingKeyHash(ownerAddress);
    if (BigInt(nullifyingKeyHashOnChain) === 0n) {
      throw new KeystoreNotRegistered(`${ownerAddress}`);
    }
    const oldAuthDigest = this.noteComputationService.computeAuthDigest(currentRevocableKey);
    const derived = this.cryptoService.deriveKeysFromSignature({
      ...config,
      revocableKeyIndex: newIndex
    });
    const newRevocableKey = derived.privateRevocableKey;
    const newAuthDigest = this.noteComputationService.computeAuthDigest(newRevocableKey);
    const keystoreCalldata = await this.buildUpdateAuthPolicyCalldata(
      oldAuthDigest,
      newAuthDigest
    );
    this.logger?.info("Revocable key rotation prepared", {
      oldAuthDigest,
      newAuthDigest,
      newIndex
    });
    return {
      keystoreCalldata,
      newIndex,
      newRevocableKey
    };
  }
  /**
   * @inheritdoc IPoolSessionKeystore.executeRotateRevocableKey
   * @throws {UnexpectedTransactionTarget} If `keystoreCalldata` does not call
   *   `updateAuthPolicy` on the configured Keystore contract.
   * @throws {RotationKeyMismatch} If `newRevocableKey` does not hash to the new
   *   authDigest inside `keystoreCalldata`.
   * @throws {CurrentLeafNotFound} If the caller's leaf is not in the current tree.
   */
  async executeRotateRevocableKey(result) {
    const decoded = this.preparedTxVerifier.assertMatches(result.keystoreCalldata, {
      to: this.keystoreInteractor.getAddress(),
      operation: "updateAuthPolicy"
    });
    const [oldDigestWord, newDigestWord] = decoded.args;
    const oldAuthDigest = bigintToHex(oldDigestWord);
    const newAuthDigest = bigintToHex(newDigestWord);
    const computedDigest = this.noteComputationService.computeAuthDigest(
      result.newRevocableKey
    );
    if (BigInt(computedDigest) !== newDigestWord) {
      throw new RotationKeyMismatch(newAuthDigest, computedDigest);
    }
    const keystoreCalldata = await this.buildUpdateAuthPolicyCalldata(
      oldAuthDigest,
      newAuthDigest
    );
    const txHash = await this.keystoreInteractor.submitTransaction(keystoreCalldata);
    const receipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    if (!receipt.status) {
      throw new PoolSessionKeystoreBaseError("updateAuthPolicy transaction reverted");
    }
    this.keystoreManager.applyRotation(result.newIndex, result.newRevocableKey);
    return {
      receipt,
      oldAuthorizerDigest: oldAuthDigest,
      newAuthorizerDigest: newAuthDigest,
      newRevocableKeyIndex: result.newIndex
    };
  }
  /** @inheritdoc IPoolSessionKeystore.rotateRevocableKey */
  async rotateRevocableKey(config) {
    const prepared = await this.prepareRotateRevocableKey(config);
    return this.executeRotateRevocableKey(prepared);
  }
  /**
   * Builds the `updateAuthPolicy` calldata for a revocable-key rotation: re-reads the keystore
   * tree, locates the caller's current leaf, and embeds a fresh Merkle path. Both prepare and
   * execute call it so the submitted path is always derived from the latest tree — a keystore
   * insertion between the two changes the root, and a stale path reverts on-chain.
   *
   * @throws {CurrentLeafNotFound} If the caller's leaf is not in the current tree.
   */
  async buildUpdateAuthPolicyCalldata(oldAuthDigest, newAuthDigest) {
    const nullifyingKeyHash = this.computeNullifyingKeyHash(
      this.keystoreManager.getPrivateNullifyingKey()
    );
    const oldKeystoreLeaf = this.computeKeystoreLeaf(
      this.addressFieldConverter.toField(this.ownerAddress),
      nullifyingKeyHash,
      oldAuthDigest
    );
    const leaves = await this.keystoreInteractor.getKeystoreLeaves();
    if (!leaves.includes(oldKeystoreLeaf)) {
      throw new CurrentLeafNotFound(oldKeystoreLeaf);
    }
    const merkleProof = await this.merkleService.generateMerkleProof(leaves, oldKeystoreLeaf);
    const siblings = this.merkleService.padSiblings(merkleProof.siblings, KEYSTORE_MAX_DEPTH);
    return this.keystoreInteractor.encodeUpdateAuthPolicy(
      oldAuthDigest,
      newAuthDigest,
      siblings
    );
  }
  /** Computes the nullifying key hash: Poseidon(privateNullifyingKey). */
  computeNullifyingKeyHash(privateNullifyingKey) {
    return this.hashService.hash([privateNullifyingKey]);
  }
  /** Computes the keystore leaf: Poseidon(ownerAddress, nullifyingKeyHash, authDigest). */
  computeKeystoreLeaf(ownerAddress, nullifyingKeyHash, authDigest) {
    return this.hashService.hash([ownerAddress, nullifyingKeyHash, authDigest]);
  }
};

// src/services/poolSessions/PoolSessionRagequit.ts
var PoolSessionRagequit = class {
  poolVaultInteractor;
  noteManager;
  keystoreManager;
  witnessPreparationService;
  proofService;
  keystoreInteractor;
  rpcInteractor;
  preparedTxVerifier;
  addressFieldConverter;
  logger;
  /**
   * @throws {InvalidPoolSessionRagequitConfig} When the config fails validation.
   */
  constructor(config, deps) {
    const configSchema = makePoolSessionRagequitConfigSchema(config.addressSchema);
    const validated = configSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidPoolSessionRagequitConfig(validated.error.issues[0].message);
    }
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.noteManager = config.noteManager;
    this.keystoreManager = config.keystoreManager;
    this.witnessPreparationService = config.witnessPreparationService;
    this.proofService = config.proofService;
    this.keystoreInteractor = config.keystoreInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.preparedTxVerifier = config.preparedTxVerifier;
    this.addressFieldConverter = config.addressFieldConverter;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionRagequit.prepareRageQuit
   * @throws {InvalidRageQuitParams} When the commitment fails validation.
   * @throws {NoteNotFoundError} If the note does not exist in NoteManager.
   * @throws {RagequitNoteAlreadyExitedError} If the note has already been exited.
   * @throws {RagequitAddresslessNoteError} If the note has no owner address (addressless flow).
   * @throws {KeystoreNotRegistered} If the note's owner never registered a keystore, so no witness can be built.
   * @throws {RegistrationCheckFailed} If the on-chain registration check fails.
   */
  async prepareRageQuit(params) {
    const validatedParams = RageQuitParamsSchema.safeParse(params);
    if (!validatedParams.success) {
      throw new InvalidRageQuitParams(validatedParams.error.issues[0].message);
    }
    const { commitment } = params;
    this.logger?.debug("Preparing ragequit", { commitment });
    const note = this.noteManager.getNote(commitment);
    if (note.status === "EXITED" /* EXITED */ && !params.allowUnconfirmedExit) {
      throw new RagequitNoteAlreadyExitedError(commitment);
    }
    if (note.status === "EXITED" /* EXITED */) {
      this.logger?.warn(
        "Ragequitting a note whose status is already EXITED, at the caller's request; the chain decides",
        { commitment }
      );
    }
    if (note.ownerAddress === EMPTY_ADDRESS) {
      throw new RagequitAddresslessNoteError(commitment);
    }
    await assertKeystoreRegistered(this.keystoreInteractor, note.ownerAddress);
    const privateNullifyingKey = this.keystoreManager.getPrivateNullifyingKey();
    const privateRevocableKey = this.keystoreManager.getPrivateRevocableKey();
    this.logger?.debug("Fetching keystore leaves", { commitment });
    const keystoreLeaves = await this.keystoreInteractor.getKeystoreLeaves();
    this.logger?.debug("Building ragequit witness", { commitment });
    const ragequitWitness = await this.witnessPreparationService.buildRagequitWitness({
      note,
      ownerAddress: this.addressFieldConverter.toField(note.ownerAddress),
      privateNullifyingKey,
      privateRevocableKey,
      tokenId: this.addressFieldConverter.toTokenIdField(note.tokenId),
      label: note.label,
      keystoreLeaves
    });
    this.logger?.debug("Generating ragequit proof", { commitment });
    const proof = await this.proofService.proveRagequit(ragequitWitness.witness);
    const formattedProof = this.proofService.formatForChain(proof);
    const ragequitTx = await this.poolVaultInteractor.encodeRagequit(
      formattedProof,
      note.tokenId
    );
    this.logger?.info("Ragequit prepared", { commitment });
    return {
      commitment,
      value: note.value,
      tokenId: note.tokenId,
      nullifierHash: ragequitWitness.nullifierHash,
      recipientAddress: note.ownerAddress,
      ragequitTx
    };
  }
  /**
   * @inheritdoc IPoolSessionRagequit.rageQuit
   */
  async rageQuit(params) {
    const result = await this.prepareRageQuit(params);
    return this.executeRageQuit(result);
  }
  /**
   * @inheritdoc IPoolSessionRagequit.executeRageQuit
   */
  async executeRageQuit(result) {
    this.preparedTxVerifier.assertMatches(result.ragequitTx, {
      to: this.poolVaultInteractor.getAddress(),
      operation: "ragequit"
    });
    const txHash = await this.poolVaultInteractor.submitTransaction(result.ragequitTx);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(txHash);
    if (txReceipt.status) {
      this.noteManager.updateNoteStatus(
        result.commitment,
        "EXIT_PENDING" /* EXIT_PENDING */,
        txReceipt.blockNumber
      );
    }
    return txReceipt;
  }
};

// src/services/poolSessions/PoolSessionExport.ts
var PoolSessionExport = class {
  noteManager;
  noteComputationService;
  addressFieldConverter;
  addressEqualityComparator;
  paymentRequestService;
  ownerAddress;
  chainId;
  noteSchema;
  logger;
  /**
   * Creates a new PoolSessionExport instance.
   * @param config - Required service dependencies.
   * @param config.noteManager - The NoteManager to export/import note state from.
   * @param config.noteComputationService - Recomputes note hashes for received-note verification.
   * @param config.addressFieldConverter - Converts `TAddress` into the field-sized `Hex` `noteComputationService` expects.
   * @param config.addressEqualityComparator - Compares two `TAddress` values for equality.
   * @param config.paymentRequestService - The PaymentRequestService to export/import pending requests from.
   * @param config.ownerAddress - Owner stamped into the envelope, checked on import, and required for received-note ownership.
   * @param config.chainId - Chain id stamped into the envelope and checked on import.
   * @param dependencies - Optional dependencies.
   * @param dependencies.logger - Optional logger for debug output.
   */
  constructor(config, dependencies) {
    this.noteManager = config.noteManager;
    this.noteComputationService = config.noteComputationService;
    this.addressFieldConverter = config.addressFieldConverter;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.paymentRequestService = config.paymentRequestService;
    this.ownerAddress = config.ownerAddress;
    this.chainId = config.chainId;
    this.noteSchema = makeNoteSchema(config.addressSchema);
    this.logger = dependencies?.logger;
    this.logger?.debug("PoolSessionExport initialized");
  }
  /**
   * @inheritdoc IPoolSessionExport.exportAccount
   */
  async exportAccount() {
    const noteState = this.noteManager.exportState();
    const paymentRequests = this.paymentRequestService.exportState();
    this.logger?.debug("Account exported", {
      noteCount: noteState.notes.length,
      paymentRequestCount: paymentRequests.length
    });
    return {
      ...noteState,
      owner: this.ownerAddress,
      chainId: this.chainId,
      paymentRequests
    };
  }
  /**
   * @inheritdoc IPoolSessionExport.exportAccountSealed
   * @throws {InvalidAtRestPassphrase} If the passphrase is empty.
   */
  async exportAccountSealed(passphrase) {
    const account = await this.exportAccount();
    const sealed = await sealValue(account, passphrase);
    this.logger?.debug("Account exported (sealed)");
    return sealed;
  }
  /**
   * @inheritdoc IPoolSessionExport.importAccount
   * @throws {AccountExportMismatch} If the envelope's owner or chain differs from this session.
   * @throws {NoteManagerBaseError} If the note data is invalid or lineages cannot be rebuilt.
   * @throws {PaymentRequestBaseError} If the payment-request snapshot fails validation.
   */
  async importAccount(data) {
    this.assertEnvelopeMatches(data);
    await this.noteManager.importState(data, { overwrite: true });
    if (Array.isArray(data.paymentRequests)) {
      await this.paymentRequestService.importState(data.paymentRequests);
    }
    this.logger?.debug("Account imported", {
      noteCount: data.notes?.length ?? 0,
      paymentRequestCount: data.paymentRequests?.length ?? 0
    });
  }
  /**
   * @inheritdoc IPoolSessionExport.importAccountSealed
   * @throws {InvalidAtRestPassphrase} If the passphrase is empty.
   * @throws {InvalidEncryptedRecord} If the sealed envelope is malformed.
   * @throws {AtRestDecryptionError} If the passphrase is wrong or the envelope was tampered with.
   * @throws {AccountExportMismatch} If the envelope's owner or chain differs from this session.
   * @throws {NoteManagerBaseError} If the note data is invalid or lineages cannot be rebuilt.
   * @throws {PaymentRequestBaseError} If the payment-request snapshot fails validation.
   */
  async importAccountSealed(sealed, passphrase) {
    const account = await openSealed(sealed, passphrase);
    await this.importAccount(account);
    this.logger?.debug("Account imported (sealed)");
  }
  /**
   * @inheritdoc IPoolSessionExport.importReceivedNote
   * @throws {InvalidNoteError} If the note fails shape validation or its owner / noteAddressHash / commitment is inconsistent.
   * @throws {NoteManagerBaseError} If the note conflicts with a stored note.
   */
  async importReceivedNote(note) {
    this.assertNoteInternallyConsistent(note);
    this.noteManager.addNote({ ...note, status: "PENDING" /* PENDING */, spentAtBlock: null });
    await this.noteManager.flush();
    this.logger?.debug("Received note imported", { commitment: note.commitment });
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  /**
   * Verifies a received note's fields bind together before it is stored.
   *
   * Unlike `importAccount` (which restores the user's own trusted backup), a
   * received note comes from another party, so its fields are untrusted. The
   * shape check runs first so the `BigInt` comparisons below always receive
   * valid hex — a malformed field surfaces as `InvalidNoteError`, not a raw
   * `BigInt` `SyntaxError`. We then rebuild the cryptographic chain —
   * noteSecret to noteAddressHash to commitment — and reject any mismatch. A
   * note whose commitment does not bind its value would be unspendable, and an
   * owner mismatch means the note cannot be spent with this session's keys.
   * BigInt comparison ignores hex padding and case.
   */
  assertNoteInternallyConsistent(note) {
    const validation = this.noteSchema.safeParse(note);
    if (!validation.success) {
      throw new InvalidNoteError(`Received note: ${validation.error.issues[0].message}`);
    }
    if (!this.addressEqualityComparator.equals(note.ownerAddress, this.ownerAddress)) {
      throw new InvalidNoteError(
        `received note owner ${note.ownerAddress} does not match session owner`
      );
    }
    const expectedAddressHash = this.noteComputationService.computeNoteAddressHash(
      this.addressFieldConverter.toField(note.ownerAddress),
      note.noteSecret
    );
    if (BigInt(expectedAddressHash) !== BigInt(note.noteAddressHash)) {
      throw new InvalidNoteError(
        "received note noteAddressHash does not match owner and secret"
      );
    }
    const expectedCommitment = this.noteComputationService.computeFullCommitment({
      noteAddressHash: note.noteAddressHash,
      tokenId: this.addressFieldConverter.toTokenIdField(note.tokenId),
      value: note.value,
      label: note.label
    });
    if (BigInt(expectedCommitment) !== BigInt(note.commitment)) {
      throw new InvalidNoteError("received note commitment does not bind its fields");
    }
  }
  /**
   * Rejects an export produced for a different owner or chain. Either field
   * may be absent on legacy blobs; a missing field skips its check.
   * @throws {AccountExportMismatch} On a present-but-mismatched owner or chainId.
   */
  assertEnvelopeMatches(data) {
    if (data.owner != null && !this.addressEqualityComparator.equals(data.owner, this.ownerAddress)) {
      throw new AccountExportMismatch(
        "owner",
        String(this.ownerAddress),
        String(data.owner)
      );
    }
    if (data.chainId != null && data.chainId !== this.chainId) {
      throw new AccountExportMismatch("chainId", String(this.chainId), String(data.chainId));
    }
  }
};

// src/services/poolSessions/PoolSessionNoteManager.ts
var PoolSessionNoteManager = class {
  noteManager;
  poolVaultInteractor;
  addNoteParamsSchema;
  logger;
  /**
   * Creates a new PoolSessionNoteManager instance.
   *
   * @param config - Required service dependencies.
   * @param config.noteManager - The NoteManager to insert pending notes into.
   * @param config.poolVaultInteractor - PoolVault interactor for resolving commitment timestamps.
   * @param config.addressSchema - Validates `tokenId`/`ownerAddress` against the chain's real address shape.
   * @param dependencies - Optional dependencies.
   * @param dependencies.logger - Optional logger for debug output.
   */
  constructor(config, dependencies) {
    this.noteManager = config.noteManager;
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.addNoteParamsSchema = makeAddNoteParamsSchema(config.addressSchema);
    this.logger = dependencies?.logger;
    this.logger?.debug("PoolSessionNoteManager initialized");
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.addNotes
   * @throws {InvalidAddNoteParams} On Zod failure (includes the isOwned gate).
   * @throws {NoteCommitmentNotMined} When any timestamp cannot be resolved.
   * @throws {InvalidNoteError} When NoteManager rejects an assembled note.
   */
  async addNotes(params) {
    if (params.length === 0) return;
    const validated = params.map((entry) => {
      const result = this.addNoteParamsSchema.safeParse(entry);
      if (!result.success) {
        throw new InvalidAddNoteParams(result.error.issues[0].message);
      }
      return entry;
    });
    const timestamps = await Promise.all(
      validated.map(
        (v) => resolveCommitmentTimestamp(this.poolVaultInteractor, v.pendingNote.commitment, {
          logger: this.logger
        })
      )
    );
    timestamps.forEach((createdAtBlock, i) => {
      if (createdAtBlock === null) {
        throw new NoteCommitmentNotMined(validated[i].pendingNote.commitment);
      }
    });
    validated.forEach((entry, i) => {
      this.noteManager.addNote({
        ...entry.pendingNote,
        status: "PENDING" /* PENDING */,
        createdAtBlock: timestamps[i],
        spentAtBlock: null,
        txHash: entry.txHash
      });
    });
    await this.noteManager.flush();
    this.logger?.debug("Registered externally-broadcast notes as PENDING", {
      count: validated.length
    });
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.markNotesSpent
   * @throws {InvalidMarkNoteSpentParams} On Zod failure.
   * @throws {NoteNotFoundError} When any commitment is not tracked locally.
   * @throws {InvalidStatusTransitionError} When any note is not ACTIVE.
   */
  async markNotesSpent(params) {
    if (params.length === 0) return;
    const validated = params.map((entry) => {
      const result = MarkNoteSpentParamsSchema.safeParse(entry);
      if (!result.success) {
        throw new InvalidMarkNoteSpentParams(result.error.issues[0].message);
      }
      return result.data;
    });
    for (const { commitment } of validated) {
      const note = this.noteManager.getNote(commitment);
      if (note.status !== "ACTIVE" /* ACTIVE */) {
        throw new InvalidStatusTransitionError(note.status, "SPENT" /* SPENT */);
      }
    }
    for (const { commitment, spentAtBlock } of validated) {
      this.noteManager.updateNoteStatus(commitment, "SPENT" /* SPENT */, spentAtBlock);
    }
    await this.noteManager.flush();
    this.logger?.debug("Marked externally-broadcast input notes as SPENT", {
      count: validated.length
    });
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.markNotesExited
   *
   * Records `EXIT_PENDING`, not `EXITED`, despite the name. The caller supplies
   * the block, and this SDK cannot verify that a caller-supplied block is settled
   * — nor that the exit happened at all. `EXITED` has no outgoing edge, so
   * accepting one on trust would let a caller irreversibly retire a note the user
   * still owns. Discovery promotes it to `EXITED` once it reads the chain's own
   * ragequit event for that note at a final block, which is the same evidence it
   * demands of every other terminal write.
   *
   * The note is unspendable from the moment this is called, so an
   * externally-broadcast exit still stops the note being double-spent; only the
   * irreversible part waits for proof.
   *
   * @throws {InvalidMarkNoteExitedParams} On Zod failure.
   * @throws {NoteNotFoundError} When any commitment is not tracked locally.
   * @throws {InvalidStatusTransitionError} When any note is not ACTIVE or REJECTED.
   */
  async markNotesExited(params) {
    if (params.length === 0) return;
    const validated = params.map((entry) => {
      const result = MarkNoteExitedParamsSchema.safeParse(entry);
      if (!result.success) {
        throw new InvalidMarkNoteExitedParams(result.error.issues[0].message);
      }
      return result.data;
    });
    for (const { commitment } of validated) {
      const note = this.noteManager.getNote(commitment);
      if (note.status !== "ACTIVE" /* ACTIVE */ && note.status !== "REJECTED" /* REJECTED */) {
        throw new InvalidStatusTransitionError(note.status, "EXITED" /* EXITED */);
      }
    }
    for (const { commitment, exitedAtBlock } of validated) {
      this.noteManager.updateNoteStatus(commitment, "EXIT_PENDING" /* EXIT_PENDING */, exitedAtBlock);
    }
    await this.noteManager.flush();
    this.logger?.debug("Marked externally-broadcast notes as exit-pending", {
      count: validated.length
    });
  }
};

// src/services/poolSessions/PoolSessionNoteDiscovery.ts
var NULLIFIER_SPEND_CHECK_CONCURRENCY = 8;
var RAGEQUIT_FINALITY_FALLBACK_CONFIRMATIONS = 64n;
var UNRESOLVED_TIMESTAMP_HOLD_BLOCKS = 64n;
var PoolSessionNoteDiscovery = class {
  ownerAddress;
  noteDiscoveryService;
  noteManager;
  rpcInteractor;
  keystoreManager;
  poolVaultInteractor;
  noteComputationService;
  addressFieldConverter;
  aspDataProvider;
  aspClient;
  paymentRequestService;
  logger;
  /**
   * Creates a new PoolSessionNoteDiscovery instance.
   * @param config - Required configuration with service dependencies.
   * @param dependencies - Optional dependencies (e.g. logger).
   */
  constructor(config, dependencies) {
    this.ownerAddress = config.ownerAddress;
    this.noteDiscoveryService = config.noteDiscoveryService;
    this.noteManager = config.noteManager;
    this.rpcInteractor = config.rpcInteractor;
    this.keystoreManager = config.keystoreManager;
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.noteComputationService = config.noteComputationService;
    this.addressFieldConverter = config.addressFieldConverter;
    this.aspDataProvider = config.aspDataProvider;
    this.aspClient = config.aspClient;
    this.paymentRequestService = config.paymentRequestService;
    this.logger = dependencies?.logger;
  }
  /**
   * @inheritdoc IPoolSessionNoteDiscovery.discoverNotes
   * @throws {NoteDiscoveryScanFailed} If event fetching, scanning, or note insertion fails.
   */
  async discoverNotes(params) {
    try {
      const fromBlockHex = params?.fromBlock ?? this.noteManager.getSyncCursor();
      const currentBlockHex = await this.poolVaultInteractor.getCurrentCursor();
      if (BigInt(fromBlockHex) >= BigInt(currentBlockHex)) {
        this.logger?.debug("Note discovery: already synced", {
          fromBlock: fromBlockHex,
          toBlock: currentBlockHex
        });
        return [];
      }
      const events = await this.getNoteEvents(fromBlockHex, currentBlockHex);
      this.logger?.debug("Fetched note events from chain", {
        fromBlock: fromBlockHex,
        toBlock: currentBlockHex,
        eventCount: events.length
      });
      const { privateKey: viewingPrivKey } = this.keystoreManager.getViewingKeyPair();
      const contacts = params?.contacts ?? [];
      const isTargeted = contacts.length > 0;
      let discovered;
      if (isTargeted) {
        discovered = this.noteDiscoveryService.scanTargeted(
          events,
          contacts,
          viewingPrivKey,
          this.ownerAddress
        );
      } else {
        const scannableRequests = await this.paymentRequestService.getScannableRequests();
        const catchAll = this.noteDiscoveryService.scanCatchAll(
          events,
          viewingPrivKey,
          this.ownerAddress
        );
        const paymentRequest = this.noteDiscoveryService.scanPaymentRequests(
          events,
          scannableRequests
        );
        discovered = [...catchAll, ...paymentRequest];
      }
      if (params?.stealthDepositCredentials !== void 0) {
        const stealthDeposits = this.noteDiscoveryService.scanStealthDeposits?.(
          events,
          params.stealthDepositCredentials
        );
        if (stealthDeposits) discovered = [...discovered, ...stealthDeposits];
      }
      this.logger?.debug("Note discovery scan complete", {
        mode: isTargeted ? "targeted" : "catch-all+payment-request",
        discoveredCount: discovered.length
      });
      const notes = [];
      const seen = /* @__PURE__ */ new Set();
      const newDiscoveries = discovered.filter((d) => {
        if (seen.has(d.commitment)) {
          this.logger?.debug("Skipping intra-scan duplicate commitment", {
            commitment: d.commitment
          });
          return false;
        }
        seen.add(d.commitment);
        if (this.noteExists(d.commitment)) {
          this.logger?.debug("Skipping duplicate note", {
            commitment: d.commitment
          });
          return false;
        }
        return true;
      });
      const resolved = await Promise.all(
        newDiscoveries.map(async (d) => {
          const lookup = await lookupCommitmentTimestamp(
            this.poolVaultInteractor,
            d.commitment
          );
          return {
            ...d,
            createdAtTimestamp: lookup.status === "found" ? lookup.timestamp : null,
            // Why it did not resolve: only a confirmed absence may stop holding
            // the cursor (stillHoldingUnresolved).
            timestampLookup: lookup.status,
            resolvedTokenId: await this.poolVaultInteractor.resolveTokenId(
              d.tokenId
            )
          };
        })
      );
      const pendingFulfillments = [];
      const unresolved = [];
      for (const disc of resolved) {
        if (!disc.createdAtTimestamp || disc.resolvedTokenId === null) {
          unresolved.push(disc);
          continue;
        }
        const ownerAddressField = disc.ownerAddress ? disc.ownerAddress : this.addressFieldConverter.toField(this.ownerAddress);
        const noteAddressHash = this.noteComputationService.computeNoteAddressHash(
          ownerAddressField,
          disc.noteSecret
        );
        const note = {
          noteAddressHash,
          commitment: disc.commitment,
          value: disc.value,
          tokenId: disc.resolvedTokenId,
          label: disc.label,
          status: "PENDING" /* PENDING */,
          ownerAddress: disc.ownerAddress ? disc.ownerAddress : this.ownerAddress,
          noteSecret: disc.noteSecret,
          isOwned: true,
          createdAtBlock: disc.createdAtTimestamp,
          spentAtBlock: null,
          txHash: disc.txHash
        };
        this.noteManager.addNote(note);
        notes.push(note);
        if (disc.paymentId) {
          pendingFulfillments.push({
            paymentId: disc.paymentId,
            commitment: disc.commitment,
            noteAddressHash,
            value: disc.value
          });
        }
      }
      if (unresolved.length > 0) {
        this.logger?.warn("Commitments without an on-chain timestamp; retrying next scan", {
          count: unresolved.length,
          commitments: unresolved.map((d) => d.commitment)
        });
      }
      await this.noteManager.flush();
      for (const { paymentId, commitment, noteAddressHash, value } of pendingFulfillments) {
        await this.paymentRequestService.markFulfilled(paymentId, {
          commitment,
          noteAddressHash,
          value
        });
      }
      const deferredStatusBlocks = await this.syncNotesStatus(fromBlockHex, currentBlockHex);
      if (!isTargeted) {
        this.noteManager.setSyncCursor(
          this.earliestUnresolvedBlock(
            [
              ...this.stillHoldingUnresolved(unresolved, currentBlockHex),
              ...deferredStatusBlocks.map((blockNumber) => ({ blockNumber }))
            ],
            currentBlockHex
          )
        );
      }
      await this.noteManager.flush();
      this.logger?.debug("Discovered notes added to NoteManager", {
        addedCount: notes.length,
        cursorAdvanced: contacts.length === 0
      });
      return notes;
    } catch (error) {
      if (error instanceof NoteDiscoveryScanFailed) throw error;
      if (error instanceof StateInvariantViolation) throw error;
      throw new NoteDiscoveryScanFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  /**
   * The unresolved discoveries that may still hold the sync cursor: every one whose lookup
   * could not reach an answer, and the confirmed-absent ones whose block is within
   * {@link UNRESOLVED_TIMESTAMP_HOLD_BLOCKS} of head.
   *
   * A confirmed absence deeper than that is dropped from the hold. Without the bound, a
   * payload naming a commitment that is never in contract storage holds the cursor at its
   * block forever, and no note in any later block is ever discovered. The note itself is
   * not persisted either way; only the cursor is at stake.
   *
   * A lookup that only ever threw is not an absence. Dropping it moved the cursor past a
   * real note whenever the RPC was flaky during a catch-up sync more than 64 blocks deep
   * (2 to 3 minutes on OP or BSC), and that block was never scanned again. It keeps the
   * hold until a lookup answers.
   */
  stillHoldingUnresolved(unresolved, currentBlockHex) {
    const head = BigInt(currentBlockHex);
    const held = [];
    const abandoned = [];
    for (const disc of unresolved) {
      if (disc.timestampLookup !== "absent" || head - BigInt(disc.blockNumber) <= UNRESOLVED_TIMESTAMP_HOLD_BLOCKS) {
        held.push(disc);
      } else {
        abandoned.push(disc);
      }
    }
    if (abandoned.length > 0) {
      this.logger?.warn(
        "Commitments still absent from contract storage well below head; no longer holding the sync cursor for them",
        {
          count: abandoned.length,
          commitments: abandoned.map((d) => d.commitment),
          blocks: abandoned.map((d) => d.blockNumber),
          holdDepth: String(UNRESOLVED_TIMESTAMP_HOLD_BLOCKS)
        }
      );
    }
    return held;
  }
  /** Earliest block among the unresolved discoveries, or `fallback` when none are unresolved. */
  earliestUnresolvedBlock(unresolved, fallback) {
    if (unresolved.length === 0) return fallback;
    return unresolved.reduce(
      (min, d) => BigInt(d.blockNumber) < BigInt(min) ? d.blockNumber : min,
      unresolved[0].blockNumber
    );
  }
  /**
   * @inheritdoc IPoolSessionNoteDiscovery.purgePhantomNotes
   * @throws {NoteDiscoveryScanFailed} If snapshot fetch, tail event scan,
   * on-chain double-check, or note deletion fails.
   */
  async purgePhantomNotes(params) {
    const dryRun = Boolean(params?.dryRun);
    try {
      const localNotes = this.noteManager.getNotes();
      if (localNotes.length === 0) {
        this.logger?.debug("Phantom-note purge: no local notes, skipping");
        return [];
      }
      const onChain = await this.collectOnChainCommitments();
      const purged = [];
      for (const note of localNotes) {
        if (onChain.has(note.commitment)) continue;
        const timestamp = await this.poolVaultInteractor.getCommitmentTimestamp(
          note.commitment
        );
        if (BigInt(timestamp) !== 0n) {
          this.logger?.debug(
            "Skipping candidate confirmed on-chain by getCommitmentTimestamp",
            { commitment: note.commitment }
          );
          continue;
        }
        this.logger?.debug("Purging phantom note", {
          commitment: note.commitment,
          dryRun
        });
        if (!dryRun) this.noteManager.deleteNote(note.commitment);
        purged.push(note.commitment);
      }
      if (!dryRun && purged.length > 0) {
        await this.noteManager.flush();
      }
      this.logger?.debug("Phantom-note purge complete", {
        localNoteCount: localNotes.length,
        purgedCount: purged.length,
        dryRun
      });
      return purged;
    } catch (error) {
      if (error instanceof NoteDiscoveryScanFailed) throw error;
      throw new NoteDiscoveryScanFailed(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  async getNoteEvents(fromBlockNumber, toBlockNumber) {
    const aspResult = await this.getASPNoteEvents(fromBlockNumber, toBlockNumber);
    if (aspResult === null) {
      return this.poolVaultInteractor.getNoteEvents(fromBlockNumber, toBlockNumber);
    }
    const { events: aspEvents, lastSyncedBlock } = aspResult;
    if (BigInt(lastSyncedBlock) >= BigInt(toBlockNumber)) return aspEvents;
    const chainEvents = await this.poolVaultInteractor.getNoteEvents(
      lastSyncedBlock,
      toBlockNumber
    );
    return [...aspEvents, ...chainEvents];
  }
  async getASPNoteEvents(fromBlockNumber, toBlockNumber) {
    try {
      return await this.aspDataProvider.getNoteEvents(fromBlockNumber, toBlockNumber);
    } catch (error) {
      this.logger?.warn("Error getting note events from ASP", { error });
      return null;
    }
  }
  /**
   * Highest block a terminal `EXITED` may be written from this pass.
   *
   * `EXITED` has no reverse edge. A ragequit log read at the head can be reorged
   * out, and when it is, local state has recorded an exit the canonical chain never
   * contains — permanently, and in the direction that hides a note the user still
   * owns. Worse, a provider that kept the orphaned log knows a real
   * commitment/nullifier pair and can replay it, which every match check here would
   * accept, because the pair is genuine. Finality is what closes that, not more
   * matching.
   *
   * Prefers the chain's own `finalized` tag. Where a provider does not serve it,
   * falls back to a confirmation depth rather than refusing outright: refusing
   * would mean those users never record an exit at all and keep counting notes that
   * are gone.
   *
   * The depth fallback applies ONLY where the provider genuinely does not serve the
   * tag. A read that merely failed this time defers every terminal write instead:
   * collapsing the two would let anyone able to induce one timeout choose which rule
   * is in force, and a momentary failure says nothing about the chain. Deferring is
   * cheap because the cursor is held below the skipped block and it is rescanned.
   *
   * @returns The boundary, never above `toBlockNumber`; or `null` for "write nothing
   *   terminal this pass".
   */
  async finalizedStatusHead(toBlockNumber) {
    const to = BigInt(toBlockNumber);
    let result;
    try {
      result = this.rpcInteractor ? await this.rpcInteractor.getFinalizedBlockNumber() : { status: "unsupported" };
    } catch (error) {
      result = {
        status: "unavailable",
        reason: error instanceof Error ? error.message : String(error)
      };
    }
    if (result.status === "finalized") {
      try {
        const head = BigInt(result.blockNumber);
        return head < to ? head : to;
      } catch {
        this.logger?.warn(
          "Finalized block was unreadable; deferring terminal note status to a later sync",
          { toBlock: toBlockNumber }
        );
        return null;
      }
    }
    if (result.status === "unavailable") {
      this.logger?.debug(
        "Finalized block unavailable this pass; deferring terminal note status rather than relaxing the rule",
        { toBlock: toBlockNumber, reason: result.reason }
      );
      return null;
    }
    this.logger?.debug(
      "Provider does not serve a finalized block; using a confirmation depth for terminal note status",
      {
        confirmations: String(RAGEQUIT_FINALITY_FALLBACK_CONFIRMATIONS),
        toBlock: toBlockNumber
      }
    );
    const fallback = to - RAGEQUIT_FINALITY_FALLBACK_CONFIRMATIONS;
    return fallback > 0n ? fallback : null;
  }
  /** Whether a log at `blockNumber` is settled enough to drive a terminal status. */
  isWithinStatusHead(blockNumber, statusHead) {
    if (blockNumber === null || statusHead === null) return false;
    try {
      return BigInt(blockNumber) <= statusHead;
    } catch {
      return false;
    }
  }
  /**
   *  Blocks whose ragequit was withheld by the finality gate. The caller keeps
   *   the sync cursor at or below the earliest of them, so a chain-tail scan reads the
   *   block again once it settles. Without that the gate would be permanent, not a delay.
   */
  async syncNotesStatus(fromBlockNumber, toBlockNumber) {
    const ownedNotes = this.noteManager.getNotes();
    const commitmentToNote = this.buildCommitmentMap(ownedNotes);
    const nullifierToNote = this.buildNullifierMap(ownedNotes);
    const spentNullifiers = /* @__PURE__ */ new Set();
    const statusHead = await this.finalizedStatusHead(toBlockNumber);
    const boundRagequitBlocks = /* @__PURE__ */ new Map();
    const deferredBlocks = [];
    const {
      coveredThroughBlock: snapshotBlockNumber,
      ragequitClaims,
      snapshot: statusSnapshot
    } = await this.syncNotesStatusFromASP(
      fromBlockNumber,
      commitmentToNote,
      nullifierToNote,
      spentNullifiers,
      statusHead
    );
    if (BigInt(snapshotBlockNumber) < BigInt(toBlockNumber)) {
      const context = {
        fromBlock: snapshotBlockNumber,
        toBlock: toBlockNumber,
        snapshotCovered: BigInt(snapshotBlockNumber) > BigInt(fromBlockNumber)
      };
      if (context.snapshotCovered) {
        this.logger?.debug(
          "Note-status sync: chain tail scan past the ASP snapshot",
          context
        );
      } else {
        this.logger?.warn(
          "Note-status sync: ASP snapshot contributed no coverage, scanning the whole requested range from chain",
          context
        );
      }
      await this.syncNotesStatusFromChain(
        snapshotBlockNumber,
        toBlockNumber,
        commitmentToNote,
        nullifierToNote,
        spentNullifiers,
        statusHead,
        deferredBlocks,
        boundRagequitBlocks
      );
    }
    await this.applyConfirmedRagequitClaims(
      ragequitClaims,
      commitmentToNote,
      nullifierToNote,
      statusHead
    );
    await this.settleExitPendingNotes(nullifierToNote, statusHead, boundRagequitBlocks);
    const pendingNotes = this.noteManager.getNotes({ status: "PENDING" /* PENDING */ });
    const activeNotes = this.noteManager.getNotes({ status: "ACTIVE" /* ACTIVE */ });
    const rejectedNotes = this.noteManager.getNotes({ status: "REJECTED" /* REJECTED */ });
    const associationSet = await this.loadAssociationSet();
    if (associationSet === null) return deferredBlocks;
    const promotable = pendingNotes.filter(
      (note) => this.isInAssociationSet(note, associationSet)
    );
    const onChain = promotable.length > 0 ? await this.promotionEvidence(statusSnapshot, snapshotBlockNumber, toBlockNumber) : /* @__PURE__ */ new Set();
    for (const note of promotable) {
      if (!onChain.has(note.commitment)) {
        this.logger?.warn(
          "Vetted note stays PENDING: no on-chain evidence for its commitment",
          { commitment: note.commitment }
        );
        continue;
      }
      this.noteManager.updateNoteStatus(note.commitment, "ACTIVE" /* ACTIVE */);
    }
    for (const note of activeNotes) {
      if (!this.isInAssociationSet(note, associationSet)) {
        this.noteManager.updateNoteStatus(note.commitment, "REJECTED" /* REJECTED */);
      }
    }
    await this.recoverRejectedNotes(rejectedNotes, associationSet, spentNullifiers);
    return deferredBlocks;
  }
  /**
   * Loads the ASP association set (as canonical label-hash `bigint`s) — the single bulk
   * read every note's label status is answered from. Fetched once per sync.
   *
   * This replaces a per-label `GET /labels/{labelHash}/status`, one request per label the
   * wallet holds. The labels a wallet holds are exactly the deposits its notes descend
   * from, so that shape published, from one client and in one burst, the set of deposits
   * behind this wallet's notes — including both ends of a shielded transfer, which relates
   * the sender's deposit to the recipient's note for anyone reading the request stream.
   * The association set is the same information already served in bulk to everyone, so
   * reading it names nothing. The point is what is asked for, not how the request is
   * shaped, so no per-label variant of it is acceptable either.
   *
   * Goes through {@link IASPClient.getAssociationSetLeaves}, NOT the raw
   * `aspDataProvider.getLeaves()`. The client rebuilds the LeanIMT root from the returned
   * leaves and asserts it against the on-chain `latestASPRoot`, so the answer is anchored
   * on data the ASP does not serve.
   *
   * The ASP is trusted infrastructure; the concern here is not malice but FRESHNESS and
   * CONSISTENCY — a snapshot mid-rebuild, a lagging replica, a cache serving a superseded
   * set. Checking the reconstructed root against the chain is what makes membership
   * evidence rather than an unverified assertion.
   *
   * @returns The set of currently-associated label hashes, or `null` when the set can't be
   *   fetched OR fails root verification — callers treat `null` as "nothing is known this
   *   pass" and leave every note's status unchanged rather than strand it.
   */
  async loadAssociationSet() {
    try {
      const leaves = await this.aspClient.getAssociationSetLeaves();
      return new Set(leaves.map((leaf) => BigInt(leaf)));
    } catch (error) {
      this.logger?.warn(
        "ASP association-set leaves unavailable or failed on-chain root verification; deferring note status updates",
        { reason: error instanceof Error ? error.message : String(error) }
      );
      return null;
    }
  }
  /**
   * Whether a note's label is in the association set the ASP builds spend proofs from.
   *
   * Membership is the authoritative statement, not a report about one: a label in the set
   * is spendable and a label outside it is not, and it is the only statement the set makes.
   * That asymmetry is why an ACTIVE note's absence demotes it while a PENDING note's
   * absence does not — see the two call sites.
   */
  isInAssociationSet(note, associationSet) {
    const labelHash = this.noteComputationService.computeLabelHash(note.label);
    return associationSet.has(BigInt(labelHash));
  }
  /**
   * Restores previously-REJECTED notes to ACTIVE when their label is back in the
   * association set, guarded by the on-chain spend set. Membership is reversible,
   * so a transient/incorrect rejection must not permanently strand a spendable
   * note (RC-04 #501). The nullifier-spent check is the double-count guard: a
   * note that was rejected and then spent on-chain is left in its reconciled
   * (SPENT) state, never re-activated.
   *
   * The guard is two-stage. `spentNullifiers` (reconciled from the ASP snapshot plus the
   * chain tail) is the cheap first filter, but it is only as complete as that event feed:
   * a snapshot that lags the chain or is served mid-rebuild can omit a recent spend, and
   * when the snapshot fetch fails the chain scan resumes from the sync cursor rather than
   * from deployment, so spends older than the cursor are invisible to it. Before actually
   * re-activating, therefore, confirm against `PoolVault.spentNullifiers` directly — the
   * authoritative on-chain mapping, which is current by construction and needs no snapshot
   * to be up to date. One read per note that is genuinely recovering — usually none, but a mass
   * revocation makes it many at once, so the reads are issued in bounded batches rather than
   * all together (see {@link NULLIFIER_SPEND_CHECK_CONCURRENCY}).
   */
  async recoverRejectedNotes(rejectedNotes, associationSet, spentNullifiers) {
    const candidates = rejectedNotes.filter((note) => this.isInAssociationSet(note, associationSet)).map((note) => ({
      note,
      nullifier: this.noteComputationService.computeNullifier(
        this.keystoreManager.getPrivateNullifyingKey(),
        note.commitment
      )
    })).filter(({ note, nullifier }) => {
      if (!spentNullifiers.has(nullifier)) return true;
      this.logger?.debug("Skipping recovery of rejected-but-spent note", {
        commitment: note.commitment
      });
      return false;
    });
    if (candidates.length === 0) return;
    const spentOnChain = [];
    for (let i = 0; i < candidates.length; i += NULLIFIER_SPEND_CHECK_CONCURRENCY) {
      const batch = candidates.slice(i, i + NULLIFIER_SPEND_CHECK_CONCURRENCY);
      spentOnChain.push(
        ...await Promise.all(
          batch.map(({ nullifier }) => this.isNullifierSpentOnChain(nullifier))
        )
      );
    }
    candidates.forEach(({ note }, i) => {
      if (spentOnChain[i]) {
        this.logger?.debug(
          "Skipping recovery of rejected note: nullifier is spent on-chain but absent from the reconciled event set",
          { commitment: note.commitment }
        );
        return;
      }
      this.noteManager.updateNoteStatus(note.commitment, "ACTIVE" /* ACTIVE */);
      this.logger?.debug("Recovered rejected note to active after re-approval", {
        commitment: note.commitment
      });
    });
  }
  /**
   * Authoritative spend check: reads `PoolVault.spentNullifiers` for the given nullifier.
   * A non-zero timestamp means the nullifier was consumed on-chain.
   *
   * Fails CLOSED — an RPC error is reported as "spent" so recovery is skipped. Skipping is
   * safe and non-stranding: the note simply stays REJECTED and is retried on the next scan,
   * whereas re-activating a genuinely-spent note double-counts it into the spendable balance
   * and yields a spend that reverts on-chain.
   *
   * Deliberately NOT reused for ragequit corroboration. Two reasons, either one decisive:
   * this policy's "unknown means spent" is safe only where "spent" is the conservative
   * answer, and there it is the destructive one; and the query names the nullifier, which
   * for an unspent note has never appeared on chain. Corroboration is keyed on a block
   * number instead — see {@link applyConfirmedRagequitClaims}.
   */
  async isNullifierSpentOnChain(nullifier) {
    try {
      const timestamp = await this.poolVaultInteractor.getNullifierTimestamp(nullifier);
      return BigInt(timestamp) !== 0n;
    } catch (error) {
      this.logger?.warn(
        "On-chain nullifier spend check failed; deferring rejected-note recovery",
        { reason: error instanceof Error ? error.message : String(error) }
      );
      return true;
    }
  }
  async syncNotesStatusFromChain(fromBlockNumber, toBlockNumber, commitmentToNote, nullifierToNote, spentNullifiers, statusHead, deferredBlocks, boundRagequitBlocks) {
    const transactEvents = await this.poolVaultInteractor.getTransactedEvents(
      fromBlockNumber,
      toBlockNumber
    );
    const ragequitEvents = await this.poolVaultInteractor.getRagequitEvents(
      fromBlockNumber,
      toBlockNumber
    );
    this.processTransactEvents(
      transactEvents,
      nullifierToNote,
      commitmentToNote,
      fromBlockNumber,
      spentNullifiers
    );
    this.processRagequitEvents(
      ragequitEvents,
      nullifierToNote,
      commitmentToNote,
      fromBlockNumber,
      "chain",
      statusHead,
      deferredBlocks,
      boundRagequitBlocks
    );
  }
  /**
   * Applies the ASP snapshot's transact and ragequit events to local note status.
   *
   * @returns `coveredThroughBlock` — the block through which the snapshot can be trusted
   *   to have covered note status; `fromBlockNumber` means it covered nothing and the
   *   caller must scan the whole range from chain. And `ragequitClaims` — the commitments
   *   this snapshot claimed were ragequit, deliberately NOT applied here: an unauthenticated
   *   row is a claim to corroborate, and the caller settles it against the chain.
   */
  async syncNotesStatusFromASP(fromBlockNumber, commitmentToNote, nullifierToNote, spentNullifiers, statusHead) {
    let snapshotEvent;
    try {
      snapshotEvent = await this.aspDataProvider.getEventSnapshot();
    } catch (error) {
      this.logger?.warn(
        "ASP event snapshot unavailable \u2014 note status will be rebuilt from chain logs",
        {
          fromBlock: fromBlockNumber,
          reason: error instanceof Error ? error.message : String(error)
        }
      );
      return { coveredThroughBlock: fromBlockNumber, ragequitClaims: [], snapshot: null };
    }
    this.processTransactEvents(
      snapshotEvent.transacts,
      nullifierToNote,
      commitmentToNote,
      fromBlockNumber,
      spentNullifiers
    );
    const ragequitClaims = this.processRagequitEvents(
      snapshotEvent.ragequits,
      nullifierToNote,
      commitmentToNote,
      fromBlockNumber,
      "asp",
      statusHead,
      // The asp branch returns claims instead of applying them, so it never defers
      // anything here; a snapshot also replays every row next sync, which is its own
      // retry. Only the range-read chain path needs the cursor held back.
      []
    );
    const trusted = this.trustedSnapshotBlock(snapshotEvent, ["transacts", "ragequits"]);
    const covered = trusted === null || BigInt(trusted) < BigInt(fromBlockNumber) ? fromBlockNumber : trusted;
    if (snapshotEvent.drops && BigInt(covered) !== BigInt(snapshotEvent.snapshotBlockNumber)) {
      this.logger?.warn(
        "ASP snapshot had unparseable rows \u2014 note-status coverage narrowed, the rest comes from chain logs",
        {
          drops: snapshotEvent.drops,
          snapshotBlockNumber: snapshotEvent.snapshotBlockNumber,
          coveredThroughBlock: covered
        }
      );
    }
    return { coveredThroughBlock: covered, ragequitClaims, snapshot: snapshotEvent };
  }
  /**
   * Highest block a snapshot can be trusted to cover for the given row arrays.
   *
   * Per-row validation (`parseEventSnapshotTolerant`) keeps a snapshot usable when one
   * row is malformed, but a dropped row is missing state: taking `snapshotBlockNumber`
   * at face value afterwards would let the chain catch-up skip the very range whose row
   * was lost, so a spend or a ragequit could stay invisible to this client indefinitely.
   * Coverage therefore stops one block below the earliest dropped row, which also keeps
   * the resulting rescan to that tail rather than the whole history.
   *
   * This guards *accidental* loss — ASP-side schema drift, a partially-indexed array —
   * and is not a defense against a lying ASP. Snapshot rows are unauthenticated (unlike
   * association-set leaves, which are checked against the on-chain root), so an ASP that
   * wants a spend hidden can simply omit the row and claim full coverage, and the
   * `blockNumber` this bound is read from sits on the malformed row itself. What actually
   * catches a lying ASP is elsewhere: note discovery gap-fills from RPC, the phantom
   * purge re-checks every candidate on-chain, and spending an already-spent note fails at
   * proof or submission time.
   *
   * @returns The trusted ceiling, or `null` when a dropped row's own `blockNumber`
   *   was unusable and no part of the snapshot can be trusted.
   */
  trustedSnapshotBlock(snapshot, arrays) {
    let covered = BigInt(snapshot.snapshotBlockNumber);
    for (const array of arrays) {
      const drops = snapshot.drops?.[array];
      if (!drops) continue;
      if (drops.earliestDroppedBlock === null) return null;
      const ceiling = BigInt(drops.earliestDroppedBlock) - 1n;
      if (ceiling < covered) covered = ceiling;
    }
    return covered < 0n ? null : bigintToHex(covered);
  }
  // `StatusTransact` / `StatusRagequit`, not the chain event types: these run over both
  // chain logs and ASP snapshot rows, and a snapshot row may arrive with no usable
  // `blockNumber` — which the `|| fromBlockNumber` fallbacks below already handle.
  processTransactEvents(events, nullifierToNote, commitmentToNote, fromBlockNumber, spentNullifiers) {
    for (const transact of events) {
      for (const nullifier of transact.nullifierHashes) {
        spentNullifiers.add(nullifier);
      }
      const spentNotes = transact.nullifierHashes.map((nullifier) => nullifierToNote.get(nullifier)).filter((n) => n !== void 0);
      const activeNotes = transact.outputCommitments.map((commitment) => commitmentToNote.get(commitment)).filter((n) => n !== void 0);
      this.markNotesAsSpent(spentNotes, transact.blockNumber || fromBlockNumber);
      this.markNotesAsActive(activeNotes);
    }
  }
  /**
   * Applies ragequit events to local note status.
   *
   * `EXITED` IS TERMINAL AND MUST BE EARNED. It has no outgoing edge in
   * VALID_STATUS_TRANSITIONS, `PoolSessionRagequit.prepareRageQuit` refuses
   * on it, and the lineage totals drop the note's value — so writing it is
   * the one status change this class cannot take back. It must therefore
   * never rest on an unauthenticated claim.
   *
   * Rows reach here from two places with very different standing, and until
   * now this method could not tell them apart:
   *
   *   `chain` — read by `poolVaultInteractor.getRagequitEvents` from the
   *     user's own RPC. A ragequit that a node reports really happened.
   *     Authoritative; applied directly, as before.
   *
   *   `asp`   — a row in the association-set provider's event snapshot,
   *     fetched over HTTP, keyed on a commitment that is PUBLIC on chain,
   *     and checked against nothing. This class already holds every other
   *     provider-driven write to a stricter standard: a note is marked SPENT
   *     only through a nullifier derived from the user's private key, which
   *     the provider cannot compute, and a note is demoted to REJECTED only
   *     after corroboration, reversibly. `EXITED` was the one unchecked
   *     write and the one with no way back — so one row naming a note the
   *     user still holds made the client refuse the exit the protocol
   *     guarantees is always available, permanently and silently, while the
   *     note stayed perfectly spendable on chain.
   *
   * An `asp` row is now a CLAIM, not an instruction: it is returned to the
   * caller and applied only after the chain's own Ragequit event for the
   * claimed block is read back and matched. The whole row travels, not just
   * its commitment — the block number is where corroboration looks, and the
   * matched chain event is what supplies the exit block that gets persisted.
   *
   * @returns the rows an `asp` pass claimed, for the caller to corroborate.
   */
  processRagequitEvents(events, nullifierToNote, commitmentToNote, fromBlockNumber, provenance, statusHead, deferredBlocks, boundElsewhere) {
    const nullifierOf = /* @__PURE__ */ new Map();
    for (const [nullifier, owned] of nullifierToNote)
      nullifierOf.set(owned.commitment, nullifier);
    const unconfirmedClaims = [];
    for (const ragequit of events) {
      const note = commitmentToNote.get(ragequit.commitment);
      if (!note) continue;
      if (note.status === "EXITED" /* EXITED */) continue;
      if (provenance === "asp") {
        unconfirmedClaims.push(ragequit);
        continue;
      }
      const nullifier = nullifierOf.get(note.commitment);
      let bound = false;
      try {
        bound = nullifier !== void 0 && ragequit.nullifierHash !== void 0 && ragequit.nullifierHash !== null && BigInt(nullifier) === BigInt(ragequit.nullifierHash);
      } catch {
        bound = false;
      }
      if (!bound) {
        this.logger?.warn(
          "Chain ragequit event does not bind to this note's nullifier; ignoring the row",
          { commitment: note.commitment, status: note.status }
        );
        continue;
      }
      if (ragequit.blockNumber !== null) {
        boundElsewhere?.set(note.commitment, ragequit.blockNumber);
      }
      if (!this.isWithinStatusHead(ragequit.blockNumber, statusHead)) {
        this.logger?.debug(
          "Chain ragequit event is not yet settled; deferring the terminal status to a later sync",
          { commitment: note.commitment, blockNumber: ragequit.blockNumber }
        );
        if (ragequit.blockNumber !== null) deferredBlocks.push(ragequit.blockNumber);
        continue;
      }
      try {
        this.noteManager.updateNoteStatus(
          note.commitment,
          "EXITED" /* EXITED */,
          ragequit.blockNumber || fromBlockNumber
        );
      } catch (error) {
        if (error instanceof InvalidStatusTransitionError) {
          throw new StateInvariantViolation(
            `ragequit event for commitment in status ${note.status}: ${note.commitment} (ragequit tx ${ragequit.txHash})`
          );
        }
        throw error;
      }
    }
    return unconfirmedClaims;
  }
  /**
   * Resolves notes this client put into `EXIT_PENDING` after its own ragequit was
   * mined, once the block that mined it is settled.
   *
   * `EXIT_PENDING` exists because a receipt is not finality: the transaction was
   * mined, but its block can still be reorged out, and `EXITED` has no way back.
   * That makes this pass the other half of the same guarantee — without it a note
   * would sit provisional forever, unspendable and never confirmed, which is its
   * own way to lose access to funds.
   *
   * Both outcomes are decided by the SAME single-block read the ASP-claim path
   * uses, and only once the block is below the finality boundary:
   *
   *   - the chain still shows this note's ragequit there → `EXITED`, settled.
   *   - it does not → the exit was reorged out, the note is live again, and it
   *     goes back to `ACTIVE`.
   *
   * The second case is the one that needs the finality gate to be sound. Absence
   * is only evidence once the block can no longer change; below the boundary a
   * missing event means nothing, so an unsettled note is simply left alone and
   * reconsidered next sync.
   */
  async settleExitPendingNotes(nullifierToNote, statusHead, boundRagequitBlocks) {
    const pending = this.noteManager.getNotes({ status: "EXIT_PENDING" /* EXIT_PENDING */ });
    if (pending.length === 0) return;
    const nullifierOf = /* @__PURE__ */ new Map();
    for (const [nullifier, note] of nullifierToNote)
      nullifierOf.set(note.commitment, nullifier);
    const byBlock = /* @__PURE__ */ new Map();
    for (const note of pending) {
      if (!this.isWithinStatusHead(note.spentAtBlock, statusHead)) continue;
      const key = BigInt(note.spentAtBlock).toString();
      const bucket = byBlock.get(key);
      if (bucket) bucket.push(note);
      else byBlock.set(key, [note]);
    }
    for (const [, notes] of byBlock) {
      const blockNumber = notes[0].spentAtBlock;
      let chainEvents;
      try {
        chainEvents = await this.poolVaultInteractor.getRagequitEvents(
          blockNumber,
          blockNumber
        );
      } catch (error) {
        this.logger?.debug(
          "Could not read the chain to settle a pending exit; leaving it provisional",
          {
            blockNumber,
            reason: error instanceof Error ? error.message : String(error)
          }
        );
        continue;
      }
      const chainByCommitment = /* @__PURE__ */ new Map();
      for (const event of chainEvents) {
        try {
          if (BigInt(event.blockNumber) !== BigInt(blockNumber)) continue;
        } catch {
          continue;
        }
        chainByCommitment.set(event.commitment, event);
      }
      for (const note of notes) {
        if (note.status !== "EXIT_PENDING" /* EXIT_PENDING */) continue;
        const chainEvent = chainByCommitment.get(note.commitment);
        const nullifier = nullifierOf.get(note.commitment);
        let bound = false;
        if (chainEvent && nullifier) {
          try {
            bound = BigInt(nullifier) === BigInt(chainEvent.nullifierHash);
          } catch {
            bound = false;
          }
        }
        try {
          if (bound && chainEvent) {
            this.noteManager.updateNoteStatus(
              note.commitment,
              "EXITED" /* EXITED */,
              chainEvent.blockNumber
            );
            continue;
          }
          const movedTo = boundRagequitBlocks.get(note.commitment);
          if (movedTo !== void 0) {
            this.logger?.debug(
              "A pending exit moved to another block; leaving it pending until that block settles",
              {
                commitment: note.commitment,
                recordedBlock: blockNumber,
                seenAt: movedTo
              }
            );
            continue;
          }
          this.logger?.warn(
            "A submitted ragequit is absent from its now-final block; restoring the note",
            { commitment: note.commitment, blockNumber }
          );
          this.noteManager.updateNoteStatus(note.commitment, "ACTIVE" /* ACTIVE */);
        } catch (error) {
          if (error instanceof InvalidStatusTransitionError) {
            this.logger?.warn("Could not settle a pending exit; leaving it as is", {
              commitment: note.commitment
            });
            continue;
          }
          throw error;
        }
      }
    }
  }
  /**
   * Confirms ASP ragequit claims against the chain's own Ragequit events,
   * then applies the ones that hold.
   *
   * Three things are deliberate here.
   *
   * **The claim is corroborated by the EVENT, not by the nullifier mapping.**
   * `spentNullifiers` proves only that a nullifier was consumed, and an
   * ordinary transact consumes the same nullifier — so against a snapshot
   * that omits the real Transact row and substitutes a ragequit row, that
   * mapping cheerfully agrees. Reading back the Ragequit event for the
   * claimed block proves the event type itself, which is what the row
   * actually asserted.
   *
   * **Corroboration is keyed on a BLOCK NUMBER, never on a note-derived
   * value.** The obvious check — hash the note to its nullifier and ask
   * `spentNullifiers(n)` — discloses that nullifier to the RPC provider. For
   * a note that was never exited the nullifier has never appeared on chain,
   * so the query publishes a value only the owner could compute, and the ASP
   * chooses when it fires: naming any commitment in a fabricated row would
   * make this client reveal that note's nullifier on demand. A provider that
   * also sees the RPC traffic gets a commitment→nullifier oracle for notes
   * that were never spent. Block numbers carry no such link, and the reads
   * are deduplicated per block, so `getRagequitEvents` is the cheaper query
   * as well as the honest one.
   *
   * **Nothing here throws.** A claim that names a note in a status with no
   * edge to `EXITED` is dropped with a warning rather than raised, because
   * the input is unauthenticated: `SPENT -> EXITED` is the one forbidden
   * transition, spent commitments are just as public as unspent ones, and
   * raising on one aborted the whole discovery pass on every subsequent
   * sync — turning one array element into an indefinite client-wide stall.
   * A corrupt row must cost the row, never the sync.
   *
   * Every inconclusive outcome — a row with no block to look in, an RPC that
   * will not answer, a block whose events do not match — leaves the note
   * exactly as it was. Unchanged means still spendable and still exitable,
   * and the claim is re-examined on the next sync.
   */
  async applyConfirmedRagequitClaims(claims, commitmentToNote, nullifierToNote, statusHead) {
    if (claims.length === 0) return;
    const nullifierOf = /* @__PURE__ */ new Map();
    for (const [nullifier, note] of nullifierToNote)
      nullifierOf.set(note.commitment, nullifier);
    const claimOf = /* @__PURE__ */ new Map();
    for (const claim of claims) {
      const note = commitmentToNote.get(claim.commitment);
      if (!note || note.status === "EXITED" /* EXITED */) continue;
      if (claim.blockNumber === null) {
        this.logger?.warn(
          "ASP claimed a ragequit with no block number; nothing to corroborate it against, note left spendable",
          { commitment: claim.commitment, status: note.status }
        );
        continue;
      }
      const previous = claimOf.get(claim.commitment);
      if (previous === false) continue;
      if (!previous) {
        claimOf.set(claim.commitment, claim);
        continue;
      }
      if (BigInt(previous.blockNumber) !== BigInt(claim.blockNumber)) {
        this.logger?.warn(
          "ASP claimed the same ragequit at two different blocks; neither corroborated, note left spendable",
          { commitment: claim.commitment, status: note.status }
        );
        claimOf.set(claim.commitment, false);
      }
    }
    const byBlock = /* @__PURE__ */ new Map();
    for (const claim of claimOf.values()) {
      if (claim === false) continue;
      const key = BigInt(claim.blockNumber).toString();
      const bucket = byBlock.get(key);
      if (bucket) bucket.push(claim);
      else byBlock.set(key, [claim]);
    }
    for (const [, blockClaims] of byBlock) {
      const blockNumber = blockClaims[0].blockNumber;
      let chainEvents;
      try {
        chainEvents = await this.poolVaultInteractor.getRagequitEvents(
          blockNumber,
          blockNumber
        );
      } catch (error) {
        this.logger?.warn(
          "Could not read the chain's ragequit events for a claimed block; notes left spendable",
          {
            blockNumber,
            commitments: blockClaims.map((c) => c.commitment),
            reason: error instanceof Error ? error.message : String(error)
          }
        );
        continue;
      }
      const chainByCommitment = /* @__PURE__ */ new Map();
      for (const event of chainEvents) {
        try {
          if (BigInt(event.blockNumber) !== BigInt(blockNumber)) continue;
        } catch {
          continue;
        }
        chainByCommitment.set(event.commitment, event);
      }
      for (const claim of blockClaims) {
        const note = commitmentToNote.get(claim.commitment);
        if (!note || note.status === "EXITED" /* EXITED */) continue;
        const chainEvent = chainByCommitment.get(claim.commitment);
        if (!chainEvent) {
          this.logger?.warn(
            "ASP claimed a ragequit the chain does not show at that block; note left spendable",
            { commitment: claim.commitment, blockNumber, status: note.status }
          );
          continue;
        }
        const nullifier = nullifierOf.get(claim.commitment);
        if (!nullifier || BigInt(nullifier) !== BigInt(chainEvent.nullifierHash)) {
          this.logger?.warn(
            "Chain ragequit event does not match this note's nullifier; note left spendable",
            { commitment: claim.commitment, blockNumber, status: note.status }
          );
          continue;
        }
        if (!this.isWithinStatusHead(chainEvent.blockNumber, statusHead)) {
          this.logger?.debug(
            "Corroborating ragequit event is not yet settled; leaving the note spendable for now",
            { commitment: claim.commitment, blockNumber }
          );
          continue;
        }
        try {
          this.noteManager.updateNoteStatus(
            claim.commitment,
            "EXITED" /* EXITED */,
            // The chain's block, not the sync cursor: the exit happened where
            // the chain says it happened.
            chainEvent.blockNumber
          );
        } catch (error) {
          if (error instanceof InvalidStatusTransitionError) {
            this.logger?.warn(
              "Corroborated ragequit claim does not fit the note's current status; ignoring the row",
              { commitment: claim.commitment, status: note.status }
            );
            continue;
          }
          throw error;
        }
      }
    }
  }
  markNotesAsSpent(notes, spentAtBlock) {
    for (const note of notes) {
      try {
        if (note.status === "PENDING" /* PENDING */)
          this.noteManager.updateNoteStatus(note.commitment, "ACTIVE" /* ACTIVE */);
        this.noteManager.updateNoteStatus(note.commitment, "SPENT" /* SPENT */, spentAtBlock);
      } catch (error) {
        this.logger?.error("Failed to mark note as spent", {
          commitment: note.commitment,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }
  markNotesAsActive(notes) {
    for (const note of notes) {
      try {
        if (note.status !== "PENDING" /* PENDING */) continue;
        this.noteManager.updateNoteStatus(note.commitment, "ACTIVE" /* ACTIVE */);
      } catch (error) {
        this.logger?.error("Failed to mark note as active", {
          commitment: note.commitment,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }
  /**
   * Builds a map from commitment hash to Note for O(1) lookups.
   */
  buildCommitmentMap(notes) {
    const map = /* @__PURE__ */ new Map();
    for (const note of notes) {
      map.set(note.commitment, note);
    }
    return map;
  }
  /**
   * Builds a map from nullifier hash to Note for O(1) lookups.
   * Nullifier = Poseidon(privateNullifyingKey, commitment).
   */
  buildNullifierMap(notes) {
    const map = /* @__PURE__ */ new Map();
    for (const note of notes) {
      const nullifier = this.noteComputationService.computeNullifier(
        this.keystoreManager.getPrivateNullifyingKey(),
        note.commitment
      );
      map.set(nullifier, note);
    }
    return map;
  }
  /**
   * Commitments this sync can show were inserted on chain, for the promotion decision:
   * the snapshot the status sync already fetched, plus the tail between it and the block
   * the sync ran to. Deliberately NOT {@link collectOnChainCommitments}, which falls back
   * to a full-history log scan: that fallback exists so the purge can DELETE safely, and
   * paying it on every sync that has an approved pending note would hammer a public RPC.
   * A tail that fails keeps the snapshot's evidence, so only notes newer than the
   * snapshot wait for the next sync.
   *
   * The evidence is as trustworthy as the ASP that serves the snapshot, which is the same
   * party that already decides label approval. It raises promotion from "anyone who knows
   * an approved label" to "the ASP or the chain says this commitment exists". Verifying
   * against the on-chain state tree would close that too and is a separate change.
   */
  async promotionEvidence(snapshot, snapshotBlockNumber, toBlockNumber) {
    const onChain = /* @__PURE__ */ new Set();
    if (!snapshot) {
      try {
        return await this.collectOnChainCommitments();
      } catch (error) {
        this.logger?.warn(
          "Promotion evidence: no snapshot and the chain could not be read, approved notes stay PENDING",
          { error: error instanceof Error ? error.message : String(error) }
        );
        return onChain;
      }
    }
    this.addOutputCommitmentsToSet(onChain, snapshot.deposits, snapshot.transacts);
    if (BigInt(snapshotBlockNumber) >= BigInt(toBlockNumber)) return onChain;
    const tailFrom = `0x${(BigInt(snapshotBlockNumber) + 1n).toString(16)}`;
    try {
      const [deposits, transacts] = await Promise.all([
        this.poolVaultInteractor.getDepositedEvents(tailFrom, toBlockNumber),
        this.poolVaultInteractor.getTransactedEvents(tailFrom, toBlockNumber)
      ]);
      this.addOutputCommitmentsToSet(onChain, deposits, transacts);
    } catch (error) {
      this.logger?.warn(
        "Promotion evidence: chain tail unavailable, notes newer than the snapshot stay PENDING",
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
    return onChain;
  }
  /**
   * Builds the set of every commitment ever inserted into the on-chain
   * state tree, drawn from the ASP `EventSnapshot` plus a chain-tail
   * catch-up. If the ASP snapshot fails, falls back to scanning Deposited
   * and Transacted logs across the full history so the purge can still
   * complete safely (a missing commitment must mean phantom, never
   * "snapshot unavailable").
   */
  async collectOnChainCommitments() {
    const onChain = /* @__PURE__ */ new Set();
    let snapshotBlock = null;
    try {
      const snapshot = await this.aspDataProvider.getEventSnapshot();
      this.addOutputCommitmentsToSet(onChain, snapshot.deposits, snapshot.transacts);
      snapshotBlock = this.trustedSnapshotBlock(snapshot, ["deposits", "transacts"]);
      if (snapshot.drops && (snapshotBlock === null || BigInt(snapshotBlock) !== BigInt(snapshot.snapshotBlockNumber))) {
        this.logger?.warn(
          "Phantom-note purge: ASP snapshot had unparseable rows, widening the chain scan",
          { drops: snapshot.drops, trustedThroughBlock: snapshotBlock }
        );
      }
    } catch (error) {
      this.logger?.warn(
        "Phantom-note purge: ASP snapshot unavailable, falling back to full chain scan",
        { error: error instanceof Error ? error.message : String(error) }
      );
    }
    const currentBlock = await this.poolVaultInteractor.getCurrentCursor();
    const tailFrom = this.computeTailFromBlock(snapshotBlock, currentBlock);
    if (tailFrom !== null) {
      const [deposits, transacts] = await Promise.all([
        this.poolVaultInteractor.getDepositedEvents(tailFrom, currentBlock),
        this.poolVaultInteractor.getTransactedEvents(tailFrom, currentBlock)
      ]);
      this.addOutputCommitmentsToSet(onChain, deposits, transacts);
    }
    return onChain;
  }
  /**
   * Folds the output-commitment pulls from a Deposited-event stream and a
   * Transacted-event stream into a Set. Source order is irrelevant (Set
   * semantics dedupe). Used by `collectOnChainCommitments` for both the ASP
   * snapshot and the chain-tail catch-up.
   */
  addOutputCommitmentsToSet(onChain, deposits, transacts) {
    for (const dep of deposits) onChain.add(dep.outputCommitment);
    for (const tx of transacts) {
      for (const c of tx.outputCommitments) onChain.add(c);
    }
  }
  /**
   * Resolves the tail-scan start block for `collectOnChainCommitments`.
   *
   * - Snapshot unavailable → full-history scan from block 0.
   * - Snapshot ahead of or at chain head → no tail scan needed.
   * - Snapshot behind chain head → resume from snapshot+1.
   *
   * @returns `null` when no tail scan is required.
   */
  computeTailFromBlock(snapshotBlock, currentBlock) {
    if (snapshotBlock === null) {
      return "0x0";
    }
    if (BigInt(snapshotBlock) >= BigInt(currentBlock)) {
      return null;
    }
    return `0x${(BigInt(snapshotBlock) + 1n).toString(16)}`;
  }
  noteExists(commitmentHash) {
    try {
      this.noteManager.getNote(commitmentHash);
      return true;
    } catch (error) {
      if (error instanceof NoteNotFoundError) return false;
      throw error;
    }
  }
};
var prettyTransport = {
  target: "pino-pretty",
  options: {
    colorize: true,
    translateTime: "SYS:yyyy-mm-dd HH:MM:ss.l",
    ignore: "pid,hostname,service",
    messageFormat: "{if service}[{service}] {end}{msg}"
  }
};
var PinoLogger = class _PinoLogger {
  pino;
  constructor(instance) {
    this.pino = instance;
  }
  static create(options) {
    return new _PinoLogger(
      pino__default.default({
        level: "silent",
        transport: prettyTransport,
        ...options
      })
    );
  }
  child(service) {
    return new _PinoLogger(this.pino.child({ service }));
  }
  get level() {
    return this.pino.level;
  }
  set level(l) {
    this.pino.level = l;
  }
  debug(msg, obj) {
    if (obj) this.pino.debug(obj, msg);
    else this.pino.debug(msg);
  }
  info(msg, obj) {
    if (obj) this.pino.info(obj, msg);
    else this.pino.info(msg);
  }
  warn(msg, obj) {
    if (obj) this.pino.warn(obj, msg);
    else this.pino.warn(msg);
  }
  error(msg, obj) {
    if (obj) this.pino.error(obj, msg);
    else this.pino.error(msg);
  }
  fatal(msg, obj) {
    if (obj) this.pino.fatal(obj, msg);
    else this.pino.fatal(msg);
  }
};

// src/utils/BigInt.ts
var bigintToHex = (value) => {
  return `0x${value.toString(16).padStart(64, "0")}`;
};

// src/utils/sleep.ts
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// src/utils/groupByLabel.ts
function groupByLabel(items) {
  const groups = /* @__PURE__ */ new Map();
  for (const item of items) {
    const bucket = groups.get(item.label);
    if (bucket) {
      bucket.push(item);
    } else {
      groups.set(item.label, [item]);
    }
  }
  return groups;
}

// src/utils/NoteDataCodec.ts
var EPHEMERAL_PUBKEY_BYTES = 32;
var EPHEMERAL_PUBKEY_HEX_CHARS = EPHEMERAL_PUBKEY_BYTES * 2;
function decodeNoteData(dataHex) {
  const hex = dataHex.slice(2);
  if (hex.length <= EPHEMERAL_PUBKEY_HEX_CHARS) {
    throw new Error(
      `Note data too short: expected more than ${EPHEMERAL_PUBKEY_BYTES} bytes, got ${hex.length / 2}`
    );
  }
  const ephemeralPubKey = `0x${hex.slice(0, EPHEMERAL_PUBKEY_HEX_CHARS)}`;
  const encryptedPayload = `0x${hex.slice(EPHEMERAL_PUBKEY_HEX_CHARS)}`;
  return { ephemeralPubKey, encryptedPayload };
}
function encodeNoteData(ephemeralPubKey, encryptedPayload) {
  return `0x${ephemeralPubKey.slice(2)}${encryptedPayload.slice(2)}`;
}

// src/constant/KeyDerivation.ts
var PROTOCOL_SALT = "PP_V2";
var IDENTITY_DOMAIN = "IDENTITY";
var VIEWING_DOMAIN = "VIEWING";
var NULLIFYING_INFO = "NULLIFYING";
var AUTH0_REVOCABLE_PREFIX = "AUTH0:REVOCABLE";
var VIEWING_KEY_INFO = "VIEWING_KEY";
var BN254_SCALAR_MODULUS = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
var APP_IDENTIFIER = "TODO-privacy-pools-v2";
var ROOT_DERIVATION_INFO = "Standardized-Secret-Derivation-v1-Root";
var APP_DERIVATION_INFO = "Standardized-Secret-Derivation-v1-App";
var PAYMENT_REQUEST_KEY_INFO = "payment-request-key/";
var STELLAR_ROOT_SALT = "PPV2_STELLAR";
var STELLAR_ROOT_INFO = "ROOT";
var STELLAR_KEY_DERIVATION_DATA_KEY = "pp:keyderiv:v1";
var STELLAR_KEY_DERIVATION_SEQUENCE = "0";

// src/errors/CryptoService.ts
var CryptoServiceBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "CryptoServiceBaseError";
  }
};
var InvalidSecret = class extends CryptoServiceBaseError {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(`Invalid secret: ${reason}`);
    this.name = "InvalidSecret";
  }
};
var InvalidCipherText = class extends CryptoServiceBaseError {
  /** @param reason - Short description (e.g. "too short (missing nonce or tag)"). */
  constructor(reason) {
    super(`Invalid ciphertext: ${reason}`);
    this.name = "InvalidCipherText";
  }
};
var InvalidPrivateKey = class extends CryptoServiceBaseError {
  /** @param reason - Short description (e.g. "value out of valid range"). */
  constructor(reason) {
    super(`Invalid private key: ${reason}`);
    this.name = "InvalidPrivateKey";
  }
};
var InvalidPublicKey = class extends CryptoServiceBaseError {
  /** @param reason - Short description (e.g. "point not on curve"). */
  constructor(reason) {
    super(`Invalid public key: ${reason}`);
    this.name = "InvalidPublicKey";
  }
};
var ECDHComputationError = class extends CryptoServiceBaseError {
  /** @param reason - Short description (e.g. "result is point at infinity"). */
  constructor(reason) {
    super(`ECDH computation failed: ${reason}`);
    this.name = "ECDHComputationError";
  }
};

// src/utils/KeyDerivationHelpers.ts
function bytesToBigIntBE(bytes) {
  let result = 0n;
  for (const byte of bytes) {
    result = result << 8n | BigInt(byte);
  }
  return result;
}
function u64beCounter(n) {
  const bytes = new Uint8Array(8);
  let val = n;
  for (let i = 7; i >= 0; i--) {
    bytes[i] = Number(val & 0xffn);
    val >>= 8n;
  }
  return bytes;
}
function reduceToBN254Scalar(bytes) {
  const reduced = bytesToBigIntBE(bytes) % BN254_SCALAR_MODULUS;
  return bigintToHex(reduced);
}
function clampToCurve25519(bytes) {
  if (bytes.length !== 32) {
    throw new CryptoServiceBaseError(`clampToCurve25519 expects 32 bytes, got ${bytes.length}`);
  }
  const clamped = new Uint8Array(bytes);
  clamped[0] &= 248;
  clamped[31] &= 127;
  clamped[31] |= 64;
  const result = bigintToHex(bytesToBigIntBE(clamped));
  clamped.fill(0);
  return result;
}

// src/utils/ASPUtils.ts
var encodeASPCipherText = (payload, keys, dependencies) => {
  const { aspPublicKey } = keys;
  const { cryptoService } = dependencies;
  const textEncoder = new TextEncoder();
  dependencies.logger?.info("Encoding ASP ciphertext");
  dependencies.logger?.debug("ASPCipherText payload and keys", {
    noteAddresHash: payload.noteAddressHash,
    tokenId: payload.tokenId,
    value: payload.value,
    aspPublicKey
  });
  const ephemeralKey = cryptoService.generateEphemeralKeyPair();
  const sharedSecret = cryptoService.ecdh(ephemeralKey.privateKey, aspPublicKey);
  const plaintext = textEncoder.encode(JSON.stringify(payload));
  const encrypted = cryptoService.encrypt(plaintext, sharedSecret);
  return "0x" + ephemeralKey.publicKey.slice(2) + encrypted.slice(2);
};
var decodeASPCipherText = (aspCipherText, keys, dependencies) => {
  const { aspPrivateKey } = keys;
  const { cryptoService } = dependencies;
  const textEncoder = new TextDecoder();
  dependencies.logger?.info("Decoding ASP ciphertext");
  const ciphertextHex = aspCipherText.slice(2);
  const senderPubKey = "0x" + ciphertextHex.slice(0, 64);
  const encrypted = "0x" + ciphertextHex.slice(64);
  dependencies.logger?.debug(`Sender viewing pubkey: ${senderPubKey}`);
  const sharedSecret = cryptoService.ecdh(aspPrivateKey, senderPubKey);
  const decryptedBytes = cryptoService.decrypt(encrypted, sharedSecret);
  const jsonString = textEncoder.decode(decryptedBytes);
  try {
    const result = ASPCipherTextPayloadSchema.safeParse(JSON.parse(jsonString));
    if (!result.success) {
      throw new InvalidASPCipherText(result.error.issues[0].message);
    }
    return result.data;
  } catch (error) {
    if (error instanceof InvalidASPCipherText) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new InvalidASPCipherText(`Failed to parse JSON: ${message}`);
  }
};
function encodeHexListRlp(items) {
  const encoded = rlp.RLP.encode(
    items.map((item) => {
      const stripped = item.slice(2);
      return utils_js.hexToBytes(stripped.length % 2 === 0 ? stripped : `0${stripped}`);
    })
  );
  return `0x${utils_js.bytesToHex(encoded)}`;
}
function decodeHexListRlp(data) {
  const decoded = rlp.RLP.decode(utils_js.hexToBytes(data.slice(2)));
  if (!Array.isArray(decoded)) {
    throw new Error("expected an RLP list, got a single byte-string");
  }
  return decoded.map((item) => `0x${utils_js.bytesToHex(item)}`);
}

// src/utils/CommitmentTimestamp.ts
var DEFAULT_MAX_ATTEMPTS = 3;
var DEFAULT_BACKOFF_MS = 200;
var MAX_BACKOFF_MULTIPLIER = 4;
async function lookupCommitmentTimestamp(poolVaultInteractor, commitment, opts = {}) {
  const maxAttempts = opts.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const backoffMs = opts.backoffMs ?? DEFAULT_BACKOFF_MS;
  const logger = opts.logger;
  let answeredZero = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const timestamp = await poolVaultInteractor.getCommitmentTimestamp(commitment);
      if (BigInt(timestamp) !== 0n) return { status: "found", timestamp };
      answeredZero = true;
      logger?.debug("Commitment timestamp returned 0x0; retrying", {
        commitment,
        attempt,
        maxAttempts
      });
    } catch (error) {
      logger?.debug("Commitment timestamp lookup threw; retrying", {
        commitment,
        attempt,
        maxAttempts,
        error: error instanceof Error ? error.message : String(error)
      });
    }
    if (attempt < maxAttempts) {
      const multiplier = Math.min(2 ** (attempt - 1), MAX_BACKOFF_MULTIPLIER);
      await sleep(backoffMs * multiplier);
    }
  }
  logger?.warn("Could not resolve commitment timestamp after retries", {
    commitment,
    maxAttempts,
    outcome: answeredZero ? "absent" : "unknown"
  });
  return answeredZero ? { status: "absent" } : { status: "unknown" };
}
async function resolveCommitmentTimestamp(poolVaultInteractor, commitment, opts = {}) {
  const lookup = await lookupCommitmentTimestamp(poolVaultInteractor, commitment, opts);
  return lookup.status === "found" ? lookup.timestamp : null;
}

// src/utils/RelayerQuotes.ts
async function settleRelayerQuotes(relayers, fetch2, logger) {
  const settled = await Promise.allSettled(relayers.map(fetch2));
  const result = [];
  const failures = [];
  for (const [index, outcome] of settled.entries()) {
    if (outcome.status === "fulfilled") {
      result.push(outcome.value);
    } else {
      const reason = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
      failures.push(`${relayers[index].name}: ${reason}`);
    }
  }
  if (failures.length > 0) {
    logger?.warn("Some relayers failed to quote", { failures });
  }
  if (relayers.length > 0 && result.length === 0) {
    throw new RelayerRequestFailed(
      `All configured relayers failed to quote: ${failures.join("; ")}`
    );
  }
  logger?.debug("Received relayer quotes", { result });
  return result;
}
async function settleWithdrawRelayerQuotes(relayerInteractor, params, logger) {
  const relayers = await relayerInteractor.getRelayers();
  return settleRelayerQuotes(
    relayers,
    async (relayer) => ({
      relayerInfo: relayer,
      quote: await relayerInteractor.getWithdrawalQuote(relayer, params)
    }),
    logger
  );
}
async function settleTransferRelayerQuotes(relayerInteractor, params, logger) {
  const relayers = await relayerInteractor.getRelayers();
  return settleRelayerQuotes(
    relayers,
    async (relayer) => ({
      relayerInfo: relayer,
      quote: await relayerInteractor.getTransferQuote(relayer, params)
    }),
    logger
  );
}
function assertFeeCommitmentLive(expirationMs) {
  const nowMs = Date.now();
  if (expirationMs <= nowMs) {
    throw new FeeCommitmentExpired(
      `Fee commitment expired at ${expirationMs}, current time ${nowMs}`
    );
  }
}

// src/utils/RelayedReceipt.ts
async function relayAndAwaitReceipt(deps, spentNullifiers, relay) {
  const { rpcInteractor, relayedTxConfirmer } = deps;
  if (!relayedTxConfirmer) {
    return rpcInteractor.waitForTransactionReceipt(await relay());
  }
  const fromCursor = await relayedTxConfirmer.markSubmission();
  const txHash = await relay();
  return relayedTxConfirmer.confirmRelayedTransaction({ txHash, spentNullifiers, fromCursor });
}

// src/utils/RelayerCaps.ts
function relayerCapsFromDetails(details) {
  return {
    maxSwapValueWei: details.maxSwapValueWei !== void 0 ? BigInt(details.maxSwapValueWei) : void 0
  };
}
function equals(aa, bb) {
  if (aa === bb) {
    return true;
  }
  if (aa.byteLength !== bb.byteLength) {
    return false;
  }
  for (let ii = 0; ii < aa.byteLength; ii++) {
    if (aa[ii] !== bb[ii]) {
      return false;
    }
  }
  return true;
}
function coerce(o) {
  if (o instanceof Uint8Array && o.constructor.name === "Uint8Array") {
    return toArrayBufferBackedArray(o);
  }
  if (o instanceof ArrayBuffer) {
    return new Uint8Array(o);
  }
  if (ArrayBuffer.isView(o)) {
    return toArrayBufferBackedArray(new Uint8Array(o.buffer, o.byteOffset, o.byteLength));
  }
  throw new Error("Unknown type, must be binary type");
}
function isByteArrayWithArrayBuffer(b) {
  return b?.buffer instanceof ArrayBuffer;
}
function toArrayBufferBackedArray(b) {
  if (isByteArrayWithArrayBuffer(b)) {
    return b;
  }
  return b.slice();
}

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/vendor/base-x.js
function base(ALPHABET, name) {
  if (ALPHABET.length >= 255) {
    throw new TypeError("Alphabet too long");
  }
  var BASE_MAP = new Uint8Array(256);
  for (var j = 0; j < BASE_MAP.length; j++) {
    BASE_MAP[j] = 255;
  }
  for (var i = 0; i < ALPHABET.length; i++) {
    var x = ALPHABET.charAt(i);
    var xc = x.charCodeAt(0);
    if (BASE_MAP[xc] !== 255) {
      throw new TypeError(x + " is ambiguous");
    }
    BASE_MAP[xc] = i;
  }
  var BASE = ALPHABET.length;
  var LEADER = ALPHABET.charAt(0);
  var FACTOR = Math.log(BASE) / Math.log(256);
  var iFACTOR = Math.log(256) / Math.log(BASE);
  function encode3(source) {
    if (source instanceof Uint8Array)
      ;
    else if (ArrayBuffer.isView(source)) {
      source = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    } else if (Array.isArray(source)) {
      source = Uint8Array.from(source);
    }
    if (!(source instanceof Uint8Array)) {
      throw new TypeError("Expected Uint8Array");
    }
    if (source.length === 0) {
      return "";
    }
    var zeroes = 0;
    var length2 = 0;
    var pbegin = 0;
    var pend = source.length;
    while (pbegin !== pend && source[pbegin] === 0) {
      pbegin++;
      zeroes++;
    }
    var size = (pend - pbegin) * iFACTOR + 1 >>> 0;
    var b58 = new Uint8Array(size);
    while (pbegin !== pend) {
      var carry = source[pbegin];
      var i2 = 0;
      for (var it1 = size - 1; (carry !== 0 || i2 < length2) && it1 !== -1; it1--, i2++) {
        carry += 256 * b58[it1] >>> 0;
        b58[it1] = carry % BASE >>> 0;
        carry = carry / BASE >>> 0;
      }
      if (carry !== 0) {
        throw new Error("Non-zero carry");
      }
      length2 = i2;
      pbegin++;
    }
    var it2 = size - length2;
    while (it2 !== size && b58[it2] === 0) {
      it2++;
    }
    var str = LEADER.repeat(zeroes);
    for (; it2 < size; ++it2) {
      str += ALPHABET.charAt(b58[it2]);
    }
    return str;
  }
  function decodeUnsafe(source) {
    if (typeof source !== "string") {
      throw new TypeError("Expected String");
    }
    if (source.length === 0) {
      return new Uint8Array();
    }
    var psz = 0;
    if (source[psz] === " ") {
      return;
    }
    var zeroes = 0;
    var length2 = 0;
    while (source[psz] === LEADER) {
      zeroes++;
      psz++;
    }
    var size = (source.length - psz) * FACTOR + 1 >>> 0;
    var b256 = new Uint8Array(size);
    while (source[psz]) {
      var carry = BASE_MAP[source.charCodeAt(psz)];
      if (carry === 255) {
        return;
      }
      var i2 = 0;
      for (var it3 = size - 1; (carry !== 0 || i2 < length2) && it3 !== -1; it3--, i2++) {
        carry += BASE * b256[it3] >>> 0;
        b256[it3] = carry % 256 >>> 0;
        carry = carry / 256 >>> 0;
      }
      if (carry !== 0) {
        throw new Error("Non-zero carry");
      }
      length2 = i2;
      psz++;
    }
    if (source[psz] === " ") {
      return;
    }
    var it4 = size - length2;
    while (it4 !== size && b256[it4] === 0) {
      it4++;
    }
    var vch = new Uint8Array(zeroes + (size - it4));
    var j2 = zeroes;
    while (it4 !== size) {
      vch[j2++] = b256[it4++];
    }
    return vch;
  }
  function decode5(string) {
    var buffer = decodeUnsafe(string);
    if (buffer) {
      return buffer;
    }
    throw new Error(`Non-${name} character`);
  }
  return {
    encode: encode3,
    decodeUnsafe,
    decode: decode5
  };
}
var src = base;
var _brrp__multiformats_scope_baseX = src;
var base_x_default = _brrp__multiformats_scope_baseX;

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/bases/base.js
var Encoder = class {
  name;
  prefix;
  baseEncode;
  constructor(name, prefix, baseEncode) {
    this.name = name;
    this.prefix = prefix;
    this.baseEncode = baseEncode;
  }
  encode(bytes) {
    if (bytes instanceof Uint8Array) {
      return `${this.prefix}${this.baseEncode(bytes)}`;
    } else {
      throw Error("Unknown type, must be binary type");
    }
  }
};
var Decoder = class {
  name;
  prefix;
  baseDecode;
  prefixCodePoint;
  constructor(name, prefix, baseDecode) {
    this.name = name;
    this.prefix = prefix;
    const prefixCodePoint = prefix.codePointAt(0);
    if (prefixCodePoint === void 0) {
      throw new Error("Invalid prefix character");
    }
    this.prefixCodePoint = prefixCodePoint;
    this.baseDecode = baseDecode;
  }
  decode(text) {
    if (typeof text === "string") {
      if (text.codePointAt(0) !== this.prefixCodePoint) {
        throw Error(`Unable to decode multibase string ${JSON.stringify(text)}, ${this.name} decoder only supports inputs prefixed with ${this.prefix}`);
      }
      return this.baseDecode(text.slice(this.prefix.length));
    } else {
      throw Error("Can only multibase decode strings");
    }
  }
  or(decoder) {
    return or(this, decoder);
  }
};
var ComposedDecoder = class {
  decoders;
  constructor(decoders) {
    this.decoders = decoders;
  }
  or(decoder) {
    return or(this, decoder);
  }
  decode(input) {
    const prefix = input[0];
    const decoder = this.decoders[prefix];
    if (decoder != null) {
      return decoder.decode(input);
    } else {
      throw RangeError(`Unable to decode multibase string ${JSON.stringify(input)}, only inputs prefixed with ${Object.keys(this.decoders)} are supported`);
    }
  }
};
function or(left, right) {
  return new ComposedDecoder({
    ...left.decoders ?? { [left.prefix]: left },
    ...right.decoders ?? { [right.prefix]: right }
  });
}
var Codec = class {
  name;
  prefix;
  baseEncode;
  baseDecode;
  encoder;
  decoder;
  constructor(name, prefix, baseEncode, baseDecode) {
    this.name = name;
    this.prefix = prefix;
    this.baseEncode = baseEncode;
    this.baseDecode = baseDecode;
    this.encoder = new Encoder(name, prefix, baseEncode);
    this.decoder = new Decoder(name, prefix, baseDecode);
  }
  encode(input) {
    return this.encoder.encode(input);
  }
  decode(input) {
    return this.decoder.decode(input);
  }
};
function from({ name, prefix, encode: encode3, decode: decode5 }) {
  return new Codec(name, prefix, encode3, decode5);
}
function baseX({ name, prefix, alphabet }) {
  const { encode: encode3, decode: decode5 } = base_x_default(alphabet, name);
  return from({
    prefix,
    name,
    encode: encode3,
    decode: (text) => coerce(decode5(text))
  });
}
function decode(string, alphabetIdx, bitsPerChar, name) {
  let end = string.length;
  while (string[end - 1] === "=") {
    --end;
  }
  const out = new Uint8Array(end * bitsPerChar / 8 | 0);
  let bits = 0;
  let buffer = 0;
  let written = 0;
  for (let i = 0; i < end; ++i) {
    const value = alphabetIdx[string[i]];
    if (value === void 0) {
      throw new SyntaxError(`Non-${name} character`);
    }
    buffer = buffer << bitsPerChar | value;
    bits += bitsPerChar;
    if (bits >= 8) {
      bits -= 8;
      out[written++] = 255 & buffer >> bits;
    }
  }
  if (bits >= bitsPerChar || (255 & buffer << 8 - bits) !== 0) {
    throw new SyntaxError("Unexpected end of data");
  }
  return out;
}
function encode(data, alphabet, bitsPerChar) {
  const pad = alphabet[alphabet.length - 1] === "=";
  const mask = (1 << bitsPerChar) - 1;
  let out = "";
  let bits = 0;
  let buffer = 0;
  for (let i = 0; i < data.length; ++i) {
    buffer = buffer << 8 | data[i];
    bits += 8;
    while (bits > bitsPerChar) {
      bits -= bitsPerChar;
      out += alphabet[mask & buffer >> bits];
    }
  }
  if (bits !== 0) {
    out += alphabet[mask & buffer << bitsPerChar - bits];
  }
  if (pad) {
    while ((out.length * bitsPerChar & 7) !== 0) {
      out += "=";
    }
  }
  return out;
}
function createAlphabetIdx(alphabet) {
  const alphabetIdx = {};
  for (let i = 0; i < alphabet.length; ++i) {
    alphabetIdx[alphabet[i]] = i;
  }
  return alphabetIdx;
}
function rfc4648({ name, prefix, bitsPerChar, alphabet }) {
  const alphabetIdx = createAlphabetIdx(alphabet);
  return from({
    prefix,
    name,
    encode(input) {
      return encode(input, alphabet, bitsPerChar);
    },
    decode(input) {
      return decode(input, alphabetIdx, bitsPerChar, name);
    }
  });
}

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/bases/base32.js
var base32 = rfc4648({
  prefix: "b",
  name: "base32",
  alphabet: "abcdefghijklmnopqrstuvwxyz234567",
  bitsPerChar: 5
});
rfc4648({
  prefix: "B",
  name: "base32upper",
  alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
  bitsPerChar: 5
});
rfc4648({
  prefix: "c",
  name: "base32pad",
  alphabet: "abcdefghijklmnopqrstuvwxyz234567=",
  bitsPerChar: 5
});
rfc4648({
  prefix: "C",
  name: "base32padupper",
  alphabet: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567=",
  bitsPerChar: 5
});
rfc4648({
  prefix: "v",
  name: "base32hex",
  alphabet: "0123456789abcdefghijklmnopqrstuv",
  bitsPerChar: 5
});
rfc4648({
  prefix: "V",
  name: "base32hexupper",
  alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUV",
  bitsPerChar: 5
});
rfc4648({
  prefix: "t",
  name: "base32hexpad",
  alphabet: "0123456789abcdefghijklmnopqrstuv=",
  bitsPerChar: 5
});
rfc4648({
  prefix: "T",
  name: "base32hexpadupper",
  alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUV=",
  bitsPerChar: 5
});
rfc4648({
  prefix: "h",
  name: "base32z",
  alphabet: "ybndrfg8ejkmcpqxot1uwisza345h769",
  bitsPerChar: 5
});

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/bases/base36.js
var base36 = baseX({
  prefix: "k",
  name: "base36",
  alphabet: "0123456789abcdefghijklmnopqrstuvwxyz"
});
baseX({
  prefix: "K",
  name: "base36upper",
  alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
});

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/bases/base58.js
var base58btc = baseX({
  name: "base58btc",
  prefix: "z",
  alphabet: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
});
baseX({
  name: "base58flickr",
  prefix: "Z",
  alphabet: "123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ"
});

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/vendor/varint.js
var encode_1 = encode2;
var MSB = 128;
var MSBALL = -128;
var INT = Math.pow(2, 31);
function encode2(num, out, offset) {
  out = out || [];
  offset = offset || 0;
  var oldOffset = offset;
  while (num >= INT) {
    out[offset++] = num & 255 | MSB;
    num /= 128;
  }
  while (num & MSBALL) {
    out[offset++] = num & 255 | MSB;
    num >>>= 7;
  }
  out[offset] = num | 0;
  encode2.bytes = offset - oldOffset + 1;
  return out;
}
var decode2 = read;
var MSB$1 = 128;
var REST$1 = 127;
function read(buf, offset) {
  var res = 0, offset = offset || 0, shift = 0, counter = offset, b, l = buf.length;
  do {
    if (counter >= l) {
      read.bytes = 0;
      throw new RangeError("Could not decode varint");
    }
    b = buf[counter++];
    res += shift < 28 ? (b & REST$1) << shift : (b & REST$1) * Math.pow(2, shift);
    shift += 7;
  } while (b >= MSB$1);
  read.bytes = counter - offset;
  return res;
}
var N1 = Math.pow(2, 7);
var N2 = Math.pow(2, 14);
var N3 = Math.pow(2, 21);
var N4 = Math.pow(2, 28);
var N5 = Math.pow(2, 35);
var N6 = Math.pow(2, 42);
var N7 = Math.pow(2, 49);
var N8 = Math.pow(2, 56);
var N9 = Math.pow(2, 63);
var length = function(value) {
  return value < N1 ? 1 : value < N2 ? 2 : value < N3 ? 3 : value < N4 ? 4 : value < N5 ? 5 : value < N6 ? 6 : value < N7 ? 7 : value < N8 ? 8 : value < N9 ? 9 : 10;
};
var varint = {
  encode: encode_1,
  decode: decode2,
  encodingLength: length
};
var _brrp_varint = varint;
var varint_default = _brrp_varint;

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/varint.js
function decode3(data, offset = 0) {
  const code = varint_default.decode(data, offset);
  return [code, varint_default.decode.bytes];
}
function encodeTo(int, target, offset = 0) {
  varint_default.encode(int, target, offset);
  return target;
}
function encodingLength(int) {
  return varint_default.encodingLength(int);
}

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/hashes/digest.js
function create(code, digest) {
  const size = digest.byteLength;
  const sizeOffset = encodingLength(code);
  const digestOffset = sizeOffset + encodingLength(size);
  const bytes = new Uint8Array(digestOffset + size);
  encodeTo(code, bytes, 0);
  encodeTo(size, bytes, sizeOffset);
  bytes.set(digest, digestOffset);
  return new Digest(code, size, digest, bytes);
}
function decode4(multihash) {
  const bytes = coerce(multihash);
  const [code, sizeOffset] = decode3(bytes);
  const [size, digestOffset] = decode3(bytes.subarray(sizeOffset));
  const digest = bytes.subarray(sizeOffset + digestOffset);
  if (digest.byteLength !== size) {
    throw new Error("Incorrect length");
  }
  return new Digest(code, size, digest, bytes);
}
function equals2(a, b) {
  if (a === b) {
    return true;
  } else {
    const data = b;
    return a.code === data.code && a.size === data.size && data.bytes instanceof Uint8Array && equals(a.bytes, data.bytes);
  }
}
var Digest = class {
  code;
  size;
  digest;
  bytes;
  /**
   * Creates a multihash digest.
   */
  constructor(code, size, digest, bytes) {
    this.code = code;
    this.size = size;
    this.digest = toArrayBufferBackedArray(digest);
    this.bytes = toArrayBufferBackedArray(bytes);
  }
};

// ../../node_modules/.pnpm/multiformats@14.0.0/node_modules/multiformats/dist/src/cid.js
function format(link, base2) {
  const { bytes, version } = link;
  switch (version) {
    case 0:
      return toStringV0(bytes, baseCache(link), base2 ?? base58btc.encoder);
    default:
      return toStringV1(bytes, baseCache(link), base2 ?? base32.encoder);
  }
}
var cache = /* @__PURE__ */ new WeakMap();
function baseCache(cid) {
  const baseCache2 = cache.get(cid);
  if (baseCache2 == null) {
    const baseCache3 = /* @__PURE__ */ new Map();
    cache.set(cid, baseCache3);
    return baseCache3;
  }
  return baseCache2;
}
var CID = class _CID {
  code;
  version;
  multihash;
  bytes;
  "/";
  /**
   * @param version - Version of the CID
   * @param code - Code of the codec content is encoded in, see https://github.com/multiformats/multicodec/blob/master/table.csv
   * @param multihash - (Multi)hash of the of the content.
   */
  constructor(version, code, multihash, bytes) {
    this.code = code;
    this.version = version;
    this.multihash = multihash;
    this.bytes = toArrayBufferBackedArray(bytes);
    this["/"] = this.bytes;
  }
  /**
   * Signalling `cid.asCID === cid` has been replaced with `cid['/'] === cid.bytes`
   * please either use `CID.asCID(cid)` or switch to new signalling mechanism
   *
   * @deprecated
   */
  get asCID() {
    return this;
  }
  // ArrayBufferView
  get byteOffset() {
    return this.bytes.byteOffset;
  }
  // ArrayBufferView
  get byteLength() {
    return this.bytes.byteLength;
  }
  toV0() {
    switch (this.version) {
      case 0: {
        return this;
      }
      case 1: {
        const { code, multihash } = this;
        if (code !== DAG_PB_CODE) {
          throw new Error("Cannot convert a non dag-pb CID to CIDv0");
        }
        if (multihash.code !== SHA_256_CODE) {
          throw new Error("Cannot convert non sha2-256 multihash CID to CIDv0");
        }
        return _CID.createV0(multihash);
      }
      default: {
        throw Error(`Can not convert CID version ${this.version} to version 0. This is a bug please report`);
      }
    }
  }
  toV1() {
    switch (this.version) {
      case 0: {
        const { code, digest } = this.multihash;
        const multihash = create(code, digest);
        return _CID.createV1(this.code, multihash);
      }
      case 1: {
        return this;
      }
      default: {
        throw Error(`Can not convert CID version ${this.version} to version 1. This is a bug please report`);
      }
    }
  }
  equals(other) {
    return _CID.equals(this, other);
  }
  static equals(self, other) {
    const unknown = other;
    return unknown != null && self.code === unknown.code && self.version === unknown.version && equals2(self.multihash, unknown.multihash);
  }
  toString(base2) {
    return format(this, base2);
  }
  toJSON() {
    return { "/": format(this) };
  }
  link() {
    return this;
  }
  [Symbol.toStringTag] = "CID";
  // Legacy
  [/* @__PURE__ */ Symbol.for("nodejs.util.inspect.custom")]() {
    return `CID(${this.toString()})`;
  }
  /**
   * Takes any input `value` and returns a `CID` instance if it was
   * a `CID` otherwise returns `null`. If `value` is instanceof `CID`
   * it will return value back. If `value` is not instance of this CID
   * class, but is compatible CID it will return new instance of this
   * `CID` class. Otherwise returns null.
   *
   * This allows two different incompatible versions of CID library to
   * co-exist and interop as long as binary interface is compatible.
   */
  static asCID(input) {
    if (input == null) {
      return null;
    }
    const value = input;
    if (value instanceof _CID) {
      return value;
    } else if (value["/"] != null && value["/"] === value.bytes || value.asCID === value) {
      const { version, code, multihash, bytes } = value;
      return new _CID(version, code, multihash, bytes ?? encodeCID(version, code, multihash.bytes));
    } else if (value[cidSymbol] === true) {
      const { version, multihash, code } = value;
      const digest = decode4(multihash);
      return _CID.create(version, code, digest);
    } else {
      return null;
    }
  }
  /**
   * @param version - Version of the CID
   * @param code - Code of the codec content is encoded in, see https://github.com/multiformats/multicodec/blob/master/table.csv
   * @param digest - (Multi)hash of the of the content.
   */
  static create(version, code, digest) {
    if (typeof code !== "number") {
      throw new Error("String codecs are no longer supported");
    }
    if (!(digest.bytes instanceof Uint8Array)) {
      throw new Error("Invalid digest");
    }
    switch (version) {
      case 0: {
        if (code !== DAG_PB_CODE) {
          throw new Error(`Version 0 CID must use dag-pb (code: ${DAG_PB_CODE}) block encoding`);
        } else {
          return new _CID(version, code, digest, digest.bytes);
        }
      }
      case 1: {
        const bytes = encodeCID(version, code, digest.bytes);
        return new _CID(version, code, digest, bytes);
      }
      default: {
        throw new Error("Invalid version");
      }
    }
  }
  /**
   * Simplified version of `create` for CIDv0.
   */
  static createV0(digest) {
    return _CID.create(0, DAG_PB_CODE, digest);
  }
  /**
   * Simplified version of `create` for CIDv1.
   *
   * @param code - Content encoding format code.
   * @param digest - Multihash of the content.
   */
  static createV1(code, digest) {
    return _CID.create(1, code, digest);
  }
  /**
   * Decoded a CID from its binary representation. The byte array must contain
   * only the CID with no additional bytes.
   *
   * An error will be thrown if the bytes provided do not contain a valid
   * binary representation of a CID.
   */
  static decode(bytes) {
    const [cid, remainder] = _CID.decodeFirst(bytes);
    if (remainder.length !== 0) {
      throw new Error("Incorrect length");
    }
    return cid;
  }
  /**
   * Decoded a CID from its binary representation at the beginning of a byte
   * array.
   *
   * Returns an array with the first element containing the CID and the second
   * element containing the remainder of the original byte array. The remainder
   * will be a zero-length byte array if the provided bytes only contained a
   * binary CID representation.
   */
  static decodeFirst(bytes) {
    const specs = _CID.inspectBytes(bytes);
    const prefixSize = specs.size - specs.multihashSize;
    const multihashBytes = coerce(bytes.subarray(prefixSize, prefixSize + specs.multihashSize));
    if (multihashBytes.byteLength !== specs.multihashSize) {
      throw new Error("Incorrect length");
    }
    const digestBytes = multihashBytes.subarray(specs.multihashSize - specs.digestSize);
    const digest = new Digest(specs.multihashCode, specs.digestSize, digestBytes, multihashBytes);
    const cid = specs.version === 0 ? _CID.createV0(digest) : _CID.createV1(specs.codec, digest);
    return [cid, bytes.subarray(specs.size)];
  }
  /**
   * Inspect the initial bytes of a CID to determine its properties.
   *
   * Involves decoding up to 4 varints. Typically this will require only 4 to 6
   * bytes but for larger multicodec code values and larger multihash digest
   * lengths these varints can be quite large. It is recommended that at least
   * 10 bytes be made available in the `initialBytes` argument for a complete
   * inspection.
   */
  static inspectBytes(initialBytes) {
    let offset = 0;
    const next = () => {
      const [i, length2] = decode3(initialBytes.subarray(offset));
      offset += length2;
      return i;
    };
    let version = next();
    let codec = DAG_PB_CODE;
    if (version === 18) {
      version = 0;
      offset = 0;
    } else {
      codec = next();
    }
    if (version !== 0 && version !== 1) {
      throw new RangeError(`Invalid CID version ${version}`);
    }
    const prefixSize = offset;
    const multihashCode = next();
    const digestSize = next();
    const size = offset + digestSize;
    const multihashSize = size - prefixSize;
    return { version, codec, multihashCode, digestSize, multihashSize, size };
  }
  /**
   * Takes cid in a string representation and creates an instance. If `base`
   * decoder is not provided will use a default from the configuration. It will
   * throw an error if encoding of the CID is not compatible with supplied (or
   * a default decoder).
   */
  static parse(source, base2) {
    const [prefix, bytes] = parseCIDtoBytes(source, base2);
    const cid = _CID.decode(bytes);
    if (cid.version === 0 && source[0] !== "Q") {
      throw Error("Version 0 CID string must not include multibase prefix");
    }
    baseCache(cid).set(prefix, source);
    return cid;
  }
};
function parseCIDtoBytes(source, base2) {
  switch (source[0]) {
    // CIDv0 is parsed differently
    case "Q": {
      const decoder = base2 ?? base58btc;
      return [
        base58btc.prefix,
        decoder.decode(`${base58btc.prefix}${source}`)
      ];
    }
    case base58btc.prefix: {
      const decoder = base2 ?? base58btc;
      return [base58btc.prefix, decoder.decode(source)];
    }
    case base32.prefix: {
      const decoder = base2 ?? base32;
      return [base32.prefix, decoder.decode(source)];
    }
    case base36.prefix: {
      const decoder = base2 ?? base36;
      return [base36.prefix, decoder.decode(source)];
    }
    default: {
      if (base2 == null) {
        throw Error("To parse non base32, base36 or base58btc encoded CID multibase decoder must be provided");
      }
      return [source[0], base2.decode(source)];
    }
  }
}
function toStringV0(bytes, cache2, base2) {
  const { prefix } = base2;
  if (prefix !== base58btc.prefix) {
    throw Error(`Cannot string encode V0 in ${base2.name} encoding`);
  }
  const cid = cache2.get(prefix);
  if (cid == null) {
    const cid2 = base2.encode(bytes).slice(1);
    cache2.set(prefix, cid2);
    return cid2;
  } else {
    return cid;
  }
}
function toStringV1(bytes, cache2, base2) {
  const { prefix } = base2;
  const cid = cache2.get(prefix);
  if (cid == null) {
    const cid2 = base2.encode(bytes);
    cache2.set(prefix, cid2);
    return cid2;
  } else {
    return cid;
  }
}
var DAG_PB_CODE = 112;
var SHA_256_CODE = 18;
function encodeCID(version, code, multihash) {
  const codeOffset = encodingLength(version);
  const hashOffset = codeOffset + encodingLength(code);
  const bytes = new Uint8Array(hashOffset + multihash.byteLength);
  encodeTo(version, bytes, 0);
  encodeTo(code, bytes, codeOffset);
  bytes.set(multihash, hashOffset);
  return bytes;
}
var cidSymbol = /* @__PURE__ */ Symbol.for("@ipld/js-cid/CID");

// src/utils/IPFSContent.ts
function parseCID(cidString) {
  try {
    const cid = CID.parse(cidString);
    if (cid.multihash.code !== MULTIHASH_SHA2_256_CODE) {
      throw new InvalidCIDFormat(
        `CID "${cidString}" uses unsupported multihash code 0x${cid.multihash.code.toString(
          16
        )} (only SHA-256 / 0x12 is supported)`
      );
    }
    return { cidString, codec: cid.code, digest: cid.multihash.digest };
  } catch (error) {
    if (error instanceof InvalidCIDFormat) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new InvalidCIDFormat(`Failed to parse CID "${cidString}": ${message}`);
  }
}
function verifyBytesAgainstCID(bytes, cidString) {
  const parsed = parseCID(cidString);
  const actual = sha2_js.sha256(bytes);
  if (!constantTimeEqual(actual, parsed.digest)) {
    throw new CIDDigestMismatch(
      `SHA-256 mismatch for CID "${cidString}": expected ${utils_js.bytesToHex(
        parsed.digest
      )}, got ${utils_js.bytesToHex(actual)}`
    );
  }
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

// src/utils/KeystoreRegistration.ts
async function isKeystoreRegisteredOnChain(keystoreInteractor, ownerAddress) {
  try {
    const nullifyingKeyHash = await keystoreInteractor.getNullifyingKeyHash(ownerAddress);
    return BigInt(nullifyingKeyHash) !== 0n;
  } catch (error) {
    if (error instanceof ContractInteractorBaseError) {
      throw new RegistrationCheckFailed(error.message);
    }
    throw new RegistrationCheckFailed(error instanceof Error ? error.message : String(error));
  }
}
async function assertKeystoreRegistered(keystoreInteractor, ownerAddress) {
  if (!await isKeystoreRegisteredOnChain(keystoreInteractor, ownerAddress)) {
    throw new KeystoreNotRegistered(`${ownerAddress}`);
  }
}
function passphraseToBytes(passphrase) {
  const bytes = typeof passphrase === "string" ? utils_js.utf8ToBytes(passphrase) : Uint8Array.from(passphrase);
  if (bytes.length === 0) {
    throw new InvalidAtRestPassphrase();
  }
  return bytes;
}
async function deriveAtRestKey(passphrase, salt, params) {
  return scrypt_js.scryptAsync(passphrase, salt, {
    N: params.N,
    r: params.r,
    p: params.p,
    dkLen: params.dkLen
  });
}
function aeadEncrypt(key, plaintext, aad) {
  const chacha = utils_js.managedNonce(chacha_js.xchacha20poly1305)(key, aad);
  return "0x" + utils_js.bytesToHex(chacha.encrypt(plaintext));
}
function aeadDecrypt(key, ciphertext, aad) {
  const bytes = utils_js.hexToBytes(ciphertext.slice(2));
  try {
    const chacha = utils_js.managedNonce(chacha_js.xchacha20poly1305)(key, aad);
    return chacha.decrypt(bytes);
  } catch (e) {
    throw new AtRestDecryptionError(e instanceof Error ? e.message : String(e));
  }
}
function atRestRecordAad(marker, version, storageKey) {
  return utils_js.utf8ToBytes(`${marker}|v${version}|${storageKey}`);
}
var AT_REST_ENVELOPE_AAD = utils_js.utf8ToBytes(
  `ppv2-at-rest-envelope|v${ENCRYPTED_STORAGE_VERSION}`
);
async function sealValue(value, passphrase, params = DEFAULT_AT_REST_SCRYPT_PARAMS) {
  const passBytes = passphraseToBytes(passphrase);
  const salt = utils_js.randomBytes(AT_REST_SALT_BYTES);
  const plaintext = utils_js.utf8ToBytes(JSON.stringify(value ?? null));
  const key = await deriveAtRestKey(passBytes, salt, params);
  try {
    return {
      v: ENCRYPTED_STORAGE_VERSION,
      kdf: { name: "scrypt", N: params.N, r: params.r, p: params.p, dkLen: params.dkLen },
      salt: "0x" + utils_js.bytesToHex(salt),
      ciphertext: aeadEncrypt(key, plaintext, AT_REST_ENVELOPE_AAD)
    };
  } finally {
    key.fill(0);
    passBytes.fill(0);
    plaintext.fill(0);
  }
}
async function openSealed(envelope, passphrase) {
  assertSealedEnvelope(envelope);
  const passBytes = passphraseToBytes(passphrase);
  const salt = utils_js.hexToBytes(envelope.salt.slice(2));
  const key = await deriveAtRestKey(passBytes, salt, envelope.kdf);
  try {
    const plaintext = aeadDecrypt(key, envelope.ciphertext, AT_REST_ENVELOPE_AAD);
    try {
      return JSON.parse(new TextDecoder().decode(plaintext));
    } finally {
      plaintext.fill(0);
    }
  } finally {
    key.fill(0);
    passBytes.fill(0);
  }
}
function assertBoundedScryptParams(kdf) {
  const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isPowerOfTwo = (v) => Number.isInteger(v) && v > 0 && (v & v - 1) === 0;
  if (!isPowerOfTwo(kdf.N) || !inRange(kdf.N, 1 << 10, 1 << 20) || !inRange(kdf.r, 1, 32) || !inRange(kdf.p, 1, 16) || kdf.dkLen !== 32) {
    throw new InvalidEncryptedRecord(
      "scrypt KDF parameters are outside the allowed range (possible resource-exhaustion header)"
    );
  }
}
function assertSealedEnvelope(envelope) {
  const e = envelope;
  if (e === null || typeof e !== "object") {
    throw new InvalidEncryptedRecord("sealed envelope is not an object");
  }
  if (typeof e.salt !== "string" || !e.salt.startsWith("0x")) {
    throw new InvalidEncryptedRecord("missing or malformed salt");
  }
  if (typeof e.ciphertext !== "string" || !e.ciphertext.startsWith("0x")) {
    throw new InvalidEncryptedRecord("missing or malformed ciphertext");
  }
  const kdf = e.kdf;
  if (!kdf || typeof kdf.N !== "number" || typeof kdf.r !== "number" || typeof kdf.p !== "number" || typeof kdf.dkLen !== "number") {
    throw new InvalidEncryptedRecord("missing or malformed kdf parameters");
  }
  assertBoundedScryptParams({ N: kdf.N, r: kdf.r, p: kdf.p, dkLen: kdf.dkLen });
}

// src/utils/CalldataContainment.ts
function isHexBytesContained(haystack, needle) {
  const haystackHex = haystack.toLowerCase().slice(2);
  const needleHex = needle.toLowerCase().slice(2);
  return needleHex.length > 0 && haystackHex.includes(needleHex);
}
function assertDepositCalldataEmbedded(transactionData, depositCallData, chainId) {
  if (!isHexBytesContained(transactionData, depositCallData)) {
    throw new LiFiDepositCalldataNotFound(chainId);
  }
}

// src/utils/SwapExecutorScreening.ts
async function assertNoSwapExecutor(adapter, tx) {
  if (await adapter.isSwapExecutor(tx.approvalAddress)) {
    throw new UnexpectedTransactionTarget(
      `approval spender ${String(tx.approvalAddress)} is a swap executor; anyone could spend an allowance granted to it`
    );
  }
  if (adapter.isSwapExecutorCall(tx.transactionData) || await adapter.isSwapExecutor(tx.transactionTo)) {
    throw new UnexpectedTransactionTarget(
      `transaction to ${String(tx.transactionTo)} calls a swap executor, which runs arbitrary calls`
    );
  }
}

// src/utils/SameAssetBridge.ts
function isSameAssetBridgeQuote(quote) {
  const from2 = quote.fromTokenSymbol;
  const to = quote.toTokenSymbol;
  if (typeof from2 !== "string" || typeof to !== "string") return false;
  if (from2.length === 0 || from2.toUpperCase() !== to.toUpperCase()) return false;
  const fromDecimals = quote.fromTokenDecimals;
  const toDecimals = quote.toTokenDecimals;
  if (!Number.isInteger(fromDecimals) || !Number.isInteger(toDecimals)) return false;
  return fromDecimals === toDecimals;
}
function capBridgeOutputToInput(estimatedMinOutput, netSwapAmount, quote) {
  if (!isSameAssetBridgeQuote(quote)) return estimatedMinOutput;
  return estimatedMinOutput > netSwapAmount ? netSwapAmount : estimatedMinOutput;
}

// src/utils/LiFiBudget.ts
var SWAP_DUST_TOLERANCE_BPS = 300n;
function lifiBudgetViolation(lifiFrom, net) {
  if (lifiFrom > net) return "exceedsNet";
  if (net - lifiFrom > net * SWAP_DUST_TOLERANCE_BPS / 10000n) return "dust";
  return void 0;
}
function assertLifiBudget(lifiFromAmount, amount, feeAmount) {
  const netSwapAmount = BigInt(amount) - BigInt(feeAmount);
  const lifiFrom = BigInt(lifiFromAmount);
  const violation = lifiBudgetViolation(lifiFrom, netSwapAmount);
  if (violation === "exceedsNet") {
    throw new InvalidTransactParams(
      `LiFi needs ${lifiFromAmount} input but only ${netSwapAmount} available after fee. Reduce the amount or retry.`,
      // The swap INPUT token, which on a yield-share note is the wrapper's
      // underlying rather than the note's own share token, and never the
      // output token the caller picked.
      {
        code: "lifiInputExceedsNet",
        side: "spent",
        values: { required: lifiFrom, available: netSwapAmount }
      }
    );
  }
  const dust = netSwapAmount - lifiFrom;
  const maxDust = netSwapAmount * SWAP_DUST_TOLERANCE_BPS / 10000n;
  if (violation === "dust") {
    throw new InvalidTransactParams(
      `Swap input dust ${dust} (net ${netSwapAmount} \u2212 LiFi input ${lifiFrom}) exceeds the ${SWAP_DUST_TOLERANCE_BPS} bps tolerance (${maxDust}); the withdrawal amount is over-provisioned for this swap and the excess would be swept to the dust recipient. Reduce the amount or pass an explicit dustRecipient to reclaim it.`,
      // Same input-token denomination as the budget branch above. The bps
      // tolerance is a ratio, so it stays out of `values`.
      {
        code: "swapInputDust",
        side: "spent",
        values: {
          dust,
          net: netSwapAmount,
          swapInput: lifiFrom,
          maxDust
        }
      }
    );
  }
}

// src/utils/CrossChainDestinationGas.ts
var CROSS_CHAIN_DESTINATION_GAS_LIMIT = "2000000";

// src/utils/YieldSwapInput.ts
function yieldWrapperFor(wrappers, tokenId, isSameToken) {
  return wrappers.find((w) => isSameToken(w.shareToken, tokenId));
}
async function assertZapApproved(swapChainAdapter, processorAddress, share, wrapper) {
  const zap = wrapper.zap;
  if (!zap) {
    throw new InvalidTransactParams(
      `Yield deployment for ${String(share)} has no zap configured \u2014 the unwrap-and-swap path needs the wrapper's zap`
    );
  }
  const approved = await swapChainAdapter.isApprovedZap(zap, processorAddress);
  if (!approved) {
    throw new InvalidTransactParams(
      `Zap ${String(zap)} for yield share ${String(share)} is not allowlisted on processor ${String(processorAddress)} \u2014 it cannot swap it. Ask the operator to approve the zap.`
    );
  }
}
async function previewRedeemNet(wrapper, netShares) {
  const underlying = await wrapper.previewRedeem(netShares);
  if (underlying <= 0n) {
    throw new InvalidTransactParams(
      `${netShares} shares of ${String(wrapper.shareToken)} redeem to ${underlying} ${String(wrapper.underlying)} \u2014 withdraw a larger amount`,
      // Only the share figure travels: the message's two numbers are in two
      // different tokens, and `underlying` is non-positive here by the check
      // above, so there is nothing to render on that side anyway.
      {
        code: "yieldRedeemsToNothing",
        side: "spent",
        values: { shares: netShares }
      }
    );
  }
  return underlying;
}

// src/utils/YieldSwapOutput.ts
function yieldSwapDepositTargetFor(targets, share, isSameToken) {
  return targets.find((t) => isSameToken(t.shareToken, share));
}

// src/utils/RecipientKeyResolver.ts
async function resolveRecipientViewingKey(evmAddress, keystoreInteractor, opts) {
  const publicViewingKey = await keystoreInteractor.getViewingKey(evmAddress);
  if (BigInt(publicViewingKey) === 0n) {
    if (!opts.allowOutOfBandFallback) throw opts.onUnregistered(evmAddress);
    return { kind: "outOfBand" };
  }
  return { kind: "discoverable", publicViewingKey };
}

// src/utils/SwapExecutorCall.ts
var EXECUTOR_SWAP_SLIPPAGE_BPS = 50n;
var EXECUTOR_SWAP_MIN_SLIPPAGE_BPS = 10n;
var EXECUTOR_SWAP_OUTPUT_MARGIN_BPS = 10n;
var STABLE_EXECUTOR_SWAP_SLIPPAGE_BPS = 10n;
var STABLE_TOKEN_SYMBOLS = /* @__PURE__ */ new Set([
  "USDC",
  "USDC.E",
  "USDBC",
  "USDT",
  "USDT0",
  "USD\u20AE0",
  "DAI",
  "USDS",
  "FDUSD",
  "PYUSD"
]);
async function composeExecutorSwapThenCall(ctx, swapQuoteProvider, args, refuse) {
  const { swapChainAdapter: adapter, executor } = ctx;
  const callValue = depositCallValue(ctx, args, refuse);
  const slippageBps = executorSwapSlippageBps(args.slippageBps);
  const quoteFor = async (target) => {
    const quoted = await swapQuoteProvider.getSwapQuote({
      fromChainId: ctx.chainId,
      toChainId: ctx.chainId,
      fromToken: args.inputToken,
      toToken: args.outputToken,
      fromAddress: executor.executor,
      toAddress: executor.executor,
      amount: target.toString(),
      amountType: "to",
      slippage: Number(slippageBps) / 1e4
    });
    assertExecutorSwapQuoteRouted(adapter, quoted, {
      fromToken: args.inputToken,
      toToken: args.outputToken,
      chainId: ctx.chainId
    });
    return quoted;
  };
  let quote = await quoteFor(callValue);
  if (BigInt(quote.toAmountMin) < callValue) {
    const floorBps = 10000n - slippageBps - EXECUTOR_SWAP_OUTPUT_MARGIN_BPS;
    quote = await quoteFor((callValue * 10000n + floorBps - 1n) / floorBps);
  }
  if (BigInt(quote.toAmountMin) < callValue) {
    return refuse(`the swap guarantees only ${quote.toAmountMin} of ${callValue}`);
  }
  return encodeComposedExecutorCall(ctx, quote, { ...args, callValue }, refuse);
}
function depositCallValue(ctx, args, refuse) {
  const adapter = ctx.swapChainAdapter;
  if (adapter.isSameToken(args.inputToken, args.outputToken)) {
    return refuse("the input is already the token the deposit needs");
  }
  const nativeOutput = adapter.isSameToken(args.outputToken, ctx.nativeAssetAddress);
  if (nativeOutput ? args.depositValue === 0n : args.depositValue !== 0n) {
    return refuse(
      nativeOutput ? "a native-coin deposit call carries no value" : "an ERC-20 deposit call carries native value"
    );
  }
  const callValue = nativeOutput ? args.depositValue : args.totalDepositCost;
  if (callValue === 0n) {
    return refuse("the deposit consumes nothing");
  }
  return callValue;
}
async function encodeComposedExecutorCall(ctx, quote, args, refuse) {
  const { swapChainAdapter: adapter, executor } = ctx;
  if (!adapter.isAddressEmbeddedInCalldata(quote.transactionData, executor.executor)) {
    return refuse("the swap does not pay the executor");
  }
  await ctx.assertAllowed(quote.transactionTo, "swap transactionTo");
  await ctx.assertAllowed(quote.approvalAddress, "swap approvalAddress");
  const inputAmount = BigInt(quote.fromAmount);
  const nativeInput = adapter.isSameToken(args.inputToken, ctx.nativeAssetAddress);
  const transactionData = adapter.encodeSwapThenCall({
    swapTarget: quote.transactionTo,
    swapApprovalAddress: quote.approvalAddress,
    swapCallData: quote.transactionData,
    inputToken: args.inputToken,
    inputAmount,
    outputToken: args.outputToken,
    callTarget: args.callTarget,
    callData: args.callData,
    callValue: args.callValue,
    receiver: args.receiver
  });
  return {
    transactionData,
    inputAmount,
    callValue: args.callValue,
    msgValue: nativeInput ? inputAmount : 0n,
    quote
  };
}
async function quoteExecutorExactIn(ctx, swapQuoteProvider, args) {
  const quoteAt = async (slippageBps) => {
    const quoted = await swapQuoteProvider.getSwapQuote({
      fromChainId: ctx.chainId,
      toChainId: ctx.chainId,
      fromToken: args.inputToken,
      toToken: args.outputToken,
      fromAddress: ctx.executor.executor,
      toAddress: ctx.executor.executor,
      amount: args.inputAmount.toString(),
      amountType: "from",
      slippage: Number(slippageBps) / 1e4
    });
    assertExecutorSwapQuoteRouted(ctx.swapChainAdapter, quoted, {
      fromToken: args.inputToken,
      toToken: args.outputToken,
      chainId: ctx.chainId
    });
    return quoted;
  };
  if (args.slippageBps !== void 0) {
    const slippageBps = executorSwapSlippageBps(args.slippageBps);
    const quote2 = await quoteAt(slippageBps);
    return { quote: quote2, slippageBps, stable: isStableSwapQuote(quote2) };
  }
  const stableQuote = await quoteAt(STABLE_EXECUTOR_SWAP_SLIPPAGE_BPS);
  if (isStableSwapQuote(stableQuote)) {
    return { quote: stableQuote, slippageBps: STABLE_EXECUTOR_SWAP_SLIPPAGE_BPS, stable: true };
  }
  const quote = await quoteAt(EXECUTOR_SWAP_SLIPPAGE_BPS);
  return { quote, slippageBps: EXECUTOR_SWAP_SLIPPAGE_BPS, stable: false };
}
async function composeExecutorExactInSwapThenCall(ctx, swapQuoteProvider, args, refuse, shortfall) {
  const callValue = depositCallValue(ctx, args, refuse);
  if (args.inputAmount <= 0n) {
    return refuse("the swap input is not positive");
  }
  const exactIn = await quoteExecutorExactIn(ctx, swapQuoteProvider, args);
  const { quote } = exactIn;
  if (BigInt(quote.fromAmount) !== args.inputAmount) {
    return refuse(`the exact-input swap pulls ${quote.fromAmount}, not the ${args.inputAmount} requested`);
  }
  if (BigInt(quote.toAmountMin) < callValue) {
    return shortfall(BigInt(quote.toAmountMin), callValue);
  }
  const composed = await encodeComposedExecutorCall(ctx, quote, { ...args, callValue }, refuse);
  return { ...composed, ...exactIn };
}
async function assertExecutorCallMatches(ctx, tx, expected) {
  const { swapChainAdapter: adapter, addressEqualityComparator: eq, executor } = ctx;
  const fail = (reason) => {
    throw new UnexpectedTransactionTarget(`executor call: ${reason}`);
  };
  if (!eq.equals(tx.transactionTo, executor.executor)) {
    return fail(`target ${String(tx.transactionTo)} is not the executor`);
  }
  if (!eq.equals(tx.approvalAddress, executor.erc20Proxy)) {
    return fail(`approval address ${String(tx.approvalAddress)} is not the executor's ERC20Proxy ${String(executor.erc20Proxy)}`);
  }
  const decoded = adapter.decodeSwapThenCall(tx.transactionData);
  if (!decoded) {
    return fail("calldata is not a swap-then-call with the expected layout");
  }
  if (!eq.equals(decoded.receiver, expected.receiver)) {
    return fail(`receiver ${String(decoded.receiver)} is not ${String(expected.receiver)}`);
  }
  if (!adapter.isSameToken(decoded.inputToken, expected.inputToken) || decoded.inputAmount !== expected.inputAmount) {
    return fail(
      `input ${String(decoded.inputToken)} / ${decoded.inputAmount} is not ${String(expected.inputToken)} / ${expected.inputAmount}`
    );
  }
  if (!adapter.isSameToken(decoded.outputToken, expected.outputToken)) {
    return fail(`output ${String(decoded.outputToken)} is not ${String(expected.outputToken)}`);
  }
  if ("target" in expected.call) {
    if (!eq.equals(decoded.callTarget, expected.call.target) || decoded.callData.toLowerCase() !== expected.call.data.toLowerCase()) {
      return fail(`deposit call to ${String(decoded.callTarget)} is not the validated deposit to ${String(expected.call.target)}`);
    }
  } else if (!expected.call.targets.some((t) => eq.equals(decoded.callTarget, t))) {
    return fail(`deposit call target ${String(decoded.callTarget)} is not an expected deposit target`);
  }
  if (decoded.callValue !== expected.callValue) {
    return fail(`deposit call is handed ${decoded.callValue}, expected exactly ${expected.callValue}`);
  }
  if (expected.msgValue !== void 0) {
    const nativeInput = adapter.isSameToken(decoded.inputToken, ctx.nativeAssetAddress);
    const expectedMsgValue = nativeInput ? decoded.inputAmount : 0n;
    if (expected.msgValue !== expectedMsgValue) {
      return fail(`transaction must carry ${expectedMsgValue} native value, got ${expected.msgValue}`);
    }
  }
  if (!adapter.isAddressEmbeddedInCalldata(decoded.swapCallData, executor.executor)) {
    return fail(`swap leg does not pay ${String(executor.executor)}`);
  }
  if (adapter.isSwapExecutorCall(decoded.swapCallData) || await adapter.isSwapExecutor(decoded.swapTarget) || await adapter.isSwapExecutor(decoded.swapApprovalAddress)) {
    return fail("swap leg must not itself call or approve a swap executor");
  }
  await ctx.assertAllowed(decoded.swapTarget, "executor swap target");
  await ctx.assertAllowed(decoded.swapApprovalAddress, "executor swap approvalAddress");
  return decoded;
}
function assertExecutorSwapQuoteRouted(adapter, quote, expected) {
  if (!adapter.isSameToken(quote.fromTokenAddress, expected.fromToken)) {
    throw new SwapQuoteMismatch("fromToken", String(expected.fromToken), String(quote.fromTokenAddress));
  }
  if (!adapter.isSameToken(quote.toTokenAddress, expected.toToken)) {
    throw new SwapQuoteMismatch("toToken", String(expected.toToken), String(quote.toTokenAddress));
  }
  if (quote.fromChainId !== expected.chainId) {
    throw new SwapQuoteMismatch("fromChainId", String(expected.chainId), String(quote.fromChainId));
  }
  if (quote.toChainId !== expected.chainId) {
    throw new SwapQuoteMismatch("toChainId", String(expected.chainId), String(quote.toChainId));
  }
}
function executorSwapSlippageBps(requested) {
  const bps = requested ?? EXECUTOR_SWAP_SLIPPAGE_BPS;
  return bps < EXECUTOR_SWAP_MIN_SLIPPAGE_BPS ? EXECUTOR_SWAP_MIN_SLIPPAGE_BPS : bps;
}
function isStableSwapQuote(quote) {
  const isStable = (symbol) => symbol !== void 0 && STABLE_TOKEN_SYMBOLS.has(symbol.toUpperCase());
  return isStable(quote.fromTokenSymbol) && isStable(quote.toTokenSymbol);
}

// src/utils/BroadcastCallback.ts
function notifyBroadcast(onBroadcast, txHash, logger) {
  if (!onBroadcast) return;
  try {
    const result = onBroadcast(txHash);
    if (result && typeof result.then === "function") {
      result.then(void 0, (error) => warn(error, logger));
    }
  } catch (error) {
    warn(error, logger);
  }
}
function warn(error, logger) {
  try {
    logger?.warn("onBroadcast callback threw; ignoring", {
      error: error instanceof Error ? error.message : String(error)
    });
  } catch {
  }
}

// src/services/poolSessions/PoolSessionWithdrawAndSwap.ts
var WITHDRAW_SWAP_FEE_BUFFER_BPS = 30n;
var PoolSessionWithdrawAndSwap = class {
  chainId;
  core;
  relayerInteractor;
  rpcInteractor;
  entrypointInteractor;
  addressEqualityComparator;
  emptyAddress;
  swapQuoteProvider;
  swapChainAdapter;
  yieldWrappers;
  relaySwapsAddress;
  logger;
  constructor(config, deps) {
    this.chainId = config.chainId;
    this.core = config.core;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.entrypointInteractor = config.entrypointInteractor;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.emptyAddress = config.emptyAddress;
    this.swapQuoteProvider = config.swapQuoteProvider;
    this.swapChainAdapter = config.swapChainAdapter;
    this.yieldWrappers = config.yieldWrappers ?? [];
    this.relaySwapsAddress = config.relaySwapsAddress;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionWithdrawAndSwap.prepareSwapQuote
   * @throws {InvalidTransactParams} When swapQuoteProvider/relaySwapsAddress is not configured, cross-chain params are inconsistent, or the signed routing diverges.
   * @throws {RelayFeeExceedsMax} When the relayer fee exceeds the Entrypoint maxRelayFee.
   * @throws {SwapQuoteMismatch} When the aggregator quote routes different tokens/chains than requested.
   * @throws {LiFiRecipientNotFound} When the aggregator's transaction data decodes a different recipient than requested.
   */
  async prepareSwapQuote(params) {
    if (!this.swapQuoteProvider) {
      throw new InvalidTransactParams(
        "swapQuoteProvider must be configured to use prepareSwapQuote()"
      );
    }
    const relaySwapsAddress = this.requireRelaySwapsAddress();
    const {
      relayerInfo,
      amount,
      tokenId,
      outputToken,
      recipientAddress,
      fallbackAddress,
      dustRecipient,
      extraGas,
      slippage,
      toChainId,
      denyExchanges
    } = params;
    const destinationChainId = toChainId ?? relayerInfo.chainId;
    const isCrossChain = destinationChainId !== relayerInfo.chainId;
    if (isCrossChain) {
      if (!fallbackAddress) {
        throw new InvalidTransactParams(
          "fallbackAddress is required for cross-chain swaps \u2014 destination-chain address receiving bridged tokens if the destination swap fails"
        );
      }
      if (this.addressEqualityComparator.equals(fallbackAddress, this.emptyAddress)) {
        throw new InvalidTransactParams(
          "fallbackAddress must not be the empty-address sentinel (bridged funds would be unrecoverable on a failed destination swap)"
        );
      }
      if (extraGas) {
        throw new InvalidTransactParams(
          "extraGas is not supported for cross-chain swaps \u2014 no source-chain recipient to forward it to"
        );
      }
    }
    const routingRecipient = isCrossChain ? this.emptyAddress : recipientAddress;
    const effectiveDustRecipient = dustRecipient ?? (isCrossChain ? relayerInfo.address : recipientAddress);
    const inputConfig = await this.entrypointInteractor.getAssetConfig(tokenId);
    const prelimQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken,
      recipient: routingRecipient,
      // As the amount will get deposited into the contract, the output is 0.
      minOutputAmount: "0",
      dustRecipient: effectiveDustRecipient,
      extraGas: extraGas ?? false,
      commit: false,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length
    });
    this.assertFeeWithinBounds(prelimQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const inflatedFee = BigInt(prelimQuote.feeAmount) + BigInt(amount) * WITHDRAW_SWAP_FEE_BUFFER_BPS / 10000n;
    if (inflatedFee >= BigInt(amount)) {
      throw new InvalidTransactParams(
        `Fee buffer makes the swap input non-positive: inflated fee ${inflatedFee} >= withdrawal amount ${BigInt(amount)}. Withdraw a larger amount.`,
        // Note-denominated: on a yield share this is shares, and the
        // underlying the swap is quoted on only appears further down.
        {
          code: "swapInputNonPositive",
          side: "spent",
          values: { fee: inflatedFee, amount: BigInt(amount) }
        }
      );
    }
    const netShares = BigInt(amount) - inflatedFee;
    const wrapper = yieldWrapperFor(
      this.yieldWrappers,
      tokenId,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
    const swapInputToken = wrapper ? wrapper.underlying : tokenId;
    if (wrapper) {
      await assertZapApproved(
        this.swapChainAdapter,
        relaySwapsAddress,
        tokenId,
        wrapper
      );
    }
    const netSwapAmount = wrapper ? await wrapper.previewRedeem(netShares) : netShares;
    if (netSwapAmount <= 0n) {
      throw new InvalidTransactParams(
        `Net swap input is zero: ${netShares} shares of ${tokenId} redeem to ${netSwapAmount} ${swapInputToken}. Withdraw a larger amount.`,
        // Only the share figure travels: the message's two numbers are in
        // two different tokens, and `netSwapAmount` is non-positive here.
        {
          code: "yieldRedeemsToNothing",
          side: "spent",
          values: { shares: netShares }
        }
      );
    }
    const swapQuote = await this.swapQuoteProvider.getSwapQuote({
      fromChainId: relayerInfo.chainId,
      toChainId: destinationChainId,
      fromToken: swapInputToken,
      toToken: outputToken,
      fromAddress: relaySwapsAddress,
      toAddress: recipientAddress,
      fallbackAddress,
      amount: netSwapAmount.toString(),
      amountType: "from",
      slippage,
      denyExchanges
    });
    this.assertSwapQuoteMatchesRequest(swapQuote, {
      fromToken: swapInputToken,
      toToken: outputToken,
      fromChainId: relayerInfo.chainId,
      toChainId: destinationChainId
    });
    await this.assertRecipientIsEmbeddedInQuote(
      swapQuote.transactionData,
      swapQuote.transactionTo,
      recipientAddress,
      isCrossChain
    );
    if (!isCrossChain && BigInt(swapQuote.toAmountMin) === 0n) {
      throw new InvalidTransactParams(
        `Same-chain swap quote returned toAmountMin = 0 \u2014 the on-chain output guard would be disabled, allowing swap output to be silently stolen. Reject this quote and retry.`
      );
    }
    const onChainMinOutput = isCrossChain ? "0" : swapQuote.toAmountMin;
    await assertNoSwapExecutor(this.swapChainAdapter, swapQuote);
    await this.core.warmMerkleCaches();
    const committedQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken,
      recipient: routingRecipient,
      fallbackAddress,
      minOutputAmount: onChainMinOutput,
      swapCalldata: swapQuote.transactionData,
      swapTarget: swapQuote.transactionTo,
      approvalAddress: swapQuote.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      extraGas: extraGas ?? false,
      commit: true,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length
    });
    this.assertFeeWithinBounds(committedQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const committedNetShares = BigInt(amount) - BigInt(committedQuote.feeAmount);
    const committedSwapInput = wrapper ? await wrapper.previewRedeem(committedNetShares) : committedNetShares;
    if (wrapper) {
      assertLifiBudget(swapQuote.fromAmount, bigintToHex(committedSwapInput), "0");
    } else {
      assertLifiBudget(swapQuote.fromAmount, amount, committedQuote.feeAmount);
    }
    this.assertGrossWithdrawal(committedQuote, BigInt(amount));
    const routing = this.swapChainAdapter.decodeSwapRouting(committedQuote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, swapQuote.transactionData);
    this.assertSwapRouting(routing, {
      recipient: routingRecipient,
      fallbackAddress: fallbackAddress ?? routingRecipient,
      outputToken,
      dustRecipient: effectiveDustRecipient,
      feeAmount: committedQuote.feeAmount,
      minOutputAmount: BigInt(onChainMinOutput),
      extraGas: extraGas ?? false,
      swapTarget: swapQuote.transactionTo,
      approvalAddress: swapQuote.approvalAddress
    });
    return {
      selectedQuote: {
        relayerInfo,
        quote: committedQuote
      },
      swapCalldata: swapQuote.transactionData,
      minOutputAmount: `0x${BigInt(onChainMinOutput).toString(16)}`,
      destinationMinOutputAmount: `0x${BigInt(swapQuote.toAmountMin).toString(16)}`,
      feeAmount: committedQuote.feeAmount,
      // Net amount the relay side spends into the proof: gross amountSent − fee.
      // Forwarded as relayWithdrawAndSwap's `amount` (see PreparedSwapQuote.netAmount).
      netAmount: bigintToHex(
        BigInt(committedQuote.feeCommitment.amountSent) - BigInt(committedQuote.feeAmount)
      ),
      estimatedOutput: swapQuote.toAmount,
      swapTarget: routing.swapTarget,
      approvalAddress: routing.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      // In swapInputToken units: what the committed net redeems/withdraws to, minus the
      // fixed LiFi input. For a yield share this is the underlying dust at the quoted
      // rate; on-chain accrual after this point only grows it.
      dustAmount: bigintToHex(committedSwapInput - BigInt(swapQuote.fromAmount)),
      swapInputToken,
      toChainId: destinationChainId
    };
  }
  /**
   * @inheritdoc IPoolSessionWithdrawAndSwap.relayWithdrawAndSwap
   * @throws {InvalidTransactParams} When commitment validation fails or the signed routing diverges.
   * @throws {FeeCommitmentExpired} When the fee commitment has already expired.
   */
  async relayWithdrawAndSwap(params) {
    const {
      inputCommitments,
      amount,
      tokenId,
      recipientAddress,
      fallbackAddress,
      swapCalldata,
      selectedQuote,
      toChainId,
      dustRecipient
    } = params;
    const isCrossChain = toChainId !== void 0 && toChainId !== selectedQuote.relayerInfo.chainId;
    if (isCrossChain) {
      if (!fallbackAddress) {
        throw new InvalidTransactParams(
          "fallbackAddress is required for cross-chain swaps \u2014 destination-chain address receiving bridged tokens if the destination swap fails"
        );
      }
      if (this.addressEqualityComparator.equals(fallbackAddress, this.emptyAddress)) {
        throw new InvalidTransactParams(
          "fallbackAddress must not be the empty-address sentinel (bridged funds would be unrecoverable on a failed destination swap)"
        );
      }
      if (BigInt(params.minOutputAmount) !== 0n) {
        throw new InvalidTransactParams(
          "minOutputAmount must be 0 for cross-chain swaps \u2014 the source chain cannot verify destination output; slippage protection lives in the proof-bound aggregator calldata"
        );
      }
    }
    const transactParams = {
      processor: this.requireRelaySwapsAddress(),
      data: selectedQuote.quote.feeCommitment.data
    };
    this.assertRelayerChainMatchesPool(selectedQuote.relayerInfo.chainId);
    const routing = this.swapChainAdapter.decodeSwapRouting(selectedQuote.quote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, swapCalldata);
    await assertNoSwapExecutor(this.swapChainAdapter, {
      transactionTo: routing.swapTarget,
      approvalAddress: routing.approvalAddress,
      transactionData: routing.swapCalldata
    });
    this.assertSwapRouting(routing, {
      recipient: isCrossChain ? this.emptyAddress : recipientAddress,
      fallbackAddress: fallbackAddress ?? recipientAddress,
      outputToken: params.outputToken,
      dustRecipient: dustRecipient ?? (isCrossChain ? selectedQuote.relayerInfo.address : recipientAddress),
      feeAmount: selectedQuote.quote.feeAmount,
      minOutputAmount: BigInt(params.minOutputAmount),
      // Always validated: cross-chain forbids the top-up outright; same-chain
      // requires the routing to match the caller's extraGas opt-in (default
      // false → nativeGas must be 0). No skip path.
      extraGas: isCrossChain ? false : params.extraGas ?? false,
      swapTarget: params.swapTarget,
      approvalAddress: params.approvalAddress
    });
    if (!this.addressEqualityComparator.equals(selectedQuote.quote.feeCommitment.asset, tokenId)) {
      throw new InvalidTransactParams(
        `feeCommitment.asset ${selectedQuote.quote.feeCommitment.asset} does not match withdraw tokenId ${tokenId}`
      );
    }
    assertFeeCommitmentLive(selectedQuote.quote.feeCommitment.expiration);
    this.assertGrossWithdrawal(
      selectedQuote.quote,
      BigInt(amount) + BigInt(selectedQuote.quote.feeAmount)
    );
    const feeAmount = bigintToHex(BigInt(selectedQuote.quote.feeAmount));
    const amountOut = bigintToHex(BigInt(selectedQuote.quote.feeCommitment.amountSent));
    const { proof, notesData, changePendingNotes, spentNotes, spentNullifiers } = await this.core.prepareTransact({
      inputCommitments,
      amount,
      tokenId,
      recipientAddress,
      relayAddress: selectedQuote.relayerInfo.address,
      feeAmount,
      processorAddress: this.requireRelaySwapsAddress(),
      amountOut,
      transactParams
    });
    const relayerResult = await this.relayerInteractor.relaySwap(selectedQuote.relayerInfo, {
      signedSwapCommitment: selectedQuote.quote.feeCommitment,
      proof,
      noteData: notesData,
      inputNullifierNumber: spentNotes.length,
      outputCommitmentNumber: changePendingNotes.length
    });
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(relayerResult);
    if (!txReceipt.status) return txReceipt;
    await this.core.persistNoteUpdates(spentNotes, changePendingNotes, txReceipt.txHash, {
      expectedNullifiers: spentNullifiers,
      receiptLogs: txReceipt.logs
    });
    return txReceipt;
  }
  /**
   * Returns the configured RelaySwaps address — the on-chain identity that actually submits
   * `PoolVault.transact()` for a relayed withdraw-and-swap (see {@link PoolSessionWithdrawAndSwapConfig.relaySwapsAddress}).
   *
   * @throws {InvalidTransactParams} If `relaySwapsAddress` was not configured.
   */
  requireRelaySwapsAddress() {
    if (!this.relaySwapsAddress) {
      throw new InvalidTransactParams(
        "relaySwapsAddress must be configured to use withdraw-and-swap"
      );
    }
    return this.relaySwapsAddress;
  }
  /**
   * Asserts the relayer operates on the same chain as the pool.
   *
   * @throws {InvalidTransactParams} If chain IDs differ.
   */
  assertRelayerChainMatchesPool(relayerChainId) {
    if (relayerChainId !== this.chainId) {
      throw new InvalidTransactParams(
        `Relayer chain ${relayerChainId} does not match pool chain ${this.chainId}`
      );
    }
  }
  /**
   * Asserts the relayer-signed `amountSent` equals the caller's intended gross
   * withdrawal — preventing a relayer from inflating the pool outflow and sweeping
   * the difference as uncapped dust to `dustRecipient`.
   *
   * @throws {InvalidTransactParams} If `amountSent` differs from the requested gross withdrawal.
   */
  assertGrossWithdrawal(committedQuote, amount) {
    if (BigInt(committedQuote.feeCommitment.amountSent) !== BigInt(amount)) {
      throw new InvalidTransactParams(
        `Committed amountSent ${committedQuote.feeCommitment.amountSent} does not match requested gross withdrawal ${BigInt(amount)}`,
        // The note being withdrawn, not the token the swap outputs.
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: {
            amountSent: BigInt(committedQuote.feeCommitment.amountSent),
            expected: BigInt(amount)
          }
        }
      );
    }
  }
  /**
   * Asserts the decoded routing's embedded `swapCalldata` byte-equals the
   * caller's swap calldata — so the relayer cannot substitute calldata that
   * redirects the swap output before the proof commits.
   *
   * @throws {InvalidTransactParams} If the calldata diverges.
   */
  assertSwapCalldataMatches(routing, swapCalldata) {
    if (routing.swapCalldata.toLowerCase() !== swapCalldata.toLowerCase()) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment swapCalldata ${routing.swapCalldata} does not match caller swapCalldata ${swapCalldata}`
      );
    }
  }
  /**
   * Asserts the relayer-quoted fee does not consume the whole withdrawal and
   * respects the Entrypoint's maxRelayFee when one is configured.
   *
   * @throws {InvalidTransactParams} If the fee is not below the withdrawal amount.
   * @throws {RelayFeeExceedsMax} If the fee exceeds a nonzero maxRelayFee.
   */
  assertFeeWithinBounds(feeAmount, amount, maxRelayFee) {
    const fee = BigInt(feeAmount);
    if (fee >= BigInt(amount)) {
      throw new InvalidTransactParams(
        `Relayer fee ${fee} consumes the entire withdrawal amount ${BigInt(amount)}`,
        // The fee comes out of the note being spent, so it is in that
        // token and not in the token the swap outputs.
        {
          code: "relayFeeConsumesWithdrawal",
          side: "spent",
          values: { fee, amount: BigInt(amount) }
        }
      );
    }
    const maxFee = BigInt(maxRelayFee);
    if (maxFee > 0n && fee > maxFee) {
      throw new RelayFeeExceedsMax(fee.toString(), maxFee.toString());
    }
  }
  /**
   * Confirms — via the injected `swapChainAdapter` — that `transactionData` encodes
   * `recipientAddress` as the swap output recipient, before the calldata is proof-bound in the
   * committed relayer quote.
   *
   * For same-chain paths the on-chain balance-delta guard provides a fund-safety
   * backstop (the transaction reverts). For cross-chain paths there is no
   * on-chain backstop — this is the only pre-proof defense.
   *
   * @throws {LiFiRecipientNotFound} If the embedded recipient differs from `recipientAddress`.
   */
  async assertRecipientIsEmbeddedInQuote(transactionData, transactionTo, recipientAddress, isCrossChain) {
    const embeddedRecipient = await this.swapChainAdapter.extractEmbeddedRecipient(
      transactionData,
      transactionTo,
      isCrossChain
    );
    if (!this.addressEqualityComparator.equals(embeddedRecipient, recipientAddress)) {
      throw new LiFiRecipientNotFound(
        String(recipientAddress),
        String(embeddedRecipient),
        this.chainId
      );
    }
  }
  /**
   * Asserts the aggregator's quote actually routes the requested tokens and chains.
   * Runs before the calldata is proof-bound.
   *
   * @throws {SwapQuoteMismatch} If any routed field differs from the request.
   */
  assertSwapQuoteMatchesRequest(quote, expected) {
    if (!this.swapChainAdapter.isSameToken(quote.fromTokenAddress, expected.fromToken)) {
      throw new SwapQuoteMismatch(
        "fromToken",
        String(expected.fromToken),
        String(quote.fromTokenAddress)
      );
    }
    if (!this.swapChainAdapter.isSameToken(quote.toTokenAddress, expected.toToken)) {
      throw new SwapQuoteMismatch(
        "toToken",
        String(expected.toToken),
        String(quote.toTokenAddress)
      );
    }
    if (quote.fromChainId !== expected.fromChainId) {
      throw new SwapQuoteMismatch(
        "fromChainId",
        String(expected.fromChainId),
        String(quote.fromChainId)
      );
    }
    if (quote.toChainId !== expected.toChainId) {
      throw new SwapQuoteMismatch(
        "toChainId",
        String(expected.toChainId),
        String(quote.toChainId)
      );
    }
  }
  /**
   * Asserts every field of the relayer-signed routing tuple against the
   * caller's expectations: recipient, fallbackAddress, outputToken,
   * dustRecipient, feeAmount, minOutputAmount, extraGas, and optionally
   * swapTarget / approvalAddress (when a swap quote is in scope).
   *
   * @throws {InvalidTransactParams} If any field diverges.
   */
  assertSwapRouting(routing, expected) {
    if (!this.addressEqualityComparator.equals(routing.recipient, expected.recipient)) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment recipient ${routing.recipient} does not match caller recipientAddress ${expected.recipient}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.fallbackAddress, expected.fallbackAddress)) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment fallbackAddress ${routing.fallbackAddress} does not match expected ${expected.fallbackAddress}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.outputToken, expected.outputToken)) {
      throw new InvalidTransactParams(
        `Routing outputToken ${routing.outputToken} does not match expected ${expected.outputToken}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.dustRecipient, expected.dustRecipient)) {
      throw new InvalidTransactParams(
        `Routing dustRecipient ${routing.dustRecipient} does not match expected ${expected.dustRecipient}`
      );
    }
    if (routing.feeAmount !== BigInt(expected.feeAmount)) {
      throw new InvalidTransactParams(
        `Routing feeAmount ${routing.feeAmount} does not match quote feeAmount ${expected.feeAmount}`
      );
    }
    if (routing.feeAmount > 0n && this.addressEqualityComparator.equals(routing.feeRecipient, this.emptyAddress)) {
      throw new InvalidTransactParams(
        `Routing feeRecipient is the empty-address sentinel while feeAmount ${routing.feeAmount} > 0 (the fee would be burned)`
      );
    }
    if (routing.minOutputAmount !== expected.minOutputAmount) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment minOutputAmount ${routing.minOutputAmount} does not match expected ${expected.minOutputAmount}`
      );
    }
    if (!expected.extraGas && routing.nativeGas !== 0n) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment nativeGas ${routing.nativeGas} must be 0 when extraGas was not requested`
      );
    }
    if (expected.extraGas && routing.nativeGas === 0n) {
      throw new InvalidTransactParams(
        "Relayer swapCommitment nativeGas is 0 although extraGas was requested \u2014 the recipient would receive no gas top-up"
      );
    }
    if (expected.swapTarget !== void 0 && !this.addressEqualityComparator.equals(routing.swapTarget, expected.swapTarget)) {
      throw new InvalidTransactParams(
        `Routing swapTarget ${routing.swapTarget} does not match aggregator transactionTo ${expected.swapTarget}`
      );
    }
    if (expected.approvalAddress !== void 0 && !this.addressEqualityComparator.equals(routing.approvalAddress, expected.approvalAddress)) {
      throw new InvalidTransactParams(
        `Routing approvalAddress ${routing.approvalAddress} does not match aggregator approvalAddress ${expected.approvalAddress}`
      );
    }
  }
};

// src/services/poolSessions/PoolSessionReshield.ts
var DEPOSIT_CALL_GAS_LIMIT = "800000";
var RESHIELD_STABLE_DEPOSIT_MARGIN_BPS = 2n;
var RESHIELD_VOLATILE_DEPOSIT_MARGIN_BPS = 10n;
var RESHIELD_FEE_HEADROOM_BPS = 2500n;
var RESHIELD_STABLE_SURPLUS_TOLERANCE_BPS = 5n;
var RESHIELD_VOLATILE_SURPLUS_TOLERANCE_BPS = 30n;
function depositMarginBps(stable) {
  return stable ? RESHIELD_STABLE_DEPOSIT_MARGIN_BPS : RESHIELD_VOLATILE_DEPOSIT_MARGIN_BPS;
}
function depositBudgetFor(minOutput, stable) {
  const margin = minOutput * depositMarginBps(stable) / 10000n;
  return minOutput - (margin > 1n ? margin : 1n);
}
var CONTRACT_CALLS_DIVERGENCE_BUFFER_BPS = 100n;
function slippageToBps(slippage) {
  return slippage === void 0 ? void 0 : BigInt(Math.round(slippage * 1e4));
}
var PoolSessionReshield = class {
  chainId;
  core;
  relayerInteractor;
  rpcInteractor;
  entrypointInteractor;
  addressEqualityComparator;
  emptyAddress;
  swapQuoteProvider;
  swapAndDepositQuoteProvider;
  swapChainAdapter;
  yieldDepositTargets;
  yieldWrappers;
  relaySwapsAddress;
  swapExecutor;
  nativeAssetAddress;
  logger;
  constructor(config, deps) {
    this.chainId = config.chainId;
    this.core = config.core;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.entrypointInteractor = config.entrypointInteractor;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.emptyAddress = config.emptyAddress;
    this.swapQuoteProvider = config.swapQuoteProvider;
    this.swapAndDepositQuoteProvider = config.swapAndDepositQuoteProvider;
    this.swapChainAdapter = config.swapChainAdapter;
    this.yieldWrappers = config.yieldWrappers ?? [];
    this.yieldDepositTargets = config.yieldDepositTargets ?? [];
    for (const target of this.yieldDepositTargets) {
      if (target.chainId !== config.chainId) {
        throw new InvalidPoolSessionConfig(
          `yield deposit target ${String(target.shareToken)} is bound to chain ${target.chainId}; this session is chain ${config.chainId}`
        );
      }
    }
    this.relaySwapsAddress = config.relaySwapsAddress;
    this.swapExecutor = config.swapExecutor;
    this.nativeAssetAddress = config.nativeAssetAddress;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionReshield.estimateReshieldAmount
   * @throws {InvalidTransactParams} When swapQuoteProvider is not configured or the fee exceeds the amount.
   * @throws {AssetNotSupported} When the output token is not enabled on the Entrypoint.
   * @throws {RelayFeeExceedsMax} When the relayer fee exceeds the Entrypoint maxRelayFee.
   * @throws {DepositBelowMinimum} When the computed note value is below the Entrypoint minimum.
   * @throws {InvalidTransactParams} When the fee and its headroom leave no executor swap input.
   * @throws {SwapRouteUnavailable} When the aggregator has no exact-input route for the executor swap.
   * @throws {SwapQuoteMismatch} When the aggregator quote routes different tokens/chains than requested.
   */
  async estimateReshieldAmount(params) {
    if (!this.swapQuoteProvider) {
      throw new InvalidTransactParams(
        "swapQuoteProvider must be configured to use estimateReshieldAmount()"
      );
    }
    const relaySwapsAddress = this.requireRelaySwapsAddress();
    const { relayerInfo, amount, tokenId, outputToken, dustRecipient, slippage } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const routingOutputToken = swapOutputToken;
    const effectiveDustRecipient = dustRecipient ?? relayerInfo.address;
    const [outputConfig, inputConfig] = await Promise.all([
      this.entrypointInteractor.getAssetConfig(outputToken),
      this.entrypointInteractor.getAssetConfig(tokenId)
    ]);
    if (!outputConfig.enabled) {
      throw new AssetNotSupported(String(outputToken));
    }
    const prelimQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      // no source-chain recipient — output re-deposits via contractCalls
      minOutputAmount: "0",
      dustRecipient: effectiveDustRecipient,
      commit: false,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length,
      deposit: yieldTarget ? "yield" : "pool"
    });
    this.assertFeeWithinBounds(prelimQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const feeAmount = BigInt(prelimQuote.feeAmount);
    const netShares = BigInt(amount) - feeAmount;
    const wrapper = yieldWrapperFor(
      this.yieldWrappers,
      tokenId,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
    const swapInputToken = wrapper ? wrapper.underlying : tokenId;
    if (wrapper) {
      await assertZapApproved(
        this.swapChainAdapter,
        relaySwapsAddress,
        tokenId,
        wrapper
      );
    }
    const netSwapAmount = wrapper ? await previewRedeemNet(wrapper, netShares) : netShares;
    const bps = BigInt(outputConfig.vettingFeeBPS);
    const sizeFor = async (budget) => {
      const noteValue2 = yieldTarget ? (await yieldTarget.sizeSharesForBudget(budget)).shares : budget * 10000n / (10000n + bps);
      const vettingFee2 = yieldTarget ? 0n : noteValue2 * bps / 10000n;
      const totalDepositCost2 = yieldTarget ? budget : noteValue2 + vettingFee2;
      return { noteValue: noteValue2, vettingFee: vettingFee2, totalDepositCost: totalDepositCost2 };
    };
    let swapEstimate;
    let sized;
    if (this.composesExecutorRoute(swapInputToken, swapOutputToken)) {
      const swapInput = await this.executorSwapInput(BigInt(amount), feeAmount, wrapper);
      const exactIn = await quoteExecutorExactIn(
        this.executorCallContext(relaySwapsAddress),
        this.unavailableOnQuoteError(swapInputToken, swapOutputToken),
        {
          inputToken: swapInputToken,
          outputToken: swapOutputToken,
          inputAmount: swapInput,
          slippageBps: slippageToBps(slippage)
        }
      );
      swapEstimate = exactIn.quote;
      sized = await sizeFor(depositBudgetFor(BigInt(swapEstimate.toAmountMin), exactIn.stable));
    } else {
      swapEstimate = await this.swapQuoteProvider.getSwapQuote({
        fromChainId: relayerInfo.chainId,
        toChainId: relayerInfo.chainId,
        fromToken: swapInputToken,
        toToken: swapOutputToken,
        fromAddress: relaySwapsAddress,
        amount: netSwapAmount.toString(),
        amountType: "from",
        slippage
      });
      this.assertSwapQuoteMatchesRequest(swapEstimate, {
        fromToken: swapInputToken,
        toToken: swapOutputToken,
        fromChainId: relayerInfo.chainId,
        toChainId: relayerInfo.chainId
      });
      const minOutput = BigInt(swapEstimate.toAmountMin);
      sized = await sizeFor(minOutput * (10000n - CONTRACT_CALLS_DIVERGENCE_BUFFER_BPS) / 10000n);
    }
    const { noteValue, vettingFee, totalDepositCost } = sized;
    if (noteValue < BigInt(outputConfig.minAmount)) {
      throw new DepositBelowMinimum(
        noteValue.toString(),
        BigInt(outputConfig.minAmount).toString()
      );
    }
    return {
      feeAmount: prelimQuote.feeAmount,
      netSwapAmount: netSwapAmount.toString(),
      estimatedOutput: swapEstimate.toAmount,
      estimatedMinOutput: swapEstimate.toAmountMin,
      noteValue: `0x${noteValue.toString(16)}`,
      vettingFee: vettingFee.toString(),
      totalDepositCost: totalDepositCost.toString(),
      swapInputToken
    };
  }
  /**
   * @inheritdoc IPoolSessionReshield.prepareReshieldQuote
   * @throws {InvalidTransactParams} When swapAndDepositQuoteProvider is not configured, params are inconsistent, or the signed routing diverges.
   * @throws {DepositTargetMismatch} When depositResult.depositTx.to is not the session Entrypoint.
   * @throws {AssetNotSupported} When the output token is not enabled on the Entrypoint.
   * @throws {DepositBelowMinimum} When the deposit note value is below the Entrypoint minimum.
   * @throws {RelayFeeExceedsMax} When the relayer fee exceeds the Entrypoint maxRelayFee.
   * @throws {ReshieldQuoteMoved} When the executor swap's fresh quote no longer fits the proven deposit (re-estimate and re-prove).
   * @throws {SwapRouteUnavailable} When the aggregator has no exact-input route for the executor swap.
   * @throws {SwapQuoteMismatch} When the aggregator quote routes different tokens/chains than requested.
   * @throws {DustRescueRecipientConflict} When an explicit dustRecipient conflicts with a dustRescue opt-in.
   * @throws {LiFiDepositCalldataNotFound} If the deposit proof calldata is not found verbatim in transactionData.
   * @throws {LiFiDepositTargetNotFound} If the Entrypoint address is not found in transactionData.
   */
  async prepareReshieldQuote(params) {
    const relaySwapsAddress = this.requireRelaySwapsAddress();
    const {
      relayerInfo,
      amount,
      tokenId,
      outputToken,
      depositResult,
      totalDepositCost,
      dustRecipient,
      slippage,
      dustRescue
    } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const routingOutputToken = swapOutputToken;
    const effectiveDustRecipient = dustRecipient ?? relayerInfo.address;
    if (dustRescue && !this.addressEqualityComparator.equals(effectiveDustRecipient, relayerInfo.address)) {
      throw new DustRescueRecipientConflict(
        String(effectiveDustRecipient),
        String(relayerInfo.address)
      );
    }
    const entrypointAddress = this.entrypointInteractor.getAddress();
    const routerTarget = yieldTarget && this.addressEqualityComparator.equals(depositResult.depositTx.to, yieldTarget.router) ? yieldTarget : void 0;
    if (!this.addressEqualityComparator.equals(depositResult.depositTx.to, entrypointAddress) && !routerTarget) {
      throw new DepositTargetMismatch(String(depositResult.depositTx.to), String(entrypointAddress));
    }
    const reshieldDeposit = routerTarget ? "yield" : "pool";
    const [outputConfig, inputConfig] = await Promise.all([
      this.entrypointInteractor.getAssetConfig(outputToken),
      this.entrypointInteractor.getAssetConfig(tokenId)
    ]);
    if (!outputConfig.enabled) {
      throw new AssetNotSupported(String(outputToken));
    }
    if (!this.addressEqualityComparator.equals(depositResult.pendingNote.tokenId, outputToken)) {
      throw new InvalidTransactParams(
        `depositResult.pendingNote.tokenId ${depositResult.pendingNote.tokenId} does not match outputToken ${outputToken}`
      );
    }
    const noteValue = BigInt(depositResult.pendingNote.value);
    if (noteValue < BigInt(outputConfig.minAmount)) {
      throw new DepositBelowMinimum(
        noteValue.toString(),
        BigInt(outputConfig.minAmount).toString()
      );
    }
    const bps = BigInt(outputConfig.vettingFeeBPS);
    if (routerTarget) {
      routerTarget.assertDepositMatches(depositResult, BigInt(totalDepositCost));
    }
    const expectedDepositCost = routerTarget ? BigInt(totalDepositCost) : noteValue + noteValue * bps / 10000n;
    if (BigInt(totalDepositCost) !== expectedDepositCost) {
      throw new InvalidTransactParams(
        `totalDepositCost ${totalDepositCost} does not match noteValue + on-chain vetting fee ${expectedDepositCost}; the estimate may be stale`
      );
    }
    const wrapper = yieldWrapperFor(
      this.yieldWrappers,
      tokenId,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
    const swapInputToken = wrapper ? wrapper.underlying : tokenId;
    if (wrapper) {
      await assertZapApproved(
        this.swapChainAdapter,
        relaySwapsAddress,
        tokenId,
        wrapper
      );
    }
    const netUnderlyingFor = async (feeShares) => {
      const net = BigInt(amount) - feeShares;
      return wrapper ? previewRedeemNet(wrapper, net) : net;
    };
    const nativeEntrypointDeposit = !routerTarget && !!this.nativeAssetAddress && this.swapChainAdapter.isSameToken(swapOutputToken, this.nativeAssetAddress);
    if (nativeEntrypointDeposit && (!this.swapExecutor || !this.swapQuoteProvider)) {
      throw new NativeSwapDepositUnavailable(
        String(outputToken),
        BigInt(totalDepositCost).toString(),
        `no swap executor is configured for chain ${this.chainId}`
      );
    }
    const nativeDepositValue = BigInt(depositResult.depositTx.value ?? "0x0");
    if (nativeEntrypointDeposit && nativeDepositValue !== BigInt(totalDepositCost)) {
      throw new InvalidTransactParams(
        `native deposit value ${nativeDepositValue} does not match totalDepositCost ${BigInt(totalDepositCost)}`
      );
    }
    const canCompose = this.composesExecutorRoute(swapInputToken, swapOutputToken);
    if (!canCompose && !this.swapAndDepositQuoteProvider) {
      throw new InvalidTransactParams(
        "swapAndDepositQuoteProvider must be configured to use prepareReshieldQuote()"
      );
    }
    let prelimQuotePromise;
    const prelimQuoteOnce = () => prelimQuotePromise ??= this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      // no source-chain recipient — output re-deposits via contractCalls
      minOutputAmount: "0",
      dustRecipient: effectiveDustRecipient,
      commit: false,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length,
      deposit: reshieldDeposit
    });
    let executorCall;
    let lifiQuote;
    if (canCompose) {
      const prelim = await prelimQuoteOnce();
      this.assertFeeWithinBounds(prelim.feeAmount, amount, inputConfig.maxRelayFee);
      ({ quote: lifiQuote, executorCall } = await this.composeExecutorQuote({
        swapInputToken,
        swapOutputToken,
        swapInput: await this.executorSwapInput(BigInt(amount), BigInt(prelim.feeAmount), wrapper),
        depositTo: depositResult.depositTx.to,
        depositData: depositResult.depositTx.data,
        depositValue: nativeDepositValue,
        totalDepositCost: BigInt(totalDepositCost),
        relaySwapsAddress,
        slippageBps: slippageToBps(slippage)
      }));
    } else {
      lifiQuote = await this.swapAndDepositQuoteProvider.getSwapAndDepositQuote({
        fromChainId: relayerInfo.chainId,
        toChainId: relayerInfo.chainId,
        fromToken: swapInputToken,
        toToken: swapOutputToken,
        fromAddress: relaySwapsAddress,
        depositAmount: totalDepositCost,
        depositCalldata: depositResult.depositTx.data,
        poolAddress: depositResult.depositTx.to,
        slippage,
        depositGasLimit: DEPOSIT_CALL_GAS_LIMIT
      });
      if (this.isConfiguredExecutor(lifiQuote.transactionTo)) {
        throw new InvalidTransactParams(
          "cannot compose the executor swap-and-deposit: no swap quote provider or native sentinel configured"
        );
      }
    }
    this.assertSwapQuoteMatchesRequest(lifiQuote, {
      fromToken: swapInputToken,
      toToken: swapOutputToken,
      fromChainId: relayerInfo.chainId,
      toChainId: relayerInfo.chainId
    });
    await this.swapChainAdapter.assertRoutingLayoutMatches(relaySwapsAddress, this.chainId);
    await this.assertLiFiAddressAllowed(lifiQuote.transactionTo, "transactionTo", relaySwapsAddress);
    await this.assertLiFiAddressAllowed(
      lifiQuote.approvalAddress,
      "approvalAddress",
      relaySwapsAddress
    );
    this.assertDepositIsEmbeddedInQuote(
      lifiQuote.transactionData,
      depositResult.depositTx.data,
      depositResult.depositTx.to
    );
    if (executorCall) {
      await this.assertComposedExecutorCall(
        {
          swapTarget: lifiQuote.transactionTo,
          approvalAddress: lifiQuote.approvalAddress,
          swapCalldata: lifiQuote.transactionData
        },
        {
          swapInputToken,
          swapOutputToken,
          relaySwapsAddress,
          executorCall,
          call: { target: depositResult.depositTx.to, data: depositResult.depositTx.data }
        }
      );
    } else {
      await assertNoSwapExecutor(this.swapChainAdapter, lifiQuote);
    }
    const prelimQuote = await prelimQuoteOnce();
    this.assertFeeWithinBounds(prelimQuote.feeAmount, amount, inputConfig.maxRelayFee);
    assertLifiBudget(
      lifiQuote.fromAmount,
      bigintToHex(await netUnderlyingFor(BigInt(prelimQuote.feeAmount))),
      "0"
    );
    await this.core.warmMerkleCaches();
    const committedQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      // no source-chain recipient — output re-deposits via contractCalls
      minOutputAmount: "0",
      swapCalldata: lifiQuote.transactionData,
      swapTarget: lifiQuote.transactionTo,
      approvalAddress: lifiQuote.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      commit: true,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length,
      // Same deposit as the preliminary quote: the committed fee may not exceed it + buffer.
      deposit: reshieldDeposit,
      // Bind the dustRescue opt-in into the commitment the relayer signs here, so
      // relayReshield's later relaySwap call (which decodes dustRescue back off this
      // same committed routing) can't diverge from what was actually priced.
      // destinationChainId is this session's own chain — a same-chain reshield has no
      // distinct destination to bridge to (see RelaySwapDustRescue.destinationChainId).
      ...dustRescue ? {
        dustRescue: {
          destinationChainId: this.chainId,
          destinationChainType: relayerInfo.chainType,
          tokenId: swapOutputToken,
          recipientIdentifier: dustRescue.recipientIdentifier
        }
      } : {}
    });
    this.assertFeeWithinBounds(committedQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const committedNetSwapInput = await netUnderlyingFor(BigInt(committedQuote.feeAmount));
    assertLifiBudget(lifiQuote.fromAmount, bigintToHex(committedNetSwapInput), "0");
    this.assertGrossWithdrawal(committedQuote, BigInt(amount));
    const routing = this.swapChainAdapter.decodeSwapRouting(committedQuote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, lifiQuote.transactionData);
    this.assertReshieldRouting(routing, {
      outputToken: routingOutputToken,
      dustRecipient: effectiveDustRecipient,
      feeAmount: committedQuote.feeAmount,
      swapTarget: lifiQuote.transactionTo,
      approvalAddress: lifiQuote.approvalAddress,
      dustRescue: dustRescue ? {
        destinationChainId: this.chainId,
        destinationChainType: relayerInfo.chainType,
        tokenId: swapOutputToken,
        recipientIdentifier: dustRescue.recipientIdentifier
      } : void 0
    });
    const netAmount = bigintToHex(
      BigInt(committedQuote.feeCommitment.amountSent) - BigInt(committedQuote.feeAmount)
    );
    return {
      selectedQuote: {
        relayerInfo,
        quote: committedQuote
      },
      swapCalldata: lifiQuote.transactionData,
      feeAmount: committedQuote.feeAmount,
      // Net amount the relay side spends into the proof: gross amountSent − fee.
      // Forwarded as relayReshield's `amount` (see PreparedReshieldQuote.netAmount).
      netAmount,
      swapTarget: routing.swapTarget,
      approvalAddress: routing.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      // In swapInputToken units: committed net (redeemed to the underlying for a yield
      // share) minus the fixed LiFi input.
      dustAmount: bigintToHex(committedNetSwapInput - BigInt(lifiQuote.fromAmount)),
      depositNote: depositResult.pendingNote,
      dustRescue,
      swapInputToken,
      ...executorCall ? { executorCall } : {}
    };
  }
  /**
   * @inheritdoc IPoolSessionReshield.relayReshield
   * @throws {InvalidTransactParams} When commitment validation fails or the signed routing diverges.
   * @throws {DustRescueRecipientConflict} When an explicit dustRecipient conflicts with a dustRescue opt-in.
   */
  async relayReshield(params) {
    const {
      inputCommitments,
      amount,
      tokenId,
      outputToken,
      swapCalldata,
      selectedQuote,
      dustRecipient,
      depositNote,
      dustRescue,
      executorCall
    } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const routingOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const transactParams = {
      processor: this.requireRelaySwapsAddress(),
      data: selectedQuote.quote.feeCommitment.data
    };
    this.assertRelayerChainMatchesPool(selectedQuote.relayerInfo.chainId);
    const effectiveDustRecipient = dustRecipient ?? selectedQuote.relayerInfo.address;
    if (dustRescue && !this.addressEqualityComparator.equals(
      effectiveDustRecipient,
      selectedQuote.relayerInfo.address
    )) {
      throw new DustRescueRecipientConflict(
        String(effectiveDustRecipient),
        String(selectedQuote.relayerInfo.address)
      );
    }
    const routing = this.swapChainAdapter.decodeSwapRouting(selectedQuote.quote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, swapCalldata);
    if (this.isConfiguredExecutor(routing.swapTarget)) {
      const wrapper = yieldWrapperFor(
        this.yieldWrappers,
        tokenId,
        (a, b) => this.swapChainAdapter.isSameToken(a, b)
      );
      if (!executorCall) {
        throw new UnexpectedTransactionTarget(
          "executor reshield: relay params must echo PreparedReshieldQuote.executorCall"
        );
      }
      if (BigInt(executorCall.callValue) === 0n) {
        throw new UnexpectedTransactionTarget("executor reshield: the deposit call is handed nothing");
      }
      if (!wrapper && BigInt(executorCall.inputAmount) > BigInt(amount)) {
        throw new UnexpectedTransactionTarget(
          `executor reshield: swap input ${BigInt(executorCall.inputAmount)} exceeds the net withdrawal ${BigInt(amount)}`
        );
      }
      await this.assertComposedExecutorCall(routing, {
        swapInputToken: wrapper ? wrapper.underlying : tokenId,
        swapOutputToken: routingOutputToken,
        relaySwapsAddress: this.requireRelaySwapsAddress(),
        executorCall,
        call: {
          targets: [
            this.entrypointInteractor.getAddress(),
            ...yieldTarget ? [yieldTarget.router] : []
          ]
        }
      });
    } else {
      await assertNoSwapExecutor(this.swapChainAdapter, {
        transactionTo: routing.swapTarget,
        approvalAddress: routing.approvalAddress,
        transactionData: routing.swapCalldata
      });
    }
    this.assertAmountSentMatchesAmountPlusFee(
      selectedQuote.quote.feeCommitment.amountSent,
      amount,
      selectedQuote.quote.feeAmount
    );
    this.assertReshieldRouting(routing, {
      outputToken: routingOutputToken,
      dustRecipient: effectiveDustRecipient,
      feeAmount: selectedQuote.quote.feeAmount,
      swapTarget: params.swapTarget,
      approvalAddress: params.approvalAddress,
      dustRescue: dustRescue ? {
        destinationChainId: this.chainId,
        destinationChainType: selectedQuote.relayerInfo.chainType,
        tokenId: routingOutputToken,
        recipientIdentifier: dustRescue.recipientIdentifier
      } : void 0
    });
    if (!this.addressEqualityComparator.equals(selectedQuote.quote.feeCommitment.asset, tokenId)) {
      throw new InvalidTransactParams(
        `feeCommitment.asset ${selectedQuote.quote.feeCommitment.asset} does not match withdraw tokenId ${tokenId}`
      );
    }
    assertFeeCommitmentLive(selectedQuote.quote.feeCommitment.expiration);
    const feeAmount = bigintToHex(BigInt(selectedQuote.quote.feeAmount));
    const amountOut = bigintToHex(BigInt(selectedQuote.quote.feeCommitment.amountSent));
    this.logger?.info("Preparing reshield withdrawal proof", { tokenId, amount });
    const { proof, notesData, changePendingNotes, spentNotes, spentNullifiers } = await this.core.prepareTransact({
      inputCommitments,
      amount,
      tokenId,
      recipientAddress: this.emptyAddress,
      // ignored when transactParams is provided
      relayAddress: selectedQuote.relayerInfo.address,
      feeAmount,
      processorAddress: this.requireRelaySwapsAddress(),
      amountOut,
      transactParams
    });
    this.logger?.info("Submitting reshield to relayer via relaySwap");
    const relayerResult = await this.relayerInteractor.relaySwap(selectedQuote.relayerInfo, {
      signedSwapCommitment: selectedQuote.quote.feeCommitment,
      proof,
      noteData: notesData,
      inputNullifierNumber: spentNotes.length,
      outputCommitmentNumber: changePendingNotes.length
    });
    notifyBroadcast(params.onBroadcast, relayerResult, this.logger);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(relayerResult);
    if (!txReceipt.status) return txReceipt;
    const outputNotes = depositNote?.isOwned ? [...changePendingNotes, depositNote] : changePendingNotes;
    await this.core.persistNoteUpdates(spentNotes, outputNotes, txReceipt.txHash, {
      expectedNullifiers: spentNullifiers,
      receiptLogs: txReceipt.logs
    });
    return txReceipt;
  }
  /**
   * Returns the configured RelaySwaps address — the on-chain identity that submits
   * `PoolVault.transact()` for a relayed reshield and whose `approvedRouters`/`approvedZaps`
   * allowlists gate the aggregator quote (see {@link PoolSessionReshieldConfig.relaySwapsAddress}).
   *
   * @throws {InvalidTransactParams} If `relaySwapsAddress` was not configured.
   */
  /**
   * Whether this session can build the reshield as its own executor swap-then-deposit, which
   * prepare does for a native-coin output and whenever the aggregator's contract-calls route
   * targets the executor, is refused, or does not fit the net budget.
   */
  composesExecutorRoute(swapInputToken, swapOutputToken) {
    return !!this.swapExecutor && !!this.swapQuoteProvider && !!this.nativeAssetAddress && !this.swapChainAdapter.isSameToken(swapInputToken, swapOutputToken);
  }
  /**
   * The exact input the executor swap spends: the net left after the preliminary fee plus
   * {@link RESHIELD_FEE_HEADROOM_BPS} of it, redeemed to the underlying for a yield share (less
   * 1 wei, so a rounding difference between `previewRedeem` and the redeem cannot leave the swap
   * short of its own input). The same figure at estimate and at prepare, for the same fee.
   *
   * @throws {InvalidTransactParams} When the fee and its headroom leave nothing to swap.
   */
  async executorSwapInput(amount, feeAmount, wrapper) {
    const feeWithHeadroom = feeAmount + feeAmount * RESHIELD_FEE_HEADROOM_BPS / 10000n;
    const netShares = amount - feeWithHeadroom;
    const input = netShares > 0n ? wrapper ? await previewRedeemNet(wrapper, netShares) - 1n : netShares : 0n;
    if (input <= 0n) {
      throw new InvalidTransactParams(
        `the relayer fee ${feeAmount} (plus its headroom) leaves no swap input from ${amount}`,
        {
          code: "swapInputNonPositive",
          side: "spent",
          values: { amount, fee: feeAmount, feeWithHeadroom }
        }
      );
    }
    return input;
  }
  /** The session's swap quote provider, refusing an unroutable pair as {@link SwapRouteUnavailable}. */
  unavailableOnQuoteError(swapInputToken, swapOutputToken) {
    const provider = this.swapQuoteProvider;
    return {
      getSwapQuote: async (req) => {
        try {
          return await provider.getSwapQuote(req);
        } catch (error) {
          throw new SwapRouteUnavailable(
            String(swapInputToken),
            String(swapOutputToken),
            this.chainId,
            error instanceof Error ? error.message : String(error)
          );
        }
      }
    };
  }
  /** The configured yield-share deposit target whose share is `outputToken`, if any. */
  yieldTargetFor(outputToken) {
    return yieldSwapDepositTargetFor(
      this.yieldDepositTargets,
      outputToken,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
  }
  /** Whether `address` is this chain's configured swap executor (so: composed, never signed as given). */
  isConfiguredExecutor(address) {
    return !!this.swapExecutor && this.addressEqualityComparator.equals(address, this.swapExecutor.executor);
  }
  /**
   * The session's own executor call, built by the shared
   * {@link composeExecutorExactInSwapThenCall}: an exact-input swap of the whole `swapInput` into
   * the token the deposit needs, paid to the executor and used unchanged, then the deposit call
   * handed exactly what it consumes. Leftovers go to RelaySwaps, whose delta sweep sends them to
   * the dust recipient. The fresh quote must still fit the deposit proven from the estimate: its
   * guaranteed output must cover the deposit, and its expected output may exceed it by no more
   * than the slippage, the sizing margin and {@link RESHIELD_STABLE_SURPLUS_TOLERANCE_BPS} (wider
   * for a volatile pair). Also returns
   * the exact input amount and call value composed, which prepare and relay pin.
   *
   * @throws {InvalidTransactParams} When the session cannot compose (no swap quote provider or
   *   native sentinel), the deposit call's value does not fit its output kind, or the swap does
   *   not pay the executor.
   * @throws {ReshieldQuoteMoved} When the fresh quote no longer fits the proven deposit.
   * @throws {SwapRouteUnavailable} When the aggregator has no route for the swap.
   * @throws {SwapQuoteMismatch} When the swap quote routes different tokens or chains.
   * @throws {UnallowedLiFiAddress} When the swap's target or approval is not allowlisted.
   */
  async composeExecutorQuote(args) {
    const executor = this.swapExecutor;
    const refuse = (reason) => {
      throw new InvalidTransactParams(`cannot compose the executor swap-and-deposit: ${reason}`);
    };
    if (!this.swapQuoteProvider || !this.nativeAssetAddress) {
      return refuse("no swap quote provider or native sentinel configured");
    }
    const composed = await composeExecutorExactInSwapThenCall(
      this.executorCallContext(args.relaySwapsAddress),
      this.unavailableOnQuoteError(args.swapInputToken, args.swapOutputToken),
      {
        inputToken: args.swapInputToken,
        outputToken: args.swapOutputToken,
        inputAmount: args.swapInput,
        callTarget: args.depositTo,
        callData: args.depositData,
        depositValue: args.depositValue,
        totalDepositCost: args.totalDepositCost,
        receiver: args.relaySwapsAddress,
        slippageBps: args.slippageBps
      },
      refuse,
      (guaranteed, callValue) => {
        throw new ReshieldQuoteMoved("short", callValue.toString(), guaranteed.toString());
      }
    );
    const expectedOutput = BigInt(composed.quote.toAmount);
    const surplusBps = composed.slippageBps + depositMarginBps(composed.stable) + (composed.stable ? RESHIELD_STABLE_SURPLUS_TOLERANCE_BPS : RESHIELD_VOLATILE_SURPLUS_TOLERANCE_BPS);
    if (expectedOutput - composed.callValue > expectedOutput * surplusBps / 10000n) {
      throw new ReshieldQuoteMoved("surplus", composed.callValue.toString(), expectedOutput.toString());
    }
    return {
      quote: {
        fromTokenAddress: composed.quote.fromTokenAddress,
        toTokenAddress: composed.quote.toTokenAddress,
        fromChainId: composed.quote.fromChainId,
        toChainId: composed.quote.toChainId,
        fromAmount: composed.quote.fromAmount,
        toAmount: composed.quote.toAmount,
        transactionTo: executor.executor,
        approvalAddress: executor.erc20Proxy,
        transactionData: composed.transactionData,
        transactionValue: "0x0",
        estimatedDuration: composed.quote.estimatedDuration
      },
      executorCall: {
        inputAmount: bigintToHex(composed.inputAmount),
        callValue: bigintToHex(composed.callValue)
      }
    };
  }
  /**
   * The one executor transaction a reshield accepts: this session's own composition, checked by
   * the shared {@link assertExecutorCallMatches} with every field pinned: RelaySwaps as receiver,
   * the swap input and output tokens, and the exact input amount and call value composed at
   * prepare. Run at prepare (against the exact deposit) and at relay (against the session's
   * deposit targets, the proof binding the calldata), since relay params may be hand-built.
   * The transaction's own value is not checked here: RelaySwaps submits the call.
   *
   * @throws {UnexpectedTransactionTarget} When any decoded argument differs.
   * @throws {UnallowedLiFiAddress} When the swap leg's target or approval is not allowlisted.
   */
  async assertComposedExecutorCall(tx, expected) {
    await assertExecutorCallMatches(
      this.executorCallContext(expected.relaySwapsAddress),
      {
        transactionTo: tx.swapTarget,
        approvalAddress: tx.approvalAddress,
        transactionData: tx.swapCalldata
      },
      {
        receiver: expected.relaySwapsAddress,
        inputToken: expected.swapInputToken,
        inputAmount: BigInt(expected.executorCall.inputAmount),
        outputToken: expected.swapOutputToken,
        call: expected.call,
        callValue: BigInt(expected.executorCall.callValue)
      }
    );
  }
  /** The shared executor-call context, vetting against `relaySwapsAddress`'s allowlist. */
  executorCallContext(relaySwapsAddress) {
    return {
      swapChainAdapter: this.swapChainAdapter,
      addressEqualityComparator: this.addressEqualityComparator,
      executor: this.swapExecutor,
      nativeAssetAddress: this.nativeAssetAddress,
      chainId: this.chainId,
      assertAllowed: (address, role) => this.assertLiFiAddressAllowed(address, role, relaySwapsAddress)
    };
  }
  requireRelaySwapsAddress() {
    if (!this.relaySwapsAddress) {
      throw new InvalidTransactParams("relaySwapsAddress must be configured to use reshield");
    }
    return this.relaySwapsAddress;
  }
  /**
   * Asserts the given aggregator quote address is approved in RelaySwaps.approvedRouters.
   *
   * @throws {UnallowedLiFiAddress} If the address is not approved on-chain.
   */
  async assertLiFiAddressAllowed(address, role, relaySwapsAddress) {
    const approved = await this.swapChainAdapter.isApprovedRouter(address, relaySwapsAddress);
    if (!approved) {
      throw new UnallowedLiFiAddress(String(address), role, this.chainId);
    }
  }
  /**
   * Asserts the aggregator quote's `transactionData` embeds both the deposit proof calldata
   * and the Entrypoint address verbatim at the raw byte level.
   *
   * A compromised quote source could return a `transactionData` that routes the swap
   * output to an attacker instead of calling `Entrypoint.deposit()`. This check runs
   * before the quote is committed with the relayer (and before proof generation), so
   * any manipulation is caught before value is irreversibly committed.
   *
   * @throws {LiFiDepositCalldataNotFound} If the deposit calldata is absent from the transaction blob.
   * @throws {LiFiDepositTargetNotFound} If the Entrypoint address is absent.
   */
  assertDepositIsEmbeddedInQuote(lifiTransactionData, depositCallData, depositTargetAddress) {
    assertDepositCalldataEmbedded(lifiTransactionData, depositCallData, this.chainId);
    if (!this.swapChainAdapter.isAddressEmbeddedInCalldata(lifiTransactionData, depositTargetAddress)) {
      throw new LiFiDepositTargetNotFound(String(depositTargetAddress), this.chainId);
    }
  }
  /**
   * Asserts the relayer operates on the same chain as the pool.
   *
   * @throws {InvalidTransactParams} If chain IDs differ.
   */
  assertRelayerChainMatchesPool(relayerChainId) {
    if (relayerChainId !== this.chainId) {
      throw new InvalidTransactParams(
        `Relayer chain ${relayerChainId} does not match pool chain ${this.chainId}`
      );
    }
  }
  /**
   * Asserts the relayer-signed `amountSent` equals the caller's intended gross
   * withdrawal (the original, quote-independent `amount` passed to
   * `prepareReshieldQuote`) — preventing a relayer from inflating the pool
   * outflow and skimming the difference. `assertAmountSentMatchesAmountPlusFee`
   * (re-checked in `relayReshield`) only reconstitutes gross from `netAmount`,
   * which is itself derived from this same `amountSent` — it cannot anchor
   * `amountSent` to anything the relayer doesn't control, so this check against
   * the caller's own request is the one that actually does.
   *
   * @throws {InvalidTransactParams} If `amountSent` differs from the requested gross withdrawal.
   */
  assertGrossWithdrawal(committedQuote, amount) {
    if (BigInt(committedQuote.feeCommitment.amountSent) !== amount) {
      throw new InvalidTransactParams(
        `Committed amountSent ${committedQuote.feeCommitment.amountSent} does not match requested gross withdrawal ${amount}`,
        // The note being reshielded, not the output token it lands in.
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: {
            amountSent: BigInt(committedQuote.feeCommitment.amountSent),
            expected: amount
          }
        }
      );
    }
  }
  /**
   * Asserts the relayer-quoted `amountSent` equals `amount + feeAmount`.
   *
   * @throws {InvalidTransactParams} If `amountSent !== amount + feeAmount`.
   */
  assertAmountSentMatchesAmountPlusFee(amountSent, amount, feeAmount) {
    const expected = BigInt(amount) + BigInt(feeAmount);
    const actual = BigInt(amountSent);
    if (actual !== expected) {
      throw new InvalidTransactParams(
        `Relayer quote.amountSent ${actual} does not match caller amount + quote.feeAmount ${expected}`,
        // The note being reshielded, not the output token it lands in.
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: { amountSent: actual, expected }
        }
      );
    }
  }
  /**
   * Asserts the decoded routing's embedded `swapCalldata` byte-equals the
   * caller's swap calldata — so the relayer cannot substitute calldata that
   * redirects the swap output before the proof commits.
   *
   * @throws {InvalidTransactParams} If the calldata diverges.
   */
  assertSwapCalldataMatches(routing, swapCalldata) {
    if (routing.swapCalldata.toLowerCase() !== swapCalldata.toLowerCase()) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment swapCalldata ${routing.swapCalldata} does not match caller swapCalldata ${swapCalldata}`
      );
    }
  }
  /**
   * Asserts the relayer-quoted fee does not consume the whole withdrawal and
   * respects the Entrypoint's maxRelayFee when one is configured.
   *
   * @throws {InvalidTransactParams} If the fee is not below the withdrawal amount.
   * @throws {RelayFeeExceedsMax} If the fee exceeds a nonzero maxRelayFee.
   */
  assertFeeWithinBounds(feeAmount, amount, maxRelayFee) {
    const fee = BigInt(feeAmount);
    if (fee >= BigInt(amount)) {
      throw new InvalidTransactParams(
        `Relayer fee ${fee} consumes the entire withdrawal amount ${BigInt(amount)}`,
        // The fee comes out of the note being spent, so it is in that
        // token and not in the reshield's output token.
        {
          code: "relayFeeConsumesWithdrawal",
          side: "spent",
          values: { fee, amount: BigInt(amount) }
        }
      );
    }
    const maxFee = BigInt(maxRelayFee);
    if (maxFee > 0n && fee > maxFee) {
      throw new RelayFeeExceedsMax(fee.toString(), maxFee.toString());
    }
  }
  /**
   * Asserts the aggregator quote actually routes the requested tokens and chains.
   * Runs before the calldata is proof-bound.
   *
   * @throws {SwapQuoteMismatch} If any routed field differs from the request.
   */
  assertSwapQuoteMatchesRequest(quote, expected) {
    if (!this.swapChainAdapter.isSameToken(quote.fromTokenAddress, expected.fromToken)) {
      throw new SwapQuoteMismatch(
        "fromToken",
        String(expected.fromToken),
        String(quote.fromTokenAddress)
      );
    }
    if (!this.swapChainAdapter.isSameToken(quote.toTokenAddress, expected.toToken)) {
      throw new SwapQuoteMismatch(
        "toToken",
        String(expected.toToken),
        String(quote.toTokenAddress)
      );
    }
    if (quote.fromChainId !== expected.fromChainId) {
      throw new SwapQuoteMismatch(
        "fromChainId",
        String(expected.fromChainId),
        String(quote.fromChainId)
      );
    }
    if (quote.toChainId !== expected.toChainId) {
      throw new SwapQuoteMismatch(
        "toChainId",
        String(expected.toChainId),
        String(quote.toChainId)
      );
    }
  }
  /**
   * Asserts every reshield invariant on the relayer-signed routing tuple:
   * empty-address recipient sentinel, zero minOutputAmount/nativeGas, the
   * outputToken/dustRecipient/feeAmount (plus swapTarget/approvalAddress
   * when a swap quote is in scope) the caller expects, and the dustRescue
   * opt-in (or its all-zero absence).
   *
   * @throws {InvalidTransactParams} If any field diverges.
   */
  assertReshieldRouting(routing, expected) {
    if (!this.addressEqualityComparator.equals(routing.recipient, this.emptyAddress)) {
      throw new InvalidTransactParams(
        `Reshield routing recipient ${routing.recipient} must be the empty-address sentinel`
      );
    }
    if (routing.minOutputAmount !== 0n) {
      throw new InvalidTransactParams(
        `Reshield routing minOutputAmount ${routing.minOutputAmount} must be 0`
      );
    }
    if (routing.nativeGas !== 0n) {
      throw new InvalidTransactParams(
        `Reshield routing nativeGas ${routing.nativeGas} must be 0`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.outputToken, expected.outputToken)) {
      throw new InvalidTransactParams(
        `Routing outputToken ${routing.outputToken} does not match expected ${expected.outputToken}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.dustRecipient, expected.dustRecipient)) {
      throw new InvalidTransactParams(
        `Routing dustRecipient ${routing.dustRecipient} does not match expected ${expected.dustRecipient}`
      );
    }
    if (routing.feeAmount !== BigInt(expected.feeAmount)) {
      throw new InvalidTransactParams(
        `Routing feeAmount ${routing.feeAmount} does not match quote feeAmount ${expected.feeAmount}`
      );
    }
    if (routing.feeAmount > 0n && this.addressEqualityComparator.equals(routing.feeRecipient, this.emptyAddress)) {
      throw new InvalidTransactParams(
        `Routing feeRecipient is the empty-address sentinel while feeAmount ${routing.feeAmount} > 0 (the fee would be burned)`
      );
    }
    if (expected.swapTarget !== void 0 && !this.addressEqualityComparator.equals(routing.swapTarget, expected.swapTarget)) {
      throw new InvalidTransactParams(
        `Routing swapTarget ${routing.swapTarget} does not match aggregator transactionTo ${expected.swapTarget}`
      );
    }
    if (expected.approvalAddress !== void 0 && !this.addressEqualityComparator.equals(routing.approvalAddress, expected.approvalAddress)) {
      throw new InvalidTransactParams(
        `Routing approvalAddress ${routing.approvalAddress} does not match aggregator approvalAddress ${expected.approvalAddress}`
      );
    }
    const expectedDustRescueChainId = expected.dustRescue ? BigInt(expected.dustRescue.destinationChainId) : 0n;
    if (routing.dustRescue.chainId !== expectedDustRescueChainId) {
      throw new InvalidTransactParams(
        `Routing dustRescue.chainId ${routing.dustRescue.chainId} does not match expected ${expectedDustRescueChainId}`
      );
    }
    if (expected.dustRescue) {
      const { tokenId, recipientIdentifier } = expected.dustRescue;
      const isCanonical = recipientIdentifier.kind === "canonical";
      const expectedViewingPubKey = isCanonical ? recipientIdentifier.viewingPubKey : "0x";
      if (!this.addressEqualityComparator.equals(routing.dustRescue.tokenId, tokenId)) {
        throw new InvalidTransactParams(
          `Routing dustRescue.tokenId ${routing.dustRescue.tokenId} does not match expected ${tokenId}`
        );
      }
      if (routing.dustRescue.isCanonical !== isCanonical) {
        throw new InvalidTransactParams(
          `Routing dustRescue.isCanonical ${routing.dustRescue.isCanonical} does not match expected recipientIdentifier.kind`
        );
      }
      if (routing.dustRescue.spendingPubKey.toLowerCase() !== recipientIdentifier.spendingPubKey.toLowerCase()) {
        throw new InvalidTransactParams(
          "Routing dustRescue.spendingPubKey does not match expected"
        );
      }
      if (routing.dustRescue.viewingPubKey.toLowerCase() !== expectedViewingPubKey.toLowerCase()) {
        throw new InvalidTransactParams(
          "Routing dustRescue.viewingPubKey does not match expected"
        );
      }
    }
  }
};

// src/services/poolSessions/PoolSessionSwapDeposit.ts
var DESTINATION_GUARANTEE_MARGIN_BPS = 100n;
var ROUTER_BUDGET_SHARE_TOLERANCE_BPS = 50n;
function crossChainInputBudget(inputAmount) {
  const value = BigInt(inputAmount);
  if (value <= 0n) {
    throw new InvalidSwapAndDepositParams(
      `inputAmount must be positive for a cross-chain swap-and-deposit, got ${inputAmount}`
    );
  }
  return value.toString();
}
var PoolSessionSwapDeposit = class {
  yieldDepositTargets;
  ownerAddress;
  chainId;
  depositDelegate;
  swapAndDepositQuoteProvider;
  swapQuoteProvider;
  swapExecutor;
  entrypointInteractor;
  rpcInteractor;
  noteManager;
  poolVaultInteractor;
  relaySwapsAddress;
  nativeAssetAddress;
  emptyAddress;
  addressEqualityComparator;
  swapChainAdapter;
  sourceChain;
  logger;
  swapAndDepositParamsSchema;
  constructor(config, deps) {
    this.ownerAddress = config.ownerAddress;
    this.yieldDepositTargets = config.yieldDepositTargets ?? [];
    for (const target of this.yieldDepositTargets) {
      if (target.chainId !== config.chainId) {
        throw new InvalidPoolSessionConfig(
          `yield deposit target ${String(target.shareToken)} is bound to chain ${target.chainId}; this session is chain ${config.chainId}`
        );
      }
    }
    this.chainId = config.chainId;
    this.depositDelegate = config.depositDelegate;
    this.swapAndDepositQuoteProvider = config.swapAndDepositQuoteProvider;
    this.swapQuoteProvider = config.swapQuoteProvider;
    this.swapExecutor = config.swapExecutor;
    this.entrypointInteractor = config.entrypointInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.noteManager = config.noteManager;
    this.poolVaultInteractor = config.poolVaultInteractor;
    this.relaySwapsAddress = config.relaySwapsAddress;
    this.nativeAssetAddress = config.nativeAssetAddress;
    this.emptyAddress = config.emptyAddress;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.swapChainAdapter = config.swapChainAdapter;
    this.sourceChain = config.sourceChain;
    this.logger = deps?.logger;
    this.swapAndDepositParamsSchema = makeSwapAndDepositParamsSchema(config.addressSchema);
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.prepareSwapAndDeposit
   * @throws {InvalidSwapAndDepositParams} When params fail validation.
   * @throws {SwapAndDepositQuoteFailed} When the aggregator contract-calls quote fails.
   * @throws {UnallowedLiFiAddress} If transactionTo or approvalAddress is not in RelaySwaps.approvedRouters.
   * @throws {LiFiDepositCalldataNotFound} If the deposit proof calldata is not found verbatim in transactionData.
   * @throws {LiFiDepositTargetNotFound} If the Entrypoint address is not found in transactionData.
   * @throws {DestinationDepositUnaffordable} When the cross-chain deposit cost exceeds the bridge's guaranteed delivery (retry with the carried `affordableNoteValue` as depositAmount).
   * @throws {NativeDestinationDepositUnsupported} When a cross-chain deposit targets the plain native coin.
   * @throws {NativeSwapDepositUnavailable} When a same-chain native deposit cannot be composed as one executor transaction.
   */
  async prepareSwapAndDeposit(params) {
    const validated = this.swapAndDepositParamsSchema.safeParse(params);
    if (!validated.success) {
      throw new InvalidSwapAndDepositParams(validated.error.issues[0].message);
    }
    const { fromChainId, inputToken, depositToken, depositAmount, inputAmount, recipient } = params;
    if (params.fallbackAddress !== void 0 && this.addressEqualityComparator.equals(params.fallbackAddress, this.emptyAddress)) {
      throw new InvalidSwapAndDepositParams(
        "fallbackAddress must not be the empty-address sentinel (bridged funds would be unrecoverable on a failed destination deposit); omit it to default to the owner address"
      );
    }
    const isCrossChain = fromChainId !== this.chainId;
    if (isCrossChain && this.sourceChain?.chainId !== fromChainId) {
      throw new InvalidSwapAndDepositParams(
        `Cross-chain swap-and-deposit requires a sourceChain config matching fromChainId ${fromChainId} (pool chainId ${this.chainId}` + (this.sourceChain ? `, configured sourceChain ${this.sourceChain.chainId}` : `, no sourceChain configured`) + `). Set fromChainId to the pool chain for same-chain swaps.`
      );
    }
    this.logger?.info("Preparing swap-and-deposit", {
      fromChainId,
      inputToken,
      depositToken,
      depositAmount
    });
    const yieldTarget = this.yieldTargetFor(depositToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : depositToken;
    const depositResult = yieldTarget ? await yieldTarget.prepareSwapDeposit(
      BigInt(depositAmount),
      isCrossChain ? CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM : void 0,
      recipient
    ) : recipient ? await this.depositDelegate.prepareDepositFor({
      // Recipient first: a stray tokenId/value on it must never override the
      // deposit this swap is quoted and checked for.
      ...recipient,
      tokenId: depositToken,
      value: depositAmount
    }) : await this.depositDelegate.prepareDeposit({
      tokenId: depositToken,
      value: depositAmount
    });
    if (recipient && depositResult.pendingNote.isOwned) {
      throw new InvalidSwapAndDepositParams(
        "a deposit prepared for a recipient came back owned by this session"
      );
    }
    const assetConfig = await this.entrypointInteractor.getAssetConfig(depositToken);
    const vettingFeeBPS = BigInt(assetConfig.vettingFeeBPS);
    const depositValue = BigInt(depositAmount);
    const totalDepositCost = yieldTarget ? depositValue : depositValue + depositValue * vettingFeeBPS / 10000n;
    const isNativeEntrypointDeposit = !yieldTarget && this.addressEqualityComparator.equals(depositToken, this.nativeAssetAddress);
    if (isNativeEntrypointDeposit && isCrossChain) {
      throw new NativeDestinationDepositUnsupported(
        String(depositToken),
        totalDepositCost.toString()
      );
    }
    if (isNativeEntrypointDeposit) {
      return this.prepareExecutorSwapDeposit({
        inputToken,
        depositToken,
        outputToken: this.nativeAssetAddress,
        depositResult,
        totalDepositCost
      });
    }
    const quoteResult = await this.swapAndDepositQuoteProvider.getSwapAndDepositQuote({
      fromChainId,
      toChainId: this.chainId,
      fromToken: inputToken,
      toToken: swapOutputToken,
      fromAddress: this.ownerAddress,
      depositAmount: totalDepositCost.toString(),
      depositCalldata: depositResult.depositTx.data,
      poolAddress: depositResult.depositTx.to,
      // Cross-chain: if the destination deposit cannot execute, the aggregator delivers
      // the bridged tokens here instead. The user's own EOA exists on the destination,
      // so it is the natural default (unlike the relayer-mediated reshield flow).
      ...isCrossChain ? {
        fallbackAddress: params.fallbackAddress ?? this.ownerAddress,
        // The destination leg is a LayerZero compose that runs
        // Entrypoint.deposit — a Groth16 verification plus a tree
        // insert, 542k gas measured on Optimism (tx 0x4875629c…).
        // The aggregator's default budget is 300k, so every cross-chain
        // deposit reverted out of gas and the receiver recovered
        // the bridged funds to the wallet instead (status DONE/PARTIAL).
        // One flat budget for every destination call, see
        // CrossChainDestinationGas.ts.
        depositGasLimit: CROSS_CHAIN_DESTINATION_GAS_LIMIT,
        // fromAmount mode when the caller states its budget: the aggregator
        // routes the whole input, feeds depositAmount into the call,
        // surplus goes to fallbackAddress. Exact-out (toAmount) is
        // unsolvable through a bridge at small sizes (404 code 1003
        // for 2.4 USDC; fine from ~25 USDC), while fromAmount routes
        // the same 0.001 ETH cleanly. Mirrors the cross-chain reshield.
        ...inputAmount !== void 0 ? { netFromAmount: crossChainInputBudget(inputAmount) } : {}
      } : {}
    });
    if (!isCrossChain && this.swapExecutor && this.addressEqualityComparator.equals(quoteResult.transactionTo, this.swapExecutor.executor)) {
      this.logger?.info("Contract-calls quote targets the swap executor; composing it instead", {
        inputToken,
        depositToken
      });
      return this.prepareExecutorSwapDeposit({
        inputToken,
        depositToken,
        outputToken: swapOutputToken,
        depositResult,
        totalDepositCost
      });
    }
    this.assertQuoteRoutedAsRequested(quoteResult, {
      fromToken: inputToken,
      toToken: swapOutputToken,
      fromChainId,
      toChainId: this.chainId
    });
    await this.assertSwapTxTrusted(
      {
        transactionTo: quoteResult.transactionTo,
        approvalAddress: quoteResult.approvalAddress,
        transactionData: quoteResult.transactionData,
        depositCallData: depositResult.depositTx.data,
        depositTarget: depositResult.depositTx.to,
        pendingNote: depositResult.pendingNote,
        depositMsgValue: depositResult.depositTx.value,
        inputToken,
        estimatedInputAmount: bigintToHex(BigInt(quoteResult.fromAmount)),
        msgValue: quoteResult.transactionValue
      },
      isCrossChain
    );
    if (isCrossChain) {
      const destBudget = this.swapChainAdapter.getDestinationCallAmount(
        quoteResult.transactionData,
        depositResult.depositTx.data
      ) ?? (quoteResult.destinationCallAmount !== void 0 ? BigInt(quoteResult.destinationCallAmount) : void 0) ?? this.swapChainAdapter.getDestinationDeliveryBudget(quoteResult.transactionData);
      if (destBudget !== void 0 && totalDepositCost > destBudget) {
        const refitBudget = destBudget * (10000n - DESTINATION_GUARANTEE_MARGIN_BPS) / 10000n;
        const affordableNoteValue = yieldTarget ? refitBudget : refitBudget * 10000n / (10000n + vettingFeeBPS);
        throw new DestinationDepositUnaffordable(
          totalDepositCost.toString(),
          destBudget.toString(),
          `0x${affordableNoteValue.toString(16)}`
        );
      }
    }
    const approvalTxs = await this.buildInputTokenApprovalTxs(
      inputToken,
      bigintToHex(BigInt(quoteResult.fromAmount)),
      quoteResult.approvalAddress,
      isCrossChain
    );
    this.logger?.info("Swap-and-deposit prepared", {
      estimatedInputAmount: quoteResult.fromAmount,
      approvalAddress: quoteResult.approvalAddress
    });
    return {
      pendingNote: depositResult.pendingNote,
      inputToken,
      estimatedInputAmount: bigintToHex(BigInt(quoteResult.fromAmount)),
      inputAmountUSD: quoteResult.fromAmountUSD,
      depositAmountUSD: quoteResult.toAmountUSD,
      approvalAddress: quoteResult.approvalAddress,
      approvalTxs,
      approvalTx: approvalTxs[approvalTxs.length - 1] ?? null,
      transactionData: quoteResult.transactionData,
      transactionTo: quoteResult.transactionTo,
      msgValue: quoteResult.transactionValue,
      estimatedDuration: quoteResult.estimatedDuration,
      fromChainId,
      depositCallData: depositResult.depositTx.data,
      depositTarget: depositResult.depositTx.to,
      depositMsgValue: depositResult.depositTx.value
    };
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.executeSwapAndDeposit
   * @throws {UnexpectedTransactionTarget} When approvalTx targets the wrong token, selector, or spender, or an executor transaction's decoded arguments differ from the validated deposit.
   * @throws {PoolSessionSwapDepositBaseError} When a submitted transaction reverts.
   */
  async executeSwapAndDeposit(result) {
    const isCrossChain = result.fromChainId !== this.chainId;
    if (isCrossChain && this.sourceChain?.chainId !== result.fromChainId) {
      throw new InvalidSwapAndDepositParams(
        `Prepared result targets chain ${result.fromChainId} but no matching sourceChain is configured (pool chainId ${this.chainId}).`
      );
    }
    await this.assertSwapTxTrusted(
      {
        transactionTo: result.transactionTo,
        approvalAddress: result.approvalAddress,
        transactionData: result.transactionData,
        depositCallData: result.depositCallData,
        depositTarget: result.depositTarget,
        pendingNote: result.pendingNote,
        depositMsgValue: result.depositMsgValue,
        inputToken: result.inputToken,
        estimatedInputAmount: result.estimatedInputAmount,
        msgValue: result.msgValue,
        depositCallValue: result.depositCallValue
      },
      isCrossChain
    );
    const sendTransaction = isCrossChain ? (tx) => this.sourceChain.walletInteractor.sendTransaction(tx) : (tx) => this.entrypointInteractor.submitTransaction(tx);
    const rpc = isCrossChain ? this.sourceChain.rpcInteractor : this.rpcInteractor;
    const approvals = [
      ...result.approvalTxs ?? [],
      ...result.approvalTx ? [result.approvalTx] : []
    ].filter(
      (tx, i, all) => all.findIndex(
        (o) => this.addressEqualityComparator.equals(o.to, tx.to) && o.data === tx.data && o.value === tx.value
      ) === i
    );
    for (const approvalTx of approvals) {
      this.assertApprovalTx(
        approvalTx,
        result.inputToken,
        result.approvalAddress,
        result.estimatedInputAmount,
        isCrossChain
      );
    }
    for (const approvalTx of approvals) {
      const approvalHash = await sendTransaction(approvalTx);
      const approvalReceipt = await rpc.waitForTransactionReceipt(approvalHash);
      if (!approvalReceipt.status) {
        throw new PoolSessionSwapDepositBaseError(
          "Input token approval transaction reverted"
        );
      }
    }
    const swapDepositTx = {
      to: result.transactionTo,
      data: result.transactionData,
      value: result.msgValue
    };
    const txHash = await sendTransaction(swapDepositTx);
    const txReceipt = await rpc.waitForTransactionReceipt(txHash);
    if (!isCrossChain && txReceipt.status && result.pendingNote.isOwned) {
      await this.persistDepositNote(result, txReceipt);
    }
    return txReceipt;
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.swapAndDeposit
   */
  async swapAndDeposit(params) {
    const result = await this.prepareSwapAndDeposit(params);
    return this.executeSwapAndDeposit(result);
  }
  /**
   * Same-chain swap into a deposit, as one executor transaction the session composes itself:
   * an ordinary aggregator swap of `inputToken` into `outputToken`, paid to the executor and
   * used unchanged, then the deposit call handed exactly `callValue` of `outputToken` (the
   * native coin as the call's value, an ERC-20 as an executor approval the deposit target
   * pulls). The quote is exact-out on `totalDepositCost` grossed up for slippage, and its
   * guaranteed minimum must still cover that cost; the executor returns any surplus to the
   * owner. The aggregator never sees the deposit calldata.
   *
   * Two callers. A plain native-coin Entrypoint deposit always comes here (no contract-calls
   * quote can send its exact value). Any other same-chain deposit comes here only when the
   * aggregator's contract-calls quote itself targets the executor, which it does for a
   * native-coin INPUT: that transaction is the aggregator's own executor call, which the
   * session never signs (see `assertSwapTxTrusted`), so it is rebuilt in the session's own
   * fully-decoded layout instead. A native input rides as the transaction's value and needs
   * no approval at all.
   *
   * @throws {NativeSwapDepositUnavailable} If no executor or swap quote provider is configured,
   *   the input is already the output, the deposit call's value does not fit its output kind,
   *   the swap does not pay the executor, or its guaranteed output is below the deposit cost.
   *   (A native input's swap is sent exactly `fromAmount`; a quote that needed another value
   *   would revert on chain, never spend more.)
   * @throws {SwapQuoteMismatch} If the quote routes different tokens or chains than requested.
   * @throws {UnallowedLiFiAddress} If the swap, its approval address, the executor or its
   *   proxy is not in RelaySwaps.approvedRouters.
   */
  async prepareExecutorSwapDeposit(args) {
    const { inputToken, depositToken, outputToken, depositResult, totalDepositCost } = args;
    const refuse = (reason) => {
      throw new NativeSwapDepositUnavailable(String(depositToken), totalDepositCost.toString(), reason);
    };
    const executor = this.swapExecutor;
    if (!executor || !this.swapQuoteProvider) {
      return refuse(`no swap executor is configured for chain ${this.chainId}`);
    }
    const composed = await composeExecutorSwapThenCall(
      this.executorCallContext(executor),
      this.swapQuoteProvider,
      {
        inputToken,
        outputToken,
        callTarget: depositResult.depositTx.to,
        callData: depositResult.depositTx.data,
        depositValue: BigInt(depositResult.depositTx.value ?? "0x0"),
        totalDepositCost,
        receiver: this.ownerAddress
      },
      refuse
    );
    const { transactionData, inputAmount, callValue, quote } = composed;
    const nativeInput = this.swapChainAdapter.isSameToken(inputToken, this.nativeAssetAddress);
    const nativeOutput = this.swapChainAdapter.isSameToken(outputToken, this.nativeAssetAddress);
    const msgValue = nativeInput ? bigintToHex(inputAmount) : "0x0";
    await this.assertSwapTxTrusted(
      {
        transactionTo: executor.executor,
        approvalAddress: executor.erc20Proxy,
        transactionData,
        depositCallData: depositResult.depositTx.data,
        depositTarget: depositResult.depositTx.to,
        pendingNote: depositResult.pendingNote,
        depositMsgValue: depositResult.depositTx.value,
        inputToken,
        estimatedInputAmount: bigintToHex(inputAmount),
        msgValue,
        depositCallValue: bigintToHex(callValue)
      },
      false
    );
    const approvalTxs = await this.buildInputTokenApprovalTxs(
      inputToken,
      bigintToHex(inputAmount),
      executor.erc20Proxy,
      false
    );
    this.logger?.info("Executor swap-and-deposit prepared", {
      estimatedInputAmount: quote.fromAmount,
      guaranteedOutput: quote.toAmountMin,
      nativeInput,
      nativeOutput,
      callValue: callValue.toString()
    });
    return {
      pendingNote: depositResult.pendingNote,
      inputToken,
      estimatedInputAmount: bigintToHex(inputAmount),
      inputAmountUSD: quote.fromAmountUSD,
      depositAmountUSD: quote.toAmountUSD,
      approvalAddress: executor.erc20Proxy,
      approvalTxs,
      approvalTx: approvalTxs[approvalTxs.length - 1] ?? null,
      transactionData,
      transactionTo: executor.executor,
      msgValue,
      estimatedDuration: quote.estimatedDuration,
      fromChainId: this.chainId,
      depositCallData: depositResult.depositTx.data,
      depositTarget: depositResult.depositTx.to,
      depositMsgValue: depositResult.depositTx.value,
      depositCallValue: bigintToHex(callValue)
    };
  }
  /**
   * Re-anchors a swap transaction's trust to on-chain / session-held values: the aggregator's
   * `transactionTo` and `approvalAddress` must be approved routers on the executing
   * chain, the embedded deposit target must be THIS session's Entrypoint (not a value
   * trusted from the passed object), and the deposit calldata must be byte-embedded in
   * `transactionData`. Run at both prepare and execute so a tampered result is rejected
   * before signing.
   * The aggregator's swap executor runs arbitrary calls for anyone, so substring checks prove
   * nothing about an executor transaction: one is accepted only as the session's own composed
   * same-chain deposit, decoded and pinned argument-by-argument, and the user never approves
   * the executor itself (anyone could spend that allowance, e.g. after the swap reverts).
   *
   * @throws {UnallowedLiFiAddress} If transactionTo/approvalAddress is not on the allowlist.
   * @throws {UnexpectedTransactionTarget} If depositTarget is not the session's Entrypoint.
   * @throws {LiFiDepositCalldataNotFound} If the deposit calldata is absent from transactionData.
   * @throws {LiFiDepositTargetNotFound} If the Entrypoint address is absent from transactionData.
   * @throws {UnexpectedTransactionTarget} If the transaction calls a swap executor other than as
   *   the composed same-chain deposit, its approval spender is a swap executor, or executor
   *   arguments differ from the validated deposit.
   * @throws {UnallowedLiFiAddress} If an executor swap leg is not on the allowlist.
   */
  async assertSwapTxTrusted(tx, isCrossChain) {
    const allowlist = this.selectAllowlist(isCrossChain);
    await allowlist.swapChainAdapter.assertRoutingLayoutMatches(
      allowlist.relaySwapsAddress,
      isCrossChain ? this.sourceChain.chainId : this.chainId
    );
    await this.assertLiFiAddressAllowed(tx.transactionTo, "transactionTo", allowlist);
    await this.assertLiFiAddressAllowed(tx.approvalAddress, "approvalAddress", allowlist);
    const sessionEntrypoint = this.entrypointInteractor.getAddress();
    const yieldTarget = this.yieldTargetFor(tx.pendingNote.tokenId);
    const routerTarget = yieldTarget && this.addressEqualityComparator.equals(tx.depositTarget, yieldTarget.router) ? yieldTarget : void 0;
    if (!this.addressEqualityComparator.equals(tx.depositTarget, sessionEntrypoint) && !routerTarget) {
      throw new UnexpectedTransactionTarget(
        `Deposit target ${tx.depositTarget} is not the session Entrypoint or the configured router for the output share.`
      );
    }
    if (routerTarget) {
      routerTarget.assertDepositMatches({
        depositTx: {
          to: tx.depositTarget,
          data: tx.depositCallData,
          value: tx.depositMsgValue ?? "0x0"
        },
        pendingNote: tx.pendingNote
      });
    }
    this.assertDepositIsEmbeddedInQuote(tx.transactionData, tx.depositCallData, tx.depositTarget);
    const executor = isCrossChain ? void 0 : this.swapExecutor;
    if (executor && this.addressEqualityComparator.equals(tx.approvalAddress, executor.executor)) {
      throw new UnexpectedTransactionTarget(
        `approval spender ${tx.approvalAddress} is a swap executor; anyone could spend an allowance granted to it`
      );
    }
    if (executor && this.addressEqualityComparator.equals(tx.transactionTo, executor.executor)) {
      if (await allowlist.swapChainAdapter.isSwapExecutor(tx.approvalAddress)) {
        throw new UnexpectedTransactionTarget(
          `approval spender ${tx.approvalAddress} is a swap executor; anyone could spend an allowance granted to it`
        );
      }
      await this.assertSwapThenCallMatches(tx, executor);
      return;
    }
    await assertNoSwapExecutor(allowlist.swapChainAdapter, tx);
  }
  /**
   * Pins every executor argument to an explicit expected value before signing, through the one
   * validator every executor flow shares: the owner as receiver, the input and its exact
   * amount, the token the deposit needs as output, the exact validated deposit call, and the
   * exact amount that call is handed. That amount is the deposit's own value for the native
   * coin. For an ERC-20 it is the composed `depositCallValue`, and for an Entrypoint deposit
   * also the note value plus the vetting fee read from the Entrypoint, so the result object
   * alone cannot move it.
   *
   * @throws {UnexpectedTransactionTarget} If executor arguments differ from the validated transaction.
   * @throws {UnallowedLiFiAddress} If a swap-leg address is not approved on-chain.
   */
  async assertSwapThenCallMatches(tx, executor) {
    const yieldTarget = this.yieldTargetFor(tx.pendingNote.tokenId);
    const outputToken = yieldTarget ? yieldTarget.fundingToken : tx.pendingNote.tokenId;
    const nativeOutput = this.swapChainAdapter.isSameToken(outputToken, this.nativeAssetAddress);
    const depositMsgValue = BigInt(tx.depositMsgValue ?? "0x0");
    let callValue;
    if (nativeOutput) {
      callValue = depositMsgValue;
    } else {
      if (depositMsgValue !== 0n || tx.depositCallValue === void 0) {
        throw new UnexpectedTransactionTarget(
          `executor ERC-20 deposit must name the amount it hands the call and carry no native value (value ${depositMsgValue})`
        );
      }
      callValue = BigInt(tx.depositCallValue);
      if (this.addressEqualityComparator.equals(tx.depositTarget, this.entrypointInteractor.getAddress())) {
        const { vettingFeeBPS } = await this.entrypointInteractor.getAssetConfig(tx.pendingNote.tokenId);
        const noteValue = BigInt(tx.pendingNote.value);
        const depositCost = noteValue + noteValue * BigInt(vettingFeeBPS) / 10000n;
        if (callValue !== depositCost) {
          throw new UnexpectedTransactionTarget(
            `executor deposit amount ${callValue} does not match the deposit cost ${depositCost}`
          );
        }
      }
    }
    if (callValue === 0n) {
      throw new UnexpectedTransactionTarget("executor deposit call is handed nothing");
    }
    if (yieldTarget && this.addressEqualityComparator.equals(tx.depositTarget, yieldTarget.router)) {
      await this.assertRouterCallValueTrusted(yieldTarget, tx, callValue);
    }
    await assertExecutorCallMatches(this.executorCallContext(executor), tx, {
      receiver: this.ownerAddress,
      inputToken: tx.inputToken,
      inputAmount: BigInt(tx.estimatedInputAmount),
      outputToken,
      call: { target: tx.depositTarget, data: tx.depositCallData },
      callValue,
      msgValue: BigInt(tx.msgValue ?? "0x0")
    });
  }
  /**
   * A router deposit's funding budget is not in the note, so the amount the call is handed is
   * anchored on chain instead: it must be the cap the router calldata encodes, and the shares
   * that amount buys at the router's current rate must not exceed the note's shares by more than
   * {@link ROUTER_BUDGET_SHARE_TOLERANCE_BPS}. Tampering the result, the router calldata and the
   * executor calldata together to hand the router more is therefore still refused.
   *
   * @throws {InvalidTransactParams} If the router calldata's cap is not `callValue`.
   * @throws {UnexpectedTransactionTarget} If `callValue` buys more shares than the note holds.
   */
  async assertRouterCallValueTrusted(yieldTarget, tx, callValue) {
    yieldTarget.assertDepositMatches(
      {
        depositTx: {
          to: tx.depositTarget,
          data: tx.depositCallData,
          value: tx.depositMsgValue ?? "0x0"
        },
        pendingNote: tx.pendingNote
      },
      callValue
    );
    const noteShares = BigInt(tx.pendingNote.value);
    const { shares } = await yieldTarget.sizeSharesForBudget(callValue);
    const maxShares = noteShares + noteShares * ROUTER_BUDGET_SHARE_TOLERANCE_BPS / 10000n;
    if (shares > maxShares) {
      throw new UnexpectedTransactionTarget(
        `executor router budget ${callValue} buys ${shares} shares, more than the note's ${noteShares}`
      );
    }
  }
  /** The shared executor-call context, vetting against this pool chain's RelaySwaps allowlist. */
  executorCallContext(executor) {
    const allowlist = this.selectAllowlist(false);
    return {
      swapChainAdapter: this.swapChainAdapter,
      addressEqualityComparator: this.addressEqualityComparator,
      executor,
      nativeAssetAddress: this.nativeAssetAddress,
      chainId: this.chainId,
      assertAllowed: (address, role) => this.assertLiFiAddressAllowed(address, role, allowlist)
    };
  }
  /**
   * Selects the RelaySwaps allowlist to vet against: the source chain's for cross-chain
   * (where the swap tx executes), the pool chain's for same-chain.
   */
  selectAllowlist(isCrossChain) {
    return isCrossChain ? {
      relaySwapsAddress: this.sourceChain.relaySwapsAddress,
      swapChainAdapter: this.sourceChain.swapChainAdapter
    } : {
      relaySwapsAddress: this.relaySwapsAddress,
      swapChainAdapter: this.swapChainAdapter
    };
  }
  /**
   * Asserts the given aggregator quote address is approved in RelaySwaps.approvedRouters on
   * the chain the swap transaction executes on.
   *
   * @throws {UnallowedLiFiAddress} If the address is not approved on-chain.
   */
  async assertLiFiAddressAllowed(address, role, allowlist) {
    const approved = await allowlist.swapChainAdapter.isApprovedRouter(
      address,
      allowlist.relaySwapsAddress
    );
    if (!approved) {
      throw new UnallowedLiFiAddress(String(address), role, this.chainId);
    }
  }
  /**
   * Asserts the aggregator routed the exact chains and tokens the quote was requested for. The
   * response echoes `fromChainId`/`toChainId`/`fromTokenAddress`/`toTokenAddress`; a
   * mismatch means the quote provider (buggy or compromised) routed somewhere other
   * than the caller intended.
   *
   * @throws {SwapQuoteMismatch} If any routed chain or token differs from the request.
   */
  assertQuoteRoutedAsRequested(quote, expected) {
    if (!this.swapChainAdapter.isSameToken(quote.fromTokenAddress, expected.fromToken)) {
      throw new SwapQuoteMismatch(
        "fromToken",
        String(expected.fromToken),
        String(quote.fromTokenAddress)
      );
    }
    if (!this.swapChainAdapter.isSameToken(quote.toTokenAddress, expected.toToken)) {
      throw new SwapQuoteMismatch(
        "toToken",
        String(expected.toToken),
        String(quote.toTokenAddress)
      );
    }
    if (quote.fromChainId !== expected.fromChainId) {
      throw new SwapQuoteMismatch(
        "fromChainId",
        String(expected.fromChainId),
        String(quote.fromChainId)
      );
    }
    if (quote.toChainId !== expected.toChainId) {
      throw new SwapQuoteMismatch(
        "toChainId",
        String(expected.toChainId),
        String(quote.toChainId)
      );
    }
  }
  /**
   * Asserts the aggregator quote's `transactionData` embeds both the deposit proof calldata
   * and the Entrypoint address verbatim at the raw byte level.
   *
   * A compromised quote source could return a `transactionData` that routes the swap
   * output to an attacker instead of calling `Entrypoint.deposit()`. This check runs
   * before the quote is returned for signing, ensuring what gets proof-bound actually
   * deposits into the pool.
   *
   * @throws {LiFiDepositCalldataNotFound} If the deposit calldata is absent from the transaction blob.
   * @throws {LiFiDepositTargetNotFound} If the Entrypoint address is absent.
   */
  assertDepositIsEmbeddedInQuote(quoteTransactionData, depositCallData, depositTargetAddress) {
    assertDepositCalldataEmbedded(quoteTransactionData, depositCallData, this.chainId);
    if (!this.swapChainAdapter.isAddressEmbeddedInCalldata(quoteTransactionData, depositTargetAddress)) {
      throw new LiFiDepositTargetNotFound(String(depositTargetAddress), this.chainId);
    }
  }
  /**
   * Validates a prepared token approval before signing: it must target `inputToken`,
   * name `expectedSpender` (the aggregator's router) as the spender, and not
   * approve more than `expectedAmount` (the aggregator-estimated input). The spender check is
   * the load-bearing one — the router is separately allowlist-checked — but the amount
   * bound caps blast radius so a corrupted result cannot silently grant an unbounded
   * allowance to an otherwise-approved router.
   *
   * @throws {UnexpectedTransactionTarget} On token, spender, or excess-amount mismatch.
   */
  assertApprovalTx(approvalTx, inputToken, expectedSpender, expectedAmount, isCrossChain) {
    const adapter = isCrossChain ? this.sourceChain.swapChainAdapter : this.swapChainAdapter;
    if (adapter.isSameToken(inputToken, this.nativeAssetAddress)) {
      throw new UnexpectedTransactionTarget("a native-coin input takes no approval transaction");
    }
    const approvalValue = BigInt(approvalTx.value ?? "0x0");
    if (approvalValue !== 0n) {
      throw new UnexpectedTransactionTarget(`approval transaction carries ${approvalValue} native value`);
    }
    const parsed = adapter.parseApprovalTx(approvalTx);
    if (!this.addressEqualityComparator.equals(parsed.target, inputToken)) {
      throw new UnexpectedTransactionTarget(
        `approval target ${parsed.target} does not match input token ${inputToken}`
      );
    }
    if (!this.addressEqualityComparator.equals(parsed.spender, expectedSpender)) {
      throw new UnexpectedTransactionTarget(
        `approval spender ${parsed.spender} does not match expected router ${expectedSpender}`
      );
    }
    if (parsed.amount > BigInt(expectedAmount)) {
      throw new UnexpectedTransactionTarget(
        `approval amount ${parsed.amount} exceeds the estimated input ${BigInt(expectedAmount)}`
      );
    }
  }
  /**
   * Builds a token-approval tx for the input token to the aggregator's approval address, via
   * the chain-specific swapChainAdapter (same-chain, or the source chain's for cross-chain).
   * Unlike the regular deposit flow (which approves to the entrypoint), swap-and-deposit
   * approves to the aggregator's router so it can pull tokens for the swap.
   *
   * @param token - The input token address.
   * @param amount - The amount to approve (hex-encoded).
   * @param spender - The aggregator's approval address.
   * @param isCrossChain - Whether to build against the source chain's adapter instead of this
   *   session's own.
   * @returns The approval transactions to submit in order — empty when none is needed (native
   *   asset, or the adapter finds an existing allowance already covers `amount`).
   */
  async buildInputTokenApprovalTxs(token, amount, spender, isCrossChain) {
    if (this.addressEqualityComparator.equals(token, this.nativeAssetAddress)) {
      return [];
    }
    const adapter = isCrossChain ? this.sourceChain.swapChainAdapter : this.swapChainAdapter;
    return adapter.buildTokenApprovalTxs({ token, owner: this.ownerAddress, spender, amount });
  }
  /** The configured yield-share deposit target whose share is `depositToken`, if any. */
  yieldTargetFor(depositToken) {
    return yieldSwapDepositTargetFor(
      this.yieldDepositTargets,
      depositToken,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
  }
  /**
   * Persists the deposit note after a successful on-chain transaction.
   * Mirrors the note persistence logic from {@link PoolSessionDeposit.executeDeposit}.
   *
   * @param result - The prepared swap-and-deposit result containing the pending note.
   * @param txReceipt - The confirmed transaction receipt.
   */
  async persistDepositNote(result, txReceipt) {
    const blockTimestamp = await resolveCommitmentTimestamp(
      this.poolVaultInteractor,
      result.pendingNote.commitment,
      { logger: this.logger }
    );
    if (blockTimestamp === null) {
      this.logger?.warn(
        "Swap-and-deposit succeeded but commitment timestamp could not be resolved; note not persisted locally \u2014 discoverNotes() will recover it",
        {
          commitment: result.pendingNote.commitment,
          txHash: txReceipt.txHash
        }
      );
      return;
    }
    this.noteManager.addNote({
      ...result.pendingNote,
      noteSecret: result.pendingNote.noteSecret,
      status: "PENDING" /* PENDING */,
      createdAtBlock: blockTimestamp,
      spentAtBlock: null,
      txHash: txReceipt.txHash
    });
  }
};

// src/services/poolSessions/PoolSessionReshieldCrosschain.ts
var ETHEREUM_MAINNET_CHAIN_ID = 1;
var RELAYER_CAPS_TTL_MS = 5 * 6e4;
var B2_SWAP_VALUE_HEADROOM_BPS = 12000n;
var B2_RESIZE_ATTEMPTS = 3;
var B2_GAS_SWAP_OUT_HEADROOM_BPS = 10500n;
var B2_GAS_SWAP_MAX_INPUT_SLACK_BPS = 10100n;
var B2_ESTIMATE_MAINNET_RESERVE_BPS = 300n;
var DESTINATION_GUARANTEE_MARGIN_BPS2 = 100n;
var ESTIMATE_PROBE_CALLDATA = "0xd3f0f1de" + "00".repeat(64);
var NATIVE_FEE_HEADROOM_BPS = 10200n;
var NATIVE_FEE_BUDGET_MARGIN_BPS = 2n;
function nativeFeeFundedFromAmount(quotedValue, quotedFrom, netSwapAmount) {
  const nativeFee = quotedValue > quotedFrom ? quotedValue - quotedFrom : quotedValue - netSwapAmount;
  if (nativeFee <= 0n) return void 0;
  const reserved = nativeFee * NATIVE_FEE_HEADROOM_BPS / 10000n + netSwapAmount * NATIVE_FEE_BUDGET_MARGIN_BPS / 10000n;
  const reduced = netSwapAmount - reserved;
  return reduced > 0n ? reduced : void 0;
}
function unfundableNativeValue(required, netSwapAmount, tool) {
  return new InvalidTransactParams(
    `This route needs ${required.toString()} wei of native msg.value${tool ? ` (via ${tool})` : ""}, which the relayer's swap contract can only forward up to ${netSwapAmount.toString()} wei of. Nothing was signed or spent. Try a different destination or asset.`
  );
}
function b2QuoteDrift(comparator, requoted, sizedFrom, swapValue) {
  if (!comparator.equals(requoted.transactionTo, sizedFrom.transactionTo)) {
    return `router ${String(requoted.transactionTo)} != ${String(sizedFrom.transactionTo)}`;
  }
  if (!comparator.equals(requoted.approvalAddress, sizedFrom.approvalAddress)) {
    return `approval ${String(requoted.approvalAddress)} != ${String(sizedFrom.approvalAddress)}`;
  }
  const value = BigInt(requoted.transactionValue ?? "0x0");
  if (value > swapValue) return `native fee ${value} > sized swapValue ${swapValue}`;
  return void 0;
}
var PoolSessionReshieldCrosschain = class {
  chainId;
  destinationChainId;
  destinationChainType;
  core;
  relayerInteractor;
  rpcInteractor;
  entrypointInteractor;
  destinationEntrypointInteractor;
  addressEqualityComparator;
  emptyAddress;
  nativeAssetAddress;
  swapQuoteProvider;
  swapAndDepositQuoteProvider;
  swapChainAdapter;
  destinationYieldDepositTargets;
  yieldWrappers;
  /** Per-relayer caps keyed by {@link relayerCapsKey}; seeded from `relayerChainDetails`. */
  relayerCapsCache = /* @__PURE__ */ new Map();
  /** The destination chain's `destinationCallsSupported` from a seeded `relayerChainDetails` entry. */
  seededDestinationCallsSupported;
  /** The destination chain's `destinationCallsSupported` per relayer URL, from `/v1/details`. */
  destinationCallsCache = /* @__PURE__ */ new Map();
  logger;
  constructor(config, deps) {
    this.chainId = config.chainId;
    this.destinationChainId = config.destinationChainId;
    this.destinationChainType = config.destinationChainType;
    this.core = config.core;
    this.relayerInteractor = config.relayerInteractor;
    this.rpcInteractor = config.rpcInteractor;
    this.entrypointInteractor = config.entrypointInteractor;
    this.destinationEntrypointInteractor = config.destinationEntrypointInteractor;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.emptyAddress = config.emptyAddress;
    this.nativeAssetAddress = config.nativeAssetAddress;
    this.swapQuoteProvider = config.swapQuoteProvider;
    this.swapAndDepositQuoteProvider = config.swapAndDepositQuoteProvider;
    this.swapChainAdapter = config.swapChainAdapter;
    this.yieldWrappers = config.yieldWrappers ?? [];
    this.destinationYieldDepositTargets = config.destinationYieldDepositTargets ?? [];
    for (const target of this.destinationYieldDepositTargets) {
      if (target.chainId !== config.destinationChainId) {
        throw new InvalidPoolSessionConfig(
          `destination yield deposit target ${String(target.shareToken)} is bound to chain ${target.chainId}; the destination is chain ${config.destinationChainId}`
        );
      }
    }
    for (const details of config.relayerChainDetails ?? []) {
      this.cacheRelayerCaps(details);
    }
    this.seededDestinationCallsSupported = config.relayerChainDetails?.find(
      (details) => details.id === config.destinationChainId && details.type === config.destinationChainType
    )?.destinationCallsSupported;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.estimateReshieldCrosschainAmount
   * @throws {InvalidTransactParams} When swapQuoteProvider is not configured, `toChainId` does not match the configured destination, or the fee exceeds the amount.
   * @throws {DestinationCallsUnsupported} When the destination chain's relayer reports `destinationCallsSupported: false`.
   * @throws {AssetNotSupported} When the output token is not enabled on the destination Entrypoint.
   * @throws {RelayFeeExceedsMax} When the relayer fee exceeds the Entrypoint maxRelayFee.
   * @throws {DepositBelowMinimum} When the computed note value is below the destination Entrypoint minimum.
   * @throws {SwapQuoteMismatch} When the aggregator quote routes different tokens/chains than requested.
   */
  async estimateReshieldCrosschainAmount(params) {
    if (!this.swapQuoteProvider) {
      throw new InvalidTransactParams(
        "swapQuoteProvider must be configured to use estimateReshieldCrosschainAmount()"
      );
    }
    this.assertDestinationChainMatches(params.toChainId, params.toChainType);
    await this.assertDestinationAcceptsCalls(params.relayerInfo);
    const {
      relayerInfo,
      amount,
      tokenId,
      outputToken,
      fallbackAddress,
      dustRecipient,
      slippage,
      denyExchanges
    } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const routingOutputToken = yieldTarget ? this.nativeAssetAddress : outputToken;
    const effectiveDustRecipient = dustRecipient ?? relayerInfo.address;
    if (fallbackAddress !== void 0 && this.addressEqualityComparator.equals(fallbackAddress, this.emptyAddress)) {
      throw new InvalidTransactParams(
        "fallbackAddress must not be the empty-address sentinel (bridged funds would be unrecoverable on a failed destination deposit); omit it to default to the relayer address"
      );
    }
    const effectiveFallbackAddress = fallbackAddress ?? relayerInfo.address;
    const [outputConfig, inputConfig] = await Promise.all([
      this.destinationEntrypointInteractor.getAssetConfig(outputToken),
      this.entrypointInteractor.getAssetConfig(tokenId)
    ]);
    if (!outputConfig.enabled) {
      throw new AssetNotSupported(String(outputToken));
    }
    const prelimQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      // no source-chain recipient — output re-deposits via contractCalls
      fallbackAddress: effectiveFallbackAddress,
      minOutputAmount: "0",
      dustRecipient: effectiveDustRecipient,
      commit: false,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length
    });
    this.assertFeeWithinBounds(prelimQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const feeAmount = BigInt(prelimQuote.feeAmount);
    const netShares = BigInt(amount) - feeAmount;
    const wrapper = yieldWrapperFor(
      this.yieldWrappers,
      tokenId,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
    const swapInputToken = wrapper ? wrapper.underlying : tokenId;
    if (wrapper) {
      await assertZapApproved(
        this.swapChainAdapter,
        relayerInfo.processorAddress,
        tokenId,
        wrapper
      );
    }
    const netSwapAmount = wrapper ? await previewRedeemNet(wrapper, netShares) : netShares;
    const swapEstimate = await this.swapQuoteProvider.getSwapQuote({
      fromChainId: relayerInfo.chainId,
      toChainId: this.destinationChainId,
      fromToken: swapInputToken,
      toToken: swapOutputToken,
      fromAddress: relayerInfo.processorAddress,
      amount: netSwapAmount.toString(),
      amountType: "from",
      slippage,
      denyExchanges
    });
    this.assertSwapQuoteMatchesRequest(swapEstimate, {
      fromToken: swapInputToken,
      toToken: swapOutputToken,
      fromChainId: relayerInfo.chainId,
      toChainId: this.destinationChainId
    });
    const estimatedMinOutput = BigInt(swapEstimate.toAmountMin);
    const cappedMinOutput = capBridgeOutputToInput(estimatedMinOutput, netSwapAmount, swapEstimate);
    const b2Reserved = this.destinationChainId === ETHEREUM_MAINNET_CHAIN_ID ? cappedMinOutput * (10000n - B2_ESTIMATE_MAINNET_RESERVE_BPS) / 10000n : cappedMinOutput;
    let safeMinOutput = b2Reserved * 98n / 100n;
    const depositTarget = yieldTarget ? yieldTarget.router : this.destinationEntrypointInteractor.getAddress();
    const probe = await this.probeDestinationGuarantee({
      relayerInfo,
      swapInputToken,
      swapOutputToken,
      netSwapAmount,
      requestedDepositCost: safeMinOutput,
      depositTarget,
      fallbackAddress: effectiveFallbackAddress,
      slippage,
      denyExchanges
    });
    let guaranteed = probe?.budget;
    let reportedFeeAmount = prelimQuote.feeAmount;
    let reportedNetSwapAmount = netSwapAmount;
    const isNativeInput = this.addressEqualityComparator.equals(tokenId, this.nativeAssetAddress);
    if (probe && !isNativeInput && BigInt(probe.transactionValue ?? "0x0") > 0n) {
      let sizedAgainst = probe;
      let reduced;
      let mainLegBudget;
      for (let attempt = 1; ; attempt++) {
        const b2 = await this.sizeB2GasSwap({
          transactionValue: sizedAgainst.transactionValue,
          tokenId: swapInputToken,
          relayerInfo,
          mainSwapTarget: sizedAgainst.transactionTo,
          mainApprovalAddress: sizedAgainst.approvalAddress,
          slippage,
          denyExchanges
        });
        const b2FeeQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
          asset: tokenId,
          amount: BigInt(amount).toString(),
          outputToken: routingOutputToken,
          recipient: this.emptyAddress,
          fallbackAddress: effectiveFallbackAddress,
          minOutputAmount: "0",
          dustRecipient: effectiveDustRecipient,
          commit: false,
          // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
          inputs: params.inputCommitments?.length,
          swapValue: b2.swapValue.toString(),
          gasSwapMaxInput: b2.gasSwapMaxInput.toString(),
          gasSwapCalldata: b2.gasSwapCalldata
        });
        this.assertFeeWithinBounds(b2FeeQuote.feeAmount, amount, inputConfig.maxRelayFee);
        reportedFeeAmount = b2FeeQuote.feeAmount;
        const b2NetShares = BigInt(amount) - BigInt(b2FeeQuote.feeAmount);
        const b2NetUnderlying = wrapper ? await previewRedeemNet(wrapper, b2NetShares) : b2NetShares;
        mainLegBudget = b2NetUnderlying - b2.gasSwapInput;
        if (mainLegBudget <= 0n) {
          throw new InvalidTransactParams(
            "The bridge's native fee would consume the whole amount. Nothing was signed or spent. Try a larger amount."
          );
        }
        reduced = await this.probeDestinationGuarantee({
          relayerInfo,
          swapInputToken,
          swapOutputToken,
          netSwapAmount,
          requestedDepositCost: safeMinOutput,
          depositTarget,
          fallbackAddress: effectiveFallbackAddress,
          slippage,
          denyExchanges,
          netFromAmountOverride: mainLegBudget
        });
        const drift = reduced && b2QuoteDrift(this.addressEqualityComparator, reduced, sizedAgainst, b2.swapValue);
        if (!drift) break;
        if (attempt >= B2_RESIZE_ATTEMPTS) {
          throw new InvalidTransactParams(`B2: the reduced quote differs from the sized gas swap (${drift})`);
        }
        this.logger?.info("B2: reduced quote drifted from the sized gas swap, re-sizing", { drift, attempt });
        sizedAgainst = reduced;
      }
      guaranteed = reduced?.budget;
      if (guaranteed === void 0) {
        safeMinOutput = safeMinOutput * mainLegBudget / netSwapAmount;
      }
      reportedNetSwapAmount = mainLegBudget;
    }
    if (probe && isNativeInput && BigInt(probe.transactionValue ?? "0x0") > netSwapAmount) {
      const reducedFrom = nativeFeeFundedFromAmount(
        BigInt(probe.transactionValue),
        BigInt(probe.fromAmount),
        netSwapAmount
      );
      if (reducedFrom === void 0) {
        throw new InvalidTransactParams(
          "The bridge's native fee would consume the whole amount. Nothing was signed or spent. Try a larger amount."
        );
      }
      const reduced = await this.probeDestinationGuarantee({
        relayerInfo,
        swapInputToken,
        swapOutputToken,
        netSwapAmount,
        requestedDepositCost: safeMinOutput,
        depositTarget,
        fallbackAddress: effectiveFallbackAddress,
        slippage,
        denyExchanges,
        netFromAmountOverride: reducedFrom
      });
      const reducedValue = BigInt(reduced?.transactionValue ?? "0x0");
      if (reducedValue > netSwapAmount) {
        throw unfundableNativeValue(reducedValue, netSwapAmount);
      }
      if (reduced) {
        const reducedFromAmount = BigInt(reduced.fromAmount);
        assertLifiBudget(
          (reducedValue > reducedFromAmount ? reducedValue : reducedFromAmount).toString(),
          bigintToHex(netSwapAmount),
          "0"
        );
      }
      guaranteed = reduced?.budget;
      if (guaranteed === void 0) {
        safeMinOutput = safeMinOutput * reducedFrom / netSwapAmount;
      }
      reportedNetSwapAmount = reducedFrom;
    }
    if (guaranteed !== void 0) {
      const guaranteedSafe = guaranteed * (10000n - DESTINATION_GUARANTEE_MARGIN_BPS2) / 10000n;
      if (guaranteedSafe < safeMinOutput) {
        this.logger?.info(
          "Destination deposit sized down to the contractCalls route guarantee",
          {
            plainQuoteSizing: safeMinOutput.toString(),
            routeGuarantee: guaranteed.toString(),
            sizedTo: guaranteedSafe.toString()
          }
        );
        safeMinOutput = guaranteedSafe;
      }
    }
    const bps = BigInt(outputConfig.vettingFeeBPS);
    const noteValue = yieldTarget ? (await yieldTarget.sizeSharesForBudget(
      safeMinOutput,
      CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM
    )).shares : safeMinOutput * 10000n / (10000n + bps);
    const vettingFee = yieldTarget ? 0n : noteValue * bps / 10000n;
    const totalDepositCost = yieldTarget ? safeMinOutput : noteValue + vettingFee;
    if (noteValue < BigInt(outputConfig.minAmount)) {
      throw new DepositBelowMinimum(
        noteValue.toString(),
        BigInt(outputConfig.minAmount).toString()
      );
    }
    return {
      feeAmount: reportedFeeAmount,
      netSwapAmount: reportedNetSwapAmount.toString(),
      estimatedOutput: swapEstimate.toAmount,
      estimatedMinOutput: swapEstimate.toAmountMin,
      noteValue: `0x${noteValue.toString(16)}`,
      vettingFee: vettingFee.toString(),
      totalDepositCost: totalDepositCost.toString(),
      swapInputToken
    };
  }
  /**
   * Quotes the contractCalls route LiFi would build for this reshield (placeholder
   * destination calldata) and returns the destination call budget LiFi encodes for it —
   * the route's guaranteed delivery in output-token units — or `undefined` when no
   * `swapAndDepositQuoteProvider` is configured or the quote carries no readable budget.
   * Mirrors `prepareReshieldCrosschainQuote`'s request shape (fromAmount mode for a
   * cross-asset swap, toAmount mode otherwise) so the probed route matches the real one.
   */
  async probeDestinationGuarantee(params) {
    if (!this.swapAndDepositQuoteProvider) return void 0;
    const isCrossAsset = !this.swapChainAdapter.isSameToken(params.swapInputToken, params.swapOutputToken);
    const quote = await this.swapAndDepositQuoteProvider.getSwapAndDepositQuote({
      fromChainId: params.relayerInfo.chainId,
      toChainId: this.destinationChainId,
      fromToken: params.swapInputToken,
      toToken: params.swapOutputToken,
      fromAddress: params.relayerInfo.processorAddress,
      depositAmount: params.requestedDepositCost.toString(),
      depositCalldata: ESTIMATE_PROBE_CALLDATA,
      poolAddress: params.depositTarget,
      slippage: params.slippage,
      fallbackAddress: params.fallbackAddress,
      denyExchanges: params.denyExchanges,
      // Same budget as prepare, so the probed route matches the real one.
      depositGasLimit: CROSS_CHAIN_DESTINATION_GAS_LIMIT,
      ...isCrossAsset || params.netFromAmountOverride !== void 0 ? { netFromAmount: (params.netFromAmountOverride ?? params.netSwapAmount).toString() } : {}
    });
    const budget = this.swapChainAdapter.getDestinationCallAmount(quote.transactionData, ESTIMATE_PROBE_CALLDATA) ?? (quote.destinationCallAmount !== void 0 ? BigInt(quote.destinationCallAmount) : void 0);
    return {
      budget,
      transactionValue: quote.transactionValue,
      fromAmount: quote.fromAmount,
      transactionTo: quote.transactionTo,
      approvalAddress: quote.approvalAddress
    };
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.prepareReshieldCrosschainQuote
   * @throws {InvalidTransactParams} When swapAndDepositQuoteProvider is not configured, `toChainId` does not match the configured destination, params are inconsistent, or the signed routing diverges.
   * @throws {DestinationDepositTargetMismatch} When depositResult.depositTx.to is not the destination-chain Entrypoint.
   * @throws {DestinationDepositUnaffordable} When the deposit cost exceeds the bridge's guaranteed delivery (rebuild the deposit with the carried `affordableNoteValue` and re-prepare).
   * @throws {AssetNotSupported} When the output token is not enabled on the destination Entrypoint.
   * @throws {DepositBelowMinimum} When the deposit note value is below the destination Entrypoint minimum.
   * @throws {RelayFeeExceedsMax} When the relayer fee exceeds the Entrypoint maxRelayFee.
   * @throws {SwapQuoteMismatch} When the aggregator quote routes different tokens/chains than requested.
   * @throws {DustRescueRecipientConflict} When an explicit dustRecipient conflicts with a dustRescue opt-in.
   * @throws {DestinationCallsUnsupported} When the destination chain's relayer reports `destinationCallsSupported: false`.
   */
  async prepareReshieldCrosschainQuote(params) {
    if (!this.swapAndDepositQuoteProvider) {
      throw new InvalidTransactParams(
        "swapAndDepositQuoteProvider must be configured to use prepareReshieldCrosschainQuote()"
      );
    }
    this.assertDestinationChainMatches(params.toChainId, params.toChainType);
    await this.assertDestinationAcceptsCalls(params.relayerInfo);
    const {
      relayerInfo,
      amount,
      tokenId,
      outputToken,
      fallbackAddress,
      depositResult,
      totalDepositCost,
      dustRecipient,
      slippage,
      dustRescue,
      denyExchanges
    } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const routingOutputToken = yieldTarget ? this.nativeAssetAddress : outputToken;
    const effectiveDustRecipient = dustRecipient ?? relayerInfo.address;
    if (dustRescue && !this.addressEqualityComparator.equals(effectiveDustRecipient, relayerInfo.address)) {
      throw new DustRescueRecipientConflict(
        String(effectiveDustRecipient),
        String(relayerInfo.address)
      );
    }
    if (fallbackAddress !== void 0 && this.addressEqualityComparator.equals(fallbackAddress, this.emptyAddress)) {
      throw new InvalidTransactParams(
        "fallbackAddress must not be the empty-address sentinel (bridged funds would be unrecoverable on a failed destination deposit); omit it to default to the relayer address"
      );
    }
    const effectiveFallbackAddress = fallbackAddress ?? relayerInfo.address;
    const destinationEntrypointAddress = this.destinationEntrypointInteractor.getAddress();
    const routerTarget = yieldTarget && this.addressEqualityComparator.equals(depositResult.depositTx.to, yieldTarget.router) ? yieldTarget : void 0;
    if (!this.addressEqualityComparator.equals(depositResult.depositTx.to, destinationEntrypointAddress) && !routerTarget) {
      throw new DestinationDepositTargetMismatch(
        String(depositResult.depositTx.to),
        String(destinationEntrypointAddress),
        this.destinationChainId
      );
    }
    const [outputConfig, inputConfig] = await Promise.all([
      this.destinationEntrypointInteractor.getAssetConfig(outputToken),
      this.entrypointInteractor.getAssetConfig(tokenId)
    ]);
    if (!outputConfig.enabled) {
      throw new AssetNotSupported(String(outputToken));
    }
    if (!this.addressEqualityComparator.equals(depositResult.pendingNote.tokenId, outputToken)) {
      throw new InvalidTransactParams(
        `depositResult.pendingNote.tokenId ${depositResult.pendingNote.tokenId} does not match outputToken ${outputToken}`
      );
    }
    const noteValue = BigInt(depositResult.pendingNote.value);
    if (noteValue < BigInt(outputConfig.minAmount)) {
      throw new DepositBelowMinimum(
        noteValue.toString(),
        BigInt(outputConfig.minAmount).toString()
      );
    }
    const bps = BigInt(outputConfig.vettingFeeBPS);
    if (routerTarget) {
      routerTarget.assertDepositMatches(depositResult, BigInt(totalDepositCost));
    }
    const expectedDepositCost = routerTarget ? BigInt(totalDepositCost) : noteValue + noteValue * bps / 10000n;
    if (BigInt(totalDepositCost) !== expectedDepositCost) {
      throw new InvalidTransactParams(
        `totalDepositCost ${totalDepositCost} does not match noteValue + on-chain vetting fee ${expectedDepositCost}; the estimate may be stale`
      );
    }
    if (this.addressEqualityComparator.equals(outputToken, this.nativeAssetAddress) && !routerTarget) {
      throw new NativeDestinationDepositUnsupported(String(outputToken), totalDepositCost);
    }
    const prelimQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      fallbackAddress: effectiveFallbackAddress,
      minOutputAmount: "0",
      dustRecipient: effectiveDustRecipient,
      commit: false,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length
    });
    this.assertFeeWithinBounds(prelimQuote.feeAmount, amount, inputConfig.maxRelayFee);
    const wrapper = yieldWrapperFor(
      this.yieldWrappers,
      tokenId,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
    const swapInputToken = wrapper ? wrapper.underlying : tokenId;
    if (wrapper) {
      await assertZapApproved(
        this.swapChainAdapter,
        relayerInfo.processorAddress,
        tokenId,
        wrapper
      );
    }
    const netUnderlyingFor = async (feeShares) => {
      const net = BigInt(amount) - feeShares;
      return wrapper ? previewRedeemNet(wrapper, net) : net;
    };
    const netSwapAmount = await netUnderlyingFor(BigInt(prelimQuote.feeAmount));
    const isCrossAsset = !this.addressEqualityComparator.equals(swapInputToken, swapOutputToken);
    const requestContractCallsQuote = (netFromAmountOverride) => this.swapAndDepositQuoteProvider.getSwapAndDepositQuote({
      fromChainId: relayerInfo.chainId,
      toChainId: this.destinationChainId,
      fromToken: swapInputToken,
      toToken: swapOutputToken,
      fromAddress: relayerInfo.processorAddress,
      depositAmount: totalDepositCost,
      depositCalldata: depositResult.depositTx.data,
      poolAddress: depositResult.depositTx.to,
      slippage,
      fallbackAddress: effectiveFallbackAddress,
      denyExchanges,
      // Cross-chain reshield only: the destination call does a Groth16 verifyProof plus a
      // LeanIMT insert (and the vault supply + mint through the yield router), well above
      // the provider's shared 300000 default. One flat budget, see CrossChainDestinationGas.ts.
      // Same-chain reshield/withdraw-and-swap keep their own limit.
      depositGasLimit: CROSS_CHAIN_DESTINATION_GAS_LIMIT,
      ...isCrossAsset || netFromAmountOverride !== void 0 ? { netFromAmount: (netFromAmountOverride ?? netSwapAmount).toString() } : {}
    });
    const validateQuote = async (quote) => {
      this.assertSwapQuoteMatchesRequest(quote, {
        fromToken: swapInputToken,
        toToken: swapOutputToken,
        fromChainId: relayerInfo.chainId,
        toChainId: this.destinationChainId
      });
      await this.swapChainAdapter.assertRoutingLayoutMatches(
        relayerInfo.processorAddress,
        this.chainId
      );
      await this.assertLiFiAddressAllowed(quote.transactionTo, "transactionTo", relayerInfo.processorAddress);
      await this.assertLiFiAddressAllowed(
        quote.approvalAddress,
        "approvalAddress",
        relayerInfo.processorAddress
      );
      this.assertDepositIsEmbeddedInQuote(
        quote.transactionData,
        depositResult.depositTx.data,
        depositResult.depositTx.to
      );
      await assertNoSwapExecutor(this.swapChainAdapter, quote);
    };
    let contractCallsQuote = await requestContractCallsQuote();
    await validateQuote(contractCallsQuote);
    const isNativeInput = this.addressEqualityComparator.equals(tokenId, this.nativeAssetAddress);
    if (isNativeInput) {
      const firstRequired = BigInt(contractCallsQuote.transactionValue ?? "0x0");
      if (firstRequired > netSwapAmount) {
        const reducedFrom = nativeFeeFundedFromAmount(
          firstRequired,
          BigInt(contractCallsQuote.fromAmount),
          netSwapAmount
        );
        if (reducedFrom === void 0) {
          throw unfundableNativeValue(firstRequired, netSwapAmount, contractCallsQuote.tool);
        }
        this.logger?.info("Native route fee re-quote: bridged amount reduced to fund the bridge fee", {
          firstTransactionValue: firstRequired.toString(),
          netSwapAmount: netSwapAmount.toString(),
          reducedFromAmount: reducedFrom.toString()
        });
        contractCallsQuote = await requestContractCallsQuote(reducedFrom);
        await validateQuote(contractCallsQuote);
        const requiredValue = BigInt(contractCallsQuote.transactionValue ?? "0x0");
        if (requiredValue > netSwapAmount) {
          throw unfundableNativeValue(requiredValue, netSwapAmount, contractCallsQuote.tool);
        }
      }
    }
    let b2;
    let budgetFeeAmount = BigInt(prelimQuote.feeAmount);
    if (!isNativeInput && BigInt(contractCallsQuote.transactionValue) > 0n) {
      let sizedFrom = contractCallsQuote;
      for (let attempt = 1; ; attempt++) {
        b2 = await this.sizeB2GasSwap({
          transactionValue: contractCallsQuote.transactionValue,
          // Post-unwrap the contract runs the gas swap on the underlying, not the share.
          tokenId: swapInputToken,
          relayerInfo,
          mainSwapTarget: sizedFrom.transactionTo,
          mainApprovalAddress: sizedFrom.approvalAddress,
          slippage,
          denyExchanges
        });
        const b2FeeQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
          asset: tokenId,
          amount: BigInt(amount).toString(),
          outputToken: routingOutputToken,
          recipient: this.emptyAddress,
          fallbackAddress: effectiveFallbackAddress,
          minOutputAmount: "0",
          dustRecipient: effectiveDustRecipient,
          commit: false,
          // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
          inputs: params.inputCommitments?.length,
          swapValue: b2.swapValue.toString(),
          gasSwapMaxInput: b2.gasSwapMaxInput.toString(),
          gasSwapCalldata: b2.gasSwapCalldata
        });
        this.assertFeeWithinBounds(b2FeeQuote.feeAmount, amount, inputConfig.maxRelayFee);
        budgetFeeAmount = BigInt(b2FeeQuote.feeAmount);
        contractCallsQuote = await requestContractCallsQuote(
          await netUnderlyingFor(budgetFeeAmount) - b2.gasSwapInput
        );
        await validateQuote(contractCallsQuote);
        const drift = b2QuoteDrift(this.addressEqualityComparator, contractCallsQuote, sizedFrom, b2.swapValue);
        if (!drift) break;
        if (attempt >= B2_RESIZE_ATTEMPTS) {
          if (drift.startsWith("native fee")) {
            throw new InvalidTransactParams(
              `B2: re-quoted LZ fee ${contractCallsQuote.transactionValue} exceeds the sized swapValue ${b2.swapValue}`
            );
          }
          throw new InvalidTransactParams(
            `B2: aggregator re-quoted the main leg on a different router than the gas swap (${drift})`
          );
        }
        this.logger?.info("B2: re-quoted main leg drifted from the sized gas swap, re-sizing", { drift, attempt });
        sizedFrom = contractCallsQuote;
      }
    }
    const gasSwapInput = b2?.gasSwapInput ?? 0n;
    const destBudget = this.swapChainAdapter.getDestinationCallAmount(
      contractCallsQuote.transactionData,
      depositResult.depositTx.data
    ) ?? (contractCallsQuote.destinationCallAmount !== void 0 ? BigInt(contractCallsQuote.destinationCallAmount) : void 0) ?? this.swapChainAdapter.getDestinationDeliveryBudget(contractCallsQuote.transactionData);
    if (destBudget !== void 0 && BigInt(totalDepositCost) > destBudget) {
      const refitBudget = destBudget * (10000n - DESTINATION_GUARANTEE_MARGIN_BPS2) / 10000n;
      const affordableNoteValue = yieldTarget ? await yieldTarget.sizeSharesForBudget(refitBudget, CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM).then((sized) => sized.shares).catch(() => 0n) : refitBudget * 10000n / (10000n + bps);
      throw new DestinationDepositUnaffordable(
        totalDepositCost,
        destBudget.toString(),
        `0x${affordableNoteValue.toString(16)}`
      );
    }
    const lifiConsumed = isNativeInput && BigInt(contractCallsQuote.transactionValue ?? "0x0") > BigInt(contractCallsQuote.fromAmount) ? BigInt(contractCallsQuote.transactionValue).toString() : contractCallsQuote.fromAmount;
    assertLifiBudget(
      lifiConsumed,
      bigintToHex(await netUnderlyingFor(budgetFeeAmount)),
      gasSwapInput.toString()
    );
    await this.core.warmMerkleCaches();
    const committedQuote = await this.relayerInteractor.getSwapQuote(relayerInfo, {
      asset: tokenId,
      amount: BigInt(amount).toString(),
      outputToken: routingOutputToken,
      recipient: this.emptyAddress,
      fallbackAddress: effectiveFallbackAddress,
      minOutputAmount: "0",
      swapCalldata: contractCallsQuote.transactionData,
      swapTarget: contractCallsQuote.transactionTo,
      approvalAddress: contractCallsQuote.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      commit: true,
      // Same count on every quote of the flow (committed fee ≤ preliminary + buffer).
      inputs: params.inputCommitments?.length,
      // RC-10: bind the dustRescue opt-in into the commitment the relayer signs.
      ...dustRescue ? {
        dustRescue: {
          destinationChainId: this.destinationChainId,
          destinationChainType: this.destinationChainType,
          tokenId: swapOutputToken,
          recipientIdentifier: dustRescue.recipientIdentifier
        }
      } : {},
      ...b2 ? {
        swapValue: b2.swapValue.toString(),
        gasSwapMaxInput: b2.gasSwapMaxInput.toString(),
        gasSwapCalldata: b2.gasSwapCalldata
      } : {}
    });
    this.assertFeeWithinBounds(committedQuote.feeAmount, amount, inputConfig.maxRelayFee);
    assertLifiBudget(
      lifiConsumed,
      bigintToHex(await netUnderlyingFor(BigInt(committedQuote.feeAmount))),
      gasSwapInput.toString()
    );
    this.assertGrossWithdrawal(committedQuote, BigInt(amount));
    const routing = this.swapChainAdapter.decodeSwapRouting(committedQuote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, contractCallsQuote.transactionData, b2?.gasSwapCalldata);
    this.assertReshieldCrosschainRouting(routing, {
      outputToken: routingOutputToken,
      fallbackAddress: effectiveFallbackAddress,
      dustRecipient: effectiveDustRecipient,
      feeAmount: committedQuote.feeAmount,
      swapTarget: contractCallsQuote.transactionTo,
      approvalAddress: contractCallsQuote.approvalAddress,
      swapValue: b2?.swapValue,
      gasSwapMaxInput: b2?.gasSwapMaxInput,
      gasSwapCalldata: b2?.gasSwapCalldata,
      dustRescue: dustRescue ? {
        destinationChainId: this.destinationChainId,
        destinationChainType: this.destinationChainType,
        tokenId: swapOutputToken,
        recipientIdentifier: dustRescue.recipientIdentifier
      } : void 0
    });
    const netAmount = bigintToHex(
      BigInt(committedQuote.feeCommitment.amountSent) - BigInt(committedQuote.feeAmount)
    );
    return {
      selectedQuote: {
        relayerInfo,
        quote: committedQuote
      },
      swapCalldata: contractCallsQuote.transactionData,
      feeAmount: committedQuote.feeAmount,
      netAmount,
      swapTarget: routing.swapTarget,
      approvalAddress: routing.approvalAddress,
      dustRecipient: effectiveDustRecipient,
      toChainId: this.destinationChainId,
      toChainType: this.destinationChainType,
      fallbackAddress: effectiveFallbackAddress,
      depositNote: depositResult.pendingNote,
      dustRescue,
      swapInputToken,
      // B2 — present only for a Mainnet-destination reshield. Pass all three back into
      // `relayReshieldCrosschain` so relay-time validation checks the same values.
      swapValue: b2?.swapValue,
      gasSwapMaxInput: b2?.gasSwapMaxInput,
      gasSwapCalldata: b2?.gasSwapCalldata
    };
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.relayReshieldCrosschain
   * @throws {InvalidTransactParams} When commitment validation fails, `toChainId` does not match the configured destination, or the signed routing diverges.
   * @throws {DustRescueRecipientConflict} When an explicit dustRecipient conflicts with a dustRescue opt-in.
   */
  async relayReshieldCrosschain(params) {
    const {
      inputCommitments,
      amount,
      tokenId,
      outputToken,
      toChainId,
      toChainType,
      fallbackAddress,
      swapCalldata,
      selectedQuote,
      dustRecipient,
      depositNote,
      dustRescue,
      swapValue,
      gasSwapMaxInput,
      gasSwapCalldata
    } = params;
    const yieldTarget = this.yieldTargetFor(outputToken);
    const swapOutputToken = yieldTarget ? yieldTarget.fundingToken : outputToken;
    const routingOutputToken = yieldTarget ? this.nativeAssetAddress : outputToken;
    this.assertDestinationChainMatches(toChainId, toChainType);
    const transactParams = {
      processor: selectedQuote.relayerInfo.processorAddress,
      data: selectedQuote.quote.feeCommitment.data
    };
    this.assertRelayerChainMatchesPool(selectedQuote.relayerInfo.chainId);
    const effectiveDustRecipient = dustRecipient ?? selectedQuote.relayerInfo.address;
    if (dustRescue && !this.addressEqualityComparator.equals(effectiveDustRecipient, selectedQuote.relayerInfo.address)) {
      throw new DustRescueRecipientConflict(
        String(effectiveDustRecipient),
        String(selectedQuote.relayerInfo.address)
      );
    }
    const routing = this.swapChainAdapter.decodeSwapRouting(selectedQuote.quote.feeCommitment.data);
    this.assertSwapCalldataMatches(routing, swapCalldata, gasSwapCalldata);
    await assertNoSwapExecutor(this.swapChainAdapter, {
      transactionTo: routing.swapTarget,
      approvalAddress: routing.approvalAddress,
      transactionData: routing.swapCalldata
    });
    if (this.swapChainAdapter.isSwapExecutorCall(routing.gasSwapCalldata)) {
      throw new UnexpectedTransactionTarget(
        "the B2 gas-swap calldata calls a swap executor, which runs arbitrary calls"
      );
    }
    this.assertAmountSentMatchesAmountPlusFee(
      selectedQuote.quote.feeCommitment.amountSent,
      amount,
      selectedQuote.quote.feeAmount
    );
    this.assertReshieldCrosschainRouting(routing, {
      outputToken: routingOutputToken,
      fallbackAddress,
      dustRecipient: effectiveDustRecipient,
      feeAmount: selectedQuote.quote.feeAmount,
      swapTarget: params.swapTarget,
      approvalAddress: params.approvalAddress,
      // B2: undefined on a non-Mainnet-destination reshield => routing must carry
      // empty / "0x". A Mainnet reshield must pass all three back from the prepared
      // quote or this fails loudly.
      swapValue,
      gasSwapMaxInput,
      gasSwapCalldata,
      dustRescue: dustRescue ? {
        destinationChainId: toChainId,
        destinationChainType: toChainType,
        tokenId: swapOutputToken,
        recipientIdentifier: dustRescue.recipientIdentifier
      } : void 0
    });
    if (!this.addressEqualityComparator.equals(selectedQuote.quote.feeCommitment.asset, tokenId)) {
      throw new InvalidTransactParams(
        `feeCommitment.asset ${selectedQuote.quote.feeCommitment.asset} does not match withdraw tokenId ${tokenId}`
      );
    }
    assertFeeCommitmentLive(selectedQuote.quote.feeCommitment.expiration);
    const feeAmount = bigintToHex(BigInt(selectedQuote.quote.feeAmount));
    const amountOut = bigintToHex(BigInt(selectedQuote.quote.feeCommitment.amountSent));
    this.logger?.info("Preparing reshield-crosschain withdrawal proof", {
      tokenId,
      amount,
      toChainId
    });
    const { proof, notesData, changePendingNotes, spentNotes, spentNullifiers } = await this.core.prepareTransact({
      inputCommitments,
      amount,
      tokenId,
      recipientAddress: this.emptyAddress,
      // ignored when transactParams is provided
      relayAddress: selectedQuote.relayerInfo.address,
      feeAmount,
      processorAddress: selectedQuote.relayerInfo.processorAddress,
      amountOut,
      transactParams
    });
    this.logger?.info("Submitting reshield-crosschain to relayer via relaySwap");
    const relayerResult = await this.relayerInteractor.relaySwap(selectedQuote.relayerInfo, {
      signedSwapCommitment: selectedQuote.quote.feeCommitment,
      proof,
      noteData: notesData,
      inputNullifierNumber: spentNotes.length,
      outputCommitmentNumber: changePendingNotes.length
    });
    notifyBroadcast(params.onBroadcast, relayerResult, this.logger);
    const txReceipt = await this.rpcInteractor.waitForTransactionReceipt(relayerResult);
    if (!txReceipt.status) return txReceipt;
    const outputNotes = depositNote?.isOwned ? [...changePendingNotes, depositNote] : changePendingNotes;
    await this.core.persistNoteUpdates(spentNotes, outputNotes, txReceipt.txHash, {
      expectedNullifiers: spentNullifiers,
      receiptLogs: txReceipt.logs
    });
    return txReceipt;
  }
  /**
   * Asserts the caller-supplied `toChainId` matches the destination chain
   * this session was constructed for — every interactor/quote provider call
   * in this class assumes a single fixed destination.
   *
   * @throws {DestinationChainNotSupported} If `toChainId` diverges from the configured destination.
   */
  /** The configured destination-chain yield-share target whose share is `outputToken`, if any. */
  yieldTargetFor(outputToken) {
    return yieldSwapDepositTargetFor(
      this.destinationYieldDepositTargets,
      outputToken,
      (a, b) => this.swapChainAdapter.isSameToken(a, b)
    );
  }
  assertDestinationChainMatches(toChainId, toChainType) {
    if (toChainId !== this.destinationChainId || toChainType !== this.destinationChainType) {
      throw new DestinationChainNotSupported(toChainId, toChainType);
    }
  }
  /**
   * Refuses, before any quote, a destination chain whose relayer publishes
   * `destinationCallsSupported: false`: no bridge can run the deposit call there, so the funds
   * would land on the fallback address. Read from a seeded `relayerChainDetails` entry for the
   * destination chain, else from the same relayer's `/v1/details/{destinationChainType}/{destinationChainId}`.
   * Allowed when the field is absent (relayer predating it) or details cannot be read; a
   * destination this relayer does not serve answers an error and is allowed too.
   *
   * @throws {DestinationCallsUnsupported} If the destination chain reports `false`.
   */
  async assertDestinationAcceptsCalls(relayerInfo) {
    const supported = this.seededDestinationCallsSupported ?? await this.destinationCallsSupportedFor(relayerInfo);
    if (supported === false) {
      throw new DestinationCallsUnsupported(this.destinationChainId, this.destinationChainType);
    }
  }
  /**
   * The destination chain's published `destinationCallsSupported`, cached per relayer URL for
   * {@link RELAYER_CAPS_TTL_MS}. Undefined when absent or unreadable; failures are not cached.
   */
  async destinationCallsSupportedFor(relayerInfo) {
    const cached = this.destinationCallsCache.get(relayerInfo.url);
    if (cached && Date.now() - cached.fetchedAt < RELAYER_CAPS_TTL_MS) {
      return cached.supported;
    }
    try {
      const details = await this.relayerInteractor.getChainDetails({
        url: relayerInfo.url,
        chainType: this.destinationChainType,
        chainId: this.destinationChainId
      });
      const supported = details.destinationCallsSupported;
      this.destinationCallsCache.set(relayerInfo.url, { supported, fetchedAt: Date.now() });
      return supported;
    } catch (error) {
      this.logger?.warn("Could not read the destination chain's destinationCallsSupported; allowing", {
        relayerUrl: relayerInfo.url,
        destinationChainId: this.destinationChainId,
        error: error instanceof Error ? error.message : String(error)
      });
      return void 0;
    }
  }
  /**
   * Asserts the relayer operates on the same chain as the source pool.
   *
   * @throws {InvalidTransactParams} If chain IDs differ.
   */
  assertRelayerChainMatchesPool(relayerChainId) {
    if (relayerChainId !== this.chainId) {
      throw new InvalidTransactParams(
        `Relayer chain ${relayerChainId} does not match pool chain ${this.chainId}`
      );
    }
  }
  /**
   * Asserts the given aggregator quote address is approved in RelaySwaps.approvedRouters
   * on the source chain.
   *
   * @throws {UnallowedLiFiAddress} If the address is not approved on-chain.
   */
  async assertLiFiAddressAllowed(address, role, relaySwapsAddress) {
    const approved = await this.swapChainAdapter.isApprovedRouter(address, relaySwapsAddress);
    if (!approved) {
      throw new UnallowedLiFiAddress(String(address), role, this.chainId);
    }
  }
  /**
   * Asserts the aggregator quote's `transactionData` embeds both the deposit proof calldata
   * and the destination Entrypoint address verbatim at the raw byte level.
   *
   * @throws {LiFiDepositCalldataNotFound} If the deposit calldata is absent from the transaction blob.
   * @throws {LiFiDepositTargetNotFound} If the destination Entrypoint address is absent.
   */
  assertDepositIsEmbeddedInQuote(transactionData, depositCallData, depositTargetAddress) {
    assertDepositCalldataEmbedded(transactionData, depositCallData, this.destinationChainId);
    if (!this.swapChainAdapter.isAddressEmbeddedInCalldata(transactionData, depositTargetAddress)) {
      throw new LiFiDepositTargetNotFound(String(depositTargetAddress), this.destinationChainId);
    }
  }
  /**
   * Asserts the relayer-signed `amountSent` equals the caller's intended gross
   * withdrawal (the original, quote-independent `amount` passed to
   * `prepareReshieldCrosschainQuote`) — preventing a relayer from inflating the
   * pool outflow and skimming the difference. `assertAmountSentMatchesAmountPlusFee`
   * (re-checked in `relayReshieldCrosschain`) only reconstitutes gross from
   * `netAmount`, which is itself derived from this same `amountSent` — it cannot
   * anchor `amountSent` to anything the relayer doesn't control, so this check
   * against the caller's own request is the one that actually does.
   *
   * @throws {InvalidTransactParams} If `amountSent` differs from the requested gross withdrawal.
   */
  assertGrossWithdrawal(committedQuote, amount) {
    if (BigInt(committedQuote.feeCommitment.amountSent) !== amount) {
      throw new InvalidTransactParams(
        `Committed amountSent ${committedQuote.feeCommitment.amountSent} does not match requested gross withdrawal ${amount}`,
        // The note being reshielded, not the output token it lands in.
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: {
            amountSent: BigInt(committedQuote.feeCommitment.amountSent),
            expected: amount
          }
        }
      );
    }
  }
  /**
   * Asserts the relayer-quoted `amountSent` equals `amount + feeAmount`.
   *
   * @throws {InvalidTransactParams} If `amountSent !== amount + feeAmount`.
   */
  assertAmountSentMatchesAmountPlusFee(amountSent, amount, feeAmount) {
    const expected = BigInt(amount) + BigInt(feeAmount);
    const actual = BigInt(amountSent);
    if (actual !== expected) {
      throw new InvalidTransactParams(
        `Relayer quote.amountSent ${actual} does not match caller amount + quote.feeAmount ${expected}`,
        // The note being reshielded, not the output token it lands in.
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: { amountSent: actual, expected }
        }
      );
    }
  }
  /**
   * Asserts the decoded routing's embedded `swapCalldata` byte-equals the
   * caller's swap calldata.
   *
   * @throws {InvalidTransactParams} If the calldata diverges.
   */
  assertSwapCalldataMatches(routing, swapCalldata, gasSwapCalldata) {
    if (routing.swapCalldata.toLowerCase() !== swapCalldata.toLowerCase()) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment swapCalldata ${routing.swapCalldata} does not match caller swapCalldata ${swapCalldata}`
      );
    }
    const expectedGasSwap = (gasSwapCalldata ?? "0x").toLowerCase();
    if (routing.gasSwapCalldata.toLowerCase() !== expectedGasSwap) {
      throw new InvalidTransactParams(
        `Relayer swapCommitment gasSwapCalldata does not match the caller's gas-swap calldata`
      );
    }
  }
  /**
   * Asserts the relayer-quoted fee does not consume the whole withdrawal and
   * respects the Entrypoint's maxRelayFee when one is configured.
   *
   * @throws {InvalidTransactParams} If the fee is not below the withdrawal amount.
   * @throws {RelayFeeExceedsMax} If the fee exceeds a nonzero maxRelayFee.
   */
  assertFeeWithinBounds(feeAmount, amount, maxRelayFee) {
    const fee = BigInt(feeAmount);
    if (fee >= BigInt(amount)) {
      throw new InvalidTransactParams(
        `Relayer fee ${fee} consumes the entire withdrawal amount ${BigInt(amount)}`,
        // The fee comes out of the note being spent, so it is in that
        // token and not in the reshield's output token.
        {
          code: "relayFeeConsumesWithdrawal",
          side: "spent",
          values: { fee, amount: BigInt(amount) }
        }
      );
    }
    const maxFee = BigInt(maxRelayFee);
    if (maxFee > 0n && fee > maxFee) {
      throw new RelayFeeExceedsMax(fee.toString(), maxFee.toString());
    }
  }
  /**
   * Asserts the aggregator quote actually routes the requested tokens and chains.
   *
   * @throws {SwapQuoteMismatch} If any routed field differs from the request.
   */
  assertSwapQuoteMatchesRequest(quote, expected) {
    if (!this.swapChainAdapter.isSameToken(quote.fromTokenAddress, expected.fromToken)) {
      throw new SwapQuoteMismatch(
        "fromToken",
        String(expected.fromToken),
        String(quote.fromTokenAddress)
      );
    }
    if (!this.swapChainAdapter.isSameToken(quote.toTokenAddress, expected.toToken)) {
      throw new SwapQuoteMismatch(
        "toToken",
        String(expected.toToken),
        String(quote.toTokenAddress)
      );
    }
    if (quote.fromChainId !== expected.fromChainId) {
      throw new SwapQuoteMismatch(
        "fromChainId",
        String(expected.fromChainId),
        String(quote.fromChainId)
      );
    }
    if (quote.toChainId !== expected.toChainId) {
      throw new SwapQuoteMismatch(
        "toChainId",
        String(expected.toChainId),
        String(quote.toChainId)
      );
    }
  }
  /**
   * B2: sizes the in-contract gas swap that funds a Mainnet-destination reshield's
   * LayerZero fee. Takes the aggregator's quoted `transactionValue` (the native fee it wants
   * as `msg.value`), applies 1.2x headroom -> `swapValue`, then quotes a same-chain
   * input-token -> native-asset swap sized to ~`swapValue x 1.05` out. Returns the swap
   * calldata, the input-token units it consumes (`gasSwapInput`, carved out of the main
   * budget) and a bounded approval ceiling (`gasSwapMaxInput`).
   *
   * RelaySwaps runs `gasSwapCalldata` against the main swap's `swapTarget` /
   * `approvalAddress`, so the same-chain quote MUST resolve to that same router.
   *
   * @throws {InvalidTransactParams}
   * @throws {SwapQuoteMismatch}
   * @throws {UnallowedLiFiAddress}
   */
  async sizeB2GasSwap(args) {
    if (!this.swapQuoteProvider) {
      throw new InvalidTransactParams(
        "swapQuoteProvider must be configured for a Mainnet-destination reshield (B2 gas swap)"
      );
    }
    const { relayerInfo } = args;
    const sourceChainId = relayerInfo.chainId;
    const processorAddress = relayerInfo.processorAddress;
    const rawValue = BigInt(args.transactionValue);
    const swapValue = rawValue * B2_SWAP_VALUE_HEADROOM_BPS / 10000n;
    await this.assertSwapValueWithinRelayerCap(relayerInfo, swapValue);
    const gasSwapTargetOut = swapValue * B2_GAS_SWAP_OUT_HEADROOM_BPS / 10000n;
    const gasSwapQuote = await this.swapQuoteProvider.getSwapQuote({
      fromChainId: sourceChainId,
      toChainId: sourceChainId,
      fromToken: args.tokenId,
      toToken: this.nativeAssetAddress,
      fromAddress: processorAddress,
      amount: gasSwapTargetOut.toString(),
      amountType: "to",
      slippage: args.slippage,
      denyExchanges: args.denyExchanges
    });
    this.assertSwapQuoteMatchesRequest(gasSwapQuote, {
      fromToken: args.tokenId,
      toToken: this.nativeAssetAddress,
      fromChainId: sourceChainId,
      toChainId: sourceChainId
    });
    await this.swapChainAdapter.assertRoutingLayoutMatches(processorAddress, this.chainId);
    await this.assertLiFiAddressAllowed(gasSwapQuote.transactionTo, "gas-swap transactionTo", processorAddress);
    await this.assertLiFiAddressAllowed(
      gasSwapQuote.approvalAddress,
      "gas-swap approvalAddress",
      processorAddress
    );
    await assertNoSwapExecutor(this.swapChainAdapter, gasSwapQuote);
    if (!this.addressEqualityComparator.equals(gasSwapQuote.transactionTo, args.mainSwapTarget)) {
      throw new InvalidTransactParams(
        `B2 gas-swap router ${gasSwapQuote.transactionTo} differs from the main swap router ${args.mainSwapTarget}`
      );
    }
    if (!this.addressEqualityComparator.equals(gasSwapQuote.approvalAddress, args.mainApprovalAddress)) {
      throw new InvalidTransactParams(
        `B2 gas-swap approval address ${gasSwapQuote.approvalAddress} differs from the main swap approval address ${args.mainApprovalAddress}`
      );
    }
    const gasSwapInput = BigInt(gasSwapQuote.fromAmount);
    const gasSwapMaxInput = gasSwapInput * B2_GAS_SWAP_MAX_INPUT_SLACK_BPS / 10000n;
    return {
      swapValue,
      gasSwapMaxInput,
      gasSwapCalldata: gasSwapQuote.transactionData,
      gasSwapInput,
      swapTarget: gasSwapQuote.transactionTo,
      approvalAddress: gasSwapQuote.approvalAddress
    };
  }
  /**
   * Refuses, before the gas-swap quote and before proving, a B2 `swapValue` above the
   * relayer's published `max_swap_value_wei` — the relayer would 400 the quote anyway, but only
   * after the caller had built the route. Skipped (the relayer still enforces it) when the
   * relayer predates cap publication or its `/v1/details` cannot be read.
   *
   * @throws {SwapValueExceedsRelayerCap} If `swapValue` exceeds the published cap.
   */
  async assertSwapValueWithinRelayerCap(relayerInfo, swapValue) {
    const caps = await this.relayerCapsFor(relayerInfo);
    const maxSwapValueWei = caps?.maxSwapValueWei;
    if (maxSwapValueWei !== void 0 && swapValue > maxSwapValueWei) {
      throw new SwapValueExceedsRelayerCap(swapValue, maxSwapValueWei);
    }
  }
  /**
   * The relayer's published caps: from the cache while fresh (seeded details or an earlier
   * fetch), else from `/v1/details`. Undefined when details cannot be read — failures are not
   * cached, so the next B2 sizing retries.
   */
  async relayerCapsFor(relayerInfo) {
    const cached = this.relayerCapsCache.get(this.relayerCapsKey(relayerInfo.chainId, relayerInfo.address));
    if (cached && Date.now() - cached.fetchedAt < RELAYER_CAPS_TTL_MS) {
      return cached.caps;
    }
    try {
      const details = await this.relayerInteractor.getChainDetails(relayerInfo);
      return this.cacheRelayerCaps(details, relayerInfo.address);
    } catch (error) {
      this.logger?.warn("Could not read relayer max_swap_value_wei; leaving the cap to the relayer", {
        relayerUrl: relayerInfo.url,
        error: error instanceof Error ? error.message : String(error)
      });
      return void 0;
    }
  }
  /**
   * Caches `details`' caps under its chain + relayer address. A fetch passes the
   * `RelayerInfo.address` it was made for, so the entry is found by the same key lookups use
   * even if the published `relayerAddress` differs; a seeded entry (no `fetchedFor`) is keyed
   * by its `relayerAddress`, and one without it (relayer predating discovery) is not cached.
   */
  cacheRelayerCaps(details, fetchedFor) {
    const caps = relayerCapsFromDetails(details);
    const address = fetchedFor ?? details.relayerAddress;
    if (address !== void 0) {
      this.relayerCapsCache.set(this.relayerCapsKey(details.id, address), { caps, fetchedAt: Date.now() });
    }
    return caps;
  }
  relayerCapsKey(chainId, relayerAddress) {
    return `${chainId}:${String(relayerAddress).toLowerCase()}`;
  }
  /**
   * Asserts every reshield-crosschain invariant on the relayer-signed
   * routing tuple: empty-address recipient sentinel, zero minOutputAmount/nativeGas,
   * fallbackAddress, and the outputToken/dustRecipient/feeAmount (plus
   * swapTarget/approvalAddress when a swap quote is in scope). The three B2
   * fields must match the SDK-sized values (`expected.swapValue` etc.) when a
   * gas swap was sized, and must be zero / "0x" otherwise.
   *
   * @throws {InvalidTransactParams} If any field diverges.
   */
  assertReshieldCrosschainRouting(routing, expected) {
    if (!this.addressEqualityComparator.equals(routing.recipient, this.emptyAddress)) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing recipient ${routing.recipient} must be the empty-address sentinel`
      );
    }
    if (routing.minOutputAmount !== 0n) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing minOutputAmount ${routing.minOutputAmount} must be 0 \u2014 the source chain cannot verify destination output`
      );
    }
    if (routing.nativeGas !== 0n) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing nativeGas ${routing.nativeGas} must be 0`
      );
    }
    const expectedSwapValue = expected.swapValue ?? 0n;
    const expectedGasSwapMaxInput = expected.gasSwapMaxInput ?? 0n;
    const expectedGasSwapCalldata = (expected.gasSwapCalldata ?? "0x").toLowerCase();
    if (routing.swapValue !== expectedSwapValue) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing swapValue ${routing.swapValue} does not match expected ${expectedSwapValue}`
      );
    }
    if (routing.gasSwapMaxInput !== expectedGasSwapMaxInput) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing gasSwapMaxInput ${routing.gasSwapMaxInput} does not match expected ${expectedGasSwapMaxInput}`
      );
    }
    if (routing.gasSwapCalldata.toLowerCase() !== expectedGasSwapCalldata) {
      throw new InvalidTransactParams(
        `Reshield-crosschain routing gasSwapCalldata does not match the SDK-sized gas swap`
      );
    }
    const expectedDustRescueChainId = expected.dustRescue ? BigInt(expected.dustRescue.destinationChainId) : 0n;
    if (routing.dustRescue.chainId !== expectedDustRescueChainId) {
      throw new InvalidTransactParams(
        `Routing dustRescue.chainId ${routing.dustRescue.chainId} does not match expected ${expectedDustRescueChainId}`
      );
    }
    if (expected.dustRescue) {
      const { tokenId, recipientIdentifier } = expected.dustRescue;
      const isCanonical = recipientIdentifier.kind === "canonical";
      const expectedViewingPubKey = isCanonical ? recipientIdentifier.viewingPubKey : "0x";
      if (!this.addressEqualityComparator.equals(routing.dustRescue.tokenId, tokenId)) {
        throw new InvalidTransactParams(
          `Routing dustRescue.tokenId ${routing.dustRescue.tokenId} does not match expected ${tokenId}`
        );
      }
      if (routing.dustRescue.isCanonical !== isCanonical) {
        throw new InvalidTransactParams(
          `Routing dustRescue.isCanonical ${routing.dustRescue.isCanonical} does not match expected recipientIdentifier.kind`
        );
      }
      if (routing.dustRescue.spendingPubKey.toLowerCase() !== recipientIdentifier.spendingPubKey.toLowerCase()) {
        throw new InvalidTransactParams(
          "Routing dustRescue.spendingPubKey does not match expected"
        );
      }
      if (routing.dustRescue.viewingPubKey.toLowerCase() !== expectedViewingPubKey.toLowerCase()) {
        throw new InvalidTransactParams(
          "Routing dustRescue.viewingPubKey does not match expected"
        );
      }
    }
    if (!this.addressEqualityComparator.equals(routing.fallbackAddress, expected.fallbackAddress)) {
      throw new InvalidTransactParams(
        `Routing fallbackAddress ${routing.fallbackAddress} does not match expected ${expected.fallbackAddress}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.outputToken, expected.outputToken)) {
      throw new InvalidTransactParams(
        `Routing outputToken ${routing.outputToken} does not match expected ${expected.outputToken}`
      );
    }
    if (!this.addressEqualityComparator.equals(routing.dustRecipient, expected.dustRecipient)) {
      throw new InvalidTransactParams(
        `Routing dustRecipient ${routing.dustRecipient} does not match expected ${expected.dustRecipient}`
      );
    }
    if (routing.feeAmount !== BigInt(expected.feeAmount)) {
      throw new InvalidTransactParams(
        `Routing feeAmount ${routing.feeAmount} does not match quote feeAmount ${expected.feeAmount}`
      );
    }
    if (routing.feeAmount > 0n && this.addressEqualityComparator.equals(routing.feeRecipient, this.emptyAddress)) {
      throw new InvalidTransactParams(
        `Routing feeRecipient is the empty-address sentinel while feeAmount ${routing.feeAmount} > 0 (the fee would be burned)`
      );
    }
    if (expected.swapTarget !== void 0 && !this.addressEqualityComparator.equals(routing.swapTarget, expected.swapTarget)) {
      throw new InvalidTransactParams(
        `Routing swapTarget ${routing.swapTarget} does not match aggregator transactionTo ${expected.swapTarget}`
      );
    }
    if (expected.approvalAddress !== void 0 && !this.addressEqualityComparator.equals(routing.approvalAddress, expected.approvalAddress)) {
      throw new InvalidTransactParams(
        `Routing approvalAddress ${routing.approvalAddress} does not match aggregator approvalAddress ${expected.approvalAddress}`
      );
    }
  }
};

// src/services/poolSessions/PoolSessionReshieldTransfer.ts
var PoolSessionReshieldTransfer = class {
  reshieldDelegate;
  yieldDepositTargets;
  depositDelegate;
  addressEqualityComparator;
  logger;
  constructor(config, deps) {
    this.reshieldDelegate = config.reshieldDelegate;
    this.yieldDepositTargets = config.yieldDepositTargets;
    this.depositDelegate = config.depositDelegate;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.estimateReshieldTransferAmount
   * @throws {YieldTargetNotConfigured} When `outputToken` has no configured yield-share target
   *   and the session has no `depositDelegate` to serve a plain output.
   * @throws {InvalidTransactParams} When `outputToken` is the underlying of a configured yield
   *   share (plain pool rule: pass the share instead).
   */
  async estimateReshieldTransferAmount(params) {
    this.resolveOutput(params.outputToken);
    return this.reshieldDelegate.estimateReshieldAmount(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.prepareReshieldTransferDeposit
   * @throws {YieldTargetNotConfigured} When `outputToken` has no configured yield-share target
   *   and the session has no `depositDelegate` to serve a plain output.
   * @throws {InvalidTransactParams} When `outputToken` is the underlying of a configured yield
   *   share (plain pool rule), or for a plain output when `noteValue` is missing, or when the
   *   delegate returns a deposit owned by this session instead of the recipient.
   * @throws {DepositRecipientViewingKeyUnregistered} When `discoveryData.evmAddress` has no
   *   registered viewing key and `allowOutOfBandFallback` was not set.
   */
  async prepareReshieldTransferDeposit(params) {
    const output = this.resolveOutput(params.outputToken);
    const recipient = params.noteAddressHash ? {
      noteAddressHash: params.noteAddressHash,
      noteData: params.noteData,
      depositSecret: params.depositSecret
    } : { discoveryData: params.discoveryData };
    if (output.kind === "yield") {
      this.logger?.info("Preparing reshield-transfer deposit", {
        outputToken: params.outputToken
      });
      return output.target.prepareSwapDeposit(BigInt(params.totalDepositCost), void 0, recipient);
    }
    if (!params.noteValue) {
      throw new InvalidTransactParams(
        "noteValue is required for a plain reshield-transfer output \u2014 pass ReshieldEstimate.noteValue"
      );
    }
    this.logger?.info("Preparing reshield-transfer deposit (plain output)", {
      outputToken: params.outputToken
    });
    const result = await output.delegate.prepareDepositFor({
      ...recipient,
      tokenId: params.outputToken,
      value: params.noteValue
    });
    if (result.pendingNote.isOwned) {
      throw new InvalidTransactParams(
        "a deposit prepared for a recipient came back owned by this session \u2014 refusing to continue"
      );
    }
    return result;
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.prepareReshieldTransferQuote
   * @throws {InvalidTransactParams} When `params.depositResult.pendingNote.isOwned` is true —
   *   a self-owned deposit result means the caller built it via a self-deposit path instead of
   *   `prepareReshieldTransferDeposit`, which would silently reshield to the caller's own
   *   session instead of transferring to the intended recipient.
   * @throws {InvalidTransactParams} When `params.outputToken` or the deposit result's `tokenId` is the
   *   underlying of a configured yield share (plain pool rule: pass the share instead).
   */
  async prepareReshieldTransferQuote(params) {
    if (params.depositResult.pendingNote.isOwned) {
      throw new InvalidTransactParams(
        "depositResult is self-owned \u2014 build it via prepareReshieldTransferDeposit(), not a self-deposit path, or this would silently reshield instead of transfer"
      );
    }
    this.assertNotShareUnderlying(params.outputToken);
    this.assertNotShareUnderlying(params.depositResult.pendingNote?.tokenId);
    return this.reshieldDelegate.prepareReshieldQuote(params);
  }
  /** @inheritdoc IPoolSessionReshieldTransfer.relayReshieldTransfer */
  relayReshieldTransfer(params) {
    return this.reshieldDelegate.relayReshield(params);
  }
  /**
   * How `outputToken` is served: as a configured yield share, or (with a `depositDelegate`) as a
   * plain pool asset. A yield share wins when both could apply. A plain output that is the
   * underlying (funding token) of a configured share is refused: that asset only lands as the share.
   *
   * @throws {YieldTargetNotConfigured} When it is neither.
   * @throws {InvalidTransactParams} When a plain output is the underlying of a configured share.
   */
  resolveOutput(outputToken) {
    const target = yieldSwapDepositTargetFor(
      this.yieldDepositTargets,
      outputToken,
      (a, b) => this.addressEqualityComparator.equals(a, b)
    );
    if (target) return { kind: "yield", target };
    if (this.depositDelegate) {
      this.assertNotShareUnderlying(outputToken);
      return { kind: "plain", delegate: this.depositDelegate };
    }
    throw new YieldTargetNotConfigured(String(outputToken));
  }
  /**
   * Plain pool rule: an asset that has a yield share on this chain is only ever deposited as that
   * share, never into a plain pool. `fundingToken` is the share's underlying (or the native
   * sentinel for a native-mode share).
   *
   * @throws {InvalidTransactParams} When `token` is the funding token of a configured share.
   */
  assertNotShareUnderlying(token) {
    if (token === void 0) return;
    const shareOf = this.yieldDepositTargets.find(
      (t) => this.addressEqualityComparator.equals(t.fundingToken, token)
    );
    if (shareOf) {
      throw new InvalidTransactParams(
        `outputToken ${String(token)} has a configured yield share ${String(shareOf.shareToken)} on this chain and is never deposited into a plain pool. Pass the share as outputToken instead`
      );
    }
  }
};

// src/services/poolSessions/PoolSessionReshieldTransferCrosschain.ts
var PoolSessionReshieldTransferCrosschain = class {
  reshieldCrosschainDelegate;
  destinationYieldDepositTargets;
  addressEqualityComparator;
  logger;
  constructor(config, deps) {
    this.reshieldCrosschainDelegate = config.reshieldCrosschainDelegate;
    this.destinationYieldDepositTargets = config.destinationYieldDepositTargets;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.estimateReshieldTransferCrosschainAmount
   * @throws {YieldTargetNotConfigured} When `outputToken` has no configured destination yield-share target.
   */
  async estimateReshieldTransferCrosschainAmount(params) {
    this.assertYieldTargetConfigured(params.outputToken);
    return this.reshieldCrosschainDelegate.estimateReshieldCrosschainAmount(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.prepareReshieldTransferCrosschainDeposit
   * @throws {YieldTargetNotConfigured} When `outputToken` has no configured destination yield-share target.
   * @throws {DepositRecipientViewingKeyUnregistered} When `discoveryData.evmAddress` has no
   *   registered viewing key on the destination chain and `allowOutOfBandFallback` was not set.
   */
  async prepareReshieldTransferCrosschainDeposit(params) {
    const target = this.assertYieldTargetConfigured(params.outputToken);
    const recipient = params.noteAddressHash ? {
      noteAddressHash: params.noteAddressHash,
      noteData: params.noteData,
      depositSecret: params.depositSecret
    } : { discoveryData: params.discoveryData };
    this.logger?.info("Preparing reshield-transfer-crosschain deposit", {
      outputToken: params.outputToken
    });
    return target.prepareSwapDeposit(
      BigInt(params.totalDepositCost),
      CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM,
      recipient
    );
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.prepareReshieldTransferCrosschainQuote
   * @throws {InvalidTransactParams} When `params.depositResult.pendingNote.isOwned` is true —
   *   a self-owned deposit result means the caller built it via a self-deposit path instead of
   *   `prepareReshieldTransferCrosschainDeposit`, which would silently reshield to the caller's
   *   own session instead of transferring to the intended recipient.
   */
  async prepareReshieldTransferCrosschainQuote(params) {
    if (params.depositResult.pendingNote.isOwned) {
      throw new InvalidTransactParams(
        "depositResult is self-owned \u2014 build it via prepareReshieldTransferCrosschainDeposit(), not a self-deposit path, or this would silently reshield instead of transfer"
      );
    }
    return this.reshieldCrosschainDelegate.prepareReshieldCrosschainQuote(params);
  }
  /** @inheritdoc IPoolSessionReshieldTransferCrosschain.relayReshieldTransferCrosschain */
  relayReshieldTransferCrosschain(params) {
    return this.reshieldCrosschainDelegate.relayReshieldCrosschain(params);
  }
  /**
   * @throws {YieldTargetNotConfigured} When `outputToken` has no configured destination
   *   yield-share target.
   */
  assertYieldTargetConfigured(outputToken) {
    const target = yieldSwapDepositTargetFor(
      this.destinationYieldDepositTargets,
      outputToken,
      (a, b) => this.addressEqualityComparator.equals(a, b)
    );
    if (!target) {
      throw new YieldTargetNotConfigured(String(outputToken));
    }
    return target;
  }
};

// src/services/poolSessions/PoolSession.ts
var PoolSession = class {
  chainId;
  delegates;
  /**
   * Opaque chain-specific extensions bag, for a chain-specific subclass to read. `undefined`
   * unless the chain's builder supplied `buildChainExtensions` returning one.
   */
  chainExtensions;
  /** @internal Use {@link PoolSessionFactory.create} instead. */
  constructor(delegates) {
    this.chainId = delegates.chainId;
    this.delegates = delegates;
    this.chainExtensions = delegates.chainExtensions;
  }
  /** @inheritdoc IPoolSession.exportKeystoreLeafCache */
  exportKeystoreLeafCache() {
    return this.delegates.keystoreInteractor.exportLeafCache();
  }
  /**
   * @inheritdoc IPoolSession.exportStateLeafCache
   * @throws {PoolSessionLeafCacheBaseError} When poolVaultInteractor delegate is not configured.
   */
  exportStateLeafCache() {
    if (!this.delegates.poolVaultInteractor) {
      throw new PoolSessionLeafCacheBaseError(
        "State leaf cache export is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.poolVaultInteractor.exportLeafCache();
  }
  /**
   * @inheritdoc IPoolSessionDeposit.prepareDeposit
   * @throws {PoolSessionDepositBaseError} When deposit delegate is not configured.
   */
  prepareDeposit(params) {
    if (!this.delegates.deposit) {
      throw new PoolSessionDepositBaseError(
        "Deposit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.deposit.prepareDeposit(params);
  }
  /**
   * @inheritdoc IPoolSessionDeposit.prepareDepositFor
   * @throws {PoolSessionDepositBaseError} When deposit delegate is not configured.
   */
  prepareDepositFor(params) {
    if (!this.delegates.deposit) {
      throw new PoolSessionDepositBaseError(
        "Deposit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.deposit.prepareDepositFor(params);
  }
  /**
   * @inheritdoc IPoolSessionDeposit.deposit
   * @throws {PoolSessionDepositBaseError} When deposit delegate is not configured.
   */
  deposit(params) {
    if (!this.delegates.deposit) {
      throw new PoolSessionDepositBaseError(
        "Deposit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.deposit.deposit(params);
  }
  /**
   * @inheritdoc IPoolSessionDeposit.executeDeposit
   * @throws {PoolSessionDepositBaseError} When deposit delegate is not configured.
   */
  executeDeposit(result) {
    if (!this.delegates.deposit) {
      throw new PoolSessionDepositBaseError(
        "Deposit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.deposit.executeDeposit(result);
  }
  /**
   * @inheritdoc IPoolSessionDeposit.depositFor
   * @throws {PoolSessionDepositBaseError} When deposit delegate is not configured.
   */
  depositFor(params) {
    if (!this.delegates.deposit) {
      throw new PoolSessionDepositBaseError(
        "Deposit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.deposit.depositFor(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareColdStartTransfer
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  prepareColdStartTransfer(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.prepareColdStartTransfer(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareTransfer
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  prepareTransfer(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.prepareTransfer(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.relayTransfer
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  relayTransfer(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.relayTransfer(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.prepareWithdraw
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  prepareWithdraw(params) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.prepareWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.relayWithdraw
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  relayWithdraw(params) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.relayWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.prepareRegisterAndWithdrawRelay
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  prepareRegisterAndWithdrawRelay(params, registration) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.prepareRegisterAndWithdrawRelay(params, registration);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.registerAndWithdraw
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  registerAndWithdraw(params) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.registerAndWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.transfer
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  transfer(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.transfer(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.executeTransfer
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  executeTransfer(opts) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.executeTransfer(opts);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.generatePaymentRequest
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  generatePaymentRequest(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.generatePaymentRequest(params);
  }
  /**
   * @inheritdoc IPoolSessionTransfer.prepareFulfillPaymentRequest
   * @throws {PoolSessionTransactBaseError} When transfer delegate is not configured.
   */
  prepareFulfillPaymentRequest(params) {
    if (!this.delegates.transfer) {
      throw new PoolSessionTransactBaseError(
        "Transfer is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.transfer.prepareFulfillPaymentRequest(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.withdraw
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  withdraw(params) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.withdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdraw.executeWithdraw
   * @throws {PoolSessionTransactBaseError} When withdraw delegate is not configured.
   */
  executeWithdraw(result) {
    if (!this.delegates.withdraw) {
      throw new PoolSessionTransactBaseError(
        "Withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.withdraw.executeWithdraw(result);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.prepareBatchWithdraw
   * @throws {PoolSessionTransactBaseError} When batch withdraw delegate is not configured.
   */
  prepareBatchWithdraw(params) {
    if (!this.delegates.batchWithdraw) {
      throw new PoolSessionTransactBaseError(
        "Batch withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.batchWithdraw.prepareBatchWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.relayBatchWithdraw
   * @throws {PoolSessionTransactBaseError} When batch withdraw delegate is not configured.
   */
  relayBatchWithdraw(params) {
    if (!this.delegates.batchWithdraw) {
      throw new PoolSessionTransactBaseError(
        "Batch withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.batchWithdraw.relayBatchWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdrawAndSwap.prepareSwapQuote
   * @throws {PoolSessionTransactBaseError} When swap delegate is not configured.
   */
  prepareSwapQuote(params) {
    if (!this.delegates.withdrawAndSwap) {
      throw new PoolSessionTransactBaseError(
        "Withdraw-and-swap is not available. Provide a swapChainAdapter in PoolSessionConfig."
      );
    }
    return this.delegates.withdrawAndSwap.prepareSwapQuote(params);
  }
  /**
   * @inheritdoc IPoolSessionWithdrawAndSwap.relayWithdrawAndSwap
   * @throws {PoolSessionTransactBaseError} When swap delegate is not configured.
   */
  relayWithdrawAndSwap(params) {
    if (!this.delegates.withdrawAndSwap) {
      throw new PoolSessionTransactBaseError(
        "Withdraw-and-swap is not available. Provide a swapChainAdapter in PoolSessionConfig."
      );
    }
    return this.delegates.withdrawAndSwap.relayWithdrawAndSwap(params);
  }
  /**
   * @inheritdoc IPoolSessionReshield.estimateReshieldAmount
   * @throws {PoolSessionTransactBaseError} When reshield delegate is not configured.
   */
  estimateReshieldAmount(params) {
    if (!this.delegates.reshield) {
      throw new PoolSessionTransactBaseError(
        "Reshield is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshield.estimateReshieldAmount(params);
  }
  /**
   * @inheritdoc IPoolSessionReshield.prepareReshieldQuote
   * @throws {PoolSessionTransactBaseError} When reshield delegate is not configured.
   */
  prepareReshieldQuote(params) {
    if (!this.delegates.reshield) {
      throw new PoolSessionTransactBaseError(
        "Reshield is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshield.prepareReshieldQuote(params);
  }
  /**
   * @inheritdoc IPoolSessionReshield.relayReshield
   * @throws {PoolSessionTransactBaseError} When reshield delegate is not configured.
   */
  relayReshield(params) {
    if (!this.delegates.reshield) {
      throw new PoolSessionTransactBaseError(
        "Reshield is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshield.relayReshield(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.estimateReshieldCrosschainAmount
   * @throws {PoolSessionTransactBaseError} When reshieldCrosschain delegate is not configured.
   */
  estimateReshieldCrosschainAmount(params) {
    if (!this.delegates.reshieldCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldCrosschain is not available. Provide destinationChainId and destinationEntrypointInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldCrosschain.estimateReshieldCrosschainAmount(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.prepareReshieldCrosschainQuote
   * @throws {PoolSessionTransactBaseError} When reshieldCrosschain delegate is not configured.
   */
  prepareReshieldCrosschainQuote(params) {
    if (!this.delegates.reshieldCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldCrosschain is not available. Provide destinationChainId and destinationEntrypointInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldCrosschain.prepareReshieldCrosschainQuote(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldCrosschain.relayReshieldCrosschain
   * @throws {PoolSessionTransactBaseError} When reshieldCrosschain delegate is not configured.
   */
  relayReshieldCrosschain(params) {
    if (!this.delegates.reshieldCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldCrosschain is not available. Provide destinationChainId and destinationEntrypointInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldCrosschain.relayReshieldCrosschain(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.estimateReshieldTransferAmount
   * @throws {PoolSessionTransactBaseError} When reshieldTransfer delegate is not configured.
   */
  estimateReshieldTransferAmount(params) {
    if (!this.delegates.reshieldTransfer) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransfer is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransfer.estimateReshieldTransferAmount(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.prepareReshieldTransferDeposit
   * @throws {PoolSessionTransactBaseError} When reshieldTransfer delegate is not configured.
   */
  prepareReshieldTransferDeposit(params) {
    if (!this.delegates.reshieldTransfer) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransfer is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransfer.prepareReshieldTransferDeposit(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.prepareReshieldTransferQuote
   * @throws {PoolSessionTransactBaseError} When reshieldTransfer delegate is not configured.
   */
  prepareReshieldTransferQuote(params) {
    if (!this.delegates.reshieldTransfer) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransfer is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransfer.prepareReshieldTransferQuote(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransfer.relayReshieldTransfer
   * @throws {PoolSessionTransactBaseError} When reshieldTransfer delegate is not configured.
   */
  relayReshieldTransfer(params) {
    if (!this.delegates.reshieldTransfer) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransfer is not available. Provide poolVaultInteractor, aspClient, and a chain-extensions hook building it in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransfer.relayReshieldTransfer(params);
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.estimateReshieldTransferCrosschainAmount
   * @throws {PoolSessionTransactBaseError} When reshieldTransferCrosschain delegate is not configured.
   */
  estimateReshieldTransferCrosschainAmount(params) {
    if (!this.delegates.reshieldTransferCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransferCrosschain is not available. Provide destinationChainId, destinationEntrypointInteractor, and destinationYieldDepositTargets in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransferCrosschain.estimateReshieldTransferCrosschainAmount(
      params
    );
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.prepareReshieldTransferCrosschainDeposit
   * @throws {PoolSessionTransactBaseError} When reshieldTransferCrosschain delegate is not configured.
   */
  prepareReshieldTransferCrosschainDeposit(params) {
    if (!this.delegates.reshieldTransferCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransferCrosschain is not available. Provide destinationChainId, destinationEntrypointInteractor, and destinationYieldDepositTargets in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransferCrosschain.prepareReshieldTransferCrosschainDeposit(
      params
    );
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.prepareReshieldTransferCrosschainQuote
   * @throws {PoolSessionTransactBaseError} When reshieldTransferCrosschain delegate is not configured.
   */
  prepareReshieldTransferCrosschainQuote(params) {
    if (!this.delegates.reshieldTransferCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransferCrosschain is not available. Provide destinationChainId, destinationEntrypointInteractor, and destinationYieldDepositTargets in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransferCrosschain.prepareReshieldTransferCrosschainQuote(
      params
    );
  }
  /**
   * @inheritdoc IPoolSessionReshieldTransferCrosschain.relayReshieldTransferCrosschain
   * @throws {PoolSessionTransactBaseError} When reshieldTransferCrosschain delegate is not configured.
   */
  relayReshieldTransferCrosschain(params) {
    if (!this.delegates.reshieldTransferCrosschain) {
      throw new PoolSessionTransactBaseError(
        "ReshieldTransferCrosschain is not available. Provide destinationChainId, destinationEntrypointInteractor, and destinationYieldDepositTargets in PoolSessionConfig."
      );
    }
    return this.delegates.reshieldTransferCrosschain.relayReshieldTransferCrosschain(params);
  }
  /**
   * @inheritdoc ISwapProvider.getSwapStatus
   * @throws {SwapQuoteProviderBaseError} When swap provider is not configured.
   */
  getSwapStatus(params) {
    if (!this.delegates.swapProvider) {
      throw new SwapQuoteProviderBaseError(
        "Swap status tracking is not available. Provide swapAndDepositQuoteProvider in PoolSessionConfig."
      );
    }
    return this.delegates.swapProvider.getSwapStatus(params);
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.prepareSwapAndDeposit
   * @throws {PoolSessionSwapDepositBaseError} When swap-deposit delegate is not configured.
   */
  prepareSwapAndDeposit(params) {
    if (!this.delegates.swapDeposit) {
      throw new PoolSessionSwapDepositBaseError(
        "Swap-and-deposit is not available. Provide swapAndDepositQuoteProvider in PoolSessionConfig."
      );
    }
    return this.delegates.swapDeposit.prepareSwapAndDeposit(params);
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.executeSwapAndDeposit
   * @throws {PoolSessionSwapDepositBaseError} When swap-deposit delegate is not configured.
   */
  executeSwapAndDeposit(result) {
    if (!this.delegates.swapDeposit) {
      throw new PoolSessionSwapDepositBaseError(
        "Swap-and-deposit is not available. Provide swapAndDepositQuoteProvider in PoolSessionConfig."
      );
    }
    return this.delegates.swapDeposit.executeSwapAndDeposit(result);
  }
  /**
   * @inheritdoc IPoolSessionSwapDeposit.swapAndDeposit
   * @throws {PoolSessionSwapDepositBaseError} When swap-deposit delegate is not configured.
   */
  swapAndDeposit(params) {
    if (!this.delegates.swapDeposit) {
      throw new PoolSessionSwapDepositBaseError(
        "Swap-and-deposit is not available. Provide swapAndDepositQuoteProvider in PoolSessionConfig."
      );
    }
    return this.delegates.swapDeposit.swapAndDeposit(params);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.selfSubmitBatchWithdraw
   * @throws {PoolSessionTransactBaseError} When batch withdraw delegate is not configured.
   */
  selfSubmitBatchWithdraw(params) {
    if (!this.delegates.batchWithdraw) {
      throw new PoolSessionTransactBaseError(
        "Batch withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.batchWithdraw.selfSubmitBatchWithdraw(params);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.prepareSelfSubmitBatch
   * @throws {PoolSessionTransactBaseError} When batch withdraw delegate is not configured.
   */
  prepareSelfSubmitBatch(params) {
    if (!this.delegates.batchWithdraw) {
      throw new PoolSessionTransactBaseError(
        "Batch withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.batchWithdraw.prepareSelfSubmitBatch(params);
  }
  /**
   * @inheritdoc IPoolSessionBatchWithdraw.executeSelfSubmitBatch
   * @throws {PoolSessionTransactBaseError} When batch withdraw delegate is not configured.
   */
  executeSelfSubmitBatch(prepared) {
    if (!this.delegates.batchWithdraw) {
      throw new PoolSessionTransactBaseError(
        "Batch withdraw is not available. Provide poolVaultInteractor and aspClient in PoolSessionConfig."
      );
    }
    return this.delegates.batchWithdraw.executeSelfSubmitBatch(prepared);
  }
  /** @inheritdoc IPoolSessionKeystore.isKeystoreRegistered */
  isKeystoreRegistered() {
    return this.delegates.keystore.isKeystoreRegistered();
  }
  /** @inheritdoc IPoolSessionKeystore.prepareRegisterKeystore */
  prepareRegisterKeystore(options) {
    return this.delegates.keystore.prepareRegisterKeystore(options);
  }
  /** @inheritdoc IPoolSessionKeystore.prepareRelayedRegistration */
  prepareRelayedRegistration(options) {
    return this.delegates.keystore.prepareRelayedRegistration(options);
  }
  /** @inheritdoc IPoolSessionKeystore.buildSetAuthPolicyTypedData */
  buildSetAuthPolicyTypedData(deadline) {
    return this.delegates.keystore.buildSetAuthPolicyTypedData(deadline);
  }
  /** @inheritdoc IPoolSessionKeystore.registerKeystore */
  registerKeystore(options) {
    return this.delegates.keystore.registerKeystore(options);
  }
  /** @inheritdoc IPoolSessionKeystore.executeRegisterKeystore */
  executeRegisterKeystore(result) {
    return this.delegates.keystore.executeRegisterKeystore(result);
  }
  /** @inheritdoc IPoolSessionKeystore.getRevocableKeyIndex */
  getRevocableKeyIndex() {
    return this.delegates.keystore.getRevocableKeyIndex();
  }
  /** @inheritdoc IPoolSessionKeystore.discoverRevocableKeyIndex */
  discoverRevocableKeyIndex(config, gapLimit) {
    return this.delegates.keystore.discoverRevocableKeyIndex(config, gapLimit);
  }
  /** @inheritdoc IPoolSessionKeystore.prepareRotateRevocableKey */
  prepareRotateRevocableKey(config) {
    return this.delegates.keystore.prepareRotateRevocableKey(config);
  }
  /** @inheritdoc IPoolSessionKeystore.executeRotateRevocableKey */
  executeRotateRevocableKey(result) {
    return this.delegates.keystore.executeRotateRevocableKey(result);
  }
  /** @inheritdoc IPoolSessionKeystore.rotateRevocableKey */
  rotateRevocableKey(config) {
    return this.delegates.keystore.rotateRevocableKey(config);
  }
  /**
   * @inheritdoc IPoolSessionRagequit.prepareRageQuit
   * @throws {PoolSessionRagequitBaseError} When ragequit delegate is not configured.
   */
  prepareRageQuit(params) {
    if (!this.delegates.ragequit) {
      throw new PoolSessionRagequitBaseError(
        "Ragequit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.ragequit.prepareRageQuit(params);
  }
  /**
   * @inheritdoc IPoolSessionRagequit.rageQuit
   * @throws {PoolSessionRagequitBaseError} When ragequit delegate is not configured.
   */
  rageQuit(params) {
    if (!this.delegates.ragequit) {
      throw new PoolSessionRagequitBaseError(
        "Ragequit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.ragequit.rageQuit(params);
  }
  /**
   * @inheritdoc IPoolSessionRagequit.executeRageQuit
   * @throws {PoolSessionRagequitBaseError} When ragequit delegate is not configured.
   */
  executeRageQuit(result) {
    if (!this.delegates.ragequit) {
      throw new PoolSessionRagequitBaseError(
        "Ragequit is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.ragequit.executeRageQuit(result);
  }
  /**
   * @inheritdoc IPoolSessionNoteDiscovery.discoverNotes
   * @throws {NoteDiscoveryScanFailed} When note discovery delegate is not configured.
   */
  async discoverNotes(params) {
    if (!this.delegates.noteDiscovery) {
      throw new NoteDiscoveryScanFailed(
        "Note discovery is not available. Provide poolVaultInteractor and dataService in PoolSessionConfig."
      );
    }
    return this.delegates.noteDiscovery.discoverNotes(params);
  }
  /**
   * @inheritdoc IPoolSessionNoteDiscovery.purgePhantomNotes
   * @throws {NoteDiscoveryScanFailed} When note discovery delegate is not configured.
   */
  async purgePhantomNotes(params) {
    if (!this.delegates.noteDiscovery) {
      throw new NoteDiscoveryScanFailed(
        "Note discovery is not available. Provide poolVaultInteractor and dataService in PoolSessionConfig."
      );
    }
    return this.delegates.noteDiscovery.purgePhantomNotes(params);
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.addNotes
   * @throws {PoolSessionNoteManagerBaseError} When the note manager delegate is not configured.
   */
  addNotes(params) {
    if (!this.delegates.noteManager) {
      throw new PoolSessionNoteManagerBaseError(
        "addNotes is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.noteManager.addNotes(params);
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.markNotesSpent
   * @throws {PoolSessionNoteManagerBaseError} When the note manager delegate is not configured.
   */
  markNotesSpent(params) {
    if (!this.delegates.noteManager) {
      throw new PoolSessionNoteManagerBaseError(
        "markNotesSpent is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.noteManager.markNotesSpent(params);
  }
  /**
   * @inheritdoc IPoolSessionNoteManager.markNotesExited
   * @throws {PoolSessionNoteManagerBaseError} When the note manager delegate is not configured.
   */
  markNotesExited(params) {
    if (!this.delegates.noteManager) {
      throw new PoolSessionNoteManagerBaseError(
        "markNotesExited is not available. Provide poolVaultInteractor in PoolSessionConfig."
      );
    }
    return this.delegates.noteManager.markNotesExited(params);
  }
  /** @inheritdoc IPoolSessionExport.exportAccount */
  exportAccount() {
    return this.delegates.export.exportAccount();
  }
  /** @inheritdoc IPoolSessionExport.importAccount */
  importAccount(data) {
    return this.delegates.export.importAccount(data);
  }
  /** @inheritdoc IPoolSessionExport.exportAccountSealed */
  exportAccountSealed(passphrase) {
    return this.delegates.export.exportAccountSealed(passphrase);
  }
  /** @inheritdoc IPoolSessionExport.importAccountSealed */
  importAccountSealed(sealed, passphrase) {
    return this.delegates.export.importAccountSealed(sealed, passphrase);
  }
  /** @inheritdoc IPoolSessionExport.importReceivedNote */
  importReceivedNote(note) {
    return this.delegates.export.importReceivedNote(note);
  }
};

// src/services/poolSessions/PoolSessionFactory.ts
var PoolSessionFactory = class {
  /**
   * Creates a new {@link PoolSession} from a unified configuration.
   *
   * Each internal session receives only the dependencies it needs,
   * extracted from the shared config.
   *
   * @param config - Unified configuration with every dependency supplied explicitly, including
   *   every chain-specific codec (`contextHashService`, `payoutRoutingCodec`,
   *   `addressFieldConverter`, `relayBatchCodec`, `preparedTxVerifier`,
   *   `addressEqualityComparator`, `addressSchema`, `paymentRequestService`) — there is no
   *   chain-agnostic fallback for any of them, so this class never defaults them itself.
   * @param deps - Optional shared dependencies (e.g. logger).
   * @param SessionClass - Optional session subclass to construct instead of the base
   *   `PoolSession` — used by `createEvmPoolSession` to return an `EvmPoolSession` (which adds
   *   `yield`/`yields`/`yieldFor`, reading `chainExtensions`) without this class needing to know
   *   `EvmPoolSession` exists. Defaults to `PoolSession` itself.
   * @returns A fully initialized session of type `TSession` (`PoolSession` unless overridden).
   */
  static create(config, deps, SessionClass) {
    const logger = deps?.logger;
    const {
      preparedTxVerifier,
      payoutRoutingCodec,
      addressFieldConverter,
      addressEqualityComparator,
      contextHashService,
      relayBatchCodec,
      addressSchema,
      emptyAddress,
      paymentRequestService
    } = config;
    const genericCryptoService = config.cryptoService;
    const poolVaultInteractor = config.poolVaultInteractor;
    const buildDeposit = poolVaultInteractor ? (entrypointInteractor) => new PoolSessionDeposit(
      {
        ownerAddress: config.ownerAddress,
        cryptoService: genericCryptoService,
        witnessPreparationService: config.witnessPreparationService,
        proofService: config.proofService,
        entrypointInteractor,
        noteManager: config.noteManager,
        aspClient: config.aspClient,
        keystoreManager: config.keystoreManager,
        keystoreInteractor: config.keystoreInteractor,
        noteComputationService: config.noteComputationService,
        poolVaultInteractor,
        rpcInteractor: config.rpcInteractor,
        contextHashService,
        preparedTxVerifier,
        addressFieldConverter,
        addressEqualityComparator,
        addressSchema
      },
      { logger }
    ) : void 0;
    const deposit = buildDeposit?.(config.entrypointInteractor);
    const keystore = new PoolSessionKeystore(
      {
        ownerAddress: config.ownerAddress,
        chainId: config.chainId,
        keystoreManager: config.keystoreManager,
        keystoreInteractor: config.keystoreInteractor,
        noteComputationService: config.noteComputationService,
        hashService: config.hashService,
        merkleService: config.merkleService,
        cryptoService: config.cryptoService,
        rpcInteractor: config.rpcInteractor,
        preparedTxVerifier,
        addressFieldConverter,
        addressSchema
      },
      { logger }
    );
    const ragequit = config.poolVaultInteractor ? new PoolSessionRagequit(
      {
        ownerAddress: config.ownerAddress,
        poolVaultInteractor: config.poolVaultInteractor,
        noteManager: config.noteManager,
        keystoreManager: config.keystoreManager,
        witnessPreparationService: config.witnessPreparationService,
        proofService: config.proofService,
        keystoreInteractor: config.keystoreInteractor,
        rpcInteractor: config.rpcInteractor,
        preparedTxVerifier,
        addressFieldConverter,
        addressSchema
      },
      { logger }
    ) : void 0;
    const transactCore = config.poolVaultInteractor && config.aspClient ? new TransactOrchestrator(
      {
        ownerAddress: config.ownerAddress,
        noteManager: config.noteManager,
        keystoreManager: config.keystoreManager,
        witnessPreparationService: config.witnessPreparationService,
        proofService: config.proofService,
        keystoreInteractor: config.keystoreInteractor,
        poolVaultInteractor: config.poolVaultInteractor,
        aspClient: config.aspClient,
        cryptoService: genericCryptoService,
        noteComputationService: config.noteComputationService,
        rpcInteractor: config.rpcInteractor,
        contextHashService,
        payoutRoutingCodec,
        relayBatchCodec,
        addressFieldConverter,
        addressEqualityComparator,
        addressSchema
      },
      { logger }
    ) : void 0;
    const transfer = transactCore ? new PoolSessionTransfer(
      {
        ownerAddress: config.ownerAddress,
        core: transactCore,
        relayerInteractor: config.relayerInteractor,
        rpcInteractor: config.rpcInteractor,
        relayedTxConfirmer: config.relayedTxConfirmer,
        cryptoService: genericCryptoService,
        noteComputationService: config.noteComputationService,
        keystoreInteractor: config.keystoreInteractor,
        paymentRequestService,
        preparedTxVerifier,
        addressFieldConverter,
        addressSchema
      },
      { logger }
    ) : void 0;
    const withdraw = transactCore ? new PoolSessionWithdraw(
      {
        core: transactCore,
        relayerInteractor: config.relayerInteractor,
        rpcInteractor: config.rpcInteractor,
        // PoolSessionWithdrawConfig.keystore is concretely EVM-typed by design (its
        // relayed-registration flow signs EIP-712 typed data — see this class's own
        // doc comment); a Stellar keystore has no equivalent yet, so this cast is a
        // documented EVM-only boundary, not a real widening.
        keystore,
        preparedTxVerifier,
        payoutRoutingCodec,
        addressSchema,
        emptyAddress,
        relayedTxConfirmer: config.relayedTxConfirmer
      },
      { logger }
    ) : void 0;
    const batchWithdraw = transactCore ? new PoolSessionBatchWithdraw(
      {
        orchestrator: new BatchWithdrawOrchestrator(
          {
            core: transactCore,
            noteManager: config.noteManager,
            payoutRoutingCodec,
            addressEqualityComparator,
            preparedTxVerifier,
            emptyAddress
          },
          { logger }
        ),
        noteManager: config.noteManager,
        relayerInteractor: config.relayerInteractor,
        rpcInteractor: config.rpcInteractor,
        relayedTxConfirmer: config.relayedTxConfirmer
      },
      { logger }
    ) : void 0;
    const withdrawAndSwap = transactCore && config.swapChainAdapter ? new PoolSessionWithdrawAndSwap(
      {
        chainId: config.chainId,
        core: transactCore,
        relayerInteractor: config.relayerInteractor,
        rpcInteractor: config.rpcInteractor,
        entrypointInteractor: config.entrypointInteractor,
        addressEqualityComparator,
        emptyAddress,
        swapQuoteProvider: config.swapQuoteProvider,
        swapChainAdapter: config.swapChainAdapter,
        relaySwapsAddress: config.relaySwapsAddress
      },
      { logger }
    ) : void 0;
    const noteDiscoveryService = config.noteDiscoveryService ?? new NoteDiscoveryService(
      {
        cryptoService: genericCryptoService,
        hashService: config.hashService,
        noteComputationService: config.noteComputationService,
        addressFieldConverter
      },
      { logger }
    );
    const noteDiscovery = config.poolVaultInteractor ? new PoolSessionNoteDiscovery(
      {
        ownerAddress: config.ownerAddress,
        noteDiscoveryService,
        noteManager: config.noteManager,
        keystoreManager: config.keystoreManager,
        poolVaultInteractor: config.poolVaultInteractor,
        aspDataProvider: config.aspDataProvider,
        aspClient: config.aspClient,
        noteComputationService: config.noteComputationService,
        addressFieldConverter,
        paymentRequestService,
        // Only an interactor that can actually report finality (EVM's) is passed
        // on; the narrowed `ITxReceiptWaiter` other chains supply has no such
        // method and gets the `unsupported` rule.
        rpcInteractor: typeof config.rpcInteractor.getFinalizedBlockNumber === "function" ? config.rpcInteractor : void 0
      },
      { logger }
    ) : void 0;
    const exportSession = new PoolSessionExport(
      {
        noteManager: config.noteManager,
        noteComputationService: config.noteComputationService,
        addressFieldConverter,
        addressEqualityComparator,
        paymentRequestService,
        ownerAddress: config.ownerAddress,
        chainId: config.chainId,
        addressSchema
      },
      { logger }
    );
    const noteManager = config.poolVaultInteractor ? new PoolSessionNoteManager(
      {
        noteManager: config.noteManager,
        poolVaultInteractor: config.poolVaultInteractor,
        addressSchema
      },
      { logger }
    ) : void 0;
    const extensions = config.buildChainExtensions?.({
      // Same documented EVM-only boundary as `genericCryptoService` above —
      // `buildChainExtensions` is only ever supplied by EVM's own factory, whose
      // config is always the default-shaped `ICryptoService<DeriveFromSignatureConfig>`.
      config,
      deposit,
      buildDeposit: buildDeposit ? (overrides) => buildDeposit(overrides.entrypointInteractor) : void 0,
      transactCore,
      logger
    }) ?? {};
    const Session = SessionClass ?? PoolSession;
    return new Session({
      chainId: config.chainId,
      keystoreInteractor: config.keystoreInteractor,
      poolVaultInteractor: config.poolVaultInteractor,
      deposit,
      transfer,
      withdraw,
      batchWithdraw,
      withdrawAndSwap: extensions.withdrawAndSwap ?? withdrawAndSwap,
      swapDeposit: extensions.swapDeposit,
      reshield: extensions.reshield,
      reshieldCrosschain: extensions.reshieldCrosschain,
      reshieldTransfer: extensions.reshieldTransfer,
      reshieldTransferCrosschain: extensions.reshieldTransferCrosschain,
      swapProvider: config.swapAndDepositQuoteProvider ?? config.swapQuoteProvider,
      keystore,
      ragequit,
      noteDiscovery,
      noteManager,
      export: exportSession,
      // `ChainSessionExtensions.chainExtensions` stays `unknown` at the config-type level
      // (PoolSessionConfig isn't itself parameterized by TExtensions — see its own doc); the
      // caller passing a `SessionClass` is the one asserting what TExtensions actually is.
      chainExtensions: extensions.chainExtensions
    });
  }
};

// src/services/poolSessions/payoutRoutingGuard.ts
function assertDecodedPayoutRoutingMatchesQuote(decoded, expectedRecipient, expectedFeeAmount, expectedNativeGas) {
  if (String(decoded.recipient).toLowerCase() !== String(expectedRecipient).toLowerCase()) {
    throw new InvalidTransactParams(
      `Relayer feeCommitment recipient ${decoded.recipient} does not match caller recipient ${expectedRecipient}`
    );
  }
  if (decoded.feeAmount !== expectedFeeAmount) {
    throw new InvalidTransactParams(
      `Relayer feeCommitment feeAmount ${decoded.feeAmount} does not match quote.feeAmount ${expectedFeeAmount}`
    );
  }
  if (typeof expectedNativeGas === "bigint") {
    if (decoded.nativeGas !== expectedNativeGas) {
      throw new InvalidTransactParams(
        `Relayer feeCommitment nativeGas ${decoded.nativeGas} does not match expected ${expectedNativeGas}`
      );
    }
    return;
  }
  if (!expectedNativeGas.requested && decoded.nativeGas !== 0n) {
    throw new InvalidTransactParams(
      `Relayer feeCommitment nativeGas ${decoded.nativeGas} must be 0 when extraGas was not requested`
    );
  }
  if (expectedNativeGas.requested && decoded.nativeGas === 0n) {
    throw new InvalidTransactParams(
      "Relayer feeCommitment nativeGas is 0 although extraGas was requested \u2014 the recipient would receive no gas top-up"
    );
  }
}

// src/errors/BatchWithdraw.ts
var BatchWithdrawBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "BatchWithdrawBaseError";
  }
};
var EmptyBatchSelection = class extends BatchWithdrawBaseError {
  /** @param tokenId - The asset that has no active notes. */
  constructor(tokenId) {
    super(`No active notes to withdraw for token ${tokenId}`);
    this.name = "EmptyBatchSelection";
  }
};
var BatchTooLarge = class extends BatchWithdrawBaseError {
  constructor(required, max) {
    super(`Batch would need ${required} transacts but the maximum is ${max}`);
    this.name = "BatchTooLarge";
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
var BatchRoutingMismatch = class extends BatchWithdrawBaseError {
  constructor(routingCount, groupCount) {
    super(
      `Batch fee commitment encodes ${routingCount} payout routings but ${groupCount} note groups were selected`
    );
    this.name = "BatchRoutingMismatch";
  }
};
var BatchRoutingInvalid = class extends BatchWithdrawBaseError {
  /** @param index - The batch item whose routing failed validation. */
  /** @param reason - What specifically diverged for that item. */
  constructor(index, reason) {
    super(`Batch routing for item ${index} is invalid: ${reason}`);
    this.name = "BatchRoutingInvalid";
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

// src/services/poolSessions/selectNotesForFullWithdraw.ts
function selectNotesForFullWithdraw(args) {
  const { notes, tokenId, maxInputs } = args;
  const active = notes.filter(
    (note) => note.status === "ACTIVE" /* ACTIVE */ && BigInt(note.value) > 0n
  );
  if (active.length === 0) {
    throw new EmptyBatchSelection(tokenId);
  }
  const byLabel = /* @__PURE__ */ new Map();
  for (const note of active) {
    const lineage = byLabel.get(note.label) ?? [];
    lineage.push(note);
    byLabel.set(note.label, lineage);
  }
  const groups = [];
  for (const label of [...byLabel.keys()].sort()) {
    const lineage = byLabel.get(label).slice().sort((a, b) => a.commitment < b.commitment ? -1 : 1);
    for (let i = 0; i < lineage.length; i += maxInputs) {
      const chunk = lineage.slice(i, i + maxInputs);
      groups.push({
        label,
        inputCommitments: chunk.map((note) => note.commitment),
        amountOut: chunk.reduce((sum, note) => sum + BigInt(note.value), 0n)
      });
    }
  }
  return groups;
}

// src/services/poolSessions/yieldEarned.ts
function computeYieldEarned(args) {
  const { share, shareDecimals, notes, depositFacts, rateSeries, events, exchangeRateNow, now } = args;
  if (rateSeries === null || rateSeries.observations.length === 0) {
    return unavailable("no-rate-series");
  }
  if (depositFacts === null) {
    return unavailable("no-deposit-facts");
  }
  if (events.incomplete === true) {
    return unavailable("inconsistent", "the event snapshot dropped spend rows");
  }
  if (exchangeRateNow <= 0n) {
    return unavailable("inconsistent", "exchangeRateNow is not positive");
  }
  if (rateSeries.share.toLowerCase() !== share.toLowerCase()) {
    return unavailable("inconsistent", `rate series is for ${rateSeries.share}, not ${share}`);
  }
  if (rateSeries.shareDecimals !== shareDecimals) {
    return unavailable(
      "inconsistent",
      `rate series shareDecimals ${rateSeries.shareDecimals} differ from the deployment's ${shareDecimals}`
    );
  }
  const seriesIssue = rateSeriesIssue(rateSeries, exchangeRateNow, now);
  if (seriesIssue !== null) {
    return unavailable("inconsistent", seriesIssue);
  }
  if (!Number.isInteger(shareDecimals) || shareDecimals < 0) {
    return unavailable("inconsistent", "shareDecimals is not a non-negative integer");
  }
  const shareUnit = 10n ** BigInt(shareDecimals);
  const inceptionRate = 10n ** BigInt(rateSeries.assetDecimals);
  const rateAt = (t) => bracketRate(rateSeries, inceptionRate, t, exchangeRateNow, now);
  const index = indexInputs(share, notes, depositFacts, events);
  if (typeof index === "string") {
    return unavailable("inconsistent", index);
  }
  const flows = [];
  let valueIn = 0n;
  let sharesIn = 0n;
  let valueOut = 0n;
  let sharesOut = 0n;
  let heldShares = 0n;
  for (const note of notes) {
    const commitment = keyOf(note.commitment);
    const fact = index.factByCommitment.get(commitment);
    if (fact !== void 0) {
      const flow2 = depositFlow(note, fact);
      if (typeof flow2 === "string") return unavailable("inconsistent", flow2);
      flows.push(flow2);
      valueIn += flow2.underlying;
      sharesIn += flow2.shares;
      continue;
    }
    if (note.originatedHere || index.depositEventSet.has(commitment)) {
      return unavailable("deposit-fact-missing");
    }
    const origin = index.spendByOutput.get(commitment);
    if (origin === void 0) {
      return unavailable("unresolved-origin");
    }
    if (index.ourSpends.has(origin)) {
      continue;
    }
    if (note.createdAt === null) {
      return unavailable("note-timestamp-missing");
    }
    const bracket = rateAt(note.createdAt);
    if (bracket === null) return unavailable("rate-coverage-gap");
    const flow = rateFlow("received", origin.txHash, note.createdAt, note.shares, bracket, {
      shareUnit,
      direction: "in"
    });
    flows.push(flow);
    valueIn += flow.underlying;
    sharesIn += flow.shares;
  }
  for (const spend of events.spends) {
    if (!index.ourSpends.has(spend)) continue;
    let inputShares = 0n;
    for (const nullifier of spend.nullifierHashes) {
      const note = index.noteByNullifier.get(keyOf(nullifier));
      if (note !== void 0) inputShares += note.shares;
    }
    let ownedOutputShares = 0n;
    for (const commitment of spend.outputCommitments) {
      const note = index.noteByCommitment.get(keyOf(commitment));
      if (note !== void 0) ownedOutputShares += note.shares;
    }
    const out = inputShares - ownedOutputShares;
    if (out < 0n) {
      return unavailable(
        "inconsistent",
        "a spend produced more owned shares than it consumed"
      );
    }
    if (out === 0n) continue;
    if (spend.withdrawnShares !== null && spend.withdrawnShares > out) {
      return unavailable("inconsistent", "a spend withdrew more shares than it consumed");
    }
    if (spend.at === null) return unavailable("exit-timestamp-missing");
    const bracket = rateAt(spend.at);
    if (bracket === null) return unavailable("rate-coverage-gap");
    for (const leg of splitExit(out, spend.withdrawnShares)) {
      const flow = rateFlow(leg.kind, spend.txHash, spend.at, leg.shares, bracket, {
        shareUnit,
        direction: "out"
      });
      flows.push(flow);
      valueOut += flow.underlying;
      sharesOut += flow.shares;
    }
  }
  for (const note of notes) {
    if (index.consumedBySpend.has(note)) continue;
    const commitment = keyOf(note.commitment);
    const ragequit = index.ragequitByCommitment.get(commitment);
    if (ragequit !== void 0) {
      if (ragequit.at === null) return unavailable("exit-timestamp-missing");
      const bracket = rateAt(ragequit.at);
      if (bracket === null) return unavailable("rate-coverage-gap");
      const flow = rateFlow("ragequit", ragequit.txHash, ragequit.at, note.shares, bracket, {
        shareUnit,
        direction: "out"
      });
      flows.push(flow);
      valueOut += flow.underlying;
      sharesOut += flow.shares;
      continue;
    }
    if (note.status === "SPENT" /* SPENT */ || note.status === "EXITED" /* EXITED */ || note.status === "EXIT_PENDING" /* EXIT_PENDING */) {
      return unavailable("exit-timestamp-missing");
    }
    heldShares += note.shares;
  }
  if (sharesIn !== sharesOut + heldShares) {
    return unavailable(
      "inconsistent",
      `shares do not conserve across ${notes.length} notes and ${flows.length} flows`
    );
  }
  const heldNow = heldShares * exchangeRateNow;
  const heldUnderlyingNow = heldNow / shareUnit;
  const heldRoundingLoss = heldNow % shareUnit === 0n ? 0n : 1n;
  const earnedTotal = valueOut + heldUnderlyingNow - valueIn;
  const maxUnderstatement = flows.reduce((sum, flow) => sum + flow.understatementBound, 0n) + heldRoundingLoss;
  if (earnedTotal < -maxUnderstatement) {
    return unavailable("inconsistent", "earned is negative beyond its own bound");
  }
  const basisOut = sharesIn === 0n ? 0n : ceilDiv(valueIn * sharesOut, sharesIn);
  const earnedRealized = valueOut - basisOut;
  const earnedUnrealized = earnedTotal - earnedRealized;
  flows.sort(compareFlows);
  return {
    status: "ok",
    share,
    heldShares,
    heldUnderlyingNow,
    valueIn,
    valueOut,
    earnedTotal,
    earnedRealized,
    earnedUnrealized,
    maxUnderstatement,
    flows,
    asOf: {
      exchangeRateNow,
      latestObservation: rateSeries.observations[rateSeries.observations.length - 1],
      now
    }
  };
}
function yieldEarnedEventsFromSnapshot(snapshot) {
  const lostSpends = (snapshot.drops?.transacts?.dropped ?? 0) > 0;
  const lostRagequits = (snapshot.drops?.ragequits?.dropped ?? 0) > 0;
  return {
    ...lostSpends || lostRagequits ? { incomplete: true } : {},
    deposits: snapshot.deposits.map((row) => ({ commitment: row.outputCommitment })),
    spends: snapshot.transacts.map((row) => ({
      txHash: row.txHash,
      at: isoToSeconds(row.blockTimestamp),
      nullifierHashes: row.nullifierHashes,
      outputCommitments: row.outputCommitments,
      withdrawnShares: row.withdrawnValue === null ? null : BigInt(row.withdrawnValue)
    })),
    ragequits: snapshot.ragequits.map((row) => ({
      txHash: row.txHash,
      at: isoToSeconds(row.blockTimestamp),
      commitment: row.commitment
    }))
  };
}
var FLOW_ORDER = {
  deposit: 0,
  received: 1,
  withdrawn: 2,
  sent: 3,
  spent: 4,
  ragequit: 5
};
function unavailable(reason, detail) {
  return detail === void 0 ? { status: "unavailable", reason } : { status: "unavailable", reason, detail };
}
function keyOf(value) {
  return bigintToHex(BigInt(value));
}
function ceilDiv(numerator, denominator) {
  return (numerator + denominator - 1n) / denominator;
}
function isoToSeconds(value) {
  if (value === null) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? Math.floor(ms / 1e3) : null;
}
function rateSeriesIssue(series, exchangeRateNow, now) {
  if (!Number.isInteger(series.assetDecimals) || series.assetDecimals < 0) {
    return "rate series assetDecimals is not a non-negative integer";
  }
  const inceptionRate = 10n ** BigInt(series.assetDecimals);
  let previous = series.observations[0];
  if (previous.exchangeRate < inceptionRate) {
    return "rate series starts below the inception rate";
  }
  for (const observation of series.observations.slice(1)) {
    if (observation.timestamp < previous.timestamp) return "rate series is not ascending";
    if (observation.exchangeRate < previous.exchangeRate) {
      return "rate series is not monotone";
    }
    previous = observation;
  }
  const latestBeforeNow = [...series.observations].reverse().find((o) => o.timestamp <= now);
  if (latestBeforeNow !== void 0 && exchangeRateNow < latestBeforeNow.exchangeRate) {
    return "exchangeRateNow is below the latest observation at or before now";
  }
  return null;
}
function bracketRate(series, inceptionRate, t, exchangeRateNow, now) {
  if (t > now) return null;
  const observations = series.observations;
  let lo = 0;
  let hi = observations.length;
  while (lo < hi) {
    const mid = lo + hi >>> 1;
    if (observations[mid].timestamp < t) lo = mid + 1;
    else hi = mid;
  }
  const ceilObservation = observations[lo];
  const floorObservation = ceilObservation !== void 0 && ceilObservation.timestamp === t ? ceilObservation : observations[lo - 1];
  if (floorObservation === void 0) {
    return {
      floor: inceptionRate,
      ceil: ceilObservation.exchangeRate,
      source: "rate-series-clamped"
    };
  }
  if (ceilObservation === void 0) {
    return {
      floor: floorObservation.exchangeRate,
      ceil: exchangeRateNow,
      source: "exchange-rate-now"
    };
  }
  return {
    floor: floorObservation.exchangeRate,
    ceil: ceilObservation.exchangeRate,
    source: "rate-series"
  };
}
function indexInputs(share, notes, depositFacts, events) {
  const shareKey = share.toLowerCase();
  const factByCommitment = /* @__PURE__ */ new Map();
  for (const fact of depositFacts) {
    if (fact.asset.toLowerCase() !== shareKey) continue;
    factByCommitment.set(keyOf(fact.outputCommitment), fact);
  }
  const depositEventSet = new Set(events.deposits.map((d) => keyOf(d.commitment)));
  const spendByNullifier = /* @__PURE__ */ new Map();
  const spendByOutput = /* @__PURE__ */ new Map();
  for (const spend of events.spends) {
    for (const nullifier of spend.nullifierHashes)
      spendByNullifier.set(keyOf(nullifier), spend);
    for (const commitment of spend.outputCommitments) {
      spendByOutput.set(keyOf(commitment), spend);
    }
  }
  const ragequitByCommitment = /* @__PURE__ */ new Map();
  for (const ragequit of events.ragequits) {
    ragequitByCommitment.set(keyOf(ragequit.commitment), ragequit);
  }
  const noteByNullifier = /* @__PURE__ */ new Map();
  const noteByCommitment = /* @__PURE__ */ new Map();
  const ourSpends = /* @__PURE__ */ new Set();
  const consumedBySpend = /* @__PURE__ */ new Set();
  for (const note of notes) {
    if (note.shares < 0n) return "a note has negative shares";
    const commitment = keyOf(note.commitment);
    if (noteByCommitment.has(commitment)) return "two notes share a commitment";
    noteByCommitment.set(commitment, note);
    noteByNullifier.set(keyOf(note.nullifier), note);
    const spend = spendByNullifier.get(keyOf(note.nullifier));
    if (spend !== void 0) {
      ourSpends.add(spend);
      consumedBySpend.add(note);
    }
  }
  return {
    factByCommitment,
    depositEventSet,
    spendByOutput,
    ragequitByCommitment,
    noteByNullifier,
    noteByCommitment,
    ourSpends,
    consumedBySpend
  };
}
var DEPOSIT_BASIS_SLACK = 2n;
function depositFlow(note, fact) {
  if (fact.noteShares !== note.shares) return "a deposit fact's shares differ from the note";
  if (fact.totalSharesMinted <= 0n || fact.noteShares > fact.totalSharesMinted) {
    return "a deposit fact's share split is malformed";
  }
  const numerator = fact.grossUnderlying * fact.noteShares;
  const underlying = ceilDiv(numerator, fact.totalSharesMinted);
  return {
    kind: "deposit",
    txHash: fact.txHash,
    at: fact.blockTimestamp,
    shares: note.shares,
    underlying,
    basisSource: "deposit-facts",
    understatementBound: (numerator % fact.totalSharesMinted === 0n ? 0n : 1n) + DEPOSIT_BASIS_SLACK
  };
}
function rateFlow(kind, txHash, at, shares, bracket, opts) {
  const rate = opts.direction === "in" ? bracket.ceil : bracket.floor;
  const scaled = shares * rate;
  const exact = scaled % opts.shareUnit === 0n;
  const underlying = opts.direction === "in" ? ceilDiv(scaled, opts.shareUnit) : scaled / opts.shareUnit;
  const width = ceilDiv(shares * (bracket.ceil - bracket.floor), opts.shareUnit);
  return {
    kind,
    txHash,
    at,
    shares,
    underlying,
    basisSource: bracket.source,
    understatementBound: width + (exact ? 0n : 1n)
  };
}
function splitExit(out, withdrawnShares) {
  if (withdrawnShares === null) return [{ kind: "spent", shares: out }];
  const withdrawn = withdrawnShares < out ? withdrawnShares : out;
  const legs = [];
  if (withdrawn > 0n) legs.push({ kind: "withdrawn", shares: withdrawn });
  if (out - withdrawn > 0n) legs.push({ kind: "sent", shares: out - withdrawn });
  return legs;
}
function compareFlows(a, b) {
  if (a.at !== b.at) return a.at - b.at;
  if (FLOW_ORDER[a.kind] !== FLOW_ORDER[b.kind]) return FLOW_ORDER[a.kind] - FLOW_ORDER[b.kind];
  return a.shares < b.shares ? -1 : a.shares > b.shares ? 1 : 0;
}

// src/services/poolSessions/PoolSessionYieldDeposit.ts
var PoolSessionYieldDeposit = class {
  deployment;
  deposit;
  router;
  yieldToken;
  codec;
  logger;
  constructor(config, deps) {
    this.deployment = config.deployment;
    this.deposit = config.deposit;
    this.router = config.router;
    this.yieldToken = config.yieldToken;
    this.codec = config.codec;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionYieldDeposit.sharesForUnderlying
   * @throws {InvalidYieldAmount} When `underlyingAmount` is not positive.
   */
  async sharesForUnderlying(underlyingAmount) {
    if (underlyingAmount <= 0n) {
      throw new InvalidYieldAmount(`underlyingAmount must be > 0, got ${underlyingAmount}`);
    }
    return this.yieldToken.previewDeposit(underlyingAmount);
  }
  /**
   * @inheritdoc IPoolSessionYieldDeposit.sizeSharesForBudget
   * @throws {InvalidYieldAmount} When `budget` cannot cover the deposit's fixed costs.
   */
  async sizeSharesForBudget(budget, headroomPpm = DEPOSIT_RATE_HEADROOM_PPM) {
    if (budget <= 0n) {
      throw new InvalidYieldAmount(`budget must be > 0, got ${budget}`);
    }
    const headroom = ppmHeadroom(budget, headroomPpm);
    const spendNow = budget - headroom;
    const supplyBuffer = await this.router.supplyBufferUnits();
    const principal = spendNow - supplyBuffer;
    if (principal <= 0n) {
      throw new InvalidYieldAmount(
        `budget ${budget} cannot cover the deposit's fixed costs (${headroom} headroom + ${supplyBuffer} supply buffer)`,
        {
          code: "yieldBudgetBelowFixedCosts",
          side: "spent",
          values: { budget, headroom, zapBuffer: supplyBuffer }
        }
      );
    }
    const capacity = await this.yieldToken.previewDeposit(principal);
    if (capacity <= 0n) {
      throw new InvalidYieldAmount(`budget ${budget} buys no shares at the current rate`);
    }
    const probeValue = capacity > 10000n ? capacity : 10000n;
    const probe = await this.router.quote(probeValue);
    const feeBps = inferVettingFeeBps(probeValue, probe.total);
    const shares = feeBps === 0n ? capacity : (YIELD_BPS_DENOMINATOR * (capacity + 1n) - 1n) / (YIELD_BPS_DENOMINATOR + feeBps);
    if (shares <= 0n) {
      throw new InvalidYieldAmount(`budget ${budget} buys no shares once fees are paid`);
    }
    const { underlyingNeeded } = shares === probeValue ? probe : await this.router.quote(shares);
    if (underlyingNeeded > spendNow) {
      throw new InvalidYieldAmount(
        `router quote ${underlyingNeeded} exceeds the spendable budget ${spendNow}: the rate or fee moved while sizing, size again`,
        // Both figures are the UNDERLYING the wallet pays (`budget` is documented as "the
        // underlying the wallet may spend"), not the shares being bought.
        {
          code: "invalidYieldAmount",
          side: "spent",
          values: { quote: underlyingNeeded, budget: spendNow }
        }
      );
    }
    return { shares, underlyingNeeded, maxUnderlyingIn: budget, headroom };
  }
  /**
   * @inheritdoc IPoolSessionYieldDeposit.prepareYieldDeposit
   * @throws {InvalidYieldAmount} When the requested share `value` is not positive, or `maxUnderlyingIn`
   *   is below the router's quoted `underlyingNeeded`.
   * @throws {UnexpectedDepositCalldata} When the codec cannot read the base deposit transaction.
   */
  async prepareYieldDeposit(params) {
    const sharesValue = this.parseShareValue(params.value);
    const prep = await this.deposit.prepareDeposit({
      tokenId: this.deployment.shareToken,
      value: bigintToHex(sharesValue)
    });
    return this.prepareYieldDepositInternal(prep, sharesValue, params);
  }
  /**
   * @inheritdoc IPoolSessionYieldDeposit.prepareYieldDepositFor
   * @throws {InvalidYieldAmount} When the requested share `value` is not positive, or `maxUnderlyingIn`
   *   is below the router's quoted `underlyingNeeded`.
   * @throws {UnexpectedDepositCalldata} When the codec cannot read the base deposit transaction.
   * @throws {DepositRecipientViewingKeyUnregistered} When `discoveryData.evmAddress` has no
   *   registered viewing key and `allowOutOfBandFallback` was not set.
   */
  async prepareYieldDepositFor(params) {
    const sharesValue = this.parseShareValue(params.value);
    const prep = params.noteAddressHash ? await this.deposit.prepareDepositFor({
      tokenId: this.deployment.shareToken,
      value: bigintToHex(sharesValue),
      noteAddressHash: params.noteAddressHash,
      noteData: params.noteData,
      depositSecret: params.depositSecret
    }) : await this.deposit.prepareDepositFor({
      tokenId: this.deployment.shareToken,
      value: bigintToHex(sharesValue),
      discoveryData: params.discoveryData
    });
    const prepared = await this.prepareYieldDepositInternal(prep, sharesValue, params);
    return prep.noteSecret ? { ...prepared, noteSecret: prep.noteSecret } : prepared;
  }
  /**
   * Shared pipeline behind both `prepareYieldDeposit` and `prepareYieldDepositFor`: re-targets
   * the base deposit at the router via the chain's {@link IYieldRouterCodec}, binds the spend
   * cap, and plans the underlying approval.
   *
   * @param prep - The base deposit result (self-owned or deposit-for).
   * @param sharesValue - The already-validated share value (`parseShareValue(params.value)`),
   *   parsed by the caller before building `prep` so an invalid value short-circuits ahead of
   *   the witness + ZK proof, not after.
   * @param params - The share value and optional spend cap / funding source.
   * @throws {InvalidYieldAmount} When `maxUnderlyingIn` is below the router's quoted `underlyingNeeded`.
   * @throws {UnexpectedDepositCalldata} When the codec cannot read the base deposit transaction.
   */
  async prepareYieldDepositInternal(prep, sharesValue, params) {
    const { underlyingNeeded } = await this.router.quote(sharesValue);
    const maxUnderlyingIn = params.maxUnderlyingIn ?? defaultMaxUnderlyingIn(underlyingNeeded);
    if (maxUnderlyingIn < underlyingNeeded) {
      throw new InvalidYieldAmount(
        `maxUnderlyingIn ${maxUnderlyingIn} is below the quoted underlyingNeeded ${underlyingNeeded}`
      );
    }
    const depositTx = await this.codec.encodeDepositExactShares(prep.depositTx, {
      deployment: this.deployment,
      sharesValue,
      maxUnderlyingIn
    });
    const approvalTxs = await this.codec.planDepositFunding({
      deployment: this.deployment,
      maxUnderlyingIn,
      fundingSource: params.fundingSource ?? "wallet"
    });
    const approvalTx = approvalTxs[approvalTxs.length - 1] ?? null;
    this.logger?.debug("prepared yield deposit", {
      sharesValue: sharesValue.toString(),
      underlyingNeeded: underlyingNeeded.toString(),
      maxUnderlyingIn: maxUnderlyingIn.toString()
    });
    return {
      pendingNote: prep.pendingNote,
      approvalTxs,
      approvalTx,
      depositTx,
      sharesValue,
      underlyingNeeded,
      maxUnderlyingIn
    };
  }
  /**
   * Validates the requested share `value`.
   *
   * @throws {InvalidYieldAmount} When the value is not positive.
   */
  parseShareValue(value) {
    if (value <= 0n) {
      throw new InvalidYieldAmount(`value must be > 0, got ${value}`);
    }
    return value;
  }
};
function defaultMaxUnderlyingIn(underlyingNeeded) {
  if (underlyingNeeded <= 0n) return 0n;
  return underlyingNeeded + ppmHeadroom(underlyingNeeded);
}
function ppmHeadroom(amount, ppm = DEPOSIT_RATE_HEADROOM_PPM) {
  const ceilHeadroom = (amount * ppm + YIELD_PPM_DENOMINATOR - 1n) / YIELD_PPM_DENOMINATOR;
  return ceilHeadroom > 0n ? ceilHeadroom : 1n;
}
function inferVettingFeeBps(value, total) {
  if (value <= 0n || total <= value) return 0n;
  const feeShares = total - value;
  return (feeShares * YIELD_BPS_DENOMINATOR + value - 1n) / value;
}

// src/services/poolSessions/PoolSessionYieldWithdraw.ts
var PoolSessionYieldWithdraw = class {
  deployment;
  orchestrator;
  router;
  codec;
  payoutRoutingCodec;
  addressEqualityComparator;
  emptyAddress;
  logger;
  constructor(config, deps) {
    this.deployment = config.deployment;
    this.orchestrator = config.orchestrator;
    this.router = config.router;
    this.codec = config.codec;
    this.payoutRoutingCodec = config.payoutRoutingCodec;
    this.addressEqualityComparator = config.addressEqualityComparator;
    this.emptyAddress = config.emptyAddress;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionYieldWithdraw.prepareYieldWithdraw
   * @throws {InvalidYieldAddress} When `recipient` is the empty address.
   * @throws {InvalidYieldAmount} When an amount is non-positive or the fee exceeds `amountOut`.
   * @throws {UnexpectedWithdrawCalldata} When the codec cannot read the base transact transaction.
   */
  async prepareYieldWithdraw(params) {
    this.assertRecipient(params.recipient);
    const amountOutShares = this.parsePositive(params.amountOut, "amountOut");
    const feeShares = this.parseNonNegative(params.feeAmount ?? 0n, "feeAmount");
    if (feeShares > amountOutShares) {
      throw new InvalidYieldAmount(
        `feeAmount (${feeShares}) exceeds amountOut (${amountOutShares})`,
        // Share-denominated: the relayer fee on this route is taken in shares and converted
        // pro-rata on-chain, so neither figure is in the underlying the recipient receives.
        {
          code: "yieldFeeExceedsAmountOut",
          side: "spent",
          values: { fee: feeShares, amountOut: amountOutShares }
        }
      );
    }
    const recipientShares = amountOutShares - feeShares;
    const nativeGas = params.nativeGas ?? 0n;
    if (nativeGas < 0n) {
      throw new InvalidYieldAmount(`nativeGas must be >= 0, got ${nativeGas}`);
    }
    const nativeGasHex = `0x${nativeGas.toString(16)}`;
    const feeRecipient = params.feeRecipient ?? params.recipient;
    const slippageBps = this.parseSlippage(params.slippageBps);
    const transactParams = {
      processor: this.deployment.router,
      data: this.payoutRoutingCodec.encode({
        recipient: params.recipient,
        feeRecipient,
        feeAmount: feeShares,
        nativeGas
      })
    };
    const tx = await this.orchestrator.prepareTransact({
      inputCommitments: params.inputCommitments,
      amount: bigintToHex(params.amount),
      tokenId: this.deployment.shareToken,
      relayAddress: this.deployment.router,
      feeAmount: bigintToHex(feeShares),
      processorAddress: this.deployment.router,
      amountOut: bigintToHex(amountOutShares),
      recipientAddress: params.recipient,
      nativeGas: nativeGasHex,
      feeRecipient,
      transactParams
    });
    const quotedUnderlyingOut = await this.router.quoteWithdraw(recipientShares);
    const minUnderlyingOut = quotedUnderlyingOut * (YIELD_BPS_DENOMINATOR - slippageBps) / YIELD_BPS_DENOMINATOR;
    const withdrawTx = await this.codec.encodeWithdrawToUnderlying(tx.transactTx, {
      deployment: this.deployment,
      minUnderlyingOut,
      nativeGas
    });
    this.logger?.debug("prepared yield withdraw", {
      recipientShares: recipientShares.toString(),
      quotedUnderlyingOut: quotedUnderlyingOut.toString(),
      minUnderlyingOut: minUnderlyingOut.toString()
    });
    return {
      withdrawTx,
      changePendingNotes: tx.changePendingNotes,
      spentNotes: tx.spentNotes,
      recipientShares,
      quotedUnderlyingOut,
      minUnderlyingOut
    };
  }
  /**
   * @inheritdoc IPoolSessionYieldWithdraw.prepareYieldWithdrawRelay
   * @throws {InvalidYieldAddress} When `recipient` is the empty address.
   * @throws {InvalidYieldAmount} When `amountOut` is malformed/non-positive or `slippageBps` is out of range.
   * @throws {InvalidTransactParams} When the signed commitment's asset, amounts or routing diverge
   *   from the caller's intent.
   * @throws {FeeCommitmentExpired} When the signed commitment has already expired.
   */
  async prepareYieldWithdrawRelay(params) {
    this.assertRecipient(params.recipient);
    const amountOutShares = this.parsePositive(params.amountOut, "amountOut");
    const slippageBps = this.parseSlippage(params.slippageBps);
    assertFeeCommitmentLive(params.signedFeeCommitment.expiration);
    if (String(params.signedFeeCommitment.asset).toLowerCase() !== String(this.deployment.shareToken).toLowerCase()) {
      throw new InvalidTransactParams(
        `signedFeeCommitment.asset ${String(params.signedFeeCommitment.asset)} does not match share token ${String(this.deployment.shareToken)}`
      );
    }
    const feeShares = this.parseCommitmentAmount(params.signedFeeCommitment.feeAmount, "feeAmount");
    const amountSentShares = this.parseCommitmentAmount(
      params.signedFeeCommitment.amountSent,
      "amountSent"
    );
    if (amountSentShares !== amountOutShares) {
      throw new InvalidTransactParams(
        `signedFeeCommitment.amountSent ${amountSentShares} does not match amountOut ${amountOutShares}`,
        {
          code: "commitmentAmountSentMismatch",
          side: "spent",
          values: { amountSent: amountSentShares, expected: amountOutShares }
        }
      );
    }
    if (feeShares > amountOutShares) {
      throw new InvalidTransactParams(
        `signedFeeCommitment.feeAmount ${feeShares} exceeds amountOut ${amountOutShares}`,
        {
          code: "commitmentFeeExceedsAmountOut",
          side: "spent",
          values: { fee: feeShares, amountOut: amountOutShares }
        }
      );
    }
    assertDecodedPayoutRoutingMatchesQuote(
      this.decodeRouting(params.signedFeeCommitment.data),
      params.recipient,
      feeShares,
      { requested: params.extraGas ?? false }
    );
    const transactParams = {
      processor: this.deployment.router,
      data: params.signedFeeCommitment.data
    };
    const { proof, notesData, changePendingNotes, spentNotes } = await this.orchestrator.prepareTransact({
      inputCommitments: params.inputCommitments,
      amount: bigintToHex(params.amount),
      tokenId: this.deployment.shareToken,
      relayAddress: this.deployment.router,
      feeAmount: "0x0",
      processorAddress: this.deployment.router,
      amountOut: bigintToHex(amountOutShares),
      recipientAddress: params.recipient,
      transactParams
    });
    const recipientShares = amountOutShares - feeShares;
    const quotedUnderlyingOut = await this.router.quoteWithdraw(recipientShares);
    const minUnderlyingOut = quotedUnderlyingOut * (YIELD_BPS_DENOMINATOR - slippageBps) / YIELD_BPS_DENOMINATOR;
    const relayParams = {
      proof,
      noteData: notesData,
      signedFeeCommitment: params.signedFeeCommitment,
      inputNullifierNumber: spentNotes.length,
      outputCommitmentNumber: changePendingNotes.length,
      processorAddress: this.deployment.router,
      minUnderlyingOut: bigintToHex(minUnderlyingOut)
    };
    this.logger?.debug("prepared relayed yield withdraw", {
      recipientShares: recipientShares.toString(),
      quotedUnderlyingOut: quotedUnderlyingOut.toString(),
      minUnderlyingOut: minUnderlyingOut.toString()
    });
    return {
      relayParams,
      changePendingNotes,
      spentNotes,
      recipientShares,
      quotedUnderlyingOut,
      minUnderlyingOut
    };
  }
  /** @throws {InvalidYieldAddress} When `recipient` is the chain's empty address. */
  assertRecipient(recipient) {
    if (this.addressEqualityComparator.equals(recipient, this.emptyAddress)) {
      throw new InvalidYieldAddress("withdraw recipient is the zero address");
    }
  }
  /** @throws {InvalidYieldAmount} When `value` is not strictly positive. */
  parsePositive(value, label) {
    const parsed = this.parseNonNegative(value, label);
    if (parsed <= 0n) {
      throw new InvalidYieldAmount(`${label} must be > 0, got ${parsed}`);
    }
    return parsed;
  }
  /** @throws {InvalidYieldAmount} When `value` is negative. */
  parseNonNegative(value, label) {
    if (value < 0n) {
      throw new InvalidYieldAmount(`${label} must be >= 0, got ${value}`);
    }
    return value;
  }
  /** @throws {InvalidYieldAmount} When the slippage is outside [0, 10000] bps. */
  parseSlippage(slippageBps) {
    const bps = slippageBps ?? WITHDRAW_SLIPPAGE_BPS;
    if (bps < 0n || bps > YIELD_BPS_DENOMINATOR) {
      throw new InvalidYieldAmount(`slippageBps out of range: ${bps}`);
    }
    return bps;
  }
  /** @throws {InvalidTransactParams} When the relayer's routing cannot be decoded. */
  decodeRouting(data) {
    try {
      return this.payoutRoutingCodec.decode(data);
    } catch (error) {
      throw new InvalidTransactParams(
        `Failed to decode relayer feeCommitment.data: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }
  /** @throws {InvalidTransactParams} When a commitment amount is empty, malformed or negative. */
  parseCommitmentAmount(value, field) {
    if (value === void 0 || value === null || value === "") {
      throw new InvalidTransactParams(`signedFeeCommitment.${field} is empty`);
    }
    let parsed;
    try {
      parsed = BigInt(value);
    } catch {
      throw new InvalidTransactParams(`signedFeeCommitment.${field} is not a valid integer: ${value}`);
    }
    if (parsed < 0n) {
      throw new InvalidTransactParams(`signedFeeCommitment.${field} is negative: ${value}`);
    }
    return parsed;
  }
};

// src/services/poolSessions/PoolSessionYieldEarned.ts
var PoolSessionYieldEarned = class {
  deployment;
  noteManager;
  keystoreManager;
  noteComputationService;
  yieldToken;
  logger;
  constructor(config, deps) {
    this.deployment = config.deployment;
    this.noteManager = config.noteManager;
    this.keystoreManager = config.keystoreManager;
    this.noteComputationService = config.noteComputationService;
    this.yieldToken = config.yieldToken;
    this.logger = deps?.logger;
  }
  /**
   * @inheritdoc IPoolSessionYieldEarned.compute
   */
  async compute(input) {
    const share = this.deployment.shareToken;
    const notes = this.reduceNotes(String(share));
    const exchangeRateNow = await this.yieldToken.exchangeRate();
    const result = computeYieldEarned({
      share,
      shareDecimals: this.deployment.shareDecimals,
      notes,
      depositFacts: input.depositFacts,
      rateSeries: input.rateSeries,
      events: input.events,
      exchangeRateNow,
      now: input.now ?? Math.floor(Date.now() / 1e3)
    });
    this.logger?.debug("Yield earned computed", {
      share,
      notes: notes.length,
      status: result.status,
      reason: result.status === "unavailable" ? result.reason : void 0
    });
    return result;
  }
  reduceNotes(share) {
    const shareKey = share.toLowerCase();
    const nullifyingKey = this.keystoreManager.getPrivateNullifyingKey();
    return this.noteManager.getNotes().filter((note) => note.isOwned && String(note.tokenId).toLowerCase() === shareKey).map((note) => ({
      commitment: note.commitment,
      nullifier: this.noteComputationService.computeNullifier(nullifyingKey, note.commitment),
      shares: BigInt(note.value),
      status: note.status,
      createdAt: noteTimestamp(note.createdAtBlock),
      originatedHere: note.depositSecret !== void 0
    }));
  }
};
function noteTimestamp(createdAtBlock) {
  let value;
  try {
    value = BigInt(createdAtBlock);
  } catch {
    return null;
  }
  if (value < BigInt(MIN_PLAUSIBLE_NOTE_TIMESTAMP)) return null;
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(value);
}

// src/services/contractInteractors/EntrypointInteractor.ts
var EntrypointInteractor = class {
  adapter;
  addressSchema;
  allowanceArgsSchema;
  constructor(config) {
    this.adapter = config.adapter;
    this.addressSchema = config.addressSchema;
    this.allowanceArgsSchema = makeAllowanceArgsSchema(config.addressSchema);
  }
  /** @inheritdoc IEntrypointInteractor.getAddress */
  getAddress() {
    return this.adapter.getAddress();
  }
  /** @inheritdoc IEntrypointInteractor.getPoolVaultAddress */
  async getPoolVaultAddress() {
    return this.adapter.getPoolVaultAddressRaw();
  }
  /** @inheritdoc IEntrypointInteractor.getASPRegistryAddress */
  async getASPRegistryAddress() {
    return this.adapter.getASPRegistryAddressRaw();
  }
  /** @inheritdoc IEntrypointInteractor.getAssetConfig
   * @throws {InvalidAddressArgument} When the asset address is invalid.
   */
  async getAssetConfig(asset) {
    const validatedAsset = this.addressSchema.safeParse(asset);
    if (!validatedAsset.success) {
      throw new InvalidAddressArgument(validatedAsset.error.issues[0].message);
    }
    return this.adapter.getAssetConfigRaw(asset);
  }
  /** @inheritdoc IEntrypointInteractor.getAllowance
   * @throws {InvalidAddressArgument} When any address argument is invalid.
   */
  async getAllowance(token, owner, spender) {
    const validated = this.allowanceArgsSchema.safeParse({ token, owner, spender });
    if (!validated.success) {
      throw new InvalidAddressArgument(validated.error.issues[0].message);
    }
    return bigintToHex(await this.adapter.getAllowanceRaw(token, owner, spender));
  }
  /** @inheritdoc IEntrypointInteractor.encodeDeposit */
  encodeDeposit(proof, noteData, aspCiphertext, msgValue, asset) {
    return this.adapter.encodeDeposit(proof, noteData, aspCiphertext, msgValue, asset);
  }
  /** @inheritdoc IEntrypointInteractor.encodeApprove */
  encodeApprove(token, amount) {
    return this.adapter.encodeApprove(token, amount);
  }
  /** @inheritdoc IEntrypointInteractor.submitTransaction */
  async submitTransaction(tx) {
    return this.adapter.submit(tx);
  }
};

// src/services/contractInteractors/PoolVaultInteractor.ts
var PoolVaultInteractor = class {
  adapter;
  deploymentBlock;
  /**
   * State-tree leaf cache — instance-scoped, delta-fetched from `cachedToBlock + 1` instead of
   * re-scanning from `deploymentBlock` every call. A `PoolSessionBuilder` constructs exactly one
   * `PoolVaultInteractor` per session, bound to that session's own adapter — no pooling or reuse
   * across chains.
   */
  cachedLeaves = [];
  cachedToBlock;
  /** In-progress {@link getStateLeaves} call, if any — shared by concurrent callers instead of racing two scans of the same range. */
  inFlightFetch;
  constructor(config, deps) {
    this.adapter = config.adapter;
    this.deploymentBlock = config.deploymentBlock;
    if (deps?.seed) {
      this.cachedLeaves = deps.seed.leaves.slice();
      this.cachedToBlock = deps.seed.toBlock;
    }
  }
  /** @inheritdoc IPoolVaultInteractor.getAddress */
  getAddress() {
    return this.adapter.getAddress();
  }
  /** @inheritdoc IPoolVaultInteractor.getCurrentCursor */
  async getCurrentCursor() {
    return `0x${(await this.adapter.getCurrentCursor()).toString(16)}`;
  }
  /** @inheritdoc IPoolVaultInteractor.resolveTokenId */
  async resolveTokenId(fieldValue) {
    return this.adapter.resolveTokenId(fieldValue);
  }
  /** @inheritdoc IPoolVaultInteractor.getCommitmentTimestamp
   * @throws {InvalidHashArgument} When the commitment hash is not valid hex.
   */
  async getCommitmentTimestamp(commitmentHash) {
    const validated = HexSchema.safeParse(commitmentHash);
    if (!validated.success) {
      throw new InvalidHashArgument(validated.error.issues[0].message);
    }
    return bigintToHex(await this.adapter.getCommitmentValue(commitmentHash));
  }
  /** @inheritdoc IPoolVaultInteractor.getNullifierTimestamp
   * @throws {InvalidHashArgument} When the nullifier hash is not valid hex.
   */
  async getNullifierTimestamp(nullifierHash) {
    const validated = HexSchema.safeParse(nullifierHash);
    if (!validated.success) {
      throw new InvalidHashArgument(validated.error.issues[0].message);
    }
    return bigintToHex(await this.adapter.getNullifierValue(nullifierHash));
  }
  /** @inheritdoc IPoolVaultInteractor.isKnownRoot
   * @throws {InvalidHashArgument} When the root is not valid hex.
   */
  async isKnownRoot(root) {
    const validated = HexSchema.safeParse(root);
    if (!validated.success) {
      throw new InvalidHashArgument(validated.error.issues[0].message);
    }
    return this.adapter.isKnownRootRaw(root);
  }
  /** @inheritdoc IPoolVaultInteractor.getStateLeaves
   *
   * Delta-fetches from `cachedToBlock + 1` on every call after the first, instead of
   * re-scanning from `deploymentBlock` every time. Concurrent calls share the same
   * in-flight scan via `inFlightFetch`.
   */
  async getStateLeaves() {
    if (this.inFlightFetch) {
      return this.inFlightFetch;
    }
    const fetchPromise = this.getStateLeavesFromEvents();
    this.inFlightFetch = fetchPromise;
    try {
      return await fetchPromise;
    } finally {
      if (this.inFlightFetch === fetchPromise) {
        this.inFlightFetch = void 0;
      }
    }
  }
  /** @inheritdoc IPoolVaultInteractor.exportLeafCache */
  exportLeafCache() {
    if (this.cachedToBlock === void 0) {
      return void 0;
    }
    return { toBlock: this.cachedToBlock, leaves: this.cachedLeaves.slice() };
  }
  /** @inheritdoc IPoolVaultInteractor.getNoteEvents */
  async getNoteEvents(fromBlock, toBlock) {
    return this.adapter.fetchNoteEvents(fromBlock, toBlock);
  }
  /** @inheritdoc IPoolVaultInteractor.getTransactedEvents */
  async getTransactedEvents(fromBlock, toBlock) {
    return this.adapter.fetchTransactedEvents(fromBlock, toBlock);
  }
  /** @inheritdoc IPoolVaultInteractor.extractSpentNullifiers */
  extractSpentNullifiers(logs) {
    return this.adapter.extractSpentNullifiers(logs);
  }
  /** @inheritdoc IPoolVaultInteractor.getDepositedEvents */
  async getDepositedEvents(fromBlock, toBlock) {
    return this.adapter.fetchDepositedEvents(fromBlock, toBlock);
  }
  /** @inheritdoc IPoolVaultInteractor.getRagequitEvents */
  async getRagequitEvents(fromBlock, toBlock) {
    return this.adapter.fetchRagequitEvents(fromBlock, toBlock);
  }
  /** @inheritdoc IPoolVaultInteractor.encodeRagequit */
  encodeRagequit(proof, asset) {
    return this.adapter.encodeRagequit(proof, asset);
  }
  /** @inheritdoc IPoolVaultInteractor.encodeTransact */
  encodeTransact(proof, transactPubSignals, transactParams, noteData, asset, options) {
    return this.adapter.encodeTransact(
      proof,
      transactPubSignals,
      transactParams,
      noteData,
      asset,
      options
    );
  }
  /** @inheritdoc IPoolVaultInteractor.submitTransaction */
  async submitTransaction(tx) {
    return this.adapter.submit(tx);
  }
  /**
   * Reconstructs state leaves from the adapter's leaf-insertion deltas, merging them into the
   * cache. Only commits once the whole delta has parsed cleanly — a mid-parse throw must leave
   * the previous cache untouched so the next call retries the same range rather than skipping it.
   */
  async getStateLeavesFromEvents() {
    const currentCursor = await this.adapter.getCurrentCursor();
    const fromCursor = this.cachedToBlock !== void 0 ? this.cachedToBlock + 1n : this.deploymentBlock;
    if (this.cachedToBlock !== void 0 && fromCursor !== void 0 && fromCursor > currentCursor) {
      return this.cachedLeaves;
    }
    const deltas = await this.adapter.fetchLeafInsertions(fromCursor, currentCursor);
    const leaves = this.cachedLeaves.slice();
    for (const { startIndex, newLeaves } of deltas) {
      for (let i = 0; i < newLeaves.length; i++) {
        leaves[startIndex + i] = newLeaves[i];
      }
    }
    this.cachedLeaves = leaves;
    this.cachedToBlock = currentCursor;
    return leaves;
  }
};

// src/services/contractInteractors/KeystoreInteractor.ts
var KeystoreInteractor = class {
  adapter;
  deploymentBlock;
  addressSchema;
  /**
   * Keystore leaf cache — same pattern, same per-chain safety rationale as
   * `PoolVaultInteractor.cachedLeaves`: instance-scoped, delta-fetched from `cachedToBlock + 1`.
   * A `PoolSessionBuilder` constructs exactly one `KeystoreInteractor` per session, bound to
   * that session's own adapter — no pooling or reuse across chains.
   */
  cachedLeaves = [];
  cachedToBlock;
  /** In-progress {@link getKeystoreLeaves} call, if any — shared by concurrent callers instead of racing two scans of the same range. */
  inFlightFetch;
  constructor(config, deps) {
    this.adapter = config.adapter;
    this.deploymentBlock = config.deploymentBlock;
    this.addressSchema = config.addressSchema;
    if (deps?.seed) {
      this.cachedLeaves = deps.seed.leaves.slice();
      this.cachedToBlock = deps.seed.toBlock;
    }
  }
  /** @inheritdoc IKeystoreInteractor.getAddress */
  getAddress() {
    return this.adapter.getAddress();
  }
  /** @inheritdoc IKeystoreInteractor.getNullifyingKeyHash
   * @throws {InvalidAddressArgument} When the account address is invalid.
   */
  async getNullifyingKeyHash(account) {
    const validatedAccount = this.addressSchema.safeParse(account);
    if (!validatedAccount.success) {
      throw new InvalidAddressArgument(validatedAccount.error.issues[0].message);
    }
    return this.adapter.getNullifyingKeyHashRaw(account);
  }
  /** @inheritdoc IKeystoreInteractor.getViewingKey
   * @throws {InvalidAddressArgument} When the account address is invalid.
   */
  async getViewingKey(account) {
    const validatedAccount = this.addressSchema.safeParse(account);
    if (!validatedAccount.success) {
      throw new InvalidAddressArgument(validatedAccount.error.issues[0].message);
    }
    return this.adapter.getViewingKeyRaw(account);
  }
  /** @inheritdoc IKeystoreInteractor.isKnownRoot
   * @throws {InvalidHashArgument} When the root is not valid hex.
   */
  async isKnownRoot(root) {
    const validatedRoot = HexSchema.safeParse(root);
    if (!validatedRoot.success) {
      throw new InvalidHashArgument(validatedRoot.error.issues[0].message);
    }
    return this.adapter.isKnownRootRaw(root);
  }
  /** @inheritdoc IKeystoreInteractor.getKeystoreLeaves
   *
   * Delta-fetches from `cachedToBlock + 1` on every call after the first, instead of
   * re-scanning from `deploymentBlock` every time. Concurrent calls share the same in-flight
   * scan via `inFlightFetch`.
   */
  async getKeystoreLeaves() {
    if (this.inFlightFetch) {
      return this.inFlightFetch;
    }
    const fetchPromise = this.fetchAndCacheLeaves();
    this.inFlightFetch = fetchPromise;
    try {
      return await fetchPromise;
    } finally {
      if (this.inFlightFetch === fetchPromise) {
        this.inFlightFetch = void 0;
      }
    }
  }
  /** @inheritdoc IKeystoreInteractor.exportLeafCache */
  exportLeafCache() {
    if (this.cachedToBlock === void 0) {
      return void 0;
    }
    return { toBlock: this.cachedToBlock, leaves: this.cachedLeaves.slice() };
  }
  /** @inheritdoc IKeystoreInteractor.getCurrentAuthorizerDigest
   * @throws {InvalidAddressArgument} When the account address is malformed.
   */
  async getCurrentAuthorizerDigest(account) {
    const addrValidation = this.addressSchema.safeParse(account);
    if (!addrValidation.success) {
      throw new InvalidAddressArgument(addrValidation.error.issues[0].message);
    }
    return this.adapter.getCurrentAuthorizerDigestRaw(account);
  }
  /** @inheritdoc IKeystoreInteractor.encodeSetAuthPolicy */
  encodeSetAuthPolicy(authDigest, nullifyingKeyHash, sequenceOffset) {
    return this.adapter.encodeSetAuthPolicy(authDigest, nullifyingKeyHash, sequenceOffset);
  }
  /** @inheritdoc IKeystoreInteractor.encodeUpdateAuthPolicy */
  encodeUpdateAuthPolicy(oldAuthDigest, newAuthDigest, siblingNodes) {
    return this.adapter.encodeUpdateAuthPolicy(oldAuthDigest, newAuthDigest, siblingNodes);
  }
  /** @inheritdoc IKeystoreInteractor.encodeSetViewingKey
   * @throws {InvalidHashArgument} When the viewing key is not a valid 32-byte X25519 public key.
   */
  encodeSetViewingKey(viewingKey, sequenceOffset) {
    const hex = viewingKey.slice(2);
    if (hex.length !== 64) {
      throw new InvalidHashArgument(
        `Expected a 32-byte X25519 public key, got ${viewingKey}`
      );
    }
    return this.adapter.encodeSetViewingKey(viewingKey, sequenceOffset);
  }
  /** @inheritdoc IKeystoreInteractor.submitTransaction */
  async submitTransaction(tx) {
    return this.adapter.submit(tx);
  }
  /** @inheritdoc IKeystoreInteractor.signTypedData */
  async signTypedData(typedData) {
    return this.adapter.signTypedData(typedData);
  }
  /** @inheritdoc IKeystoreInteractor.buildRegistrationAuthorization */
  async buildRegistrationAuthorization(args) {
    return this.adapter.buildRegistrationAuthorization(args);
  }
  /** @inheritdoc IKeystoreInteractor.signRegistrationAuthorization */
  async signRegistrationAuthorization(authorization) {
    return this.adapter.signRegistrationAuthorization(authorization);
  }
  /**
   * Reconstructs keystore leaves from the adapter's leaf deltas, merging them into the cache.
   * Inserts are applied first (sequential positions), then updates (in-place overwrites,
   * bounds-checked against the resulting size) — same two-pass semantics as before, to avoid
   * phantom "0x0" gaps. Only commits once the whole delta has parsed cleanly.
   */
  async fetchAndCacheLeaves() {
    const currentCursor = await this.adapter.getCurrentCursor();
    const fromCursor = this.cachedToBlock !== void 0 ? this.cachedToBlock + 1n : this.deploymentBlock;
    if (this.cachedToBlock !== void 0 && fromCursor !== void 0 && fromCursor > currentCursor) {
      return this.cachedLeaves;
    }
    const { inserted, updated } = await this.adapter.fetchLeafDeltas(
      fromCursor,
      currentCursor
    );
    const leaves = this.cachedLeaves.slice();
    for (const { leafIndex, newLeaf } of inserted) {
      leaves[leafIndex] = newLeaf;
    }
    for (const { leafIndex, newLeaf } of updated) {
      if (leafIndex >= leaves.length) {
        throw new InvalidContractResult(
          `LeafUpdated index ${leafIndex} is out of bounds (${leaves.length} leaves inserted)`
        );
      }
      leaves[leafIndex] = newLeaf;
    }
    this.cachedLeaves = leaves;
    this.cachedToBlock = currentCursor;
    return leaves;
  }
};
var NO_STORE = { cache: "no-store" };
var HttpASPDataProvider = class {
  aspUrl;
  chainId;
  entrypointAddress;
  httpClient;
  logger;
  /**
   * @throws {InvalidASPClientConfig} When the configuration is invalid.
   */
  constructor(config, dependencies) {
    const validated = HttpASPDataProviderConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidASPClientConfig(validated.error.issues[0].message);
    }
    this.aspUrl = config.aspUrl.replace(/\/$/, "");
    this.chainId = config.chainId;
    this.entrypointAddress = config.entrypointAddress;
    this.httpClient = config.httpClient;
    this.logger = dependencies?.logger;
    this.logger?.debug("HttpASPDataProvider initialized", { aspUrl: this.aspUrl });
  }
  /**
   * @inheritdoc IASPDataProvider.getRoot
   * @throws {ASPUnavailable} When the HTTP request fails.
   */
  async getRoot() {
    try {
      const data = await this.httpClient.get(
        `${this.aspUrl}/association-set/root?chainId=${this.chainId}&entrypoint=${this.entrypointAddress}`,
        NO_STORE
      );
      return bigintToHex(BigInt(data.root));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getLeaves
   * @throws {ASPUnavailable} When the HTTP request fails.
   */
  async getLeaves() {
    try {
      const data = await this.httpClient.get(
        `${this.aspUrl}/association-set/leaves?chainId=${this.chainId}&entrypoint=${this.entrypointAddress}`,
        NO_STORE
      );
      return data.leaves.map((leaf) => bigintToHex(BigInt(leaf)));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getLabelStatus
   * @throws {ASPUnavailable} When the HTTP request fails.
   */
  async getLabelStatus(label) {
    const decimalLabel = BigInt(label).toString();
    try {
      const raw = await this.httpClient.get(
        `${this.aspUrl}/labels/${decimalLabel}/status`,
        NO_STORE
      );
      return LabelStatusSchema.parse(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getASPPublicKey
   * @throws {ASPUnavailable} When the HTTP request fails.
   */
  async getASPPublicKey() {
    try {
      const raw = await this.httpClient.get(`${this.aspUrl}/public-key`);
      const parsed = ASPPublicKeyResponseSchema.parse(raw);
      return "0x" + utils_js.bytesToHex(parsed.publicKey);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getEventSnapshot
   * @throws {ASPUnavailable} When the HTTP request fails or the payload envelope
   *   fails validation.
   */
  async getEventSnapshot() {
    try {
      const raw = await this.httpClient.get(
        `${this.aspUrl}/${this.chainId}/public/event-snapshot/payload?entrypoint=${this.entrypointAddress}`,
        NO_STORE
      );
      const { snapshot, issues, degraded } = parseEventSnapshotTolerant(raw);
      this.logSnapshotRowIssues(snapshot, issues, degraded);
      return snapshot;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getNoteEvents
   * @throws {ASPUnavailable} When the HTTP request fails or the response fails validation.
   */
  async getNoteEvents(fromBlock, toBlock) {
    try {
      const params = new URLSearchParams({ entrypoint: this.entrypointAddress });
      if (fromBlock) params.set("since", BigInt(fromBlock).toString());
      if (toBlock) params.set("until", BigInt(toBlock).toString());
      const url = `${this.aspUrl}/${this.chainId}/public/note-events?${params.toString()}`;
      const raw = await this.httpClient.get(url, NO_STORE);
      const { events, droppedCount } = this.dropEmptyPayloadEvents(raw);
      if (droppedCount > 0) {
        this.logger?.warn(
          `Dropped ${droppedCount} ASP note event(s) with an empty encryptedPayload`
        );
      }
      const validatedData = NoteEventsResponseSchema.parse(events);
      return validatedData;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ASPUnavailable(message);
    }
  }
  /**
   * @inheritdoc IYieldFeedProvider.getYieldRateSeries
   * @throws {ASPUnavailable} When a page fails (other than a first-page 404), the drain cannot
   *   complete, the payload fails validation, the ASP serves a different share than asked, or
   *   the rows carry no decimals.
   */
  async getYieldRateSeries(share) {
    const shareKey = share.toLowerCase();
    const pages = await this.drainYieldFeed(
      (sinceId) => {
        const params = new URLSearchParams({ asset: shareKey });
        if (sinceId !== void 0) params.set("sinceId", sinceId);
        return `${this.aspUrl}/${this.chainId}/public/ppusdc-rate-history?${params.toString()}`;
      },
      (raw) => YieldRateHistoryPageSchema.parse(raw),
      (page) => page.snapshots,
      (page) => page.lastSyncedId
    );
    if (pages === null) return null;
    let shareDecimals = null;
    let assetDecimals = null;
    const observations = [];
    for (const page of pages) {
      if (page.ppUsdcAddress.toLowerCase() !== shareKey) {
        throw new ASPUnavailable("rate history was served for a different share");
      }
      for (const row of page.snapshots) {
        if (row.shareDecimals !== null) {
          if (shareDecimals !== null && shareDecimals !== row.shareDecimals) {
            throw new ASPUnavailable("rate history rows disagree on shareDecimals");
          }
          shareDecimals = row.shareDecimals;
        }
        if (row.assetDecimals !== null) {
          if (assetDecimals !== null && assetDecimals !== row.assetDecimals) {
            throw new ASPUnavailable("rate history rows disagree on assetDecimals");
          }
          assetDecimals = row.assetDecimals;
        }
        observations.push({
          timestamp: row.observationTimestamp,
          exchangeRate: row.exchangeRate,
          block: row.observationBlock
        });
      }
    }
    if (observations.length > 0 && (shareDecimals === null || assetDecimals === null)) {
      throw new ASPUnavailable("rate history carries no decimals");
    }
    observations.sort((a, b) => a.timestamp - b.timestamp);
    return {
      share: shareKey,
      shareDecimals: shareDecimals ?? 0,
      assetDecimals: assetDecimals ?? 0,
      observations
    };
  }
  /**
   * @inheritdoc IYieldFeedProvider.getYieldDepositFacts
   * @throws {ASPUnavailable} When a page fails (other than a first-page 404), the drain cannot
   *   complete, or the payload fails validation.
   */
  async getYieldDepositFacts(share) {
    const shareKey = share.toLowerCase();
    const pages = await this.drainYieldFeed(
      (sinceId) => {
        const params = new URLSearchParams();
        if (sinceId !== void 0) params.set("sinceId", sinceId);
        const query = params.toString();
        return `${this.aspUrl}/${this.chainId}/public/yield-deposits${query ? `?${query}` : ""}`;
      },
      (raw) => YieldDepositsPageSchema.parse(raw),
      (page) => page.deposits,
      (page) => page.lastSyncedId
    );
    if (pages === null) return null;
    const facts = [];
    let dropped = 0;
    for (const page of pages) {
      for (const row of page.deposits) {
        if (row.grossUnderlying === null || row.noteShares === null || row.totalSharesMinted === null) {
          dropped++;
          continue;
        }
        if (row.asset.toLowerCase() !== shareKey) continue;
        facts.push({
          outputCommitment: row.outputCommitment,
          asset: row.asset,
          txHash: row.txHash,
          grossUnderlying: row.grossUnderlying,
          noteShares: row.noteShares,
          totalSharesMinted: row.totalSharesMinted,
          vettingFeeShares: row.vettingFeeShares ?? row.totalSharesMinted - row.noteShares,
          blockTimestamp: row.blockTimestamp
        });
      }
    }
    if (dropped > 0) {
      this.logger?.warn(`Dropped ${dropped} yield-deposit fact(s) with no value columns`);
    }
    return facts;
  }
  /**
   * Drains one public yield feed from its first page to its last.
   *
   * Protocol (asp-v2 `PublicService.YIELD_FEED_PAGE_SIZE`): a page holds at most
   * {@link YIELD_FEED_PAGE_SIZE} rows and `lastSyncedId` is the id of the last row returned.
   * A page with fewer rows means caught up; a page with MORE can only be the pre-pagination
   * protocol, which returns everything at once, so it is complete too. Exactly the page size
   * is the one ambiguous case and asks for another page. A cursor that does not advance, or
   * more than {@link YIELD_FEED_MAX_PAGES} pages, is an incomplete drain and throws: a partial
   * feed must never be handed on as a thin one.
   *
   * @returns Every page in order, or `null` when the first page answers 404 (the feed is not
   *   enabled on this chain). A 404 on a later page is a mid-drain contradiction and throws.
   * @throws {ASPUnavailable} On any request failure other than a first-page 404, on a payload
   *   that fails validation, and on an incomplete drain.
   */
  async drainYieldFeed(urlFor, parsePage, rowsOf, cursorOf) {
    const pages = [];
    let cursor;
    for (let pageNumber = 1; ; pageNumber++) {
      let raw;
      try {
        raw = await this.httpClient.get(urlFor(cursor), NO_STORE);
      } catch (error) {
        if (cursor === void 0 && error instanceof HTTPResponseError && error.status === 404) {
          return null;
        }
        const message = error instanceof Error ? error.message : String(error);
        throw new ASPUnavailable(message);
      }
      let page;
      try {
        page = parsePage(raw);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new ASPUnavailable(`yield feed page failed validation: ${message}`);
      }
      pages.push(page);
      if (rowsOf(page).length !== YIELD_FEED_PAGE_SIZE) return pages;
      if (pageNumber >= YIELD_FEED_MAX_PAGES) {
        throw new ASPUnavailable(
          `yield feed drain incomplete after ${pageNumber} full pages`
        );
      }
      const next = cursorOf(page);
      if (!cursorAdvances(next, cursor)) {
        throw new ASPUnavailable("yield feed cursor did not advance between pages");
      }
      cursor = next;
    }
  }
  /**
   * Emits one aggregated warning when per-row validation dropped or degraded rows.
   *
   * Degraded rows are reported too, not just drops: they cost the caller no state
   * and no coverage, but they are the earliest visible sign that the ASP's payload
   * has drifted from the schema — silence there means finding out later, from a
   * `null` somewhere downstream.
   *
   * Counts, array names, field paths and Zod's shape-only messages — never a
   * field value. Snapshot rows carry commitments, nullifiers, labels and
   * addresses, and where SDK logs end up is the integrator's decision, so ASP
   * data must not ride along into a log sink to make a parse error readable.
   */
  logSnapshotRowIssues(snapshot, issues, degraded) {
    const totalDropped = Object.values(snapshot.drops ?? {}).reduce(
      (sum, entry) => sum + entry.dropped,
      0
    );
    const totalDegraded = Object.values(degraded).reduce((sum, count) => sum + count, 0);
    if (totalDropped === 0 && totalDegraded === 0) return;
    this.logger?.warn(
      `ASP event snapshot: dropped ${totalDropped} row(s), degraded ${totalDegraded}`,
      {
        drops: snapshot.drops,
        degraded,
        snapshotBlockNumber: snapshot.snapshotBlockNumber,
        issues: issues.map(
          (issue) => `${issue.kind} ${issue.array}[${issue.index}].${issue.field}: ${issue.message}`
        )
      }
    );
  }
  /**
   * Removes note events whose `encryptedPayload` is empty (`""` or `"0x"`)
   * from the raw ASP response, returning the cleaned payload plus the number
   * dropped. Non-object/non-array shapes pass through untouched so the schema
   * still reports genuinely malformed responses.
   */
  dropEmptyPayloadEvents(raw) {
    if (typeof raw !== "object" || raw === null || !("events" in raw)) {
      return { events: raw, droppedCount: 0 };
    }
    const rawEvents = raw.events;
    if (!Array.isArray(rawEvents)) {
      return { events: raw, droppedCount: 0 };
    }
    const kept = rawEvents.filter((event) => {
      const payload = event?.encryptedPayload;
      return payload !== void 0 && payload !== null && payload !== "" && payload !== "0x";
    });
    return {
      events: { ...raw, events: kept },
      droppedCount: rawEvents.length - kept.length
    };
  }
};
function cursorAdvances(next, previous) {
  if (previous === void 0) return next.length > 0;
  if (/^\d+$/.test(next) && /^\d+$/.test(previous)) return BigInt(next) > BigInt(previous);
  return next.length > 0 && next !== previous;
}

// src/services/aspDataProviders/IpfsASPDataProvider.ts
var IpfsASPDataProvider = class {
  ipfsGatewayUrl;
  aspRegistryInteractor;
  httpClient;
  logger;
  constructor(config, dependencies) {
    this.ipfsGatewayUrl = config.ipfsGatewayUrl.replace(/\/$/, "");
    this.aspRegistryInteractor = config.aspRegistryInteractor;
    this.httpClient = config.httpClient;
    this.logger = dependencies?.logger;
    this.logger?.debug("IpfsASPDataProvider initialized", {
      ipfsGatewayUrl: this.ipfsGatewayUrl
    });
  }
  /**
   * @inheritdoc IASPDataProvider.getRoot
   * @throws {ContractCallError} When the on-chain read fails.
   */
  async getRoot() {
    return this.aspRegistryInteractor.getLatestASPRoot();
  }
  /**
   * @inheritdoc IASPDataProvider.getLeaves
   * @throws {InvalidASPCID} When the on-chain CID is malformed or uses an unsupported multihash.
   * @throws {IPFSFetchFailed} When IPFS content retrieval fails, the fetched bytes
   *   do not match the CID's embedded multihash digest (gateway tampering), or the
   *   decoded JSON payload fails {@link IPFSLeavesPayloadSchema} validation.
   */
  async getLeaves() {
    const { ipfsCID } = await this.aspRegistryInteractor.getLatestAssociationSetData();
    this.logger?.debug("Fetching leaves from IPFS", { cid: ipfsCID });
    const bytes = await this.fetchAndVerifyBinaryLeaves(ipfsCID);
    try {
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      const result = IPFSLeavesPayloadSchema.safeParse(parsed);
      if (!result.success) {
        throw new IPFSFetchFailed(
          `IPFS leaves payload failed schema validation: ${result.error.issues[0].message}`
        );
      }
      return result.data.leaves;
    } catch (error) {
      if (error instanceof IPFSFetchFailed) {
        throw error;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new IPFSFetchFailed(`Failed to decode IPFS payload: ${message}`);
    }
  }
  /**
   * @inheritdoc IASPDataProvider.getLabelStatus
   * @throws {ASPUnavailable} Always — not supported via IPFS.
   */
  async getLabelStatus(_label) {
    throw new ASPUnavailable("getLabelStatus is not supported via IPFS");
  }
  /**
   * @inheritdoc IASPDataProvider.getASPPublicKey
   * @throws {ASPUnavailable} Always — not supported via IPFS.
   */
  async getASPPublicKey() {
    throw new ASPUnavailable("getASPPublicKey is not supported via IPFS");
  }
  /**
   * @inheritdoc IASPDataProvider.getEventSnapshot
   * @throws {ASPUnavailable} Always — not supported via IPFS.
   */
  async getEventSnapshot() {
    throw new ASPUnavailable("getEventSnapshot is not supported via IPFS");
  }
  /**
   * @inheritdoc IASPDataProvider.getNoteEvents
   * @throws {ASPUnavailable} Always — not supported via IPFS.
   */
  async getNoteEvents(_fromBlock, _toBlock) {
    throw new ASPUnavailable("getNoteEvents is not supported via IPFS");
  }
  /**
   * Fetches raw bytes from the IPFS gateway and content-verifies them
   * against the SHA-256 multihash embedded in `ipfsCID` before returning.
   *
   * The multihash check is the cryptographic guarantee IPFS CIDs exist to
   * provide: any byte-level tampering by a compromised gateway (or
   * in-transit corruption) flips the digest and we refuse the response.
   * Errors are normalized to the ASPClient hierarchy so the outer
   * `ASPClient.tryProviders` fallback advances to the next provider on
   * any failure: malformed CIDs surface as {@link InvalidASPCID},
   * gateway / transport / digest-mismatch failures as
   * {@link IPFSFetchFailed} — both subclass {@link ASPUnavailable}.
   *
   * @throws {InvalidASPCID} When `ipfsCID` is malformed or uses an unsupported multihash.
   * @throws {IPFSFetchFailed} When the gateway fetch fails or the digest does not match.
   */
  async fetchAndVerifyBinaryLeaves(ipfsCID) {
    const url = `${this.ipfsGatewayUrl}/${ipfsCID}`;
    try {
      const bytes = await this.httpClient.getBinary(url);
      verifyBytesAgainstCID(bytes, ipfsCID);
      return bytes;
    } catch (error) {
      if (error instanceof InvalidCIDFormat) {
        throw new InvalidASPCID(error.message);
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new IPFSFetchFailed(message);
    }
  }
};

// src/services/storage/InMemoryStorageService.ts
var InMemoryStorageService = class {
  store = /* @__PURE__ */ new Map();
  /** @inheritdoc IStorageService.get */
  async get(key) {
    return this.store.get(key) ?? null;
  }
  /** @inheritdoc IStorageService.set */
  async set(key, value) {
    this.store.set(key, value);
  }
  /** @inheritdoc IStorageService.delete */
  async delete(key) {
    this.store.delete(key);
  }
  /** @inheritdoc IStorageService.clear */
  async clear() {
    this.store.clear();
  }
};
var EncryptedStorageService = class {
  #inner;
  #kdfParams;
  // ECMAScript #private so the passphrase / derived key are never enumerable
  // (JSON.stringify, Object.keys, spread, crash-reporter dumps all skip them).
  #passphraseBytes;
  #derivedKey;
  #keyPromise;
  #disposed = false;
  /**
   * @param config - Service configuration.
   * @param config.inner - Backend store whose values are sealed at rest.
   * @param config.passphrase - Runtime passphrase the key is derived from (never persisted).
   * @param config.kdfParams - Optional scrypt parameter override.
   * @throws {InvalidAtRestPassphrase} When the passphrase is empty.
   */
  constructor(config) {
    this.#inner = config.inner;
    this.#kdfParams = config.kdfParams ?? DEFAULT_AT_REST_SCRYPT_PARAMS;
    this.#passphraseBytes = passphraseToBytes(config.passphrase);
  }
  /**
   * @inheritdoc IStorageService.get
   * @throws {InvalidEncryptedRecord} When the stored value is not a valid encrypted record.
   * @throws {AtRestDecryptionError} When the passphrase is wrong or the ciphertext was tampered with.
   */
  async get(key) {
    const record = await this.#inner.get(key);
    if (record === null || record === void 0) {
      return null;
    }
    this.#assertRecord(record, key);
    const key32 = await this.#ensureKey();
    const plaintext = aeadDecrypt(key32, record.ct, this.#recordAad(key));
    try {
      return JSON.parse(new TextDecoder().decode(plaintext));
    } finally {
      plaintext.fill(0);
    }
  }
  /**
   * @inheritdoc IStorageService.set
   * @throws {InvalidEncryptedRecord} When the persisted KDF header is malformed.
   */
  async set(key, value) {
    const key32 = await this.#ensureKey();
    const plaintext = utils_js.utf8ToBytes(JSON.stringify(value ?? null));
    try {
      const record = {
        m: ENCRYPTED_STORAGE_RECORD_MARKER,
        ct: aeadEncrypt(key32, plaintext, this.#recordAad(key))
      };
      await this.#inner.set(key, record);
    } finally {
      plaintext.fill(0);
    }
  }
  /** @inheritdoc IStorageService.delete */
  async delete(key) {
    await this.#inner.delete(key);
  }
  /**
   * @inheritdoc IStorageService.clear
   *
   * Passes through to the inner store, wiping every entry (including the KDF
   * header). The cached key is discarded so the next write re-establishes a
   * fresh header + salt — keeping the store internally consistent for any
   * later reader.
   */
  async clear() {
    await this.#inner.clear();
    this.#derivedKey?.fill(0);
    this.#derivedKey = void 0;
    this.#keyPromise = void 0;
  }
  /**
   * Zeroizes the in-memory passphrase copy and derived key. After disposal the
   * service can no longer read or write. Idempotent.
   */
  dispose() {
    this.#disposed = true;
    this.#passphraseBytes?.fill(0);
    this.#passphraseBytes = void 0;
    this.#derivedKey?.fill(0);
    this.#derivedKey = void 0;
    this.#keyPromise = void 0;
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  /**
   * Returns the cached AEAD key, deriving it once (via the persisted-or-created
   * header) on first use. Concurrent callers share a single in-flight
   * derivation so the memory-hard KDF runs exactly once and only one header is
   * written.
   * @throws {EncryptedStorageBaseError} When the service has been disposed.
   * @throws {InvalidEncryptedRecord} When the persisted header is malformed.
   */
  async #ensureKey() {
    if (this.#disposed || this.#passphraseBytes === void 0) {
      throw new EncryptedStorageBaseError("EncryptedStorageService has been disposed");
    }
    if (this.#derivedKey !== void 0) {
      return this.#derivedKey;
    }
    this.#keyPromise ??= this.#loadOrCreateKey();
    return this.#keyPromise;
  }
  /**
   * Loads (or lazily creates) the per-store KDF header, then derives and caches
   * the AEAD key from it and the retained passphrase.
   * @throws {InvalidEncryptedRecord} When an existing header is malformed.
   */
  async #loadOrCreateKey() {
    const passphrase = this.#passphraseBytes;
    const header = await this.#loadOrCreateHeader();
    const salt = utils_js.hexToBytes(header.salt.slice(2));
    const derived = await deriveAtRestKey(passphrase, salt, header.kdf);
    if (this.#disposed || this.#passphraseBytes === void 0) {
      derived.fill(0);
      throw new EncryptedStorageBaseError("EncryptedStorageService has been disposed");
    }
    this.#derivedKey = derived;
    return derived;
  }
  /**
   * Reads the persisted KDF header, or writes a fresh one (random salt +
   * configured scrypt params) when none exists.
   * @throws {InvalidEncryptedRecord} When an existing header fails shape validation.
   */
  async #loadOrCreateHeader() {
    const existing = await this.#inner.get(ENCRYPTED_STORAGE_HEADER_KEY);
    if (existing !== null && existing !== void 0) {
      this.#assertHeader(existing);
      return existing;
    }
    const salt = utils_js.randomBytes(AT_REST_SALT_BYTES);
    const header = {
      m: ENCRYPTED_STORAGE_HEADER_MARKER,
      v: ENCRYPTED_STORAGE_VERSION,
      kdf: {
        name: "scrypt",
        N: this.#kdfParams.N,
        r: this.#kdfParams.r,
        p: this.#kdfParams.p,
        dkLen: this.#kdfParams.dkLen
      },
      salt: "0x" + utils_js.bytesToHex(salt)
    };
    await this.#inner.set(ENCRYPTED_STORAGE_HEADER_KEY, header);
    return header;
  }
  /**
   * Associated data binding a record to its storage key, marker, and format version.
   * Recomputed per call rather than cached: it is a few bytes of UTF-8, and deriving it from
   * the key actually in hand is what makes the binding meaningful.
   *
   * The version folded in here is the compile-time `ENCRYPTED_STORAGE_VERSION`, which is safe
   * ONLY because {@link EncryptedStorageService.#assertHeader} rejects a store whose persisted
   * header carries a different version. Without that check, bumping the constant would change
   * every record's AAD and silently make previously-written records fail authentication —
   * indistinguishable from a wrong passphrase. Keep the two together.
   */
  #recordAad(key) {
    return atRestRecordAad(ENCRYPTED_STORAGE_RECORD_MARKER, ENCRYPTED_STORAGE_VERSION, key);
  }
  /**
   * Rejects a value that is not a well-formed encrypted record — e.g. a
   * plaintext value written by a non-encrypted backend before the decorator
   * was introduced.
   * @throws {InvalidEncryptedRecord} When the record shape is wrong.
   */
  #assertRecord(record, key) {
    if (record.m !== ENCRYPTED_STORAGE_RECORD_MARKER || typeof record.ct !== "string" || !record.ct.startsWith("0x")) {
      throw new InvalidEncryptedRecord(`value at key "${key}" is not an encrypted record`);
    }
  }
  /**
   * Validates a persisted KDF header before it is trusted for key derivation.
   * @throws {InvalidEncryptedRecord} When the header shape is wrong.
   */
  #assertHeader(header) {
    const kdf = header.kdf;
    if (header.v !== ENCRYPTED_STORAGE_VERSION) {
      throw new InvalidEncryptedRecord(
        `encrypted store version ${String(header.v)} is not supported by this SDK (expected ${ENCRYPTED_STORAGE_VERSION}); a migration is required`
      );
    }
    if (header.m !== ENCRYPTED_STORAGE_HEADER_MARKER || typeof header.salt !== "string" || !header.salt.startsWith("0x") || !kdf || typeof kdf.N !== "number" || typeof kdf.r !== "number" || typeof kdf.p !== "number" || typeof kdf.dkLen !== "number") {
      throw new InvalidEncryptedRecord("persisted KDF header is malformed");
    }
    assertBoundedScryptParams({ N: kdf.N, r: kdf.r, p: kdf.p, dkLen: kdf.dkLen });
  }
};

// src/services/storage/LocalStorageService.ts
var LocalStorageService = class {
  namespace;
  /**
   * @param config - Service configuration.
   * @param config.prefix - Key prefix. Defaults to "privacy-pool".
   */
  constructor({ prefix = "privacy-pool" } = {}) {
    this.namespace = prefix;
  }
  /** @inheritdoc IStorageService.get */
  async get(key) {
    const raw = localStorage.getItem(this.buildKey(key));
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  /**
   * @inheritdoc IStorageService.set
   * @throws {StorageQuotaError} When the browser localStorage quota is exceeded.
   */
  async set(key, value) {
    try {
      localStorage.setItem(this.buildKey(key), JSON.stringify(value));
    } catch (e) {
      if (e instanceof DOMException && e.name === "QuotaExceededError") {
        throw new StorageQuotaError(key);
      }
      throw e;
    }
  }
  /** @inheritdoc IStorageService.delete */
  async delete(key) {
    localStorage.removeItem(this.buildKey(key));
  }
  /** @inheritdoc IStorageService.clear */
  async clear() {
    const prefix = `${this.namespace}:`;
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix)) keysToRemove.push(k);
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  buildKey(key) {
    return `${this.namespace}:${key}`;
  }
};

// src/services/storage/FileStorageService.ts
var FileStorageService = class {
  dirPath;
  filename;
  /**
   * Serializes concurrent write operations to prevent lost updates.
   *
   * Each mutating method (`set`, `delete`, `clear`) chains its work onto this
   * promise instead of running immediately. Because every new operation is
   * appended via `.then()` to the current tail of the chain, operations always
   * execute one-at-a-time in arrival order — even when callers fire them in
   * parallel without awaiting.
   *
   * Without this, two concurrent `set` calls would both read the same stale
   * file, each write a different key, and the last rename would silently
   * overwrite the other's change.
   */
  _writeQueue = Promise.resolve();
  /**
   * @param config - Service configuration.
   * @param config.filename - Filename (without extension) for the JSON file.
   * @param config.dirPath - Directory where the JSON file is stored. Created if absent.
   */
  constructor({ filename, dirPath }) {
    if (!SAFE_STORAGE_FILENAME_PATTERN.test(filename)) {
      throw new InvalidStorageFilename(filename);
    }
    this.dirPath = dirPath;
    this.filename = filename;
  }
  /** @inheritdoc IStorageService.get */
  async get(key) {
    return this.enqueue(async () => {
      const store = await this.readStore();
      return store[key] ?? null;
    });
  }
  /** @inheritdoc IStorageService.set */
  set(key, value) {
    return this.enqueue(async () => {
      const store = await this.readStore();
      store[key] = value;
      await this.writeStore(store);
    });
  }
  /** @inheritdoc IStorageService.delete */
  delete(key) {
    return this.enqueue(async () => {
      const store = await this.readStore();
      Reflect.deleteProperty(store, key);
      await this.writeStore(store);
    });
  }
  /** @inheritdoc IStorageService.clear */
  clear() {
    return this.enqueue(() => this.writeStore({}));
  }
  // ── Private helpers ──────────────────────────────────────────────────────
  /**
   * Append `op` to the write queue and return a promise that resolves/rejects
   * with this op's outcome. Critical: the queue itself is rejoined via
   * `.catch(() => undefined)` so a prior op's rejection does not poison
   * downstream writes — without this, the first disk-full/EACCES error
   * would permanently lock out every subsequent set/delete/clear.
   */
  enqueue(op) {
    const next = this._writeQueue.then(op, op);
    this._writeQueue = next.catch(() => void 0);
    return next;
  }
  async readStore() {
    const { fs, filePath } = await this.node();
    let content;
    try {
      content = await fs.readFile(filePath, "utf-8");
    } catch (e) {
      if (e.code === "ENOENT") return {};
      throw e;
    }
    try {
      const parsed = JSON.parse(content);
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("storage root is not a JSON object");
      }
      return parsed;
    } catch {
      await this.setAsideUnparseableStore();
      return {};
    }
  }
  /**
   * Renames the unparseable store to a sibling that will never be read back.
   *
   * The name carries a timestamp and a random id so two recoveries cannot overwrite
   * each other: a fixed `.corrupt` suffix would make the second unparseable store
   * destroy the first one's contents, which is the same loss this exists to prevent.
   *
   * Failing to move the file is reported rather than absorbed. With the file still in
   * place, returning an empty store is precisely what erases it.
   *
   * @throws {UnreadableStorageFile} When the file cannot be moved aside.
   */
  async setAsideUnparseableStore() {
    const { fs, crypto, filePath } = await this.node();
    try {
      await fs.rename(filePath, `${filePath}.corrupt-${Date.now()}-${crypto.randomUUID()}`);
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw new UnreadableStorageFile(
        filePath,
        error instanceof Error ? error.message : String(error)
      );
    }
  }
  async writeStore(store) {
    const { fs, path, filePath, tmpPath } = await this.node();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(tmpPath, JSON.stringify(store), "utf-8");
    await fs.rename(tmpPath, filePath);
  }
  /** Lazily loads the Node built-ins (see the class doc) and resolves this store's paths. */
  async node() {
    const [crypto, fs, path] = await Promise.all([
      import(
        /* webpackIgnore: true */
        'crypto'
      ),
      import(
        /* webpackIgnore: true */
        'fs/promises'
      ),
      import(
        /* webpackIgnore: true */
        'path'
      )
    ]);
    const filePath = path.join(this.dirPath, `${this.filename}.json`);
    return { crypto, fs, path, filePath, tmpPath: `${filePath}.tmp` };
  }
};

// src/services/storage/NoteStorageAdapter.ts
var NoteStorageAdapter = class {
  constructor(chainId, storage, ownerAddress, addressSchema = AddressSchema) {
    this.chainId = chainId;
    this.storage = storage;
    this.ownerAddress = ownerAddress;
    const owner = ownerAddress.toLowerCase();
    this.key = `${this.version}:${STORAGE_KEYS.NOTE_MANAGER_STATE}:${this.chainId}:${owner}`;
    this.stateSchema = makeNoteManagerStateSchema(addressSchema);
  }
  version = "v1";
  key;
  stateSchema;
  defaultState = {
    notes: [],
    syncCursor: "0x0"
  };
  // -------------------------------------------------------------------------
  // Full-state operations
  // -------------------------------------------------------------------------
  /** @inheritdoc INoteStorageAdapter.saveState */
  async saveState(state) {
    return await this.storage.set(this.key, state);
  }
  /**
   * @inheritdoc INoteStorageAdapter.getState
   * @throws {InvalidStorageStateError} If persisted data fails schema validation.
   */
  async getState() {
    const raw = await this.storage.get(this.key);
    if (raw === null) return null;
    const result = this.stateSchema.safeParse(raw);
    if (!result.success) throw new InvalidStorageStateError(this.key);
    return result.data;
  }
  /** @inheritdoc INoteStorageAdapter.clearState */
  async clearState() {
    return await this.storage.delete(this.key);
  }
};

// src/services/storage/PaymentRequestStorageAdapter.ts
var PaymentRequestStorageAdapter = class {
  constructor(chainId, storage, ownerAddress, addressSchema = AddressSchema) {
    this.storage = storage;
    const owner = ownerAddress.toLowerCase();
    this.key = `${this.version}:${STORAGE_KEYS.PAYMENT_REQUEST_STATE}:${chainId}:${owner}`;
    this.stateSchema = makePaymentRequestSchemas(addressSchema).paymentRequestServiceStateSchema;
  }
  version = "v1";
  key;
  stateSchema;
  /** @inheritdoc IPaymentRequestStorageAdapter.saveState */
  async saveState(state) {
    const serialized = {
      ...state,
      requests: state.requests.map((r) => ({
        ...r,
        noteSecretsMap: Array.from(r.noteSecretsMap.entries())
      }))
    };
    return await this.storage.set(this.key, serialized);
  }
  /**
   * @inheritdoc IPaymentRequestStorageAdapter.getState
   * @throws {InvalidStorageStateError} If persisted data fails schema validation.
   */
  async getState() {
    const raw = await this.storage.get(this.key);
    if (raw === null) return null;
    const result = this.stateSchema.safeParse(raw);
    if (!result.success) throw new InvalidStorageStateError(this.key);
    return result.data;
  }
  /** @inheritdoc IPaymentRequestStorageAdapter.clearState */
  async clearState() {
    return await this.storage.delete(this.key);
  }
};

// src/services/storage/InMemoryCacheStore.ts
var InMemoryCacheStore = class {
  map = /* @__PURE__ */ new Map();
  /** @inheritdoc ICacheStore.get */
  async get(key) {
    return this.map.get(key) ?? null;
  }
  /** @inheritdoc ICacheStore.set */
  async set(key, value) {
    this.map.set(key, value);
  }
};

// src/services/circuitArtifacts/LocalCircuitArtifacts.ts
var LocalCircuitArtifacts = class {
  baseDir;
  constructor(config) {
    this.baseDir = config.baseDir;
  }
  async getWasm(circuitName) {
    this.assertSafeCircuitName(circuitName);
    return this.readArtifact(circuitName, `${circuitName}_js`, `${circuitName}.wasm`);
  }
  async getProvingKey(circuitName) {
    this.assertSafeCircuitName(circuitName);
    return this.readArtifact(circuitName, "groth16_pkey.zkey");
  }
  async getVerificationKey(circuitName) {
    this.assertSafeCircuitName(circuitName);
    return this.readArtifact(circuitName, "groth16_vkey.json");
  }
  async readArtifact(circuitName, ...segments) {
    const [{ readFile }, { join }] = await Promise.all([
      import(
        /* webpackIgnore: true */
        'fs/promises'
      ),
      import(
        /* webpackIgnore: true */
        'path'
      )
    ]);
    const buffer = await readFile(join(this.baseDir, circuitName, ...segments));
    return new Uint8Array(buffer);
  }
  /**
   * Rejects circuit names that aren't a bare lowercase-alphanumeric slug.
   * `circuitName` is interpolated into a filesystem path, so a `..`-bearing
   * or slash-bearing name would escape `baseDir` and read arbitrary host
   * files. The allowlist disallows `.`, `/`, `\`, and null bytes, making
   * traversal structurally impossible.
   *
   * @throws {CircuitArtifactLoadFailed} If the name contains anything outside `[a-z0-9_]`.
   */
  assertSafeCircuitName(circuitName) {
    if (!CIRCUIT_NAME_PATTERN.test(circuitName)) {
      throw new CircuitArtifactLoadFailed(
        `Invalid circuit name "${circuitName}": must match ${CIRCUIT_NAME_PATTERN}`
      );
    }
  }
};
var SHA256_HEX_PATTERN = /^(0x)?[0-9a-fA-F]{64}$/;
var IpfsCircuitArtifacts = class {
  ipfsGatewayUrls;
  circuitManifest;
  httpClient;
  cacheStore;
  logger;
  inFlight = /* @__PURE__ */ new Map();
  /**
   * Creates a new IpfsCircuitArtifacts instance.
   * @param config - Gateway URLs, circuit manifest, and HTTP client.
   * @param dependencies - Optional dependencies (cache store, logger).
   *     Defaults to an in-memory cache when `cacheStore` is omitted.
   * @throws {CircuitArtifactLoadFailed} If `ipfsGatewayUrls` is empty or contains an invalid URL.
   */
  constructor(config, dependencies) {
    this.ipfsGatewayUrls = this.validateGatewayUrls(config.ipfsGatewayUrls);
    this.circuitManifest = new Map(
      Object.entries(config.circuitManifest).map(([k, v]) => [k, { ...v }])
    );
    this.httpClient = config.httpClient;
    this.cacheStore = dependencies?.cacheStore ?? new InMemoryCacheStore();
    this.logger = dependencies?.logger;
    this.validateManifestCIDs();
    this.logger?.debug("IpfsCircuitArtifacts initialized", {
      ipfsGatewayUrls: this.ipfsGatewayUrls,
      circuits: this.circuitManifest.size
    });
  }
  /**
   * @inheritdoc ICircuitArtifacts.getWasm
   * @throws {CircuitArtifactLoadFailed} If the circuit is unknown, the CID is unpinned, or every gateway fails.
   */
  async getWasm(circuitName) {
    return this.fetchArtifact(circuitName, "wasm");
  }
  /**
   * @inheritdoc ICircuitArtifacts.getProvingKey
   * @throws {CircuitArtifactLoadFailed} If the circuit is unknown, the CID is unpinned, or every gateway fails.
   */
  async getProvingKey(circuitName) {
    return this.fetchArtifact(circuitName, "provingKey");
  }
  /**
   * @inheritdoc ICircuitArtifacts.getVerificationKey
   * @throws {CircuitArtifactLoadFailed} If the circuit is unknown, the CID is unpinned, or every gateway fails.
   */
  async getVerificationKey(circuitName) {
    return this.fetchArtifact(circuitName, "verificationKey");
  }
  async fetchArtifact(circuitName, kind) {
    const { cid, expectedSha256 } = this.resolveCid(circuitName, kind);
    const cached = await this.cacheStore.get(cid);
    if (cached) {
      this.verifyArtifactContent(cached, cid, expectedSha256, circuitName, kind);
      return cached;
    }
    return this.coalescedFetch(cid, circuitName, kind, expectedSha256);
  }
  resolveCid(circuitName, kind) {
    const entry = this.circuitManifest.get(circuitName);
    if (!entry) {
      throw new CircuitArtifactLoadFailed(`Unknown circuit: "${circuitName}"`);
    }
    const cid = entry[kind];
    if (cid === "") {
      throw new CircuitArtifactLoadFailed(
        `No CID pinned for circuit "${circuitName}" artifact "${kind}"`
      );
    }
    const expectedSha256 = entry[`${kind}Sha256`];
    return { cid, expectedSha256 };
  }
  /** Coalesce concurrent fetches of the same CID into a single network call. */
  async coalescedFetch(cid, circuitName, kind, expectedSha256) {
    const existing = this.inFlight.get(cid);
    if (existing) {
      return existing;
    }
    const promise = this.fetchAndCache(cid, circuitName, kind, expectedSha256);
    this.inFlight.set(cid, promise);
    try {
      return await promise;
    } finally {
      this.inFlight.delete(cid);
    }
  }
  async fetchAndCache(cid, circuitName, kind, expectedSha256) {
    const errors = [];
    for (const gateway of this.ipfsGatewayUrls) {
      const attempt = await this.tryGateway(gateway, cid, circuitName, kind);
      if (!attempt.ok) {
        errors.push(`${gateway}: ${attempt.error}`);
        continue;
      }
      try {
        this.verifyArtifactContent(attempt.bytes, cid, expectedSha256, circuitName, kind);
      } catch (verifyError) {
        const message = verifyError instanceof Error ? verifyError.message : String(verifyError);
        errors.push(`${gateway}: ${message}`);
        continue;
      }
      await this.persistToCache(cid, attempt.bytes, circuitName, kind);
      return attempt.bytes;
    }
    throw new CircuitArtifactLoadFailed(
      `Failed to fetch circuit "${circuitName}" artifact "${kind}" from any IPFS gateway: ${errors.join("; ")}`
    );
  }
  /**
   * Integrity check on fetched circuit artifact bytes. Which digest anchors
   * the check depends on the CID codec (see `ParsedCID`):
   *
   * - **Raw CID (`CID_CODEC_RAW`).** The CID digest is the SHA-256 of the
   *   file bytes, so we verify against the CID itself. A manifest
   *   `expectedSha256`, when present, is checked as a second independent pin.
   * - **dag-pb CID (`CID_CODEC_DAG_PB`).** The CID digest covers a UnixFS
   *   block, not the file bytes, so the CID cannot verify gateway-served
   *   content. The manifest `expectedSha256` is the integrity anchor
   *   instead — `validateManifestCIDs` rejects dag-pb entries without one
   *   at construction, so it is always present here.
   *
   * Any failure throws so the gateway-fallback loop tries the next gateway;
   * if every gateway fails, `CircuitArtifactLoadFailed` (or its subclass
   * `CircuitArtifactMultihashMismatch`) escapes up the stack.
   */
  verifyArtifactContent(bytes, cid, expectedSha256, circuitName, kind) {
    if (parseCID(cid).codec === CID_CODEC_RAW) {
      try {
        verifyBytesAgainstCID(bytes, cid);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new CircuitArtifactMultihashMismatch(
          `Multihash mismatch for circuit "${circuitName}" artifact "${kind}" (CID ${cid}): ${message}`
        );
      }
    }
    if (!expectedSha256) return;
    const expected = expectedSha256.toLowerCase().replace(/^0x/, "");
    const actual = utils_js.bytesToHex(sha2_js.sha256(bytes));
    if (actual !== expected) {
      throw new CircuitArtifactLoadFailed(
        `Hash mismatch for circuit "${circuitName}" artifact "${kind}": expected sha256=${expected}, got ${actual}`
      );
    }
  }
  /**
   * Parses every non-empty CID in the manifest at construction time so
   * malformed pins fail loudly here rather than at first-fetch. Empty CIDs
   * mean "not pinned" and are tolerated; the `resolveCid` empty-pin check
   * still rejects them per-artifact at fetch time.
   *
   * dag-pb CIDs must carry a manifest `*Sha256` digest, because the CID
   * itself cannot verify file content (see `verifyArtifactContent`). A
   * dag-pb entry without one would leave the artifact unverifiable, so it
   * is rejected here. Codecs other than raw and dag-pb are rejected
   * outright — the SDK has no verification story for them.
   *
   * A digest equal to {@link SHA256_OF_EMPTY_INPUT} is rejected for any
   * codec: it means the digest pipeline hashed a missing or empty file, and
   * no fetched artifact can ever match it.
   *
   * @throws {CircuitArtifactLoadFailed} If any pinned CID is malformed,
   *   uses an unsupported multihash algorithm or codec, is a dag-pb CID
   *   without a matching `*Sha256` digest, or carries a digest equal to the
   *   SHA-256 of empty input.
   */
  validateManifestCIDs() {
    for (const [circuitName, entry] of this.circuitManifest.entries()) {
      for (const kind of ["wasm", "provingKey", "verificationKey"]) {
        const cid = entry[kind];
        if (cid === "") continue;
        let codec;
        try {
          codec = parseCID(cid).codec;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          throw new CircuitArtifactLoadFailed(
            `Invalid CID for circuit "${circuitName}" artifact "${kind}": ${message}`
          );
        }
        if (codec !== CID_CODEC_RAW && codec !== CID_CODEC_DAG_PB) {
          throw new CircuitArtifactLoadFailed(
            `Unsupported CID codec 0x${codec.toString(16)} for circuit "${circuitName}" artifact "${kind}" (only raw and dag-pb are supported)`
          );
        }
        const sha = entry[`${kind}Sha256`];
        if (codec === CID_CODEC_DAG_PB && !SHA256_HEX_PATTERN.test(sha ?? "")) {
          throw new CircuitArtifactLoadFailed(
            `Circuit "${circuitName}" artifact "${kind}" uses a dag-pb CID, which requires a valid ${kind}Sha256 digest in the manifest to verify fetched content`
          );
        }
        if (sha !== void 0 && sha.toLowerCase().replace(/^0x/, "") === SHA256_OF_EMPTY_INPUT) {
          throw new CircuitArtifactLoadFailed(
            `Circuit "${circuitName}" artifact "${kind}" has a ${kind}Sha256 equal to the SHA-256 of empty input \u2014 the digest was computed over a missing or empty file. Regenerate the manifest (pnpm generate:circuit-manifest)`
          );
        }
      }
    }
  }
  async tryGateway(gateway, cid, circuitName, kind) {
    const url = `${gateway}/${cid}`;
    this.logger?.debug("Fetching circuit artifact from IPFS", { circuitName, kind, url });
    let error;
    try {
      const bytes = await this.httpClient.getBinary(url);
      if (bytes.length > 0) {
        return { ok: true, bytes };
      }
      error = "empty response body";
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    this.logger?.warn("Gateway fetch failed, trying next", {
      gateway,
      circuitName,
      kind,
      error
    });
    return { ok: false, error };
  }
  async persistToCache(cid, bytes, circuitName, kind) {
    try {
      await this.cacheStore.set(cid, bytes);
    } catch (cacheError) {
      const error = cacheError instanceof Error ? cacheError.message : String(cacheError);
      this.logger?.warn("Failed to persist circuit artifact to cache", {
        cid,
        circuitName,
        kind,
        error
      });
    }
  }
  validateGatewayUrls(urls) {
    if (urls.length === 0) {
      throw new CircuitArtifactLoadFailed("ipfsGatewayUrls must not be empty");
    }
    const validated = [];
    for (const raw of urls) {
      const parsed = z6.z.url().safeParse(raw);
      if (!parsed.success) {
        throw new CircuitArtifactLoadFailed(
          `ipfsGatewayUrls contains invalid URL "${raw}": ${parsed.error.issues[0].message}`
        );
      }
      validated.push(parsed.data.replace(/\/$/, ""));
    }
    return validated;
  }
};

// src/services/points/computePoints.ts
var BPS_DENOMINATOR = 10000n;
var SECONDS_PER_DAY = 86400n;
var MAX_COHORT_WEIGHT_BPS = 6e4;
function cohortBpsAt(createdAt, edges, weights) {
  let tier = 0;
  for (const edge of edges) {
    if (edge <= createdAt) tier++;
  }
  return weights[tier] ?? 0;
}
function cliffOverlap(note, epoch) {
  const end = note.spentAt ?? epoch.snapshotTime;
  const to = end < epoch.snapshotTime ? end : epoch.snapshotTime;
  const activation = note.createdAt + epoch.cliffSeconds;
  const from2 = activation > epoch.windowStart ? activation : epoch.windowStart;
  return to > from2 ? to - from2 : 0n;
}
function notePointsForEpoch(note, epoch) {
  const rate = epoch.rates.get(note.tokenId.toLowerCase());
  if (rate === void 0) return 0n;
  const overlap = cliffOverlap(note, epoch);
  if (overlap === 0n) return 0n;
  const bps = BigInt(cohortBpsAt(note.createdAt, epoch.cohortEdges, epoch.cohortWeightsBps));
  return note.value * rate * bps * overlap / (epoch.rateScale * BPS_DENOMINATOR);
}
function computePoints(notes, published, live) {
  const epochs = orderedEpochs(published, live);
  const current = live ?? epochs[epochs.length - 1] ?? null;
  const results = notes.map(
    (note, index) => computeNotePoints(note, index, epochs, live, current)
  );
  let claimable = 0n;
  let pending = 0n;
  let estimated = 0n;
  let pointsPerDay = 0n;
  const byTokenId = {};
  for (const result of results) {
    claimable += result.claimable;
    pending += result.pending;
    estimated += result.estimated;
    pointsPerDay += result.pointsPerDay;
    const key = result.tokenId.toLowerCase();
    const entry = byTokenId[key] ??= {
      claimable: 0n,
      pending: 0n,
      estimated: 0n,
      total: 0n,
      pointsPerDay: 0n,
      noteCount: 0
    };
    entry.claimable += result.claimable;
    entry.pending += result.pending;
    entry.estimated += result.estimated;
    entry.total += result.claimable + result.pending + result.estimated;
    entry.pointsPerDay += result.pointsPerDay;
    entry.noteCount += 1;
  }
  return {
    claimable,
    pending,
    estimated,
    total: claimable + pending + estimated,
    pointsPerDay,
    byTokenId,
    notes: results
  };
}
function assertPointsEpochParams(epoch) {
  const label = epoch.epochNumber === null ? "live window" : `epoch ${epoch.epochNumber}`;
  const fail = (reason) => {
    throw new InvalidPointsEpochParams(`${label}: ${reason}`);
  };
  if (epoch.rateScale <= 0n) fail("rateScale must be positive");
  if (epoch.windowStart < 0n) fail("windowStart must be non-negative");
  if (epoch.snapshotTime < epoch.windowStart) fail("snapshotTime is before windowStart");
  if (epoch.epochNumber === 0n && epoch.windowStart !== 0n) {
    fail("epoch 0 must start at windowStart 0");
  }
  if (epoch.cliffSeconds < 0n) fail("cliffSeconds must be non-negative");
  if (epoch.cohortEdges.length !== 3) fail("expected 3 cohort edges");
  if (epoch.cohortWeightsBps.length !== 4) fail("expected 4 cohort weights");
  epoch.cohortEdges.forEach((edge, tier) => {
    if (edge <= 0n) fail(`cohort edge ${tier} must be positive`);
    const previous = epoch.cohortEdges[tier - 1];
    if (previous !== void 0 && edge <= previous) {
      fail("cohort edges must be strictly increasing");
    }
  });
  epoch.cohortWeightsBps.forEach((weight, tier) => {
    if (!Number.isInteger(weight) || weight <= 0 || weight > MAX_COHORT_WEIGHT_BPS) {
      fail(`cohort weight ${tier} must be an integer in (0, ${MAX_COHORT_WEIGHT_BPS}]`);
    }
    const previous = epoch.cohortWeightsBps[tier - 1];
    if (previous !== void 0 && weight > previous) {
      fail("cohort weights must be non-increasing");
    }
  });
  for (const [tokenId, rate] of epoch.rates) {
    if (rate < 0n) fail(`rate for ${tokenId} must be non-negative`);
  }
}
function orderedEpochs(published, live) {
  for (const epoch of published) {
    if (epoch.epochNumber === null) {
      throw new InvalidPointsEpochParams("a published epoch must carry its epoch number");
    }
    assertPointsEpochParams(epoch);
  }
  const epochs = [...published].sort(
    (a, b) => a.epochNumber < b.epochNumber ? -1 : 1
  );
  for (let i = 1; i < epochs.length; i++) {
    const previous = epochs[i - 1];
    const epoch = epochs[i];
    if (epoch.epochNumber === previous.epochNumber) {
      throw new InvalidPointsEpochParams(`epoch ${epoch.epochNumber} appears twice`);
    }
    if (epoch.windowStart !== previous.snapshotTime) {
      throw new InvalidPointsEpochParams(
        `epoch ${epoch.epochNumber} windowStart ${epoch.windowStart} does not meet epoch ${previous.epochNumber} snapshotTime ${previous.snapshotTime}`
      );
    }
  }
  if (live) {
    if (live.epochNumber !== null) {
      throw new InvalidPointsEpochParams("the live window must have a null epoch number");
    }
    assertPointsEpochParams(live);
    const last = epochs[epochs.length - 1];
    if (last && live.windowStart !== last.snapshotTime) {
      throw new InvalidPointsEpochParams(
        `live window windowStart ${live.windowStart} does not meet epoch ${last.epochNumber} snapshotTime ${last.snapshotTime}`
      );
    }
  }
  return epochs;
}
function computeNotePoints(input, index, epochs, live, current) {
  if (input.value < 0n) {
    throw new InvalidPointsInput(`note at index ${index} has a negative value`);
  }
  if (input.spentAt === "unknown" || input.createdAt < MIN_PLAUSIBLE_POINTS_TIMESTAMP || input.spentAt !== null && input.spentAt < MIN_PLAUSIBLE_POINTS_TIMESTAMP) {
    return {
      commitment: input.commitment,
      tokenId: input.tokenId,
      claimable: 0n,
      pending: 0n,
      estimated: 0n,
      status: "unknown-time",
      activatesAt: null,
      cohortBps: 0,
      pointsPerDay: 0n,
      perEpoch: []
    };
  }
  const note = {
    tokenId: input.tokenId,
    value: input.value,
    createdAt: input.createdAt,
    spentAt: input.spentAt
  };
  const eligible = input.aspStatus !== "declined";
  const perEpoch = [];
  let published = 0n;
  for (const epoch of epochs) {
    const points = eligible ? notePointsForEpoch(note, epoch) : 0n;
    published += points;
    perEpoch.push({ epochNumber: epoch.epochNumber, points });
  }
  const approved = input.aspStatus === "approved";
  let estimated = 0n;
  if (live) {
    estimated = eligible ? notePointsForEpoch(note, live) : 0n;
    perEpoch.push({ epochNumber: null, points: estimated });
  }
  const activatesAt = current ? note.createdAt + current.cliffSeconds : null;
  const cohortBps = current ? cohortBpsAt(note.createdAt, current.cohortEdges, current.cohortWeightsBps) : 0;
  const status = noteStatus(note, eligible, current, activatesAt);
  let pointsPerDay = 0n;
  const liveRate = live?.rates.get(note.tokenId.toLowerCase());
  if (live && status === "accruing" && liveRate !== void 0) {
    const bps = BigInt(cohortBpsAt(note.createdAt, live.cohortEdges, live.cohortWeightsBps));
    pointsPerDay = note.value * liveRate * bps * SECONDS_PER_DAY / (live.rateScale * BPS_DENOMINATOR);
  }
  return {
    commitment: input.commitment,
    tokenId: input.tokenId,
    claimable: approved ? published : 0n,
    pending: approved ? 0n : published,
    estimated,
    status,
    activatesAt,
    cohortBps,
    pointsPerDay,
    perEpoch
  };
}
function noteStatus(note, eligible, current, activatesAt) {
  if (!eligible) return "ineligible";
  if (note.spentAt !== null) return "closed";
  if (!current || activatesAt === null || current.snapshotTime < activatesAt) return "activating";
  return "accruing";
}

// src/services/points/epochParams.ts
function epochParamsFromRateLeaves(epochInput, rateLeavesInput, previousSnapshotTime, hashService) {
  const epoch = parse(epochInput, PointsEpochSchema, "epoch");
  const rateLeaves = parse(rateLeavesInput, RateLeavesResponseSchema, "rate leaves");
  const epochNumber = BigInt(epoch.epochNumber);
  const label = `epoch ${epochNumber}`;
  if (BigInt(rateLeaves.epochNumber) !== epochNumber) {
    throw new InvalidPointsEpochParams(
      `${label}: rate leaves are for epoch ${BigInt(rateLeaves.epochNumber)}`
    );
  }
  if (epoch.rateRoot === null) {
    throw new InvalidPointsEpochParams(`${label}: no rate tree published`);
  }
  if (BigInt(rateLeaves.rateRoot) !== BigInt(epoch.rateRoot)) {
    throw new InvalidPointsEpochParams(`${label}: rate leaves root does not match the epoch`);
  }
  if (rateTreeRoot(rateLeaves.leaves, hashService) !== BigInt(epoch.rateRoot)) {
    throw new InvalidPointsEpochParams(`${label}: rate leaves do not recompute to rateRoot`);
  }
  if (rateLeaves.rateScale === null) {
    throw new InvalidPointsEpochParams(`${label}: no rateScale published`);
  }
  const cliffSeconds = rateLeaves.cliffSeconds ?? epoch.cliffSeconds;
  if (cliffSeconds === null) {
    throw new InvalidPointsEpochParams(`${label}: no cliffSeconds published`);
  }
  const edges = rateLeaves.cohortEdges.length > 0 ? rateLeaves.cohortEdges : epoch.cohortEdges;
  const weights = rateLeaves.cohortWeights.length > 0 ? rateLeaves.cohortWeights : epoch.cohortWeights;
  const [e0, e1, e2] = edges ?? [];
  const [w0, w1, w2, w3] = weights ?? [];
  if (edges?.length !== 3 || e0 === void 0 || e1 === void 0 || e2 === void 0) {
    throw new InvalidPointsEpochParams(`${label}: expected 3 published cohort edges`);
  }
  if (weights?.length !== 4 || w0 === void 0 || w1 === void 0 || w2 === void 0 || w3 === void 0) {
    throw new InvalidPointsEpochParams(`${label}: expected 4 published cohort weights`);
  }
  const rates = /* @__PURE__ */ new Map();
  for (const leaf of rateLeaves.leaves) {
    const tokenId = BigInt(leaf.tokenId);
    const rate = BigInt(leaf.rate);
    if (tokenId >= POINTS_MAX_TOKEN_ID) continue;
    const key = `0x${tokenId.toString(16).padStart(40, "0")}`;
    const existing = rates.get(key);
    if (existing !== void 0 && existing !== rate) {
      throw new InvalidPointsEpochParams(`${label}: tokenId ${key} has two rates`);
    }
    rates.set(key, rate);
  }
  const params = {
    epochNumber,
    windowStart: previousSnapshotTime ?? 0n,
    snapshotTime: BigInt(epoch.snapshotTime),
    rateScale: BigInt(rateLeaves.rateScale),
    rates,
    cliffSeconds: BigInt(cliffSeconds),
    cohortEdges: [BigInt(e0), BigInt(e1), BigInt(e2)],
    cohortWeightsBps: [w0, w1, w2, w3]
  };
  assertPointsEpochParams(params);
  return params;
}
function liveEpochParams(latest, nowSeconds) {
  return {
    ...latest,
    epochNumber: null,
    windowStart: latest.snapshotTime,
    snapshotTime: nowSeconds > latest.snapshotTime ? nowSeconds : latest.snapshotTime
  };
}
function parse(input, schema, what) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new InvalidPointsEpochParams(
      `${what} failed validation: ${parsed.error.issues[0]?.message ?? "invalid"}`
    );
  }
  return parsed.data;
}

// src/services/points/HttpPointsDataProvider.ts
var NO_STORE2 = { cache: "no-store" };
var HttpPointsDataProvider = class {
  baseUrl;
  entrypointAddress;
  httpClient;
  hashService;
  logger;
  /**
   * @throws {InvalidPointsDataProviderConfig} When the configuration is invalid.
   */
  constructor(config, dependencies) {
    const validated = HttpPointsDataProviderConfigSchema.safeParse(config);
    if (!validated.success) {
      throw new InvalidPointsDataProviderConfig(
        validated.error.issues[0]?.message ?? "invalid config"
      );
    }
    this.baseUrl = `${config.aspUrl.replace(/\/$/, "")}/${config.chainId}/public/points`;
    this.entrypointAddress = config.entrypointAddress;
    this.httpClient = config.httpClient;
    this.hashService = config.hashService;
    this.logger = dependencies?.logger;
    this.logger?.debug("HttpPointsDataProvider initialized", {
      baseUrl: this.baseUrl
    });
  }
  /**
   * @inheritdoc IPointsDataProvider.getEpochs
   * @throws {PointsDataUnavailable} When a page fails, fails validation, the cursor does not
   *   advance, or the drain exceeds its page cap.
   */
  async getEpochs() {
    const epochs = [];
    let cursor;
    for (let pageNumber = 1; ; pageNumber++) {
      const params = cursor === void 0 ? {} : { sinceId: cursor };
      const page = await this.fetch(
        this.url("/epochs", params),
        (raw) => PointsEpochsPageSchema.parse(raw)
      );
      if (page.epochs.length === 0) return epochs;
      epochs.push(...page.epochs);
      if (pageNumber >= POINTS_FEED_MAX_PAGES) {
        throw new PointsDataUnavailable(
          `epochs drain incomplete after ${pageNumber} full pages`
        );
      }
      if (cursor !== void 0 && BigInt(page.lastSyncedId) <= BigInt(cursor)) {
        throw new PointsDataUnavailable("epochs cursor did not advance between pages");
      }
      cursor = page.lastSyncedId;
    }
  }
  /**
   * @inheritdoc IPointsDataProvider.getLatestEpoch
   * @throws {PointsDataUnavailable} When the request fails (other than a 404, which means no
   *   epoch yet) or the response fails validation.
   */
  async getLatestEpoch() {
    return this.fetch(this.url("/epochs/latest"), (raw) => PointsEpochSchema.parse(raw), {
      nullOnNotFound: true
    });
  }
  /**
   * @inheritdoc IPointsDataProvider.getSpentNoteLeaves
   * @throws {PointsDataUnavailable} When the request fails, the response fails validation, it is
   *   for a different epoch than asked, or its leaves do not recompute to its `spentNoteRoot`.
   */
  async getSpentNoteLeaves(epochNumber) {
    const epoch = this.epochPathSegment(epochNumber);
    const result = await this.fetch(
      this.url(`/epochs/${epoch}/spent-note-leaves`),
      (raw) => SpentNoteLeavesResponseSchema.parse(raw)
    );
    if (BigInt(result.epochNumber) !== BigInt(epochNumber)) {
      throw new PointsDataUnavailable("spent-note leaves were served for a different epoch");
    }
    if (spentNoteTreeRoot(result.leaves, this.hashService) !== BigInt(result.spentNoteRoot)) {
      throw new PointsDataUnavailable("spent-note leaves do not recompute to spentNoteRoot");
    }
    return result;
  }
  /**
   * @inheritdoc IPointsDataProvider.getRateLeaves
   * @throws {PointsDataUnavailable} When the request fails (a 404 means the epoch does not exist
   *   or predates the rate tree), the response fails validation, it is for a different epoch, or
   *   its leaves do not recompute to its `rateRoot`.
   */
  async getRateLeaves(epochNumber) {
    const epoch = this.epochPathSegment(epochNumber);
    const result = await this.fetch(
      this.url(`/epochs/${epoch}/rate-leaves`),
      (raw) => RateLeavesResponseSchema.parse(raw)
    );
    if (BigInt(result.epochNumber) !== BigInt(epochNumber)) {
      throw new PointsDataUnavailable("rate leaves were served for a different epoch");
    }
    if (rateTreeRoot(result.leaves, this.hashService) !== BigInt(result.rateRoot)) {
      throw new PointsDataUnavailable("rate leaves do not recompute to rateRoot");
    }
    return result;
  }
  /**
   * @inheritdoc IPointsDataProvider.getCohorts
   * @throws {PointsDataUnavailable} When a page fails, fails validation, the series cursor does
   *   not advance, or the drain exceeds its page cap.
   */
  async getCohorts() {
    const series = [];
    let since;
    for (let pageNumber = 1; ; pageNumber++) {
      const params = since === void 0 ? {} : { since };
      const page = await this.fetch(
        this.url("/cohorts", params),
        (raw) => PointsCohortsPageSchema.parse(raw)
      );
      series.push(...page.series);
      if (!page.seriesHasMore) {
        const { seriesHasMore: _hasMore, seriesNextSince: _next, ...rest } = page;
        return { ...rest, series };
      }
      if (pageNumber >= POINTS_FEED_MAX_PAGES) {
        throw new PointsDataUnavailable(
          `cohort series drain incomplete after ${pageNumber} pages`
        );
      }
      if (page.seriesNextSince === since) {
        throw new PointsDataUnavailable(
          "cohort series cursor did not advance between pages"
        );
      }
      since = page.seriesNextSince ?? void 0;
    }
  }
  /**
   * @inheritdoc IPointsDataProvider.getStats
   * @throws {PointsDataUnavailable} When the request fails or the response fails validation.
   */
  async getStats() {
    return this.fetch(this.url("/stats"), (raw) => PointsStatsResponseSchema.parse(raw));
  }
  epochPathSegment(epochNumber) {
    if (!/^0x[0-9a-fA-F]+$/.test(epochNumber)) {
      throw new PointsDataUnavailable("epochNumber must be a 0x-prefixed hex value");
    }
    return BigInt(epochNumber).toString();
  }
  url(path, params = {}) {
    const search = new URLSearchParams(params);
    search.set("entrypoint", this.entrypointAddress);
    const query = search.toString();
    return `${this.baseUrl}${path}${query ? `?${query}` : ""}`;
  }
  async fetch(url, parse2, options) {
    let raw;
    try {
      raw = await this.httpClient.get(url, NO_STORE2);
    } catch (error) {
      if (options?.nullOnNotFound && error instanceof HTTPResponseError && error.status === 404) {
        return null;
      }
      const message = error instanceof Error ? error.message : String(error);
      throw new PointsDataUnavailable(message);
    }
    try {
      return parse2(raw);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new PointsDataUnavailable(`response failed validation: ${message}`);
    }
  }
};
function rateTreeRoot(leaves, hashService) {
  return leanImtRoot(
    leaves.map(({ tokenId, rate }) => hashService.hash([tokenId, rate])),
    hashService
  );
}
function spentNoteTreeRoot(leaves, hashService) {
  const tag = bigintToHex(POINTS_NULLIFIER_LEAF_TAG);
  return leanImtRoot(
    leaves.map(({ nullifierHash, spentAt }) => hashService.hash([tag, nullifierHash, spentAt])),
    hashService
  );
}
function leanImtRoot(leafHashes, hashService) {
  if (leafHashes.length === 0) return 0n;
  const tree = new leanImt.LeanIMT((a, b) => hashService.hash([a, b]));
  tree.insertMany(leafHashes);
  return BigInt(tree.root);
}

// src/errors/HashService.ts
var HashServiceBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "HashServiceBaseError";
  }
};
var InvalidHashInputs = class extends HashServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidHashInputs";
  }
};
var FailedToHashInputs = class extends HashServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "FailedToHashInputs";
  }
};
var HashServiceNotInitialized = class extends HashServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "HashServiceNotInitialized";
  }
};
var FailedToInitializePoseidon = class extends HashServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "FailedToInitializePoseidon";
  }
};

// src/errors/MerkleService.ts
var MerkleServiceBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "MerkleServiceBaseError";
  }
};
var LeafNotFound = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "LeafNotFound";
  }
};
var InvalidLeaves = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidLeaves";
  }
};
var InvalidLeaf = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidLeaf";
  }
};
var TreeGenerationError = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "TreeGenerationError";
  }
};
var InvalidMerkleProof = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidMerkleProof";
  }
};
var MerkleProofVerificationFailed = class extends MerkleServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "MerkleProofVerificationFailed";
  }
};

// src/errors/ProofService.ts
var ProofServiceBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "ProofServiceBaseError";
  }
};
var ProofGenerationFailed = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "ProofGenerationFailed";
  }
};
var ProofVerificationFailed = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "ProofVerificationFailed";
  }
};
var CircuitArtifactLoadFailed = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "CircuitArtifactLoadFailed";
  }
};
var CircuitArtifactMultihashMismatch = class extends CircuitArtifactLoadFailed {
  constructor(message) {
    super(message);
    this.name = "CircuitArtifactMultihashMismatch";
  }
};
var CircuitNotAvailable = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "CircuitNotAvailable";
  }
};
var InvalidTransactDimensions = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidTransactDimensions";
  }
};
var InvalidWitness = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidWitness";
  }
};
var InvalidProof = class extends ProofServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidProof";
  }
};

// src/errors/WitnessPreparationService.ts
var WitnessPreparationServiceError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "WitnessPreparationServiceError";
  }
};
var InvalidDepositWitnessInputs = class extends WitnessPreparationServiceError {
  constructor(message) {
    super(message);
    this.name = "InvalidDepositWitnessInputs";
  }
};
var InvalidTransactWitnessInputs = class extends WitnessPreparationServiceError {
  constructor(message) {
    super(message);
    this.name = "InvalidTransactWitnessInputs";
  }
};
var InvalidRagequitWitnessInputs = class extends WitnessPreparationServiceError {
  constructor(message) {
    super(message);
    this.name = "InvalidRagequitWitnessInputs";
  }
};
var WitnessPreparationFailed = class extends WitnessPreparationServiceError {
  constructor(message) {
    super(message);
    this.name = "WitnessPreparationFailed";
  }
};

// src/errors/KeystoreManager.ts
var KeystoreManagerError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "KeystoreManagerError";
  }
};
var InvalidKeystoreManagerConfig = class extends KeystoreManagerError {
  /** @param reason - Short description (e.g. "privateNullifyingKey: must be 32 bytes"). */
  constructor(reason) {
    super(`Invalid keystore manager config: ${reason}`);
    this.name = "InvalidKeystoreManagerConfig";
  }
};
var AlreadyRegistered = class extends KeystoreManagerError {
  /** @param chainId - The chain ID that was already registered. */
  constructor(chainId) {
    super(`Already registered on chain ${chainId}`);
    this.name = "AlreadyRegistered";
  }
};
var InvalidRotationIndex = class extends KeystoreManagerError {
  constructor(current, requested) {
    super(
      `New revocable key rotation index (${requested}) must be strictly greater than the current index (${current})`
    );
    this.name = "InvalidRotationIndex";
  }
};

// src/errors/NoteManager.ts
var NoteManagerBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "NoteManagerBaseError";
  }
};
var NoteNotFoundError = class extends NoteManagerBaseError {
  /** @param commitmentHash - The commitment hash that was not found. */
  constructor(commitmentHash) {
    super(`Note not found: ${commitmentHash}`);
    this.name = "NoteNotFoundError";
  }
};
var InvalidStatusTransitionError = class extends NoteManagerBaseError {
  /** @param from - The current status. */
  /** @param to - The attempted new status. */
  constructor(from2, to) {
    super(`Invalid status transition: ${from2} -> ${to}`);
    this.name = "InvalidStatusTransitionError";
  }
};
var InvalidNoteError = class extends NoteManagerBaseError {
  /** @param message - Description of the validation failure. */
  constructor(message) {
    super(`Invalid note: ${message}`);
    this.name = "InvalidNoteError";
  }
};
var NoteConflictError = class extends NoteManagerBaseError {
  /** @param commitmentHash - The commitment already held by a different note. */
  constructor(commitmentHash) {
    super(`Conflicting note for commitment: ${commitmentHash}`);
    this.name = "NoteConflictError";
  }
};
var InvalidLineageError = class extends NoteManagerBaseError {
  /** @param label - The label of the invalid or missing lineage. */
  constructor(label) {
    super(`Invalid or missing lineage: ${label}`);
    this.name = "InvalidLineageError";
  }
};

// src/errors/RPCInteractor.ts
var RPCInteractorBaseError = class extends Error {
  /**
   * @param reason - Short description of the error.
   * @param options - Standard `ErrorOptions` (e.g. `cause`) for forwarding.
   */
  constructor(reason, options) {
    super(reason, options);
    this.name = "RPCInteractorBaseError";
  }
};
var ContractReadError = class extends RPCInteractorBaseError {
  /**
   * @param reason - Short description (e.g. "execution reverted").
   * @param cause - Optional underlying error preserved on `.cause` to distinguish on-chain reverts from transport failures.
   */
  constructor(reason, cause) {
    super(`Contract read failed: ${reason}`, { cause });
    this.name = "ContractReadError";
  }
};
var InvalidRpcUrl = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Invalid RPC URL: ${reason}`);
    this.name = "InvalidRpcUrl";
  }
};
var InvalidViemRPCInteractorConfig = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Invalid ViemRPCInteractor config: ${reason}`);
    this.name = "InvalidViemRPCInteractorConfig";
  }
};
var InvalidChain = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Invalid chain config: ${reason}`);
    this.name = "InvalidChain";
  }
};
var InvalidContractAddress = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Invalid contract address: ${reason}`);
    this.name = "InvalidContractAddress";
  }
};
var InvalidABIFunctionName = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Invalid ABI function name: ${reason}`);
    this.name = "InvalidABIFunctionName";
  }
};
var GetBlockNumberError = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Get block number failed: ${reason}`);
    this.name = "GetBlockNumberError";
  }
};
var WaitForReceiptError = class extends RPCInteractorBaseError {
  constructor(reason) {
    super(`Wait for receipt failed: ${reason}`);
    this.name = "WaitForReceiptError";
  }
};
var EventReadError = class extends RPCInteractorBaseError {
  /**
   * @param reason - Short description (e.g. "query returned too many results").
   * @param cause - Optional underlying error preserved on `.cause` so callers
   *   can `instanceof`-check the upstream viem error class (e.g. distinguish
   *   `LimitExceededRpcError` from a generic transport failure).
   */
  constructor(reason, cause) {
    super(`Event log fetch failed: ${reason}`, { cause });
    this.name = "EventReadError";
  }
};

// src/errors/DataService.ts
var DataServiceBaseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "DataServiceBaseError";
  }
};
var InvalidTxHash = class extends DataServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidTxHash";
  }
};
var GetBlockNumberFailed = class extends DataServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "GetBlockNumberFailed";
  }
};
var WaitForTransactionFailed = class extends DataServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "WaitForTransactionFailed";
  }
};

// src/errors/ContractInteractor.ts
var ContractInteractorBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "ContractInteractorBaseError";
  }
};
var ContractCallError = class extends ContractInteractorBaseError {
  /** @param reason - Short description (e.g. "execution reverted"). */
  constructor(reason) {
    super(`Contract call failed: ${reason}`);
    this.name = "ContractCallError";
  }
};
var InvalidInteractorAddress = class extends ContractInteractorBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid contract address: ${reason}`);
    this.name = "InvalidInteractorAddress";
  }
};
var InvalidAddressArgument = class extends ContractInteractorBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid address argument: ${reason}`);
    this.name = "InvalidAddressArgument";
  }
};
var InvalidHashArgument = class extends ContractInteractorBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid hash argument: ${reason}`);
    this.name = "InvalidHashArgument";
  }
};
var InvalidContractResult = class extends ContractInteractorBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid contract result: ${reason}`);
    this.name = "InvalidContractResult";
  }
};
var WalletNotAvailable = class extends ContractInteractorBaseError {
  /** @param reason - Description of which interactor needs the wallet. */
  constructor(reason) {
    super(`Wallet not available: ${reason}`);
    this.name = "WalletNotAvailable";
  }
};

// src/errors/NoteDiscoveryService.ts
var NoteDiscoveryServiceBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "NoteDiscoveryServiceBaseError";
  }
};
var DecryptionError = class extends NoteDiscoveryServiceBaseError {
  /** @param reason - Short description (e.g. "AEAD auth failed" or "ciphertext too short"). */
  constructor(reason) {
    super(`Decryption failed: ${reason}`);
    this.name = "DecryptionError";
  }
};
var PayloadParseError = class extends NoteDiscoveryServiceBaseError {
  /** @param reason - Short description (e.g. "invalid JSON" or "schema validation failed"). */
  constructor(reason) {
    super(`Payload parse failed: ${reason}`);
    this.name = "PayloadParseError";
  }
};

// src/errors/PoolSessionDeposit.ts
var PoolSessionDepositBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionDepositBaseError";
  }
};
var InvalidPoolSessionConfig = class extends PoolSessionDepositBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid pool session config: ${reason}`);
    this.name = "InvalidPoolSessionConfig";
  }
};
var InvalidDepositParams = class extends PoolSessionDepositBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid deposit params: ${reason}`);
    this.name = "InvalidDepositParams";
  }
};
var AssetNotEnabled = class extends PoolSessionDepositBaseError {
  /** @param tokenId - The disabled asset address. */
  constructor(tokenId) {
    super(`Asset not enabled: ${tokenId}`);
    this.name = "AssetNotEnabled";
  }
};
var BelowMinimumAmount = class extends PoolSessionDepositBaseError {
  /** @param reason - Details including value and minAmount. */
  constructor(reason) {
    super(`Below minimum amount: ${reason}`);
    this.name = "BelowMinimumAmount";
  }
};
var DepositWitnessFailed = class extends PoolSessionDepositBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Deposit witness failed: ${reason}`);
    this.name = "DepositWitnessFailed";
  }
};
var DepositProofFailed = class extends PoolSessionDepositBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Deposit proof failed: ${reason}`);
    this.name = "DepositProofFailed";
  }
};
var AllowanceCheckFailed = class extends PoolSessionDepositBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Allowance check failed: ${reason}`);
    this.name = "AllowanceCheckFailed";
  }
};
var DepositRecipientViewingKeyUnregistered = class extends PoolSessionDepositBaseError {
  constructor(recipient) {
    super(
      `Recipient ${recipient} has no on-chain viewing key \u2014 refuse to encrypt to the zero sentinel`
    );
    this.name = "DepositRecipientViewingKeyUnregistered";
  }
};

// src/errors/Yield.ts
var YieldSessionBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "YieldSessionBaseError";
  }
};
var UnexpectedDepositCalldata = class extends YieldSessionBaseError {
  /** @param reason - What was decoded instead. */
  constructor(reason) {
    super(`Unexpected deposit calldata: ${reason}`);
    this.name = "UnexpectedDepositCalldata";
  }
};
var UnexpectedWithdrawCalldata = class extends YieldSessionBaseError {
  /** @param reason - What was decoded instead. */
  constructor(reason) {
    super(`Unexpected withdraw calldata: ${reason}`);
    this.name = "UnexpectedWithdrawCalldata";
  }
};
var InvalidYieldAmount = class extends YieldSessionBaseError {
  /**
   * Set only where `reason` interpolates token amounts. It stays absent on the
   * bounds checks ("must be > 0", "is not a valid hex integer"), which echo the
   * caller's own input rather than a figure worth rendering as money.
   */
  amounts;
  /**
   * @param reason - Validation failure detail.
   * @param amounts - The token figures inside `reason`, when it carries any.
   */
  constructor(reason, amounts) {
    super(`Invalid yield amount: ${reason}`);
    this.name = "InvalidYieldAmount";
    this.amounts = amounts;
  }
};
var InvalidYieldAddress = class extends YieldSessionBaseError {
  /** @param reason - Which address was zero. */
  constructor(reason) {
    super(`Invalid yield address: ${reason}`);
    this.name = "InvalidYieldAddress";
  }
};
var DuplicateYieldDeployment = class extends YieldSessionBaseError {
  name = "DuplicateYieldDeployment";
};

// src/errors/ASPClient.ts
var ASPClientBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "ASPClientBaseError";
  }
};
var InvalidASPClientConfig = class extends ASPClientBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid ASP client config: ${reason}`);
    this.name = "InvalidASPClientConfig";
  }
};
var ASPUnavailable = class extends ASPClientBaseError {
  /** @param reason - Description of failure. */
  constructor(reason) {
    super(`ASP unavailable: ${reason}`);
    this.name = "ASPUnavailable";
  }
};
var LabelNotInSet = class extends ASPClientBaseError {
  /** @param reason - Description of the missing label. */
  constructor(reason) {
    super(`Label not in set: ${reason}`);
    this.name = "LabelNotInSet";
  }
};
var InvalidASPProof = class extends ASPClientBaseError {
  /** @param reason - Description of the proof failure. */
  constructor(reason) {
    super(`Invalid ASP proof: ${reason}`);
    this.name = "InvalidASPProof";
  }
};
var IPFSFetchFailed = class extends ASPClientBaseError {
  /** @param reason - Description of the IPFS failure. */
  constructor(reason) {
    super(`IPFS fetch failed: ${reason}`);
    this.name = "IPFSFetchFailed";
  }
};
var InvalidASPCipherText = class extends ASPClientBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid ASP ciphertext payload: ${reason}`);
    this.name = "InvalidASPCipherText";
  }
};
var InvalidASPCID = class extends ASPUnavailable {
  constructor(reason) {
    super(`Invalid ASP CID: ${reason}`);
    this.name = "InvalidASPCID";
  }
};
var ASPLeavesRootMismatch = class extends ASPUnavailable {
  constructor(reason) {
    super(`ASP leaves root mismatch: ${reason}`);
    this.name = "ASPLeavesRootMismatch";
  }
};

// src/errors/RelayerInteractor.ts
var RelayerInteractorBaseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "RelayerInteractorBaseError";
  }
};
var InvalidRelayerConfig = class extends RelayerInteractorBaseError {
  constructor(message) {
    super(message);
    this.name = "InvalidRelayerConfig";
  }
};
var RelayerRequestFailed = class extends RelayerInteractorBaseError {
  constructor(message) {
    super(message);
    this.name = "RelayerRequestFailed";
  }
};
var RelayerRejected = class extends RelayerInteractorBaseError {
  constructor(message) {
    super(message);
    this.name = "RelayerRejected";
  }
};
var FeeCommitmentExpired = class extends RelayerInteractorBaseError {
  constructor(message) {
    super(message);
    this.name = "FeeCommitmentExpired";
  }
};

// src/errors/HTTPClient.ts
var HTTPClientBaseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "HTTPClientBaseError";
  }
};
var HTTPRequestFailed = class extends HTTPClientBaseError {
  constructor(message) {
    super(message);
    this.name = "HTTPRequestFailed";
  }
};
var HTTPResponseError = class extends HTTPClientBaseError {
  status;
  statusText;
  body;
  constructor(status, statusText, body) {
    const detail = body ? `: ${body.slice(0, 500)}` : "";
    super(`HTTP ${status}: ${statusText}${detail}`);
    this.name = "HTTPResponseError";
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }
};

// src/errors/PoolSessionRagequit.ts
var PoolSessionRagequitBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionRagequitBaseError";
  }
};
var InvalidPoolSessionRagequitConfig = class extends PoolSessionRagequitBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid pool session ragequit config: ${reason}`);
    this.name = "InvalidPoolSessionRagequitConfig";
  }
};
var InvalidRageQuitParams = class extends PoolSessionRagequitBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid ragequit params: ${reason}`);
    this.name = "InvalidRageQuitParams";
  }
};
var RagequitNoteAlreadyExitedError = class extends PoolSessionRagequitBaseError {
  /** @param commitment - The commitment of the already-exited note. */
  constructor(commitment) {
    super(`Ragequit failed: note ${commitment} has already been exited`);
    this.name = "RagequitNoteAlreadyExitedError";
  }
};
var RagequitAddresslessNoteError = class extends PoolSessionRagequitBaseError {
  /** @param commitment - The commitment of the addressless note. */
  constructor(commitment) {
    super(
      `Ragequit failed: note ${commitment} has no owner address (received via an addressless / payment-key flow). Such notes cannot ragequit yet.`
    );
    this.name = "RagequitAddresslessNoteError";
  }
};

// src/errors/PoolSessionTransact.ts
var PoolSessionTransactBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionTransactBaseError";
  }
};
var InvalidPoolSessionTransactConfig = class extends PoolSessionTransactBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid pool session transact config: ${reason}`);
    this.name = "InvalidPoolSessionTransactConfig";
  }
};
var InvalidTransactParams = class extends PoolSessionTransactBaseError {
  /**
   * Set only by the throw sites whose `reason` interpolates token amounts, so a
   * caller can render them instead of parsing the sentence. Absent on the many
   * sites that report an address, a chain id or a malformed field.
   */
  amounts;
  /**
   * @param reason - Validation failure detail.
   * @param amounts - The token figures inside `reason`, when it carries any.
   */
  constructor(reason, amounts) {
    super(`Invalid transact params: ${reason}`);
    this.name = "InvalidTransactParams";
    this.amounts = amounts;
  }
};
var TransactNoteNotActive = class extends PoolSessionTransactBaseError {
  /** @param commitment - The commitment of the non-active note. */
  constructor(commitment) {
    super(`Transact failed: note ${commitment} is not ACTIVE`);
    this.name = "TransactNoteNotActive";
  }
};
var InsufficientTransactValue = class extends PoolSessionTransactBaseError {
  /** Both figures are the notes' own token: what is being spent, never the swap output. */
  amounts;
  constructor(available, requested) {
    super(`Insufficient value for transact: available=${available}, requested=${requested}`);
    this.name = "InsufficientTransactValue";
    this.amounts = {
      code: "insufficientTransactValue",
      side: "spent",
      values: { available: BigInt(available), requested: BigInt(requested) }
    };
  }
};
var InsufficientChangeValueForFee = class extends PoolSessionTransactBaseError {
  /** The change note and the relayer fee are both in the spent note's token. */
  amounts;
  constructor(totalChange, fee) {
    super(`Insufficient change value to cover fee: totalChange=${totalChange}, fee=${fee}`);
    this.name = "InsufficientChangeValueForFee";
    this.amounts = {
      code: "insufficientChangeForFee",
      side: "spent",
      values: { totalChange: BigInt(totalChange), fee: BigInt(fee) }
    };
  }
};
var CrossChainReshieldNotImplemented = class extends PoolSessionTransactBaseError {
  constructor(withdrawChainId, depositChainId) {
    super(
      `Cross-chain reshield not implemented: withdrawal chain ${withdrawChainId} !== deposit chain ${depositChainId}`
    );
    this.name = "CrossChainReshieldNotImplemented";
  }
};
var RecipientViewingKeyUnregistered = class extends PoolSessionTransactBaseError {
  constructor(recipient) {
    super(
      `Recipient ${recipient} has no on-chain viewing key \u2014 pass allowOutOfBandFallback to opt into out-of-band delivery`
    );
    this.name = "RecipientViewingKeyUnregistered";
  }
};
var AssetNotSupported = class extends PoolSessionTransactBaseError {
  /** @param asset - The unsupported asset address. */
  constructor(asset) {
    super(`Asset ${asset} is not enabled on the Entrypoint \u2014 deposit would revert`);
    this.name = "AssetNotSupported";
  }
};
var YieldTargetNotConfigured = class extends PoolSessionTransactBaseError {
  /** @param outputToken - The token address that is neither a yield deposit target nor servable as a plain deposit. */
  constructor(outputToken) {
    super(
      `Output token ${outputToken} has no configured yield deposit target and this session has no plain-deposit delegate \u2014 it cannot be served by reshield-and-transfer`
    );
    this.name = "YieldTargetNotConfigured";
  }
};
var ReshieldQuoteMoved = class extends PoolSessionTransactBaseError {
  constructor(direction, depositCost, quotedOutput) {
    super(
      direction === "short" ? `The swap now guarantees only ${quotedOutput} of the ${depositCost} the deposit consumes; re-estimate the reshield and re-prove the deposit` : `The swap now delivers ${quotedOutput} against a ${depositCost} deposit, leaving more than the slippage as dust; re-estimate the reshield and re-prove the deposit`
    );
    this.direction = direction;
    this.name = "ReshieldQuoteMoved";
    this.amounts = {
      code: "reshieldQuoteMoved",
      side: "received",
      values: { depositCost: BigInt(depositCost), quotedOutput: BigInt(quotedOutput) }
    };
  }
  /** Denominated in the token the swap delivers into the deposit. */
  amounts;
};
var DepositBelowMinimum = class extends PoolSessionTransactBaseError {
  /**
   * Denominated in the DESTINATION pool's token, not in whatever is being
   * spent to get there: a reshield out of ppUSDC into ppUSDT reports ppUSDT.
   */
  amounts;
  constructor(value, minAmount) {
    super(`Deposit value ${value} is below the Entrypoint minimum ${minAmount}`);
    this.name = "DepositBelowMinimum";
    this.amounts = {
      code: "depositBelowMinimum",
      side: "received",
      values: { value: BigInt(value), minimum: BigInt(minAmount) }
    };
  }
};
var SwapValueExceedsRelayerCap = class extends PoolSessionTransactBaseError {
  swapValue;
  maxSwapValueWei;
  constructor(swapValue, maxSwapValueWei) {
    super(
      `B2 swapValue ${swapValue} exceeds the relayer's max_swap_value_wei ${maxSwapValueWei} \u2014 the relayer would refuse this reshield`
    );
    this.name = "SwapValueExceedsRelayerCap";
    this.swapValue = swapValue;
    this.maxSwapValueWei = maxSwapValueWei;
  }
};
var RelayFeeExceedsMax = class extends PoolSessionTransactBaseError {
  /**
   * The fee is taken out of the note being withdrawn and the cap is configured
   * per that same asset, so both are `spent`. On a swap or reshield this is NOT
   * the output token the user picked, which is the one they are looking at.
   */
  amounts;
  constructor(feeAmount, maxRelayFee) {
    super(
      `Relayer fee ${feeAmount} exceeds the Entrypoint maxRelayFee ${maxRelayFee} \u2014 execution would revert`
    );
    this.name = "RelayFeeExceedsMax";
    this.amounts = {
      code: "relayFeeExceedsMax",
      side: "spent",
      values: { fee: BigInt(feeAmount), maxRelayFee: BigInt(maxRelayFee) }
    };
  }
};
var SwapQuoteMismatch = class extends PoolSessionTransactBaseError {
  constructor(field, expected, actual) {
    super(`LiFi quote ${field} mismatch: expected ${expected}, got ${actual}`);
    this.name = "SwapQuoteMismatch";
  }
};
var DepositTargetMismatch = class extends PoolSessionTransactBaseError {
  constructor(actual, expected) {
    super(
      `Reshield depositResult.to ${actual} is not the session Entrypoint ${expected} \u2014 funds would be delivered to a non-pool contract`
    );
    this.name = "DepositTargetMismatch";
  }
};
var DestinationChainNotSupported = class extends PoolSessionTransactBaseError {
  constructor(toChainId, toChainType) {
    super(`Destination chain ${toChainType}:${toChainId} does not match the configured destination`);
    this.name = "DestinationChainNotSupported";
  }
};
var DestinationCallsUnsupported = class extends PoolSessionTransactBaseError {
  toChainId;
  toChainType;
  constructor(toChainId, toChainType) {
    super(
      `Chain ${toChainType}:${toChainId} cannot receive a cross-chain deposit (no bridge can run the destination call there). Choose another destination chain.`
    );
    this.name = "DestinationCallsUnsupported";
    this.toChainId = toChainId;
    this.toChainType = toChainType;
  }
};
var DestinationDepositTargetMismatch = class extends PoolSessionTransactBaseError {
  constructor(actual, expected, toChainId) {
    super(
      `Reshield-crosschain depositResult.to ${actual} is not chain ${toChainId}'s Entrypoint ${expected} \u2014 funds would be delivered to a non-pool contract`
    );
    this.name = "DestinationDepositTargetMismatch";
  }
};
var DustRescueRecipientConflict = class extends PoolSessionTransactBaseError {
  constructor(dustRecipient, relayerAddress) {
    super(
      `dustRescue was requested but dustRecipient ${dustRecipient} does not match the relayer address ${relayerAddress} \u2014 the relayer must hold the leftover to fund the rescue deposit`
    );
    this.name = "DustRescueRecipientConflict";
  }
};
var DestinationDepositUnaffordable = class extends PoolSessionTransactBaseError {
  /** Largest note value (hex) the guaranteed delivery can fund, vetting fee included. */
  affordableNoteValue;
  /** The route's guaranteed delivery to the destination call (decimal, funding-token units). */
  destBudget;
  /** What the refused deposit would have cost (decimal, funding-token units). */
  totalDepositCost;
  constructor(totalDepositCost, destBudget, affordableNoteValue) {
    super(
      `Destination deposit cost ${totalDepositCost} exceeds the bridge's guaranteed delivery ${destBudget} \u2014 the deposit would fail on arrival and the raw tokens would go to the fallback address. Rebuild the destination deposit with noteValue <= ${affordableNoteValue} and re-prepare.`
    );
    this.name = "DestinationDepositUnaffordable";
    this.affordableNoteValue = affordableNoteValue;
    this.destBudget = destBudget;
    this.totalDepositCost = totalDepositCost;
  }
};
var NativeDestinationDepositUnsupported = class extends PoolSessionTransactBaseError {
  constructor(outputToken, depositMsgValue) {
    super(
      `A cross-chain deposit into the native coin (${outputToken}) via Entrypoint.deposit{value} cannot succeed: LiFi sends its own guaranteed delivery as msg.value, never the exact ${depositMsgValue} the proof commits to, and the Entrypoint requires an exact match. Choose an ERC-20 or yield-share output token.`
    );
    this.name = "NativeDestinationDepositUnsupported";
  }
};
var NativeSwapDepositUnavailable = class extends PoolSessionTransactBaseError {
  constructor(outputToken, depositMsgValue, reason) {
    super(`A swap into a native-coin deposit (${outputToken}, ${depositMsgValue}) cannot be built: ${reason}.`);
    this.name = "NativeSwapDepositUnavailable";
  }
};

// src/errors/PoolSessionNoteDiscovery.ts
var PoolSessionNoteDiscoveryBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionNoteDiscoveryBaseError";
  }
};
var NoteDiscoveryScanFailed = class extends PoolSessionNoteDiscoveryBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Note discovery scan failed: ${reason}`);
    this.name = "NoteDiscoveryScanFailed";
  }
};
var StateInvariantViolation = class extends PoolSessionNoteDiscoveryBaseError {
  /** @param reason - Forensic detail describing the inconsistency. */
  constructor(reason) {
    super(`State invariant violation: ${reason}`);
    this.name = "StateInvariantViolation";
  }
};

// src/errors/PoolSessionNoteManager.ts
var PoolSessionNoteManagerBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionNoteManagerBaseError";
  }
};
var InvalidAddNoteParams = class extends PoolSessionNoteManagerBaseError {
  constructor(message) {
    super(`Invalid addNotes parameters: ${message}`);
    this.name = "InvalidAddNoteParams";
  }
};
var InvalidMarkNoteSpentParams = class extends PoolSessionNoteManagerBaseError {
  constructor(message) {
    super(`Invalid markNotesSpent parameters: ${message}`);
    this.name = "InvalidMarkNoteSpentParams";
  }
};
var InvalidMarkNoteExitedParams = class extends PoolSessionNoteManagerBaseError {
  constructor(message) {
    super(`Invalid markNotesExited parameters: ${message}`);
    this.name = "InvalidMarkNoteExitedParams";
  }
};
var NoteCommitmentNotMined = class extends PoolSessionNoteManagerBaseError {
  constructor(commitment) {
    super(
      `Commitment ${commitment} is not yet on-chain \u2014 wait for the broadcast tx to mine and retry`
    );
    this.name = "NoteCommitmentNotMined";
  }
};

// src/errors/PoolSessionKeystore.ts
var PoolSessionKeystoreBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionKeystoreBaseError";
  }
};
var InvalidPoolSessionKeystoreConfig = class extends PoolSessionKeystoreBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid pool session keystore config: ${reason}`);
    this.name = "InvalidPoolSessionKeystoreConfig";
  }
};
var RegistrationDeadlineInPast = class extends PoolSessionKeystoreBaseError {
  /**
   * @param deadline - The requested unix-seconds deadline, as 0x-prefixed hex.
   * @param now - The current unix-seconds time used for the comparison.
   */
  constructor(deadline, now) {
    super(`Relayed-registration deadline ${deadline} is in the past (now ${now}s)`);
    this.name = "RegistrationDeadlineInPast";
  }
};
var RegistrationCheckFailed = class extends PoolSessionKeystoreBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Registration check failed: ${reason}`);
    this.name = "RegistrationCheckFailed";
  }
};
var KeystoreAlreadyRegistered = class extends PoolSessionKeystoreBaseError {
  /** @param ownerAddress - The account address. */
  constructor(ownerAddress) {
    super(
      `Keystore already registered for ${ownerAddress}; use a plain relayed withdrawal instead of relayed registration`
    );
    this.name = "KeystoreAlreadyRegistered";
  }
};
var KeystoreNotRegistered = class extends PoolSessionKeystoreBaseError {
  /** @param ownerAddress - The account address. */
  constructor(ownerAddress) {
    super(`Keystore not registered for ${ownerAddress}; call registerKeystore first`);
    this.name = "KeystoreNotRegistered";
  }
};
var CurrentLeafNotFound = class extends PoolSessionKeystoreBaseError {
  /** @param leaf - The expected leaf. */
  constructor(leaf) {
    super(`Current keystore leaf ${leaf} not found in on-chain tree; rotation cannot proceed`);
    this.name = "CurrentLeafNotFound";
  }
};
var RotationKeyMismatch = class extends PoolSessionKeystoreBaseError {
  /**
   * @param calldataDigest - New authDigest decoded from the prepared calldata.
   * @param computedDigest - AuthDigest computed from `newRevocableKey`.
   */
  constructor(calldataDigest, computedDigest) {
    super(
      `newRevocableKey hashes to authDigest ${computedDigest}, but the prepared calldata installs ${calldataDigest}; rotation aborted`
    );
    this.name = "RotationKeyMismatch";
  }
};
var RevocableKeyIndexNotFound = class extends PoolSessionKeystoreBaseError {
  /** @param gapLimit - Highest candidate index scanned (exclusive upper bound). */
  constructor(gapLimit) {
    super(
      `No matching revocable-key index found in [0, ${gapLimit}); on-chain authDigest does not match any candidate derived from the signature`
    );
    this.name = "RevocableKeyIndexNotFound";
  }
};

// src/errors/NoteComputationService.ts
var NoteComputationServiceBaseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "NoteComputationServiceBaseError";
  }
};
var PayloadEncodeError = class extends NoteComputationServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "PayloadEncodeError";
  }
};
var PayloadDecodeError = class extends NoteComputationServiceBaseError {
  constructor(message) {
    super(message);
    this.name = "PayloadDecodeError";
  }
};

// src/errors/StorageAdapter.ts
var StorageAdapterBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "StorageAdapterBaseError";
  }
};
var StorageQuotaError = class extends StorageAdapterBaseError {
  /** @param key - The key that triggered the quota error. */
  constructor(key) {
    super(`Storage quota exceeded while writing key: ${key}`);
    this.name = "StorageQuotaError";
  }
};
var InvalidStorageStateError = class extends StorageAdapterBaseError {
  /** @param key - The storage key whose value failed validation. */
  constructor(key) {
    super(`Persisted state at key "${key}" failed schema validation`);
    this.name = "InvalidStorageStateError";
  }
};
var InvalidStorageFilename = class extends StorageAdapterBaseError {
  /** @param filename - The rejected filename. */
  constructor(filename) {
    super(
      `Invalid storage filename "${filename}": must contain only [A-Za-z0-9._-] and not be dots-only`
    );
    this.name = "InvalidStorageFilename";
  }
};
var UnreadableStorageFile = class extends StorageAdapterBaseError {
  /**
   * @param filePath - The store file that could neither be parsed nor preserved.
   * @param reason - Why preserving it failed.
   */
  constructor(filePath, reason) {
    super(`Storage file "${filePath}" is unparseable and could not be set aside: ${reason}`);
    this.name = "UnreadableStorageFile";
  }
};

// src/errors/EncryptedStorage.ts
var EncryptedStorageBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "EncryptedStorageBaseError";
  }
};
var InvalidAtRestPassphrase = class extends EncryptedStorageBaseError {
  constructor() {
    super("At-rest storage passphrase must be a non-empty string or byte array");
    this.name = "InvalidAtRestPassphrase";
  }
};
var AtRestDecryptionError = class extends EncryptedStorageBaseError {
  /** @param reason - Short description (e.g. "authentication failed"). */
  constructor(reason) {
    super(`At-rest decryption failed: ${reason}`);
    this.name = "AtRestDecryptionError";
  }
};
var InvalidEncryptedRecord = class extends EncryptedStorageBaseError {
  /** @param reason - Short description of what was malformed. */
  constructor(reason) {
    super(`Invalid encrypted record: ${reason}`);
    this.name = "InvalidEncryptedRecord";
  }
};

// src/errors/WalletInteractor.ts
var WalletInteractorBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "WalletInteractorBaseError";
  }
};
var WalletSendTransactionFailed = class extends WalletInteractorBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Send transaction failed: ${reason}`);
    this.name = "WalletSendTransactionFailed";
  }
};
var WalletSignTypedDataFailed = class extends WalletInteractorBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Sign typed data failed: ${reason}`);
    this.name = "WalletSignTypedDataFailed";
  }
};
var WalletNoAccountsError = class extends WalletInteractorBaseError {
  constructor() {
    super("No accounts available from wallet provider");
    this.name = "WalletNoAccountsError";
  }
};
var WalletChainMismatch = class extends WalletInteractorBaseError {
  /**
   * @param actualChainId - The chain the wallet is currently on.
   * @param expectedChainId - The chain this interactor is bound to.
   */
  constructor(actualChainId, expectedChainId) {
    super(
      `Wallet is on chain ${actualChainId}, but this session sends on chain ${expectedChainId}. Switch the wallet back before retrying.`
    );
    this.name = "WalletChainMismatch";
  }
};

// src/errors/PoolSessionBuilder.ts
var PoolSessionBuilderBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionBuilderBaseError";
  }
};
var InvalidBuilderConfig = class extends PoolSessionBuilderBaseError {
  constructor(reason) {
    super(`Invalid builder config: ${reason}`);
    this.name = "InvalidBuilderConfig";
  }
};
var UnsupportedChainId = class extends PoolSessionBuilderBaseError {
  constructor(chainId) {
    super(
      `No canonical deployment registered for chainId ${chainId}. Pass \`deployment\` explicitly or extend DEPLOYMENTS.`
    );
    this.name = "UnsupportedChainId";
  }
};

// src/errors/KeyDerivation.ts
var KeyDerivationBaseError = class extends CryptoServiceBaseError {
  constructor(reason) {
    super(reason);
    this.name = "KeyDerivationBaseError";
  }
};
var InvalidSignature = class extends KeyDerivationBaseError {
  /** @param reason - Short description (e.g. "must be 65 bytes (130 hex chars)"). */
  constructor(reason) {
    super(`Invalid signature: ${reason}`);
    this.name = "InvalidSignature";
  }
};
var InvalidAddress = class extends KeyDerivationBaseError {
  /** @param reason - Short description (e.g. "must be 20 bytes (40 hex chars)"). */
  constructor(reason) {
    super(`Invalid address: ${reason}`);
    this.name = "InvalidAddress";
  }
};
var PayloadAddressHashMismatch = class extends KeyDerivationBaseError {
  constructor(reason) {
    super(`Payload addressHash mismatch: ${reason}`);
    this.name = "PayloadAddressHashMismatch";
  }
};

// src/errors/PaymentRequest.ts
var PaymentRequestBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PaymentRequestBaseError";
  }
};
var InvalidPaymentRequestParams = class extends PaymentRequestBaseError {
  /** @param message - Description of the validation failure. */
  constructor(message) {
    super(`Invalid payment request params: ${message}`);
    this.name = "InvalidPaymentRequestParams";
  }
};
var PaymentRequestNotFoundError = class extends PaymentRequestBaseError {
  /** @param paymentId - The paymentId that was not found. */
  constructor(paymentId) {
    super(`Payment request not found: ${paymentId}`);
    this.name = "PaymentRequestNotFoundError";
  }
};
var InvalidPaymentRequestState = class extends PaymentRequestBaseError {
  /** @param message - Description of the validation failure. */
  constructor(message) {
    super(`Invalid payment request state: ${message}`);
    this.name = "InvalidPaymentRequestState";
  }
};
var PaymentRequestExpired = class extends PaymentRequestBaseError {
  /**
   * @param expiresAt - The request's expiry timestamp (unix ms, hex).
   * @param nowMs - The current time (unix ms).
   */
  constructor(expiresAt, nowMs) {
    super(
      `Payment request expired at ${BigInt(expiresAt)} (now ${nowMs}); the recipient stops scanning for it shortly after, so a payment may not be discovered. Ask for a new request.`
    );
    this.name = "PaymentRequestExpired";
  }
};

// src/errors/PoolSessionExport.ts
var PoolSessionExportBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionExportBaseError";
  }
};
var AccountExportMismatch = class extends PoolSessionExportBaseError {
  /**
   * @param field - Which envelope field disagreed: `owner` or `chainId`.
   * @param expected - Value the live session has.
   * @param actual - Value carried by the imported export.
   */
  constructor(field, expected, actual) {
    super(`Account export ${field} mismatch: session has ${expected}, export has ${actual}`);
    this.name = "AccountExportMismatch";
  }
};

// src/errors/PreparedTransaction.ts
var PreparedTransactionBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "PreparedTransactionBaseError";
  }
};
var UnexpectedTransactionTarget = class extends PreparedTransactionBaseError {
  constructor(reason) {
    super(`Unexpected transaction target: ${reason}`);
    this.name = "UnexpectedTransactionTarget";
  }
};

// src/errors/IPFSContent.ts
var IPFSContentBaseError = class extends Error {
  constructor(reason) {
    super(reason);
    this.name = "IPFSContentBaseError";
  }
};
var InvalidCIDFormat = class extends IPFSContentBaseError {
  constructor(reason) {
    super(reason);
    this.name = "InvalidCIDFormat";
  }
};
var CIDDigestMismatch = class extends IPFSContentBaseError {
  constructor(reason) {
    super(reason);
    this.name = "CIDDigestMismatch";
  }
};

// src/errors/SwapQuoteProvider.ts
var SwapQuoteProviderBaseError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SwapQuoteProviderBaseError";
  }
};
var SwapQuoteFailed = class extends SwapQuoteProviderBaseError {
  constructor(message) {
    super(message);
    this.name = "SwapQuoteFailed";
  }
};
var SwapStatusFailed = class extends SwapQuoteProviderBaseError {
  /** True for a transient failure worth retrying next sweep (429/5xx, a plain
   * not-yet-indexed 404, or a network-level error) rather than one a caller should
   * treat as permanent. */
  retryable;
  constructor(message, retryable = false) {
    super(message);
    this.name = "SwapStatusFailed";
    this.retryable = retryable;
  }
};
var UnallowedLiFiAddress = class extends SwapQuoteProviderBaseError {
  constructor(address, role, chainId) {
    super(
      `LiFi quote ${role} "${address}" is not in RelaySwaps.approvedRouters for chain ${chainId}. This may indicate a compromised quote source. If this is a new router, add it via RelaySwaps.approveRouter().`
    );
    this.name = "UnallowedLiFiAddress";
  }
};
var RelaySwapsLayoutMismatch = class extends SwapQuoteProviderBaseError {
  constructor(relaySwapsAddress, expected, actual, chainId) {
    super(
      `RelaySwaps at ${relaySwapsAddress} on chain ${chainId} reports ROUTING_TYPEHASH ${actual}, but this SDK build encodes SwapRouting for ${expected}. The deployed contract and this client disagree on SwapRouting's shape (RC-32) \u2014 proving now would spend a proof on a call that panics mid-decode. Confirm which RelaySwaps deployment is current for this chain before retrying.`
    );
    this.name = "RelaySwapsLayoutMismatch";
  }
};
var LiFiDepositCalldataNotFound = class extends SwapQuoteProviderBaseError {
  constructor(chainId) {
    super(
      `LiFi transactionData does not contain the deposit proof calldata verbatim (chain ${chainId}). A compromised quote source may have replaced the Entrypoint.deposit() call with attacker-controlled calldata. Reject this quote and request a new one.`
    );
    this.name = "LiFiDepositCalldataNotFound";
  }
};
var LiFiDepositTargetNotFound = class extends SwapQuoteProviderBaseError {
  constructor(expectedAddress, chainId) {
    super(
      `LiFi transactionData does not contain the expected Entrypoint address ${expectedAddress} (ABI-padded as a 32-byte word) on chain ${chainId}. The swap may route output to a contract other than the pool. Reject this quote and request a new one.`
    );
    this.name = "LiFiDepositTargetNotFound";
  }
};
var LiFiRecipientNotFound = class extends SwapQuoteProviderBaseError {
  constructor(expected, actual, chainId) {
    super(
      `LiFi transactionData routes swap output to ${actual} instead of the expected recipient ${expected} on chain ${chainId}. The quote may have been tampered with. Reject it and request a new one.`
    );
    this.name = "LiFiRecipientNotFound";
  }
};
var SwapRouteUnavailable = class extends SwapQuoteProviderBaseError {
  constructor(fromToken, toToken, chainId, reason) {
    super(`No swap route from ${fromToken} to ${toToken} on chain ${chainId}: ${reason}`);
    this.fromToken = fromToken;
    this.toToken = toToken;
    this.chainId = chainId;
    this.reason = reason;
    this.name = "SwapRouteUnavailable";
  }
};

// src/errors/PoolSessionSwapDeposit.ts
var PoolSessionSwapDepositBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionSwapDepositBaseError";
  }
};
var InvalidSwapAndDepositParams = class extends PoolSessionSwapDepositBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid swap-and-deposit params: ${reason}`);
    this.name = "InvalidSwapAndDepositParams";
  }
};
var SwapAndDepositQuoteFailed = class extends PoolSessionSwapDepositBaseError {
  /** @param reason - Underlying error detail. */
  constructor(reason) {
    super(`Swap-and-deposit quote failed: ${reason}`);
    this.name = "SwapAndDepositQuoteFailed";
  }
};

// src/errors/PoolSessionLeafCache.ts
var PoolSessionLeafCacheBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PoolSessionLeafCacheBaseError";
  }
};

// src/errors/amounts.ts
function hasErrorAmounts(error) {
  if (!(error instanceof Error)) return false;
  const amounts = error.amounts;
  return !!amounts && typeof amounts.code === "string" && (amounts.side === "spent" || amounts.side === "received") && !!amounts.values && typeof amounts.values === "object";
}

// src/errors/Points.ts
var PointsBaseError = class extends Error {
  /** @param reason - Short description of the error. */
  constructor(reason) {
    super(reason);
    this.name = "PointsBaseError";
  }
};
var InvalidPointsEpochParams = class extends PointsBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid points epoch params: ${reason}`);
    this.name = "InvalidPointsEpochParams";
  }
};
var InvalidPointsInput = class extends PointsBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid points input: ${reason}`);
    this.name = "InvalidPointsInput";
  }
};
var InvalidPointsDataProviderConfig = class extends PointsBaseError {
  /** @param reason - Validation failure detail. */
  constructor(reason) {
    super(`Invalid points data provider config: ${reason}`);
    this.name = "InvalidPointsDataProviderConfig";
  }
};
var PointsDataUnavailable = class extends PointsBaseError {
  /** @param reason - Description of failure. */
  constructor(reason) {
    super(`Points data unavailable: ${reason}`);
    this.name = "PointsDataUnavailable";
  }
};
var HexSchema = z6.z.string().regex(/^0x[0-9a-fA-F]+$/, "Must represent a valid hexadecimal integer value with 0x prefix").refine(
  (value) => {
    try {
      const hexValue = value.slice(2);
      if (hexValue.length === 0) return false;
      BigInt(value);
      return true;
    } catch {
      return false;
    }
  },
  {
    message: "Must represent a valid hexadecimal bigint value with 0x prefix"
  }
).transform((value) => value);
var NoteAddressHashSchema = HexSchema.refine((val) => val.slice(2).length === 64, {
  message: "Note address hash must be a 32-byte hash (64 hex chars)"
});
var DepositSecretSchema = HexSchema.refine((val) => val.slice(2).length === 64, {
  message: "Deposit secret must be a 32-byte secret (64 hex chars)"
});
var AddressSchema = HexSchema.refine((val) => val.slice(2).length === 40, {
  message: "Must be a 20-byte Ethereum address (40 hex chars)"
});
var TokenIdFieldSchema = HexSchema.refine((val) => val.slice(2).length <= 40, {
  message: "Must be at most a 20-byte field value (40 hex chars)"
});
var BigIntSchema = z6.z.bigint().refine((value) => value >= 0, {
  message: "Must be a positive integer"
});
var BooleanSchema = z6.z.boolean();
var DecimalRepresentationToHexSchema = z6.z.union([z6.z.string(), z6.z.number()]).transform((value, ctx) => {
  if (value === "") {
    ctx.addIssue({
      code: z6.z.ZodIssueCode.custom,
      message: "Value must not be an empty string"
    });
    return z6.z.NEVER;
  }
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    ctx.addIssue({
      code: z6.z.ZodIssueCode.custom,
      message: "Number exceeds safe-integer range; send large values as a string"
    });
    return z6.z.NEVER;
  }
  try {
    const big = BigInt(value);
    if (big < 0n) {
      ctx.addIssue({
        code: z6.z.ZodIssueCode.custom,
        message: "Value must be non-negative"
      });
      return z6.z.NEVER;
    }
    return bigintToHex(big);
  } catch {
    ctx.addIssue({
      code: z6.z.ZodIssueCode.custom,
      message: "Value must be a decimal string, hex string, or non-negative number"
    });
    return z6.z.NEVER;
  }
});

// src/constant/CryptoService.ts
var NONCE_BYTES = 24;
var GENERATED_TAG_BYTES = 16;
var KEY_BYTES = 32;

// src/constant/ProofService.ts
var MIN_INPUTS = 1;
var MAX_INPUTS = 5;
var MIN_OUTPUTS = 1;
var MAX_OUTPUTS = 5;

// src/constant/BatchWithdraw.ts
var MAX_BATCH = 10;

// src/constant/CircuitArtifacts.ts
var DEFAULT_IPFS_GATEWAY_URLS = Object.freeze(["https://ipfs.io/ipfs"]);
var CIRCUIT_NAME_PATTERN = /^[a-z0-9_]+$/;
var DEFAULT_CIRCUIT_MANIFEST = {
  deposit: {
    wasm: "QmbFwUiZywpkCd9AYr3xiVJN2K99ma7raz5FvAS8A8j8DD",
    wasmSha256: "833e7b3c44a900a95496009a36284e11f57ba0385fab6b63f92075750817550a",
    provingKey: "QmRmMxXerqWixoVcsGzW8ighGLWv65ZMHVeuwYFURaHT78",
    provingKeySha256: "e6fb5283c7b7511b0422a773d9f054925969e47e8ddf55a6b38b590c951a73a4",
    verificationKey: "QmexBLo5WKqq7KZAkGKHwjpFANYU74GBniPcjtShuc2nAp",
    verificationKeySha256: "923f71ca381d6f8ee07c18807f738c4b2617494388efc4b1f914c3253f01da86"
  },
  ragequit: {
    wasm: "QmfJSLSutPLJgRbtmothHAn3jFpKmXUwFnAdjecCEmJFQz",
    wasmSha256: "95108046f922d9cb08a1d4e42c88708af03233551a5e13a7118d7a6eff5d31c4",
    provingKey: "QmS2Xus45NU3opv29DphTkNzEavqQpVjtTNJxcXXm41zyW",
    provingKeySha256: "044abe871b1b79fecb6b4ca6128d08a142d7ce8665f439032953bae92f6ab076",
    verificationKey: "QmYVyUcHm4YDKNPF8Lxa3JXvaFup9ktqdLRPvCqUmtEmaP",
    verificationKeySha256: "ea987f112952f0eda4acd5cfe76ea6a3e8114467b1159207b1aedd8b1c631913"
  },
  transact_1x1: {
    wasm: "QmYLFBpsJzeKXDfxcKdwz4rrhZTDoWiYyHNkDyreFrFrau",
    wasmSha256: "bd13ab4130320f095cdee83b42e27877fc6c17f18be3fbdfc55436d33689d262",
    provingKey: "QmVhz51m6PnfCAo4mi9ufbh9Vp9hx8UZhjbQ8eDrxVg5m4",
    provingKeySha256: "e92ad88f417c034f073580658839b64fdd1ad3c89a86a9faa926728f80351121",
    verificationKey: "QmR8E16n7fcfuGoi7JKdiX1kg2GB65Dy4fgwkybqFJJ7QV",
    verificationKeySha256: "6541ab63bd3859452637989aabfc62949b94952bcdc9dd70ef1d38a4e838c155"
  },
  transact_1x2: {
    wasm: "QmYmzdZR25VGfXnfsKY3tjm4ymjbCt67pgnhdqDBDwvxPR",
    wasmSha256: "71ffcdc53e5808c89ebf735ef45d0ffabfce9e6f640d565adc4f02e36ad1a72e",
    provingKey: "QmTQbU7YjFsTm1CjJdWDnYWAbJM7iTAoXf8t1Fc7nMxfyz",
    provingKeySha256: "996b738388d50b8e85fa1c84b0733ac70ad3c2f320e226037d91ad8c8bf1335f",
    verificationKey: "QmTKP8kLbyM1go6AWZpsdJRpVry9mKKYcqG4c7XMG6DvzV",
    verificationKeySha256: "9d272d508ac04695a99cd89fa93e5fcc979fb8ad9a8db919ea28afd3de7e277e"
  },
  transact_1x3: {
    wasm: "QmWQb92RQwmycPnfF1zGREU5Ss6N1wEx1e3nm47vioNcqB",
    wasmSha256: "730ae4756ba37489137ac82e117e1169f6cc8137a17f4733c779dddc69de1158",
    provingKey: "QmW2YpyqeKXbkqCVyS8f3wAeshnqKxq1XxPJHdrksCGAdL",
    provingKeySha256: "6e6e697f672a35770d2d9f49588bc841b943ff7c10a6afed07b6627d5f62fd3f",
    verificationKey: "QmVeuBvkJiF2AwRGhLyrpCKpSjWvfDzkyxei6cLwCUneC1",
    verificationKeySha256: "f755f07f5e281e04bb16214b7ad0a8ddb8cf4fb0bf18093ad97962bdab38614e"
  },
  transact_1x4: {
    wasm: "QmS3DpwFrttLtbHzW995ifAgeXiuL2QHzABE9v8DZ7FG1v",
    wasmSha256: "9da4a23f8fdf1bd22db6f2a06ee3b26d6058451eecf0fba99707df14bd7d5d4f",
    provingKey: "Qmc5fQTHPxVAwVgsSHiuh25kXwJk285zfYfACCd2T7B4EQ",
    provingKeySha256: "5ddee0a56c6ffc09c3f1f4ac4be78fe54b5c2b626a922eaec14e848558f91542",
    verificationKey: "QmT4Xw2JNpuSNkM6vQwjp6CP2C7pVMAeYVDDAgmrtc2ray",
    verificationKeySha256: "68aba7cc58d9012d2fb61d6db6c2f31577996e204c334ace0a9893f48697fbdb"
  },
  transact_1x5: {
    wasm: "QmNwpbM9sX62pTLRrZnvBvRmjos57dm6ZGqkVLdXdqQW9v",
    wasmSha256: "d18ce1511bc8a3e80229381e7b3b2f226106fc044579b2460a3bf2d4dcfe415e",
    provingKey: "QmbsGaDybtK7HjpWBsw9oqU6YJT227Jr1RdzBGd3fPLyFY",
    provingKeySha256: "eeb45b1fd355d87a4975341b70982f993215370efec45c8b13bb065c6d9145c1",
    verificationKey: "QmaUtxNuVYYa49AajJiN68mkJCxY9ijnoDWxJJnbnkhc5T",
    verificationKeySha256: "d6cf1310f5de3c90735de976f3fe07f8e22d435043fe68aab80cef822b8f6b09"
  },
  transact_2x1: {
    wasm: "QmUYpWth4Mu9LTziML5sqFpVixkWAYbricd6o5Xid1ksrW",
    wasmSha256: "a1fa16ad0824fe40df716e8bfd0716effad68dcb1ce81f108db596e6a752f15c",
    provingKey: "QmeCef49sMXqzfdExP8QTvRKq53ot2rqtsETHgpDUQ2x9Y",
    provingKeySha256: "3afe537fd4762cb6957f1c8532049879a4f29ed7c54ef893a8299dabf68d9ea5",
    verificationKey: "Qmb7zFqVjfjuSHKUVo4Mm8diJKy8Dk9e4JWkXcuCToVP7h",
    verificationKeySha256: "eac99f1b7cdf1ee7949a6288151278565af02ee14cec10f0f16ed9aa59302781"
  },
  transact_2x2: {
    wasm: "QmZCCa4bMxB4XesiRQ8Nnxz3PHCdqR9wB14NYz1aaoGmGt",
    wasmSha256: "578a1241233edffba81ca58c2fd0af48aa6434bd5a667caf02a5e3393a1b3664",
    provingKey: "QmYCFMhu3quTe6PX18Pq2S8ZAGURRZzGXKDxz4Th38LykM",
    provingKeySha256: "2083cba8cbeba5eb56756331fc01ce1849ebbec7bc64aaeb7a58a7417264f391",
    verificationKey: "QmeDfZrJd6NSmEDHrdwZ5cBu7zeKRAo6XWTd4kDsZC33Nv",
    verificationKeySha256: "71f00aab9752367a94373831c17e8227dd538dfb1bbc3226d5fa0359746a0f32"
  },
  transact_2x3: {
    wasm: "QmcoUX2PMzpjE5DEWhMcnfvAZ9tyJVH7RYMkZC6Sf1cSib",
    wasmSha256: "54b9f706c15eb91ea8b2012c6ebac1eb6b4e1a4ff8ce299d039aaeda57e52ff5",
    provingKey: "QmdUrhriVhDnHdLAUDML4rGsu8TvDaf2Xb8GQzKqK5JLRS",
    provingKeySha256: "b22cc9171ce8c86b00aa95d095c4ed9eb9d5a97df1e2c2d5ee3257b37946b28f",
    verificationKey: "QmYorUejzEgDhugzHjGm92XyKGuvdMPaDyeXnVqgF8yEPk",
    verificationKeySha256: "41fba209a25f2884d7fa998f4657276206cd7ce07cb5cf2ac39a9b690fae4586"
  },
  transact_2x4: {
    wasm: "QmWmTFCKyTNKkZB9FJBUBsysQkpwWzYFpXZrbLu2takMFG",
    wasmSha256: "fe2ae55994b8cca10f27d821ca9551507351cac6960c435e6cca9d643df6a749",
    provingKey: "QmZrPhRd6hVxnVSZDLDzZj8k4NvcmnCZ96RrAr6Nny7G8i",
    provingKeySha256: "b816f6391e06595e714840d66f59a8757541f7eb3160fc92e78275ffad544ccd",
    verificationKey: "Qmbwf2KRB3SoiPXdB8D5omJPfNmy6Bsyy5RhioS63u6Zk9",
    verificationKeySha256: "801a32a20f19315ecc070e56ff0f8c7ea3afecb95ab16efecbfa9e71a86e0301"
  },
  transact_2x5: {
    wasm: "QmQJdT6WVZjGopELtWZKXNSEzSBgNizPjMh9dG4FysN3CJ",
    wasmSha256: "c3e4aab1bc435fd6a4dbbd18c4f26a38efba01412e1f8e675aa2d6ba82fc62ce",
    provingKey: "QmabGqZTmVvGV6entdW1aSBaEbZY2xGr8xr3UqHuLsMB2V",
    provingKeySha256: "259a99de8620a1020680a3eb501b9f2c489cd2a6a0abff0d68967eb76ce937f0",
    verificationKey: "Qmb5Vo4WNYbaPPNgQjue9PB7qvvu56n6ZesHKZTPUnGP8M",
    verificationKeySha256: "593167b2c4eac43b237f6ee9814e7ebe5e02ff91fe9002b3bda84c5e0a0f51e1"
  },
  transact_3x1: {
    wasm: "QmNvWa2CbCwETuCn8nJhGTYuV23X5P6D1HjHKvZsNH6c1c",
    wasmSha256: "eac116e10e378f20d5e21d2bba6cd202e0a74706be3a21582b7681b9d197bc63",
    provingKey: "QmYfmRZdGJN9N9cKNUnGf8a22sQJSXwqNoA1gE2T2gNCSM",
    provingKeySha256: "cb03d64333509767bf1a7cff131e2d790f15afe9dfd74e942398e451d24f754e",
    verificationKey: "QmXP97NKYEbGS7wsfW7RoFoz9tPXhSipAfpqLHai8XBxdF",
    verificationKeySha256: "01d1c8b0bd42e549d3f726a722056e1d3339b992fd52dd1acdf99fe1794fe8c6"
  },
  transact_3x2: {
    wasm: "QmQc3n5zGPHZGq3nCqPd94QChQFam86GcfEj7ojWmH8p1X",
    wasmSha256: "6b195b1419c9ff97e66958d694c0441aa4a9d44afa09bccb43ed1a6a5addcbfa",
    provingKey: "QmcAWBCRPPXWxQvgoSqgCDSJmD7w9sSAXBjmVdTyTheyQS",
    provingKeySha256: "e342328a03523b693462d75e96de5da6ddf8094940007a09ab38ca394540e707",
    verificationKey: "QmWEfP1AgvqnmDcxyXBjtXGxMrkxiv3MHdurwZ5rPY5ccL",
    verificationKeySha256: "068fd751e29d2377b81dab01f0db806162109d5f9a998cbe152140ba8a2a81a0"
  },
  transact_3x3: {
    wasm: "Qmcw59WSBfL3spdia8cyX5QhFJCjW8rPpHPkNQryCSuVhz",
    wasmSha256: "2d4fb8533f62944433ebb58063172ee112580f419291b222037ec7c4e8542552",
    provingKey: "QmSoBcJJ7kKrCgw7NrX8vy7jAQL1nJ3rLzEbwD7CcPx6Tq",
    provingKeySha256: "e1d7ce07915fad1d8d6562ef166a2fce981bdf211827a81f2ba3e029f7b01268",
    verificationKey: "QmXXZjQ6VNTgJXCd3ZqrokVzbtPENkgBGXT7wFiefeUXXH",
    verificationKeySha256: "c221a2f3744780cb1222f5cdbedb753fbf5db07d6409bef87898afb084d8a56c"
  },
  transact_3x4: {
    wasm: "QmboCMo6BrSDWcpAPWnZCW2aj25y4eKRwQbM3h7zf4CZi9",
    wasmSha256: "66e48b0228c1c54ce720b9b2cf8ec0ac0c8ce877fc4806323e58c7b6bfff23fd",
    provingKey: "QmfMMujRmXHG9ikRxSmyzox6nPnMWogZ3FbCCy9tvWzNYF",
    provingKeySha256: "83475261ec0e8125651e3672491d27318cec1db42cadce4cb2db7ab6b907fdc3",
    verificationKey: "Qmai6EEyDKBhkFpdY3LSm4j6i5qZaPDA3jNWzAY1FBYNpW",
    verificationKeySha256: "44be2e4bcd75a58ac3284100230ef6ff847850fa2203141e43b81035539b6e4a"
  },
  transact_3x5: {
    wasm: "QmQZiYCCNEBD7KfHdChDt8ynMEsppi3SiM5ARiZqdca6aM",
    wasmSha256: "6f9dad7ebae38dec783bea9a9bd30059739a9cbce0591a3699d4415f2b723927",
    provingKey: "QmV8AfbDesiyAv3X8Bd5JqE4Z6k5DJhCpHo5cL8eXHgdmV",
    provingKeySha256: "f1816f47842fa384592241e962a46f3938ff8fb931c42b6c5a1021d4ff1481ab",
    verificationKey: "QmPKBJtvSkhBUmYAN8dfQsLniQ9uuPe59JA5MzjwVJiT4D",
    verificationKeySha256: "cfa1576df1f77684f518577db62413be57dd03b3eb37bef2f92a7ded77e5daa2"
  },
  transact_4x1: {
    wasm: "QmPUqbuZfj23dDNH8PEF5kT3Fkr4yrzEhF7vZf6Jt5ryj3",
    wasmSha256: "750789200ed6a56222cf99c80af9ddccaa76081745375a008b0daa7f93345ac1",
    provingKey: "QmZnShNsfCRZU6eUT1hUX7NGm5u7zdcsvaM74BDH1pFb8M",
    provingKeySha256: "6c9a5eaea3f44de8a16de1436839721c3c1a3f92c5746719a6e1d0bf27b7fed8",
    verificationKey: "QmTZVU8RbEXdaEWDQZedCGUFSY6fPCmfgX5d7bunWFsi4B",
    verificationKeySha256: "123bd5234fe613b531e4c2a394f7c88f609139ed029817dec51b3dfef6cc1e0b"
  },
  transact_4x2: {
    wasm: "Qme6URSD5ndGEN7ApHyPzqAk9sh2Xn1DLq67aarVjmTACN",
    wasmSha256: "04aa1d270a361fbc7dc97d67204ec661599a70b9306739ae4b242a2b7e1cf086",
    provingKey: "QmbWh2k1EWzVG4x5gF23BgHJeuH1PG9aE5eZgCAw4FY6ka",
    provingKeySha256: "211675e1dd535fd03e4ae923a13b186c28c2ba60fb1a1b502203979fc863e1cd",
    verificationKey: "QmSfAAH6sbm6dyzEDYBwD7KtAZPRwZQu2it5Sx8er4MMdu",
    verificationKeySha256: "4207b3a6f096525413ddfce137fa0dfc1779af89ddd881fa9d474aea7608345b"
  },
  transact_4x3: {
    wasm: "QmP3QzYZL1sWeZdPz8xSkSTvEhBF9mNZL1qs5jAXM3pjD4",
    wasmSha256: "34e52ec95243118e558985eb6e671f0c03cac2feac517125f7a12eb3c85f5b37",
    provingKey: "QmS35LsYWxYKYdjpU6XeWTddMJ9CJ4cqRm4HizXg13NuDu",
    provingKeySha256: "a9427d68a67b55a9d81c071fea3ffc52bafe4d2eadda0250c20708ab9db405d2",
    verificationKey: "QmZR1m7X2Fctov9WP4du3qT7zVw8NSnjT9i2gF67pjs8pL",
    verificationKeySha256: "fb28caff6c39efbad62e97826314e5653a204661767a722a4f27c7e99e42c014"
  },
  transact_4x4: {
    wasm: "QmSQzARopjufLCiJJm7UwoQesBykfAPp3hgggoNexvT9Xj",
    wasmSha256: "9d300515c9d1eb894ba14de0d336602c5abfcf8dc3aba058fb80e94be63e8278",
    provingKey: "QmXwKSLhhWSXb6VrSth5UmUeU6oqQzVJ7gyz1BQemCT5X6",
    provingKeySha256: "3a8cdb10ede535c64303b198e2db9a4c8c9c5a49bb340c487a220dd64ee47c95",
    verificationKey: "QmYcQ1XH72Fyw3cMKnmPwGFG2XjpGa6VCHrvYZ1WqEEsaV",
    verificationKeySha256: "aafac3ff67eedcc985193ad7521a0ab3b7f414a4d44784d6e18ae5043a6baf8a"
  },
  transact_4x5: {
    wasm: "QmdvSCBYp8KmQn1fXoXVCoSNnRK48YW3tPugwbu4cmqtst",
    wasmSha256: "6b0fa46c5281c542cdd03967a61e35be33b5b26368d1e0c0758c8e760a4f336d",
    provingKey: "QmZD8eJfD7b8V6GcJWmefN5yth2GVRnApqZaAHBmNPkS84",
    provingKeySha256: "239041de4d4d28356afd61cffbd2b2e8909c7e843b923aed8d79c7364bda5345",
    verificationKey: "QmebjYE62JuhYEfN4WEEcam7ekAgSDxZtcLbSs7DFhSZFP",
    verificationKeySha256: "39fe66bc2f4b593edab1d48adca7631fcda12649616c4d3eea416791f679a4a9"
  },
  transact_5x1: {
    wasm: "QmSLhAjbPvZnmsKw6rdFKLkxSRRybQ7qC9ad4tJc71sCZD",
    wasmSha256: "97bcc3a093377fb05284c1fa4f4bf767cd31ff65b37a9939e3bf11490c2f3ea5",
    provingKey: "QmPoKAtWh7y3krE8J2xW1yNyzM37qnbiJdTa6Bxuc4PgJg",
    provingKeySha256: "895add3547d0d33eaae16287148a1596fc9ca6d61a7a5cdfc3461c1633e8736f",
    verificationKey: "QmZxQxY5aFD1uDyNqM363r12TCcW11JL3QFrPZk1DwsEkS",
    verificationKeySha256: "b798641ce2b9c702ce11449f051d8f936e328812695504fda4929f164a765d1d"
  },
  transact_5x2: {
    wasm: "QmafBCp4q6JBi32nf3mh9vRQweawDUinsnbE22LucwNdpX",
    wasmSha256: "0f17ff4ef508e5270445d8e31ba02a62e2f3a2641315de1fa3fc867d0204d3f3",
    provingKey: "QmXUNAF9ygw73jzXWt8EXnx1PgbYNK72axGw74eqb4Qbe5",
    provingKeySha256: "e2f5f69e7365e63329fc840974b4a6b0c13553b9829dc4c95f45fd71fbc86baa",
    verificationKey: "QmZ69Z1NPyic5CFMHNqLrRhWrk2MYwpdUY1pH9iQqHDnzc",
    verificationKeySha256: "3c5e01915d911b871f6f0842282f104a0fded5c3bf62f7f847ba1dfda8e510e9"
  },
  transact_5x3: {
    wasm: "Qmef2WUpyDhR5D7zKfuL1E5B74j6aULwy8LMjPoTqG7T8s",
    wasmSha256: "d81f31dbdf4fc280b0ef623aa59f7f9de654d5c823ddbf42a2887a48e867edfe",
    provingKey: "QmbN5PFBpVYxDpep1Ufx3daj4spMobrK2tgMMj7LA4faRg",
    provingKeySha256: "c9b2d185fea95ad798a6f8be531d7d4454aa5c4a6285a8c5ec1d9d4709487020",
    verificationKey: "QmfHaArVz3xVhsfP95cAkqbNJWTSUaGGf7c5NAPitWzGt5",
    verificationKeySha256: "18737c2c6862859010489e7f4801ed66d6987dd07e70131036136226d26d1f7e"
  },
  transact_5x4: {
    wasm: "QmVCaAbfa2X3kKwSdspdWsbxaymk9KGnR3CqD7M3sP5ysm",
    wasmSha256: "919b0f67f716b3ea8ad0ea193d99a780a9d0fea1f4061eab9a2a19002970ea73",
    provingKey: "QmYxpCDaTUezGY5biv3uzzm9ZY2muTtY67FfepX1hA7KwL",
    provingKeySha256: "3f974b64a084bfa5bcf2b1f700e643ea6b7bc37e35f30e588ef6b80e21d0ef5b",
    verificationKey: "QmaM7Unbaa3uV1E4nu8HB7fQG4We82CMUduj99NEXQzZ6i",
    verificationKeySha256: "d042860c5b0f6125370cdc308ea8216ce8b29879b0f6951248704c1b4b9ee795"
  },
  transact_5x5: {
    wasm: "QmT75hGWy2nHwzKytai279ZjAATiry6azbh2zra8dH7rva",
    wasmSha256: "b6c7632afb0624f09f1bd1c0a75e345a105a00e48ad4b545c03085292e37a188",
    provingKey: "QmeEnULbicqrkjPXX4ZjmNNGUKK7XyCRz2kfviGxXrRpvH",
    provingKeySha256: "7c70692fc7e41e7dec43159d18ca8aef73891f945e09019e4ebe5d7ea0673ed5",
    verificationKey: "QmdKsKq2BjxebvqxhdCQpCRuUhArRU48rmyQYWBs7bGR1N",
    verificationKeySha256: "8483810134671559f8ca3f35bb0da19e51feb6bc4efa573b44099789c07e33d9"
  }
};

// src/constant/WitnessPreparationService.ts
var AUTH_TYPE_DIRECT_KEY = "0x0";
var METADATA_STANDARD = "0x0";
var COMMITMENT_LEAF_TAG = "0x086205d9d9e32ce53fc309585685ddb629e878ddd2dd04f575089c3a421342d9";
var KEYSTORE_MAX_DEPTH = 18;
var STATE_MAX_DEPTH = 22;
var ASSOCIATION_SET_MAX_DEPTH = 18;

// src/constant/NoteManager.ts
var VALID_STATUS_TRANSITIONS = {
  ["INACTIVE" /* INACTIVE */]: /* @__PURE__ */ new Set([
    "INACTIVE" /* INACTIVE */,
    "PENDING" /* PENDING */,
    "EXIT_PENDING" /* EXIT_PENDING */,
    "EXITED" /* EXITED */
  ]),
  ["PENDING" /* PENDING */]: /* @__PURE__ */ new Set([
    "PENDING" /* PENDING */,
    "ACTIVE" /* ACTIVE */,
    "EXIT_PENDING" /* EXIT_PENDING */,
    "EXITED" /* EXITED */,
    "REJECTED" /* REJECTED */
  ]),
  ["ACTIVE" /* ACTIVE */]: /* @__PURE__ */ new Set([
    "ACTIVE" /* ACTIVE */,
    "SPENT" /* SPENT */,
    "EXIT_PENDING" /* EXIT_PENDING */,
    "EXITED" /* EXITED */,
    "REJECTED" /* REJECTED */
  ]),
  ["SPENT" /* SPENT */]: /* @__PURE__ */ new Set(["SPENT" /* SPENT */]),
  /**
   * The only exit state with a way back, and it needs every one of these edges.
   *
   * `EXITED` is the settled outcome, written once the chain's own ragequit event
   * for this note is final. `ACTIVE` is the reorg path: a mined exit that the
   * canonical chain drops leaves a note the user still owns, and without this
   * edge it would be stranded in a state nothing can spend — the very shape of
   * failure this state exists to avoid. `SPENT` covers the case where the exit
   * was dropped and the note was then consumed by an ordinary transact instead.
   */
  ["EXIT_PENDING" /* EXIT_PENDING */]: /* @__PURE__ */ new Set([
    "EXIT_PENDING" /* EXIT_PENDING */,
    "EXITED" /* EXITED */,
    "ACTIVE" /* ACTIVE */,
    "SPENT" /* SPENT */
  ]),
  ["EXITED" /* EXITED */]: /* @__PURE__ */ new Set(["EXITED" /* EXITED */]),
  ["REJECTED" /* REJECTED */]: /* @__PURE__ */ new Set([
    "REJECTED" /* REJECTED */,
    "ACTIVE" /* ACTIVE */,
    "SPENT" /* SPENT */,
    "EXIT_PENDING" /* EXIT_PENDING */,
    "EXITED" /* EXITED */
  ])
};

// src/constant/NoteDiscoveryService.ts
var CATCH_ALL_TAG = `0x${"00".repeat(32)}`;

// src/constant/NoteComputationService.ts
var NOTE_PAYLOAD_VERSION = 2;
var NOTE_PAYLOAD_VERSION_HEX = "0x02";
var KIND_FULL = 1;
var KIND_FULL_HEX = "0x01";
var KIND_BLIND = 2;
var KIND_BLIND_HEX = "0x02";

// src/constant/PaymentRequest.ts
var DEFAULT_REQUEST_EXPIRY_MS = 7 * 24 * 60 * 60 * 1e3;
var SCAN_EXPIRY_GRACE_MS = 24 * 60 * 60 * 1e3;

// src/constant/PoolSession.ts
var NATIVE_ASSET_ADDRESS = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
var EMPTY_NOTE_DATA = {
  hint: "0x" + "00".repeat(32),
  data: "0x"
};

// src/constant/PoolSessionKeystore.ts
var DEFAULT_REVOCABLE_KEY_GAP_LIMIT = 20;
var KEYSTORE_EIP712_DOMAIN_NAME = "PrivacyPoolsKeystore";
var KEYSTORE_EIP712_DOMAIN_VERSION = "1";
var SET_AUTH_POLICY_TYPES = {
  SetAuthPolicy: [
    { name: "account", type: "address" },
    { name: "authDigest", type: "uint256" },
    { name: "nullifyingKeyHash", type: "uint256" },
    { name: "deadline", type: "uint256" }
  ]
};
var SET_AUTH_POLICY_PRIMARY_TYPE = "SetAuthPolicy";
var KEYSTORE_WRITE_ABI = [
  {
    type: "function",
    name: "setAuthPolicy",
    inputs: [
      { name: "_authDigest", type: "uint256" },
      { name: "_nullifyingKeyHash", type: "uint256" }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "updateAuthPolicy",
    inputs: [
      { name: "_oldAuthDigest", type: "uint256" },
      { name: "_updatedAuthDigest", type: "uint256" },
      { name: "_siblingNodes", type: "uint256[]" }
    ],
    outputs: [],
    stateMutability: "nonpayable"
  },
  {
    type: "function",
    name: "setViewingKey",
    inputs: [{ name: "_viewingKey", type: "bytes32" }],
    outputs: [],
    stateMutability: "nonpayable"
  }
];

// src/constant/StorageAdapter.ts
var STORAGE_KEYS = {
  /** Key for persisting the full NoteManager state (notes + syncCursor). */
  NOTE_MANAGER_STATE: "note-manager-state",
  /** Key for persisting the full PaymentRequestService state (open + fulfilled requests). */
  PAYMENT_REQUEST_STATE: "payment-request-state"
};
var SAFE_STORAGE_FILENAME_PATTERN = /^(?!\.+$)[A-Za-z0-9._-]+$/;

// src/constant/EncryptedStorage.ts
var ENCRYPTED_STORAGE_VERSION = 1;
var ENCRYPTED_STORAGE_HEADER_KEY = "__ppv2_encrypted_storage__:v1:header";
var ENCRYPTED_STORAGE_HEADER_MARKER = "ppv2-enc-header";
var ENCRYPTED_STORAGE_RECORD_MARKER = "ppv2-enc";
var DEFAULT_AT_REST_SCRYPT_PARAMS = {
  N: 1 << 17,
  r: 8,
  p: 1,
  dkLen: KEY_BYTES
};
var AT_REST_SALT_BYTES = 16;

// src/constant/common.ts
var EMPTY_ADDRESS = "0x0000000000000000000000000000000000000000";
var EMPTY_BYTES32 = "0x0000000000000000000000000000000000000000000000000000000000000000";
var SDK_FEATURES = Object.freeze({
  /**
   * `prepareRageQuit` accepts `allowUnconfirmedExit`, letting a caller retry an
   * exit for a note whose `EXITED` status it could not corroborate on chain.
   * Without it, such a note cannot be exited at all and surfacing it in a UI
   * produces an action that always throws.
   */
  allowUnconfirmedExit: true,
  /**
   * Note status can be `EXIT_PENDING`: a ragequit that is mined but not settled.
   *
   * A consumer that writes this status against an older build gets
   * `InvalidStatusTransitionError`, because the transition table there has no
   * such state — so the write FAILS LOUDLY on a path where the exit already
   * succeeded on chain. Check this flag before writing it.
   */
  provisionalExitStatus: true
});
var CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM = 500n;

// src/constant/IPFSContent.ts
var MULTIHASH_SHA2_256_CODE = 18;
var CID_CODEC_RAW = 85;
var CID_CODEC_DAG_PB = 112;
var SHA256_OF_EMPTY_INPUT = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

// src/constant/ASPClient.ts
var ASP_ROOT_CACHE_TTL_MS = 3e4;

// src/constant/YieldFeeds.ts
var YIELD_FEED_PAGE_SIZE = 1e3;
var YIELD_FEED_MAX_PAGES = 25;
var MIN_PLAUSIBLE_NOTE_TIMESTAMP = 1e9;

// src/constant/Yield.ts
var YIELD_BPS_DENOMINATOR = 10000n;
var WITHDRAW_SLIPPAGE_BPS = 100n;
var YIELD_PPM_DENOMINATOR = 1000000n;
var DEPOSIT_RATE_HEADROOM_PPM = 1n;

// src/constant/Points.ts
var POINTS_DECIMALS = 18;
var POINTS_COHORT_EDGE_SENTINEL = 1n << 47n;
var MIN_PLAUSIBLE_POINTS_TIMESTAMP = 1000000000n;
var POINTS_FEED_MAX_PAGES = 100;
var POINTS_NULLIFIER_LEAF_TAG = 1480564842420020354887207755615370381236762558448265256256653429412951563031n;
var POINTS_MAX_TOKEN_ID = 1n << 160n;

// src/schemas/CryptoService.ts
var SecretSchema = HexSchema.superRefine((val, ctx) => {
  if (val.length !== 66) {
    ctx.addIssue({
      code: "custom",
      message: `Secret must be 32 bytes (66 hex chars including 0x), got ${val.length}`
    });
  }
});
var CiphertextSchema = HexSchema.superRefine((val, ctx) => {
  const hex = val.slice(2);
  const bytes = utils_js.hexToBytes(hex);
  if (bytes.length < NONCE_BYTES + GENERATED_TAG_BYTES) {
    ctx.addIssue({
      code: "custom",
      message: "too short (missing nonce or tag)"
    });
  }
});
var ViewingPrivateKeySchema = HexSchema.transform((val) => {
  const hex = val.slice(2);
  return utils_js.hexToBytes(hex);
}).superRefine((bytes, ctx) => {
  if (bytes.length !== 32) {
    ctx.addIssue({
      code: "custom",
      message: `must be 32 bytes, got ${bytes.length}`
    });
  }
});
var PublicKeySchema = HexSchema.transform((val) => {
  const hex = val.slice(2);
  return utils_js.hexToBytes(hex);
}).superRefine((bytes, ctx) => {
  if (bytes.length !== 32) {
    ctx.addIssue({
      code: "custom",
      message: `must be 32 bytes, got ${bytes.length}`
    });
    return;
  }
  if (bytes.every((byte) => byte === 0)) {
    ctx.addIssue({
      code: "custom",
      message: "X25519 public key must not be the all-zero point"
    });
  }
});
var StellarPublicKeySchema = HexSchema.transform((val) => {
  const hex = val.slice(2);
  return utils_js.hexToBytes(hex);
}).superRefine((bytes, ctx) => {
  if (bytes.length !== 32) {
    ctx.addIssue({
      code: "custom",
      message: `must be 32 bytes, got ${bytes.length}`
    });
    return;
  }
  if (bytes.every((byte) => byte === 0)) {
    ctx.addIssue({
      code: "custom",
      message: "X25519 public key must not be the all-zero point"
    });
  }
});
var OwnerAddressFieldSchema = HexSchema.refine(
  (val) => val.length === 42 || val.length === 66,
  { message: "Must be a 20-byte address or a 32-byte field element" }
);
var HashInputSchema = z6.z.array(HexSchema).min(1, "At least one input is required");
var MAX_LEAVES = 2 ** STATE_MAX_DEPTH;
var LeavesSchema = z6.z.array(HexSchema).min(1, "At least one leaf is required").max(MAX_LEAVES, `At most ${MAX_LEAVES} leaves are allowed`);
var MerkleProofSchema = z6.z.object(
  {
    leaf: HexSchema,
    root: HexSchema,
    siblings: z6.z.array(HexSchema).max(STATE_MAX_DEPTH, `A proof has at most ${STATE_MAX_DEPTH} siblings`),
    index: z6.z.number().gte(0)
  },
  "Must be a valid Merkle proof"
);
function makeBaseNoteSchema(addressSchema) {
  return z6.z.object({
    noteAddressHash: NoteAddressHashSchema,
    commitment: HexSchema,
    value: HexSchema,
    tokenId: addressSchema,
    label: HexSchema,
    status: z6.z.enum(NoteStatus)
  });
}
function makePendingNoteSchema(addressSchema) {
  return makeBaseNoteSchema(addressSchema).extend({
    ownerAddress: addressSchema,
    noteSecret: HexSchema,
    isOwned: z6.z.boolean(),
    depositSecret: HexSchema.optional()
  });
}
function makeNoteSchema(addressSchema) {
  return makePendingNoteSchema(addressSchema).extend({
    createdAtBlock: HexSchema,
    spentAtBlock: HexSchema.nullable(),
    txHash: HexSchema
  });
}
makeBaseNoteSchema(AddressSchema);
var PendingNoteSchema = makePendingNoteSchema(AddressSchema);
var NoteSchema = makeNoteSchema(AddressSchema);
function makeNoteManagerStateSchema(addressSchema) {
  return z6__default.default.object({
    notes: z6__default.default.array(makeNoteSchema(addressSchema)),
    syncCursor: HexSchema
  });
}
z6__default.default.object({
  notes: z6__default.default.array(NoteSchema),
  syncCursor: HexSchema
});
var TransactDimensionsSchema = z6.z.object({
  nInputs: z6.z.number().int().min(MIN_INPUTS).max(MAX_INPUTS),
  mOutputs: z6.z.number().int().min(MIN_OUTPUTS).max(MAX_OUTPUTS)
});
var CircuitInputsSchema = z6.z.record(z6.z.string(), z6.z.unknown()).refine((obj) => Object.keys(obj).length > 0, "Witness must not be empty");
var NumericStringSchema = z6.z.string().regex(/^[0-9]+$/, "Must be a valid numeric string");
var Groth16ProofSchema = z6.z.object({
  pi_a: z6.z.array(NumericStringSchema),
  pi_b: z6.z.array(z6.z.array(NumericStringSchema)),
  pi_c: z6.z.array(NumericStringSchema),
  protocol: z6.z.string(),
  curve: z6.z.string()
});
var Groth16PublicSignalsSchema = z6.z.array(NumericStringSchema);
var ProofSchema = z6.z.object({
  pi_a: z6.z.array(HexSchema),
  pi_b: z6.z.array(z6.z.array(HexSchema)),
  pi_c: z6.z.array(HexSchema),
  protocol: z6.z.string(),
  curve: z6.z.string()
});
var ProofResultSchema = z6.z.object({
  proof: ProofSchema,
  publicSignals: z6.z.array(HexSchema)
});
z6.z.object({
  noteAddressHash: NoteAddressHashSchema,
  value: HexSchema,
  label: HexSchema
});
var BuildDepositWitnessInputsSchema = z6.z.object({
  noteAddressHash: NoteAddressHashSchema,
  tokenId: HexSchema,
  value: HexSchema,
  context: HexSchema,
  depositSecret: DepositSecretSchema
});
function makeBuildTransactWitnessInputsSchema(addressSchema) {
  return z6.z.object({
    inputNotes: z6.z.array(makeNoteSchema(addressSchema)).min(1, "At least one input note is required"),
    changeNotes: z6.z.array(makePendingNoteSchema(addressSchema)).min(1, "At least one change note is required"),
    recipientNotes: z6.z.array(makePendingNoteSchema(addressSchema)).optional(),
    ownerAddress: HexSchema,
    privateNullifyingKey: HexSchema,
    privateRevocableKey: HexSchema,
    tokenId: HexSchema,
    amountOut: HexSchema,
    tokenIdOut: HexSchema,
    context: HexSchema,
    stateLeaves: z6.z.array(HexSchema).min(1, "At least one state leaf is required"),
    keystoreLeaves: z6.z.array(HexSchema),
    aspLeaves: z6.z.array(HexSchema).min(1, "At least one ASP leaf is required"),
    pendingKeystoreRegistration: z6.z.boolean().optional()
  }).refine(({ amountOut, tokenIdOut }) => BigInt(amountOut) !== 0n || BigInt(tokenIdOut) === 0n, {
    message: "tokenIdOut must be zero address when amountOut is zero (internal transfer)",
    path: ["tokenIdOut"]
  }).refine(
    ({ keystoreLeaves, pendingKeystoreRegistration }) => keystoreLeaves.length >= 1 || pendingKeystoreRegistration === true,
    {
      message: "At least one keystore leaf is required",
      path: ["keystoreLeaves"]
    }
  );
}
var BuildTransactWitnessInputsSchema = makeBuildTransactWitnessInputsSchema(AddressSchema);
function makeBuildRagequitWitnessInputsSchema(addressSchema) {
  return z6.z.object({
    note: makeNoteSchema(addressSchema),
    ownerAddress: HexSchema,
    privateNullifyingKey: HexSchema,
    privateRevocableKey: HexSchema,
    tokenId: HexSchema,
    label: HexSchema,
    keystoreLeaves: z6.z.array(HexSchema).min(1, "At least one keystore leaf is required")
  });
}
makeBuildRagequitWitnessInputsSchema(AddressSchema);
var KeystoreManagerConfigSchema = z6.z.object({
  privateNullifyingKey: SecretSchema,
  privateRevocableKey: SecretSchema,
  viewingPrivateKey: SecretSchema,
  viewingPublicKey: HexSchema,
  revocableKeyIndex: HexSchema,
  curve: z6.z.enum(["x25519", "secp256k1"]).optional()
});
var TxHashSchema = z6.z.string().regex(
  /^0x[0-9a-fA-F]{64}$/,
  "Must be a valid 32-byte hex-encoded transaction hash with 0x prefix"
).transform((value) => value);
var MAX_KEYSTORE_LEAF_INDEX = 2 ** KEYSTORE_MAX_DEPTH;
var MAX_STATE_LEAF_INDEX = 2 ** STATE_MAX_DEPTH;
var ContractInteractorConfigSchema = z6.z.object({
  contractAddress: AddressSchema
});
function makeAllowanceArgsSchema(addressSchema) {
  return z6.z.object({
    token: addressSchema,
    owner: addressSchema,
    spender: addressSchema
  });
}
var AllowanceArgsSchema = makeAllowanceArgsSchema(AddressSchema);
var AssetConfigSchema = z6.z.object({
  enabled: BooleanSchema,
  minAmount: BigIntSchema,
  vettingFeeBPS: BigIntSchema,
  maxRelayFee: BigIntSchema
});
var KeystoreEventLogArgsSchema = z6.z.object({
  _leafIndex: z6.z.bigint().nonnegative("Leaf index must be non-negative").refine((v) => v < BigInt(MAX_KEYSTORE_LEAF_INDEX), {
    message: `Leaf index exceeds keystore tree capacity (${MAX_KEYSTORE_LEAF_INDEX})`
  }).transform((v) => Number(v)),
  _newLeaf: z6.z.bigint().nonnegative("Leaf value must be non-negative")
});
var KeystoreAuthEventLogArgsSchema = z6.z.object({
  _account: AddressSchema,
  _authDigest: z6.z.bigint().nonnegative("authDigest must be non-negative")
});
var LeavesInsertedEventArgsSchema = z6.z.object({
  _newLeaves: z6.z.array(z6.z.bigint().nonnegative("Leaf value must be non-negative")),
  _startIndex: z6.z.bigint().nonnegative("Start index must be non-negative").refine((v) => v < BigInt(MAX_STATE_LEAF_INDEX), {
    message: `Start index exceeds state tree capacity (${MAX_STATE_LEAF_INDEX})`
  }).transform((v) => Number(v))
});
var NoteDataSchema = z6.z.object({
  hint: HexSchema,
  data: HexSchema
});
var RagequitEventArgsSchema = z6.z.object({
  ragequitter: AddressSchema,
  asset: AddressSchema,
  commitment: z6.z.bigint().nonnegative("Commitment must be non-negative"),
  nullifierHash: z6.z.bigint().nonnegative("Nullifier hash must be non-negative"),
  label: z6.z.bigint().nonnegative("Label must be non-negative")
});
var DepositedEventArgsSchema = z6.z.object({
  outputCommitment: z6.z.bigint().nonnegative("Output commitment must be non-negative"),
  asset: AddressSchema,
  depositedValue: z6.z.bigint().nonnegative("Deposited value must be non-negative"),
  caller: AddressSchema
});
var TransactedEventArgsSchema = z6.z.object({
  outputCommitments: z6.z.array(z6.z.bigint().nonnegative("Output commitment must be non-negative")),
  nullifierHashes: z6.z.array(z6.z.bigint().nonnegative("Nullifier hash must be non-negative")),
  asset: AddressSchema,
  withdrawnValue: z6.z.bigint().nonnegative("Withdrawn value must be non-negative"),
  caller: AddressSchema
});
var BlindNoteRlpSchema = z6.z.array(z6.z.string()).refine((items) => items.length === 6, {
  message: "blind kind expects 4 fields"
}).refine((items) => items[0] === NOTE_PAYLOAD_VERSION_HEX, {
  message: `expected NotePayload version ${NOTE_PAYLOAD_VERSION}`
}).refine((items) => items[1] === KIND_BLIND_HEX, {
  message: `expected kind ${KIND_BLIND} (blind)`
}).transform(
  (items) => ({
    noteAddressHash: items[2],
    value: items[3],
    tokenId: items[4],
    label: items[5]
  })
);
function makePoolSessionDepositSchemas(addressSchema) {
  const poolSessionDepositConfigSchema = z6.z.object({
    ownerAddress: addressSchema
  });
  const depositParamsSchema = z6.z.object({
    tokenId: addressSchema,
    value: HexSchema
  });
  const depositForDiscoveryDataSchema = z6.z.union([
    z6.z.object({
      evmAddress: addressSchema,
      noteSecret: HexSchema.optional(),
      allowOutOfBandFallback: z6.z.boolean().optional(),
      publicViewingKey: z6.z.never().optional(),
      noteAddressHash: z6.z.never().optional()
    }),
    z6.z.object({
      publicViewingKey: HexSchema,
      noteAddressHash: NoteAddressHashSchema,
      noteSecret: HexSchema,
      evmAddress: z6.z.never().optional()
    })
  ]);
  const noteDataPayloadSchema = z6.z.object({ hint: HexSchema, data: HexSchema });
  const noteDataSchema = z6.z.union([
    noteDataPayloadSchema,
    z6.z.custom(
      (value) => typeof value === "function" && Object.prototype.toString.call(value) !== "[object AsyncFunction]",
      {
        message: "noteData must be { hint, data } or a synchronous builder function. Async builders are not supported"
      }
    )
  ]);
  const depositForRecipientSchema = z6.z.object({
    discoveryData: z6.z.never().optional(),
    noteAddressHash: NoteAddressHashSchema,
    noteData: noteDataSchema.optional(),
    depositSecret: HexSchema.optional()
  }).or(
    z6.z.object({
      noteAddressHash: z6.z.never().optional(),
      discoveryData: depositForDiscoveryDataSchema,
      noteData: z6.z.never().optional(),
      depositSecret: z6.z.never().optional()
    })
  );
  const depositForParamsSchema = depositParamsSchema.and(depositForRecipientSchema);
  return {
    poolSessionDepositConfigSchema,
    depositParamsSchema,
    depositForDiscoveryDataSchema,
    depositForRecipientSchema,
    depositForParamsSchema,
    noteDataPayloadSchema
  };
}
var evmPoolSessionDepositSchemas = makePoolSessionDepositSchemas(AddressSchema);
evmPoolSessionDepositSchemas.poolSessionDepositConfigSchema;
evmPoolSessionDepositSchemas.depositParamsSchema;
evmPoolSessionDepositSchemas.depositForRecipientSchema;
evmPoolSessionDepositSchemas.depositForParamsSchema;
function makeSwapAndDepositParamsSchema(addressSchema) {
  const { depositForRecipientSchema } = makePoolSessionDepositSchemas(addressSchema);
  return z6.z.object({
    fromChainId: z6.z.number().int().positive(),
    inputToken: addressSchema,
    depositToken: addressSchema,
    depositAmount: HexSchema,
    fallbackAddress: addressSchema.optional(),
    recipient: depositForRecipientSchema.optional()
  });
}
makeSwapAndDepositParamsSchema(AddressSchema);
var ASPClientConfigSchema = z6.z.object({
  providers: z6.z.array(z6.z.any()).min(1, "At least one provider is required")
});
var ASPPublicKeyResponseSchema = z6.z.object({
  publicKey: PublicKeySchema
});
var ASPCipherTextPayloadSchema = z6.z.object({
  noteAddressHash: NoteAddressHashSchema,
  tokenId: AddressSchema,
  value: HexSchema,
  depositSecret: DepositSecretSchema,
  metadata: HexSchema
});
var IPFSLeavesPayloadSchema = z6.z.object({
  leaves: z6.z.array(DecimalRepresentationToHexSchema)
});
var HttpASPDataProviderConfigSchema = z6.z.object({
  aspUrl: z6.z.url("Must be a valid URL").refine((url) => url.startsWith("http://") || url.startsWith("https://"), {
    message: "URL must use http or https protocol"
  }),
  chainId: z6.z.number().int().positive("Chain ID must be a positive integer"),
  entrypointAddress: z6.z.string().min(1, "entrypointAddress must not be empty")
});
var LabelStatusSchema = z6.z.object({
  status: z6.z.enum(["pending", "approved", "rejected", "poi_required", "unknown"]),
  timestamp: z6.z.number().int().nonnegative().optional()
});
function tolerantField(schema) {
  return schema.nullable().catch(null);
}
var SnapshotDepositSchema = z6.z.object({
  txHash: HexSchema,
  logIndex: z6.z.number().int().nonnegative(),
  depositAddress: AddressSchema,
  outputCommitment: DecimalRepresentationToHexSchema,
  depositedValue: DecimalRepresentationToHexSchema,
  fee: DecimalRepresentationToHexSchema,
  blockNumber: DecimalRepresentationToHexSchema,
  blockTimestamp: z6.z.string(),
  asset: AddressSchema
});
var SnapshotTransactSchema = z6.z.object({
  txHash: HexSchema,
  logIndex: z6.z.number().int().nonnegative(),
  outputCommitments: z6.z.array(DecimalRepresentationToHexSchema),
  nullifierHashes: z6.z.array(DecimalRepresentationToHexSchema),
  caller: AddressSchema,
  withdrawnValue: DecimalRepresentationToHexSchema,
  encryptedPayload: HexSchema.nullable(),
  blockNumber: DecimalRepresentationToHexSchema,
  blockTimestamp: z6.z.string(),
  asset: AddressSchema
});
var SnapshotRagequitSchema = z6.z.object({
  txHash: HexSchema,
  logIndex: z6.z.number().int().nonnegative(),
  ragequitter: AddressSchema,
  withdrawnValue: DecimalRepresentationToHexSchema,
  commitment: DecimalRepresentationToHexSchema,
  nullifierHash: DecimalRepresentationToHexSchema,
  label: DecimalRepresentationToHexSchema,
  blockNumber: DecimalRepresentationToHexSchema,
  blockTimestamp: z6.z.string(),
  asset: AddressSchema
});
var TolerantSnapshotDepositSchema = SnapshotDepositSchema.extend({
  txHash: tolerantField(HexSchema),
  logIndex: tolerantField(z6.z.number().int().nonnegative()),
  depositAddress: tolerantField(AddressSchema),
  depositedValue: tolerantField(DecimalRepresentationToHexSchema),
  fee: tolerantField(DecimalRepresentationToHexSchema),
  blockNumber: tolerantField(DecimalRepresentationToHexSchema),
  blockTimestamp: tolerantField(z6.z.string()),
  asset: tolerantField(AddressSchema)
});
var TolerantSnapshotTransactSchema = SnapshotTransactSchema.extend({
  txHash: tolerantField(HexSchema),
  logIndex: tolerantField(z6.z.number().int().nonnegative()),
  caller: tolerantField(AddressSchema),
  withdrawnValue: tolerantField(DecimalRepresentationToHexSchema),
  encryptedPayload: tolerantField(HexSchema),
  blockNumber: tolerantField(DecimalRepresentationToHexSchema),
  blockTimestamp: tolerantField(z6.z.string()),
  asset: tolerantField(AddressSchema)
});
var TolerantSnapshotRagequitSchema = SnapshotRagequitSchema.extend({
  txHash: tolerantField(HexSchema),
  logIndex: tolerantField(z6.z.number().int().nonnegative()),
  ragequitter: tolerantField(AddressSchema),
  withdrawnValue: tolerantField(DecimalRepresentationToHexSchema),
  nullifierHash: tolerantField(DecimalRepresentationToHexSchema),
  label: tolerantField(DecimalRepresentationToHexSchema),
  // NOT tolerant, unlike its siblings. `blockNumber` became load-bearing when
  // ragequit rows stopped being applied on trust: corroboration reads the chain
  // AT this block, so a row without one can never be confirmed. Degrading it to
  // null would keep the row, credit the ASP with full coverage, and leave a
  // genuine exit permanently uncorroborable and silently so. Dropping the row
  // instead narrows coverage, which is what makes the chain rescan that range.
  blockNumber: DecimalRepresentationToHexSchema,
  blockTimestamp: tolerantField(z6.z.string()),
  asset: tolerantField(AddressSchema)
});
var SnapshotLeafSchema = z6.z.object({
  leaf: DecimalRepresentationToHexSchema,
  leafIndex: DecimalRepresentationToHexSchema,
  root: DecimalRepresentationToHexSchema,
  blockNumber: DecimalRepresentationToHexSchema,
  blockTimestamp: z6.z.string(),
  eventType: z6.z.string()
});
var TolerantSnapshotLeafSchema = SnapshotLeafSchema.extend({
  leaf: tolerantField(DecimalRepresentationToHexSchema),
  leafIndex: tolerantField(DecimalRepresentationToHexSchema),
  root: tolerantField(DecimalRepresentationToHexSchema),
  blockNumber: tolerantField(DecimalRepresentationToHexSchema),
  blockTimestamp: tolerantField(z6.z.string()),
  eventType: tolerantField(z6.z.string())
});
var EventSnapshotEnvelopeSchema = z6.z.object({
  chainId: DecimalRepresentationToHexSchema,
  snapshotBlockNumber: DecimalRepresentationToHexSchema,
  generatedAt: z6.z.string(),
  deposits: z6.z.array(z6.z.unknown()),
  transacts: z6.z.array(z6.z.unknown()),
  ragequits: z6.z.array(z6.z.unknown()),
  leaves: z6.z.array(z6.z.unknown()),
  keystoreLeaves: z6.z.array(z6.z.unknown())
});
var MAX_REPORTED_ROW_ISSUES_PER_ARRAY = 8;
function parseEventSnapshotTolerant(raw) {
  const envelope = EventSnapshotEnvelopeSchema.parse(raw);
  const issues = [];
  const deposits = parseSnapshotRows(
    envelope.deposits,
    SnapshotDepositSchema,
    TolerantSnapshotDepositSchema,
    "deposits",
    issues
  );
  const transacts = parseSnapshotRows(
    envelope.transacts,
    SnapshotTransactSchema,
    TolerantSnapshotTransactSchema,
    "transacts",
    issues
  );
  const ragequits = parseSnapshotRows(
    envelope.ragequits,
    SnapshotRagequitSchema,
    TolerantSnapshotRagequitSchema,
    "ragequits",
    issues
  );
  const leaves = parseSnapshotRows(
    envelope.leaves,
    SnapshotLeafSchema,
    TolerantSnapshotLeafSchema,
    "leaves",
    issues
  );
  const keystoreLeaves = parseSnapshotRows(
    envelope.keystoreLeaves,
    SnapshotLeafSchema,
    TolerantSnapshotLeafSchema,
    "keystoreLeaves",
    issues
  );
  const drops = {};
  if (deposits.drops) drops.deposits = deposits.drops;
  if (transacts.drops) drops.transacts = transacts.drops;
  if (ragequits.drops) drops.ragequits = ragequits.drops;
  if (leaves.drops) drops.leaves = leaves.drops;
  if (keystoreLeaves.drops) drops.keystoreLeaves = keystoreLeaves.drops;
  const degraded = {};
  if (deposits.degraded) degraded.deposits = deposits.degraded;
  if (transacts.degraded) degraded.transacts = transacts.degraded;
  if (ragequits.degraded) degraded.ragequits = ragequits.degraded;
  if (leaves.degraded) degraded.leaves = leaves.degraded;
  if (keystoreLeaves.degraded) degraded.keystoreLeaves = keystoreLeaves.degraded;
  const snapshot = {
    chainId: envelope.chainId,
    snapshotBlockNumber: envelope.snapshotBlockNumber,
    generatedAt: envelope.generatedAt,
    deposits: deposits.rows,
    transacts: transacts.rows,
    ragequits: ragequits.rows,
    leaves: leaves.rows,
    keystoreLeaves: keystoreLeaves.rows
  };
  if (Object.keys(drops).length > 0) snapshot.drops = drops;
  return { snapshot, issues, degraded };
}
function parseSnapshotRows(rows, schema, tolerantSchema, array, issues) {
  const kept = [];
  let degraded = 0;
  let dropped = 0;
  let reported = 0;
  let earliest = null;
  let unlocatable = false;
  rows.forEach((row, index) => {
    const parsed = schema.safeParse(row);
    if (parsed.success) {
      kept.push(parsed.data);
      return;
    }
    const salvaged = tolerantSchema.safeParse(row);
    for (const issue of parsed.error.issues) {
      if (reported >= MAX_REPORTED_ROW_ISSUES_PER_ARRAY) break;
      reported += 1;
      issues.push({
        kind: salvaged.success ? "degraded" : "dropped",
        array,
        index,
        field: issue.path.join(".") || "(row)",
        code: issue.code,
        message: issue.message
      });
    }
    if (salvaged.success) {
      degraded += 1;
      kept.push(salvaged.data);
      return;
    }
    dropped += 1;
    const block = droppedRowBlock(row);
    if (block === null) unlocatable = true;
    else if (earliest === null || block < earliest) earliest = block;
  });
  if (dropped === 0) return { rows: kept, degraded };
  return {
    rows: kept,
    degraded,
    drops: {
      dropped,
      earliestDroppedBlock: unlocatable || earliest === null ? null : bigintToHex(earliest)
    }
  };
}
function droppedRowBlock(row) {
  const value = row?.blockNumber;
  const parsed = DecimalRepresentationToHexSchema.safeParse(value);
  return parsed.success ? BigInt(parsed.data) : null;
}
var NoteEventSchema = z6.z.object({
  blockNumber: DecimalRepresentationToHexSchema,
  txHash: HexSchema,
  hint: HexSchema,
  ephemeralPubKey: HexSchema,
  encryptedPayload: HexSchema
});
var NoteEventsResponseSchema = z6.z.object({
  events: z6.z.array(NoteEventSchema).optional().default([]),
  lastSyncedBlock: HexSchema
});
var RelayerUrlSchema = z6.z.url("Must be a valid URL").refine(
  (value) => {
    const protocol = value.split("://")[0];
    return ["http", "https"].includes(protocol);
  },
  { message: "Must use http or https protocol" }
);
var HexSchema2 = z6.z.string().regex(/^0x[0-9a-fA-F]*$/, "Must be a valid hex string").transform((value) => value);
var SwapBaseFeeCommitmentSchema = z6.z.object({
  data: HexSchema2,
  asset: HexSchema2,
  expiration: z6.z.number(),
  feeAmount: z6.z.string(),
  signedRelayerCommitment: HexSchema2
});
var BatchFeeCommitmentSchema = z6.z.object({
  data: HexSchema2,
  asset: HexSchema2,
  expiration: z6.z.number(),
  totalFee: z6.z.string(),
  maxRelayFee: z6.z.string(),
  relayCost: z6.z.string(),
  feeBps: z6.z.string(),
  flatFee: z6.z.string(),
  signedRelayerCommitment: HexSchema2
});
var BatchWithdrawalRelayerQuoteSchema = z6.z.object({
  txCost: z6.z.string(),
  gasPrice: z6.z.string(),
  totalFee: z6.z.string(),
  maxRelayFee: z6.z.string(),
  feeCommitment: BatchFeeCommitmentSchema
});
var BatchWithdrawalRelayItemSchema = z6.z.object({
  proof: ProofResultSchema,
  noteData: z6.z.array(NoteDataSchema),
  inputNullifierNumber: z6.z.number(),
  outputCommitmentNumber: z6.z.number()
});
var BatchWithdrawalRelayParamsSchema = z6.z.object({
  items: z6.z.array(BatchWithdrawalRelayItemSchema).min(1, "Batch must contain at least one item").max(MAX_BATCH),
  signedBatchFeeCommitment: BatchFeeCommitmentSchema
});
var SwapFeeCommitmentSchema = SwapBaseFeeCommitmentSchema.extend({
  recipient: HexSchema2,
  amountSent: z6.z.string()
});
var UncommittedQuoteSchema = z6.z.object({
  txCost: z6.z.string(),
  gasPrice: z6.z.string(),
  feeAmount: z6.z.string()
});
var SwapRelayerQuoteSchema = UncommittedQuoteSchema.extend({
  feeCommitment: SwapFeeCommitmentSchema
});
var StealthRecipientIdentifierSchema = z6.z.union([
  z6.z.object({ kind: z6.z.literal("raw"), spendingPubKey: HexSchema2 }),
  z6.z.object({ kind: z6.z.literal("canonical"), spendingPubKey: HexSchema2, viewingPubKey: HexSchema2 })
]);
var ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
function makeRelayerAddressSchemas(addressSchema) {
  const feeCommitmentSchema = z6.z.object({
    data: HexSchema2,
    asset: addressSchema,
    expiration: z6.z.number(),
    feeAmount: z6.z.string(),
    signedRelayerCommitment: HexSchema2
  });
  const withdrawalFeeCommitmentSchema = feeCommitmentSchema.extend({
    recipient: addressSchema,
    amountSent: z6.z.string(),
    amountReceived: z6.z.string(),
    extraGas: z6.z.boolean().default(false)
  });
  const transferRelayerQuoteSchema = z6.z.object({
    txCost: z6.z.string(),
    gasPrice: z6.z.string(),
    feeAmount: z6.z.string(),
    feeCommitment: feeCommitmentSchema
  });
  const withdrawalRelayerQuoteSchema = z6.z.object({
    txCost: z6.z.string(),
    gasPrice: z6.z.string(),
    feeAmount: z6.z.string(),
    amountSent: z6.z.string(),
    amountReceived: z6.z.string(),
    feeCommitment: withdrawalFeeCommitmentSchema
  });
  const transferRelayParamsSchema = z6.z.object({
    proof: ProofResultSchema,
    noteData: z6.z.array(NoteDataSchema),
    signedFeeCommitment: feeCommitmentSchema,
    inputNullifierNumber: z6.z.number(),
    outputCommitmentNumber: z6.z.number()
  });
  const transferQuoteParamsSchema = z6.z.object({
    asset: addressSchema,
    commit: z6.z.boolean(),
    // Number of input notes the proof will spend. The relayer prices ~250k gas per input
    // beyond the first; omitted = 1 (relayers predating it ignore the field). A relay whose
    // proof spends more inputs than quoted is refused by the relayer's fee check.
    inputs: z6.z.number().int().min(MIN_INPUTS).max(MAX_INPUTS).optional(),
    // Number of output notes the proof will create (change + recipient). Priced per output
    // beyond the base shape; omitted = one more per extra input. Not part of swap quotes.
    outputs: z6.z.number().int().min(MIN_OUTPUTS).max(MAX_OUTPUTS).optional()
  });
  const withdrawalQuoteParamsSchema = transferQuoteParamsSchema.extend({
    recipient: addressSchema,
    extraGas: z6.z.boolean(),
    amount: z6.z.string()
  });
  const batchWithdrawalQuoteParamsSchema = z6.z.object({
    asset: addressSchema,
    commit: z6.z.boolean(),
    recipient: addressSchema,
    extraGas: z6.z.boolean(),
    amounts: z6.z.array(z6.z.string()).max(MAX_BATCH)
  });
  const relaySwapDustRescueSchema = z6.z.object({
    destinationChainId: z6.z.number().int().positive(),
    // Chain type `destinationChainId` is scoped to — a bare numeric chain ID is
    // ambiguous once more than one chain type exists. Same slug constraint as
    // `relayerInfoSchema.chainType` below.
    destinationChainType: z6.z.string().min(1).regex(/^[a-z0-9-]+$/, "destinationChainType must be a lowercase alphanumeric slug"),
    tokenId: addressSchema,
    recipientIdentifier: StealthRecipientIdentifierSchema
  });
  const swapQuoteParamsSchema = transferQuoteParamsSchema.omit({ outputs: true }).extend({
    recipient: addressSchema,
    fallbackAddress: addressSchema.optional(),
    amount: z6.z.string(),
    outputToken: addressSchema,
    minOutputAmount: z6.z.string(),
    extraGas: z6.z.boolean().default(false),
    swapCalldata: HexSchema2.optional(),
    swapTarget: addressSchema.optional(),
    approvalAddress: addressSchema.optional(),
    // B2 — self-funded bridge msg.value (Mainnet-destination reshield). Only meaningful
    // together, on a committed reshield quote; omitted / zero on every other path.
    swapValue: z6.z.string().optional(),
    gasSwapMaxInput: z6.z.string().optional(),
    gasSwapCalldata: HexSchema2.optional(),
    dustRecipient: addressSchema,
    // RC-10: opt-in dust rescue, encoded into the relayer's signed routing at quote
    // time. Only valid when recipient is the zero address — see the refinement below.
    dustRescue: relaySwapDustRescueSchema.optional(),
    // Same-chain reshield: the pool deposit the route runs inside its aggregator call, so
    // the relayer prices that gas. Sent on the preliminary AND committed quote; relayers
    // predating it ignore the field.
    deposit: z6.z.enum(["pool", "yield"]).optional()
  }).superRefine((params, ctx) => {
    if (!params.commit) return;
    if (!params.swapCalldata) {
      ctx.addIssue({
        code: "custom",
        path: ["swapCalldata"],
        message: "swapCalldata is required for committed swap quotes"
      });
    }
    if (!params.swapTarget) {
      ctx.addIssue({
        code: "custom",
        path: ["swapTarget"],
        message: "swapTarget is required for committed swap quotes"
      });
    }
    if (params.swapValue !== void 0 && BigInt(params.swapValue) > 0n) {
      if (!params.gasSwapCalldata) {
        ctx.addIssue({
          code: "custom",
          path: ["gasSwapCalldata"],
          message: "gasSwapCalldata is required when swapValue > 0"
        });
      }
      if (params.gasSwapMaxInput === void 0 || BigInt(params.gasSwapMaxInput) === 0n) {
        ctx.addIssue({
          code: "custom",
          path: ["gasSwapMaxInput"],
          message: "gasSwapMaxInput must be > 0 when swapValue > 0"
        });
      }
    }
    if (params.dustRescue && String(params.recipient).toLowerCase() !== ZERO_ADDRESS) {
      ctx.addIssue({
        code: "custom",
        path: ["dustRescue"],
        message: "dustRescue may only be requested when recipient is the zero address (reshield or cross-chain swap)"
      });
    }
  });
  const relayerInfoSchema = z6.z.object({
    url: RelayerUrlSchema,
    name: z6.z.string(),
    chainId: z6.z.number(),
    /**
     * Slug interpolated into relayer request paths
     * (`/v1/quote/{chainType}/{chainId}/...`). Constrained to lowercase
     * alphanumerics + dashes so a malicious config cannot inject path
     * traversal or extra path segments.
     */
    chainType: z6.z.string().min(1).regex(/^[a-z0-9-]+$/, "chainType must be a lowercase alphanumeric slug"),
    status: z6.z.enum(["active", "inactive"]),
    address: addressSchema,
    processorAddress: addressSchema
  });
  const relayerInteractorConfigSchema = z6.z.object({
    relayers: z6.z.array(relayerInfoSchema).min(1, "At least one relayer is required")
  });
  const withdrawalRelayParamsSchema = transferRelayParamsSchema.extend({
    signedFeeCommitment: withdrawalFeeCommitmentSchema,
    // Optional yield-withdrawal routing. Zod strips unknown keys by default, so these MUST be
    // declared here or a relayed yield withdrawal (PPRouter.withdrawToUnderlying) is
    // unreachable: the fields would be silently dropped before the POST body is built.
    processorAddress: addressSchema.optional(),
    minUnderlyingOut: HexSchema.optional()
  });
  const relayedRegistrationFieldsSchema = z6.z.object({
    account: addressSchema,
    authDigest: HexSchema,
    nullifyingKeyHash: HexSchema,
    deadline: HexSchema,
    signature: HexSchema
  });
  const registerAndWithdrawalRelayParamsSchema = withdrawalRelayParamsSchema.extend({
    // Nested (not spread) so the relayer reads one `registration` object. Declared
    // explicitly — Zod strips unknown keys, so an omitted field here would silently drop the
    // whole registration leg from the POST body and the relayer would fall back to a plain
    // relay.
    registration: relayedRegistrationFieldsSchema
  });
  const stealthAnnouncementFieldsSchema = z6.z.object({
    schemeId: HexSchema,
    stealthAddress: addressSchema,
    ephemeralPubKey: HexSchema,
    metadata: HexSchema
  });
  const relayAndAnnounceRelayParamsSchema = withdrawalRelayParamsSchema.extend({
    // Declared explicitly (not spread) so the whole `announcement` leg survives Zod — an
    // omitted key would silently drop it from the POST body and the relayer would fall back
    // to a plain relay.
    announcement: stealthAnnouncementFieldsSchema
  });
  const swapRelayParamsSchema = z6.z.object({
    proof: ProofResultSchema,
    noteData: z6.z.array(NoteDataSchema),
    signedSwapCommitment: SwapFeeCommitmentSchema,
    inputNullifierNumber: z6.z.number(),
    outputCommitmentNumber: z6.z.number()
  });
  return {
    feeCommitmentSchema,
    withdrawalFeeCommitmentSchema,
    transferRelayerQuoteSchema,
    withdrawalRelayerQuoteSchema,
    transferRelayParamsSchema,
    transferQuoteParamsSchema,
    withdrawalQuoteParamsSchema,
    batchWithdrawalQuoteParamsSchema,
    swapQuoteParamsSchema,
    relayerInfoSchema,
    relayerInteractorConfigSchema,
    withdrawalRelayParamsSchema,
    relayedRegistrationFieldsSchema,
    registerAndWithdrawalRelayParamsSchema,
    stealthAnnouncementFieldsSchema,
    relayAndAnnounceRelayParamsSchema,
    relaySwapDustRescueSchema,
    swapRelayParamsSchema
  };
}
var evmRelayerAddressSchemas = makeRelayerAddressSchemas(AddressSchema);
evmRelayerAddressSchemas.feeCommitmentSchema;
evmRelayerAddressSchemas.withdrawalFeeCommitmentSchema;
evmRelayerAddressSchemas.transferRelayerQuoteSchema;
evmRelayerAddressSchemas.withdrawalRelayerQuoteSchema;
evmRelayerAddressSchemas.transferRelayParamsSchema;
evmRelayerAddressSchemas.transferQuoteParamsSchema;
evmRelayerAddressSchemas.withdrawalQuoteParamsSchema;
evmRelayerAddressSchemas.batchWithdrawalQuoteParamsSchema;
evmRelayerAddressSchemas.swapQuoteParamsSchema;
var RelayerInfoSchema = evmRelayerAddressSchemas.relayerInfoSchema;
evmRelayerAddressSchemas.relayerInteractorConfigSchema;
var WithdrawalRelayParamsSchema = evmRelayerAddressSchemas.withdrawalRelayParamsSchema;
evmRelayerAddressSchemas.relayedRegistrationFieldsSchema;
evmRelayerAddressSchemas.registerAndWithdrawalRelayParamsSchema;
evmRelayerAddressSchemas.stealthAnnouncementFieldsSchema;
evmRelayerAddressSchemas.relayAndAnnounceRelayParamsSchema;
evmRelayerAddressSchemas.swapRelayParamsSchema;
var relayerCapSchema = z6.z.unknown().transform((v) => {
  if (typeof v === "string" && /^(\d+|0x[0-9a-fA-F]+)$/.test(v)) return BigInt(v).toString();
  if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) return String(v);
  return void 0;
}).optional();
function makeRelayerChainDetailsSchemas(addressSchema) {
  const relayerYieldWrapperSchema = z6.z.object({
    ppToken: addressSchema,
    underlying: addressSchema,
    router: addressSchema,
    zap: addressSchema,
    ppDecimals: z6.z.number().int().nonnegative(),
    underlyingDecimals: z6.z.number().int().nonnegative(),
    underlyingSymbol: z6.z.string()
  });
  const relayerChainDetailsSchema = z6.z.object({
    id: z6.z.number(),
    name: z6.z.string(),
    type: z6.z.string(),
    contracts: z6.z.object({
      entrypoint: addressSchema,
      poolVault: addressSchema,
      relay: addressSchema,
      relaySwaps: addressSchema.optional()
    }),
    swapsSupported: z6.z.boolean(),
    // Optional so relayers predating its publication parse; absent is treated as allowed.
    destinationCallsSupported: z6.z.boolean().optional(),
    assets: z6.z.array(
      z6.z.object({
        address: addressSchema,
        ticker: z6.z.string(),
        fixedFeeAmount: z6.z.union([z6.z.string(), z6.z.number()]).optional(),
        feeBPS: z6.z.union([z6.z.string(), z6.z.number()]).optional()
      })
    ),
    relayerAddress: addressSchema.optional(),
    processors: z6.z.array(addressSchema).optional(),
    yield: z6.z.array(relayerYieldWrapperSchema).optional(),
    // Enforced B2 native-wei ceiling; optional so relayers predating its publication parse,
    // and lenient (see relayerCapSchema) so a cap in an unexpected encoding cannot fail the
    // whole response — it also carries discovery (relayerAddress, processors, yield).
    maxSwapValueWei: relayerCapSchema
  });
  return { relayerYieldWrapperSchema, relayerChainDetailsSchema };
}
var evmRelayerChainDetailsSchemas = makeRelayerChainDetailsSchemas(AddressSchema);
var RelayerYieldWrapperSchema = evmRelayerChainDetailsSchemas.relayerYieldWrapperSchema;
var RelayerChainDetailsSchema = evmRelayerChainDetailsSchemas.relayerChainDetailsSchema;
var HTTPClientConfigSchema = z6.z.object({
  timeout: z6.z.number().positive("timeout must be positive").optional().default(15e3),
  retryAttempts: z6.z.number().int("retryAttempts must be an integer").nonnegative("retryAttempts must be non-negative").optional().default(3),
  retryDelay: z6.z.number().nonnegative("retryDelay must be non-negative").optional().default(500),
  headers: z6.z.record(z6.z.string(), z6.z.string()).optional()
});
function makePoolSessionRagequitConfigSchema(addressSchema) {
  return z6.z.object({
    ownerAddress: addressSchema
  });
}
makePoolSessionRagequitConfigSchema(AddressSchema);
var RageQuitParamsSchema = z6.z.object({
  commitment: HexSchema,
  allowUnconfirmedExit: z6.z.boolean().optional().default(false)
});
function makeTransactOrchestratorConfigSchema(addressSchema) {
  return z6.z.object({
    ownerAddress: addressSchema
  });
}
makeTransactOrchestratorConfigSchema(AddressSchema);
function makePoolSessionTransferSchemas(addressSchema, emptyAddress) {
  const recipientDiscoveryDataSchema = z6.z.union([
    z6.z.object({
      evmAddress: addressSchema,
      noteSecretsMap: z6.z.map(HexSchema, HexSchema).optional(),
      publicViewingKey: z6.z.never().optional(),
      hint: z6.z.never().optional(),
      allowOutOfBandFallback: z6.z.boolean().optional()
    }),
    z6.z.object({
      publicViewingKey: HexSchema,
      noteSecretsMap: z6.z.map(HexSchema, HexSchema),
      hint: HexSchema.optional(),
      evmAddress: z6.z.never().optional()
    }),
    // Variant 3: payment-request fulfillment — pre-committed hashes, no secrets.
    z6.z.object({
      publicViewingKey: HexSchema,
      noteAddressHashes: z6.z.array(HexSchema).min(1),
      hint: HexSchema.optional(),
      noteSecretsMap: z6.z.never().optional(),
      evmAddress: z6.z.never().optional()
    })
  ]);
  const transferParamsSchema = z6.z.object({
    inputCommitments: z6.z.array(HexSchema).min(1),
    amount: HexSchema,
    tokenId: addressSchema,
    relayAddress: addressSchema.optional(),
    feeAmount: HexSchema.optional().default("0x0"),
    processorAddress: addressSchema.optional()
  }).and(
    z6.z.object({
      recipientNoteAddressHash: z6.z.array(HexSchema).min(1),
      recipientNoteAddressHashByLabel: z6.z.never().optional(),
      recipientDiscoveryData: z6.z.never().optional()
    }).or(
      z6.z.object({
        recipientNoteAddressHash: z6.z.never().optional(),
        recipientNoteAddressHashByLabel: z6.z.map(HexSchema, HexSchema),
        recipientDiscoveryData: z6.z.never().optional()
      })
    ).or(
      z6.z.object({
        recipientNoteAddressHash: z6.z.never().optional(),
        recipientNoteAddressHashByLabel: z6.z.never().optional(),
        recipientDiscoveryData: recipientDiscoveryDataSchema
      })
    )
  );
  const coldStartTransferParamsSchema = z6.z.object({
    inputCommitments: z6.z.array(HexSchema).min(1),
    recipientEvmAddress: addressSchema,
    amount: HexSchema,
    tokenId: addressSchema,
    relayAddress: addressSchema.optional().default(emptyAddress),
    feeAmount: HexSchema.optional().default("0x0"),
    processorAddress: addressSchema.optional().default(emptyAddress)
  });
  return { recipientDiscoveryDataSchema, transferParamsSchema, coldStartTransferParamsSchema };
}
var evmPoolSessionTransferSchemas = makePoolSessionTransferSchemas(AddressSchema, EMPTY_ADDRESS);
evmPoolSessionTransferSchemas.recipientDiscoveryDataSchema;
evmPoolSessionTransferSchemas.transferParamsSchema;
evmPoolSessionTransferSchemas.coldStartTransferParamsSchema;
function makeWithdrawParamsSchema(addressSchema, emptyAddress) {
  return z6.z.object({
    inputCommitments: z6.z.array(HexSchema).min(1),
    amount: HexSchema,
    tokenId: addressSchema,
    recipientAddress: addressSchema,
    relayAddress: addressSchema.optional().default(emptyAddress),
    feeAmount: HexSchema.optional().default("0x0"),
    processorAddress: addressSchema.optional().default(emptyAddress),
    nativeGas: HexSchema.optional().default("0x0"),
    feeRecipient: addressSchema.optional(),
    extraGas: z6.z.boolean().optional().default(false)
  });
}
makeWithdrawParamsSchema(AddressSchema, EMPTY_ADDRESS);
function makePoolSessionKeystoreConfigSchema(addressSchema) {
  return z6.z.object({
    ownerAddress: addressSchema,
    chainId: z6.z.number().int().positive()
  });
}
makePoolSessionKeystoreConfigSchema(AddressSchema);
function makeAddNoteParamsSchema(addressSchema) {
  return z6.z.object({
    pendingNote: makePendingNoteSchema(addressSchema).refine((n) => n.isOwned, {
      message: "pendingNote.isOwned must be true (addNotes registers sender-owned notes only)"
    }),
    txHash: HexSchema
  });
}
z6.z.object({
  pendingNote: PendingNoteSchema.refine((n) => n.isOwned, {
    message: "pendingNote.isOwned must be true (addNotes registers sender-owned notes only)"
  }),
  txHash: HexSchema
});
var MarkNoteSpentParamsSchema = z6.z.object({
  commitment: HexSchema,
  spentAtBlock: HexSchema
});
var MarkNoteExitedParamsSchema = z6.z.object({
  commitment: HexSchema,
  exitedAtBlock: HexSchema
});

// src/schemas/KeyDerivation.ts
var SignatureSchema = HexSchema.superRefine((val, ctx) => {
  const hexChars = val.slice(2);
  if (hexChars.length !== 130) {
    ctx.addIssue({
      code: "custom",
      message: `must be 65 bytes (130 hex chars), got ${hexChars.length / 2} bytes`
    });
  }
});
var StellarSignatureSchema = HexSchema.superRefine((val, ctx) => {
  const hexChars = val.slice(2);
  if (hexChars.length !== 128) {
    ctx.addIssue({
      code: "custom",
      message: `must be 64 bytes (128 hex chars), got ${hexChars.length / 2} bytes`
    });
  }
});
var PaymentRequestStatusSchema = z6.z.enum(["OPEN", "FULFILLED", "ARCHIVED"]);
var NoteSecretsMapCodec = z6.z.union([
  z6.z.map(HexSchema, HexSchema),
  z6.z.record(HexSchema, HexSchema),
  z6.z.array(z6.z.tuple([HexSchema, HexSchema]))
]).transform((input) => {
  if (input instanceof Map) return input;
  if (Array.isArray(input)) return new Map(input);
  return new Map(Object.entries(input));
}).refine((m) => m.size > 0, {
  message: "noteSecretsMap must contain at least one slot"
});
function makePaymentRequestSchemas(addressSchema) {
  const paymentRequestSchema = z6.z.object({
    paymentId: HexSchema,
    noteAddressHashes: z6.z.array(HexSchema).min(1),
    amount: HexSchema,
    tokenId: addressSchema,
    tag: HexSchema,
    paymentPubKey: HexSchema,
    // Shared so the SENDER can see the deadline and refuse a lapsed request. Optional: a request
    // created before expiry existed carries no stamp and never expires.
    expiresAt: HexSchema.optional()
  });
  const storedPaymentRequestRecordSchema = paymentRequestSchema.extend({
    noteSecretsMap: NoteSecretsMapCodec,
    recipientAddress: addressSchema,
    status: PaymentRequestStatusSchema,
    createdAt: HexSchema,
    fulfilledByCommitments: z6.z.array(HexSchema),
    // `.default([])` keeps pre-#600 snapshots (which lack the field) importable.
    consumedSlots: z6.z.array(HexSchema).default([]),
    // Optional: absent on every record written before scan retirement existed, and on every
    // request still being scanned. It must be declared here regardless — this schema is what
    // both the storage load path and `importState` run records through, and a field the
    // schema does not know about is dropped, so a retired request would come back scannable
    // after a reload or an export/import round trip.
    scanRetiredAt: HexSchema.optional()
  });
  const paymentRequestServiceStateSchema = z6.z.object({
    requests: z6.z.array(storedPaymentRequestRecordSchema)
  });
  const generatePaymentRequestParamsSchema = z6.z.object({
    amount: HexSchema,
    tokenId: addressSchema,
    slots: z6.z.number().int().positive().optional()
  });
  const fulfillPaymentRequestParamsSchema = z6.z.object({
    paymentRequest: paymentRequestSchema,
    inputCommitments: z6.z.array(HexSchema).min(1),
    relayAddress: addressSchema.optional(),
    feeAmount: HexSchema.optional(),
    processorAddress: addressSchema.optional()
  }).refine((v) => v.inputCommitments.length <= v.paymentRequest.noteAddressHashes.length, {
    message: "inputCommitments.length exceeds payment request slot count",
    path: ["inputCommitments"]
  });
  return {
    paymentRequestSchema,
    storedPaymentRequestRecordSchema,
    paymentRequestServiceStateSchema,
    generatePaymentRequestParamsSchema,
    fulfillPaymentRequestParamsSchema
  };
}
var EVM_PAYMENT_REQUEST_SCHEMAS = makePaymentRequestSchemas(AddressSchema);
EVM_PAYMENT_REQUEST_SCHEMAS.paymentRequestSchema;
EVM_PAYMENT_REQUEST_SCHEMAS.storedPaymentRequestRecordSchema;
EVM_PAYMENT_REQUEST_SCHEMAS.paymentRequestServiceStateSchema;
EVM_PAYMENT_REQUEST_SCHEMAS.generatePaymentRequestParamsSchema;
EVM_PAYMENT_REQUEST_SCHEMAS.fulfillPaymentRequestParamsSchema;
function serializePaymentRequest(request) {
  return JSON.stringify(request);
}
function parsePaymentRequest(raw, addressSchema = AddressSchema) {
  const parsed = JSON.parse(raw);
  return makePaymentRequestSchemas(addressSchema).paymentRequestSchema.parse(
    parsed
  );
}
var DecimalBigIntSchema = z6.z.string().regex(/^\d+$/, "Must be a non-negative decimal integer string").transform((value) => BigInt(value));
var IsoTimestampToSecondsSchema = z6.z.string().transform((value, ctx) => {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    ctx.addIssue({ code: z6.z.ZodIssueCode.custom, message: "Must be an ISO-8601 timestamp" });
    return z6.z.NEVER;
  }
  return Math.floor(ms / 1e3);
});
var YieldDepositFactRowSchema = z6.z.object({
  id: z6.z.string(),
  txHash: HexSchema,
  blockTimestamp: IsoTimestampToSecondsSchema,
  outputCommitment: DecimalRepresentationToHexSchema,
  asset: AddressSchema,
  grossUnderlying: DecimalBigIntSchema.nullable(),
  noteShares: DecimalBigIntSchema.nullable(),
  totalSharesMinted: DecimalBigIntSchema.nullable(),
  vettingFeeShares: DecimalBigIntSchema.nullable().optional()
});
var YieldDepositsPageSchema = z6.z.object({
  deposits: z6.z.array(YieldDepositFactRowSchema),
  lastSyncedId: z6.z.string()
});
var YieldRateSnapshotRowSchema = z6.z.object({
  id: z6.z.string(),
  exchangeRate: DecimalBigIntSchema,
  shareDecimals: z6.z.number().int().nonnegative().nullable(),
  assetDecimals: z6.z.number().int().nonnegative().nullable(),
  feeBps: z6.z.number().int().nullable().optional(),
  observationBlock: DecimalBigIntSchema,
  observationTimestamp: IsoTimestampToSecondsSchema
});
var YieldRateHistoryPageSchema = z6.z.object({
  ppUsdcAddress: AddressSchema,
  snapshots: z6.z.array(YieldRateSnapshotRowSchema),
  lastSyncedId: z6.z.string()
});
var Hex32Schema = z6.z.string().regex(/^0x[0-9a-fA-F]{64}$/, "Must be a 0x-prefixed 32-byte hex value").transform((value) => value.toLowerCase());
var FieldElementSchema = Hex32Schema.refine((value) => BigInt(value) < BN254_SCALAR_MODULUS, {
  message: "Must be a BN254 field element"
});
var CountSchema = z6.z.number().int().nonnegative();
function optionalNullable(schema) {
  return schema.nullable().optional().transform((value) => value ?? null);
}
var SpentNoteLeafSchema = z6.z.union([
  z6.z.tuple([FieldElementSchema, Hex32Schema]).transform(([nullifierHash, spentAt]) => ({ nullifierHash, spentAt })),
  z6.z.object({ nullifierHash: FieldElementSchema, spentAt: Hex32Schema })
]);
var RateLeafSchema = z6.z.union([
  z6.z.tuple([FieldElementSchema, Hex32Schema]).transform(([tokenId, rate]) => ({ tokenId, rate })),
  z6.z.object({ tokenId: FieldElementSchema, rate: Hex32Schema })
]);
var HttpPointsDataProviderConfigSchema = z6.z.object({
  aspUrl: z6.z.url("Must be a valid URL").refine((url) => url.startsWith("http://") || url.startsWith("https://"), {
    message: "URL must use http or https protocol"
  }),
  chainId: z6.z.number().int().positive("Chain ID must be a positive integer"),
  entrypointAddress: z6.z.string().min(1, "entrypointAddress must not be empty"),
  httpClient: z6.z.custom(
    (value) => typeof value === "object" && value !== null && typeof value.get === "function",
    "httpClient must implement get()"
  ),
  hashService: z6.z.custom(
    (value) => typeof value === "object" && value !== null && typeof value.hash === "function",
    "hashService must implement hash()"
  )
});
var PointsEpochSchema = z6.z.object({
  id: z6.z.string().regex(/^\d+$/, "Must be a decimal row id"),
  epochNumber: Hex32Schema,
  snapshotBlock: Hex32Schema,
  snapshotTime: Hex32Schema,
  aspRoot: FieldElementSchema,
  eligibilityRoot: FieldElementSchema,
  eligibilityIpfsCid: z6.z.string(),
  eligibilityLeafCount: CountSchema,
  eligibilityMerkleTreeId: z6.z.string().nullable(),
  spentNoteRoot: FieldElementSchema,
  spentNoteIpfsCid: z6.z.string(),
  spentNoteLeafCount: CountSchema,
  rateRoot: optionalNullable(FieldElementSchema),
  rateIpfsCid: optionalNullable(z6.z.string()),
  rateLeafCount: optionalNullable(CountSchema),
  cliffSeconds: optionalNullable(CountSchema),
  cohortEdges: optionalNullable(z6.z.array(Hex32Schema)),
  cohortWeights: optionalNullable(z6.z.array(CountSchema)),
  cohortIpfsCid: optionalNullable(z6.z.string()),
  tvlSeriesDigest: optionalNullable(z6.z.string()),
  tvlSeriesLastSample: optionalNullable(Hex32Schema),
  correctedAt: optionalNullable(Hex32Schema),
  correctionTxHash: optionalNullable(z6.z.string()),
  publishTxHash: z6.z.string().nullable(),
  createdAt: Hex32Schema
});
var PointsEpochsPageSchema = z6.z.object({
  epochs: z6.z.array(PointsEpochSchema),
  lastSyncedId: z6.z.string().regex(/^\d+$/, "Must be a decimal row id")
});
var SpentNoteLeavesResponseSchema = z6.z.object({
  epochNumber: Hex32Schema,
  spentNoteRoot: FieldElementSchema,
  leaves: z6.z.array(SpentNoteLeafSchema)
});
var RateLeavesResponseSchema = z6.z.object({
  epochNumber: Hex32Schema,
  rateRoot: FieldElementSchema,
  leaves: z6.z.array(RateLeafSchema),
  table: z6.z.record(z6.z.string(), z6.z.unknown()),
  rateScale: Hex32Schema.nullable().refine((value) => value === null || BigInt(value) > 0n, {
    message: "rateScale must be positive"
  }),
  cliffSeconds: CountSchema.nullable(),
  cohortEdges: z6.z.array(Hex32Schema),
  cohortWeights: z6.z.array(CountSchema)
});
var CohortTierSchema = z6.z.object({
  tier: z6.z.number().int().nonnegative(),
  thresholdUsd8: Hex32Schema,
  weightBps: CountSchema,
  sealed: z6.z.boolean(),
  edgeUnix: Hex32Schema.nullable(),
  sealedInEpoch: Hex32Schema.nullable(),
  sealedAt: Hex32Schema.nullable(),
  runFirstAt: Hex32Schema.nullable(),
  runLastAt: Hex32Schema.nullable()
});
var CohortSampleSchema = z6.z.object({
  at: Hex32Schema,
  totalUsd8: Hex32Schema,
  priced: z6.z.boolean(),
  unpricedReason: z6.z.string().nullable(),
  tierCleared: z6.z.number().int()
});
var PointsCohortsPageSchema = z6.z.object({
  campaignKey: z6.z.string(),
  cliffSeconds: CountSchema.nullable(),
  sampleIntervalSeconds: CountSchema,
  sustainSamples: CountSchema,
  seriesStartUnix: Hex32Schema,
  priceRule: z6.z.string(),
  thresholdsUsd8: z6.z.array(Hex32Schema),
  weightsBps: z6.z.array(CountSchema),
  includedPools: z6.z.array(z6.z.object({ chainId: z6.z.string(), poolConfigurationId: z6.z.string() })),
  publishedEdges: z6.z.array(Hex32Schema),
  publishedWeights: z6.z.array(CountSchema),
  publishedInEpoch: Hex32Schema.nullable(),
  cohortIpfsCid: z6.z.string().nullable(),
  pinnedOnChain: z6.z.boolean(),
  publishTxHash: z6.z.string().nullable(),
  tiers: z6.z.array(CohortTierSchema),
  baseWeightBps: CountSchema,
  seriesDigest: z6.z.string().nullable(),
  seriesLastSample: Hex32Schema.nullable(),
  seriesHasMore: z6.z.boolean(),
  seriesNextSince: z6.z.string().min(1).nullable(),
  series: z6.z.array(CohortSampleSchema)
}).refine((page) => !page.seriesHasMore || page.seriesNextSince !== null, {
  message: "seriesHasMore requires a seriesNextSince cursor"
});
var PointsStatsResponseSchema = z6.z.object({
  epochCount: CountSchema,
  latestEpochNumber: Hex32Schema.nullable(),
  latestSnapshotTime: Hex32Schema.nullable(),
  latestSpentNoteLeafCount: CountSchema.nullable(),
  latestEligibilityLeafCount: CountSchema.nullable(),
  latestRateLeafCount: optionalNullable(CountSchema)
});

// src/external.ts
var utils = {
  encodeASPCipherText,
  decodeASPCipherText
};

exports.APP_IDENTIFIER = APP_IDENTIFIER;
exports.ASPClient = ASPClient;
exports.ASPClientBaseError = ASPClientBaseError;
exports.ASPLeavesRootMismatch = ASPLeavesRootMismatch;
exports.ASPUnavailable = ASPUnavailable;
exports.ASSOCIATION_SET_MAX_DEPTH = ASSOCIATION_SET_MAX_DEPTH;
exports.AUTH_TYPE_DIRECT_KEY = AUTH_TYPE_DIRECT_KEY;
exports.AbstractCryptoService = AbstractCryptoService;
exports.AbstractProofService = AbstractProofService;
exports.AccountExportMismatch = AccountExportMismatch;
exports.AddressSchema = AddressSchema;
exports.AllowanceArgsSchema = AllowanceArgsSchema;
exports.AllowanceCheckFailed = AllowanceCheckFailed;
exports.AlreadyRegistered = AlreadyRegistered;
exports.AssetConfigSchema = AssetConfigSchema;
exports.AssetNotEnabled = AssetNotEnabled;
exports.AssetNotRelayable = AssetNotRelayable;
exports.AssetNotSupported = AssetNotSupported;
exports.AtRestDecryptionError = AtRestDecryptionError;
exports.BN254_SCALAR_MODULUS = BN254_SCALAR_MODULUS;
exports.BatchRoutingInvalid = BatchRoutingInvalid;
exports.BatchRoutingMismatch = BatchRoutingMismatch;
exports.BatchTooLarge = BatchTooLarge;
exports.BatchWithdrawBaseError = BatchWithdrawBaseError;
exports.BatchWithdrawOrchestrator = BatchWithdrawOrchestrator;
exports.BatchWithdrawalRelayParamsSchema = BatchWithdrawalRelayParamsSchema;
exports.BatchWithdrawalRelayerQuoteSchema = BatchWithdrawalRelayerQuoteSchema;
exports.BelowMinimumAmount = BelowMinimumAmount;
exports.BigIntSchema = BigIntSchema;
exports.BooleanSchema = BooleanSchema;
exports.BuildTransactWitnessInputsSchema = BuildTransactWitnessInputsSchema;
exports.CATCH_ALL_TAG = CATCH_ALL_TAG;
exports.CIDDigestMismatch = CIDDigestMismatch;
exports.COMMITMENT_LEAF_TAG = COMMITMENT_LEAF_TAG;
exports.CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM = CROSS_CHAIN_DEPOSIT_RATE_HEADROOM_PPM;
exports.CircuitArtifactLoadFailed = CircuitArtifactLoadFailed;
exports.CircuitArtifactMultihashMismatch = CircuitArtifactMultihashMismatch;
exports.CircuitNotAvailable = CircuitNotAvailable;
exports.ContractCallError = ContractCallError;
exports.ContractInteractorBaseError = ContractInteractorBaseError;
exports.ContractInteractorConfigSchema = ContractInteractorConfigSchema;
exports.ContractReadError = ContractReadError;
exports.CrossChainReshieldNotImplemented = CrossChainReshieldNotImplemented;
exports.CryptoServiceBaseError = CryptoServiceBaseError;
exports.CurrentLeafNotFound = CurrentLeafNotFound;
exports.DEFAULT_CIRCUIT_MANIFEST = DEFAULT_CIRCUIT_MANIFEST;
exports.DEFAULT_IPFS_GATEWAY_URLS = DEFAULT_IPFS_GATEWAY_URLS;
exports.DEFAULT_REQUEST_EXPIRY_MS = DEFAULT_REQUEST_EXPIRY_MS;
exports.DEPOSIT_RATE_HEADROOM_PPM = DEPOSIT_RATE_HEADROOM_PPM;
exports.DataServiceBaseError = DataServiceBaseError;
exports.DecryptionError = DecryptionError;
exports.DepositBelowMinimum = DepositBelowMinimum;
exports.DepositProofFailed = DepositProofFailed;
exports.DepositRecipientViewingKeyUnregistered = DepositRecipientViewingKeyUnregistered;
exports.DepositTargetMismatch = DepositTargetMismatch;
exports.DepositWitnessFailed = DepositWitnessFailed;
exports.DepositedEventArgsSchema = DepositedEventArgsSchema;
exports.DestinationCallsUnsupported = DestinationCallsUnsupported;
exports.DestinationChainNotSupported = DestinationChainNotSupported;
exports.DestinationDepositTargetMismatch = DestinationDepositTargetMismatch;
exports.DestinationDepositUnaffordable = DestinationDepositUnaffordable;
exports.DuplicateYieldDeployment = DuplicateYieldDeployment;
exports.DustRescueRecipientConflict = DustRescueRecipientConflict;
exports.ECDHComputationError = ECDHComputationError;
exports.EMPTY_ADDRESS = EMPTY_ADDRESS;
exports.EMPTY_NOTE_DATA = EMPTY_NOTE_DATA;
exports.EmptyBatchSelection = EmptyBatchSelection;
exports.EncryptedStorageBaseError = EncryptedStorageBaseError;
exports.EncryptedStorageService = EncryptedStorageService;
exports.EntrypointInteractor = EntrypointInteractor;
exports.EventReadError = EventReadError;
exports.FailedToHashInputs = FailedToHashInputs;
exports.FailedToInitializePoseidon = FailedToInitializePoseidon;
exports.FeeCommitmentExpired = FeeCommitmentExpired;
exports.FileStorageService = FileStorageService;
exports.GetBlockNumberError = GetBlockNumberError;
exports.GetBlockNumberFailed = GetBlockNumberFailed;
exports.Groth16Prover = Groth16Prover;
exports.HTTPClient = HTTPClient;
exports.HTTPClientBaseError = HTTPClientBaseError;
exports.HTTPRequestFailed = HTTPRequestFailed;
exports.HTTPResponseError = HTTPResponseError;
exports.HashServiceBaseError = HashServiceBaseError;
exports.HashServiceNotInitialized = HashServiceNotInitialized;
exports.HexSchema = HexSchema;
exports.HttpASPDataProvider = HttpASPDataProvider;
exports.HttpPointsDataProvider = HttpPointsDataProvider;
exports.IPFSContentBaseError = IPFSContentBaseError;
exports.IPFSFetchFailed = IPFSFetchFailed;
exports.InMemoryCacheStore = InMemoryCacheStore;
exports.InMemoryStorageService = InMemoryStorageService;
exports.InfeasibleBatchFee = InfeasibleBatchFee;
exports.InsufficientChangeValueForFee = InsufficientChangeValueForFee;
exports.InsufficientTransactValue = InsufficientTransactValue;
exports.InvalidABIFunctionName = InvalidABIFunctionName;
exports.InvalidASPCID = InvalidASPCID;
exports.InvalidASPCipherText = InvalidASPCipherText;
exports.InvalidASPClientConfig = InvalidASPClientConfig;
exports.InvalidASPProof = InvalidASPProof;
exports.InvalidAddNoteParams = InvalidAddNoteParams;
exports.InvalidAddress = InvalidAddress;
exports.InvalidAddressArgument = InvalidAddressArgument;
exports.InvalidAtRestPassphrase = InvalidAtRestPassphrase;
exports.InvalidBuilderConfig = InvalidBuilderConfig;
exports.InvalidCIDFormat = InvalidCIDFormat;
exports.InvalidChain = InvalidChain;
exports.InvalidCipherText = InvalidCipherText;
exports.InvalidContractAddress = InvalidContractAddress;
exports.InvalidContractResult = InvalidContractResult;
exports.InvalidDepositParams = InvalidDepositParams;
exports.InvalidDepositWitnessInputs = InvalidDepositWitnessInputs;
exports.InvalidEncryptedRecord = InvalidEncryptedRecord;
exports.InvalidHashArgument = InvalidHashArgument;
exports.InvalidHashInputs = InvalidHashInputs;
exports.InvalidInteractorAddress = InvalidInteractorAddress;
exports.InvalidKeystoreManagerConfig = InvalidKeystoreManagerConfig;
exports.InvalidLeaf = InvalidLeaf;
exports.InvalidLeaves = InvalidLeaves;
exports.InvalidLineageError = InvalidLineageError;
exports.InvalidMarkNoteExitedParams = InvalidMarkNoteExitedParams;
exports.InvalidMarkNoteSpentParams = InvalidMarkNoteSpentParams;
exports.InvalidMerkleProof = InvalidMerkleProof;
exports.InvalidNoteError = InvalidNoteError;
exports.InvalidPaymentRequestParams = InvalidPaymentRequestParams;
exports.InvalidPaymentRequestState = InvalidPaymentRequestState;
exports.InvalidPointsDataProviderConfig = InvalidPointsDataProviderConfig;
exports.InvalidPointsEpochParams = InvalidPointsEpochParams;
exports.InvalidPointsInput = InvalidPointsInput;
exports.InvalidPoolSessionConfig = InvalidPoolSessionConfig;
exports.InvalidPoolSessionKeystoreConfig = InvalidPoolSessionKeystoreConfig;
exports.InvalidPoolSessionRagequitConfig = InvalidPoolSessionRagequitConfig;
exports.InvalidPoolSessionTransactConfig = InvalidPoolSessionTransactConfig;
exports.InvalidPrivateKey = InvalidPrivateKey;
exports.InvalidProof = InvalidProof;
exports.InvalidPublicKey = InvalidPublicKey;
exports.InvalidRageQuitParams = InvalidRageQuitParams;
exports.InvalidRagequitWitnessInputs = InvalidRagequitWitnessInputs;
exports.InvalidRelayerConfig = InvalidRelayerConfig;
exports.InvalidRotationIndex = InvalidRotationIndex;
exports.InvalidRpcUrl = InvalidRpcUrl;
exports.InvalidSecret = InvalidSecret;
exports.InvalidSignature = InvalidSignature;
exports.InvalidStatusTransitionError = InvalidStatusTransitionError;
exports.InvalidStorageFilename = InvalidStorageFilename;
exports.InvalidStorageStateError = InvalidStorageStateError;
exports.InvalidSwapAndDepositParams = InvalidSwapAndDepositParams;
exports.InvalidTransactDimensions = InvalidTransactDimensions;
exports.InvalidTransactParams = InvalidTransactParams;
exports.InvalidTransactWitnessInputs = InvalidTransactWitnessInputs;
exports.InvalidTxHash = InvalidTxHash;
exports.InvalidViemRPCInteractorConfig = InvalidViemRPCInteractorConfig;
exports.InvalidWitness = InvalidWitness;
exports.InvalidYieldAddress = InvalidYieldAddress;
exports.InvalidYieldAmount = InvalidYieldAmount;
exports.IpfsASPDataProvider = IpfsASPDataProvider;
exports.IpfsCircuitArtifacts = IpfsCircuitArtifacts;
exports.KEYSTORE_MAX_DEPTH = KEYSTORE_MAX_DEPTH;
exports.KEYSTORE_WRITE_ABI = KEYSTORE_WRITE_ABI;
exports.KeyDerivationBaseError = KeyDerivationBaseError;
exports.KeystoreAlreadyRegistered = KeystoreAlreadyRegistered;
exports.KeystoreAuthEventLogArgsSchema = KeystoreAuthEventLogArgsSchema;
exports.KeystoreEventLogArgsSchema = KeystoreEventLogArgsSchema;
exports.KeystoreInteractor = KeystoreInteractor;
exports.KeystoreManager = KeystoreManager;
exports.KeystoreManagerError = KeystoreManagerError;
exports.KeystoreNotRegistered = KeystoreNotRegistered;
exports.LabelNotInSet = LabelNotInSet;
exports.LeafNotFound = LeafNotFound;
exports.LeavesInsertedEventArgsSchema = LeavesInsertedEventArgsSchema;
exports.LiFiDepositCalldataNotFound = LiFiDepositCalldataNotFound;
exports.LiFiDepositTargetNotFound = LiFiDepositTargetNotFound;
exports.LiFiRecipientNotFound = LiFiRecipientNotFound;
exports.LocalCircuitArtifacts = LocalCircuitArtifacts;
exports.LocalStorageService = LocalStorageService;
exports.MAX_BATCH = MAX_BATCH;
exports.MAX_INPUTS = MAX_INPUTS;
exports.MAX_OUTPUTS = MAX_OUTPUTS;
exports.METADATA_STANDARD = METADATA_STANDARD;
exports.MIN_INPUTS = MIN_INPUTS;
exports.MIN_OUTPUTS = MIN_OUTPUTS;
exports.MIN_PLAUSIBLE_NOTE_TIMESTAMP = MIN_PLAUSIBLE_NOTE_TIMESTAMP;
exports.MerkleProofVerificationFailed = MerkleProofVerificationFailed;
exports.MerkleService = MerkleService;
exports.MerkleServiceBaseError = MerkleServiceBaseError;
exports.NATIVE_ASSET_ADDRESS = NATIVE_ASSET_ADDRESS;
exports.NativeDestinationDepositUnsupported = NativeDestinationDepositUnsupported;
exports.NativeSwapDepositUnavailable = NativeSwapDepositUnavailable;
exports.NoteCommitmentNotMined = NoteCommitmentNotMined;
exports.NoteComputationService = NoteComputationService;
exports.NoteComputationServiceBaseError = NoteComputationServiceBaseError;
exports.NoteConflictError = NoteConflictError;
exports.NoteDataSchema = NoteDataSchema;
exports.NoteDiscoveryScanFailed = NoteDiscoveryScanFailed;
exports.NoteDiscoveryService = NoteDiscoveryService;
exports.NoteDiscoveryServiceBaseError = NoteDiscoveryServiceBaseError;
exports.NoteManager = NoteManager;
exports.NoteManagerBaseError = NoteManagerBaseError;
exports.NoteNotFoundError = NoteNotFoundError;
exports.NoteStatus = NoteStatus;
exports.NoteStorageAdapter = NoteStorageAdapter;
exports.POINTS_COHORT_EDGE_SENTINEL = POINTS_COHORT_EDGE_SENTINEL;
exports.POINTS_DECIMALS = POINTS_DECIMALS;
exports.PayloadAddressHashMismatch = PayloadAddressHashMismatch;
exports.PayloadDecodeError = PayloadDecodeError;
exports.PayloadEncodeError = PayloadEncodeError;
exports.PayloadParseError = PayloadParseError;
exports.PaymentRequestBaseError = PaymentRequestBaseError;
exports.PaymentRequestExpired = PaymentRequestExpired;
exports.PaymentRequestNotFoundError = PaymentRequestNotFoundError;
exports.PaymentRequestService = PaymentRequestService;
exports.PaymentRequestStorageAdapter = PaymentRequestStorageAdapter;
exports.PendingNoteSchema = PendingNoteSchema;
exports.PinoLogger = PinoLogger;
exports.PointsBaseError = PointsBaseError;
exports.PointsDataUnavailable = PointsDataUnavailable;
exports.PoolSession = PoolSession;
exports.PoolSessionBatchWithdraw = PoolSessionBatchWithdraw;
exports.PoolSessionBuilderBaseError = PoolSessionBuilderBaseError;
exports.PoolSessionDeposit = PoolSessionDeposit;
exports.PoolSessionDepositBaseError = PoolSessionDepositBaseError;
exports.PoolSessionExport = PoolSessionExport;
exports.PoolSessionExportBaseError = PoolSessionExportBaseError;
exports.PoolSessionFactory = PoolSessionFactory;
exports.PoolSessionKeystore = PoolSessionKeystore;
exports.PoolSessionKeystoreBaseError = PoolSessionKeystoreBaseError;
exports.PoolSessionLeafCacheBaseError = PoolSessionLeafCacheBaseError;
exports.PoolSessionNoteDiscovery = PoolSessionNoteDiscovery;
exports.PoolSessionNoteDiscoveryBaseError = PoolSessionNoteDiscoveryBaseError;
exports.PoolSessionNoteManager = PoolSessionNoteManager;
exports.PoolSessionNoteManagerBaseError = PoolSessionNoteManagerBaseError;
exports.PoolSessionRagequit = PoolSessionRagequit;
exports.PoolSessionRagequitBaseError = PoolSessionRagequitBaseError;
exports.PoolSessionReshield = PoolSessionReshield;
exports.PoolSessionReshieldCrosschain = PoolSessionReshieldCrosschain;
exports.PoolSessionReshieldTransfer = PoolSessionReshieldTransfer;
exports.PoolSessionReshieldTransferCrosschain = PoolSessionReshieldTransferCrosschain;
exports.PoolSessionSwapDeposit = PoolSessionSwapDeposit;
exports.PoolSessionSwapDepositBaseError = PoolSessionSwapDepositBaseError;
exports.PoolSessionTransactBaseError = PoolSessionTransactBaseError;
exports.PoolSessionTransfer = PoolSessionTransfer;
exports.PoolSessionWithdraw = PoolSessionWithdraw;
exports.PoolSessionWithdrawAndSwap = PoolSessionWithdrawAndSwap;
exports.PoolSessionYieldDeposit = PoolSessionYieldDeposit;
exports.PoolSessionYieldEarned = PoolSessionYieldEarned;
exports.PoolSessionYieldWithdraw = PoolSessionYieldWithdraw;
exports.PoolVaultInteractor = PoolVaultInteractor;
exports.PoseidonHashService = PoseidonHashService;
exports.PreparedTransactionBaseError = PreparedTransactionBaseError;
exports.ProofGenerationFailed = ProofGenerationFailed;
exports.ProofServiceBaseError = ProofServiceBaseError;
exports.ProofVerificationFailed = ProofVerificationFailed;
exports.PublicKeySchema = PublicKeySchema;
exports.ROOT_DERIVATION_INFO = ROOT_DERIVATION_INFO;
exports.RPCInteractorBaseError = RPCInteractorBaseError;
exports.RagequitAddresslessNoteError = RagequitAddresslessNoteError;
exports.RagequitEventArgsSchema = RagequitEventArgsSchema;
exports.RagequitNoteAlreadyExitedError = RagequitNoteAlreadyExitedError;
exports.RecipientViewingKeyUnregistered = RecipientViewingKeyUnregistered;
exports.RegistrationCheckFailed = RegistrationCheckFailed;
exports.RegistrationDeadlineInPast = RegistrationDeadlineInPast;
exports.RelayFeeExceedsMax = RelayFeeExceedsMax;
exports.RelaySwapsLayoutMismatch = RelaySwapsLayoutMismatch;
exports.RelayerChainDetailsSchema = RelayerChainDetailsSchema;
exports.RelayerInfoSchema = RelayerInfoSchema;
exports.RelayerInteractorBaseError = RelayerInteractorBaseError;
exports.RelayerRejected = RelayerRejected;
exports.RelayerRequestFailed = RelayerRequestFailed;
exports.RelayerYieldWrapperSchema = RelayerYieldWrapperSchema;
exports.ReshieldQuoteMoved = ReshieldQuoteMoved;
exports.RevocableKeyIndexNotFound = RevocableKeyIndexNotFound;
exports.RotationKeyMismatch = RotationKeyMismatch;
exports.SAFE_STORAGE_FILENAME_PATTERN = SAFE_STORAGE_FILENAME_PATTERN;
exports.SCAN_EXPIRY_GRACE_MS = SCAN_EXPIRY_GRACE_MS;
exports.SDK_FEATURES = SDK_FEATURES;
exports.STATE_MAX_DEPTH = STATE_MAX_DEPTH;
exports.STELLAR_KEY_DERIVATION_DATA_KEY = STELLAR_KEY_DERIVATION_DATA_KEY;
exports.STELLAR_KEY_DERIVATION_SEQUENCE = STELLAR_KEY_DERIVATION_SEQUENCE;
exports.STELLAR_ROOT_INFO = STELLAR_ROOT_INFO;
exports.STELLAR_ROOT_SALT = STELLAR_ROOT_SALT;
exports.SignatureSchema = SignatureSchema;
exports.StateInvariantViolation = StateInvariantViolation;
exports.StellarPublicKeySchema = StellarPublicKeySchema;
exports.StellarSignatureSchema = StellarSignatureSchema;
exports.StorageAdapterBaseError = StorageAdapterBaseError;
exports.StorageQuotaError = StorageQuotaError;
exports.SwapAndDepositQuoteFailed = SwapAndDepositQuoteFailed;
exports.SwapQuoteFailed = SwapQuoteFailed;
exports.SwapQuoteMismatch = SwapQuoteMismatch;
exports.SwapQuoteProviderBaseError = SwapQuoteProviderBaseError;
exports.SwapRelayerQuoteSchema = SwapRelayerQuoteSchema;
exports.SwapRouteUnavailable = SwapRouteUnavailable;
exports.SwapStatusFailed = SwapStatusFailed;
exports.SwapValueExceedsRelayerCap = SwapValueExceedsRelayerCap;
exports.TokenIdFieldSchema = TokenIdFieldSchema;
exports.TransactNoteNotActive = TransactNoteNotActive;
exports.TransactOrchestrator = TransactOrchestrator;
exports.TransactedEventArgsSchema = TransactedEventArgsSchema;
exports.TreeGenerationError = TreeGenerationError;
exports.TxHashSchema = TxHashSchema;
exports.UnallowedLiFiAddress = UnallowedLiFiAddress;
exports.UncommittedQuoteSchema = UncommittedQuoteSchema;
exports.UnexpectedDepositCalldata = UnexpectedDepositCalldata;
exports.UnexpectedTransactionTarget = UnexpectedTransactionTarget;
exports.UnexpectedWithdrawCalldata = UnexpectedWithdrawCalldata;
exports.UnreadableStorageFile = UnreadableStorageFile;
exports.UnsupportedChainId = UnsupportedChainId;
exports.ViewingPrivateKeySchema = ViewingPrivateKeySchema;
exports.WITHDRAW_SLIPPAGE_BPS = WITHDRAW_SLIPPAGE_BPS;
exports.WaitForReceiptError = WaitForReceiptError;
exports.WaitForTransactionFailed = WaitForTransactionFailed;
exports.WalletChainMismatch = WalletChainMismatch;
exports.WalletInteractorBaseError = WalletInteractorBaseError;
exports.WalletNoAccountsError = WalletNoAccountsError;
exports.WalletNotAvailable = WalletNotAvailable;
exports.WalletSendTransactionFailed = WalletSendTransactionFailed;
exports.WalletSignTypedDataFailed = WalletSignTypedDataFailed;
exports.WithdrawalRelayParamsSchema = WithdrawalRelayParamsSchema;
exports.WitnessPreparationFailed = WitnessPreparationFailed;
exports.WitnessPreparationService = WitnessPreparationService;
exports.WitnessPreparationServiceError = WitnessPreparationServiceError;
exports.YIELD_BPS_DENOMINATOR = YIELD_BPS_DENOMINATOR;
exports.YIELD_FEED_MAX_PAGES = YIELD_FEED_MAX_PAGES;
exports.YIELD_FEED_PAGE_SIZE = YIELD_FEED_PAGE_SIZE;
exports.YIELD_PPM_DENOMINATOR = YIELD_PPM_DENOMINATOR;
exports.YieldSessionBaseError = YieldSessionBaseError;
exports.YieldTargetNotConfigured = YieldTargetNotConfigured;
exports.assertDecodedPayoutRoutingMatchesQuote = assertDecodedPayoutRoutingMatchesQuote;
exports.assertFeeCommitmentLive = assertFeeCommitmentLive;
exports.assertPointsEpochParams = assertPointsEpochParams;
exports.bigintToHex = bigintToHex;
exports.buildSetAuthPolicyTypedData = buildSetAuthPolicyTypedData;
exports.bytesToBigIntBE = bytesToBigIntBE;
exports.clampToCurve25519 = clampToCurve25519;
exports.cliffOverlap = cliffOverlap;
exports.cohortBpsAt = cohortBpsAt;
exports.computeBatchFees = computeBatchFees;
exports.computeBatchItemFee = computeBatchItemFee;
exports.computePoints = computePoints;
exports.computeYieldEarned = computeYieldEarned;
exports.decodeNoteData = decodeNoteData;
exports.defaultMaxUnderlyingIn = defaultMaxUnderlyingIn;
exports.encodeNoteData = encodeNoteData;
exports.epochParamsFromRateLeaves = epochParamsFromRateLeaves;
exports.hasErrorAmounts = hasErrorAmounts;
exports.inferVettingFeeBps = inferVettingFeeBps;
exports.liveEpochParams = liveEpochParams;
exports.makePaymentRequestSchemas = makePaymentRequestSchemas;
exports.makeRelayerAddressSchemas = makeRelayerAddressSchemas;
exports.makeRelayerChainDetailsSchemas = makeRelayerChainDetailsSchemas;
exports.notePointsForEpoch = notePointsForEpoch;
exports.noteTimestamp = noteTimestamp;
exports.parseCID = parseCID;
exports.parsePaymentRequest = parsePaymentRequest;
exports.planApprovals = planApprovals;
exports.ppmHeadroom = ppmHeadroom;
exports.relayerCapsFromDetails = relayerCapsFromDetails;
exports.selectNotesForFullWithdraw = selectNotesForFullWithdraw;
exports.serializePaymentRequest = serializePaymentRequest;
exports.settleRelayerQuotes = settleRelayerQuotes;
exports.settleTransferRelayerQuotes = settleTransferRelayerQuotes;
exports.settleWithdrawRelayerQuotes = settleWithdrawRelayerQuotes;
exports.sleep = sleep;
exports.utils = utils;
exports.verifyBytesAgainstCID = verifyBytesAgainstCID;
exports.yieldEarnedEventsFromSnapshot = yieldEarnedEventsFromSnapshot;
exports.yieldSwapDepositTargetFor = yieldSwapDepositTargetFor;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map