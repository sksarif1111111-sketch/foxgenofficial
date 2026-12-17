import { expect, test } from 'bun:test';
import { scheduleRequestWork, withRequestWork } from './request-work.server';

test('background work is retained by the request that created it', async () => {
  const retained = [];
  let finish;
  let completed = false;
  await withRequestWork({waitUntil: work => retained.push(work)}, async () => {
    await scheduleRequestWork('crm', () => new Promise(resolve => {finish = () => {completed = true;resolve();};}));
    await scheduleRequestWork('crm', async () => {throw new Error('duplicate');});
  });
  expect(retained.length).toBe(1);
  expect(completed).toBe(false);
  finish();
  await retained[0];
  expect(completed).toBe(true);
});

test('an unfinished request does not prevent a different request from starting work', async () => {
  const retained = [];
  let finish;
  await withRequestWork({waitUntil: work => retained.push(work)}, () => scheduleRequestWork('crm', () => new Promise(resolve => {finish = resolve;})));
  let second = false;
  await withRequestWork({waitUntil: work => retained.push(work)}, () => scheduleRequestWork('crm', async () => {second = true;}));
  expect(second).toBe(true);
  expect(retained.length).toBe(2);
  finish();
  await Promise.all(retained);
});

test('without lifetime extension work completes before the response returns', async () => {
  let completed = false;
  await withRequestWork({}, () => scheduleRequestWork('crm', async () => {await Promise.resolve();completed = true;}));
  expect(completed).toBe(true);
});

test('the hosting runtime hands the lifetime extension over on the request, so queued sending outlives the reply', async () => {
  const retained = [];
  let finish;
  const request = { waitUntil(work) { retained.push(work); } };
  // Returns at once although the work is still running: the reply is not held back.
  await withRequestWork(undefined, () => scheduleRequestWork('bot-alerts', () => new Promise(resolve => { finish = resolve; })), request);
  expect(retained).toHaveLength(1);
  finish();
  await retained[0];
});
