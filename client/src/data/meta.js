// Appliances, tags, site settings defaults and the sample people.
// Lists marked "editable" are defaults: admins can change them on the Admin page, and the live values
// arrive from the server and replace these in place (see applyCatalog in ingredients.js).

export const APPLIANCES = [
  { id: 'none', name: 'No appliance', sprite: 'hand', blurb: 'Just a bowl and a spoon' },
  { id: 'kettle', name: 'Kettle', sprite: 'kettle', blurb: 'The hostel MVP' },
  { id: 'ricecooker', name: 'Rice cooker', sprite: 'ricecooker', blurb: 'Does way more than rice' },
  { id: 'sandwichmaker', name: 'Sandwich maker', sprite: 'sandwichmaker', blurb: 'Toasties & more' },
  { id: 'pan', name: 'Electric pan', sprite: 'pan', blurb: 'Check hostel rules first', rulesNote: true },
  { id: 'microwave', name: 'Microwave', sprite: 'microwave', blurb: 'Common room only?', rulesNote: true },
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

export const BADGES = [
  { id: 'first', name: 'First Cook', sprite: 'chefhat', desc: 'Marked your first "I made this!"' },
  { id: 'kettle', name: 'Kettle Wizard', sprite: 'kettle', desc: 'Made 3 kettle-only recipes' },
  { id: 'sharer', name: 'Recipe Sharer', sprite: 'sparkle', desc: 'Published a recipe' },
  { id: 'critic', name: 'Kind Critic', sprite: 'star', desc: 'Left 3 reviews' },
  { id: 'scout', name: 'Price Scout', sprite: 'coin', desc: 'Reported a price or stock update' },
  { id: 'night', name: 'Night Owl', sprite: 'noodles', desc: 'Cooked a late-night recipe' },
];

// editable
export const CHALLENGE = {
  title: 'Kettle-Only Week',
  desc: 'Cook anything using just a kettle, post an "I made this!" photo, and earn the Kettle Wizard badge.',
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
