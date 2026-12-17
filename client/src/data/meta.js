// Appliances, tags, site settings defaults and the sample people.
// Lists marked "editable" are defaults: admins can change them on the Admin page, and the live values
// arrive from the server and replace these in place (see applyCatalog in ingredients.js).

export const APPLIANCES = [
  { id: 'none', name: 'No appliance', sprite: 'hand', blurb: 'Just a bowl and a spoon' },
  { id: 'kettle', name: 'Kettle', sprite: 'kettle', blurb: 'The hostel MVP' },
  { id: 'ricecooker', name: 'Rice cooker', sprite: 'ricecooker', blurb: 'Does way more than rice' },
  { id: 'sandwichmaker', name: 'Sandwich maker', sprite: 'sandwichmaker', blurb: 'Toasties & more' },
  { id: 'pan', name: 'Electric pan', sprite: 'pan', blurb: 'Check hostel rules first', rulesNote: true },
  { id: 'hotplate', name: 'Hot plate', sprite: 'hotplate', blurb: 'A small stove for real cooking', rulesNote: true },
  { id: 'microwave', name: 'Microwave', sprite: 'microwave', blurb: 'Common room only?', rulesNote: true },
  { id: 'airfryer', name: 'Air fryer', sprite: 'airfryer', blurb: 'Crispy without the oil', rulesNote: true },
  { id: 'toaster', name: 'Toaster', sprite: 'toaster', blurb: 'Toast in two minutes' },
  { id: 'blender', name: 'Blender', sprite: 'blender', blurb: 'Shakes, lassi, chutney' },
  { id: 'fridge', name: 'Fridge', sprite: 'fridge', blurb: 'Keeps milk and leftovers' },
];
export const APPLIANCE = Object.fromEntries(APPLIANCES.map((a) => [a.id, a]));

// editable
export const TAGS = [
  'vegetarian', 'high-protein', 'budget', 'quick', 'late-night', 'exam-week',
  'breakfast', 'sweet', 'spicy', 'desi', 'one-pot', 'no-cook', 'kettle-only', 'comfort',
];

// editable
export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Drink', 'Dessert'];

export const USERS = {
  me: { id: 'me', name: 'You', handle: 'you', sprite: 'chefhat', colour: '#ffd35c', hostel: 'Hostel 7', bio: 'Learning to cook one kettle meal at a time.' },
  hamza: { id: 'hamza', name: 'Hamza R.', handle: 'hamza_cooks', sprite: 'pot', colour: '#f4a3a8', hostel: 'Hostel 3', bio: 'Rice cooker evangelist.' },
  ayesha: { id: 'ayesha', name: 'Ayesha K.', handle: 'ayeshabakes', sprite: 'chocolate', colour: '#cfe8f5', hostel: 'Girls Hostel', bio: 'Mug cakes are a personality trait.' },
  bilal: { id: 'bilal', name: 'Bilal S.', handle: 'midnightmaggi', sprite: 'noodles', colour: '#ffe9c2', hostel: 'Hostel 9', bio: 'Noodles at 3am, every exam season.' },
  sana: { id: 'sana', name: 'Sana M.', handle: 'chai_sana', sprite: 'tea', colour: '#d8f0d0', hostel: 'Girls Hostel', bio: 'Chai first, questions later.' },
  usman: { id: 'usman', name: 'Usman A.', handle: 'gymbro_usman', sprite: 'egg', colour: '#e6dcf5', hostel: 'Hostel 5', bio: 'Counting protein, not calories.' },
  zara: { id: 'zara', name: 'Zara T.', handle: 'zara.eats', sprite: 'apple', colour: '#ffd9c7', hostel: 'Girls Hostel', bio: 'No-cook queen.' },
};

// Badges are earned from the numbers on a person's profile (stat), once they reach the goal.
export const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary'];
export const BADGE_STATS = {
  manual: 'Admin award only', cooked: 'Recipes cooked', challenge: 'Challenge recipes cooked',
  lateNight: 'Late-night recipes cooked', breakfast: 'Breakfast recipes cooked',
  appliances: 'Different appliances used', published: 'Recipes published',
  cooksReceived: 'Cooks received', savesReceived: 'Saves received', reviews: 'Reviews posted',
  photoReviews: 'Photo reviews', questions: 'Questions asked', answers: 'Questions answered',
  replies: 'Replies to reviews', likesReceived: 'Likes on reviews and questions',
  priceUpdates: 'Shop updates submitted', ingredients: 'Ingredients added',
};
export const BADGES = [
  { id: 'first', name: 'First Cook', sprite: 'chefhat', desc: 'Tick "I made this!" on a recipe', stat: 'cooked', goal: 1 },
  { id: 'regular', name: 'Hostel Regular', sprite: 'pot', desc: 'Cook 10 recipes', stat: 'cooked', goal: 10 },
  { id: 'kettle', name: 'Challenge Champ', sprite: 'trophy', desc: 'Cook 3 recipes from the weekly challenge', stat: 'challenge', goal: 3 },
  { id: 'night', name: 'Night Owl', sprite: 'moon', desc: 'Cook a late-night recipe', stat: 'lateNight', goal: 1 },
  { id: 'early', name: 'Early Bird', sprite: 'sun', desc: 'Cook a breakfast recipe', stat: 'breakfast', goal: 1 },
  { id: 'allrounder', name: 'All-Rounder', sprite: 'ricecooker', desc: 'Cook with 3 different appliances', stat: 'appliances', goal: 3 },
  { id: 'sharer', name: 'Recipe Sharer', sprite: 'book', desc: 'Get a recipe published', stat: 'published', goal: 1 },
  { id: 'headchef', name: 'Head Chef', sprite: 'medal', desc: 'Get 5 recipes published', stat: 'published', goal: 5 },
  { id: 'loved', name: 'Crowd Pleaser', sprite: 'heart', desc: 'Others cook your recipes 10 times', stat: 'cooksReceived', goal: 10 },
  { id: 'critic', name: 'Kind Critic', sprite: 'star', desc: 'Leave 3 reviews', stat: 'reviews', goal: 3 },
  { id: 'photo', name: 'Food Photographer', sprite: 'camera', desc: 'Add a photo to 3 reviews', stat: 'photoReviews', goal: 3 },
  { id: 'curious', name: 'Curious Cook', sprite: 'question', desc: 'Ask a question on a recipe', stat: 'questions', goal: 1 },
  { id: 'helper', name: 'Helping Hand', sprite: 'hand', desc: 'Answer 3 questions', stat: 'answers', goal: 3 },
  { id: 'scout', name: 'Price Scout', sprite: 'coin', desc: 'Send 3 price or stock updates', stat: 'priceUpdates', goal: 3 },
  { id: 'pioneer', name: 'Pantry Pioneer', sprite: 'jar', desc: 'Add an ingredient that was missing', stat: 'ingredients', goal: 1 },
].map((b) => ({ ...b, rarity: ({
  regular: 'Epic', kettle: 'Rare', allrounder: 'Rare', headchef: 'Epic', loved: 'Legendary',
  photo: 'Rare', helper: 'Rare', scout: 'Rare',
})[b.id] || 'Common' }));

export const badgeProgress = (stats = {}) => (stats.badges ?? BADGES).map((b) => {
  const n = b.stat === 'manual' ? 0 : Math.min(stats[b.stat] || 0, b.goal);
  return { ...b, n, earned: !!b.awarded || n >= b.goal };
});

/** Points for everything a person gives back: cooking 2, sharing a recipe 4, everything else 1. */
export const chefPoints = (s = {}) => (s.cooked || 0) * 2 + (s.reviews || 0) + (s.answers || 0) + (s.published || 0) * 4
  + (s.priceUpdates || 0) + (s.ingredients || 0) + (s.questions || 0);
export const POINTS_PER_LEVEL = 4;
/** A friendly level that grows with points. */
export const chefLevel = (s = {}) => 1 + Math.floor(chefPoints(s) / POINTS_PER_LEVEL);

// editable
export const CHALLENGE = {
  title: 'Kettle-Only Week',
  desc: 'Cook anything using just a kettle, post an "I made this!" photo, and earn the Challenge Champ badge.',
  tag: 'kettle-only',
  ends: '2026-12-10',
  sprite: 'kettle',
  active: true,
};

// editable: shown as a banner on the home page when active.
export const ANNOUNCEMENT = { text: '', active: false };

// editable
export const HOSTELS = [
  'Hostel 1', 'Hostel 2', 'Hostel 3', 'Hostel 4', 'Hostel 5', 'Hostel 6', 'Hostel 7',
  'Hostel 8', 'Hostel 9', 'Hostel 10', 'Hostel 11', 'Hostel 12', 'Girls Hostel', 'Day scholar',
];

// editable: ingredient categories.
export const CATEGORIES = ['Dairy & eggs', 'Bakery', 'Packets', 'Grains', 'Fruit & veg', 'Meat', 'Basics', 'Drinks', 'Spreads', 'Snacks', 'Other'];

// How quantities are written in recipes. grams = weight of one unit (fixed for g and ml).
export const UNITS = [
  { id: 'pc', name: 'piece' }, { id: 'slice', name: 'slice' }, { id: 'g', name: 'grams', grams: 1 }, { id: 'ml', name: 'millilitres', grams: 1 },
  { id: 'tsp', name: 'teaspoon' }, { id: 'tbsp', name: 'tablespoon' }, { id: 'bag', name: 'bag' }, { id: 'bunch', name: 'bunch' },
];
