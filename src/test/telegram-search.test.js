import { test, expect, mock, beforeEach } from 'bun:test';
// Customer navigation only; no external messages, accounts or live data are changed.
let session = null;
const products = Array.from({ length: 20 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Gemini Plan ${i}`,
  shop_published: true, status: 'active', supplier_removed: false, price_usdt: 2,
  price_inr: 200, purchasable: true, image_url: '', logo_url: '', min_per_order: 1,
  features: [], requirements: [], activation_steps: [], important_notes: [], extra_sections: [],
}));
const db = {
  from(table) {
    let id, op, value;
    const q = {
      select() { return q; }, eq(k, v) { if(k==='id') id=v; return q; }, neq() { return q; },
      order() { return q; }, limit() { return q; },
      upsert(v) { op='save'; value=v; return q; }, delete() { op='delete'; return q; },
      maybeSingle() { return q; },
      then(resolve, reject) {
        if(table==='shop_bot_sessions' && op==='save') session=value;
        if(table==='shop_bot_sessions' && op==='delete') session=null;
        const data=table==='shop_bot_sessions'?session:table==='products'?(id?products.find(p=>p.id===id):products):null;
        return Promise.resolve({data,error:null}).then(resolve,reject);
      },
    };
    return q;
  },
  rpc: async () => ({data:[],error:null}),
};
mock.module('@/lib/hub.server', () => ({ db, tg: async()=>({ok:true}), acquireLock:async()=>true, cachedMemberCount:async()=>100, botToken:()=>'' }));
mock.module('@/lib/shop.server', () => ({
  createOrder:async()=>{}, maxUnits:()=>10, shopProductById:async()=>null,
  shapeProduct:p=>p, hasSellingPrice:p=>p.price_usdt>0,
  cancelOrder:async()=>{}, submitPayment:async()=>{},
}));
const { marketplaceBot } = await import('../lib/telegram-marketplace.server');
let screens=[];
const run=async(action, text='')=>{
  await marketplaceBot({profile:{id:'test-profile',status:'active'}, chatId:1, action,text,settings:{},
    render:async(body,keys)=>{screens.push({body,keys});}});
  return screens.at(-1);
};
const button=(screen,text)=>screen.keys.flat().find(b=>b.text===text);
beforeEach(()=>{session=null;screens=[];});
for(const entry of [{action:'categories',back:'categories'},{action:'shop:2',back:'shop:2'},{action:'brand:gemini:2',back:'brand:gemini:2'}]){
  test(`Search opened on ${entry.action} returns to that exact page, including after opening a result`,async()=>{
    const list=await run(entry.action);
    const prompt=await run(button(list,'🔍 Search').callback_data);
    expect(button(prompt,'⬅ Back').callback_data).toBe(entry.back);
    const results=await run('', 'Gemini');
    expect(button(results,'⬅ Back').callback_data).toBe(entry.back);
    const productButton=results.keys.flat().find(b=>b.callback_data?.startsWith('prod:'));
    const product=await run(productButton.callback_data);
    expect(button(product,'⬅ Back').callback_data).toBe('searched');
    const restored=await run('searched');
    expect(restored.body).toContain('SEARCH RESULTS');
    expect(button(restored,'⬅ Back').callback_data).toBe(entry.back);
    const previous=await run(button(restored,'⬅ Back').callback_data);
    if(entry.back==='categories') expect(previous.body).toContain('CATEGORY');
    else expect(previous.body).toContain('Page 2/3');
  });
}
test('Category replaces the visible Brands title and button',async()=>{
  const categories=await run('categories');
  expect(categories.body).toContain('CATEGORY');
  expect(categories.body).not.toContain('BRANDS');
  const list=await run('shop');
  expect(button(list,'🗂 Category').callback_data).toBe('categories');
});
test('an old Stop offers button no longer disables notices or displays another opt-out button',async()=>{
  const screen=await run('promo_stop');
  expect(screen.body).toContain('on for all members');
  expect(screen.keys.flat().some(b=>b.callback_data==='promo_stop')).toBe(false);
});

test('an empty search still returns to the same shop page', async()=>{
  const list=await run('shop:2');
  await run(button(list,'🔍 Search').callback_data);
  const results=await run('', 'not-a-real-product');
  expect(results.body).toContain('No products found.');
  expect(button(results,'⬅ Back').callback_data).toBe('shop:2');
});
