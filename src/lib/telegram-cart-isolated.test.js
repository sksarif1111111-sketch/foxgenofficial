import {test,expect} from 'bun:test';
test('Telegram cart controls, combined quote, buyer isolation and callback retries',async()=>{
 const child=Bun.spawn(['bun','test','src/test/telegram-cart.test.js'],{cwd:process.cwd(),stdout:'pipe',stderr:'pipe'});
 const [code,output]=await Promise.all([child.exited,new Response(child.stderr).text()]);if(code)console.error(output);expect(code).toBe(0);
},10000);
