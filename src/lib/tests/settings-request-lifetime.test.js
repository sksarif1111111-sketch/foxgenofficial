import { expect, test, mock } from 'bun:test';
const reads = [];
const db = {from: () => ({select: () => new Promise(resolve => reads.push(resolve))})};
mock.module('@/integrations/supabase/client.server', () => ({supabaseAdmin: db}));
const {getSettings, clearSettingsCache} = await import('../hub.server');

test('a stalled request cannot trap the next settings read', async () => {
  clearSettingsCache();
  const first = getSettings();
  const second = getSettings();
  expect(reads.length).toBe(2);
  reads[1]({data:[{key:'site_url',value:'https://foxyaihub.com'}],error:null});
  expect((await second)['site_url']).toBe('https://foxyaihub.com');
  reads[0]({data:[],error:null});
  await first;
});
test('completed settings remain cached but saving invalidates stale in-flight reads', async () => {
  clearSettingsCache();
  const stale = getSettings();
  const index = reads.length - 1;
  clearSettingsCache();
  reads[index]({data:[{key:'value',value:'old'}],error:null});
  await stale;
  const fresh = getSettings();
  expect(reads.length).toBe(index + 2);
  reads[index + 1]({data:[{key:'value',value:'new'}],error:null});
  expect((await fresh)['value']).toBe('new');
  const count = reads.length;
  expect((await getSettings())['value']).toBe('new');
  expect(reads.length).toBe(count);
});
