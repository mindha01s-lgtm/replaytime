import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { transpileModule, ModuleKind } from 'typescript';
import { expect, it, vi } from 'vitest';
import * as policy from '../../supabase/functions/_shared/telegram-purchase-policy';

function webhook() {
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const send = vi.fn(async () => ({ ok: true }));
  const adminText = vi.fn(async (_db, _chat, _text, cmd) => cmd === '/buat');
  const fetchMock = vi.fn();
  const code = transpileModule(readFileSync('supabase/functions/telegram-webhook/index.ts', 'utf8'), { compilerOptions: { module: ModuleKind.CommonJS } }).outputText;
  runInNewContext(code, {
    exports: {}, Request, Response, console, fetch: fetchMock,
    Deno: { env: { get: () => 'test-only' }, serve: (fn: typeof handler) => { handler = fn; } },
    require: (name: string) => {
      if (name.includes('telegram-purchase-policy')) return policy;
      if (name.includes('replay-origin')) return { primeReplayHost: async () => {} };
      if (name.includes('admin-commands')) return { handleAdminText: adminText, handleAdminCallback: async () => false };
      if (name.includes('/telegram.ts')) return { sendTelegram: send, sendTelegramRich: send, answerCallbackQuery: async () => {}, deriveTelegramWebhookSecret: async () => 'test-only', safeEqual: (a: string, b: string) => a === b };
      if (name.includes('supabase-js')) return { createClient: () => ({}) };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  return { send, fetchMock, adminText, call: async (update: unknown) => {
    if (!handler) throw new Error('Webhook not registered');
    return handler(new Request('https://test.invalid', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-only' }, body: JSON.stringify(update) }));
  } };
}

it('old Telegram buy callback reaches website redirect without calling payment creation', async () => {
  const app = webhook();
  const result = await app.call({ callback_query: { id: 'test', data: 'b:s:old-show', message: { chat: { id: 123 } } } });
  expect(result.status).toBe(200);
  expect(app.send).toHaveBeenCalledOnce();
  expect(app.fetchMock).not.toHaveBeenCalled();
});

it('buyer command stops at website while private admin link creation remains dispatched', async () => {
  const app = webhook();
  await app.call({ message: { chat: { id: 123 }, text: '/beli' } });
  expect(app.send).toHaveBeenCalledOnce();
  await app.call({ message: { chat: { id: 123 }, text: '/buat show' } });
  expect(app.adminText).toHaveBeenCalledTimes(2);
  expect(app.send).toHaveBeenCalledOnce();
  expect(app.fetchMock).not.toHaveBeenCalled();
});