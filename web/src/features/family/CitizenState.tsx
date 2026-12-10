import { ApiError } from '@/lib/api/client';
import styles from './CitizenState.module.css';

/** API codes that mean "nothing published yet", not a failure the visitor can fix. */
const NOT_READY = new Set(['NO_PUBLISHED_EDITION', 'RISK_UNAVAILABLE', 'INCONSISTENT_RISK_PROFILE']);

export function CitizenLoading({ label }: { label: string }) {
  return (
    <div role="status" className={styles.state}>
      <span className={styles.spinner} aria-hidden />
      <p>{label}</p>
    </div>
  );
}

/**
 * Error messages for citizens: never shows HTTP codes, API messages or internal names.
 * `notFound` is the text for 404/503 (data not available for this person yet).
 */
export function CitizenError({
  error,
  onRetry,
  notFound,
  emergency = true,
}: {
  error: unknown;
  onRetry?: () => void;
  /** Reminds of the 123 line; off where the screen has nothing to do with risk. */
  emergency?: boolean;
  notFound: { title: string; text: string };
}) {
  const api = error instanceof ApiError ? error : undefined;
  const notReady =
    (api?.code !== undefined && NOT_READY.has(api.code)) || api?.status === 404 || api?.status === 503;
  const offline = !api && typeof navigator !== 'undefined' && !navigator.onLine;
  const title = notReady
    ? notFound.title
    : offline
      ? 'Parece que no tiene conexión a internet'
      : 'No pudimos cargar la información';
  const text = notReady
    ? notFound.text
    : offline
      ? 'Revise su conexión y vuelva a intentarlo.'
      : 'Puede ser un problema momentáneo. Intente de nuevo en unos minutos.';
  return (
    <div role="alert" className={styles.state}>
      <p className={styles.title}>{title}</p>
      <p>{text}</p>
      {onRetry && !notReady && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Intentar de nuevo
        </button>
      )}
      {emergency && (
        <p className={styles.emergency}>
          Si está en peligro, llame a la línea de emergencias <a href="tel:123">123</a>.
        </p>
      )}
    </div>
  );
}
