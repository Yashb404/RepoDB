import { model, Schema, type InferSchemaType } from 'mongoose';

const sessionSchema = new Schema(
  {
    tokenHash: { type: String, required: true }, // sha256 hex of the session cookie value; plaintext is never stored
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true, immutable: true }, // Fixed 14-day TTL, not sliding
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Serves: per-request session lookup on every request carrying the session cookie.
sessionSchema.index({ tokenHash: 1 }, { unique: true });
// Serves: DELETE /api/me (logout everywhere across all devices).
sessionSchema.index({ userId: 1 });
// TTL: MongoDB deletes expired sessions once expiresAt passes.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionDoc = InferSchemaType<typeof sessionSchema>;
export const Session = model('Session', sessionSchema);
