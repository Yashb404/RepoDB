import { model, Schema } from 'mongoose';

// One document per (limiter, client IP, time window). See middleware/rateLimit.ts.
const rateLimitSchema = new Schema({
  key: { type: String, required: true }, // `${read|write}:${ip}:${windowNumber}`
  count: { type: Number, required: true },
  resetAt: { type: Date, required: true }, // end of the window
});

// Serves: the upsert on {key}. Unique so two first hits in a window cannot create two counters.
rateLimitSchema.index({ key: 1 }, { unique: true });
// Cleanup only. Correctness never depends on it: the window number is part of the key.
rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = model('RateLimit', rateLimitSchema);
