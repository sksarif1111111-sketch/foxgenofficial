import { test, expect } from "bun:test";
import { bannerSlides } from "./product-banner";

const p = (id, purchasable = true, featured = false) => ({ id, purchasable, featured });

test("banner shows only products that can be ordered right now", () => {
  const slides = bannerSlides([p("a"), p("sold", false), p("b")]);
  expect(slides.map((s) => s.product.id)).toEqual(["a", "b"]);
});

test("admin offers come first, featured products next, and nothing repeats", () => {
  const offers = [{ id: "o1", title: "Gemini week", badge: "Limited", product: { id: "b" } }, { id: "o2", title: "Gone", badge: null, product: { id: "sold" } }];
  const slides = bannerSlides([p("a"), p("b"), p("c", true, true), p("sold", false)], offers);
  expect(slides.map((s) => s.product.id)).toEqual(["b", "c", "a"]);
  expect(slides[0].headline).toBe("Gemini week");
  expect(slides[1].headline).toBeNull();
});

test("banner keeps at most the requested number of slides", () => {
  expect(bannerSlides(Array.from({ length: 12 }, (_, i) => p(String(i))), [], 8)).toHaveLength(8);
});
