import jsQR from 'jsqr';
import { useCallback, useEffect, useRef, useState } from 'react';

type Detector = { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> };
declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => Detector;
  }
}

export type ScannerState = 'idle' | 'starting' | 'scanning' | 'denied' | 'unsupported';

/**
 * Camera QR scanning in the browser. Uses the native BarcodeDetector when present and falls back to jsQR on a
 * canvas frame. The camera stops on a result, on `stop()` and on unmount. Nothing leaves the device.
 */
export function useQrScanner(onResult: (text: string) => void) {
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const frame = useRef<number>(0);
  const callback = useRef(onResult);
  callback.current = onResult;
  const [state, setState] = useState<ScannerState>('idle');

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setState((s) => (s === 'scanning' || s === 'starting' ? 'idle' : s));
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setState('unsupported');
    setState('starting');
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
    } catch {
      return setState('denied');
    }
    const el = video.current;
    if (!el) return stop();
    el.srcObject = stream.current;
    el.setAttribute('playsinline', 'true');
    await el.play().catch(() => undefined);
    setState('scanning');
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let busy = false;
    const tick = async () => {
      if (!stream.current) return;
      if (!busy && el.readyState >= 2 && el.videoWidth > 0) {
        busy = true;
        try {
          let text: string | undefined;
          if (detector) {
            text = (await detector.detect(el))[0]?.rawValue;
          } else if (ctx) {
            canvas.width = el.videoWidth;
            canvas.height = el.videoHeight;
            ctx.drawImage(el, 0, 0);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' })?.data;
          }
          if (text) {
            stop();
            callback.current(text);
            return;
          }
        } catch {
          /* a failed frame is skipped */
        }
        busy = false;
      }
      frame.current = requestAnimationFrame(() => void tick());
    };
    frame.current = requestAnimationFrame(() => void tick());
  }, [stop]);

  useEffect(() => stop, [stop]);
  return { video, state, start, stop };
}
