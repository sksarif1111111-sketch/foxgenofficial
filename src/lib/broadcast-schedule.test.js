import { expect, test } from "bun:test";
import { broadcastDateTimeToIso, toBroadcastDateTimeInput } from "./broadcast-schedule";

test("campaign controls preserve the user's local wall-clock time", () => {
  const local = new Date(2026, 10, 30, 21, 5);
  expect(toBroadcastDateTimeInput(local)).toBe("2026-11-30T21:05");
});

test("campaign local time converts to one unambiguous UTC instant", () => {
  const local = new Date(2026, 10, 30, 21, 5);
  expect(broadcastDateTimeToIso(toBroadcastDateTimeInput(local))).toBe(local.toISOString());
  expect(() => broadcastDateTimeToIso("not-a-date")).toThrow("Choose a valid campaign start time.");
});
