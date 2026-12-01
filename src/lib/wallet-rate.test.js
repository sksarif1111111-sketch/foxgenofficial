import { test, expect } from 'bun:test';
import { walletUsd, dualPrice } from './wallet-rate';
test('100 rupees adds exactly one funded wallet dollar', () => { expect(walletUsd(100, 'INR')).toBe(1); expect(walletUsd(250, 'INR')).toBe(2.5); });
test('one USDT remains one wallet dollar', () => { expect(walletUsd(1, 'USDT')).toBe(1); });
test('Telegram shows both INR and USD, rupees first, keeping the Indian selling price', () => { expect(dualPrice({ price_usdt: 1, price_inr: 150 })).toBe('₹150 INR · $1.00 USD'); });
test('every Telegram member sees both prices whatever their country', () => { expect(dualPrice({ price_usdt: 14.99, price_inr: 1499 }, 'INR')).toBe('₹1499 INR · $14.99 USD'); });
test('a product without an INR price still shows USD', () => { expect(dualPrice({ price_usdt: 14.99, price_inr: null }, 'USD')).toBe('$14.99 USD'); });