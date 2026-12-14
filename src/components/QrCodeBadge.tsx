import { useEffect, useState } from 'react';
import { generateQrDataUrl } from '../lib/qr';

interface QrCodeBadgeProps {
  payload: string;
  paperCode: string;
  size?: number;
  label?: string;
}

export function QrCodeBadge({
  payload,
  paperCode,
  size = 64,
  label = 'Paper Code',
}: QrCodeBadgeProps) {
  const [src, setSrc] = useState<string>('');

  useEffect(() => {
    let active = true;
    generateQrDataUrl(payload, Math.max(size * 2, 140))
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc('');
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  return (
    <div className="inline-flex items-center gap-2.5 border border-slate-300 rounded px-2.5 py-1.5 bg-white text-left">
      {src ? (
        <img
          src={src}
          alt={`QR verification code ${paperCode}`}
          width={size}
          height={size}
          className="block shrink-0"
        />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="bg-slate-100 border border-slate-200 shrink-0"
        />
      )}
      <div className="leading-tight">
        <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
          {label}
        </p>
        <p className="font-mono text-xs font-bold text-slate-900 mt-0.5">
          {paperCode}
        </p>
      </div>
    </div>
  );
}
