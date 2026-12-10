import { model, Schema, type InferSchemaType } from 'mongoose';
import { MAX_CHARS, MAX_REVISIONS } from '../limits.js';

const warningSchema = new Schema(
  {
    field: { type: String, required: true }, // schemaSql | seedSql | querySql
    rule: { type: String, required: true },
    line: { type: Number, required: true },
  },
  { _id: false },
);

// Revisions are immutable snapshots: created once, never updated.
const revisionSchema = new Schema(
  {
    blueprintId: { type: Schema.Types.ObjectId, ref: 'Blueprint', required: true },
    rev: { type: Number, required: true, min: 1, max: MAX_REVISIONS },
    schemaSql: { type: String, default: '', maxlength: MAX_CHARS.schemaSql },
    seedSql: { type: String, default: '', maxlength: MAX_CHARS.seedSql },
    querySql: { type: String, default: '', maxlength: MAX_CHARS.querySql },
    message: { type: String, default: '', maxlength: MAX_CHARS.message },
    warnings: { type: [warningSchema], default: [] },
    expiresAt: { type: Date, required: true, immutable: true }, // copied from the blueprint
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Serves: fetch a specific rev, find the max rev (sort rev desc), list history.
// Unique so two concurrent writers cannot both create the same rev; the loser gets E11000 and retries.
revisionSchema.index({ blueprintId: 1, rev: 1 }, { unique: true });
revisionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RevisionDoc = InferSchemaType<typeof revisionSchema>;
export const Revision = model('Revision', revisionSchema);
