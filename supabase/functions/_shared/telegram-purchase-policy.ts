/** New buyer orders are website-only. Old order status and admin commands remain available. */
export function isTelegramPurchaseCallback(data: string): boolean {
  return data.startsWith('b:');
}

export function isTelegramOrderRequest(body: Record<string, unknown>): boolean {
  return Object.prototype.hasOwnProperty.call(body, 'telegram_chat_id');
}