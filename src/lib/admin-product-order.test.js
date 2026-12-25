import { expect, test } from "bun:test";
import { adminProductGroup, orderAdminProducts, resellerStockWaiting } from "./admin-product-order";
const p=(name,stock=5)=>({name,status:"active",availability:stock>0?"in_stock":"out_of_stock",stock_mode:"tracked",stock_quantity:stock});
test("in-stock products come first and out-of-stock ones last",()=>{
 const names=orderAdminProducts([p("ChatGPT Plus 1M",0),p("Spotify Premium 3M"),p("Lovable Pro",0),p("Canva Pro")]).map(r=>r.name);
 expect(names.slice(0,2).sort()).toEqual(["Canva Pro","Spotify Premium 3M"]);
 expect(names.slice(2).sort()).toEqual(["ChatGPT Plus 1M","Lovable Pro"]);
});
test("products of one brand sit together, and Google with Gemini",()=>{
 const names=orderAdminProducts([p("Gemini AI Pro 18M"),p("ChatGPT Plus 1M"),p("Lovable Pro 100"),p("Google One 2TB"),p("ChatGPT Go 1Y"),p("CDK Gemini Pro"),p("Lovable Pro 300")]).map(r=>r.name);
 const at=n=>names.indexOf(n);
 expect(Math.abs(at("ChatGPT Plus 1M")-at("ChatGPT Go 1Y"))).toBe(1);
 expect(Math.abs(at("Lovable Pro 100")-at("Lovable Pro 300"))).toBe(1);
 const google=[at("Gemini AI Pro 18M"),at("CDK Gemini Pro"),at("Google One 2TB")].sort((a,b)=>a-b);
 expect(google[2]-google[0]).toBe(2);
});
test("published products stay on top and unpublished ones go to the bottom",()=>{
 const names=orderAdminProducts([{...p("Canva Pro"),shop_published:false},{...p("Spotify Premium 3M",0),shop_published:true},{...p("Lovable Pro",0),shop_published:false},{...p("ChatGPT Plus 1M"),shop_published:true},{...p("Netflix 1M"),shop_published:true,status:"archived"}]).map(r=>r.name);
 expect(names).toEqual(["ChatGPT Plus 1M","Spotify Premium 3M","Canva Pro","Lovable Pro","Netflix 1M"]);
});
test("new reseller products wait in their own box until the owner decides",()=>{
 expect(adminProductGroup({...p("Gamma Pro"),shop_published:false,review_pending:true,reseller_product_id:"x:1"})).toBe("new");
 expect(adminProductGroup({...p("Gamma Pro"),shop_published:true,review_pending:true})).toBe("published");
 expect(adminProductGroup({...p("Gamma Pro"),shop_published:false,review_pending:false})).toBe("unpublished");
 expect(adminProductGroup({...p("Gamma Pro"),shop_published:false,review_pending:true,status:"archived"})).toBe("archived");
});
test("unpublished with reseller stock: only hidden reseller products that can be bought now",()=>{
 const base={...p("Gamma Pro"),shop_published:false,reseller_product_id:"x:1"};
 expect(resellerStockWaiting(base)).toBe(true);
 expect(resellerStockWaiting({...base,stock_quantity:0,availability:"out_of_stock"})).toBe(false);
 expect(resellerStockWaiting({...base,reseller_product_id:null})).toBe(false);
 expect(resellerStockWaiting({...base,shop_published:true})).toBe(false);
 expect(resellerStockWaiting({...base,review_pending:true})).toBe(false);
});
