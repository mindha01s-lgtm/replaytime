export type DokuDiagnostic = {
  code: 'authorization_failed' | 'provider_rejected' | 'timeout' | 'unavailable';
  message: string;
  http_status?: number;
};

/** Never serialize raw exceptions, upstream bodies, or credential validation results. */
export function dokuDiagnostic(error: unknown): DokuDiagnostic {
  if (error instanceof Error) {
    const authorization = /^Otorisasi DOKU gagal \(HTTP ([1-5]\d{2})\)\.$/.exec(error.message);
    if (authorization) return {
      code: 'authorization_failed',
      message: 'Otorisasi DOKU belum berhasil. Periksa konfigurasi SNAP pada akun DOKU yang sesuai dengan mode pembayaran.',
      http_status: Number(authorization[1]),
    };
    const rejection = /^DOKU menolak permintaan \(HTTP ([1-5]\d{2}), kode \d*\)\.$/.exec(error.message);
    if (rejection) return {
      code: 'provider_rejected',
      message: 'DOKU belum menyetujui permintaan pembayaran. Periksa pengaturan layanan QRIS pada akun DOKU.',
      http_status: Number(rejection[1]),
    };
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return {
      code: 'timeout',
      message: 'Waktu tunggu DOKU habis. Periksa status tagihan yang sama sebelum mencoba kembali.',
    };
  }
  return {
    code: 'unavailable',
    message: 'Pemeriksaan DOKU belum selesai; penyebabnya belum dapat dipastikan. Periksa pengaturan integrasi melalui formulir aman.',
  };
}