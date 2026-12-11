import { model, Schema, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    githubId: { type: Number, required: true }, // GitHub's numeric id. Logins can be renamed, numeric ids cannot.
    login: { type: String, required: true, maxlength: 39 },
    name: { type: String, default: null, maxlength: 255 },
    avatarUrl: { type: String, default: null }, // Only stored if it starts with https://avatars.githubusercontent.com/
    lastLoginAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// Serves: upsert on every sign-in.
userSchema.index({ githubId: 1 }, { unique: true });

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
