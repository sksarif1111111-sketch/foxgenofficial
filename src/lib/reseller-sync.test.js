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
