export const MAX_VIEWER_STRIKES = 3;
export type ViolationKind = 'right_click' | 'inspect_shortcut' | 'screenshot_shortcut';
export function shortcutViolation(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'repeat'>): ViolationKind | null {
  if (e.repeat) return null;
  const k = e.key.toLowerCase();
  if (k === 'printscreen' || (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(k))) return 'screenshot_shortcut';
  if (k === 'f12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(k)) || (e.metaKey && e.altKey && ['i', 'j', 'c'].includes(k))) return 'inspect_shortcut';
  return null;
}
export const violationLabel = (kind: string) => ({ right_click: 'Klik kanan', inspect_shortcut: 'Pintasan inspeksi', screenshot_shortcut: 'Pintasan tangkapan layar' }[kind] || 'Tindakan terdeteksi');