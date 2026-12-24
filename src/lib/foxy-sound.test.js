import { expect, test } from "bun:test";
import { nextSantaPhrase, OPENING_JINGLE_NOTES, registerTap, SANTA_PHRASES, armOpeningJingle, playOpeningJingle } from "./foxy-sound";
import { seasonPosterPath } from "./season-offer";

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

test("opening jingle plays the full Jingle Bells bell motif in chronological order", () => {
  expect(OPENING_JINGLE_NOTES.length).toBeGreaterThanOrEqual(8);
  for (let i = 1; i < OPENING_JINGLE_NOTES.length; i++) {
    expect(OPENING_JINGLE_NOTES[i].at).toBeGreaterThan(OPENING_JINGLE_NOTES[i - 1].at);
  }
});

test("robot Santa reaction cycles through all festive bell + voice phrases", () => {
  expect(SANTA_PHRASES.length).toBe(3);
  expect(nextSantaPhrase(0)).toBe(0);
  expect(nextSantaPhrase(1)).toBe(1);
  expect(nextSantaPhrase(2)).toBe(2);
  expect(nextSantaPhrase(3)).toBe(0);
  for (const phrase of SANTA_PHRASES) {
    expect(phrase.bells.length).toBeGreaterThan(0);
    expect(phrase.voice.length).toBeGreaterThan(0);
  }
});

test("opening music is disabled while robot reaction phrases remain available", () => {
  expect(playOpeningJingle()).toBe(false);
  expect(armOpeningJingle()()).toBeUndefined();
  expect(SANTA_PHRASES[0].bells.length).toBeGreaterThan(0);
});

test("seasonal popup runs on storefront pages and never on admin routes", () => {
  expect(seasonPosterPath("/")).toBe(true);
  expect(seasonPosterPath("/shop")).toBe(true);
  expect(seasonPosterPath("/admin")).toBe(false);
  expect(seasonPosterPath("/hub-admin")).toBe(false);
});
