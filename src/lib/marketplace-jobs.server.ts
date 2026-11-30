import {db,tg,getSettings,acquireLock,releaseLock} from './hub.server';
export async function runMarketplaceJobs(){
  if(!await acquireLock('marketplace:jobs',120000))return {ok:true,busy:true};
  try{
    const delayed=await db.rpc('shop_mark_delayed');if(delayed.error)throw new Error('Delay check failed');
    const settings=await getSettings();
    if(Number(delayed.data)>0&&/^\d+$/.test(settings['shop_admin_chat_id']||''))await tg('sendMessage',{chat_id:settings['shop_admin_chat_id'],text:`${delayed.data} orders exceeded the delivery target. Open Buying to prioritise them.`});
    let sent=0,failed=0;
    const jobs=await db.from('shop_delivery_jobs').select('*').eq('channel','telegram').in('status',['pending','failed']).lt('attempts',5).order('created_at').limit(25);
    for(const j of jobs.data??[]){
      const p=j.payload as Record<string,unknown>;
      // Fulfillment has separate send-once guard rails; an uncertain send needs human review, never automatic credential replay.
      if(p['fulfillment']===true)continue;
      const r=await tg('sendMessage',{chat_id:j.target,text:String(p['text']||''),parse_mode:'HTML'}).catch(()=>({ok:false}));
      await db.from('shop_delivery_jobs').update({attempts:j.attempts+1,status:r.ok?'sent':'failed',sent_at:r.ok?new Date().toISOString():null,last_error:r.ok?null:'Telegram notification unavailable'}).eq('id',j.id);
      if(r.ok)sent++;else failed++;
    }
    // Back-in-stock alerts queued by the products trigger; each subscriber is messaged once.
    const alerts=await db.from('product_stock_alerts').select('id,product_id,profiles(telegram_user_id,bot_blocked_at),products(name,shop_published,availability,stock_mode,stock_quantity)').not('notify_pending_at','is',null).is('notified_at',null).order('notify_pending_at').limit(25);
    for(const a of alerts.data??[]){
      const prof=a.profiles as {telegram_user_id:number;bot_blocked_at:string|null}|null;const prod=a.products as {name:string;shop_published:boolean;availability:string;stock_mode:string;stock_quantity:number|null}|null;
      const stillOk=prod&&prod.shop_published&&prod.availability==='in_stock'&&(prod.stock_mode!=='tracked'||(prod.stock_quantity??0)>0);
      if(prof&&!prof.bot_blocked_at&&stillOk){
        const esc=(v:string)=>v.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
        const r=await tg('sendMessage',{chat_id:prof.telegram_user_id,text:`✓ <b>${esc(prod.name)}</b> is back in stock!`,parse_mode:'HTML',reply_markup:{inline_keyboard:[[{text:'🛒 Buy now',callback_data:`prod:${a.product_id}`}]]}}).catch(()=>({ok:false,error_code:0}));
        if(!r.ok&&(r as {error_code?:number}).error_code===403)await db.from('profiles').update({bot_blocked_at:new Date().toISOString()}).eq('telegram_user_id',prof.telegram_user_id);
        if(r.ok)sent++;else failed++;
      }
      await db.from('product_stock_alerts').update({notified_at:new Date().toISOString()}).eq('id',a.id);
    }
    const expired=await db.from('shop_orders').select('id').eq('status','awaiting_payment').lt('expires_at',new Date().toISOString()).limit(50);
    for(const o of expired.data??[])await db.rpc('shop_cancel_atomic',{_id:o.id,_status:'expired',_reason:'Unpaid order expired',_actor:'system'});
    return {ok:true,delayed:delayed.data,sent,failed};
  }finally{await releaseLock('marketplace:jobs');}
}