/** A provider throws ProviderError for failures; `retryable: false` stops the retries right away. */
export class ProviderError extends Error {
  constructor(readonly code: string, readonly retryable: boolean) {
    super(code);
  }
}
