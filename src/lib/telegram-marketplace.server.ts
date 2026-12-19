import { db, tg, acquireLock, cachedMemberCount, type Profile } from './hub.server';
import { createOrder, maxUnits, shopProductById, shapeProduct, hasSellingPrice, cancelOrder, submitPayment, type ShopProduct } from './shop.server';
import { orderStatus, paymentExpired } from './store-order.policy';
import { quantityRows, orderTime } from './telegram-marketplace.policy';
import { memberLabel } from './member-number';
import { dualPrice } from './wallet-rate';
import { paymentMenu } from './telegram-payment-menu';
import { styledKeyboard, type TelegramButton } from './telegram-navigation';
import { categoryOf } from './store-categories';
import { brandById, brandGroups, brandOf, matchesSearch, OTHER_BRAND } from './store-brands';
import { backAction, cleanOrigin, listOrigin, withOrigin, CATEGORY_ORIGIN, SEARCH_ORIGIN } from './telegram-back';
import { storeTelegramProof } from './payment-proof.server';
import type { Json } from '@/integrations/supabase/types';
import { BRAND } from './brand';
import { botProductCard, sortForCatalogue, type ProductStats } from './telegram-catalogue';
import { paymentDisplayName, paymentDisplayNetwork, paymentReferenceLabel } from './payment-display';
import { upiQrVersion } from './upi-qr';
type Button = TelegramButton;
type Keyboard = Button[][];
const esc = (v: unknown) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const home: Keyboard = [[{ text: '🛒 Cart', callback_data: 'cart' }, { text: '⬅️ Home', callback_data: 'menu' }]];
export async function walletBalance(profileId: string) {
  const balance = await db.from('wallets').select('balance_usd').eq('profile_id',profileId).maybeSingle();
  return Number(balance.data?.balance_usd ?? 0);
}
/** Order totals from one SQL aggregate, with the wallet read in parallel. */
export async function buyerStats(profile: Pick<Profile, 'id'>) {
  const [agg, balance] = await Promise.all([db.rpc('bot_buyer_stats', { _profile_id: profile.id }), walletBalance(profile.id)]);
  if (agg.error) throw new Error('Could not read orders');
  const s = agg.data as { placed: number; completed: number; pending: number; totals: Array<{ currency: string; total: number }> };
  return { placed: Number(s.placed ?? Number(s.completed) + Number(s.pending)), completed: Number(s.completed), pending: Number(s.pending), balance, spent: (s.totals ?? []).map(t => `${Number(t.total).toFixed(2)} ${t.currency === 'XTR' ? '⭐' : t.currency}`).join(' · ') || '0.00 USD' };
}
const LIST_COLUMNS = 'id,name,emoji,image_url,logo_url,price_usdt,price_inr,price_stars,stock_mode,stock_quantity,availability,max_per_order,shop_order,created_at';
/** Live publication and stock are read on each visit; one bounded catalogue query. */
export async function cachedProductList(inrRate = 100): Promise<ShopProduct[]> {
  const { data, error } = await db.from('products').select(LIST_COLUMNS).eq('shop_published', true).eq('supplier_removed', false).neq('status', 'archived').order('shop_order').order('id').limit(1000);
  if (error) throw new Error('Could not load products');
  return sortForCatalogue((data ?? []).filter(r => hasSellingPrice(r)).map(r => shapeProduct(r as Record<string, unknown>, 'website', inrRate)));
}
type ProductRow = Record<string, unknown> & { id: string; min_per_order: number | null; warranty_label: string | null; product_type: string; telegram_image_file_id: string | null; telegram_image_source: string | null };
/** One product read: returns the raw row (extra fields) plus the shaped product, or null if not for sale. */
async function productOnce(id: string, inrRate = 100) {
  const { data } = await db.from('products').select('*').eq('id', id).maybeSingle();
  if (!data || !data.shop_published || data.status === 'archived' || data.supplier_removed || !hasSellingPrice(data)) return null;
  return { row: data as unknown as ProductRow, p: shapeProduct(data as Record<string, unknown>, 'website', inrRate) };
}
/** Real delivered sales and buyer ratings for one product; null when unavailable. */
export async function productStats(id: string): Promise<ProductStats | null> {
  const r = await db.rpc('product_public_stats', { _product_ids: [id] });
  const row = (r.data as Array<{ sold: number; rating_avg: number | null; rating_count: number }> | null)?.[0];
  return row ? { sold: Number(row.sold), ratingAvg: row.rating_avg === null ? null : Number(row.rating_avg), ratingCount: Number(row.rating_count) } : null;
}
export async function marketplaceBot(input: { profile: Profile; chatId: number; action: string; text: string; settings: Record<string,string>; callbackId?: string; photoId?: string; render?: (body: string, keys: Keyboard, image?: string | null, opts?: { preview?: boolean }) => Promise<string | undefined | void> }) {
  const { profile, chatId, text, settings } = input;
  let action = input.action;
  const configuredRate = Number(settings['inr_per_usd'] || 100);
  const inrRate = Number.isFinite(configuredRate) && configuredRate >= 1 && configuredRate <= 10000 ? configuredRate : 100;
  const botCurrency: 'INR' | 'USD' = profile.display_currency ?? (profile.country_code === 'IN' || ['hi','bn'].includes((profile.language_code ?? '').toLowerCase()) ? 'INR' : 'USD');
  const send = async (body: string, keys: Keyboard = home, image?: string | null, cached?: { fileId: string | null; source: string | null; productId: string }) => {
    if (image?.startsWith('/')) image = new URL(image, settings['site_url'] || 'https://foxyaihub.com').href;
    if (input.render) {
      const url = image && /^https:\/\//.test(image) && body.length <= 1024 ? image : undefined;
      // Reuse Telegram's stored copy of this exact product image instead of the remote URL.
      const reuse = url && cached?.fileId && cached.source === url ? cached.fileId : undefined;
      const fileId = await input.render(body, keys, reuse ?? url);
      if (url && cached && !reuse && typeof fileId === 'string') void db.from('products').update({ telegram_image_file_id: fileId, telegram_image_source: url }).eq('id', cached.productId).then(() => undefined, () => undefined);
      return;
    }
    if (image && /^https:\/\//.test(image) && body.length <= 1024) {
      const r = await tg('sendPhoto',{ chat_id:chatId,photo:image,caption:body,parse_mode:'HTML',reply_markup:{inline_keyboard:styledKeyboard(keys)} });
      if (r.ok) return;
    }
    const result = await tg('sendMessage',{chat_id:chatId,text:body,parse_mode:'HTML',disable_web_page_preview:true,reply_markup:{inline_keyboard:styledKeyboard(keys)}});
    if (!result.ok) throw new Error('Telegram message failed');
  };
  /** Product card: one text message with the picture as a large preview above it. */
  const sendCard = async (body: string, keys: Keyboard, image: string) => {
    if (image.startsWith('/')) image = new URL(image, settings['site_url'] || 'https://foxyaihub.com').href;
    if (!/^https:\/\//.test(image)) { await send(body, keys); return; }
    if (input.render) { await input.render(body, keys, image, { preview: true }); return; }
    const r = await tg('sendMessage',{chat_id:chatId,text:body,parse_mode:'HTML',link_preview_options:{url:image,show_above_text:true,prefer_large_media:true},reply_markup:{inline_keyboard:styledKeyboard(keys)}});
    if (!r.ok) throw new Error('Telegram message failed');
  };
  const support: Button = { text:'💬 Help', url:settings['support_url'] || 'https://t.me/FoXGENSPORT' };
  // Typed input and the search-results Back action read the current customer session.
  const session = (text || input.photoId || action==='searched') ? await db.from('shop_bot_sessions').select('*').eq('profile_id',profile.id).maybeSingle() : { data: null };
  const state = session.data && Date.now()-Date.parse(session.data.updated_at)<1800000 ? session.data : null;
  const saveState = async (name:string,data:Record<string,Json>) => { await db.from('shop_bot_sessions').upsert({profile_id:profile.id,state:name,data,updated_at:new Date().toISOString()}); };
  const clear = async () => { await db.from('shop_bot_sessions').delete().eq('profile_id',profile.id); };
  const ordersHome: Keyboard = [[{text:'🏠 Home',callback_data:'menu'}]];
  const expireOwnOrders = async () => {
    const result = await db.rpc('shop_expire_unpaid', { _profile: profile.id });
    if (result.error) throw new Error('Could not refresh order expiry');
  };
  const detail = async (id:string) => {
    await expireOwnOrders();
    const o = await db.from('shop_orders').select('*').eq('id',id).eq('profile_id',profile.id).maybeSingle();
    if (o.error) throw new Error('Could not read order');
    if (!o.data) { await send('Order unavailable.',[...ordersHome,[{text:'⬅️ Back to My Orders',callback_data:'myorders'}],...home]); return; }
    const items = await db.from('shop_order_items').select('product_name,quantity,product_id').eq('order_id',id);
    if (items.error) throw new Error('Could not read order items');
    const clock = orderTime(o.data.confirmed_at,o.data.delivered_at,Number(settings['shop_delivery_sla_minutes'] || 30));
    const keys:Keyboard = [...ordersHome,[{text:'📦 Track Order',callback_data:`order:${id}`},support]];
    if (o.data.status==='awaiting_payment' && !paymentExpired(o.data)) keys.push([{text:'Submit payment proof',callback_data:`proof:${id}`},{text:'Cancel',callback_data:`cancelshop:${id}`}]);
    if (['expired','cancelled','rejected'].includes(o.data.status)) keys.push([{text:'🛍️ Retry in Shop',callback_data:'shop'}]);
    keys.push([{text:'⬅️ Back to My Orders',callback_data:'myorders'}],...home);
    const expiry = o.data.status === 'awaiting_payment' && o.data.expires_at ? Math.max(0,Math.ceil((Date.parse(o.data.expires_at)-Date.now())/60000)) : null;
    await send(`<b>${esc(o.data.order_number)}</b>\n${(items.data??[]).map(i=>`${esc(i.product_name)} ×${i.quantity}`).join('\n')}\nStatus: ${o.data.status==='delivered'?'✅ ':''}${esc(orderStatus(o.data))}\nTotal: ${o.data.currency==='XTR' ? `${o.data.stars_total} ⭐` : `${o.data.total} ${esc(o.data.currency)}`}\nMethod: ${esc(o.data.payment_method_name || '—')}\nOrdered: ${esc(o.data.created_at.slice(0,16).replace('T',' '))} UTC\n${o.data.delivered_at ? `Delivered: ${esc(o.data.delivered_at.slice(0,16).replace('T',' '))} UTC\n` : ''}${expiry === null ? '' : `Payment time left: ${expiry} min\n`}${clock ? `Delivery target: ${esc(settings['shop_delivery_sla_minutes'] || 30)} min\n${clock}\n` : ''}${o.data.info_request ? `More information needed: ${esc(o.data.info_request)}` : ''}`,keys);
  };
  if (action==='menu') { if (session.data) await clear(); return false; }
  if (action==='virtual' || action==='reseller') { await send('This option has been removed.',[[support],...home]); return true; }
  if (action==='promo_stop' || action==='promo_start') {
    // The owner keeps store notices on for everyone; buttons on older messages no longer switch them off.
    await send('🔔 Store updates are on for all members.', home);
    return true;
  }
  if (action==='currency') {
    const next = botCurrency === 'INR' ? 'USD' : 'INR';
    await db.from('profiles').update({ display_currency: next, updated_at: new Date().toISOString() }).eq('id', profile.id);
    profile.display_currency = next;
    await send(next === 'INR' ? '₹ Prices now show INR first with the approximate dollar value.' : '$ Prices now show US dollars only.', [[{ text: next === 'INR' ? '$ Switch to USD' : '₹ Switch to INR', callback_data: 'currency' }], [{ text: '👤 Profile', callback_data: 'storeprofile' }], ...home]);
    return true;
  }
  if (action==='wallet' || action==='storeprofile') {
    const s=await buyerStats(profile);
    await send(`<b>${action==='wallet'?'WALLET':esc(profile.first_name || 'Customer')}</b>\nUsername: ${profile.telegram_username ? '@'+esc(profile.telegram_username) : 'Not set'}\nCustomer ID: ${memberLabel(profile.member_number)}\nTelegram ID: <code>${profile.telegram_user_id}</code>\nWallet: $${s.balance.toFixed(2)} USD / USDT\nReferral credits: ${profile.credits_available}\nCompleted orders: ${s.completed}\nPending orders: ${s.pending}\nTotal spent: ${esc(s.spent)}\nJoined: ${esc(profile.created_at.slice(0,10))}`,[...(action==='wallet' ? [[{text:'💰 Add funds',callback_data:'addfunds'},{text:'Wallet history',callback_data:'walletlog'}]] : [[{text:'Credits & earnings',callback_data:'me'}, ...(profile.status==='active' ? [{text:'👥 Invite & Earn',callback_data:'invite'}] : [{text:'🔒 Complete tasks',callback_data:'tasks'}])],[{text:'🎁 Free Rewards',callback_data:'rewards'}],[{text:'📋 Copy Member ID',copy_text:{text:memberLabel(profile.member_number)}}]]),[{text:'📦 My Orders',callback_data:'myorders'}],...home]); return true;
  }
  if(action==='walletlog') {
    const [ledger,deposits]=await Promise.all([db.from('wallet_transactions').select('amount_usd,kind,created_at').eq('profile_id',profile.id).order('created_at',{ascending:false}).limit(20),db.from('wallet_topup_requests').select('amount,currency,status,created_at').eq('profile_id',profile.id).order('created_at',{ascending:false}).limit(20)]);
    await send(`<b>WALLET HISTORY · Latest 20</b>\n${(ledger.data??[]).map(r=>`${esc(r.kind)}: ${r.amount_usd} USD · ${r.created_at.slice(0,10)}`).join('\n')||'No transactions'}\n\n<b>DEPOSITS</b>\n${(deposits.data??[]).map(r=>`${r.amount} ${esc(r.currency)} · ${esc(r.status)}`).join('\n')||'No deposits'}`,[[{text:'👛 Wallet',callback_data:'wallet'}],...home]);return true;
  }
  if(action==='search'||action.startsWith('search:')){const from=cleanOrigin(action.slice(7));await saveState('search',{from});await send('🔍 Send a product name to search.',[[{text:'⬅ Back',callback_data:backAction(from)}]]);return true;}
  if(action==='categories') {
    const products=await cachedProductList(inrRate);
    // Telegram allows 100 buttons on one message; the brand grid stays below that.
    const groups=brandGroups(products.map(p=>p.name)).slice(0,84);
    const big=groups.filter(g=>g.count>=3&&g.id!==OTHER_BRAND.id);const small=groups.filter(g=>!big.includes(g));
    const chunk=(list:typeof groups,size:number)=>Array.from({length:Math.ceil(list.length/size)},(_,i)=>list.slice(i*size,i*size+size).map(g=>({text:`${g.emoji} ${g.label}`,callback_data:`brand:${g.id}:1`})));
    await send(`<b>${esc(settings['store_name']||'FOXY AI HUB')} · CATEGORY</b>\n<blockquote>${groups.length} categories · ${products.length} products\nTap a category to see everything in it.</blockquote>`,[[{text:`🛍 All products (${products.length})`,callback_data:'shop'}],...chunk(big,2),...chunk(small,3),[{text:'🔍 Search',callback_data:`search:${CATEGORY_ORIGIN}`}],...home]);return true;
  }
  const typedSearch=state?.state==='search'&&!!text&&!text.startsWith('/');
  // Back from a product opened out of search results shows those same results again.
  const lastSearch=action==='searched'&&state?.state==='searched'?state.data as Record<string,unknown>:null;
  const searching=typedSearch||!!lastSearch;
  if(action==='searched'&&!lastSearch) action='shop';
  if(action==='shop'||action.startsWith('shop:')||action.startsWith('brand:')||action.startsWith('category:')||searching) {
    const [all,members]=await Promise.all([cachedProductList(inrRate),Promise.resolve().then(()=>cachedMemberCount()).catch(()=>null)]);
    const parts=action.split(':');
    const brand=action.startsWith('brand:')?brandById(parts[1]??''):null;
    const category=action.startsWith('category:');
    let filtered=all; let page=Number(parts[brand?2:1])||1;
    if(category) { filtered=all.filter(p=>categoryOf(p.name)===action.slice(9));page=1; }
    if(brand) filtered=all.filter(p=>brandOf(p.name).id===brand.id);
    let searchFrom='';
    if(searching) { const q=(lastSearch?String(lastSearch['q']??''):text).trim().slice(0,120);searchFrom=cleanOrigin(String((lastSearch??(state?.data as Record<string,unknown>|undefined))?.['from']??''));filtered=all.filter(p=>matchesSearch(p.name,q));if(typedSearch) await saveState('searched',{q,from:searchFrom});page=1; }
    const paged=!category&&!searching;
    const pages=paged?Math.max(1,Math.ceil(filtered.length/8)):1;page=Math.min(pages,Math.max(1,page));
    const rows=paged?filtered.slice((page-1)*8,page*8):filtered.slice(0,40);
    // Each product button remembers this list page, so Back returns here.
    const origin=paged?listOrigin({brand:brand?.id??null,page}):searching?SEARCH_ORIGIN:'';
    const list=brand?`brand:${brand.id}:`:'shop:';
    const pager=[...(page>1?[{text:'◀ Previous',callback_data:`${list}${page-1}`}]:[]),...(page<pages?[{text:'Next ▶',callback_data:`${list}${page+1}`}]:[])];
    const title=brand?`${brand.emoji} ${esc(brand.label.toUpperCase())}`:searching?'SEARCH RESULTS':'PRODUCTS';
    await send(`<b>${esc(settings['store_name']||'FOXY AI HUB')} · ${title}</b>${members===null?'':`\n👥 <b>${members.toLocaleString('en-US')}</b> members`}\n<blockquote>${paged?`Page ${page}/${pages} · `:''}${filtered.length} products\nTap a product to see price, stock and buy.</blockquote>${rows.length?'':`\n${all.length ? 'No products found.' : 'No products available right now. Check back soon.'}`}`,[...rows.map(p=>[{text:`${p.purchasable?'○':'●'} ${p.emoji||'🛍️'} ${p.name}`.slice(0,60),callback_data:withOrigin(`prod:${p.id}`,origin),style:(p.purchasable?'success':'danger') as Button['style']}]),...(pager.length?[pager]:[]),[{text:'🔄 Refresh',callback_data:paged?`${list}${page}`:searching?'searched':'shop'},{text:'🔍 Search',callback_data:searching?withOrigin('search',searchFrom):withOrigin('search',origin)},...(brand||searching||category?[]:[{text:'🗂 Category',callback_data:'categories'}])],...(searching?[[{text:'⬅ Back',callback_data:backAction(searchFrom)}]]:brand||category?[[{text:'⬅ Back to category',callback_data:'categories'}]]:[]),...(all.length?[]:[[support]]),...home]);return true;
  }
  const site=(settings['site_url']||'https://foxyaihub.com').replace(/\/+$/,'');
  if(action.startsWith('prod:')) {
    const [id='',fromList]=action.slice(5).split(':');const origin=cleanOrigin(fromList);
    const back:Button={text:'⬅ Back',callback_data:backAction(origin)};
    const [found,stats]=await Promise.all([productOnce(id, inrRate),productStats(id).catch(()=>null)]);
    if(!found){await send('Product unavailable.');return true;}
    const {p}=found;
    const web:Button={text:'🌐 View on website',url:`${site}/product/${p.id}`};
    const image=p.image_url||p.logo_url||BRAND.logo;
    const card=botProductCard({...p,warranty_label:found.row.warranty_label,requires_buyer_email:false,delivery_method:'telegram_chat'}, botCurrency, stats);
    if(!p.purchasable){
      const sub=await db.from('product_stock_alerts').select('id').eq('profile_id',profile.id).eq('product_id',p.id).is('notified_at',null).maybeSingle();
      await sendCard(`${card}\n\n${sub.data?'🔔 You will be notified when it is back.':'Tap Notify me and we will message you when it is back in stock.'}`,[[sub.data?{text:'🔕 Cancel notification',callback_data:withOrigin(`unnotify:${p.id}`,origin)}:{text:'🔔 Notify me',callback_data:withOrigin(`notify:${p.id}`,origin),style:'success'}],[web],[support,back]],image);
      return true;
    }
    const limit=maxUnits(p);const min=found.row.min_per_order??1;
    await sendCard(`${card}\n\n🛒 <b>Select Quantity</b>\n📦 Available: <b>${limit}</b>${min>1?` · Minimum: <b>${min}</b>`:''}`,[...quantityRows(limit,min).map(row=>row.map(n=>({text:`${n}×`,callback_data:withOrigin(`buy:${p.id}:${n}`,origin)}))),[{text:'✏️ Custom Quantity',callback_data:withOrigin(`customqty:${p.id}`,origin)}],[{text:`➕ Add ${min} to cart`,callback_data:`ca:${p.id}:${min}`},...(limit>=5&&min<=5?[{text:'➕ Add 5',callback_data:`ca:${p.id}:5`}]:[])],[web],[support,back]],image);return true;
  }
  if(action.startsWith('details:')) {
    const [detailId='',detailFrom]=action.slice(8).split(':');const origin=cleanOrigin(detailFrom);
    const found=await productOnce(detailId, inrRate);
    if(!found){await send('Product unavailable.');return true;}
    const {p}=found;const row=found.row;
    const lines=(title:string,items:string[])=>items.length?`\n<b>${title}</b>\n${items.map((item,index)=>title==='Activation steps'?`${index+1}. ${esc(item)}`:`• ${esc(item)}`).join('\n')}\n`:'';
    const extras=p.extra_sections.map(section=>`\n<b>${esc(section.title)}</b>\n${esc(section.text)}`).join('\n');
    const body=`<b>${esc(p.name)}</b>\n${row.warranty_label?`Warranty: ${esc(row.warranty_label)}\n`:''}${p.delivery_time?`Delivery time: ${esc(p.delivery_time)}\n`:''}Product type: ${esc(row.product_type)}\nDelivery: Telegram chat\n\n${esc(p.description||p.short_description||'')}\n${lines('Features',p.features)}${lines('Requirements',p.requirements)}${p.installation_instructions?`\n<b>How to use</b>\n${esc(p.installation_instructions)}`:''}${lines('Activation steps',p.activation_steps)}${extras}${lines('Important notes',p.important_notes)}${p.replacement_policy?`\n<b>Replacement policy</b>\n${esc(p.replacement_policy)}`:''}\n${esc(p.terms||'')}`;
    await send(body.slice(0,3900),[...(p.purchasable?[[{text:'🛒 Buy · choose quantity',callback_data:withOrigin(`qty:${p.id}`,origin)}]]:[]),[{text:'⬅ Back',callback_data:withOrigin(`prod:${p.id}`,origin)}]]);return true;
  }
  if(action.startsWith('rate:')) {
    const [,orderId,raw]=action.split(':');const rating=Number(raw);
    if(!orderId||!Number.isInteger(rating)||rating<1||rating>5){await send('Rating unavailable.');return true;}
    const o=await db.from('shop_orders').select('id,status').eq('id',orderId).eq('profile_id',profile.id).maybeSingle();
    if(!o.data||o.data.status!=='delivered'){await send('Only delivered orders can be rated.',[[{text:'📦 My Orders',callback_data:'myorders'}],...home]);return true;}
    const items=await db.from('shop_order_items').select('product_id').eq('order_id',orderId);
    const rows=[...new Set((items.data??[]).map(i=>i.product_id).filter((v):v is string=>!!v))].map(product_id=>({order_id:orderId,product_id,profile_id:profile.id,rating,updated_at:new Date().toISOString()}));
    if(rows.length){const r=await db.from('product_reviews').upsert(rows,{onConflict:'order_id,product_id'});if(r.error)throw new Error('Could not save rating');}
    await send(`${'⭐'.repeat(rating)}\n<b>Thank you for your rating!</b>`,[[{text:'🛍️ Shop',callback_data:'shop'}],...home]);return true;
  }
  if(action.startsWith('notify:')||action.startsWith('unnotify:')) {
    const on=action.startsWith('notify:');const [id='',fromList]=action.slice(on?7:9).split(':');const origin=cleanOrigin(fromList);
    const found=await productOnce(id, inrRate);if(!found){await send('Product unavailable.');return true;}
    if(on){const r=await db.from('product_stock_alerts').upsert({profile_id:profile.id,product_id:id,notify_pending_at:null,notified_at:null},{onConflict:'profile_id,product_id'});if(r.error)throw new Error('Could not save alert');}
    else await db.from('product_stock_alerts').delete().eq('profile_id',profile.id).eq('product_id',id);
    await send(on?`🔔 <b>You'll be notified</b>\nWe will message you as soon as ${esc(found.p.name)} is back in stock.`:'🔕 Notification cancelled.',[[on?{text:'🔕 Cancel notification',callback_data:withOrigin(`unnotify:${id}`,origin)}:{text:'🔔 Notify me',callback_data:withOrigin(`notify:${id}`,origin)}],[{text:'⬅ Back to product',callback_data:withOrigin(`prod:${id}`,origin)}],...home]);return true;
  }
  // Browsing and notifications are open to everyone; ordering needs the community tasks verified first.
  const buying=/^(qty|customqty|buy|pay|buystars|coupon|couponrm|ca|cs|cartquote|cartpay):/.test(action)||['cartcheckout','cartcoupon','cartcouponrm'].includes(action)||(!!text&&!text.startsWith('/')&&(state?.state==='quantity'||state?.state==='coupon'||state?.state==='cartcoupon'));
  if(buying&&profile.status!=='active'){
    const [fresh,tasks]=await Promise.all([db.from('profiles').select('status').eq('id',profile.id).maybeSingle(),db.from('social_tasks').select('id',{count:'exact',head:true}).eq('enabled',true)]);
    if(!fresh.error&&!tasks.error&&fresh.data?.status!=='active'&&(tasks.count??0)>0){
      const productId=action.includes(':')?action.split(':')[1]??'':String((state?.data as Record<string,unknown>|undefined)?.['productId']??'');
      await send('🔒 <b>ONE STEP BEFORE YOU BUY</b>\n<blockquote>Complete the quick community tasks to unlock ordering. It only takes a moment, then you can order straight away.</blockquote>',[[{text:'📋 Complete tasks',callback_data:'tasks',style:'success'}],...(/^[0-9a-f-]{36}$/i.test(productId)?[[{text:'⬅ Back to product',callback_data:`prod:${productId}`}]]:[]),...home]);
      return true;
    }
  }
  const paymentInstructions=async(o:Awaited<ReturnType<typeof createOrder>>)=>{
    if(o.payment_reference?.startsWith('WALLET-')||o.status!=='awaiting_payment'||paymentExpired(o)){await detail(o.id);return;}
      const m=await db.from('payment_methods').select('*').eq('id',o.payment_method_id??'').maybeSingle();const config=m.data?.config as Record<string,unknown>|undefined;
      await send(`💳 <b>${esc(m.data ? paymentDisplayName(m.data) : o.payment_method_name)}</b>\n━━━━━━━━━━━━━━\n🧾 Order: ${esc(o.order_number)}\n💰 Amount: <b>${o.total} ${esc(o.currency)}</b>\n${m.data ? `Network: ${esc(paymentDisplayNetwork(m.data) ?? '—')}\n` : ''}Recipient: <code>${esc(o.payment_recipient)}</code>\n${esc(config?.['account_name']||config?.['recipient_name']||'')}\n${esc(m.data?.instructions||`Send the exact amount, then submit your ${paymentReferenceLabel(m.data??{provider:'',currency:o.currency})} and payment screenshot.`)}\n${m.data?.provider === 'upi' ? '\n📷 Scan the code above with any UPI app — the amount is already filled in.\n' : ''}\n⏳ Payment remains under review until approved.`,[[{text:'📋 Copy recipient',copy_text:{text:o.payment_recipient||''}},{text:'📋 Copy amount',copy_text:{text:String(o.total)}}],[{text:`🧾 Send ${m.data?.provider==='upi'?'UTR number':'Order ID'}`,callback_data:`proof:${o.id}`}],[{text:'📸 Send payment screenshot',callback_data:`proof:${o.id}`}],[{text:'✖ Cancel order',callback_data:`cancelshop:${o.id}`}],[{text:'📦 Order details',callback_data:`order:${o.id}`}],...home],m.data?.provider==='upi'&&o.payment_recipient&&o.total?`/api/public/upi-qr?am=${o.total}&tn=${encodeURIComponent(o.order_number)}&v=${upiQrVersion(o.payment_recipient)}`:typeof config?.['qr_url']==='string'?config['qr_url']:null);

  };
  if(state?.state==='cartcoupon'&&text&&!text.startsWith('/')){await clear();const {setBotCouponChoice}=await import('./coupons.server');await setBotCouponChoice(profile.id,text.trim().slice(0,40));action='cartcheckout';}
  if(await (await import('./telegram-cart.server')).telegramCart({profile,action,text,currency:botCurrency,getProduct:id=>productOnce(id,inrRate),send,saveState,finish:paymentInstructions,...(input.callbackId?{requestKey:input.callbackId}:{})})) return true;
  const confirm=async(id:string,qty:number,origin='')=>{
    const [found,methods,balance]=await Promise.all([productOnce(id, inrRate),db.from('payment_methods').select('*').eq('channel','telegram').eq('enabled',true).order('display_order'),walletBalance(profile.id)]);
    const p=found?.p;if(!p||!p.purchasable||!Number.isInteger(qty)||qty<(found.row.min_per_order??1)||qty>maxUnits(p)){await send('Quantity unavailable. Open the product again.');return;}
    if(methods.error) throw new Error('Could not load payment methods');
    const total=p.price_usdt===null?null:Math.round(p.price_usdt*qty*100)/100;
    const totalInr=p.price_inr===null?null:Math.round(p.price_inr*qty*100)/100;
    const { botCouponChoice, quoteCoupon, setBotCouponChoice } = await import('./coupons.server');
    const chosen=await botCouponChoice(profile.id);
    let cq:Awaited<ReturnType<typeof quoteCoupon>>|null=null;
    if(chosen&&total!==null){cq=await quoteCoupon({code:chosen,productId:p.id,quantity:qty,channel:'telegram',currency:'USDT',customerKey:`tg:${profile.telegram_user_id}`});if(!cq.ok)await setBotCouponChoice(profile.id,null);}
    const couponLine=cq?.ok?`\n🎟 <b>${esc(cq.code)}</b> applied — ${cq.type==='percent'?`${cq.value}% off`:'discount'} (−$${cq.discount.toFixed(2)})\n💵 New total: <b>$${cq.total.toFixed(2)}</b>`:cq&&!cq.ok?`\n<i>🎟 ${esc(cq.error)}</i>`:'';
    const payTotal=cq?.ok?cq.total:total;
    const enough=payTotal!==null&&balance>=payTotal;
    const totalLabel=total===null?'—':totalInr!==null?`₹${Math.round(totalInr)} INR · $${total.toFixed(2)} USD`:`$${total.toFixed(2)} USD`;
    await send(`🧾 <b>${esc(p.name)}</b> × ${qty}\n💵 Total: <b>${totalLabel}</b>${couponLine}\n👛 Your balance: <b>$${balance.toFixed(2)}</b>${total!==null&&!enough?'\n<i>Balance is not enough — choose another method below.</i>':''}\n<i>💳 Visa / Mastercard — coming soon</i>`,[[{text:`➕ Add ${qty} to cart`,callback_data:`ca:${p.id}:${qty}`}],...paymentMenu(p.id,qty,methods.data??[],p,balance,payTotal),[cq?.ok?{text:'✖ Remove coupon',callback_data:withOrigin(`couponrm:${p.id}:${qty}`,origin)}:{text:'🎟 Apply coupon',callback_data:withOrigin(`coupon:${p.id}:${qty}`,origin)}],...(p.price_stars?[[{text:`⭐ Telegram Stars · ${p.price_stars*qty}`,callback_data:`buystars:${p.id}:${qty}`}]]:[]),[{text:'⬅ Change quantity',callback_data:withOrigin(`qty:${p.id}`,origin)}],...home]);
  };
  if(action==='soon'){await send('Coming Soon — this payment method is not supported yet.');return true;}
  if(action.startsWith('qty:')) {
    const [qtyId='',fromList]=action.slice(4).split(':');const origin=cleanOrigin(fromList);
    const found=await productOnce(qtyId, inrRate);if(!found){await send('Product unavailable.');return true;}
    const p=found.p;const limits={data:found.row};const limit=maxUnits(p);await send(`🛒 <b>Select Quantity</b>\n\n<b>${esc(p.name)}</b>\n💵 Unit price: ${esc(dualPrice(p, botCurrency))}\n📦 Available: <b>${limit}</b>`,[...quantityRows(limit,limits.data?.min_per_order??1).map(row=>row.map(n=>({text:`${n}×`,callback_data:withOrigin(`buy:${p.id}:${n}`,origin)}))),[{text:'✏️ Custom Quantity',callback_data:withOrigin(`customqty:${p.id}`,origin)}],[{text:`➕ Add ${limits.data?.min_per_order??1} to cart`,callback_data:`ca:${p.id}:${limits.data?.min_per_order??1}`},...(limit>=5&&(limits.data?.min_per_order??1)<=5?[{text:'➕ Add 5',callback_data:`ca:${p.id}:5`}]:[])],[{text:'⬅ Back to product',callback_data:withOrigin(`prod:${p.id}`,origin)}],...home]);return true;
  }
  if(action.startsWith('customqty:')){const [customId='',fromList]=action.slice(10).split(':');const found=await productOnce(customId, inrRate);if(!found||!found.p.purchasable){await send('Product unavailable.');return true;}const limit=maxUnits(found.p);const min=found.row.min_per_order??1;await saveState('quantity',{productId:customId,origin:cleanOrigin(fromList)});await send(`✏️ <b>Custom Quantity</b>\n\n<b>${esc(found.p.name)}</b>\n💵 Unit price: ${esc(dualPrice(found.p, botCurrency))}\n📦 Available: <b>${limit}</b>${min>1?`\nMinimum: ${min}`:''}\n\nType how many you want (for example ${Math.min(limit,Math.max(min,12))}) and send it.`,[[{text:'⬅ Back',callback_data:withOrigin(`prod:${customId}`,cleanOrigin(fromList))}]]);return true;}
  if(state?.state==='quantity'&&text&&!text.startsWith('/')){const data=state.data as Record<string,unknown>;const pid=String(data['productId']);const want=Number(text.trim());const found=await productOnce(pid, inrRate);if(found?.p.purchasable){const limit=maxUnits(found.p);const min=found.row.min_per_order??1;if(!Number.isInteger(want)||want<min||want>limit){await send(`📦 Available: <b>${limit}</b>. Send a whole number from ${min} to ${limit}.`,[[{text:'⬅ Back',callback_data:withOrigin(`prod:${pid}`,cleanOrigin(String(data['origin']??'')))}]]);return true;}}await clear();await confirm(pid,want,cleanOrigin(String(data['origin']??'')));return true;}
  if(action.startsWith('coupon:')){const [,id='',q,fromList]=action.split(':');await saveState('coupon',{productId:id,quantity:Number(q),origin:cleanOrigin(fromList)});await send('🎟 Send your coupon code.');return true;}
  if(action.startsWith('couponrm:')){const [,id,q,fromList]=action.split(':');const { setBotCouponChoice } = await import('./coupons.server');await setBotCouponChoice(profile.id,null);await confirm(id??'',Number(q),cleanOrigin(fromList));return true;}
  if(state?.state==='coupon'&&text&&!text.startsWith('/')){const data=state.data as Record<string,unknown>;await clear();const { setBotCouponChoice } = await import('./coupons.server');await setBotCouponChoice(profile.id,text.trim().slice(0,40));await confirm(String(data['productId']),Number(data['quantity']),cleanOrigin(String(data['origin']??'')));return true;}
  if(action.startsWith('buy:')){const [,id,q,fromList]=action.split(':');await confirm(id??'',Number(q),cleanOrigin(fromList));return true;}
  if(action.startsWith('pay:')||action.startsWith('buystars:')) {
    const [,id,q,method]=action.split(':');
    if (!await acquireLock(`checkout:${profile.id}:${id}:${q}:${method??'stars'}`,3000)) {
      await send('Your checkout is processing. Open My Orders in a moment; no second order was created.', [[{text:'📦 My Orders',callback_data:'myorders'}],...home]);
      return true;
    }
    let methodId=method;
    if(action.startsWith('pay:') && ['wallet','upi','binance_id','usdt_bep20'].includes(method??'')) {
      const selected=await db.from('payment_methods').select('id').eq('channel','telegram').eq('enabled',true).eq('provider',method??'').order('display_order').limit(1).maybeSingle();
      if(selected.error||!selected.data){await send('Payment method unavailable. Please reopen the order summary.');return true;}
      methodId=selected.data.id;
    }
    const { botCouponChoice, setBotCouponChoice } = await import('./coupons.server');
    const couponCode=action.startsWith('pay:')?await botCouponChoice(profile.id):null;
    let o:Awaited<ReturnType<typeof createOrder>>;
    try{o=await createOrder({couponCode,channel:'telegram',profileId:profile.id,telegramUserId:profile.telegram_user_id,customerName:[profile.first_name,profile.last_name].filter(Boolean).join(' '),productId:id??'',quantity:Number(q),paymentMethodId:methodId,checkoutKey:input.callbackId?`telegram:${input.callbackId}`:undefined});}
    catch(e){const m=e instanceof Error?e.message:'';if(couponCode&&!/stock|unavailable|wallet|Invalid|mismatch|method/i.test(m)){await setBotCouponChoice(profile.id,null);await send(`🎟 ${esc(m)}\nThe coupon was removed. Open the order summary again.`,[[{text:'🧾 Order summary',callback_data:`buy:${id}:${q}`}],...home]);return true;}throw e;}
    if(couponCode) await setBotCouponChoice(profile.id,null);
    if(o.currency==='XTR') { const p=await shopProductById(id??'','telegram');await tg('sendInvoice',{chat_id:chatId,title:(p?.name||'Order').slice(0,32),description:`Order ${o.order_number}`,payload:o.id,currency:'XTR',prices:[{label:'Order total',amount:o.stars_total}]}); }
    else if(o.payment_reference?.startsWith('WALLET-')) {await detail(o.id);return true;}
    else {await paymentInstructions(o);    }return true;
  }
  if(action.startsWith('proof:')){const o=await db.from('shop_orders').select('id,status,currency').eq('id',action.slice(6)).eq('profile_id',profile.id).eq('channel','telegram').maybeSingle();if(o.data?.status!=='awaiting_payment'){await send('This order is not awaiting payment.');return true;}const label=paymentReferenceLabel({provider:'',currency:o.data.currency});await saveState('reference',{orderId:o.data.id,label});await send(`📸 Send your payment screenshot or your ${label} first. Both are needed for payment review.`);return true;}
  const refLabel=String((state?.data as Record<string,unknown>|undefined)?.['label']??paymentReferenceLabel(null));
  if(state?.state==='reference'&&input.photoId){await saveState('photo_reference',{...(state.data as Record<string,Json>),photoId:input.photoId});await send(`🧾 Screenshot received. Now send your ${refLabel} (6–200 characters).`);return true;}
  if(state?.state==='photo_reference'&&text&&!text.startsWith('/')){if(text.length<6||text.length>200){await send(`Enter the exact ${refLabel} (6–200 characters).`);return true;}const data=state.data as Record<string,unknown>;const id=String(data['orderId']);const owned=await db.from('shop_orders').select('id').eq('id',id).eq('profile_id',profile.id).eq('channel','telegram').maybeSingle();if(!owned.data)throw new Error('Order unavailable');await submitPayment(id,text,await storeTelegramProof('orders',id,String(data['photoId'])));await clear();await send('⏳ <b>PAYMENT UNDER REVIEW</b>\nScreenshot and payment reference received. Payment is not confirmed until approved.',[[{text:'📦 Track order',callback_data:`order:${id}`}],...home]);return true;}
  if(state?.state==='reference'&&text&&!text.startsWith('/')){if(text.length<6||text.length>200){await send(`Enter the exact ${refLabel} (6–200 characters).`);return true;}await saveState('evidence',{...(state.data as Record<string,Json>),reference:text});await send('Send the payment screenshot as a photo.');return true;}
  if(state?.state==='evidence'&&input.photoId){const data=state.data as Record<string,unknown>;const id=String(data['orderId']);const o=await db.from('shop_orders').select('id').eq('id',id).eq('profile_id',profile.id).eq('channel','telegram').maybeSingle();if(!o.data)throw new Error('Order unavailable');await submitPayment(id,String(data['reference']),await storeTelegramProof('orders',id,input.photoId));await clear();await send('⏳ Proof submitted. Your payment is under review; no payment has been confirmed yet.',[[{text:'📦 Track order',callback_data:`order:${id}`}],...home]);return true;}
  if(action==='myorders'||action.startsWith('myorders:')) {
    await expireOwnOrders();
    const page=Math.min(10000,Math.max(1,Math.floor(Number(action.split(':')[1])||1)));
    const result=await db.from('shop_orders').select('id,order_number,status,currency,total,stars_total,payment_method_name,created_at,delivered_at,expires_at,shop_order_items(product_name,quantity)').eq('profile_id',profile.id).order('created_at',{ascending:false}).order('id').range((page-1)*8,page*8);
    if(result.error)throw new Error('Could not load orders');
    const orders=(result.data??[]).slice(0,8);
    const amount=(o:typeof orders[number])=>o.currency==='XTR'?`${o.stars_total} ⭐`:`${o.total} ${o.currency}`;
    const content=orders.map(o=>`${esc(o.order_number)} · ${esc(orderStatus(o))}\n${o.shop_order_items.map(i=>`${esc(i.product_name)} ×${i.quantity}`).join(', ')}\n${esc(amount(o))} · ${esc(o.payment_method_name||'—')} · ${o.created_at.slice(0,10)}${o.delivered_at?`\n✅ Delivered: ${o.delivered_at.slice(0,16).replace('T',' ')} UTC`:''}`).join('\n\n');
    await send(`<b>MY ORDERS</b> · Page ${page}\n\n${content|| (page===1?'📭 You have not placed any orders yet.':'No orders on this page.')}`.slice(0,3900),[...ordersHome,...orders.map(o=>[{text:(()=>{const tail=` · ${amount(o)} · ${(o.payment_method_name||'—').slice(0,5)} · ${orderStatus(o).slice(0,7)} · ${o.created_at.slice(5,10)}`;const qty=`×${o.shop_order_items.reduce((n,i)=>n+i.quantity,0)}`;const name=(o.shop_order_items[0]?.product_name||'Product').slice(0,Math.max(1,60-o.order_number.length-tail.length-qty.length-1));return `${o.order_number} ${name}${qty}${tail}`;})(),callback_data:`order:${o.id}`}]),...(orders.length||page>1?[[...(page>1?[{text:'◀ Previous',callback_data:`myorders:${page-1}`}]:[]),...(result.data?.length===9?[{text:'Next ▶',callback_data:`myorders:${page+1}`}]:[])]]:[]),[{text:'🛍️ Browse Shop',callback_data:'shop'}],...home]);
    return true;
  }
  if(action.startsWith('order:')){await detail(action.slice(6));return true;}
  if(action.startsWith('cancelshop:')){const id=action.slice(11);const o=await db.from('shop_orders').select('id').eq('id',id).eq('profile_id',profile.id).eq('channel','telegram').maybeSingle();if(!o.data)throw new Error('Order unavailable');await cancelOrder(id,'customer','Customer cancelled');await detail(id);return true;}
  return false;
}