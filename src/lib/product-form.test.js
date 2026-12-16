import { test, expect } from 'bun:test';
import { buildProductPayload, parseProductInput, publishedStatus, tidySlug } from './product-form';

const draft = (over = {}) => ({
  name: 'ChatGPT Plus 1m', slug: '', emoji: '', short_description: '', description: '', features: '', terms: '', image_url: '', logo_url: '', featured: false,
  duration_label: '', warranty_label: '', activation_method: '', delivery_time: '', requirements: '', activation_steps: '', important_notes: '', replacement_policy: '',
  extra_sections: [], category_id: '', min_per_order: '1', credits_per_interval: '', renewal_interval: '', price_usdt: '', price_inr: '', price_stars: '',
  stock_mode: 'manual', stock_quantity: '', max_per_order: '1', availability: 'in_stock', shop_published: false, shop_order: '0', delivery_method: 'email_manual',
  requires_buyer_email: true, installation_instructions: '', private_delivery_notes: '', download_url: '', status: 'active', ...over,
});

test('a product with only a name can be saved', () => {
  const result = buildProductPayload(draft());
  expect(result.ok).toBe(true);
});

test('typed prices keep their value; currency signs and commas are ignored', () => {
  const result = buildProductPayload(draft({ price_usdt: '$14.99', price_inr: '₹1,499', price_stars: '750' }));
  expect(result.ok && [result.data.price_usdt, result.data.price_inr, result.data.price_stars]).toEqual([14.99, 1499, 750]);
});

test('a price that is not a number is reported, never saved as blank', () => {
  const result = buildProductPayload(draft({ price_usdt: 'abc' }));
  expect(result.ok).toBe(false);
  expect(!result.ok && result.issues[0]).toEqual({ field: 'price_usdt', section: 'price', message: 'Price USDT must be a number.' });
});

test('a missing name is explained in plain words with its section', () => {
  const result = buildProductPayload(draft({ name: '  ' }));
  expect(!result.ok && result.issues).toEqual([{ field: 'name', section: 'basics', message: 'Name is required.' }]);
});

test('a feature line over 200 characters names the line', () => {
  const result = buildProductPayload(draft({ features: `ok\n${'x'.repeat(201)}` }));
  expect(!result.ok && result.issues[0].message).toBe('Features: line 2 is too long (maximum 200 characters).');
});

test('Stars must be a whole number', () => {
  const result = buildProductPayload(draft({ price_stars: '10.5' }));
  expect(!result.ok && result.issues[0].message).toBe('Price in Telegram Stars must be a whole number.');
});

test('a typed short name is tidied instead of blocking the save', () => {
  expect(tidySlug(' My Product! 12m ')).toBe('my-product-12m');
  const result = buildProductPayload(draft({ slug: 'My Product' }));
  expect(result.ok && result.data.slug).toBe('my-product');
});

test('a blank delivery method falls back to manual delivery', () => {
  const result = buildProductPayload(draft({ delivery_method: ' ' }));
  expect(result.ok && result.data.delivery_method).toBe('email_manual');
});

test('new products are announced only when published; edits never re-announce', () => {
  const hidden = buildProductPayload(draft(), true);
  const live = buildProductPayload(draft({ shop_published: true }), true);
  const edit = buildProductPayload(draft({ id: '11111111-1111-4111-8111-111111111111', shop_published: true }), true);
  expect(hidden.ok && hidden.data.announce).toBe(false);
  expect(live.ok && live.data.announce).toBe(true);
  expect(edit.ok && edit.data.announce).toBeUndefined();
});

test('the save function rejects bad input with a plain sentence', () => {
  expect(() => parseProductInput({ ...buildProductPayload(draft()).data, name: '' })).toThrow('Name is required.');
});

test('a broken emoji half is removed so the database accepts the save', () => {
  const result = buildProductPayload(draft({ features: '\udd25 Fast delivery\n🔥 Full warranty', description: 'ok\ud83d' }));
  expect(result.ok && result.data.features).toEqual(['Fast delivery', '🔥 Full warranty']);
  expect(result.ok && result.data.description).toBe('ok');
  expect(parseProductInput({ ...(result.ok ? result.data : {}), name: 'A\udc00B' }).name).toBe('AB');
});

test('publishing an archived product makes it active so it shows in the store', () => {
  expect(publishedStatus('archived', true)).toBe('active');
  expect(publishedStatus('archived', false)).toBe('archived');
  expect(publishedStatus('draft', true)).toBe('draft');
});
