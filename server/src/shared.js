// Reference data shared with the front end (defaults live in client/src/data).
import { INGREDIENTS, SHOPS } from '../../client/src/data/ingredients.js';
import {
  ANNOUNCEMENT, APPLIANCE, APPLIANCES, CATEGORIES, CHALLENGE, HOSTELS, MEAL_TYPES, TAGS, UNITS,
} from '../../client/src/data/meta.js';
import { SPRITE_NAMES } from '../../client/src/pixel/sprites.js';

export { INGREDIENTS, SHOPS, APPLIANCE, APPLIANCES, UNITS };
export const SPRITES = new Set(SPRITE_NAMES);
export const UNIT_IDS = new Set(UNITS.map((u) => u.id));

/** Site settings an admin can change, with their defaults. */
export const SETTING_DEFAULTS = {
  challenge: CHALLENGE,
  announcement: ANNOUNCEMENT,
  hostels: HOSTELS,
  tags: TAGS,
  mealTypes: MEAL_TYPES,
  categories: CATEGORIES,
};
