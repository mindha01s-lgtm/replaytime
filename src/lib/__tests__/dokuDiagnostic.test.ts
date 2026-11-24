import { describe, expect, it } from 'vitest';
import { dokuDiagnostic } from '../../../supabase/functions/_shared/doku-diagnostic';

describe('DOKU safe failure reporting', () => {
  it('reports only the authorization HTTP status, not raw exceptions', () => {
    const result = dokuDiagnostic(new Error('Otorisasi DOKU gagal (HTTP 401).'));
    expect(result.code).toBe('authorization_failed');
    expect(result.http_status).toBe(401);
    expect(Object.keys(result).sort()).toEqual(['code', 'http_status', 'message']);
  });
  it('does not return upstream response codes', () => {
    const result = dokuDiagnostic(new Error('DOKU menolak permintaan (HTTP 503, kode 5034700).'));
    expect(result.code).toBe('provider_rejected');
    expect(result.http_status).toBe(503);
    expect(JSON.stringify(result)).not.toContain('5034700');
  });
  it('does not serialize raw error details or credential validation outcomes', () => {
    for (const error of [new Error('SYNTHETIC_PRIVATE_VALUE'), { accessToken: 'SYNTHETIC_PRIVATE_VALUE' }, new Error('Pengaturan merchant DOKU tidak valid.')]) {
      const result = dokuDiagnostic(error);
      expect(result.code).toBe('unavailable');
      expect(JSON.stringify(result)).not.toContain('SYNTHETIC_PRIVATE_VALUE');
      expect(result.http_status).toBeUndefined();
    }
  });
  it('rejects authorization errors containing extra sensitive content', () => {
    expect(dokuDiagnostic(new Error('Otorisasi DOKU gagal (HTTP 401). SYNTHETIC_PRIVATE_VALUE')).code).toBe('unavailable');
  });
  it('reports timeout without serializing its payload', () => {
    const error = new Error('SYNTHETIC_PRIVATE_VALUE');
    error.name = 'TimeoutError';
    const result = dokuDiagnostic(error);
    expect(result.code).toBe('timeout');
    expect(JSON.stringify(result)).not.toContain('SYNTHETIC_PRIVATE_VALUE');
  });
});