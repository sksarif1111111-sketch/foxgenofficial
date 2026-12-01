// Opt-in real-database checks for the Store backend specification. Telegram/email transport is mocked.
// Run: RUN_STORE_DB_TEST=1 bun test src/lib/tests/backend-spec.integration.js
import { mock, test, expect, afterAll } from 'bun:test';
import { createClient } from '@supabase/supabase-js';
const enabled = process.env['RUN_STORE_DB_TEST'] === '1';
const db = createClient(process.env['SUPABASE_URL'] ?? 'http://x', process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? 'x', { auth: { persistSession: false } });
const checked = async q => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };
const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=', 'base64'));
let telegramWorks = true;
const acquireLock = async (key, ttl = 15000) => { await db.from('bot_action_locks').delete().eq('lock_key', key).lt('created_at', new Date(Date.now() - ttl).toISOString()); return !(await db.from('bot_action_locks').insert({ lock_key: key })).error; };
mock.module('../hub.server', () => ({ db, acquireLock, releaseLock: async key => { await db.from('bot_action_locks').delete().eq('lock_key', key); }, botToken: () => 'QA', logActivity: async () => {}, getSettings: async () => ({}), tg: async method => ({ ok: method === 'sendMessage' ? telegramWorks : true }) }));
mock.module('../shop-crm.server', () => ({ kickCrmSync: async () => {}, crmSyncStatus: async () => ({}) }));
const T = enabled ? test : test.skip;
const SECRET = 'QA-SECRET-PASSWORD-' + crypto.randomUUID();
let profile, product, orderIds = [], proofPaths = [];
const quarantine = async () => { if (orderIds.length) await db.from('shop_crm_outbox').update({ sent_at: new Date().toISOString(), last_error: 'qa_fixture' }).in('order_id', orderIds).is('sent_at', null); if (profile) await db.from('shop_crm_entity_outbox').update({ sent_at: new Date().toISOString(), last_error: 'qa_fixture' }).eq('external_id', profile.id).is('sent_at', null); };
const outbox = async id => { const rows = await checked(db.from('shop_crm_outbox').select('payload,created_at').eq('order_id', id).order('created_at')); await quarantine(); return rows; };
const method = async provider => (await checked(db.from('payment_methods').select('*').eq('channel', 'telegram').eq('provider', provider).eq('enabled', true).limit(1)))[0];

const STATUSES = ['awaiting_payment', 'payment_submitted', 'awaiting_email', 'under_review', 'payment_confirmed', 'awaiting_fulfillment', 'delivered', 'cancelled', 'expired', 'rejected'];
// Specification §3 (plus legacy payment_submitted/payment_confirmed rows).
const LEGAL = {
  awaiting_payment: ['under_review', 'awaiting_email', 'cancelled', 'expired', 'awaiting_fulfillment', 'payment_submitted'],
  payment_submitted: ['under_review', 'awaiting_email', 'cancelled', 'expired', 'rejected', 'awaiting_fulfillment'],
  'awaiting_email:unpaid': ['under_review', 'cancelled', 'expired', 'rejected'],
  'awaiting_email:paid': ['awaiting_fulfillment'],
  under_review: ['awaiting_fulfillment', 'rejected'],
  payment_confirmed: ['awaiting_fulfillment', 'delivered'],
  awaiting_fulfillment: ['delivered'],
  delivered: [], cancelled: [], expired: [], rejected: [],
};

T('every legal transition is allowed and every other transition is refused', async () => {
  const cases = [];
  for (const [key, allowed] of Object.entries(LEGAL)) {
    const [from, mode] = key.split(':');
    for (const to of STATUSES) if (to !== from) cases.push({ from, to, paid: mode === 'paid', expected: allowed.includes(to) });
  }
  const results = await Promise.all(cases.map(c => db.rpc('shop_order_transition_allowed', { _from: c.from, _to: c.to, _confirmed: c.paid })));
  results.forEach((r, i) => { expect(r.error).toBeNull(); expect([cases[i].from, cases[i].to, cases[i].paid, r.data]).toEqual([cases[i].from, cases[i].to, cases[i].paid, cases[i].expected]); });
});

T('INR fallback price equals the charge, unpaid orders never reach the CRM, proof enters once per version', async () => {
  const { createOrder, submitPayment, cancelOrder } = await import('../shop.server');
  profile = (await checked(db.from('profiles').insert({ telegram_user_id: -Date.now(), first_name: 'Temporary Spec QA', referral_code: 'QS' + crypto.randomUUID().slice(0, 8) }).select()))[0];
  product = (await checked(db.from('products').insert({ name: 'Temporary Spec QA item', price_usdt: 1.23, price_inr: null, price: 1.23, shop_published: true, requires_buyer_email: false, stock_mode: 'tracked', stock_quantity: 20, min_per_order: 1, max_per_order: 10, is_free: false }).select()))[0];
  await quarantine();
  const upi = await method('upi');
  const rate = Number(await checked(db.rpc('shop_inr_rate')));
  const order = await createOrder({ channel: 'telegram', profileId: profile.id, telegramUserId: profile.telegram_user_id, customerName: 'Spec QA', productId: product.id, quantity: 2, paymentMethodId: upi.id });
  orderIds.push(order.id);
  expect(order.currency).toBe('INR');
  expect(Number(order.total)).toBe(Math.round(Math.round(1.23 * rate * 100) / 100 * 2 * 100) / 100);
  expect((await outbox(order.id)).length).toBe(0);
  const noProof = await db.from('shop_orders').update({ status: 'under_review', payment_reference: 'QA-REF-1' }).eq('id', order.id);
  expect(noProof.error?.message).toContain('ORDER_STATE_CONFLICT');
  const skip = await db.from('shop_orders').update({ status: 'delivered' }).eq('id', order.id);
  expect(skip.error?.message).toContain('ORDER_STATE_CONFLICT');
  await expect(submitPayment(order.id, 'QA-UTR-' + Date.now(), null)).rejects.toThrow('screenshot');
  const path = `orders/${order.id}/${crypto.randomUUID()}.png`;
  await checked(db.storage.from('payment-proofs').upload(path, png, { contentType: 'image/png' })); proofPaths.push(path);
  await submitPayment(order.id, 'QA-UTR-' + Date.now(), `storage:${path}`);
  const rows = await outbox(order.id);
  expect(rows.length).toBeGreaterThanOrEqual(1);
  const versions = rows.map(r => Date.parse(r.payload.order.updated_at));
  versions.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(versions[i]));
  expect(JSON.stringify(rows)).not.toContain('storage:');
  await expect(cancelOrder(order.id, 'customer', 'QA')).rejects.toThrow();
});

T('CRM actions: idempotent replay, concurrent 409, delivered only on real success, one fulfillment row', async () => {
  const crm = await import('../shop-crm-actions.server');
  const key = 'qa:' + crypto.randomUUID();
  const slow = () => new Promise(r => setTimeout(() => r({ status: 200, body: { ok: true, value: 7 } }), 400));
  const [a, b] = await Promise.all([crm.onceForRequest(key, 'qa', slow), new Promise(r => setTimeout(r, 100)).then(() => crm.onceForRequest(key, 'qa', slow))]);
  expect(a.body.value).toBe(7);
  expect([b.status, b.body.code]).toEqual([409, 'REQUEST_IN_PROGRESS']);
  const replay = await crm.onceForRequest(key, 'qa', async () => { throw new Error('must not run twice'); });
  expect([replay.status, replay.body.value, replay.body.replayed]).toEqual([200, 7, true]);
  await db.from('shop_crm_action_requests').delete().eq('request_key', key);

  const orderId = orderIds[0];
  telegramWorks = false;
  const failed = await crm.approveAndDeliver({ order_id: orderId, fields: { account_email: 'buyer@example.com', password: SECRET } });
  expect([failed.status, failed.body.code]).toEqual([409, 'DELIVERY_FAILED']);
  expect((await checked(db.from('shop_orders').select('status').eq('id', orderId).single())).status).toBe('awaiting_fulfillment');
  const direct = await db.from('shop_orders').update({ status: 'delivered' }).eq('id', orderId);
  expect(direct.error?.message).toContain('no delivery channel succeeded');
  telegramWorks = true;
  const delivered = await crm.approveAndDeliver({ order_id: orderId, fields: { account_email: 'buyer@example.com', password: SECRET } });
  expect([delivered.status, delivered.body.status]).toEqual([200, 'delivered']);
  expect((await checked(db.from('shop_fulfillments').select('id').eq('order_id', orderId))).length).toBe(1);
  const jobs = await checked(db.from('shop_delivery_jobs').select('payload,last_error,status,kind').eq('order_id', orderId));
  expect(jobs.filter(j => j.kind === 'delivered').length).toBe(1);
  const rows = await outbox(orderId);
  for (const blob of [JSON.stringify(failed.body), JSON.stringify(delivered.body), JSON.stringify(jobs), JSON.stringify(rows)]) expect(blob).not.toContain(SECRET);
  const resend = await crm.resendDelivery({ order_id: orderId, channels: ['telegram'] });
  expect([resend.status, resend.body]).toEqual([200, expect.objectContaining({ ok: true })]);
});

T('wallet orders are charged atomically, never go negative, and paid orders cannot be cancelled or skip delivery', async () => {
  const { createOrder, cancelOrder } = await import('../shop.server');
  const wallet = await method('wallet');
  await checked(db.rpc('wallet_credit', { _profile_id: profile.id, _amount: 5, _kind: 'adjustment', _note: 'QA fixture', _order_id: null, _actor: 'qa' }));
  const before = Number((await checked(db.from('products').select('stock_quantity').eq('id', product.id).single())).stock_quantity);
  await expect(createOrder({ channel: 'telegram', profileId: profile.id, telegramUserId: profile.telegram_user_id, customerName: 'Spec QA', productId: product.id, quantity: 10, paymentMethodId: wallet.id })).rejects.toThrow();
  expect(Number((await checked(db.from('wallets').select('balance_usd').eq('profile_id', profile.id).single())).balance_usd)).toBe(5);
  expect(Number((await checked(db.from('products').select('stock_quantity').eq('id', product.id).single())).stock_quantity)).toBe(before);
  const order = await createOrder({ channel: 'telegram', profileId: profile.id, telegramUserId: profile.telegram_user_id, customerName: 'Spec QA', productId: product.id, quantity: 2, paymentMethodId: wallet.id });
  orderIds.push(order.id);
  expect(order.status).toBe('awaiting_fulfillment');
  expect(Number((await checked(db.from('wallets').select('balance_usd').eq('profile_id', profile.id).single())).balance_usd)).toBe(Math.round((5 - Number(order.total)) * 100) / 100);
  expect((await outbox(order.id)).length).toBeGreaterThanOrEqual(1);
  await expect(cancelOrder(order.id, 'customer', 'QA')).rejects.toThrow();
  expect((await db.from('shop_orders').update({ status: 'delivered' }).eq('id', order.id)).error?.message).toContain('ORDER_STATE_CONFLICT');
});

T('expired unpaid orders release their stock through the state machine', async () => {
  const { createOrder } = await import('../shop.server');
  const { expireUnpaidOrders } = await import('../marketplace-jobs.server');
  const upi = await method('upi');
  const before = Number((await checked(db.from('products').select('stock_quantity').eq('id', product.id).single())).stock_quantity);
  const order = await createOrder({ channel: 'telegram', profileId: profile.id, telegramUserId: profile.telegram_user_id, customerName: 'Spec QA', productId: product.id, quantity: 1, paymentMethodId: upi.id });
  orderIds.push(order.id);
  await checked(db.from('shop_orders').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('id', order.id));
  await expireUnpaidOrders();
  expect((await checked(db.from('shop_orders').select('status,stock_reserved').eq('id', order.id).single()))).toEqual({ status: 'expired', stock_reserved: false });
  expect(Number((await checked(db.from('products').select('stock_quantity').eq('id', product.id).single())).stock_quantity)).toBe(before);
  expect((await outbox(order.id)).length).toBe(0);
});

T('proof endpoint: 401, 400, 404 and 200 with private headers', async () => {
  process.env['SHOP_CRM_ACTION_KEY'] = 'q'.repeat(40);
  const { Route } = await import('../../routes/api/public/shop/v1/payment-proof/$id');
  const GET = Route.options.server.handlers.GET;
  const call = (id, auth) => GET({ request: new Request('https://x/p', { headers: auth ? { authorization: auth } : {} }), params: { id } });
  const unauth = await call(orderIds[0]);
  expect([unauth.status, (await unauth.json()).code]).toEqual([401, 'UNAUTHORIZED']);
  const bad = await call('nope', `Bearer ${'q'.repeat(40)}`);
  expect([bad.status, (await bad.json()).code]).toEqual([400, 'INVALID_ID']);
  const missing = await call(crypto.randomUUID(), `Bearer ${'q'.repeat(40)}`);
  expect([missing.status, (await missing.json()).code]).toEqual([404, 'PROOF_NOT_FOUND']);
  const okRes = await call(orderIds[0], `Bearer ${'q'.repeat(40)}`);
  expect(okRes.status).toBe(200);
  expect([okRes.headers.get('content-type'), okRes.headers.get('cache-control'), okRes.headers.get('x-content-type-options')]).toEqual(['image/png', 'private, no-store', 'nosniff']);
});

afterAll(async () => {
  if (!enabled) return;
  await quarantine();
  if (orderIds.length) {
    const crmRows = await checked(db.from('crm_orders').select('id,customer_id').in('external_order_id', orderIds.map(id => 'shop:' + id)));
    const crmIds = crmRows.map(o => o.id), customers = crmRows.map(o => o.customer_id).filter(Boolean);
    if (crmIds.length) { await checked(db.from('crm_payments').delete().in('order_id', crmIds)); await checked(db.from('crm_order_items').delete().in('order_id', crmIds)); await checked(db.from('crm_orders').delete().in('id', crmIds)); }
    if (customers.length) await checked(db.from('crm_customers').delete().in('id', customers));
    for (const table of ['shop_crm_outbox', 'shop_delivery_jobs', 'shop_fulfillments', 'shop_order_events', 'shop_coupon_redemptions', 'wallet_transactions']) await checked(db.from(table).delete().in('order_id', orderIds));
    await checked(db.from('shop_order_items').delete().in('order_id', orderIds));
    await checked(db.from('shop_orders').delete().in('id', orderIds));
  }
  if (proofPaths.length) await db.storage.from('payment-proofs').remove(proofPaths);
  if (profile) {
    await checked(db.from('shop_crm_entity_outbox').delete().eq('external_id', profile.id));
    for (const table of ['wallet_transactions', 'wallets', 'shop_bot_sessions']) await checked(db.from(table).delete().eq('profile_id', profile.id));
    await checked(db.from('bot_action_locks').delete().like('lock_key', `%${profile.id}%`));
    await checked(db.from('profiles').delete().eq('id', profile.id));
  }
  if (product) await checked(db.from('products').delete().eq('id', product.id));
});
