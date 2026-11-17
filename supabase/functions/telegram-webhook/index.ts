import { primeReplayHost } from '../_shared/replay-origin.ts';
// Telegram: katalog website, akses pesanan lama, dan perintah admin privat.
// Pembelian pengguna hanya melalui website.
//
// Perintah:
//   /start [KODE] — mulai / hubungkan akun (kode dari halaman Profil)
//   /show         — daftar show aktif + tautan website
//   /replay       — daftar replay terbaru + harga
//   /beli         — panduan singkat pembelian
//   /status       — cek pembayaran order terakhir
//   /token        — link token pembelian terakhir
//   /akun         — status akun & nomor terhubung
//   /bantuan      — daftar perintah
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  sendTelegram, sendTelegramRich, answerCallbackQuery, setBotCommands,
  deriveTelegramWebhookSecret, safeEqual, type InlineKeyboard,
} from '../_shared/telegram.ts';

import { isTelegramPurchaseCallback } from '../_shared/telegram-purchase-policy.ts';
import { handleAdminText, handleAdminCallback } from './admin-commands.ts';

type Admin = ReturnType<typeof createClient>;

const SITE = 'https://realtime48show.my.id';

/** Identitas pembeli Telegram (tanpa nomor WhatsApp). */
const tgPhone = (chatId: number) => `tg${chatId}`;

function normalizePhone(raw: string) {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) return '62' + d.slice(1);
  if (d.startsWith('8')) return '62' + d;
  return d;
}

const rupiah = (n: number) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');

function fmtDate(date?: string, time?: string) {
  if (!date) return '';
  try {
    const d = new Date(`${date}T${(time || '00:00:00').padEnd(8, ':00').slice(0, 8)}+07:00`);
    return d.toLocaleString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB';
  } catch { return date; }
}

const HELP_TEXT = [
  '🎬 *REALTIME48 · ReplayTime Bot*',
  '━━━━━━━━━━━━━━━━━━',
  '',
  '🎫 `/show` — show aktif + harga',
  '🎬 `/replay` — replay + harga',
  '💳 `/status` — cek pembayaran terakhir',
  '🎟️ `/token` — link token terakhir',
  '👤 `/akun` — status akun',
  '❓ `/bantuan` — tampilkan menu ini',
  '',
  'Pembelian di bot Telegram dinonaktifkan.',
  'Silakan membeli show, replay, atau membership melalui website.',
  '',
  `🌐 ${SITE}`,
].join('\n');

const BOT_COMMANDS = [
  { command: 'show', description: '🎤 Daftar show aktif & harga' },
  { command: 'replay', description: '🎬 Daftar replay & harga' },
  { command: 'status', description: '💳 Cek status pembayaran' },
  { command: 'token', description: '🎟️ Link token terakhir' },
  { command: 'akun', description: '👤 Status akun Telegram' },
  { command: 'bantuan', description: '❓ Bantuan & daftar perintah' },
];

function fnUrl(name: string) {
  return `${Deno.env.get('SUPABASE_URL')}/functions/v1/${name}`;
}

async function callFn(name: string, body: Record<string, unknown>) {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const res = await fetch(fnUrl(name), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data: data as any };
}

async function getLink(admin: Admin, chatId: number) {
  // Satu chat bisa punya 2 baris: identitas semu `tg<chat_id>` dan nomor WA asli.
  const { data } = await admin.from('telegram_links')
    .select('id,phone,chat_id').eq('chat_id', chatId).limit(5);
  const rows = (data ?? []) as { id: string; phone: string; chat_id: number }[];
  return rows.find((r) => !/^tg\d+$/.test(r.phone)) ?? rows[0] ?? null;
}


async function listShows(admin: Admin, chatId: number) {
  const { data } = await admin.from('active_shows')
    .select('id,title,show_date,show_time,price_show,price_replay,replay_enabled,category,description')
    .eq('is_active', true)
    .order('show_date', { ascending: true })
    .order('show_time', { ascending: true })
    .limit(10);
  const shows = data ?? [];
  if (!shows.length) {
    await sendTelegramRich(chatId, '📭 Belum ada show aktif saat ini.\n\nCek lagi nanti ya — jadwal baru biasanya diumumkan H-1. 💖', [
      [{ text: '🌐 Buka Website', url: `${SITE}/shows` }],
    ]);
    return;
  }
  const lines: string[] = ['🎤 *SHOW AKTIF*', '━━━━━━━━━━━━━━━━━━', ''];
  const keyboard: InlineKeyboard = [];
  shows.forEach((s: any, i: number) => {
    lines.push(`*${i + 1}. ${s.title}*`);
    if (s.show_date) lines.push(`📅 ${fmtDate(s.show_date, s.show_time)}`);
    const priceShow = Number(s.price_show || 0);
    const priceReplay = Number(s.price_replay || 0);
    if (priceShow >= 100) lines.push(`🎟️ Nonton Live: *${rupiah(priceShow)}*`);
    if (s.replay_enabled && priceReplay >= 100) lines.push(`🎬 Replay: *${rupiah(priceReplay)}*`);
    lines.push('');

  });
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push('Pembelian hanya tersedia melalui website.');
  keyboard.push([{ text: '🌐 Lihat di Website', url: `${SITE}/shows` }]);
  await sendTelegramRich(chatId, lines.join('\n'), keyboard);
}

async function listReplays(admin: Admin, chatId: number) {
  const { data } = await admin.from('replays')
    .select('id,title,date,price_idr,is_offline')
    .order('date', { ascending: false })
    .limit(8);
  const rows = (data ?? []).filter((r: any) => !r.is_offline);
  if (!rows.length) {
    await sendTelegramRich(chatId, '📭 Belum ada replay tersedia.', [[{ text: '🌐 Buka Website', url: SITE }]]);
    return;
  }
  const lines: string[] = ['🎬 *REPLAY TERBARU*', '━━━━━━━━━━━━━━━━━━', ''];
  const keyboard: InlineKeyboard = [];
  rows.forEach((r: any, i: number) => {
    const price = Number(r.price_idr || 0) >= 100 ? Number(r.price_idr) : 2000;
    const d = r.date ? new Date(r.date).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
    lines.push(`*${i + 1}. ${r.title}*${d ? `\n📅 ${d}` : ''}\n🎬 *${rupiah(price)}*`, '');

  });
  lines.push('━━━━━━━━━━━━━━━━━━', 'Pembelian hanya tersedia melalui website.');
  keyboard.push([{ text: '🌐 Beli di Website', url: SITE }]);
  await sendTelegramRich(chatId, lines.join('\n'), keyboard);
}

async function checkOrder(admin: Admin, chatId: number, orderUuid: string) {
  const { data } = await callFn('check-pakasir-status', { order_id: orderUuid });
  const status = String(data?.status || '');
  if (status === 'paid') {
    await sendTelegram(chatId, '✅ *Pembayaran terkonfirmasi!*\n\nLink token sedang dikirim ke chat ini. Kalau belum muncul dalam 1 menit, ketik `/token`. 💖');
  } else {
    await sendTelegramRich(chatId, '⏳ *Pembayaran belum terdeteksi.*\n\nKalau sudah bayar, tunggu ±1 menit lalu tekan tombol di bawah lagi.', [
      [{ text: '🔄 Cek Lagi', callback_data: `c:${orderUuid}` }],
    ]);
  }
}


/** Semua identitas pembeli untuk chat ini: identitas Telegram + nomor WA (bila terhubung). */
async function identities(admin: Admin, chatId: number): Promise<string[]> {
  const list = [tgPhone(chatId)];
  const link = await getLink(admin, chatId);
  if (link?.phone && !/^tg\d+$/.test(link.phone)) list.push(normalizePhone(link.phone));
  return list;
}

async function showStatus(admin: Admin, chatId: number, phones: string[]) {
  const { data } = await admin.from('orders')
    .select('id,item_title,amount,status,created_at')
    .in('user_phone', phones)
    .order('created_at', { ascending: false })
    .limit(1).maybeSingle();
  if (!data) {
    await sendTelegram(chatId, '📭 Belum ada pembelian dari akun Telegram ini.\n\nKetik `/show` untuk melihat show yang tersedia.');
    return;
  }
  if (data.status === 'paid') {
    await sendTelegramRich(chatId, `✅ *${data.item_title}*\nStatus: *LUNAS* (${rupiah(Number(data.amount))})\n\nKetik \`/token\` untuk melihat link akses.`);
    return;
  }
  await checkOrder(admin, chatId, data.id as string);
}

async function sendTokens(admin: Admin, chatId: number, phones: string[]) {
  const { data } = await admin.from('token_deliveries')
    .select('replay_title,link,created_at')
    .in('phone', phones).order('created_at', { ascending: false }).limit(5);
  if (!data?.length) {
    await sendTelegram(chatId, '📭 Belum ada token untuk akun ini.\n\nSetelah pembayaran terkonfirmasi, token muncul di sini otomatis.');
    return;
  }
  const lines = data.map((d: any, i: number) => `${i + 1}. *${d.replay_title || 'Akses'}*\n🔗 ${d.link}`);
  await sendTelegram(chatId, `🎟️ *TOKEN TERAKHIR ANDA*\n━━━━━━━━━━━━━━━━━━\n\n${lines.join('\n\n')}`);
}

Deno.serve(async (req) => {
  await primeReplayHost();
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const TELEGRAM_API_KEY = Deno.env.get('TELEGRAM_API_KEY');
  if (!TELEGRAM_API_KEY) return new Response('Not configured', { status: 500 });
  const expectedSecret = await deriveTelegramWebhookSecret(TELEGRAM_API_KEY);
  const isSetup = req.headers.get('x-bot-setup') === expectedSecret;
  if (!isSetup && !safeEqual(req.headers.get('X-Telegram-Bot-Api-Secret-Token'), expectedSecret)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const respond = (extra: Record<string, unknown> = {}) =>
    new Response(JSON.stringify({ ok: true, ...extra }), { headers: { 'Content-Type': 'application/json' } });

  if (isSetup) {
    const res = await setBotCommands(BOT_COMMANDS);
    return respond({ commands: res.data });
  }

  let update: any;
  try { update = await req.json(); } catch { return respond(); }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  try {
    // ===== Tombol inline =====
    const cq = update.callback_query;
    if (cq) {
      const chatId = cq.message?.chat?.id;
      const data = String(cq.data || '');
      await answerCallbackQuery(cq.id, 'Diproses…');
      if (!chatId) return respond();
      if (await handleAdminCallback(admin, cq)) return respond();
      if (data === 'menu:show') { await listShows(admin, chatId); return respond(); }
      if (data === 'menu:replay') { await listReplays(admin, chatId); return respond(); }
      if (data.startsWith('c:')) {
        await checkOrder(admin, chatId, data.slice(2));
        return respond();
      }
      if (isTelegramPurchaseCallback(data)) {
        await sendTelegramRich(chatId, 'Pembelian Telegram dinonaktifkan. Silakan membeli melalui website.', [[{ text: '🌐 Beli di Website', url: `${SITE}/shows` }]]);
      }
      return respond();
    }

    const message = update.message ?? update.edited_message;
    const chatId: number | undefined = message?.chat?.id;
    if (!chatId) return respond();

    // ===== Bagikan kontak = hubungkan nomor =====
    const contact = message.contact;
    if (contact) {
      if (contact.user_id && Number(contact.user_id) !== Number(message.from?.id)) {
        await sendTelegram(chatId, '❌ Nomor yang dibagikan harus nomor Anda sendiri.');
        return respond();
      }
      const phone = normalizePhone(String(contact.phone_number || ''));
      if (!/^628\d{8,11}$/.test(phone)) {
        await sendTelegram(chatId, '❌ Nomor tidak valid. Gunakan nomor WhatsApp Indonesia.');
        return respond();
      }
      await admin.from('telegram_links').upsert(
        { phone, chat_id: chatId, linked_at: new Date().toISOString() },
        { onConflict: 'phone' },
      );
      await sendTelegramRich(
        chatId,
        `✅ *Berhasil terhubung!*\n\n📱 Nomor: \`${phone}\`\n\nPembelian hanya melalui website. Ketik \`/show\` untuk melihat daftarnya. 💖`,
        undefined,
        { reply_markup: { remove_keyboard: true } },
      );
      return respond();
    }

    const text: string = String(message?.text ?? '').trim();
    if (!text) return respond();
    const cmd = text.split(/\s+/)[0].toLowerCase().replace(/@.*$/, '');

    if (await handleAdminText(admin, chatId, text, cmd)) return respond();

    if (cmd === '/start') {
      const code = text.split(/\s+/)[1]?.trim().toUpperCase() || '';
      if (!code) {
        await sendTelegramRich(
          chatId,
          [
            '👋 *Selamat datang di ReplayTime!*',
            '━━━━━━━━━━━━━━━━━━',
            '',
            'Pembelian show, replay, dan membership hanya melalui website.',
            'Pesanan lama dan link akses tetap tersedia melalui /status dan /token.',
            '',
            HELP_TEXT,
          ].join('\n'),
          [[{ text: '🎤 Lihat Show', callback_data: 'menu:show' }], [{ text: '🎬 Replay', callback_data: 'menu:replay' }]],
        );
        return respond();
      }
      const { data: link } = await admin.from('telegram_links')
        .select('id,phone').eq('link_code', code).maybeSingle();
      if (!link) {
        await sendTelegram(chatId, '❌ Kode tidak ditemukan atau sudah tidak berlaku.\n\nBuat kode baru di halaman *Profil* website, lalu kirim `/start <KODE>` lagi.');
        return respond();
      }
      await admin.from('telegram_links')
        .update({ chat_id: chatId, linked_at: new Date().toISOString() }).eq('id', link.id);
      await sendTelegram(chatId, `✅ *Telegram berhasil terhubung!*\n\n📱 Nomor: \`${link.phone}\`\n\nKetik \`/show\` untuk melihat show yang tersedia. 💖`);
      return respond();
    }

    if (cmd === '/show' || cmd === '/shows' || text === 'menu:show') { await listShows(admin, chatId); return respond(); }
    if (cmd === '/replay') { await listReplays(admin, chatId); return respond(); }

    if (cmd === '/beli') {
      await sendTelegramRich(chatId, 'Pembelian Telegram dinonaktifkan. Silakan membeli melalui website.', [[{ text: '🌐 Beli di Website', url: `${SITE}/shows` }]]);
      return respond();
    }

    if (cmd === '/akun') {
      const link = await getLink(admin, chatId);
      const wa = link?.phone && !/^tg\d+$/.test(link.phone) ? link.phone : '';
      await sendTelegramRich(chatId, [
        '👤 *AKUN TELEGRAM*',
        '━━━━━━━━━━━━━━━━━━',
        'Pembelian hanya melalui website.',
        wa ? `📱 WhatsApp terhubung: \`${wa}\`` : '📱 WhatsApp: belum terhubung (opsional)',
        '',
        'Link pesanan lama tetap dapat dilihat melalui /token.',
      ].join('\n'), [[{ text: '🎤 Lihat Show', callback_data: 'menu:show' }]]);
      return respond();
    }

    if (cmd === '/status') { await showStatus(admin, chatId, await identities(admin, chatId)); return respond(); }
    if (cmd === '/token') { await sendTokens(admin, chatId, await identities(admin, chatId)); return respond(); }

    await sendTelegramRich(chatId, HELP_TEXT, [
      [{ text: '🎤 Show Aktif', callback_data: 'menu:show' }],
      [{ text: '🌐 Website', url: SITE }],
    ]);
  } catch (e) {
    console.error('telegram-webhook error:', String(e));
  }
  return respond();
});
