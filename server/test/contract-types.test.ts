import { expectTypeOf, test } from 'vitest';
import type {
  AddRevisionRequest,
  CreateBlueprintRequest,
  ForkRequest,
  PatchBlueprintRequest,
} from '@repodb/contract';
import type { z } from 'zod';
import type { AddRevisionBody, CreateBlueprintBody, ForkBody, PatchBlueprintBody } from '../src/schemas.js';

test('server Zod input types match @repodb/contract request types', () => {
  expectTypeOf<z.input<typeof CreateBlueprintBody>>().toEqualTypeOf<CreateBlueprintRequest>();
  expectTypeOf<z.input<typeof AddRevisionBody>>().toEqualTypeOf<AddRevisionRequest>();
  expectTypeOf<z.input<typeof ForkBody>>().toEqualTypeOf<ForkRequest>();
  expectTypeOf<z.input<typeof PatchBlueprintBody>>().toEqualTypeOf<PatchBlueprintRequest>();
});
