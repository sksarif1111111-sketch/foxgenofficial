import { test, expect } from 'bun:test';
// Transport mocks must not replace other tests' real modules in Bun's shared process.
test('Category, search Back and old notification controls through the bot renderer', async () => {
  const child = Bun.spawn(['bun', 'test', 'src/test/telegram-search.test.js'], { cwd: process.cwd(), stdout:'pipe', stderr:'pipe' });
  const [code, output] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  if(code) console.error(output);
  expect(code).toBe(0);
}, 10000);
