import { describe, expect, it } from 'vitest';
import { isTelegramOrderRequest, isTelegramPurchaseCallback } from '../../supabase/functions/_shared/telegram-purchase-policy';

describe('Telegram buyer purchases disabled', () => {
  it('rejects all old buyer purchase buttons', () => {
    for (const type of ['s', 'r', 'o']) expect(isTelegramPurchaseCallback(`b:${type}:item`)).toBe(true);
  });
  it('rejects direct Telegram orders even with empty or forged chat IDs', () => {
    for (const id of [123, 0, null, 'fake']) expect(isTelegramOrderRequest({ telegram_chat_id: id })).toBe(true);
    expect(isTelegramOrderRequest({ phone: '6281234567890', kind: 'show' })).toBe(false);
  });
  it('keeps old payment checks and admin link commands separate', () => {
    for (const data of ['c:old-order', 'adm:pending', 'menu:show']) expect(isTelegramPurchaseCallback(data)).toBe(false);
  });
});