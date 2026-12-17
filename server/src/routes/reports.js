import { Router } from 'express';
import { requireAuth, requireModerator } from '../auth.js';
import { query, tx } from '../db.js';
import { ah, badRequest, notFound } from '../errors.js';
import { assertIngredients, assertShop } from '../catalog.js';
import { reportSchema, resolveReportSchema } from '../validate.js';

const router = Router();

router.post('/', requireAuth, ah(async (req, res) => {
  const body = reportSchema.parse(req.body);
  if (body.kind === 'error') {
    const { rowCount } = await query("SELECT 1 FROM recipes WHERE id = $1 AND (status = 'approved' OR author_id = $2)", [body.target, req.user.id]);
    if (!rowCount) throw notFound('Recipe not found.');
    await query("INSERT INTO reports (user_id, kind, recipe_id, text) VALUES ($1,'error',$2,$3)", [req.user.id, body.target, body.text]);
  } else {
    await assertIngredients([body.target], 'target');
    await assertShop(body.shop);
    if (body.price == null) {
      const existing = await query('SELECT 1 FROM prices WHERE ingredient_id = $1 AND shop_id = $2', [body.target, body.shop]);
      if (!existing.rowCount) throw badRequest('Include a price for this shop’s first update.');
    }
    await query(
      "INSERT INTO reports (user_id, kind, ingredient_id, shop_id, price, in_stock) VALUES ($1,'availability',$2,$3,$4,$5)",
      [req.user.id, body.target, body.shop, body.price, body.inStock],
    );
  }
  res.status(201).json({ ok: true });
}));

// Moderators apply (update the shop price/stock) or dismiss a report.
router.patch('/:id', requireModerator, ah(async (req, res) => {
  const { action } = resolveReportSchema.parse(req.body);
  const id = Number(req.params.id);
  await tx(async (c) => {
    const { rows: [rp] } = await c.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [Number.isInteger(id) ? id : -1]);
    if (!rp) throw notFound('Report not found.');
    if (rp.status !== 'open') throw badRequest('This report has already been handled.');
    if (action === 'apply' && rp.kind !== 'availability') throw badRequest('Only price and stock updates can be applied.');
    if (action === 'apply') {
      const { rows: [cur] } = await c.query('SELECT price FROM prices WHERE ingredient_id = $1 AND shop_id = $2 FOR UPDATE', [rp.ingredient_id, rp.shop_id]);
      const price = rp.price ?? cur?.price;
      if (price == null) throw badRequest('This update has no price and the shop has no price on record yet.');
      await c.query(
        `INSERT INTO prices (ingredient_id, shop_id, price, in_stock, confirmed) VALUES ($1,$2,$3,$4,campus_today())
         ON CONFLICT (ingredient_id, shop_id) DO UPDATE SET price = EXCLUDED.price, in_stock = EXCLUDED.in_stock, confirmed = campus_today()`,
        [rp.ingredient_id, rp.shop_id, price, rp.in_stock],
      );
    }
    await c.query('UPDATE reports SET status = $2 WHERE id = $1', [rp.id, action === 'apply' ? 'applied' : 'dismissed']);
  });
  res.json({ ok: true });
}));

export default router;
