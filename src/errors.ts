/**
 * Error model for the Crypto Chief SDK.
 *
 * Everything the SDK throws derives from {@link CryptoChiefError}, so a single
 * `catch (e) { if (e instanceof CryptoChiefError) ... }` covers the library.
 * API-level failures arrive as {@link ApiError} with a stable {@link ApiError.code}
 * string - branch on {@link ErrorCode} (or `error.code`) rather than parsing
 * messages.
 */

/** Base class for every error thrown by the SDK. */
export class CryptoChiefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CryptoChiefError';
    // Restore prototype chain for transpiled targets.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Typed form of a Crypto Chief error response.
 *
 * Recognized bodies:
 *
 * - `{"ok":false,"error":"<CODE>","msg":"<sentence>"}` — code in `error`;
 * - `{"ok":false,"error":"SERVICE_ERROR","msg":"<CODE>"}` — code in `msg`;
 * - `{"data":null,"error":{"status":...,"name":"<Name>","message":"<sentence>","details":{"code":"<CODE>"}}}` —
 *   code in `error.details.code`, else `error.name`.
 *
 * All resolve to {@link code}, the stable identifier to switch on;
 * {@link message} carries the human sentence when the response has one, and
 * {@link raw} the whole body:
 *
 * ```ts
 * try {
 *   await client.payouts.execute(req);
 * } catch (e) {
 *   if (e instanceof ApiError && e.code === ErrorCode.InsufficientFunds) {
 *     // top up and retry
 *   }
 * }
 * ```
 */
export class ApiError extends CryptoChiefError {
  /** HTTP status code returned by the server (0 for transport-level errors). */
  readonly httpStatus: number;
  /**
   * Stable string identifier callers should branch on - resolved from whichever
   * envelope field carries the machine code, so the {@link ErrorCode} constants
   * match whichever shape the API used.
   */
  readonly code: string;
  /** Raw response body, verbatim. */
  readonly raw?: string;
  /** `server_time` from the body (Unix seconds), when present - sent with `SIGNATURE_TIMESTAMP_OUT_OF_RANGE`. */
  readonly serverTime?: number;
  /**
   * Real HTTP status of a failure the gateway answered with another status
   * (`X-CC-Original-Status`); undefined when the header is absent.
   */
  readonly originalStatus?: number;

  constructor(params: {
    httpStatus?: number;
    code: string;
    message?: string;
    raw?: string;
    serverTime?: number;
    originalStatus?: number;
  }) {
    const { httpStatus = 0, code, message, raw, serverTime, originalStatus } = params;
    super(ApiError.format(httpStatus, code, message));
    this.name = 'ApiError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.raw = raw;
    this.serverTime = serverTime;
    this.originalStatus = originalStatus;
  }

  private static format(status: number, code: string, message?: string): string {
    if (status === 0) return `cryptochief: ${code}`;
    if (message && message !== code) return `cryptochief: ${status} ${code}: ${message}`;
    return `cryptochief: ${status} ${code}`;
  }
}

/**
 * Stable error codes. Not exhaustive - Crypto Chief defines more per endpoint
 * and may add new ones, so treat an unknown {@link ApiError.code} as opaque.
 */
export const ErrorCode = {
  InsufficientFunds: 'INSUFFICIENT_FUNDS',
  InsufficientCredits: 'INSUFFICIENT_CREDITS',
  DebtLimitExceeded: 'DEBT_LIMIT_EXCEEDED',
  AssetNotEnabled: 'ASSET_NOT_ENABLED',
  OrderAlreadyExists: 'ORDER_ALREADY_EXIST',
  OrderCannotCancel: 'ORDER_CANNOT_CANCEL',
  OrderNotLive: 'ORDER_NOT_LIVE',
  AssetAlreadySelected: 'ASSET_ALREADY_SELECTED',
  InvalidParams: 'INVALID_PARAMS',
  ServiceError: 'SERVICE_ERROR',
  Unauthorized: 'UNAUTHORIZED',
  UrlCallbackRequired: 'URL_CALLBACK_REQUIRED',
  /** `url_callback` of a PayIn, payout, batch payout item or signed transaction: the host is a non-public IP address, a single-label or local name, or resolves to a non-public address (HTTP 400). */
  UrlCallbackHostNotAllowed: 'url_callback_HOST_NOT_ALLOWED',
  /** `url_callback`: the scheme is not https or http (HTTP 400). */
  UrlCallbackSchemeInvalid: 'url_callback_SCHEME_INVALID',
  /** `url_callback`: not an absolute URL (HTTP 400). */
  UrlCallbackInvalid: 'url_callback_INVALID',
  /** Static wallet `callback_url` (generate, set callback URL) breaks the same rule; the reason is in the message (HTTP 400). */
  CallbackUrlInvalid: 'CALLBACK_URL_INVALID',
  LabelTooLong: 'LABEL_TOO_LONG',
  /** The object does not exist OR is not this project's - deliberately indistinguishable. */
  NotFound: 'NOT_FOUND',
  /** Webhook resend: a newer event exists for the same object; only the latest may be resent. Permanent. */
  DeliverySuperseded: 'DELIVERY_SUPERSEDED',
  /** Webhook resend: a worker holds the delivery, or it is already scheduled for a retry. */
  DeliveryInFlight: 'DELIVERY_IN_FLIGHT',
  /** Webhook resend: resent under a minute ago (HTTP 429, Retry-After). */
  ResendTooSoon: 'RESEND_TOO_SOON',
  /** Static-deposit resend: no webhook was ever queued - the wallet had no callback_url. */
  NoDeliveries: 'NO_DELIVERIES',
  BatchEmpty: 'BATCH_EMPTY',
  BatchTooLarge: 'BATCH_TOO_LARGE',
  BatchDuplicateOrderId: 'BATCH_DUPLICATE_ORDER_ID',
  FromWalletNotOwned: 'FROM_WALLET_NOT_OWNED',
  SignatureExpired: 'SIGNATURE_EXPIRED',
  AlreadyExecuted: 'ALREADY_EXECUTED',
  PreflightFailed: 'PREFLIGHT_FAILED',
  BroadcastFailed: 'BROADCAST_FAILED',
  /**
   * EVM execute: a lower nonce of the address is held by another signature that
   * was not executed. Nothing was sent; the transaction's `errorReason` names
   * that signature when it is known. Execute it first, then retry the same uuid.
   */
  NonceGap: 'NONCE_GAP',
  /** EVM execute: the chain already used this transaction's nonce. Nothing was sent by this call. */
  NonceAlreadyUsed: 'NONCE_ALREADY_USED',
  /**
   * EVM sign: an earlier signature from the same address has an execute whose
   * outcome is not known yet. The code may carry that signature's uuid
   * (`PREVIOUS_EXECUTE_UNRESOLVED: uuid=<uuid>`); compare with
   * `code.startsWith(...)`. Retry execute of that uuid instead of signing again.
   */
  PreviousExecuteUnresolved: 'PREVIOUS_EXECUTE_UNRESOLVED',
  SignedTxMismatch: 'SIGNED_TX_MISMATCH',
  ContractRequiredForToken: 'CONTRACT_REQUIRED_FOR_TOKEN',
  TransferFieldsForbidden: 'TRANSFER_FIELDS_NOT_ALLOWED_FOR_CONTRACT',
  CallsRequired: 'CALLS_REQUIRED',
  CallsNotAllowed: 'CALLS_NOT_ALLOWED_FOR_TRANSFER',
  ContractCallsUnsupported: 'CONTRACT_CALLS_UNSUPPORTED_ON_NETWORK',
  /** `type: 'contract'` on `/v1/transaction/estimate` - only native/token transfers can be estimated. */
  ContractEstimateUnsupported: 'CONTRACT_ESTIMATE_UNSUPPORTED',
  /**
   * `full: true` on `/v1/transaction/estimate` for a network other than
   * Bitcoin, Litecoin, Bitcoin Cash or Dogecoin, or a type other than `native`
   * (HTTP 400).
   */
  FullEstimateUnsupported: 'FULL_ESTIMATE_UNSUPPORTED',
  /** `value` together with `full: true` on `/v1/transaction/estimate` - with `full` the estimate returns the value (HTTP 400). */
  ValueNotAllowedWithFull: 'VALUE_NOT_ALLOWED_WITH_FULL',
  /**
   * Transaction estimate or sign of a token transfer: `from_address` holds less
   * of the token than `value` (HTTP 400). Execute reports it as
   * `PREFLIGHT_FAILED: insufficient_balance`. On Bitcoin, Litecoin, Bitcoin
   * Cash and Dogecoin (estimate and sign, HTTP 400) the code carries amounts in
   * base units; compare with `code.startsWith(...)`:
   * `INSUFFICIENT_BALANCE: spendable <n>, required <n> including fee <n>` when
   * `value` plus fee exceeds the spendable balance, or, with `full`,
   * `INSUFFICIENT_BALANCE: spendable <n>, fee <n>` when the spendable balance
   * does not cover the fee and the minimum output. An estimate with
   * `full: true` returns the exact maximum the wallet can send in `value`.
   */
  InsufficientBalance: 'INSUFFICIENT_BALANCE',
  /**
   * Transaction estimate or sign on Bitcoin, Litecoin, Bitcoin Cash and
   * Dogecoin, testnets included: `value` is below the network's minimum output,
   * 546 base units on Bitcoin, Litecoin and Bitcoin Cash, 100000 on Dogecoin
   * (HTTP 400; nothing is signed). Arrives as
   * `VALUE_BELOW_DUST_LIMIT: value <n>, minimum <n>`; compare with
   * `code.startsWith(...)`. Also reported without the suffix as `error_reason`
   * on a `system_fail` payout (and its webhook) or a `failed` withdrawal, with
   * nothing sent and the reserved funds available again. Create a new payout
   * with a new `order_id` (or a new withdrawal) for an amount at or above the
   * minimum.
   */
  ValueBelowDustLimit: 'VALUE_BELOW_DUST_LIMIT',
  /**
   * EVM sign: the transaction reverted in simulation (HTTP 400). The contract's
   * reason may follow (`SIMULATION_REVERTED: <reason>`); compare with
   * `code.startsWith(...)`.
   */
  SimulationReverted: 'SIMULATION_REVERTED',
  /** HMAC v1: `Merchant` or an `X-CC-*` header is missing, repeated or malformed (HTTP 400). */
  BadAuthHeaders: 'BAD_AUTH_HEADERS',
  /** HMAC v1: `X-CC-Timestamp` is more than 300 s off server time (HTTP 401). The body carries `server_time`. */
  SignatureTimestampOutOfRange: 'SIGNATURE_TIMESTAMP_OUT_OF_RANGE',
  /** HMAC v1: `X-CC-Signature` does not match (HTTP 401). */
  InvalidSignature: 'INVALID_SIGNATURE',
  /** HMAC v1: `X-CC-Nonce` was already used (HTTP 401). */
  SignatureReplayed: 'SIGNATURE_REPLAYED',
  /** Request body exceeds the gateway limit (HTTP 413). */
  PayloadTooLarge: 'PAYLOAD_TOO_LARGE',
  NetworkError: 'NETWORK_ERROR',
  /** Another request is using the funds of the wallet (HTTP 429). Retried automatically. */
  PayoutFundsBusy: 'PAYOUT_FUNDS_BUSY',
  /** The funds held by active payouts could not be checked (HTTP 429). Retried automatically, like every code starting with `FAILED_TO_`. */
  FailedToFetchLockedFunds: 'FAILED_TO_FETCH_LOCKED_FUNDS',
} as const;

/** Union of the known stable error codes. */
export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/**
 * Narrowing helper: `true` when `err` is an {@link ApiError} (optionally with a
 * specific {@link ErrorCode}).
 *
 * ```ts
 * if (isApiError(err, ErrorCode.InsufficientFunds)) { ... }
 * ```
 */
export function isApiError(err: unknown, code?: string): err is ApiError {
  return err instanceof ApiError && (code === undefined || err.code === code);
}

/** HTTP statuses the client retries. */
const RETRYABLE_HTTP_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/**
 * Reports whether the client retries an error automatically: HTTP 502, 503,
 * 504, a network error (no response, connection refused or reset, timeout,
 * unreadable response body), or HTTP 429 whose `originalStatus` is 502, 503 or
 * 504 or whose code is `PAYOUT_FUNDS_BUSY` or starts with `FAILED_TO_`. Any
 * other status, any other 429 and 500 included, is not retried.
 * The transport uses it internally; callers retrying at a higher level can too.
 */
export function isRetryable(err: unknown): boolean {
  if (err instanceof ApiError) {
    if (err.httpStatus === 0) return err.code === ErrorCode.NetworkError;
    if (err.httpStatus === 429) {
      return (
        (err.originalStatus !== undefined && RETRYABLE_HTTP_STATUSES.has(err.originalStatus)) ||
        err.code === ErrorCode.PayoutFundsBusy ||
        err.code.startsWith('FAILED_TO_')
      );
    }
    return RETRYABLE_HTTP_STATUSES.has(err.httpStatus);
  }
  // Any other Error is treated as a network error.
  return err instanceof Error;
}
