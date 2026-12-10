import { expect, mock, test } from "bun:test";
const state={events:[],completed:[],writes:[]};
const product={id:'product-one',name:'Gemini Plus',shop_published:true,supplier_removed:false,status:'active'};
const db={from(table){const q={select(){return q;},is(){return q;},order(){return q;},limit(){return q;},eq(){return q;},update(patch){state.writes.push({table,patch});return q;},maybeSingle(){q.single=true;return q;},then(resolve,reject){return Promise.resolve({data:table==='reseller_notice_events'?state.events:q.single?product:[],error:null}).then(resolve,reject);}};return q;},rpc:async(name,args)=>{state.completed.push({name,args});return {data:true,error:null};}};
mock.module('@/lib/hub.server',()=>({db,acquireLock:async()=>true,releaseLock:async()=>{},getSettings:async()=>({inr_per_usd:'100'}),logActivity:async()=>{},tg:async()=>{throw new Error('This test must never send messages');}}));
mock.module('@/lib/shop.server',()=>({shapeProduct:()=>({name:'Gemini Plus',image_url:null,logo_url:null,purchasable:true})}));
mock.module('@/lib/telegram-catalogue',()=>({botProductCard:()=> 'Gemini Plus product details'}));
const { processResellerNotices } = await import('./bot-alerts.server');
test('both price increases and decreases are retained for bot-only notification',async()=>{
 state.events=[{id:'up',product_id:'product-one',kind:'product_price_up',old_usd:0.3,new_usd:0.39,old_inr:30,new_inr:39},{id:'down',product_id:'product-one',kind:'product_price_down',old_usd:0.39,new_usd:0.3,old_inr:39,new_inr:30}];
 expect(await processResellerNotices()).toBe(2);
 expect(state.completed.map(r=>r.name)).toEqual(['complete_reseller_notice','complete_reseller_notice']);
 expect(state.completed[0].args._message).toContain('PRICE INCREASED');
 expect(state.completed[1].args._message).toContain('PRICE DROPPED');
 expect(state.completed[0].args._message).toContain('Was $0.30');
 expect(state.completed[1].args._message).toContain('now <b>$0.30');
 expect(state.writes.some(w=>w.table==='products')).toBe(false);
});
