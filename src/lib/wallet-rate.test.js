import { test, expect } from 'bun:test';
import { walletUsd, dualPrice } from './wallet-rate';
test('100 rupees adds exactly one funded wallet dollar', () => { expect(walletUsd(100, 'INR')).toBe(1); expect(walletUsd(250, 'INR')).toBe(2.5); });
test('one USDT remains one wallet dollar', () => { expect(walletUsd(1, 'USDT')).toBe(1); });
test('dual price preserves existing Indian selling prices', () => { expect(dualPrice({ price_usdt: 1, price_inr: 150 })).toBe('$1.00 USDT · ₹150.00'); });
test('bot INR display puts rupees first with approximate dollars', () => { expect(dualPrice({ price_usdt: 14.99, price_inr: 1499 }, 'INR')).toBe('₹1499 · ≈ $14.99'); });
test('bot USD display hides the INR secondary price', () => { expect(dualPrice({ price_usdt: 14.99, price_inr: 1499 }, 'USD')).toBe('$14.99'); });