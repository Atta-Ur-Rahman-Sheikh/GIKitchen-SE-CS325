// Built-in catalog: the starting data for a fresh database, and what the app shows until the live
// catalog arrives. The live shops, ingredients, prices and settings come from GET /api/bootstrap and
// replace these in place (applyCatalog below), so every import sees the current data.
//
// unit: how quantities are written in recipes ('pc', 'slice', 'g', 'ml', 'tsp', 'tbsp', 'bag', 'bunch')
// grams: weight of one unit, used for nutrition (g/ml units are 1)
// pack: { qty, price } -> what you actually buy; cost per unit = price / qty
// n: nutrition per 100 g { kcal, protein, carbs, fat } (approximate)

export const SHOPS = [
  { id: 'tuck', name: 'Upper General Store', where: 'Upper campus', hours: '8am – 1am', sprite: 'shop' },
  { id: 'store', name: 'Lower General Store', where: 'Lower campus', hours: '9am – 11pm', sprite: 'packet' },
  { id: 'veg', name: 'Fruit & Veg Shop', where: 'Lower campus, next to the store', hours: '10am – 9pm', sprite: 'tomato' },
  { id: 'cafe', name: 'Cafe', where: 'Near the academic block', hours: '8am – 10pm', sprite: 'cup' },
];

const d = (s) => s; // dates kept as ISO strings

const SHOP_IDS = new Set(SHOPS.map((s) => s.id));

export const INGREDIENTS = [
  { id: 'egg', name: 'Egg', sprite: 'egg', cat: 'Dairy & eggs', unit: 'pc', grams: 50, pack: { qty: 12, price: 420 }, n: { kcal: 143, protein: 13, carbs: 1, fat: 10 }, at: [['tuck', 480, d('2026-11-28'), true], ['store', 420, d('2026-11-30'), true]] },
  { id: 'bread', name: 'Bread', sprite: 'bread', cat: 'Bakery', unit: 'slice', grams: 25, pack: { qty: 10, price: 200 }, n: { kcal: 265, protein: 9, carbs: 49, fat: 3 }, at: [['tuck', 220, d('2026-11-25'), true]] },
  { id: 'noodles', name: 'Instant noodles', sprite: 'noodles', cat: 'Packets', unit: 'pc', grams: 70, pack: { qty: 1, price: 80 }, n: { kcal: 440, protein: 9, carbs: 60, fat: 18 }, at: [['tuck', 85, d('2026-12-02'), true], ['store', 80, d('2026-11-29'), true]] },
  { id: 'rice', name: 'Rice', sprite: 'rice', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 1000, price: 400 }, n: { kcal: 365, protein: 7, carbs: 80, fat: 1 }, at: [['store', 400, d('2026-11-20'), true]] },
  { id: 'daal', name: 'Masoor daal', sprite: 'daal', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 1000, price: 450 }, n: { kcal: 350, protein: 25, carbs: 60, fat: 1 }, at: [['store', 450, d('2026-11-18'), true]] },
  { id: 'chana', name: 'Boiled chickpeas (tin)', sprite: 'chana', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 400, price: 320 }, n: { kcal: 164, protein: 9, carbs: 27, fat: 3 }, at: [['store', 320, d('2026-11-27'), true]] },
  { id: 'oats', name: 'Oats', sprite: 'oats', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 500, price: 550 }, n: { kcal: 389, protein: 17, carbs: 66, fat: 7 }, at: [['store', 550, d('2026-11-22'), true]] },
  { id: 'potato', name: 'Potato', sprite: 'potato', cat: 'Fruit & veg', unit: 'pc', grams: 150, pack: { qty: 7, price: 150 }, n: { kcal: 77, protein: 2, carbs: 17, fat: 0 }, at: [['veg', 150, d('2026-12-01'), true]] },
  { id: 'tomato', name: 'Tomato', sprite: 'tomato', cat: 'Fruit & veg', unit: 'pc', grams: 100, pack: { qty: 10, price: 200 }, n: { kcal: 18, protein: 1, carbs: 4, fat: 0 }, at: [['veg', 200, d('2026-12-02'), true]] },
  { id: 'onion', name: 'Onion', sprite: 'onion', cat: 'Fruit & veg', unit: 'pc', grams: 100, pack: { qty: 10, price: 180 }, n: { kcal: 40, protein: 1, carbs: 9, fat: 0 }, at: [['veg', 180, d('2026-12-02'), true], ['store', 200, d('2026-11-26'), false]] },
  { id: 'garlic', name: 'Garlic', sprite: 'garlic', cat: 'Fruit & veg', unit: 'pc', grams: 5, pack: { qty: 20, price: 60 }, n: { kcal: 149, protein: 6, carbs: 33, fat: 0 }, at: [['veg', 60, d('2026-11-30'), true]] },
  { id: 'chilli', name: 'Green chilli', sprite: 'chilli', cat: 'Fruit & veg', unit: 'pc', grams: 5, pack: { qty: 20, price: 40 }, n: { kcal: 40, protein: 2, carbs: 9, fat: 0 }, at: [['veg', 40, d('2026-12-02'), true]] },
  { id: 'coriander', name: 'Fresh coriander', sprite: 'coriander', cat: 'Fruit & veg', unit: 'bunch', grams: 30, pack: { qty: 1, price: 30 }, n: { kcal: 23, protein: 2, carbs: 4, fat: 0 }, at: [['veg', 30, d('2026-12-02'), true]] },
  { id: 'lemon', name: 'Lemon', sprite: 'lemon', cat: 'Fruit & veg', unit: 'pc', grams: 60, pack: { qty: 4, price: 120 }, n: { kcal: 29, protein: 1, carbs: 9, fat: 0 }, at: [['veg', 120, d('2026-11-29'), true]] },
  { id: 'cucumber', name: 'Cucumber', sprite: 'cucumber', cat: 'Fruit & veg', unit: 'pc', grams: 150, pack: { qty: 4, price: 160 }, n: { kcal: 15, protein: 1, carbs: 4, fat: 0 }, at: [['veg', 160, d('2026-11-28'), true]] },
  { id: 'banana', name: 'Banana', sprite: 'banana', cat: 'Fruit & veg', unit: 'pc', grams: 120, pack: { qty: 12, price: 240 }, n: { kcal: 89, protein: 1, carbs: 23, fat: 0 }, at: [['veg', 240, d('2026-12-01'), true], ['tuck', 300, d('2026-11-27'), true]] },
  { id: 'apple', name: 'Apple', sprite: 'apple', cat: 'Fruit & veg', unit: 'pc', grams: 180, pack: { qty: 6, price: 400 }, n: { kcal: 52, protein: 0, carbs: 14, fat: 0 }, at: [['veg', 400, d('2026-11-30'), true]] },
  { id: 'peas', name: 'Frozen peas', sprite: 'peas', cat: 'Fruit & veg', unit: 'g', grams: 1, pack: { qty: 400, price: 350 }, n: { kcal: 81, protein: 5, carbs: 14, fat: 0 }, at: [['store', 350, d('2026-11-15'), false]] },
  { id: 'cheese', name: 'Cheese slice', sprite: 'cheese', cat: 'Dairy & eggs', unit: 'slice', grams: 20, pack: { qty: 10, price: 600 }, n: { kcal: 350, protein: 20, carbs: 2, fat: 28 }, at: [['store', 600, d('2026-11-28'), true]] },
  { id: 'milk', name: 'Milk', sprite: 'milk', cat: 'Dairy & eggs', unit: 'ml', grams: 1, pack: { qty: 1000, price: 230 }, n: { kcal: 61, protein: 3, carbs: 5, fat: 3 }, at: [['tuck', 240, d('2026-12-02'), true], ['store', 230, d('2026-12-01'), true]] },
  { id: 'yogurt', name: 'Yogurt', sprite: 'yogurt', cat: 'Dairy & eggs', unit: 'g', grams: 1, pack: { qty: 500, price: 150 }, n: { kcal: 61, protein: 4, carbs: 5, fat: 3 }, at: [['store', 150, d('2026-12-01'), true]] },
  { id: 'butter', name: 'Butter', sprite: 'butter', cat: 'Dairy & eggs', unit: 'tbsp', grams: 14, pack: { qty: 14, price: 400 }, n: { kcal: 717, protein: 1, carbs: 0, fat: 81 }, at: [['store', 400, d('2026-11-24'), true]] },
  { id: 'chicken', name: 'Boiled chicken (shredded)', sprite: 'drumstick', cat: 'Meat', unit: 'g', grams: 1, pack: { qty: 250, price: 380 }, n: { kcal: 165, protein: 31, carbs: 0, fat: 4 }, at: [['cafe', 380, d('2026-11-26'), true]] },
  { id: 'oil', name: 'Cooking oil', sprite: 'oil', cat: 'Basics', unit: 'tbsp', grams: 14, pack: { qty: 70, price: 600 }, n: { kcal: 884, protein: 0, carbs: 0, fat: 100 }, at: [['store', 600, d('2026-11-10'), true]] },
  { id: 'salt', name: 'Salt', sprite: 'salt', cat: 'Basics', unit: 'tsp', grams: 6, pack: { qty: 160, price: 60 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 60, d('2026-11-10'), true], ['tuck', 70, d('2026-11-20'), true]] },
  { id: 'redchilli', name: 'Red chilli powder', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 3, pack: { qty: 65, price: 300 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 300, d('2026-11-10'), true]] },
  { id: 'turmeric', name: 'Turmeric', sprite: 'turmeric', cat: 'Basics', unit: 'tsp', grams: 3, pack: { qty: 65, price: 250 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 250, d('2026-11-10'), true]] },
  { id: 'chaatmasala', name: 'Chaat masala', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 3, pack: { qty: 33, price: 200 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 200, d('2026-11-12'), true]] },
  { id: 'sugar', name: 'Sugar', sprite: 'sugar', cat: 'Basics', unit: 'tsp', grams: 4, pack: { qty: 250, price: 170 }, n: { kcal: 387, protein: 0, carbs: 100, fat: 0 }, at: [['store', 170, d('2026-11-14'), true], ['tuck', 190, d('2026-11-21'), true]] },
  { id: 'tea', name: 'Tea leaves', sprite: 'tea', cat: 'Drinks', unit: 'tsp', grams: 2, pack: { qty: 100, price: 500 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['tuck', 500, d('2026-11-30'), true]] },
  { id: 'coffee', name: 'Instant coffee', sprite: 'coffee', cat: 'Drinks', unit: 'tsp', grams: 2, pack: { qty: 25, price: 450 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 450, d('2026-11-23'), true]] },
  { id: 'honey', name: 'Honey', sprite: 'honey', cat: 'Spreads', unit: 'tbsp', grams: 21, pack: { qty: 12, price: 600 }, n: { kcal: 304, protein: 0, carbs: 82, fat: 0 }, at: [['store', 600, d('2026-11-19'), true]] },
  { id: 'peanutbutter', name: 'Peanut butter', sprite: 'peanutbutter', cat: 'Spreads', unit: 'tbsp', grams: 16, pack: { qty: 21, price: 900 }, n: { kcal: 588, protein: 25, carbs: 20, fat: 50 }, at: [['store', 900, d('2026-11-25'), true]] },
  { id: 'jam', name: 'Jam', sprite: 'jam', cat: 'Spreads', unit: 'tbsp', grams: 20, pack: { qty: 22, price: 500 }, n: { kcal: 250, protein: 0, carbs: 63, fat: 0 }, at: [['store', 500, d('2026-11-25'), true]] },
  { id: 'ketchup', name: 'Ketchup', sprite: 'ketchup', cat: 'Spreads', unit: 'tbsp', grams: 17, pack: { qty: 29, price: 350 }, n: { kcal: 112, protein: 1, carbs: 26, fat: 0 }, at: [['tuck', 350, d('2026-11-28'), true]] },
  { id: 'soysauce', name: 'Soy sauce', sprite: 'soysauce', cat: 'Spreads', unit: 'tbsp', grams: 16, pack: { qty: 20, price: 300 }, n: { kcal: 53, protein: 8, carbs: 5, fat: 0 }, at: [['store', 300, d('2026-11-16'), true]] },
  { id: 'chocolate', name: 'Chocolate bar', sprite: 'chocolate', cat: 'Snacks', unit: 'pc', grams: 40, pack: { qty: 1, price: 150 }, n: { kcal: 535, protein: 7, carbs: 59, fat: 30 }, at: [['tuck', 150, d('2026-12-02'), true]] },
  { id: 'biscuits', name: 'Biscuits', sprite: 'biscuits', cat: 'Snacks', unit: 'pc', grams: 60, pack: { qty: 1, price: 60 }, n: { kcal: 480, protein: 6, carbs: 68, fat: 20 }, at: [['tuck', 60, d('2026-12-02'), true]] },
  { id: 'atta', name: 'Wheat flour (atta)', sprite: 'flour', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 1000, price: 140 }, n: { kcal: 340, protein: 12, carbs: 72, fat: 2 }, at: [['store', 140, d('2026-12-05'), true]] },
  { id: 'besan', name: 'Gram flour (besan)', sprite: 'flour', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 500, price: 220 }, n: { kcal: 387, protein: 22, carbs: 58, fat: 7 }, at: [['store', 220, d('2026-12-05'), true]] },
  { id: 'sooji', name: 'Semolina (sooji)', sprite: 'flour', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 500, price: 130 }, n: { kcal: 360, protein: 13, carbs: 73, fat: 1 }, at: [['store', 130, d('2026-12-05'), true]] },
  { id: 'cornflour', name: 'Cornflour', sprite: 'flour', cat: 'Basics', unit: 'tbsp', grams: 8, pack: { qty: 31, price: 150 }, n: { kcal: 381, protein: 0, carbs: 91, fat: 0 }, at: [['store', 150, d('2026-12-05'), true]] },
  { id: 'moongdaal', name: 'Moong daal', sprite: 'daal', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 1000, price: 420 }, n: { kcal: 347, protein: 24, carbs: 63, fat: 1 }, at: [['store', 420, d('2026-12-05'), true]] },
  { id: 'chanadaal', name: 'Chana daal', sprite: 'daal', cat: 'Grains', unit: 'g', grams: 1, pack: { qty: 1000, price: 320 }, n: { kcal: 360, protein: 22, carbs: 61, fat: 5 }, at: [['store', 320, d('2026-12-05'), true]] },
  { id: 'seviyan', name: 'Vermicelli (seviyan)', sprite: 'noodles', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 200, price: 120 }, n: { kcal: 350, protein: 11, carbs: 75, fat: 1 }, at: [['store', 120, d('2026-12-05'), true]] },
  { id: 'pasta', name: 'Macaroni', sprite: 'noodles', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 400, price: 300 }, n: { kcal: 371, protein: 13, carbs: 75, fat: 1 }, at: [['store', 300, d('2026-12-05'), true]] },
  { id: 'cornflakes', name: 'Cornflakes', sprite: 'cereal', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 250, price: 450 }, n: { kcal: 378, protein: 7, carbs: 84, fat: 1 }, at: [['store', 450, d('2026-12-05'), true], ['tuck', 480, d('2026-12-05'), true]] },
  { id: 'rajma', name: 'Red beans (tin)', sprite: 'chana', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 400, price: 350 }, n: { kcal: 110, protein: 8, carbs: 20, fat: 0 }, at: [['store', 350, d('2026-12-05'), true]] },
  { id: 'bakedbeans', name: 'Baked beans (tin)', sprite: 'chana', cat: 'Packets', unit: 'g', grams: 1, pack: { qty: 400, price: 450 }, n: { kcal: 94, protein: 5, carbs: 17, fat: 0 }, at: [['store', 450, d('2026-12-05'), false]] },
  { id: 'custard', name: 'Custard powder', sprite: 'packet', cat: 'Packets', unit: 'tbsp', grams: 10, pack: { qty: 30, price: 300 }, n: { kcal: 360, protein: 0, carbs: 88, fat: 0 }, at: [['store', 300, d('2026-12-05'), true]] },
  { id: 'tuna', name: 'Tuna (tin)', sprite: 'packet', cat: 'Meat', unit: 'g', grams: 1, pack: { qty: 185, price: 800 }, n: { kcal: 190, protein: 26, carbs: 0, fat: 9 }, at: [['store', 800, d('2026-12-05'), true]] },
  { id: 'sausage', name: 'Chicken sausages', sprite: 'drumstick', cat: 'Meat', unit: 'pc', grams: 34, pack: { qty: 10, price: 650 }, n: { kcal: 250, protein: 12, carbs: 5, fat: 20 }, at: [['store', 650, d('2026-12-05'), true]] },
  { id: 'chickenboneless', name: 'Chicken boneless (raw)', sprite: 'drumstick', cat: 'Meat', unit: 'g', grams: 1, pack: { qty: 500, price: 650 }, n: { kcal: 165, protein: 31, carbs: 0, fat: 4 }, at: [['store', 650, d('2026-12-05'), false]] },
  { id: 'cream', name: 'Cream', sprite: 'milk', cat: 'Dairy & eggs', unit: 'ml', grams: 1, pack: { qty: 200, price: 250 }, n: { kcal: 195, protein: 2, carbs: 4, fat: 19 }, at: [['store', 250, d('2026-12-05'), true]] },
  { id: 'milkpowder', name: 'Milk powder', sprite: 'milk', cat: 'Dairy & eggs', unit: 'tbsp', grams: 8, pack: { qty: 48, price: 1100 }, n: { kcal: 500, protein: 26, carbs: 38, fat: 27 }, at: [['store', 1100, d('2026-12-05'), true]] },
  { id: 'teawhitener', name: 'Tea whitener', sprite: 'milk', cat: 'Dairy & eggs', unit: 'ml', grams: 1, pack: { qty: 1000, price: 270 }, n: { kcal: 70, protein: 1, carbs: 7, fat: 4 }, at: [['tuck', 280, d('2026-12-05'), true], ['store', 270, d('2026-12-05'), true]] },
  { id: 'ghee', name: 'Ghee', sprite: 'oil', cat: 'Basics', unit: 'tbsp', grams: 13, pack: { qty: 77, price: 650 }, n: { kcal: 900, protein: 0, carbs: 0, fat: 100 }, at: [['store', 650, d('2026-12-05'), true]] },
  { id: 'blackpepper', name: 'Black pepper', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 2.5, pack: { qty: 20, price: 350 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 350, d('2026-12-05'), true]] },
  { id: 'cumin', name: 'Cumin seeds (zeera)', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 2, pack: { qty: 25, price: 250 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 250, d('2026-12-05'), true]] },
  { id: 'garammasala', name: 'Garam masala', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 2.5, pack: { qty: 20, price: 200 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 200, d('2026-12-05'), true]] },
  { id: 'dhaniapowder', name: 'Coriander powder', sprite: 'spice', cat: 'Basics', unit: 'tsp', grams: 2, pack: { qty: 25, price: 150 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 150, d('2026-12-05'), true]] },
  { id: 'cardamom', name: 'Green cardamom (elaichi)', sprite: 'spice', cat: 'Basics', unit: 'pc', grams: 0.2, pack: { qty: 250, price: 600 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 600, d('2026-12-05'), true]] },
  { id: 'gingergarlic', name: 'Ginger garlic paste', sprite: 'jar', cat: 'Basics', unit: 'tsp', grams: 5, pack: { qty: 64, price: 350 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 350, d('2026-12-05'), true]] },
  { id: 'biryanimasala', name: 'Biryani masala (packet)', sprite: 'packet', cat: 'Basics', unit: 'pc', grams: 50, pack: { qty: 1, price: 140 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 140, d('2026-12-05'), true]] },
  { id: 'karahimasala', name: 'Karahi masala (packet)', sprite: 'packet', cat: 'Basics', unit: 'pc', grams: 50, pack: { qty: 1, price: 140 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 140, d('2026-12-05'), true]] },
  { id: 'vinegar', name: 'Vinegar', sprite: 'bottle', cat: 'Basics', unit: 'tbsp', grams: 15, pack: { qty: 53, price: 200 }, n: { kcal: 18, protein: 0, carbs: 0, fat: 0 }, at: [['store', 200, d('2026-12-05'), true]] },
  { id: 'mayo', name: 'Mayonnaise', sprite: 'jar', cat: 'Spreads', unit: 'tbsp', grams: 14, pack: { qty: 35, price: 520 }, n: { kcal: 680, protein: 1, carbs: 1, fat: 75 }, at: [['store', 520, d('2026-12-05'), true], ['tuck', 550, d('2026-12-05'), true]] },
  { id: 'chillisauce', name: 'Chilli garlic sauce', sprite: 'ketchup', cat: 'Spreads', unit: 'tbsp', grams: 17, pack: { qty: 47, price: 450 }, n: { kcal: 100, protein: 1, carbs: 22, fat: 0 }, at: [['store', 450, d('2026-12-05'), true]] },
  { id: 'chocspread', name: 'Chocolate spread', sprite: 'jar', cat: 'Spreads', unit: 'tbsp', grams: 19, pack: { qty: 18, price: 1300 }, n: { kcal: 540, protein: 6, carbs: 57, fat: 31 }, at: [['store', 1300, d('2026-12-05'), true]] },
  { id: 'ginger', name: 'Ginger', sprite: 'garlic', cat: 'Fruit & veg', unit: 'g', grams: 1, pack: { qty: 250, price: 200 }, n: { kcal: 80, protein: 2, carbs: 18, fat: 1 }, at: [['veg', 200, d('2026-12-05'), true]] },
  { id: 'mint', name: 'Fresh mint', sprite: 'leaf', cat: 'Fruit & veg', unit: 'bunch', grams: 30, pack: { qty: 1, price: 30 }, n: { kcal: 44, protein: 3, carbs: 8, fat: 1 }, at: [['veg', 30, d('2026-12-05'), true]] },
  { id: 'spinach', name: 'Spinach (palak)', sprite: 'leaf', cat: 'Fruit & veg', unit: 'bunch', grams: 250, pack: { qty: 1, price: 60 }, n: { kcal: 23, protein: 3, carbs: 4, fat: 0 }, at: [['veg', 60, d('2026-12-05'), true]] },
  { id: 'cabbage', name: 'Cabbage', sprite: 'leaf', cat: 'Fruit & veg', unit: 'pc', grams: 900, pack: { qty: 1, price: 150 }, n: { kcal: 25, protein: 1, carbs: 6, fat: 0 }, at: [['veg', 150, d('2026-12-05'), true]] },
  { id: 'cauliflower', name: 'Cauliflower', sprite: 'leaf', cat: 'Fruit & veg', unit: 'pc', grams: 600, pack: { qty: 1, price: 150 }, n: { kcal: 25, protein: 2, carbs: 5, fat: 0 }, at: [['veg', 150, d('2026-12-05'), true]] },
  { id: 'carrot', name: 'Carrot', sprite: 'salad', cat: 'Fruit & veg', unit: 'pc', grams: 80, pack: { qty: 12, price: 150 }, n: { kcal: 41, protein: 1, carbs: 10, fat: 0 }, at: [['veg', 150, d('2026-12-05'), true]] },
  { id: 'capsicum', name: 'Capsicum (shimla mirch)', sprite: 'chilli', cat: 'Fruit & veg', unit: 'pc', grams: 150, pack: { qty: 3, price: 200 }, n: { kcal: 20, protein: 1, carbs: 5, fat: 0 }, at: [['veg', 200, d('2026-12-05'), true]] },
  { id: 'orange', name: 'Orange (kinnow)', sprite: 'lemon', cat: 'Fruit & veg', unit: 'pc', grams: 150, pack: { qty: 12, price: 400 }, n: { kcal: 47, protein: 1, carbs: 12, fat: 0 }, at: [['veg', 400, d('2026-12-05'), true]] },
  { id: 'guava', name: 'Guava', sprite: 'apple', cat: 'Fruit & veg', unit: 'pc', grams: 120, pack: { qty: 6, price: 250 }, n: { kcal: 68, protein: 3, carbs: 14, fat: 1 }, at: [['veg', 250, d('2026-12-05'), true]] },
  { id: 'dates', name: 'Dates (khajoor)', sprite: 'jar', cat: 'Fruit & veg', unit: 'g', grams: 1, pack: { qty: 500, price: 600 }, n: { kcal: 282, protein: 2, carbs: 75, fat: 0 }, at: [['store', 600, d('2026-12-05'), true]] },
  { id: 'peanuts', name: 'Roasted peanuts', sprite: 'packet', cat: 'Snacks', unit: 'g', grams: 1, pack: { qty: 250, price: 300 }, n: { kcal: 585, protein: 24, carbs: 21, fat: 50 }, at: [['tuck', 300, d('2026-12-05'), true]] },
  { id: 'chips', name: 'Crisps', sprite: 'chips', cat: 'Snacks', unit: 'pc', grams: 30, pack: { qty: 1, price: 70 }, n: { kcal: 536, protein: 7, carbs: 53, fat: 35 }, at: [['tuck', 70, d('2026-12-05'), true], ['store', 70, d('2026-12-05'), true]] },
  { id: 'nimko', name: 'Nimko', sprite: 'chips', cat: 'Snacks', unit: 'g', grams: 1, pack: { qty: 150, price: 150 }, n: { kcal: 500, protein: 14, carbs: 45, fat: 30 }, at: [['tuck', 150, d('2026-12-05'), true]] },
  { id: 'rusk', name: 'Rusk', sprite: 'biscuits', cat: 'Bakery', unit: 'pc', grams: 12, pack: { qty: 25, price: 250 }, n: { kcal: 410, protein: 12, carbs: 72, fat: 8 }, at: [['store', 250, d('2026-12-05'), true]] },
  { id: 'paratha', name: 'Frozen paratha', sprite: 'bread', cat: 'Bakery', unit: 'pc', grams: 80, pack: { qty: 5, price: 350 }, n: { kcal: 300, protein: 6, carbs: 40, fat: 13 }, at: [['store', 350, d('2026-12-05'), true]] },
  { id: 'roti', name: 'Tandoor roti', sprite: 'bread', cat: 'Bakery', unit: 'pc', grams: 100, pack: { qty: 1, price: 30 }, n: { kcal: 270, protein: 9, carbs: 55, fat: 1 }, at: [['cafe', 30, d('2026-12-05'), true]] },
  { id: 'bun', name: 'Burger bun', sprite: 'bread', cat: 'Bakery', unit: 'pc', grams: 60, pack: { qty: 4, price: 180 }, n: { kcal: 280, protein: 9, carbs: 50, fat: 4 }, at: [['store', 180, d('2026-12-05'), true]] },
  { id: 'brownbread', name: 'Brown bread', sprite: 'bread', cat: 'Bakery', unit: 'slice', grams: 25, pack: { qty: 16, price: 250 }, n: { kcal: 250, protein: 10, carbs: 45, fat: 3 }, at: [['store', 250, d('2026-12-05'), true]] },
  { id: 'cola', name: 'Soft drink (500 ml)', sprite: 'bottle', cat: 'Drinks', unit: 'ml', grams: 1, pack: { qty: 500, price: 120 }, n: { kcal: 42, protein: 0, carbs: 11, fat: 0 }, at: [['tuck', 120, d('2026-12-05'), true], ['store', 120, d('2026-12-05'), true]] },
  { id: 'juice', name: 'Juice (carton)', sprite: 'juice', cat: 'Drinks', unit: 'ml', grams: 1, pack: { qty: 1000, price: 300 }, n: { kcal: 50, protein: 0, carbs: 12, fat: 0 }, at: [['tuck', 320, d('2026-12-05'), true], ['store', 300, d('2026-12-05'), true]] },
  { id: 'roohafza', name: 'Rooh Afza', sprite: 'bottle', cat: 'Drinks', unit: 'tbsp', grams: 20, pack: { qty: 40, price: 500 }, n: { kcal: 280, protein: 0, carbs: 70, fat: 0 }, at: [['store', 500, d('2026-12-05'), true]] },
  { id: 'teabags', name: 'Tea bags', sprite: 'tea', cat: 'Drinks', unit: 'pc', grams: 2, pack: { qty: 100, price: 900 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 900, d('2026-12-05'), true]] },
  { id: 'greentea', name: 'Green tea bags', sprite: 'tea', cat: 'Drinks', unit: 'pc', grams: 2, pack: { qty: 25, price: 350 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [['store', 350, d('2026-12-05'), true], ['cafe', 380, d('2026-12-05'), true]] },
  { id: 'water', name: 'Water', sprite: 'water', cat: 'Basics', unit: 'ml', grams: 1, pack: { qty: 1000, price: 0 }, n: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, at: [], always: true },
].map((i) => ({
  ...i,
  at: i.at.filter(([shop]) => SHOP_IDS.has(shop)).map(([shop, price, confirmed, inStock]) => ({ shop, price, confirmed, inStock })),
}));

export const ING = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i]));
export const SHOP = Object.fromEntries(SHOPS.map((s) => [s.id, s]));

const replaceArray = (arr, items) => { arr.splice(0, arr.length, ...items); };
const replaceObject = (obj, entries) => { for (const k of Object.keys(obj)) delete obj[k]; Object.assign(obj, entries); };

/**
 * Swap in the live catalog from the server: { ingredients, shops, prices, settings }.
 * Ingredients keep the shape used everywhere: { id, name, sprite, cat, unit, grams, pack, n, at, always, status, addedBy }.
 * n (nutrition) or pack.price can be null for ingredients students added without those details.
 */
export function applyCatalog(catalog, lists) {
  if (!catalog) return;
  const shops = (catalog.shops || []).map((s) => ({ ...s }));
  replaceArray(SHOPS, shops);
  replaceObject(SHOP, Object.fromEntries(shops.map((s) => [s.id, s])));
  const open = new Set(shops.filter((s) => s.active !== false).map((s) => s.id));
  const at = {};
  for (const r of catalog.prices || []) {
    if (open.has(r.shop)) (at[r.ingredient] ||= []).push({ shop: r.shop, price: r.price, confirmed: r.confirmed, inStock: r.inStock });
  }
  const ings = (catalog.ingredients || []).map((i) => ({ ...i, at: at[i.id] || [] }));
  replaceArray(INGREDIENTS, ings);
  replaceObject(ING, Object.fromEntries(ings.map((i) => [i.id, i])));

  // Editable lists and settings (passed in from meta.js to avoid a circular import).
  const st = catalog.settings || {};
  if (lists) {
    if (st.tags) replaceArray(lists.TAGS, st.tags);
    if (st.mealTypes) replaceArray(lists.MEAL_TYPES, st.mealTypes);
    if (st.hostels) replaceArray(lists.HOSTELS, st.hostels);
    if (st.categories) replaceArray(lists.CATEGORIES, st.categories);
    if (st.challenge) replaceObject(lists.CHALLENGE, st.challenge);
    if (st.announcement) replaceObject(lists.ANNOUNCEMENT, st.announcement);
  }
}
