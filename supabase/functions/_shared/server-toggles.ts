// Saklar admin per show untuk Server 2 / Server 3 (SForge). Nilai kosong/undefined = aktif.
export type ServerFlags = { server2_enabled?: boolean | null; server3_enabled?: boolean | null } | null | undefined;

export function applyServerToggles<T extends Record<string, unknown>>(body: T, flags: ServerFlags): T {
  const out: Record<string, unknown> = { ...body };
  if (flags?.server2_enabled === false) out.server2_url = '';
  if (flags?.server3_enabled === false) out.server3_url = '';
  return out as T;
}
