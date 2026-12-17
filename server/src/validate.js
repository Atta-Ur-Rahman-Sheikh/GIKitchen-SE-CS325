import { studentEmailPattern, studentEmailHint } from '../../client/src/lib/studentEmail.js';
import { z } from 'zod';
import { APPLIANCE, SPRITES, UNIT_IDS } from './shared.js';

// Lists admins can edit (hostels, tags, meal types, categories) and catalog ids (ingredients, shops)
// are checked against the database in the routes, not here.
const trimmed = (max, label) => z.string({ invalid_type_error: `${label} must be text.` }).trim().max(max, `${label} must be ${max} characters or fewer.`);
const photo = z.string().max(4_500_000, 'Photo is too large.').nullish();
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colour must be a hex value like #ffd35c.');
const int = (lo, hi, label) => z.coerce.number({ invalid_type_error: `${label} must be a number.` })
  .int(`${label} must be a whole number.`).min(lo, `${label} must be at least ${lo}.`).max(hi, `${label} must be at most ${hi}.`);

export const emailSchema = z.string().trim().toLowerCase()
  .min(1, 'Enter your email.').regex(studentEmailPattern, studentEmailHint);

export const signupSchema = z.object({
  name: trimmed(40, 'Name').min(2, 'Name needs at least 2 characters.'),
  email: emailSchema,
  password: z.string().min(8, 'Password needs at least 8 characters.').max(100, 'Password is too long.'),
  hostel: trimmed(40, 'Hostel').min(1, 'Pick your hostel from the list.'),
  pantry: z.array(z.string()).max(200).optional(),
  appliances: z.array(z.string()).max(20).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});

export const profileSchema = z.object({
  name: trimmed(40, 'Name').min(2, 'Name needs at least 2 characters.').optional(),
  hostel: trimmed(40, 'Hostel').min(1).optional(),
  bio: trimmed(160, 'Bio').optional(),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Unknown avatar icon.').optional(),
  colour: colour.optional(),
});

export const idList = (valid, label) => z.array(z.string()).max(300)
  .transform((ids) => [...new Set(ids)])
  .refine((ids) => ids.every((id) => valid(id)), `Unknown ${label} in the list.`);

export const pantrySchema = z.object({ items: z.array(z.string().max(40)).max(300).transform((ids) => [...new Set(ids)]) });
export const appliancesSchema = z.object({ items: idList((id) => !!APPLIANCE[id] && id !== 'none', 'appliance') });
export const noteSchema = z.object({ text: trimmed(2000, 'Note') });

export const recipeSchema = z.object({
  title: trimmed(60, 'Name').min(3, 'The name needs at least 3 letters.'),
  desc: trimmed(160, 'Description').default(''),
  meal: trimmed(30, 'Meal type').min(1, 'Pick a meal type.'),
  prep: int(0, 180, 'Prep time'),
  cook: int(0, 240, 'Cook time'),
  servings: int(1, 12, 'Portions'),
  skill: int(1, 3, 'Skill').default(1),
  cleanup: int(1, 3, 'Cleanup').default(1),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Unknown icon.').default('pot'),
  colour: colour.default('#ffe9a8'),
  cover: photo,
  appliances: z.array(z.string()).min(1, 'Pick at least one appliance.').max(Object.keys(APPLIANCE).length)
    .refine((a) => a.every((id) => Object.hasOwn(APPLIANCE, id)), 'Unknown appliance.').transform((a) => [...new Set(a)])
    .refine((a) => a.length === 1 || !a.includes('none'), 'Select No appliance on its own.'),
  utensils: z.array(trimmed(40, 'Utensil')).max(15).default([]),
  tags: z.array(z.string().max(30)).max(14).default([]).transform((t) => [...new Set(t)]),
  notes: trimmed(1000, 'Notes').default(''),
  ingredients: z.array(z.object({
    id: z.string().min(1).max(40),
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
  status: z.enum(['approved', 'rejected', 'pending']),
  reason: trimmed(300, 'Reason').optional().default(''),
}).refine((m) => m.status !== 'rejected' || m.reason.length > 0, { message: 'Add a reason so the author knows what to fix.', path: ['reason'] });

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
    target: z.string().min(1).max(40),
    shop: z.string().min(1, 'Pick a shop.').max(40),
    price: z.union([z.literal(''), z.null(), int(0, 100000, 'Price')]).optional().transform((v) => (v === '' || v == null ? null : v)),
    inStock: z.boolean(),
  }),
]);

export const resolveReportSchema = z.object({ action: z.enum(['apply', 'dismiss']) });

// --- Feedback for the team ---
export const feedbackSchema = z.object({
  kind: z.enum(['bug', 'idea', 'other'], { message: 'Pick what kind of note this is.' }),
  text: trimmed(1000, 'Message').min(5, 'Tell us a little more.'),
  page: z.string().max(200).optional().transform((v) => v || null),
  contact: z.string().trim().max(100).optional().transform((v) => v || null),
  device: z.string().max(300).optional().transform((v) => v || null),
});
export const feedbackUpdateSchema = z.object({
  status: z.enum(['open', 'done']).optional(),
  note: z.string().trim().max(300).optional(),
});

// --- Accounts ---
export const passwordChangeSchema = z.object({
  current: z.string().min(1, 'Enter your current password.'),
  next: z.string().min(8, 'New password needs at least 8 characters.').max(100, 'Password is too long.'),
});
export const deleteAccountSchema = z.object({ password: z.string().min(1, 'Enter your password to confirm.') });

// --- Catalog ---
const price = (label) => z.union([z.literal(''), z.null(), int(0, 100000, label)]).optional().transform((v) => (v === '' || v == null ? null : v));
const amount = (label) => z.coerce.number({ invalid_type_error: `${label} must be a number.` }).positive(`${label} must be above 0.`).max(100000, `${label} is too large.`);
const nutrient = (label) => z.union([z.literal(''), z.null(), z.coerce.number().min(0, `${label} can't be negative.`).max(1000, `${label} looks too high (per 100 g).`)])
  .optional().transform((v) => (v === '' || v == null ? null : v));

const ingredientFields = {
  name: trimmed(40, 'Name').min(2, 'Give the ingredient a name.'),
  category: trimmed(30, 'Category').min(1, 'Pick a category.'),
  unit: z.string().refine((u) => UNIT_IDS.has(u), 'Pick a unit.'),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Pick an icon.').default('pot'),
  grams: amount('Weight of one unit').optional(),
  packQty: amount('Pack size').optional(),
  packPrice: price('Pack price'),
};

/** What any student can fill in when adding an ingredient. Shop + price are optional. */
export const ingredientCreateSchema = z.object({
  ...ingredientFields,
  shop: z.string().max(40).nullish(),
  price: price('Price'),
}).refine((i) => !i.shop || i.price != null, { message: 'Add the price at that shop, or leave the shop empty.', path: ['price'] });

export const ingredientUpdateSchema = z.object({
  ...ingredientFields,
  kcal: nutrient('Calories'),
  protein: nutrient('Protein'),
  carbs: nutrient('Carbs'),
  fat: nutrient('Fat'),
  always: z.boolean(),
  status: z.enum(['approved', 'new']),
}).partial(); // only the fields sent are changed

export const mergeSchema = z.object({ into: z.string().min(1, 'Pick the ingredient to keep.') });

export const shopSchema = z.object({
  name: trimmed(40, 'Shop name').min(2, 'Give the shop a name.'),
  where: trimmed(80, 'Location').default(''),
  hours: trimmed(40, 'Hours').default(''),
  sprite: z.string().refine((s) => SPRITES.has(s), 'Pick an icon.').default('shop'),
  active: z.boolean().default(true),
});
export const shopOrderSchema = z.object({ ids: z.array(z.string()).min(1).max(50) });

export const priceSchema = z.object({
  ingredient: z.string().min(1),
  shop: z.string().min(1),
  price: int(0, 100000, 'Price'),
  inStock: z.boolean().default(true),
});

// --- Admin ---
export const userAdminSchema = z.object({
  role: z.enum(['student', 'moderator', 'admin']).optional(),
  suspended: z.boolean().optional(),
});

const list = (label, max = 60) => z.array(trimmed(30, label).min(1, `${label} can't be empty.`)).min(1, `Keep at least one ${label.toLowerCase()}.`).max(max)
  .transform((l) => [...new Set(l)]);

export const SETTING_SCHEMAS = {
  challenge: z.object({
    active: z.boolean(),
    title: trimmed(60, 'Title').min(3, 'Give the challenge a title.'),
    desc: trimmed(240, 'Description').default(''),
    tag: z.string().trim().min(1, 'Pick the tag recipes need.').max(30),
    ends: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick an end date.'),
    sprite: z.string().refine((s) => SPRITES.has(s), 'Pick an icon.'),
  }),
  announcement: z.object({ active: z.boolean(), text: trimmed(200, 'Announcement') })
    .refine((a) => !a.active || a.text.length > 0, { message: 'Write the announcement or switch it off.', path: ['text'] }),
  hostels: list('Hostel'),
  tags: z.array(z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,30}$/, 'Tags use lowercase letters, numbers and dashes.')).min(1).max(40).transform((l) => [...new Set(l)]),
  mealTypes: list('Meal type', 20),
  categories: list('Category', 30),
};
