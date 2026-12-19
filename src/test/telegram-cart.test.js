import { test, expect, mock, beforeEach } from 'bun:test';
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
const method={id:'12345678-0000-4000-8000-000000000001',name:'UPI',provider:'upi',currency:'INR',recipient:'test'};
const key='00000000-0000-4000-8000-000000000003';
let carts,requests,calls,screen,finished,coupon;
const db={
 from(table){let profile,id;const q={select(){return q},eq(k,v){if(k==='profile_id')profile=v;if(k==='id')id=v;return q},order(){return q},maybeSingle(){return q},then(resolve,reject){return Promise.resolve({data:table==='products'?{id,name:'Gemini',shop_published:true,status:'active',supplier_removed:false,price_usdt:2.26,price_inr:226,purchasable:true,min_per_order:1,features:[],requirements:[],activation_steps:[],important_notes:[],extra_sections:[]} :table==='shop_bot_carts'?carts[profile]??null:table==='wallets'?{balance_usd:0}:table==='payment_methods'?[method]:null,error:null}).then(resolve,reject)}};return q;},
 async rpc(name,input){calls.push({name,input});const c=carts[input._profile];
  if(name==='shop_bot_cart_change'){
   if(!requests.has(input._request)){const old=c.items.find(i=>i.id===input._product);const n=input._add?(old?.quantity??0)+input._quantity:input._quantity;
    if(n>10)return {error:{message:'Quantity exceeds available stock'},data:null};
    c.items=c.items.filter(i=>i.id!==input._product);if(n)c.items.push({id:input._product,quantity:n});requests.add(input._request);}
   return {data:c,error:null};
  }
  const total=c.items.reduce((sum,i)=>sum+i.quantity*(i.id===a?226:120),0);
  return {data:input._create?{id:'one-order',total,currency:'INR',channel:'telegram'}:{subtotal:total,discount:0,total,currency:'INR'},error:null};
 }
};
mock.module('@/lib/hub.server',()=>({db,botToken:()=>'',tg:async()=>({ok:true}),acquireLock:async()=>true,cachedMemberCount:async()=>0}));
mock.module('@/lib/shop.server',()=>({maxUnits:()=>10,shapeProduct:p=>p,hasSellingPrice:()=>true,createOrder:async()=>{},shopProductById:async()=>null,cancelOrder:async()=>{},submitPayment:async()=>{}}));
mock.module('@/lib/coupons.server',()=>({botCouponChoice:async()=>coupon,setBotCouponChoice:async(_,v)=>{coupon=v}}));
mock.module('@/lib/shop-crm.server',()=>({kickCrmSync:async()=>{}}));
const {telegramCart}=await import('../lib/telegram-cart.server');
const {marketplaceBot}=await import('../lib/telegram-marketplace.server');
const run=async(action,profile='buyer',requestKey=crypto.randomUUID())=>{
 await telegramCart({profile:{id:profile,status:'active'},action,text:'',requestKey,currency:'INR',getProduct:async id=>({p:{id,name:id===a?'Gemini':'Prime',price_inr:id===a?226:120,price_usdt:id===a?2.26:1.2,purchasable:true},row:{min_per_order:1}}),send:async(body,keys)=>{screen={body,keys}},saveState:async()=>{},finish:async order=>{finished=order}});return screen;
};
const buttons=()=>screen.keys.flat();
beforeEach(()=>{carts={buyer:{items:[],checkout_key:key},other:{items:[],checkout_key:key}};requests=new Set();calls=[];screen=null;finished=null;coupon=null});
test('Add 1, Add 5, plus/minus and one combined Checkout',async()=>{
 await run(`ca:${a}:1`);await run(`ca:${b}:5`);expect(screen.body).toContain('₹826.00');
 expect(buttons().filter(x=>x.callback_data==='cartcheckout')).toHaveLength(1);
 await run(`cs:${b}:4`);expect(screen.body).toContain('₹706.00');
 await run(`cs:${a}:0`);expect(carts.buyer.items).toEqual([{id:b,quantity:4}]);
});
test('Cart survives navigation and remains buyer scoped',async()=>{
 await run(`ca:${a}:1`);await run('cart','other');expect(screen.body).toContain('empty');await run('cart');expect(screen.body).toContain('Gemini');
});
test('Duplicate Add callback does not add twice; invalid stock keeps cart',async()=>{
 await run(`ca:${a}:5`,'buyer','same');await run(`ca:${a}:5`,'buyer','same');expect(carts.buyer.items[0].quantity).toBe(5);
 await run(`ca:${a}:10`);expect(screen.body).toContain('exceeds available stock');expect(carts.buyer.items[0].quantity).toBe(5);
});
test('Combined method quote and review create exactly one Telegram order',async()=>{
 await run(`ca:${a}:2`);await run(`ca:${b}:1`);await run('cartcheckout');
 const methodButton=buttons().find(x=>x.callback_data.startsWith('cartquote:'));expect(Buffer.byteLength(methodButton.callback_data)).toBeLessThanOrEqual(64);
 await run(methodButton.callback_data);expect(screen.body).toContain('One payment: 572 INR');
 const pay=buttons().find(x=>x.callback_data.startsWith('cartpay:'));expect(Buffer.byteLength(pay.callback_data)).toBeLessThanOrEqual(64);
 await run(pay.callback_data);expect(finished.id).toBe('one-order');expect(calls.filter(c=>c.input._create)).toHaveLength(1);expect(calls.at(-1).input._profile).toBe('buyer');
});
test('Empty cart never offers checkout',async()=>{await run('cart');expect(buttons().some(x=>x.callback_data==='cartcheckout')).toBe(false)});

test('Bot quantity screen Add buttons reach the saved cart and single checkout',async()=>{
 const bot=async action=>marketplaceBot({profile:{id:'buyer',status:'active'},chatId:1,action,text:'',settings:{},callbackId:'bot-click',render:async(body,keys)=>{screen={body,keys}}});
 await bot(`qty:${a}`);expect(buttons().some(x=>x.text==='➕ Add 1 to cart')).toBe(true);expect(buttons().some(x=>x.text==='➕ Add 5')).toBe(true);
 const add=buttons().find(x=>x.text==='➕ Add 5');await bot(add.callback_data);expect(screen.body).toContain('Your cart');expect(carts.buyer.items).toEqual([{id:a,quantity:5}]);expect(buttons().filter(x=>x.callback_data==='cartcheckout')).toHaveLength(1);
});
