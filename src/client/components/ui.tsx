import { useEffect, useState } from 'preact/hooks';
import { withoutAnimation } from '../../shared/card.ts';

let showToast: ((message: string) => void) | null = null;

export function toast(message: string) {
  showToast?.(message);
}

export function Toaster() {
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    showToast = (m) => {
      setMessage(m);
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 2200);
    };
    return () => {
      showToast = null;
      clearTimeout(timer);
    };
  }, []);
  return message ? (
    <div class="toast" role="status">
      {message}
    </div>
  ) : null;
}

export async function copyText(text: string, what = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // The clipboard API needs a secure context; fall back to a hidden textarea.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  toast(what);
}

export function Spinner() {
  return <div class="spinner" aria-label="Loading" />;
}

export function PageLoading() {
  return (
    <div class="page" style={{ display: 'grid', placeItems: 'center', minHeight: '40vh' }}>
      <Spinner />
    </div>
  );
}

// The logo: a tiny contribution graph.
export function Logo({ size = 22 }: { size?: number }) {
  const cells = [0.35, 0.6, 1, 0.6, 1, 0.35, 1, 0.35, 0.6];
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true">
      {cells.map((o, i) => (
        <rect x={(i % 3) * 7.5} y={Math.floor(i / 3) * 7.5} width="6.5" height="6.5" rx="1.6" fill="var(--accent)" opacity={o} />
      ))}
    </svg>
  );
}

export function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'card';
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Rasterises an SVG in the browser, at `scale` times its size, as a PNG. */
export function svgToPng(svg: string, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    // Without the fade-in, as the canvas could catch the card while it is still invisible.
    const url = URL.createObjectURL(new Blob([withoutAnimation(svg)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth * scale;
      canvas.height = img.naturalHeight * scale;
      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the PNG'))), 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not draw the card'));
    };
    img.src = url;
  });
}

export function timeAgo(ms: number): string {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
