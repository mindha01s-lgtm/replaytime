// Cek apakah permintaan berasal dari user yang diblokir admin (per akun atau nomor HP).
// User yang diblokir ditolak dengan alasan "maintenance" (Website dalam perbaikan).
import { findMembershipByPassword } from "./membership-password.ts";
import { viewerBlocked } from "./viewer-security.ts";

export function normPhone(p: unknown): string {
  let d = String(p ?? "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("0")) d = "62" + d.slice(1);
  else if (d.startsWith("8")) d = "62" + d;
  return d;
}

export async function isRequestBlocked(
  supabase: any,
  req: Request,
  opts: { tokens?: unknown[]; password?: unknown; phone?: unknown; email?: unknown; browser?: unknown } = {},
): Promise<boolean> {
    const userIds = new Set<string>();
    const phones = new Set<string>();
    const emails = new Set<string>();
    const addPhone = (p: unknown) => { const n = normPhone(p); if (n.length >= 8) phones.add(n); };
    addPhone(opts.phone);
    // Submitted emails are relevant to purchase checks, never an authentication claim.
    if (opts.email) emails.add(String(opts.email).trim().toLowerCase());
    const browser = String(opts.browser || '').slice(0, 200);

    const auth = req.headers.get("Authorization") || "";
    const jwt = auth.replace(/^Bearer\s+/i, "");
    if (jwt && jwt.split(".").length === 3) {
      const { data } = await supabase.auth.getUser(jwt).catch(() => ({ data: null }));
      const uid = data?.user?.id;
      if (uid) userIds.add(uid);
      if (data?.user?.email) emails.add(data.user.email.toLowerCase());
    }

    const toks = (opts.tokens || []).map((t) => String(t || "").trim()).filter((t) => t.length >= 6 && t.length <= 128);
    if (toks.length) {
      const [mt, od, bt, st, rt] = await Promise.all([
        supabase.from("membership_tokens").select("id,phone").in("token", toks),
        supabase.from("orders").select("user_id,user_phone").in("access_token", toks),
        supabase.from("show_bundle_tokens").select("user_id,phone").in("token", toks),
        supabase.from("active_show_tokens").select("id").in("token", toks),
        supabase.from("replay_personal_tokens").select("id").in("token", toks),
      ]);
      for (const result of [mt, od, bt, st, rt]) if (result.error) throw result.error;
      for (const row of [...(mt.data || []), ...(st.data || []), ...(rt.data || [])]) {
        if (await viewerBlocked(supabase, '', null, row.id)) return true;
      }
      (mt.data || []).forEach((r: any) => addPhone(r.phone));
      (od.data || []).forEach((r: any) => { addPhone(r.user_phone); if (r.user_id) userIds.add(r.user_id); });
      (bt.data || []).forEach((r: any) => { addPhone(r.phone); if (r.user_id) userIds.add(r.user_id); });
    }

    if (opts.password) {
      const m = await findMembershipByPassword(supabase, String(opts.password));
      if (m?.phone) addPhone(m.phone);
    }

    // Database normalizes both saved and submitted numbers. Never fail open on lookup errors.
    const identities = [
      ...[...userIds].map(uid => ({ _user_id: uid })),
      ...[...phones].map(phone => ({ _phone: phone })),
      ...[...emails].map(email => ({ _email: email })),
      ...(browser ? [{ _browser: browser }] : []),
    ];
    for (const identity of identities) {
      const { data, error } = await supabase.rpc('service_buyer_blocked', identity);
      if (error) throw error;
      if (data === true) return true;
    }
    return false;
}
