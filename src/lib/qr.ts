import QRCode from 'qrcode';
import type { Paper } from '../types/qapgs';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an opaque confidential code (e.g. HC-7K9M-2X4Q) that does NOT expose Set A/B/C to students.
 */
export function generateConfidentialPaperCode(prefix = 'HC'): string {
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let p1 = '';
  let p2 = '';
  for (let i = 0; i < 4; i++) {
    p1 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    p2 += CODE_ALPHABET[bytes[i + 4] % CODE_ALPHABET.length];
  }
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'HC';
  return `${cleanPrefix}-${p1}-${p2}`;
}

export function getDisplayPaperCode(paper: Pick<Paper, 'id' | 'paperCode'>): string {
  if (paper.paperCode && paper.paperCode.trim()) {
    return paper.paperCode.trim();
  }
  const tail = paper.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-8) || '00000001';
  return `HC-${tail.slice(0, 4)}-${tail.slice(4).padEnd(4, 'X')}`;
}

/**
 * Encodes confidential paper verification payload into QR without exposing Set A/B/C labels.
 */
export function buildPaperQrPayload(
  paper: Pick<Paper, 'id' | 'paperCode' | 'subjectCode' | 'examType' | 'examMonthYear' | 'version'>
): string {
  const code = getDisplayPaperCode(paper);
  return `HINDUSTAN-QAPGS|CODE:${code}|SUB:${paper.subjectCode}|EXAM:${paper.examType}|SESS:${paper.examMonthYear}|VER:v${paper.version || 1}`;
}

export async function generateQrDataUrl(payload: string, width = 160): Promise<string> {
  return QRCode.toDataURL(payload, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Resizes and compresses an uploaded question diagram image (JPEG/PNG) so it fits safely in Firestore & DOCX.
 */
export async function compressDiagramImage(file: File, maxWidth = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        if (dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.65);
        }
        if (dataUrl.length > 200000) {
          reject(new Error('Diagram image is still too large after compression. Choose a simpler or smaller image.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
