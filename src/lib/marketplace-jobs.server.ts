import {db,tg,getSettings,acquireLock,releaseLock} from './hub.server';
import {recordCronRun} from './cron-runs.server';
import {shapeProduct} from './shop.server';
import {botProductCard} from './telegram-catalogue';
import {alertHeader} from './bot-alert-policy';

const RETRYABLE=['queued','pending','failed','rate_limited'];
const backoff=(attempts:number)=>new Date(Date.now()+60_000*2**Math.min(attempts,6)).toISOString();

/** Minute job: delivery-queue retries, delay notices, stock alerts; every 5 minutes also expiry and review alerts. */
export async function runMarketplaceJobs(){
  if(!await acquireLock('marketplace:jobs',120000))return {ok:true,busy:true};
  try{
    const delayed=await db.rpc('shop_mark_delayed');if(delayed.error)throw new Error('Delay check failed');
    const settings=await getSettings();
    const owner=/^-?\d+$/.test(settings['shop_admin_chat_id']||'')?settings['shop_admin_chat_id']:null;
    if(Number(delayed.data)>0&&owner)await tg('sendMessage',{chat_id:owner,text:`${delayed.data} orders exceeded the delivery target. Open Buying to prioritise them.`});
    let sent=0,failed=0;
    // Telegram notifications: ≤25 msg/s, honour 429 retry_after, 403 marks the member blocked. Fulfillment rows are never auto-replayed.
    const now=new Date().toISOString();
    const jobs=await db.from('shop_delivery_jobs').select('*').eq('channel','telegram').in('status',RETRYABLE).lt('attempts',5).lt('created_at',new Date(Date.now()-30_000).toISOString()).or(`next_attempt_at.is.null,next_attempt_at.lte.${now}`).order('created_at').limit(25);
    for(const j of jobs.data??[]){
      const p=(j.payload??{}) as Record<string,unknown>;
      if(p['fulfillment']===true||j.kind==='delivered'||typeof p['text']!=='string')continue;
      const r=await tg('sendMessage',{chat_id:j.target,text:p['text'],parse_mode:'HTML'}).catch(()=>({ok:false,error_code:0})) as {ok:boolean;error_code?:number;parameters?:{retry_after?:number}};
      const attempts=j.attempts+1;
      if(r.ok){await db.from('shop_delivery_jobs').update({attempts,status:'sent',sent_at:new Date().toISOString(),last_error:null}).eq('id',j.id);sent++;}
      else{
        failed++;
        if(r.error_code===403&&j.target)await db.from('profiles').update({bot_blocked_at:new Date().toISOString()}).eq('telegram_user_id',Number(j.target));
        const retryAfter=r.parameters?.retry_after;
        await db.from('shop_delivery_jobs').update({attempts,status:r.error_code===403?'blocked':r.error_code===429?'rate_limited':'failed',last_error:r.error_code===403?'bot_blocked':r.error_code===429?'rate_limited':'telegram_failed',next_attempt_at:retryAfter?new Date(Date.now()+retryAfter*1000).toISOString():backoff(attempts)}).eq('id',j.id);
        if(r.error_code===429)break;
      }
      await new Promise(res=>setTimeout(res,45));
    }
    // Email fulfillment retries reuse the same keyed row; the provider idempotency key prevents duplicates.
    const emailRetry=await db.from('shop_delivery_jobs').select('order_id').eq('channel','email').eq('kind','delivered').in('status',['failed','rate_limited']).lt('attempts',5).or(`next_attempt_at.is.null,next_attempt_at.lte.${now}`).limit(10);
    if(emailRetry.data?.length){const {sendFulfillmentEmail}=await import('./shop.server');for(const id of new Set(emailRetry.data.map(r=>r.order_id)))await sendFulfillmentEmail(id,'system');}
    // Back-in-stock alerts queued by the products trigger; each subscriber is messaged once.
    const alerts=await db.from('product_stock_alerts').select('id,product_id,profiles(telegram_user_id,bot_blocked_at),products(*)').not('notify_pending_at','is',null).is('notified_at',null).order('notify_pending_at').limit(25);
    for(const a of alerts.data??[]){
      const prof=a.profiles as {telegram_user_id:number;bot_blocked_at:string|null}|null;const prod=a.products as {name:string;shop_published:boolean;availability:string;stock_mode:string;stock_quantity:number|null}|null;
      const stillOk=prod&&prod.shop_published&&!(prod as Record<string,unknown>)['supplier_removed']&&(prod as Record<string,unknown>)['status']!=='archived'&&prod.availability==='in_stock'&&(prod.stock_mode!=='tracked'||(prod.stock_quantity??0)>0);
      if(prof&&!prof.bot_blocked_at&&stillOk){
        const rate=Number(settings['inr_per_usd']??100);
        const product=shapeProduct(prod as Record<string,unknown>,'website',Number.isFinite(rate)&&rate>=1&&rate<=10000?rate:100);
        const r=await tg('sendMessage',{chat_id:prof.telegram_user_id,text:`${alertHeader('product_back')}\n\n${botProductCard({...product,requires_buyer_email:false,delivery_method:"telegram_chat"})}`,parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🛒 Buy now',callback_data:`prod:${a.product_id}`}]]}}).catch(()=>({ok:false,error_code:0}));
        if(!r.ok&&(r as {error_code?:number}).error_code===403)await db.from('profiles').update({bot_blocked_at:new Date().toISOString()}).eq('telegram_user_id',prof.telegram_user_id);
        if(r.ok)sent++;else failed++;
      }
      await db.from('product_stock_alerts').update({notified_at:new Date().toISOString()}).eq('id',a.id);
    }
    const fiveMinute=new Date().getUTCMinutes()%5===0;
    const expired=fiveMinute?await recordCronRun('expire-unpaid-orders',expireUnpaidOrders):null;
    const overdue=fiveMinute?await recordCronRun('overdue-approval-alert',()=>alertOverdueReviews(owner)):null;
    return {ok:true,delayed:delayed.data,sent,failed,expired:expired?.expired??null,overdue_alerts:overdue?.alerted??null};
  }finally{await releaseLock('marketplace:jobs');}
}

/** Expire unpaid orders without proof; the locked transition releases stock and coupons. */
export async function expireUnpaidOrders(){
  const due=await db.from('shop_orders').select('id').eq('status','awaiting_payment').lt('expires_at',new Date().toISOString()).limit(100);
  if(due.error)throw new Error('expiry_read_failed');
  let expired=0;
  for(const o of due.data??[]){const r=await db.rpc('shop_transition_order',{_id:o.id,_to:'expired',_actor:'system',_reason:'Unpaid order expired'});if(!r.error)expired++;}
  return {ok:true,expired};
}

/** Tell the owner once per order when a payment has waited more than 30 minutes for review. */
export async function alertOverdueReviews(ownerChat:string|null){
  if(!ownerChat)return {ok:true,alerted:0,skipped:'owner_chat_not_set'};
  const cutoff=new Date(Date.now()-30*60_000).toISOString();
  const due=await db.from('shop_orders').select('id,order_number,submitted_at').eq('status','under_review').is('review_alert_sent_at',null).lt('submitted_at',cutoff).order('submitted_at').limit(20);
  if(due.error)throw new Error('review_alert_read_failed');
  let alerted=0;
  for(const o of due.data??[]){
    const claimed=await db.from('shop_orders').update({review_alert_sent_at:new Date().toISOString()}).eq('id',o.id).is('review_alert_sent_at',null).select('id').maybeSingle();
    if(!claimed.data)continue;
    const mins=Math.round((Date.now()-new Date(o.submitted_at??Date.now()).getTime())/60000);
    const r=await tg('sendMessage',{chat_id:ownerChat,text:`⏰ Order ${o.order_number} has waited ${mins} minutes for payment review.`}).catch(()=>({ok:false}));
    if(r.ok)alerted++;else await db.from('shop_orders').update({review_alert_sent_at:null}).eq('id',o.id);
  }
  return {ok:true,alerted};
}
