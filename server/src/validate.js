import { z } from 'zod';
import { APPLIANCE, HOSTELS, ING, MEAL_TYPES, SHOP, TAGS } from './shared.js';
import { SPRITE_NAMES } from '../../client/src/pixel/sprites.js';

const SPRITES = new Set(SPRITE_NAMES);
const trimmed = (max, label) => z.string({ invalid_type_error: `${label} must be text.` }).trim().max(max, `${label} must be ${max} characters or fewer.`);
const photo = z.string().max(4_500_000, 'Photo is too large.').nullish();
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must be a hex value like #ffd35c.');
const int = (lo, hi, label) => z.coerce.number({ invalid_type_error: `${label} must be a number.` })
  .int(`${label} must be a whole number.`).min(lo, `${label} must be at least ${lo}.`).max(hi, `${label} must be at most ${hi}.`);

export const emailSchema = z.string().trim().toLowerCase()
  .email('Enter a valid email address.')
  .refine((e) => e.endsWith('@giki.edu.pk'), 'Use your GIKI email (ending in @giki.edu.pk).');

export const signupSchema = z.object({
  name: trimmed(40, 'Name').min(2, 'Name needs at least 2 characters.'),
  email: emailSchema,
  password: z.string().min(8, 'Password needs at least 8 characters.').max(100, 'Password is too long.'),
  hostel: z.enum(HOSTELS, { errorMap: () => ({ message: 'Pick your hostel from the list.' }) }),
  pantry: z.array(z.string()).max(200).optional(),
  appliances: z.array(z.string()).max(20).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const profileSchema = z.object({
  name: trimmed(40, 'Name').min(2, 'Name needs at least 2 characters.').optional(),
  hostel: z.enum(HOSTELS).optional(),
  bio: trimmed(160, 'Bio').optional(),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Unknown avatar icon.').optional(),
  colour: colour.optional(),
});

export const idList = (valid, label) => z.array(z.string()).max(300)
  .transform((ids) => [...new Set(ids)])
  .refine((ids) => ids.every((id) => valid(id)), `Unknown ${label} in the list.`);

export const pantrySchema = z.object({ items: idList((id) => !!ING[id], 'ingredient') });
export const appliancesSchema = z.object({ items: idList((id) => !!APPLIANCE[id] && id !== 'none', 'appliance') });
export const noteSchema = z.object({ text: trimmed(2000, 'Note') });

export const recipeSchema = z.object({
  title: trimmed(60, 'Name').min(3, 'The name needs at least 3 letters.'),
  desc: trimmed(160, 'Description').default(''),
  meal: z.enum(MEAL_TYPES, { errorMap: () => ({ message: 'Pick a meal type.' }) }),
  prep: int(0, 180, 'Prep time'),
  cook: int(0, 240, 'Cook time'),
  servings: int(1, 12, 'Portions'),
  skill: int(1, 3, 'Skill').default(1),
  cleanup: int(1, 3, 'Cleanup').default(1),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Unknown icon.').default('pot'),
  colour: colour.default('#ffe9a8'),
  cover: photo,
  appliances: z.array(z.string()).min(1, 'Pick at least one appliance.').max(6)
    .refine((a) => a.every((id) => APPLIANCE[id]), 'Unknown appliance.').transform((a) => [...new Set(a)]),
  utensils: z.array(trimmed(40, 'Utensil')).max(15).default([]),
  tags: z.array(z.string()).max(14).default([]).refine((t) => t.every((x) => TAGS.includes(x)), 'Unknown tag.').transform((t) => [...new Set(t)]),
  notes: trimmed(1000, 'Notes').default(''),
  ingredients: z.array(z.object({
    id: z.string().refine((id) => !!ING[id], 'Unknown ingredient.'),
    qty: z.coerce.number().positive('Every ingredient needs an amount above 0.').max(10000, 'That amount is too large.'),
    note: trimmed(60, 'Ingredient note').nullish(),
    optional: z.boolean().default(false),
  })).min(1, 'Add at least one ingredient.').max(40, 'That is a lot of ingredients (max 40).')
    .refine((list) => new Set(list.map((i) => i.id)).size === list.length, 'Each ingredient should only be listed once.'),
  steps: z.array(z.object({
    text: trimmed(400, 'Step').min(1, 'Steps need some text.'),
    tip: trimmed(200, 'Tip').nullish(),
    photo,
  })).min(1, 'Write at least one step.').max(25, 'Keep it to 25 steps or fewer.'),
});

export const moderateSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reason: trimmed(300, 'Reason').optional().default(''),
}).refine((m) => m.status === 'approved' || m.reason.length > 0, { message: 'A rejection needs a reason.', path: ['reason'] });

export const reviewSchema = z.object({
  stars: int(1, 5, 'Rating'),
  text: trimmed(1000, 'Review').default(''),
  madeIt: z.boolean().default(false),
  photo,
});

export const questionSchema = z.object({ text: trimmed(300, 'Question').min(3, 'Write a question first.') });
export const answerSchema = z.object({ text: trimmed(500, 'Answer').min(1, 'Write a reply first.') });

export const reportSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('error'), target: z.string().min(1), text: trimmed(500, 'Report').min(3, 'Tell us what is wrong.') }),
  z.object({
    kind: z.literal('availability'),
    target: z.string().refine((id) => !!ING[id], 'Unknown ingredient.'),
    shop: z.string().refine((id) => !!SHOP[id], 'Pick a shop.'),
    price: z.union([z.literal(''), z.null(), int(0, 100000, 'Price')]).optional().transform((v) => (v === '' || v == null ? null : v)),
    inStock: z.boolean(),
  }),
]);

export const resolveReportSchema = z.object({ action: z.enum(['apply', 'dismiss']) });
