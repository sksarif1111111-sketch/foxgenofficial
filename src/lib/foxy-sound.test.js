import { expect, test } from "bun:test";
import { registerTap } from "./foxy-sound";

test("a single touch is not a hit, three quick taps make Foxy angry", () => {
  let state = registerTap([], 1000);
  expect(state.hit).toBe(false);
  state = registerTap(state.taps, 1300);
  expect(state.hit).toBe(false);
  state = registerTap(state.taps, 1600);
  expect(state.hit).toBe(true);
  expect(state.taps).toEqual([]);
});
test("slow taps never count as hitting", () => {
  let state = registerTap([], 0);
  state = registerTap(state.taps, 2000);
  state = registerTap(state.taps, 4000);
  expect(state.hit).toBe(false);
});
