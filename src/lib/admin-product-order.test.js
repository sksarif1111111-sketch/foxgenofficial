import { expect, test } from "bun:test";
import { orderAdminProducts } from "./admin-product-order";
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
