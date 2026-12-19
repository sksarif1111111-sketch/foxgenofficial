import { db, type Profile } from './hub.server';
import { maxUnits, type ShopProduct, type createOrder } from './shop.server';
import { dualPrice } from './wallet-rate';
import { paymentDisplayName } from './payment-display';
import type { TelegramKeyboard } from './telegram-navigation';

type Cart = { items: Array<{ id: string; quantity: number }>; checkout_key: string };
type Order = Awaited<ReturnType<typeof createOrder>>;
const esc = (v: unknown) => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const back: TelegramKeyboard = [[{text:'🛍 Continue shopping',callback_data:'shop'},{text:'🏠 Home',callback_data:'menu'}]];
/** All cart data is scoped to the profile verified by the Telegram webhook. */
export async function telegramCart(input: {
 profile: Profile; action: string; text: string; requestKey?: string;
 currency: 'INR'|'USD';
 getProduct: (id: string) => Promise<{p: ShopProduct; row: {min_per_order: number|null}}|null>;
 send: (body: string, keys: TelegramKeyboard) => Promise<void>;
 saveState: (name: string, data: Record<string,string>) => Promise<void>;
 finish: (order: Order) => Promise<void>;
}) {
 const {profile,action,send} = input;
 if (!/^(?:cart(?::|$)|ca:|cs:|cartcheckout$|cartquote:|cartpay:|cartcoupon$|cartcouponrm$)/.test(action)) return false;
 const read = async (): Promise<Cart> => {
  const r=await db.from('shop_bot_carts').select('items,checkout_key').eq('profile_id',profile.id).maybeSingle();
  if(r.error) throw new Error('Could not open cart');
  return r.data ? r.data as unknown as Cart : {items:[],checkout_key:''};
 };
 try {
  if(action.startsWith('ca:')||action.startsWith('cs:')) {
   const [,id='',raw]=action.split(':');
   const q=Number(raw);
   if(!/^[a-f0-9-]{36}$/i.test(id)||!Number.isInteger(q)||q<0||q>100) throw new Error('Invalid quantity');
   const result=await db.rpc('shop_bot_cart_change',{_profile:profile.id,_product:id,_quantity:q,_add:action.startsWith('ca:'),_request:input.requestKey??crypto.randomUUID()});
   if(result.error) throw new Error(result.error.message);
  }
  const cart=await read();
  if(action==='cartcoupon') { await input.saveState('cartcoupon',{});await send('🎟 Send the coupon code for your whole cart.',[[{text:'⬅ Back to cart',callback_data:'cartcheckout'}]]);return true; }
  const {botCouponChoice,setBotCouponChoice}=await import('./coupons.server');
  if(action==='cartcouponrm') await setBotCouponChoice(profile.id,null);
  if(action.startsWith('cartquote:')||action.startsWith('cartpay:')||action==='cartcheckout'||action==='cartcouponrm') {
   const [,key,token]=action.split(':');
   const r=await db.from('payment_methods').select('*').eq('channel','telegram').eq('enabled',true).order('display_order');
   if(r.error) throw new Error('Could not load payment methods');
   const methods=(r.data??[]).filter(m=>['wallet','upi','binance_id','usdt_bep20'].includes(m.provider)&&(m.provider==='wallet'||!!m.recipient));
   const code=await botCouponChoice(profile.id);
   const wallet=await db.from('wallets').select('balance_usd').eq('profile_id',profile.id).maybeSingle();
   if(wallet.error) throw new Error('Could not read wallet balance');
   const quote=async(k:string,id:string,create=false)=>{
    const r=await db.rpc('shop_checkout_bot_cart',{_profile:profile.id,_key:k,_method:id,...(code?{_coupon:code}:{}),_create:create});
    if(r.error||!r.data) throw new Error(r.error?.message??'Could not check out cart');return r.data;
   };
   if(key&&token) {
    const matches=methods.filter(m=>m.id.slice(0,8)===token);
    const m=matches.length===1?matches[0]:undefined;
    if(!m) throw new Error('Payment method unavailable. Open checkout again.');
    const result=await quote(key,m.id,action.startsWith('cartpay:'));
    if(action.startsWith('cartpay:')) {
     await setBotCouponChoice(profile.id,null);
     await (await import('./shop-crm.server')).kickCrmSync();
     await input.finish(result as unknown as Order);return true;
    }
    const q=result as unknown as {subtotal:number;discount:number;total:number;currency:string};
    await send(`🧾 <b>Review cart</b>\n${esc(paymentDisplayName(m))}\nSubtotal: ${q.subtotal} ${esc(q.currency)}\nDiscount: ${q.discount} ${esc(q.currency)}\n<b>One payment: ${q.total} ${esc(q.currency)}</b>\nAll products are included in one order.`,[[{text:'✅ Continue to payment',callback_data:`cartpay:${key}:${token}`}],[{text:'⬅ Back',callback_data:'cartcheckout'}]]);return true;
   }
   if(!cart.items.length) {await send('🛒 Your cart is empty.',back);return true;}
   const keys:TelegramKeyboard=[];
   const errors:string[]=[];
   for(const m of methods) {
    try {
     const q=await quote(cart.checkout_key,m.id) as unknown as {total:number;currency:string};
     if(m.provider==='wallet'&&Number(wallet.data?.balance_usd??0)<q.total) continue;
     // An eight-character method token is offered only when it uniquely identifies a method.
     if(methods.filter(x=>x.id.slice(0,8)===m.id.slice(0,8)).length!==1) continue;
     keys.push([{text:`${paymentDisplayName(m)} · ${q.total} ${q.currency}`,callback_data:`cartquote:${cart.checkout_key}:${m.id.slice(0,8)}`}]);
    } catch(e) {errors.push(e instanceof Error?e.message:'Unavailable');}
   }
   await send(`🛒 <b>Cart checkout</b>\n${cart.items.length} products · one order · one payment${code?`\n🎟 Coupon: ${esc(code)}`:''}\nChoose a payment method.${keys.length?'':`\n${esc(errors[0]??'No payment method available.')}`}\n<i>Telegram Stars: use individual product checkout.</i>`,[...keys,[{text:code?'✖ Remove coupon':'🎟 Apply coupon',callback_data:code?'cartcouponrm':'cartcoupon'}],[{text:'⬅ Your cart',callback_data:'cart'}]]);return true;
  }
  if(!cart.items.length) {await send('🛒 Your cart is empty. Add products from Select Quantity.',back);return true;}
  const products=await Promise.all(cart.items.map(i=>input.getProduct(i.id)));
  const page=Math.max(1,Math.min(Math.ceil(cart.items.length/5),Number(action.split(':')[1])||1));
  let usd=0,inr=0,valid=true,hasUsd=true,hasInr=true;
  const rows:TelegramKeyboard=[]; const lines:string[]=[];
  cart.items.forEach((i,index)=>{
   const found=products[index];const p=found?.p;
   const available=!!p?.purchasable&&i.quantity>=(found?.row.min_per_order??1)&&i.quantity<=maxUnits(p);
   if(!available) valid=false;
   if(p?.price_usdt==null) hasUsd=false;else usd+=Math.round(p.price_usdt*i.quantity*100)/100;
   if(p?.price_inr==null) hasInr=false;else inr+=Math.round(p.price_inr*i.quantity*100)/100;
   if(index<(page-1)*5||index>=page*5)return;
   lines.push(`${index+1}. <b>${esc((p?.name??'Unavailable product').slice(0,100))}</b>\nQuantity: ${i.quantity}${p?` · ${esc(dualPrice(p,input.currency))} each`:''}${available?'':'\n⚠ Unavailable quantity — remove or adjust.'}`);
   rows.push([{text:`${index+1}. −`,callback_data:`cs:${i.id}:${i.quantity-1<(found?.row.min_per_order??1)?0:i.quantity-1}`},{text:`${i.quantity}×`,callback_data:`prod:${i.id}`},...(p&&i.quantity<maxUnits(p)?[{text:'+',callback_data:`cs:${i.id}:${i.quantity+1}`}]:[]),{text:'✖ Remove',callback_data:`cs:${i.id}:0`}]);
  });
  const pager=[...(page>1?[{text:'◀ Previous',callback_data:`cart:${page-1}`}]:[]),...(page*5<cart.items.length?[{text:'Next ▶',callback_data:`cart:${page+1}`}]:[])];
  const totals=[...(hasInr?[`₹${inr.toFixed(2)}`]:[]),...(hasUsd?[`$${usd.toFixed(2)}`]:[])].join(' · ');
  await send(`🛒 <b>Your cart</b> · ${cart.items.length} products\n\n${lines.join('\n\n')}\n\n${valid?`<b>Total: ${totals||'Choose payment to review total'}</b>`:'⚠ Fix unavailable items before checkout.'}\nStock and final price are checked at checkout.`,[...rows,...(pager.length?[pager]:[]),...(valid?[[{text:'🛒 Checkout · all products',callback_data:'cartcheckout'}]]:[]),...back]);
 } catch(e) {await send(`⚠ ${esc(e instanceof Error?e.message:'Could not update cart.')}\nYour cart is saved.`,[[{text:'🛒 Your cart',callback_data:'cart'}],...back]);}
 return true;
}
