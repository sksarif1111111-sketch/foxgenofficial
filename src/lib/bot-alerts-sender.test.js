import { afterEach, expect, mock, test } from "bun:test";

// No external message is sent by this test. The durable queue and Telegram transport are isolated.
const state = { batch: [], profiles: [], sends: [], writes: [], rpcs: [], result: { ok: true } };
const db = {
  rpc: async (name, args) => {
    state.rpcs.push({ name, args });
    if (name === "bot_alert_enqueue") return { data: { alert_id: "alert-one", audience: 3 }, error: null };
    if (name === "bot_alert_expire_stale") return { data: 0, error: null };
    const batch = state.batch; state.batch = [];
    return { data: batch, error: null };
  },
  from(table) {
    let patch = null;
    const filters = [];
    const builder = {
      select() { return builder; },
      update(value) { patch = value; return builder; },
      eq(key, value) { filters.push([key, value]); return builder; },
      lt() { return builder; },
      lte() { return builder; },
      in(key, value) { filters.push([key, value]); return builder; },
      then(resolve, reject) {
        if (patch) state.writes.push({ table, patch, filters });
        return Promise.resolve({ data: table === "profiles" ? state.profiles : [], count: 0, error: null }).then(resolve, reject);
      },
    };
    return builder;
  },
};
mock.module("@/lib/hub.server", () => ({
  db, acquireLock: async () => true, releaseLock: async () => {},
  getSettings: async () => ({ bot_alerts_night: "send" }), logActivity: async () => {},
  tg: async (method, payload) => { state.sends.push({ method, payload }); return state.result; },
}));
mock.module("@/lib/shop.server", () => ({ shapeProduct: () => ({}) }));
const { queueAnnouncement, pumpBotAlerts } = await import("./bot-alerts.server");
const row = (id, profile, kind = "announcement") => ({ delivery_id: id, profile_id: profile, chat_id: 100, kind, product_id: kind === "announcement" ? null : "product-one", message: "A notice", image_url: null });

afterEach(() => { state.batch = []; state.profiles = []; state.sends = []; state.writes = []; state.rpcs = []; state.result = { ok: true }; });

test("an announcement is durably queued before sending, with no quiet-hours delay", async () => {
  const before = Date.now();
  const result = await queueAnnouncement("Bot maintenance <soon>");
  expect(result.ok).toBe(true);
  expect(result.audience).toBe(3);
  expect(state.sends.length).toBe(0);
  const enqueue = state.rpcs.find(rpc => rpc.name === "bot_alert_enqueue");
  expect(enqueue.args._kind).toBe("announcement");
  expect(enqueue.args._message).toContain("&lt;soon&gt;");
  expect(Date.parse(enqueue.args._not_before) - before).toBeLessThan(1000);
});

test("sending includes opted-out announcement users but never blocked chats or opted-out product users", async () => {
  state.profiles = [
    { id: "active", promo_opt_out: false, bot_blocked_at: null },
    { id: "opted-out", promo_opt_out: true, bot_blocked_at: null },
    { id: "blocked", promo_opt_out: false, bot_blocked_at: "2026-12-04T00:00:00Z" },
  ];
  state.batch = [row("d1", "active"), row("d2", "opted-out"), row("d3", "blocked"), row("d4", "opted-out", "product_hot")];
  const result = await pumpBotAlerts();
  expect(result.sent).toBe(2);
  expect(state.sends.length).toBe(2);
  expect(state.writes.filter(write => write.patch.status === "blocked").length).toBe(2);
  expect(state.writes.some(write => write.patch.status === "sent" && write.filters.some(([key, value]) => key === "id" && value.includes("d2")))).toBe(true);
});

test("Telegram rate limiting returns the refused messages to the queue and stops claiming more", async () => {
  state.profiles = [{ id: "active", promo_opt_out: false, bot_blocked_at: null }];
  state.batch = [row("d1", "active"), row("d2", "active")];
  state.result = { ok: false, error_code: 429, parameters: { retry_after: 30 } };
  await pumpBotAlerts();
  expect(state.sends.length).toBe(2);
  expect(state.rpcs.filter(rpc => rpc.name === "bot_alert_claim").length).toBe(1);
  expect(state.writes.filter(write => write.patch.status === "pending").length).toBe(2);
  expect(state.writes.some(write => write.patch.status === "sent")).toBe(false);
});

test("unconfirmed Telegram outcomes are marked failed rather than automatically sent twice", async () => {
  state.profiles = [{ id: "active", promo_opt_out: false, bot_blocked_at: null }];
  state.batch = [row("d1", "active")];
  state.result = { ok: false, error_code: 0, description: "Connection interrupted" };
  await pumpBotAlerts();
  expect(state.sends.length).toBe(1);
  expect(state.writes.some(write => write.patch.status === "failed" && write.patch.last_error === "Connection interrupted")).toBe(true);
  expect(state.writes.some(write => write.patch.status === "pending")).toBe(false);
});

test("a sending run keeps claiming small groups until the queue is empty, and stops at its time budget", async () => {
  state.profiles = [{ id: "active", promo_opt_out: false, bot_blocked_at: null }];
  const groups = [[row("d1", "active"), row("d2", "active")], [row("d3", "active")], []];
  const original = db.rpc;
  db.rpc = async (name, args) => { state.rpcs.push({ name, args }); return name === "bot_alert_claim" ? { data: groups.shift() ?? [], error: null } : { data: 0, error: null }; };
  const result = await pumpBotAlerts(5000);
  expect(result.sent).toBe(3);
  expect(state.rpcs.filter(rpc => rpc.name === "bot_alert_claim").every(rpc => rpc.args._limit <= 25)).toBe(true);
  const endless = async (name, args) => { state.rpcs.push({ name, args }); return name === "bot_alert_claim" ? { data: [row(`e${state.rpcs.length}`, "active")], error: null } : { data: 0, error: null }; };
  db.rpc = endless; state.rpcs = [];
  const started = Date.now();
  await pumpBotAlerts(150);
  db.rpc = original;
  expect(Date.now() - started).toBeLessThan(1500);
  expect(state.rpcs.filter(rpc => rpc.name === "bot_alert_claim").length).toBeGreaterThan(1);
  expect(state.rpcs.some(rpc => rpc.name === "bot_alert_expire_stale" && rpc.args._hours === 3)).toBe(true);
});
