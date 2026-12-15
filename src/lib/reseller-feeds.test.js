import { afterEach, expect, mock, test } from "bun:test";
import { resellerRows } from "./reseller-rows.server";
const state = { costs: [], products: [], writes: [] };
const db = { from(table) {
 let patch = null, filters = [];
 const q = { select() { return q; }, order() { return q; }, not() { return q; }, eq(k,v) { filters.push([k,v]); return q; }, range(from,to) { q.bounds=[from,to]; return q; }, maybeSingle() { q.single=true; return q; }, upsert(value) { patch=value; return q; }, update(value) { patch=value; return q; },
 then(resolve,reject) {
  if(patch) state.writes.push({table,patch,filters});
  let data=table==='crm_products'?state.costs:table==='products'?state.products:[];
  if(q.bounds) data=data.slice(q.bounds[0],q.bounds[1]+1);
  if(q.single) data={value:'100'};
  return Promise.resolve({data,error:null}).then(resolve,reject);
 } }; return q;
} };
mock.module("@/integrations/supabase/client.server",()=>({supabaseAdmin:db}));
mock.module("./hub.server",()=>({acquireLock:async()=>true,releaseLock:async()=>{}}));
const { applySupplierMargin, encryptFeedKey, decryptFeedKey } = await import("./reseller-feeds.server");
afterEach(()=>{state.costs=[];state.products=[];state.writes=[];});
test("Apply reprices every reseller product including manually priced ones, not another reseller",async()=>{
 state.costs=[{id:'c1',reseller_product_id:'api1:p1',wholesale_price:0.3,reseller_currency:'USD'},{id:'c2',reseller_product_id:'api1:p2',wholesale_price:10,reseller_currency:'USD'}];
 state.products=[{id:'s1',reseller_product_id:'api1:p1',price_usdt:99,price_inr:9900},{id:'s2',reseller_product_id:'api1:p2',price_usdt:88,price_inr:8800},{id:'other',reseller_product_id:'api2:p1',price_usdt:10,price_inr:1000}];
 expect(await applySupplierMargin('api1',30)).toEqual({repriced:2,skipped:0,kept:0});
 const writes=state.writes.filter(w=>w.table==='products');
 expect(writes).toHaveLength(2);
 expect(writes[0].patch).toMatchObject({price_usdt:0.39,price_inr:39,price:0.39});
 expect(writes[1].patch).toMatchObject({price_usdt:13,price_inr:1300});
 expect(writes.every(w=>w.filters.some(([k,v])=>k==='id'&&['s1','s2'].includes(v)))).toBe(true);
});
test("Apply to all leaves a product with the owner's own price untouched",async()=>{
 state.costs=[{id:'c1',reseller_product_id:'api1:p1',wholesale_price:5,reseller_currency:'USD'}];
 state.products=[{id:'s1',reseller_product_id:'api1:p1',price_usdt:7,price_inr:700,markup_fixed:2}];
 expect(await applySupplierMargin('api1',30)).toEqual({repriced:0,skipped:0,kept:1});
 expect(state.writes.filter(w=>w.table==='products')).toHaveLength(0);
});
test("an unavailable cost never makes an existing product free",async()=>{
 state.products=[{id:'s1',reseller_product_id:'api1:missing',price_usdt:10,price_inr:1000}];
 expect(await applySupplierMargin('api1',30)).toEqual({repriced:0,skipped:1,kept:0});
 expect(state.writes.filter(w=>w.table==='products')).toHaveLength(0);
});
test("keys encrypt without plaintext and tampering cannot decrypt",()=>{
 const original=process.env.RESELLER_KEY_ENCRYPTION_SECRET;
 process.env.RESELLER_KEY_ENCRYPTION_SECRET='test-only-encryption-key-not-a-real-secret';
 try {
  const stored=encryptFeedKey('test-only-provider-key');
  expect(stored).not.toContain('test-only-provider-key');
  expect(decryptFeedKey(stored)).toBe('test-only-provider-key');
  const bytes=Buffer.from(stored.slice(3),'base64url');bytes[bytes.length-1]^=1;
  expect(()=>decryptFeedKey('v1.'+bytes.toString('base64url'))).toThrow('cannot be read');
  expect(decryptFeedKey(null)).toBeNull();
 } finally { if(original===undefined) delete process.env.RESELLER_KEY_ENCRYPTION_SECRET; else process.env.RESELLER_KEY_ENCRYPTION_SECRET=original; }
});
test("catalogue projections continue past 1000 rows",async()=>{
 const rows=Array.from({length:1201},(_,id)=>({id}));
 const seen=[];
 const result=await resellerRows(async(from,to)=>{seen.push([from,to]);return {data:rows.slice(from,to+1),error:null};});
 expect(result).toHaveLength(1201);
 expect(result[1200]).toEqual({id:1200});
 expect(seen).toEqual([[0,499],[500,999],[1000,1499]]);
});
