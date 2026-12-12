import { model, Schema, type InferSchemaType } from 'mongoose';
import { MAX_CHARS } from '../limits.js';

const forkedFromSchema = new Schema(
  {
    slug: { type: String, required: true },
    rev: { type: Number, required: true },
  },
  { _id: false },
);

const blueprintSchema = new Schema(
  {
    slug: { type: String, required: true },
    ownerTokenHash: { type: String, required: true }, // sha256 hex of the owner token; plaintext is never stored
    ownerUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    showAuthor: { type: Boolean, default: false },
    title: { type: String, required: true, maxlength: MAX_CHARS.title },
    latestRev: { type: Number, required: true, min: 1 },
    forkCount: { type: Number, required: true, default: 0, min: 0 },
    forkedFrom: { type: forkedFromSchema, default: null }, // a snapshot; the parent may be deleted later
    expiresAt: { type: Date, required: true, immutable: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Serves: findOne({slug}) on every request. Unique so slug collisions fail loudly (E11000) and we retry.
blueprintSchema.index({ slug: 1 }, { unique: true });
// Serves: GET /api/me/blueprints (user's live blueprints, newest first).
blueprintSchema.index(
  { ownerUserId: 1, createdAt: -1 },
  { partialFilterExpression: { ownerUserId: { $type: 'objectId' } } },
);
// Serves: GET /api/me/activity (recent forks of a user's blueprints).
blueprintSchema.index(
  { 'forkedFrom.slug': 1, createdAt: -1 },
  { partialFilterExpression: { 'forkedFrom.slug': { $type: 'string' } } },
);
// TTL: MongoDB deletes the document once expiresAt passes (the monitor runs about every 60 s).
blueprintSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type BlueprintDoc = InferSchemaType<typeof blueprintSchema>;
export const Blueprint = model('Blueprint', blueprintSchema);
