# Changelog

## [0.18.0] — 2026-12-21

- Automatic retries also cover HTTP 429 with `X-CC-Original-Status` 502, 503 or 504 and 429 with the code `PAYOUT_FUNDS_BUSY` or a code starting with `FAILED_TO_`; any other 429 is not retried. `isRetryable` and `waitForTerminal` follow the same rule.
- `ApiError.originalStatus`: the real status of a failure the gateway answered with another status (undefined when the header is absent).
- `isBatchItemRetryable` returns true for `httpStatus` 502 and 429.
- `ErrorCode.PayoutFundsBusy`, `ErrorCode.FailedToFetchLockedFunds`.

## [0.17.0] — 2026-12-02

- Send the whole balance of a Bitcoin, Litecoin, Bitcoin Cash or Dogecoin wallet: `transactions.estimate({ full: true })` quotes it without `value`, and the response's `value` (base units, the amount to sign) and `sendable` (native coin) carry the result.
- `ErrorCode.FullEstimateUnsupported`, `ErrorCode.ValueNotAllowedWithFull`; with `full`, `INSUFFICIENT_BALANCE` arrives as `INSUFFICIENT_BALANCE: spendable <n>, fee <n>`. The exact maximum a wallet can send is `value` from `transactions.estimate({ full: true })`.
- `ErrorCode.ValueBelowDustLimit` (`VALUE_BELOW_DUST_LIMIT`): `transactions.estimate` and `transactions.sign` on Bitcoin, Litecoin, Bitcoin Cash and Dogecoin refuse `value` below the network's minimum output — 546 base units on Bitcoin, Litecoin and Bitcoin Cash, 100000 on Dogecoin — with `VALUE_BELOW_DUST_LIMIT: value <n>, minimum <n>` (HTTP 400, match by prefix; nothing is signed); a payout (`system_fail`) or withdrawal (`failed`) for such an amount finishes with `error_reason` `VALUE_BELOW_DUST_LIMIT`.

## [0.16.1] — 2026-10-26

- Solana account metas in contract calls are sent as `address`, the field the API reads. `SolanaAccount` takes `address`; `{ pubkey }` (`LegacySolanaAccount`) is deprecated and sent as `address`.

## [0.16.0] — 2026-10-21

- `BatchItemResult.httpStatus` (wire `http_status`) on failed items from `payouts.batchEstimate` and `payouts.batchExecute`; absent on successful items
- `isBatchItemRetryable(item)`: true only for `httpStatus === 502`; retry execution with the same `orderId`

## [0.15.1] — 2026-10-19

- `ErrorCode`: `InsufficientBalance`, `SimulationReverted` (match by prefix), `UrlCallbackHostNotAllowed`, `UrlCallbackSchemeInvalid`, `UrlCallbackInvalid`, `CallbackUrlInvalid`

## [0.15.0] — 2026-10-05

- Automatic retries: 502, 503, 504 and network errors only; 500 is no longer retried. `isRetryable` and the `waitFor*` helpers follow the same rule

## [0.14.0] — 2026-10-01

- Multi-payment PayIn (`is_payment_multiple`): an invoice can be paid in several transfers; underpaid orders sit in `wrong_amount_waiting`, top-ups are accepted until `expired_at` + 1 hour, a partial timeout finalizes as `paid_less`; new webhook events `invoice.wrong_amount_waiting` (on every receipt) and `invoice.late_payment`; webhook payloads and `PayIn` models carry `is_payment_multiple`, `received_amount_crypto`, `remaining_amount_crypto` and `payments[]`
- `accuracy_payment_percent`: range extended to -1..15 (default 5); `-1` accepts any paid amount, the final status resolves by direction (`paid` / `paid_less` / `paid_over`)

## [0.13.0] — 2026-09-24

- `TxStatus.Cancelled` (`cancelled`): an EVM signature replaced by a newer one from the same address before it was executed. `isTransactionTerminal` and `transactions.waitFor` treat it as final
- `SignTransactionResponse.supersededUuids`: the earlier unexecuted signatures from the same EVM address that the new one replaced
- `TransactionInfo.errorReason`. `TransactionInfo.error` is never sent by the API and is deprecated
- `ErrorCode.NonceGap`, `NonceAlreadyUsed` (execute) and `PreviousExecuteUnresolved` (sign; may arrive as `PREVIOUS_EXECUTE_UNRESOLVED: uuid=<uuid>`, match by prefix)

## [0.12.0] — 2026-09-19

- **Breaking for direct callers of `signHmacV1`:** it now returns the full `X-CC-Signature` header value (`v1=` + lowercase hex), matching `signWebhookV1`. Requests sent through the client are unchanged — the header on the wire is byte-for-byte the same
- `HMAC_V1_SIGNATURE_PREFIX` (`'v1='`) is exported and shared by both signing helpers

## [0.11.0] — 2026-09-19

Estimating a transaction's fee before signing it, and two paid services that
answer with an order even when the business answer is "no": TRON energy
rental and buying native coins for API credits.

- `client.transactions.estimate()` — signed `POST /v1/transaction/estimate`, the network fee of a transfer **without signing or broadcasting**: the same transfer fields as `sign` minus `urlCallback` (nothing is sent, so no webhooks fire). Answers `estimatedFee` and `required` — the total native coin the from-wallet must hold: fee + value for a native transfer, the fee alone for a token one — each with a USD twin that comes back `''` when no rate is available. `type: 'contract'` is refused with the new `ErrorCode.ContractEstimateUnsupported` (`CONTRACT_ESTIMATE_UNSUPPORTED`): only native and token transfers can be estimated
- On TRON the estimate also carries the fee breakdown: `energyFee` + `bandwidthFee` + `activationFee` = `estimatedFee` (the gross figure, priced at an empty energy pool), plus `energy` units needed, `feeLimit` — the on-chain cap written into the transaction — and `feeExpected`, what the transfer will probably burn given the wallet's current staked/delegated/rented energy. **`feeExpected` is not a funding guarantee**: the pool can expire or be spent before broadcast, so fund `required`, never this figure. Other networks omit all of these
- `client.energy` — TRON energy rental, charged to the same credits balance as the rest of the API. `quote()` (free of charge, `POST /v1/energy/quote`) prices a rental and holds the price until `expiresAt`; `rent()` (`POST /v1/energy/rent`) buys synchronously — by the time it answers, the energy is either delegated to `receiveAddress` or the reason it is not is known; `order(key)` (`POST /v1/energy/order`) reads one rental back by its idempotency key. The quote carries the authoritative integer `priceSun`, the human `priceTrx`, the charge in `credits`, and the saving against burning TRX directly (`burnPriceSun`, `savingTrx`)
- `client.native` — buying native coins (TRX, ETH, BNB, SOL, TON, ...) out of the platform's own liquidity, charged to API credits. `quote()` (free of charge, `POST /v1/native/quote`) prices the coins at the market rate plus the fee of the platform's own transfer to you and holds the price briefly (about 90 seconds, single-use); `buy()` (`POST /v1/native/buy`) buys synchronously; `order(key)` (`POST /v1/native/order`) reads one buy back. The platform sends the coins to any address and pays the transfer itself — `receiveAddress` is any address you want funded
- **A refused or unresolved order is an order, not an exception.** `rent()` and `buy()` recover the order the API returns as the body of a non-2xx business outcome — `refused` on 502 (or 402 when the credits balance is short: nothing was bought or charged, `credits` absent rather than zero) and `unresolved` on 409 (`needsAttention` true: the supplier's answer never arrived, so the energy may already be delegated or the coins already sent — **do not retry**, follow the order with `order()` until it settles). The order carries the reason as `error` and its machine form `errorCode` (wire `error_code`). Only errors with no order to report — a spent quote (`QUOTE_EXPIRED` / `QUOTE_ALREADY_USED`), a gateway failure — throw an `ApiError` as usual
- `opts.idempotencyKey` is **required** by `rent()` and `buy()` and refused locally without one: it is what makes a retry safe. Resubmitting the same key returns the same order instead of buying twice; a new key re-attempts
- An infrastructure failure of the estimate itself — the platform could not reach the chain to price the transaction — answers 502 with error code `ESTIMATE_UNAVAILABLE`, surfaced through `ApiError.code` / `isApiError` like any other gateway code; nothing was signed and nothing was charged
- **CI hygiene:** `.gitattributes` now pins text files to LF checkouts on every platform (`* text=auto eol=lf`, `*.bat` excepted). The signature test vectors are pinned by sha256, and a CRLF checkout on Windows changed their bytes, so the same suite that was green on Linux failed on a Windows clone

## [0.10.0] — 2026-09-17

- **Breaking:** requests are signed with HMAC-SHA256 v1 only: headers `X-CC-Timestamp`, `X-CC-Nonce`, `X-CC-Signature`; no `Signature` header; one repeat with clock correction on `SIGNATURE_TIMESTAMP_OUT_OF_RANGE`
- **Breaking:** removed `sign`, `signValue`, `canonicalJSON`
- The request body is compact JSON in the key order of the request value; object fields that are `null` or `undefined` are omitted; a `bigint` is sent as its exact integer
- **Breaking:** webhooks are verified with HMAC-SHA256 v1 over the raw body and the `X-CC-Timestamp`, `X-Webhook-Delivery`, `X-CC-Signature` headers: `verifyWebhook(apiKey, rawBody, headers, { toleranceSec, now })` throws `WebhookVerificationError` with `reason` `'headers'`, `'timestamp'` or `'signature'`; removed `verifyWebhookSignature`, `WebhookSignatureError`, `WEBHOOK_HEADER`
- **Breaking:** `parseWebhookEvent(apiKey, rawBody, headers, options)` takes the request headers instead of the signature value
- `createWebhookHandler` takes `toleranceSec` and `now`; an empty `apiKey` throws when the handler is created
- `createWebhookHandler` answers `413` to a body larger than `maxBodyBytes`; past 1 MiB over the limit the response carries `Connection: close` and the connection is closed
- `signWebhookV1`, `webhookV1StringToSign`, `WEBHOOK_HEADERS`, types `WebhookHeaders`, `WebhookVerifyOptions`, `WebhookVerificationReason`
- `signHmacV1`, `hmacV1StringToSign`, `hmacV1BodySha256`, `HMAC_V1_SCOPE`, `HMAC_V1_HEADERS`; `ErrorCode.BadAuthHeaders`, `SignatureTimestampOutOfRange`, `InvalidSignature`, `SignatureReplayed`, `PayloadTooLarge`
- `RequestOptions.idempotencyKey` on every service method and on `client.request` / `client.send` sends `Idempotency-Key` inside the signature; printable ASCII without a leading or trailing space or tab, otherwise `CryptoChiefError`
- `client.send(method, path, body, opts)` — a signed request with any HTTP method, `GET` with a query included; `client.request` is `send` with `POST`. The method is signed and sent upper-cased over `a`-`z`; a method that is not an RFC 9110 token, and a body on `GET` or `HEAD`, throw `CryptoChiefError`
- An empty body is sent as no body: no `Content-Type` header
- An `apiKey` that is empty or only spaces and tabs is refused by the constructor, by `signHmacV1`, `signWebhookV1`, `verifyWebhook`, `parseWebhookEvent` and `createWebhookHandler`
- The request path is signed percent-decoded, as the server reads it: `/v1/orders/payout%2F8814` is signed as `/v1/orders/payout/8814`. A path that is not valid percent-encoding throws `CryptoChiefError` before the request is sent
- `merchantId` is stored without leading and trailing whitespace; a blank `merchantId` throws
- `ApiError.code` is read from `error.details.code` (else `error.name`) of `{"data":null,"error":{...}}` error bodies; `ApiError.serverTime`
- `WEBHOOK_DELIVERY_HEADER` is exported from the package entry point

## [0.9.0] — 2026-09-15

- **Breaking:** `PayoutInfo.network`, `coin`, `amount`, `PayoutFeeInfo.estimatedFiat`, `estimatedCoin` and `PayoutSource.amount` are optional; `PayoutSource.amountCrypto` is required; `payouts.waitFor` default timeout is 90 minutes
- `requiredConfirmations` on `Sweep`, `SweepWebhookEvent`, `PayoutInfo`, `PayoutWebhookEvent`, `TransactionInfo`, `TransactionWebhookEvent` and `Withdrawal`: the depth at which the status becomes `paid`, `confirmed` or `completed`
- `confirmations` on `PayoutInfo` (lowest among `sources`), `PayoutSource`, `PayoutServiceOperation`, `PayoutWebhookEvent`, `TransactionInfo`, `TransactionWebhookEvent` and `Withdrawal`
- `PayoutStatus` gained `Refueling`, `RefuelConfirmed`, `Sending`, `Broadcasting`, `InMempool`, `ConfirmCheck`, and is exported as a type
- `PayoutInfo` gained `userId`, `amountRequested`, `amountToReceive`, `feeInfo`, `serviceOperations`, `completedAt`
- `PayoutSource` gained `amountCrypto`, `network`, `needRefuel`, `refuelAmount`, `estimatedFee`, `estimatedFeeFiat`, `feePaid`, `feePaidFiat`, `txid`
- `PayoutServiceOperation` type; `PayoutInfo.serviceOperations` and `PayoutWebhookEvent.serviceOperations` are `PayoutServiceOperation[]`, `PayoutWebhookEvent.sources` is `PayoutSource[]`
- `PayoutFeeInfo` gained `limitFiat`, `limitCurrency`, `totalFeePaidFiat`
- `WithdrawalStatus` and `isWithdrawalTerminal()`
- `Withdrawal` gained `needRefuel`, `refuelTxHash`, `refuelStatus`, `errorReason`, `estimatedFeeFiat`, `actualFeeFiat`, `feeMode`, `completedAt`
- Deprecated, not sent by the API: `PayoutInfo.network`, `coin`, `amount`, `txid`, `urlCallback`, `updatedAt`, `error`; `PayoutSource.amount`; `PayoutFeeInfo.estimatedCoin`, `estimatedAsset`; `Withdrawal.contract`, `amountFiat`, `updatedAt`, `confirmedAt`, `error`
- Payout transaction hashes are in `PayoutInfo.sources[].txid`
- `payouts.waitFor` without `timeoutMs` waits 90 minutes; other `waitFor` methods wait 10 minutes
- `PollTimeoutError` from `payouts.waitFor` does not mean the payout failed: read `lastState.status`, do not resubmit
- A sweep is settled when `status` is `SweepStatus.Completed` and `sweepConfirmations` is above zero, or on `sweep.confirmed`; `sweepConfirmations` above zero alone is not settlement
- `Sweep.completedAt` is the broadcast time, or the time of `waiting_gas`, `failed` or `skipped`
- `examples/withdrawal-status.ts`

## [0.8.0] — 2026-09-03

The platform's outbound webhooks become something you can read and re-fire, and every
webhook now carries the id that makes that possible.

- `client.webhooks.info(uuid)` — signed `POST /v1/webhooks/info`. One delivery the platform made to your endpoint: its status, every attempt with the HTTP status, duration and **the body your endpoint answered** (capped, `responseTruncated` says if it was cut), and the payload that was sent. `null` on a field means "not recorded" — an attempt nothing answered has `httpStatus: null` and the transport error in `error`
- `client.webhooks.resend(uuid)` — signed `POST /v1/webhooks/resend`, re-fires one delivery right now. On this platform the resend is **synchronous**: the POST happens before the answer, so `queued: true` arrives with `status` already `delivered` or `failed` for that attempt
- `client.webhooks.resendStaticDeposit(depositUuid)` — signed `POST /v1/static-deposits/resend`, re-fires the **newest** webhook of a static deposit by the deposit's own uuid, for when you hold the deposit and not the delivery. Older events of the deposit are superseded and are not resent. Same routes, bodies and refusal codes as the white-label platform, so one integration runs against either
- `WEBHOOK_DELIVERY_HEADER` (`X-Webhook-Delivery`) — the delivery uuid now rides on every webhook. Constant across attempts and resends of one delivery, so it doubles as your receiver's idempotency key, and it is the argument the new methods take. **Keep it when you log a webhook** — the API has no listing of deliveries, so it is the only way to name one afterwards
- `ErrorCode.DeliverySuperseded`, `DeliveryInFlight`, `ResendTooSoon`, `NoDeliveries`, `NotFound`. A superseded delivery — one with a newer event for the same object — cannot be resent: re-sending `invoice.in_mempool` after `invoice.paid` would tell your system the order went backwards. The `ApiError` names the newer event; resend that
- A successful manual delivery is billed as `/v1/webhook/resend`; a refused one is not. `info()` is priced like the other reads

## [0.7.0] — 2026-09-02

Five reads the API always answered and this SDK had no method for, two filters
the sweep history always accepted, and the TRON energy setting that was costing
credits nobody had switched on.

- `client.wallets.payInHistory({ address })` — signed `POST /v1/wallets/history`, every pay-in that used one deposit address. It answers with the *same* `PayInHistoryResponse` the pay-in history returns — the order records and the `meta` envelope, reused whole rather than modelled a second time — narrowed to a single wallet. That is the question you have when a payer says they sent funds and you have the address but not the order, and a deposit wallet serves several orders over its life. `address` is matched case-insensitively, so either spelling of an EVM address works, and an address that is not your project's yields an empty page rather than an error
- `client.blockchain.supportedBlockchains()` — signed `POST /v1/blockchains/list`, the chains the platform's block scanner is connected to right now. Infrastructure-level, not your project's catalogue. **It answers with a bare JSON array**, not an `items` envelope, so the method resolves to `SupportedBlockchain[]` directly; each row's `type` is the scanner's protocol name in lower case (`"evm"`, `"tron"`) and is not the `ChainFamily` value the rest of the API speaks
- `client.blockchain.contractsList()` — signed `POST /v1/blockchain/contracts/list`, every coin and token the *platform* supports on every network, whatever this project has enabled. The list to build a "which assets could we turn on" picker from; `contractsAvailable()` remains the one that governs orders, sweeps and payouts
- `client.currencies.fiats()` — signed `POST /v1/currencies/fiats`, every fiat currency the platform can price an order in and quote a rate against: the codes a fiat-mode pay-in takes as `currency`, and either side of a `fiatToCrypto()` quote. **It answers with a bare JSON array**, not an `items` envelope, so the method resolves to `FiatCurrency[]` directly. Nothing in the SDK could ask before, so a currency picker had no list to build itself from and a hand-kept one drifted from the platform's silently
- `client.currencies.cryptos()` — signed `POST /v1/currencies/cryptos`, every crypto ticker the platform has a rate for against USDT, and which exchange each one comes from. `byExchange` maps exchange name to that exchange's tickers — `binance`, `bybit`, `exmo`, `kucoin` — and those keys are *data*, so they arrive verbatim rather than camelCased like the field names around them; `tickers` is the same set deduplicated, `count` its size, `quote` the asset the rates are against
- **Rate availability is not payment availability.** A ticker `cryptos()` lists can be *priced*; it does not follow that the platform takes deposits, sweeps or payouts in it, and the two lists are not the same length. What a project can actually be paid in is `client.blockchain.contractsAvailable()`. Build an asset picker out of `cryptos()` and it offers payers assets the order is then refused for
- `chainFamily` and `isTest` now reach the caller on every asset row. Both endpoints have always sent them and the item type dropped them on the floor, so a picker had no way to group by protocol or to keep test assets out of a production list without re-deriving either from the chain code. `contract` is documented for what it is: an empty string for a native coin, never `null`
- `client.sweeps.history()` and `client.sweeps.walletHistory()` take `status` and `search`. `status` narrows to one `SweepStatus`; leave it off and every status comes back, `skipped` ones among them — which is why an unfiltered page always looked busier than the sweeps that moved money. `search` is a substring match over the wallet address, the sweep and gas-pump transaction hashes and the `task_id` on the project-wide history, and over the hashes and `task_id` on the wallet one. Both were accepted by the API all along; the query types carried only `mode` and the paging fields, so finding one sweep by its hash meant paging until it appeared
- `gasSource` joins the sweep policy — `SweepGasSource.Native` burns the wallet's own TRX for the energy a TRON transfer needs, `SweepGasSource.Rented` has the platform supply it and bills your API credits once the transfer is on chain. TRON only, carried and ignored elsewhere, and independent of `feeMode`: one says what is bought, the other who covers the network fee, so energy can be supplied under any fee mode
- The field is now on all three layers of `sweeps.settings()`. `effective.gasSource` is what will actually happen and is always a concrete value; `override.gasSource` is nullable, and `null` there means **this layer does not decide it** — inherited, not switched off. Until now the models dropped the field entirely, so a caller reading `effective.gas_source` got nothing back at all
- **Worth stating plainly: not setting `gasSource` is not the same as setting `native`.** A wallet that never chose one gets the platform default, which is `rented` — so energy is supplied, and billed to your credits, without anybody having switched it on. Send `SweepGasSource.Native` explicitly to have the wallet burn its own TRX
- `updateSettings` writes it like the rest: omitted leaves the stored value untouched, and `null` names it in the API's `fields` mask with no value, which is the only way to drop one override and keep the others. The four names that mask accepts are now `type_work`, `threshold_amount_usd`, `fee_mode` and `gas_source`, and the SDK still builds it for you
- **An empty catalogue is an empty array, not `null`.** The three list endpoints above build their answer as a Go slice, and an empty slice marshals as JSON `null` rather than `[]` — so `fiats()` and `supportedBlockchains()` handed the caller a literal `null` through a signature promising an array, and the `for…of` the README and the guides both show threw a `TypeError` on the one input a caller cannot control. Both now resolve to `[]`. `cryptos()` gets the same guarantee at every level: `tickers` and `byExchange` come back empty when the envelope carries `null` in either field or is `null` whole, and so does one exchange's own list inside the map — every value of `byExchange` is a real array, so indexing the map and iterating the result cannot throw
- `SweepPolicy.gasSource` is **required** rather than optional. `effective` and `projectDefault` always carry a concrete value — the service sends the field unconditionally, and resolving one is what the effective layer is *for* — so typing it optional put it out of step with `typeWork` and `feeMode` beside it and made callers write `?? 'rented'` fallbacks for a case the contract does not produce. `SweepOverride.gasSource` stays `string | null`, that being the one layer where `null` genuinely means "this layer does not decide"
- **Correction: what `feeMode` actually decides.** The constant's doc comment said `client` takes the gas from the swept wallet, `service` pays it from the platform's service wallet, and `mix` funds it from the service wallet and reclaims the cost from the sweep. None of the three was right. A deposit wallet already holding enough of the chain's native coin pays for its own transfer **whatever the mode** — the mode only decides who covers a *shortfall*: `client` from your own master wallet, `service` from the platform **with the cost billed to your API credits**, and `mix` — **the default** — trying `client` first and falling back to `service` when the master wallet cannot cover it. The billing was omitted altogether, and `mix` was described as a loan when it is a fallback, which reads as free when it is the mode most projects are silently on
- **Correction: `completedAt` is not proof a sweep settled.** The field said only that it is absent while the sweep is still in flight — true, and read the obvious way: present, therefore settled. A failed sweep is not in flight either. The sweeper stamps `completed_at` at every terminal outcome, failures and `skipped` among them, which is precisely why the `sweep.confirmed` webhook carries a separate `confirmedAt` instead of reusing it — so an integration crediting a customer on its presence books a failed sweep as money received. `Sweep.completedAt`, the README and the auto-sweep guide now say what it is; the settlement test is `status` `completed` **and** `sweepConfirmations` above zero, or `confirmedAt` off the webhook

## [0.6.0] — 2026-09-02

Wallets can be named, and the two things about a wallet that were fixed the
moment it was created — where it settles and where it announces its deposits —
can now be changed afterwards.

- `client.wallets.generate()` takes `label`, a human-readable name up to 255 characters. It applies to every wallet type — a label names the wallet, it does not describe its role — and until now a wallet created over the API could only be named later from the panel, one at a time, so anyone minting addresses in bulk got back a list of items indistinguishable from each other. Omitted from the signed body when unset rather than sent as `""`
- `label` now comes back on every response that describes a wallet — generate, `info`, `list` and the three update calls — beside `masterWalletAddress` and `callbackUrl`, all three typed nullable. `null` means the wallet has no name, no master or no webhook; none of them is ever an empty string, so a cleared value reads the same as one that was never set
- `client.wallets.setLabel()` — signed `POST /v1/wallets/label`, renames a wallet or, given `''`, clears the name. The empty string is an instruction here, not an omission, and the SDK puts it on the wire as one; "leave the name alone" is expressed by not calling this at all. Works on every wallet type, unlike the callback URL
- `client.wallets.setCallbackUrl()` — signed `POST /v1/wallets/callback-url`, sets or clears a static wallet's per-deposit webhook after creation; `''` clears it, on the wire for the same reason. Static wallets only — a master or transit address is refused with 400. An address minted outside your own integration announces its deposits wherever it was created to, and nothing could correct that before; a deposit already announced is not announced again to the new URL
- `client.wallets.rebindMaster()` — signed `POST /v1/wallets/rebind-master`, re-points a transit or static wallet at another master of the same project. It moves no money: it decides where the *next* sweep settles, including sweeps already queued when the call lands, and whatever was swept before stays on the previous master. Idempotent, so looping over a list of addresses is safe; the new master has to be the same chain family and unfrozen, and a master wallet cannot be re-pointed
- `LABEL_TOO_LONG` (`ErrorCode.LabelTooLong`) joins the error codes — a name over 255 characters, refused by the gateway with a machine code rather than as a `SERVICE_ERROR` with the reason buried in the message
- Error codes the gateway decides itself now reach the caller. The API writes a refusal in one of two shapes: relayed from an upstream service it is `{"error":"SERVICE_ERROR","msg":"wallet_not_found"}`, with the machine code in `msg`; decided by the gateway it is `{"error":"LABEL_TOO_LONG","msg":"label is longer than 255 characters"}`, with the machine code in `error` and an English sentence in `msg`. `ApiError.code` was read from `msg` first in both cases, so every gateway-side constant this SDK publishes — `LABEL_TOO_LONG`, `INSUFFICIENT_CREDITS`, `DEBT_LIMIT_EXCEEDED`, `INVALID_PARAMS`, `UNAUTHORIZED` and the rest — could never match: the field held a sentence. `code` now comes from `error` unless `error` is the generic `SERVICE_ERROR` marker, and from `msg` when it is, so `err.code === ErrorCode.LabelTooLong` and `isApiError(err, ErrorCode.LabelTooLong)` do what the documentation always said they did
- **Behaviour change** for anyone who worked around that. `ApiError.code` for a gateway-decided refusal used to be the English sentence; it is now the machine code, and a comparison against that sentence — or a `switch` case spelling it out — stops matching. The sentence is still on `err.message`, and `err.raw` still carries the whole body verbatim. Codes arriving in `msg` behind `SERVICE_ERROR` are unaffected

## [0.5.0] — 2026-08-29

The platform now says when swept money has landed, and this SDK stops lying
about which version it is.

- `sweep.confirmed` joins the webhook events: funds swept off a deposit wallet are confirmed on chain in your master wallet. `static_deposit.paid` means a customer paid you; this means the money finished moving into your custody, which is what treasury reporting and "available to pay out" should key off
- The event carries the confirmation count as a field rather than leaving it implied by the event's arrival, because "confirmed" is not the same number of blocks on every chain and a caller with its own finality policy needs the number to apply it
- The `VERSION` constant in the User-Agent header is a second copy of the number in `package.json`, and nothing compared the two. A release could — and elsewhere in this SDK family did — go out announcing a version that had not been published in months. The test suite now fails when they disagree
- The Uniswap example taught a swap that always reverts: the router moves the input token with `transferFrom` and the example never granted the ERC-20 allowance, so it burned the gas and failed. It now signs an approve, executes it and waits for confirmation before signing the swap — the nonce comes from chain state, so signing both up front reserves the same nonce twice — and computes the deadline after that wait. `amountOutMin` was a hard-coded `0n`, which on mainnet in a public mempool means "accept any output"; it is now a required `MIN_OUT`. The README carried the same snippet and now says what a real swap also needs

## [0.4.0] — 2026-08-28

Same API surface as the Go SDK v0.4.0; the version numbers across the SDK family
line up again.

- Auto-sweep settings: `client.sweeps.settings()` and `client.sweeps.updateSettings()` — read and write the policy that decides when a deposit wallet is swept (on arrival, above a USD threshold, or never). The read returns three layers — effective, override and project default — because only the three together say whether a value is the wallet's own or inherited, and inheritance is per field
- `updateSettings` takes `null` to stop overriding a field and inherit it again; `undefined` leaves it alone. The API expresses that as naming the field in `fields` with no value, which has no natural JavaScript spelling
- Sweep records now carry what the platform has always sent and this SDK dropped on the floor: the trigger (`typeWork`), the fee breakdown (estimated and actual), the gas-pump transaction hash, and the new confirmation fields
- Sweep status tells a broadcast sweep from a settled one. `broadcasted` means the transaction is out and not yet confirmed; `completed` means the chain confirmed it, with the confirmation count and settlement time filled in. Earlier platform versions reported `completed` at broadcast, so a sweep could read as settled while its transaction was unconfirmed or dropped
- Pay-in create accepts `environment` (`mainnet` / `testnet`), which constrains the asset the platform picks in fiat mode and for `ANY` networks — the case where an unconstrained pick could put a real payment on a test chain
- Pay-in create and select-asset accept `master_wallet_address`, pinning the order's deposit wallet to one of the project's master wallets
- The `VERSION` constant used in the User-Agent header was still `0.1.0`, so 0.2.0 introduced itself as 0.1.0. Corrected

## 0.2.0 - 2026-08-18

### Added

- `client.credits.balance()` - signed `POST /v1/credits/balance` returning the
  project's billing credits balance (`CreditsBalance`: credits/USD balance,
  postpaid flag and debt limit, gas-operations gate status). The endpoint is
  billing-exempt (free of charge), so integrations can check credits without
  spending a paid call.
- `client.credits.topup()` - signed `POST /v1/credits/topup` creating a credits
  top-up invoice (`CreditsTopup`: invoice id, hosted `paymentLink`, status) from
  `CreditsTopupParams` (amount, `USDT`/`USDC`, optional success/error redirect
  URLs - omitted from the wire when unset). Billing-exempt (free of charge).

## 0.1.0

- Initial release.
