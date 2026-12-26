import { afterEach, expect, mock, test } from "bun:test";
const state={writes:[],fail:false};
const settings=[{key:'custom_reseller_api_url',value:'https://example.com/products'},{key:'inr_per_usd',value:'100'},{key:'supplier_margin_custom',value:'30'},{key:'supplier_disabled_reseller',value:'true'},{key:'supplier_disabled_digihup',value:'true'}];
const crm=[{id:'crm1',reseller_product_id:'custom:1',default_sale_price:0.39,wholesale_price:0.3,reseller_currency:'USD'}];
const store=[{id:'store1',name:'Gemini Plus 6 months',reseller_product_id:'custom:1',price_usdt:0.39,price_inr:39,supplier_removed:false,status:'active',shop_published:true,stock_mode:'tracked',stock_quantity:5,availability:'in_stock',hidden_as_duplicate:false,match_override:null,margin_override:null,markup_fixed:null,duration_label:'6 months'}];
const db={from(table){let patch=null;const q={select(){return q;},like(){return q;},in(){return q;},not(){return q;},order(){return q;},range(){return q;},eq(){return q;},maybeSingle(){q.one=true;return q;},update(p){patch=p;return q;},insert(p){patch=p;return q;},single(){q.one=true;return q;},then(resolve,reject){if(patch)state.writes.push({table,patch});let data=table==='app_settings'?settings:table==='crm_products'?crm:table==='products'?store:[];if(q.one)data={value:'100',id:'new1'};return Promise.resolve({data,error:null}).then(resolve,reject);}};return q;}};
mock.module('@/integrations/supabase/client.server',()=>({supabaseAdmin:db}));
mock.module('./hub.server',()=>({acquireLock:async()=>true,releaseLock:async()=>{}}));
mock.module('./bot-alerts.server',()=>({processResellerNotices:async()=>0}));
const originalFetch=globalThis.fetch;
globalThis.fetch=async()=>state.fail?new Response('Unavailable',{status:503}):Response.json([{id:1,name:'Gemini Plus 6 months',api_price:0.5,currency:'USD',stock:0,description:'Updated supplier details'}]);
const {syncSuppliers}=await import('./reseller.server');
afterEach(()=>{state.writes=[];state.fail=false;});
test('live reseller price increase updates website/bot price using its saved percentage and stock follows',async()=>{
 const result=await syncSuppliers('manual','custom');
 expect(result.suppliers[0]).toMatchObject({id:'custom',ok:true,total:1,updated:1});
 const write=state.writes.find(w=>w.table==='products');
 expect(write.patch).toMatchObject({price_usdt:0.65,price_inr:65,price:0.65,availability:'out_of_stock',stock_quantity:0,description:'Updated supplier details'});
});
test("a product's own percentage wins over the reseller's general percentage",async()=>{
 store[0].margin_override=50;
 await syncSuppliers('manual','custom');
 store[0].margin_override=null;
 expect(state.writes.find(w=>w.table==='products').patch).toMatchObject({price_usdt:0.75,price_inr:75,price:0.75});
});
test("an owner's own price keeps the same difference when the reseller raises its cost",async()=>{
 // Cost was $5 and the owner sells at $7 (difference $2); the reseller now charges $6, so the price becomes $8.
 store[0].markup_fixed=2;
 const feed=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{id:1,name:'Gemini Plus 6 months',api_price:6,currency:'USD',stock:3}]);
 await syncSuppliers('manual','custom');
 globalThis.fetch=feed;
 store[0].markup_fixed=null;
 expect(state.writes.find(w=>w.table==='products').patch).toMatchObject({price_usdt:8,price_inr:800,price:8});
});
test('a failed reseller request leaves all prior prices and stock untouched',async()=>{
 state.fail=true;
 await expect(syncSuppliers('auto','custom')).rejects.toThrow('Previous products and prices were kept');
 expect(state.writes.filter(w=>['products','crm_products'].includes(w.table))).toHaveLength(0);
 globalThis.fetch=originalFetch;
});
test('a supplier that lists a new product in USDT no longer stops the whole sync',async()=>{
 // Dec 14 2026: one new USDT product made every sync fail, so no price followed the reseller for a day and a half.
 const feed=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{id:1,name:'Gemini Plus 6 months',api_price:0.5,currency:'USD',stock:5},{id:2,name:'Brand new plan',api_price:2,currency:'USDT',stock:4}]);
 const result=await syncSuppliers('auto','custom');
 globalThis.fetch=feed;
 expect(result.suppliers[0].ok).toBe(true);
 const created=state.writes.find(w=>w.table==='crm_products'&&w.patch.reseller_product_id==='custom:2');
 expect(created.patch.currency).toBe('USD');
 expect(created.patch.currency.length).toBeLessThanOrEqual(3);
});
test('a check that finds nothing changed writes nothing, so checking every two minutes stays light',async()=>{
 const before={...store[0]},crmBefore={...crm[0]};
 Object.assign(store[0],{price_usdt:0.65,price_inr:65,stock_quantity:0,availability:'out_of_stock',description:'Updated supplier details',short_description:'Updated supplier details'});
 Object.assign(crm[0],{name:'Gemini Plus 6 months',wholesale_price:0.5,default_cost_price:0.5,reseller_stock:0,description:'Updated supplier details',default_sale_price:0.65,currency:'USD'});
 const feed=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{id:1,name:'Gemini Plus 6 months',api_price:0.5,currency:'USD',stock:0,description:'Updated supplier details'}]);
 const result=await syncSuppliers('auto','custom');
 globalThis.fetch=feed;
 Object.keys(store[0]).forEach(k=>delete store[0][k]);Object.assign(store[0],before);
 Object.keys(crm[0]).forEach(k=>delete crm[0][k]);Object.assign(crm[0],crmBefore);
 expect(result.suppliers[0]).toMatchObject({ok:true,updated:1});
 expect(state.writes.filter(w=>['products','crm_products'].includes(w.table))).toHaveLength(0);
});

test("a reseller product the owner sells from his own stock keeps his stock while the price still follows",async()=>{
 Object.assign(store[0],{own_stock:true,stock_mode:'manual',stock_quantity:null,availability:'in_stock',price_usdt:0.39,price_inr:39});
 const feed=globalThis.fetch;
 globalThis.fetch=async()=>Response.json([{id:1,name:'Gemini Plus 6 months',api_price:0.5,currency:'USD',stock:0}]); // reseller says sold out
 await syncSuppliers('auto','custom');
 globalThis.fetch=feed;
 const write=state.writes.find(w=>w.table==='products'&&!('shop_published' in w.patch));
 store[0].own_stock=false;
 expect(write.patch).toMatchObject({price_usdt:0.65});
 expect(write.patch).not.toHaveProperty('availability');
 expect(write.patch).not.toHaveProperty('stock_quantity');
 expect(write.patch).not.toHaveProperty('stock_mode');
});

test("supplier text cut at a fixed length never leaves half an emoji, which the database would reject", async () => {
  const { plainText } = await import("./reseller.server");
  const cut = plainText(`${"a".repeat(159)}🔥 hot deal`, 160);
  expect(cut).toBe("a".repeat(159));
  expect(JSON.stringify(cut)).not.toContain("\\ud83d");
});

test("approved English content and 25-day warranty survive supplier refresh while price and stock still follow", async () => {
  const before = { ...store[0] };
  const feed = globalThis.fetch;
  Object.assign(store[0], { supplier_content_locked: true, description: 'Approved English instructions', short_description: 'Email | Password | 2FA', duration_label: '1 Month', warranty_label: '25 Days' });
  globalThis.fetch = async () => Response.json([{ id: 1, name: 'Gemini Plus 6 months', api_price: 0.5, currency: 'USD', stock: 0, description: 'Supplier replacement', duration_label: '2 Months', warranty_label: '1 Month', public_instructions: 'Supplier instructions' }]);
  try {
    await syncSuppliers('manual', 'custom');
    const write = state.writes.find(w => w.table === 'products');
    expect(write.patch).toMatchObject({ price_usdt: 0.65, stock_quantity: 0 });
    for (const key of ['description', 'short_description', 'installation_instructions', 'features', 'extra_sections', 'duration_label', 'warranty_label']) expect(write.patch).not.toHaveProperty(key);
    expect({ ...store[0], ...write.patch }).toMatchObject({ description: 'Approved English instructions', duration_label: '1 Month', warranty_label: '25 Days' });
    expect(state.writes.find(w => w.table === 'crm_products').patch.description).toBe('Supplier replacement');
  } finally {
    globalThis.fetch = feed;
    Object.keys(store[0]).forEach(k => delete store[0][k]);
    Object.assign(store[0], before);
  }
});

test("a new supplier product with no usable price is not listed, so nothing appears at a price of zero", async () => {
  const feed = globalThis.fetch;
  globalThis.fetch = async () => Response.json([{ id: 2, name: "No price product", stock: 4 }, { id: 3, name: "Priced product", unit_price_cents: 250, stock: 4 }]);
  const result = await syncSuppliers("manual", "custom");
  globalThis.fetch = feed;
  const listed = state.writes.filter((w) => w.table === "products").map((w) => w.patch.reseller_product_id);
  expect(listed).not.toContain("custom:2");
  expect(listed).toContain("custom:3");
  expect(state.writes.find((w) => w.table === "products" && w.patch.reseller_product_id === "custom:3").patch).toMatchObject({ price_usdt: 3.25, price_inr: 325 });
  expect(result.suppliers[0].ok).toBe(true);
});

test("a product first seen without a cost is listed at its real price once the feed sends one, never at zero", async () => {
  // The earlier run saved a selling price of 0 for it; that zero must not become the store price.
  crm.push({ id: "crm9", reseller_product_id: "custom:9", default_sale_price: 0, wholesale_price: 0, reseller_currency: "USD" });
  const margin = settings.find((row) => row.key === "supplier_margin_custom");
  const saved = margin.value; margin.value = "";
  const feed = globalThis.fetch;
  globalThis.fetch = async () => Response.json([{ id: 9, name: "Late priced product", api_price: 2, currency: "USD", stock: 4 }]);
  await syncSuppliers("manual", "custom");
  globalThis.fetch = feed; margin.value = saved; crm.pop();
  const added = state.writes.find((w) => w.table === "products" && w.patch.reseller_product_id === "custom:9");
  expect(added.patch).toMatchObject({ price_usdt: 2, price_inr: 200 });
});
