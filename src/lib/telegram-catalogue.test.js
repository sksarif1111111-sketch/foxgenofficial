import { describe, it, expect } from 'bun:test';
import { sortForCatalogue, botCaption } from './telegram-catalogue';
describe('bot catalogue', () => {
  it('puts out-of-stock products last and keeps order inside each group', () => {
    const rows=[{id:'a',purchasable:false},{id:'b',purchasable:true},{id:'c',purchasable:false},{id:'d',purchasable:true}];
    expect(sortForCatalogue(rows).map(r=>r.id)).toEqual(['b','d','a','c']);
  });
  it('keeps the photo caption within Telegram\'s 1024 characters for a long description', () => {
    const c=botCaption({name:'Tool & Co',price_usdt:5,price_inr:500,stock_label:'In stock',short_description:'x <b> '.repeat(900)});
    expect(c.length).toBeLessThanOrEqual(1024);
    expect(c).toContain('Tool &amp; Co');
  });
});
