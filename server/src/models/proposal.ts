import { model, Schema, type InferSchemaType } from 'mongoose';
import { MAX_CHARS } from '../limits.js';

const warningSchema = new Schema(
  {
    field: { type: String, enum: ['schemaSql', 'seedSql', 'querySql'], required: true },
    rule: { type: String, required: true },
    line: { type: Number, required: true },
  },
  { _id: false },
);

const proposalSchema = new Schema(
  {
    parentId: { type: Schema.Types.ObjectId, ref: 'Blueprint', required: true },
    number: { type: Number, required: true, min: 1 },
    fromSlug: { type: String, required: true },
    fromRev: { type: Number, required: true, min: 1 },
    baseRev: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, maxlength: MAX_CHARS.title },
    body: { type: String, default: '', maxlength: MAX_CHARS.proposalBody },
    schemaSql: { type: String, default: '', maxlength: MAX_CHARS.schemaSql },
    seedSql: { type: String, default: '', maxlength: MAX_CHARS.seedSql },
    querySql: { type: String, default: '', maxlength: MAX_CHARS.querySql },
    warnings: { type: [warningSchema], default: [] },
    status: { type: String, enum: ['open', 'accepted', 'declined'], default: 'open', required: true },
    acceptedRev: { type: Number, default: null },
    resolvedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Serves: gap-free proposal number allocation and single-proposal lookup.
proposalSchema.index({ parentId: 1, number: 1 }, { unique: true });
// Serves: parent owner's list and open-proposal count/cap checks.
proposalSchema.index({ parentId: 1, status: 1, number: -1 });
// Serves: fork owner's list (?from=<forkSlug>).
proposalSchema.index({ parentId: 1, fromSlug: 1, number: -1 });
// TTL: MongoDB deletes proposals when the parent's expiresAt passes.
proposalSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type ProposalDoc = InferSchemaType<typeof proposalSchema>;
export const Proposal = model('Proposal', proposalSchema);
