INSERT INTO public.payment_methods (name, provider, currency, network, recipient, enabled, channel, display_order)
SELECT 'USDT (BEP-20)', 'usdt_bep20', 'USDT', 'BSC / BEP-20', '0x7D80e3E0D91728a63F8B6131dA40475Ca16c76DC', true, 'telegram', 1
WHERE NOT EXISTS (SELECT 1 FROM public.payment_methods WHERE provider='usdt_bep20' AND channel='telegram');