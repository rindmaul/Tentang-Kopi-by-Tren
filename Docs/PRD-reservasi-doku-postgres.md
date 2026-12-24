
# PRD and Implementation Plan: Meeting Reservations, DOKU QRIS, and PostgreSQL

**Project:** Tentang Kopi by TREN  
**Working repository:** `/home/kiryuken/magang`  
**Working branch:** `fix/doku-nonsnap-adapter`  
**Target release:** Complete sandbox integration on a single VPS  
**Planning date:** 3 November 2026

> **Addendum 24 Desember 2026 — DOKU Checkout QRIS-only.** Keputusan produk berubah: QRIS Direct/SNAP dan QR pembayaran yang dirender di halaman reservasi digantikan **DOKU Checkout hosted page dengan channel QRIS saja**. Bagian PRD ini yang bertentangan dengan keputusan tersebut dianggap superseded; lihat `Docs/adr/0001-doku-checkout-qris.md` dan `Docs/doku-checkout.md`.

## 1. Product requirements and completion criteria

### 1.1 Objective

Replace the existing simulated reservation payment with a persistent, server-controlled booking system.

Customers must be able to select an available time, choose their included drinks and additional menu items, receive a genuine DOKU-generated QRIS code, and receive confirmation only after the backend verifies payment.

PostgreSQL must retain reservations, payments, availability claims, processing jobs, and audit history across application restarts.

Staff must have a protected dashboard for managing reservations, blocked periods, payment exceptions, and email delivery.

### 1.2 Decisions already agreed

| Area | Required decision |
|---|---|
| Purchases | Meeting reservations only |
| Payment method | QRIS only |
| Payment interface | QRIS-only via DOKU Checkout hosted page (lihat ADR 0001) |
| Gateway environment | DOKU Checkout sandbox → production |
| Availability | One reservation occupies the entire meeting area |
| Room selection | Indoor/outdoor expresses a preference; it does not create separate inventory |
| Package | Rp500,000 for two hours |
| Capacity | 1–25 guests |
| Included drinks | Exactly five |
| Included platters | Zero to three |
| Additional items | Charged using backend prices |
| Extra hours | Outside this release |
| Database | PostgreSQL |
| Deployment | Single VPS with Docker Compose |
| Initial capacity target | 50 API requests/second and 100 active visitors |
| Staff interface | Small authenticated dashboard |
| Notifications | Customer receipt and staff alert by email |
| Refunds | Staff review and manually processed refunds |
| Performance | Our synchronous API responses must satisfy the defined 500 ms acceptance test |

Keep the existing visual design, Indonesian interface language, reservation steps, ticket download, calendar export, and sharing functionality.

### 1.3 Current implementation gaps

Inspection found these integration gaps:

- Reservation payment currently succeeds through a browser timer and client-generated `paidAt`.
- Confirmed reservations are stored in `localStorage`.
- Go orders use an in-memory store.
- Creating an order calls DOKU synchronously.
- Reading a pending order can synchronously call DOKU again.
- The existing payment adapters concern virtual accounts and wallet checkout, not the required direct QRIS flow.
- Reservations do not have a persistent availability lock.
- The public notification route accepts browser-supplied booking data.
- Reservation content currently uses a client-safe snapshot of backend JSON.
- Content requests use build-oriented caching that must not be reused for live availability or payment state.
- PostgreSQL migrations, durable jobs, staff authentication, and staff management screens are absent.

Existing signatures, domain tests, notification templates, and UI components are useful starting points. Their passing tests do not establish that the new QRIS integration works.

### 1.4 Required customer journey

1. Customer opens the reservation page and sees current package details.
2. Customer selects an available date and starting hour.
3. Customer provides contact details, guest count, seating arrangement, room preference, drinks, platters, and extras.
4. Backend validates the selections and returns an authoritative quote.
5. Customer accepts the quoted total and starts payment.
6. Backend atomically reserves the time, creates a payment record, and queues QRIS generation.
7. API immediately returns the reservation identifier and `queued` payment status.
8. Browser displays a preparing-payment state and polls our backend.
9. Worker obtains the QRIS payload from DOKU and persists it.
10. Browser renders that exact payload as a QR code with the authoritative expiry time.
11. Backend receives a verified payment notification or obtains verified payment status through reconciliation.
12. Backend confirms the reservation and queues email notifications in one database transaction.
13. Browser displays the confirmed ticket.
14. Refreshing the page or restarting the application preserves the reservation and payment state.

Neither a button click, browser callback, query parameter, screenshot, local timer, nor local storage entry can confirm payment.

### 1.5 Business rules

All authoritative validation runs in Go.

| Rule | Required behavior |
|---|---|
| Business timezone | `Asia/Jakarta` |
| Database timestamps | `timestamptz`; exchange timestamps using RFC3339 |
| Booking window | Tomorrow through 60 calendar days ahead, inclusive, using Jakarta dates |
| Start times | Whole hours, following current opening hours |
| Duration | Exactly two hours |
| Opening hours | Monday–Thursday 10:00–21:00; Friday 10:00–22:00; Saturday 08:00–22:00; Sunday 08:00–21:00 |
| Closing boundary | Reservation must finish by closing time |
| Adjacent reservations | Allowed: 10:00–12:00 and 12:00–14:00 do not overlap |
| Availability scope | One resource representing the whole meeting area |
| Guests | Integer from 1 through 25 |
| Drinks | Exactly five units from eligible drink categories |
| Platters | Integer from zero through three; included in package price |
| Extras | Eligible active menu items, maximum 20 units per item |
| Variable prices | Items without a determinate price cannot be purchased as extras |
| Total | Package price plus additional items |
| Currency | IDR, stored as integer rupiah |
| Discount/tax/fee changes | No new customer surcharge, discount system, or additional tax calculation in this release |
| Name | Trimmed, 3–100 characters |
| Email | Required; maximum 254 characters; validated server-side |
| Phone | Normalize Indonesian numbers to `+62…`; reject invalid numbers |
| Organization | Optional, maximum 120 characters |
| Notes | Optional, maximum 1,000 characters |
| Seating/purpose | Values from backend configuration |
| Editing after payment starts | Not supported; customer must finish or let the reservation expire |
| Existing prototype tickets | Never import browser-generated “paid” bookings as verified reservations |

The server must reject duplicate item IDs, unknown items, invalid quantities, inactive items, and unexpected request fields. Client-supplied prices and payment status are not part of the accepted contract.

Remove the promise of purchasable extra hours from the current booking flow until that capability is implemented.

### 1.6 External prerequisites and honest completion labels

The user does not yet have a DOKU account.

DOKU’s QRIS API reference documents sandbox endpoints, but its account guide states that QRIS sandbox is unavailable. The linked simulator also displayed a maintenance notice during research. Therefore, sandbox availability for this merchant must be verified explicitly. [QRIS reference](https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/qris), [account guide](https://docs.doku.com/get-started/manage-business/manage-payment-methods), [simulator](https://sandbox.doku.com/qris-simulator/)

Use two separate acceptance labels:

- **Application integration complete:** PostgreSQL, UI, administration, mocked gateway contract tests, recovery tests, and performance tests pass.
- **DOKU sandbox verified:** A real DOKU sandbox QRIS transaction has completed through the deployed application, including payment confirmation and persistence.

Do not label the second milestone complete based on mocks.

Before gateway verification, obtain:

- DOKU merchant account and confirmed direct SNAP QRIS test access.
- Merchant/client identifiers, required secrets, merchant ID, and terminal configuration.
- Merchant signing key pair with the public key registered where required.
- Confirmed callback credentials and notification URL configuration.
- Public HTTPS sandbox hostname.
- Working sandbox simulator access or DOKU-provided equivalent test procedure.
- Verified Resend sender and designated test recipients.
- VPS access, DNS access, staff email, and an off-server backup destination.

If DOKU cannot provision sandbox QRIS, complete the application milestone and report the provider verification milestone as blocked. Do not switch to production credentials, another payment method, or another provider automatically.

---

## 2. Architecture, storage, and consistency

### 2.1 Deployment architecture

```mermaid
flowchart TD
    Customer[Customer browser] --> Proxy[Caddy: HTTPS]
    Staff[Staff browser] --> Proxy
    Proxy --> Next[Next.js: customer and admin UI]
    Proxy --> API[Go HTTP API]
    Next --> API
    API --> DB[(PostgreSQL)]
    Worker[Go background worker] --> DB
    Worker --> DOKU[DOKU sandbox]
    DOKU --> Proxy
    Worker --> Email[Resend]
    Backup[Backup job] --> DB
    Backup --> Remote[Encrypted off-server storage]
```

Docker Compose services:

| Service | Responsibility |
|---|---|
| `proxy` | TLS termination, routing, request limits |
| `web` | Next.js UI |
| `api` | Go synchronous APIs and webhook ingestion |
| `worker` | Payment generation, reconciliation, expiry, inbox processing, email |
| `postgres` | Authoritative persistent storage |
| `migrate` | One-shot schema migration |
| `backup` | Scheduled encrypted database backup |
| Local-only test services | Mock DOKU and email capture |

Use one application hostname. Proxy `/v1/*` to Go without changing the path. Route page requests to Next.js.

Preserve `/v1/payments/doku/notification` as the externally registered callback path. This avoids accidental differences between the path DOKU signs and the path the application verifies.

Do not expose PostgreSQL, worker services, internal metrics, or mock gateway controls publicly.

### 2.2 Technology choices

- Retain Next.js, React, TypeScript, and the existing styling.
- Retain Go’s `net/http` backend.
- Use PostgreSQL 18.
- Use `pgx/v5` with `pgxpool`, explicit SQL, and explicit transactions. [pgx documentation](https://github.com/jackc/pgx)
- Use versioned SQL migrations with `golang-migrate/v4`.
- Use PostgreSQL-backed jobs; no Redis, Kafka, or separate message broker in this release.
- Generate frontend API types from a committed OpenAPI contract.
- Render payment QR codes locally from DOKU’s payload using a maintained QR encoder; never manufacture a payment payload.
- Use existing Node 24 tooling. The previously verified local Go toolchain is 1.25.7; do not rely on the inconsistent system Go installation.
- Pin dependencies in lockfiles and container images by immutable digest before deployment.

Build images outside the running VPS workload. Production containers must not compile the application at startup.

### 2.3 Backend layers

| Layer | Responsibilities | Must not do |
|---|---|---|
| HTTP handlers | Decode, authenticate, authorize, validate request shape, enforce deadlines, map errors | Price bookings or call DOKU directly |
| Application services | Quote, reserve, confirm, expire, cancel, process payment evidence | Depend on HTTP request/response types |
| Domain | Money, package rules, availability rules, allowed transitions | Execute SQL or network calls |
| PostgreSQL repositories | Queries, transactions, constraints, atomic state updates | Contain provider-specific signing |
| DOKU adapter | Authentication, signing, request/response translation | Decide whether a booking may occupy a slot |
| Worker | Execute durable jobs and retries | Hold database transactions during network calls |
| Email adapter | Deliver persisted notification jobs | Accept browser declarations of successful payment |

Replace context-free store methods with context-aware repository operations that return errors. Database failures must never resemble “not found” or successful updates.

Inject a clock and gateway interfaces so deadlines, expiry, and provider outcomes can be tested deterministically.

### 2.4 PostgreSQL data model

Use UUID primary keys for application entities. Use integer rupiah in `bigint` columns. Persist snapshots of accepted commercial terms.

| Table | Required data and constraints |
|---|---|
| `menu_categories` | Stable category ID, label, description, sort order |
| `menu_items` | Stable item ID, category, name, price, optional maximum price, eligibility, active flag, presentation metadata, revision |
| `site_settings` | Business identity, contact details, location, timezone, opening hours, revision |
| `reservation_packages` | Package ID, price, duration, guest limit, included selections, revision |
| `resources` | One active resource: entire meeting area |
| `guest_sessions` | Hashed opaque token, creation and expiry timestamps |
| `reservation_quotes` | Owner session, validated booking payload, price snapshots, total, configuration revision, expiry |
| `reservations` | Booking code, owner session, customer details, resource, start/end, room preference, seating, status, accepted totals, payment deadline |
| `reservation_items` | Item ID, name snapshot, selection type, quantity, charged unit price and line total |
| `resource_claims` | Resource, interval, active flag, reservation or staff-block owner |
| `payment_attempts` | Reservation, merchant reference, external request ID, provider reference, exact creation body, amount, state, QR payload, expiry, timestamps |
| `payment_events` | Append-only normalized financial observations and their evidence source |
| `webhook_inbox` | Provider, merchant, request ID, body hash, received time, payload, processing status, error |
| `jobs` | Kind, entity ID, deduplication key, next run, lease token, lease expiry, attempt count, status |
| `notifications` | Reservation, recipient kind, template version, delivery state, provider ID, retry details |
| `admin_users` | Email, password hash, active flag |
| `admin_sessions` | Hashed session token, CSRF binding, idle/absolute expiry |
| `audit_log` | Actor, action, entity, before/after facts, reason, time, request ID |
| `manual_refunds` | Payment, amount, external reference, staff actor, recorded time, reason |
| `idempotency_keys` | Owner, operation, key, request hash, resulting resource and response |

Additional constraints:

- Unique reservation code.
- Unique merchant payment reference.
- Unique external generation request ID.
- One payment attempt per reservation in this release.
- Unique webhook identity by provider, merchant, and request ID.
- Unique job deduplication key.
- Unique automatic notification per reservation, recipient kind, and event.
- Foreign keys for all entity relationships.
- Positive quantities and nonnegative amounts.
- `end_at > start_at`.
- Payment amount must equal the reservation’s accepted total.
- At most one active unpaid reservation per guest session.

Do not store secret keys, raw session tokens, or reusable access credentials in these tables.

### 2.5 Database-enforced availability

Use a separate active resource claim for both reservations and staff blocks.

Enable `btree_gist`. Enforce non-overlap using a GiST exclusion constraint on:

- Resource equality.
- Overlap of `tstzrange(start_at, end_at, '[)')`.
- Only rows with `active = true`.

This gives the database the final decision when two requests compete. PostgreSQL explicitly supports exclusion constraints for non-overlapping reservation ranges. [PostgreSQL range constraints](https://www.postgresql.org/docs/18/rangetypes.html)

Important implementation rules:

- Availability lookup is advisory; successful insertion of a claim is authoritative.
- Expiry must explicitly deactivate a claim.
- Do not put `now()` in the exclusion predicate.
- A staff block uses the same constraint as a customer booking.
- Staff cannot silently overwrite a reservation with a block.
- Map exclusion violations to `409 slot_unavailable`.
- Do not use process-local mutexes as the booking lock.

### 2.6 Reservation creation transaction

`POST /v1/reservations` performs this transaction:

1. Resolve the guest session and idempotency key.
2. Return the existing result if the same key and payload already completed.
3. Reject key reuse with a different payload.
4. Load the owned quote and verify its expiry.
5. Recheck package/menu revisions and authoritative pricing.
6. Validate booking time against current business rules.
7. Insert the reservation and its immutable item snapshots.
8. Insert the active resource claim.
9. Insert the queued payment attempt.
10. Insert the QR-generation job.
11. Persist the idempotent result.
12. Commit.
13. Return `202 Accepted`.

A failure before commit leaves none of these records partially created.

If the response is lost after commit, retrying with the same key returns the original reservation.

### 2.7 State machines

Keep reservation status separate from payment status.

**Reservation states**

| State | Meaning |
|---|---|
| `awaiting_payment` | Slot held; payment preparation or payment is pending |
| `confirmed` | Verified payment accepted and reservation secured |
| `expired` | Payment deadline/grace handling ended without confirmation |
| `payment_failed` | Definitive payment-creation failure |
| `payment_review` | Financial evidence requires staff action |
| `cancelled` | Staff cancelled the reservation with an audited reason |

**Payment states**

| State | Meaning |
|---|---|
| `queued` | Durable generation job exists |
| `creating` | Generation was started |
| `pending` | QR payload exists and payment is awaited |
| `unknown` | A request outcome or provider state is ambiguous |
| `paid` | Verified matching payment exists |
| `failed` | A definitive failure is known |
| `expired` | Payment window ended without verified success |

Manual refund records are separate from provider payment observations. A staff-entered refund record must not be presented as an independently verified bank confirmation.

Transition rules:

- Only verified provider evidence can produce `paid`.
- Only the application confirmation transaction can produce `confirmed`.
- Pending or failed notifications cannot overwrite a verified payment.
- QR-generation completion may save metadata but cannot overwrite a payment received earlier.
- Repeated success events do not issue additional tickets or automatic emails.
- Unknown provider statuses remain unknown; they are not assumed successful or failed.
- Late payment after a claim has been released produces `payment_review`, not automatic confirmation.
- Staff cannot manually mark an unpaid transaction as paid.

### 2.8 Expiry and late-payment policy

Set the payment deadline to **15 minutes after reservation creation**. QR-generation time consumes part of this window.

- Send this explicit deadline to DOKU.
- Return `serverTime`, `paymentExpiresAt`, and status to the browser.
- At the deadline, remove payment controls and show “checking final payment status.”
- Retain the resource claim for up to **two additional minutes** while reconciliation completes.
- If verified payment arrived within the valid payment window and the claim is still owned, confirm.
- If no verified success exists after the grace period, expire the reservation and release the claim.
- An already persisted, unprocessed success notification must be processed before the expiry worker releases its claim.
- Evidence arriving after release creates a review case, even if the slot happens to remain free.
- Staff may confirm a reviewed, verified payment only after atomically reacquiring the slot.
- If reacquisition conflicts, the dashboard directs staff toward manual refund handling.

These rules deliberately favor preventing double booking over silently accepting late payments.

---

## 3. API contracts, DOKU integration, and frontend behavior

### 3.1 Public and customer API

Use camelCase JSON fields. Return money as integer rupiah and timestamps as RFC3339 strings.

| Method and route | Behavior |
|---|---|
| `GET /v1/menu` | PostgreSQL-backed catalog; preserve existing consumer shape |
| `GET /v1/site` | PostgreSQL-backed business details |
| `GET /v1/reservation-config` | Package, hours, eligible selections, rules, revision |
| `GET /v1/availability?date=YYYY-MM-DD` | Available starting hours for the entire area |
| `POST /v1/guest-session` | Establish or reuse an opaque guest session and return CSRF token |
| `POST /v1/reservation-quotes` | Validate selections and return authoritative quote; does not hold a slot |
| `POST /v1/reservations` | Consume a quote and atomically create a held reservation; requires idempotency key |
| `GET /v1/reservations` | Current guest’s reservations only |
| `GET /v1/reservations/{id}` | Current persisted reservation, payment state, and authorized QR payload |
| `POST /v1/reservations/{id}/payment-refresh` | Queue a deduplicated reconciliation job; returns `202` |
| `POST /v1/payments/doku/notification` | Verify and durably ingest provider callback |
| `GET /healthz` | Process liveness |
| `GET /readyz` | Database/schema readiness |

Do not expose the old generic order-creation routes in this release. Existing prototype routes must return a deliberate retirement response, such as `410`, rather than continuing to create unrelated VA/wallet orders.

Retire the browser-callable `/api/reservasi` email trigger after the new flow is connected.

### 3.2 Quote contract

Quote request contains:

- `date`
- `startHour`
- `roomPreference`
- `guestCount`
- `tableLayout`
- `purpose`
- `customer`: name, email, phone, optional organization
- Optional notes
- `platterQuantity`
- `drinks`: item ID and quantity
- `extras`: item ID and quantity

Quote response contains:

- `quoteId`
- `expiresAt`: two minutes after issuance
- `configurationRevision`
- Resource, start, and end
- Package and item breakdown
- Included versus charged quantities
- Total and currency

The subsequent reservation request contains only `quoteId`, plus the `Idempotency-Key` header.

If pricing changed, respond with `409 quote_changed`. Obtain a new quote and require the customer to review it. Never silently charge a changed amount.

### 3.3 Reservation response

Return the same resource shape after creation and on reads:

| Field | Meaning |
|---|---|
| `id`, `code` | Internal identifier and human-readable booking code |
| `status` | Reservation state |
| `startAt`, `endAt` | Authoritative schedule |
| `roomPreference`, `guestCount`, `tableLayout` | Accepted choices |
| `items`, `package`, `total`, `currency` | Accepted commercial snapshot |
| `payment.status` | Independent payment state |
| `payment.qrContent` | Present only for the authorized guest while usable |
| `payment.expiresAt` | Payment deadline |
| `payment.paidAt` | Present only after verified payment |
| `notifications.emailStatus` | Queued, accepted by provider, failed, or disabled in local development |
| `serverTime` | Used to calculate countdown offset |
| `version` | Monotonic resource version for stale-update protection |

Customer responses must not contain gateway credentials, callback payloads, internal errors, or other customers’ details.

### 3.4 Errors and idempotency

Use one error structure:

`error.code`, `error.message`, optional `error.fields`, and `requestId`.

| HTTP status | Examples |
|---|---|
| `400` | Malformed JSON, unknown field |
| `401` | Missing/expired session |
| `403` | CSRF or staff authorization failure |
| `404` | Missing reservation or reservation owned by another guest |
| `409` | Slot taken, quote changed, idempotency mismatch, stale admin update |
| `422` | Invalid booking rules or selections |
| `429` | Request or hold-creation limit |
| `503` | Database unavailable, capacity exhausted, payment initiation temporarily disabled |

Idempotency requirements:

- Use a browser-generated UUID per reservation-creation intent.
- Persist that key before sending the request.
- Scope keys to guest session and operation.
- Canonicalize the accepted request before hashing.
- Keep creation idempotency records for at least 90 days.
- Same key and same payload returns the original reservation.
- Same key and different payload returns `409`.
- Retrying an existing request does not consume another hold quota.
- A network timeout is not permission to create another reservation.

### 3.5 DOKU protocol boundaries

Use separate adapters for outbound QRIS requests and inbound callbacks.

**Outbound direct QRIS**

Use SNAP QR generation and query APIs:

- Generate: `/snap-adapter/b2b/v1.0/qr/qr-mpm-generate`
- Query: `/snap-adapter/b2b/v1.0/qr/qr-mpm-query`

Generation supplies the persisted merchant reference, IDR amount, merchant/terminal identifiers, explicit expiry, and required additional information. Store the returned provider reference and `qrContent`. Query uses the actual returned reference; never invent it from the merchant reference. [DOKU QRIS contract](https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/qris)

**Token authentication**

Obtain B2B tokens through `/authorization/v1/access-token/b2b`. Sign the token request using the documented RSA-SHA256 procedure. Cache the token until shortly before its returned expiry and collapse concurrent refreshes into one request. Do not log tokens. [DOKU B2B authentication](https://developers.doku.com/accept-payments/direct-api/snap/integration-guide/get-token-api/b2b)

**SNAP request signing**

Use the documented method, endpoint path, access token, SHA-256 digest of minified request JSON, and timestamp with HMAC-SHA512. Encode the result according to DOKU’s signature specification. Sign exactly the bytes represented by the persisted request body. [DOKU symmetric signatures](https://developers.doku.com/get-started-with-doku-api/signature-component/snap/symmetric-signature)

**Inbound QRIS callback**

DOKU’s QRIS example uses non-SNAP notification headers even though its origin identifies the SNAP adapter. Validate `Client-Id`, `Request-Id`, `Request-Timestamp`, and `Signature`; correlate the invoice and amount. Do not automatically apply the outbound SNAP verifier to this callback. [QRIS notification example](https://developers.doku.com/get-started-with-doku-api/notification/http-notification-sample-non-snap)

Implement the callback’s newline-separated HMAC-SHA256 signature independently, using the configured public notification path and the received body bytes. Compare signatures in constant time. [Non-SNAP signature specification](https://developers.doku.com/get-started-with-doku-api/signature-component/non-snap/signature-component-from-request-header)

### 3.6 Provider-contract verification gate

Before enabling the real adapter, capture redacted sandbox fixtures proving:

- Token creation succeeds.
- QR generation succeeds with the chosen merchant configuration.
- Returned references correlate with query results and callback invoices.
- Requested expiry is honored.
- Callback signature verification works against an actual received callback.
- Query success and callback success produce the same financial interpretation.
- Amount representation is parsed correctly.
- Duplicate requests and ambiguous generation outcomes are understood.
- A completed simulator payment becomes visible in the application.

DOKU documents retrying an identical request with the same request ID and body, potentially returning `409`. Do not treat a generic `409` as either successful payment or definite failure; the adapter must validate the returned data. [DOKU idempotency guidance](https://developers.doku.com/get-started-with-doku-api/idempotency-request)

For this release, use a conservative default: **do not automatically repeat an ambiguous QR-generation call**. Preserve its identity and move it to `unknown`.

If the merchant’s actual callback or authentication contract differs from the documented contract above, stop the provider milestone and revise the contract explicitly. Do not add runtime “try both signatures” behavior.

### 3.7 Payment-generation worker

Required sequence:

1. Claim a queued job with a lease.
2. Load reservation and payment attempt.
3. Skip if expired, cancelled, or already completed.
4. Persist `creating`, exact body, request identity, and attempt start before network I/O.
5. Commit the transaction.
6. Obtain a token if necessary.
7. Call DOKU with a ten-second request timeout.
8. Validate the response and returned identifiers.
9. Save QR metadata without overwriting newer financial status.
10. Mark the job complete.

Failure handling:

| Failure | Required action |
|---|---|
| Token acquisition fails before generation begins | Retry with backoff while the reservation remains valid |
| Definitive invalid merchant/configuration | Disable new payment initiation and alert staff |
| Definitive generation rejection | Mark payment failed and release the claim transactionally |
| Generation times out or connection outcome is ambiguous | Mark unknown; do not generate another invoice |
| Worker crashes after recording generation start | Recover as unknown unless a durable result already exists |
| Response received but database save fails | Retry saving the same result; do not request another QR |
| Callback arrives before generation response | Apply payment evidence; later metadata save preserves it |
| QR arrives after expiry | Do not display it; retain evidence for reconciliation |

The normal path should start work within one second. DOKU latency is measured separately from API latency.

### 3.8 Webhook ingestion and processing

The HTTP handler must:

1. Enforce a maximum body size of 256 KiB.
2. Read the body once.
3. Require the expected merchant identity and signature headers.
4. Verify authenticity.
5. Parse sufficient data for durable correlation.
6. Insert the inbox record and processing job in one transaction.
7. Return `200` only after that transaction commits.

DOKU recommends fast acknowledgment, authenticity verification, duplicate protection, and tolerant parsing of additional provider fields. [Notification handling guidance](https://developers.doku.com/get-started-with-doku-api/notification/best-practice)

Rules:

- Same request ID and body hash: return success without duplicating work.
- Same request ID with a different body: quarantine and alert.
- Invalid signature: reject without modifying payment state.
- Database unavailable: return `503`; never acknowledge unpersisted evidence.
- Valid but unknown invoice: retain it for investigation; do not discard it.
- Amount mismatch: create a review case; never confirm.
- Store unknown provider fields safely, but expose none to customers.
- Do not reject legitimate delayed retries solely because the original notification is old; durable deduplication is the replay defense.
- Timestamp syntax and unreasonable future skew must still be validated.

The processing worker locks the relevant reservation/payment rows and applies financial state, reservation state, resource claims, audit events, and automatic notification jobs atomically.

### 3.9 Reconciliation and durable jobs

Customer polling reads PostgreSQL only. It must not call DOKU.

Reconcile pending payments in the background:

- Every 30 seconds while pending.
- At expiry.
- When a customer or staff member requests a refresh.
- After recovering an interrupted worker.
- Periodically for unresolved recent attempts.

Coalesce refresh jobs so repeated clicks do not multiply provider calls.

Use `FOR UPDATE SKIP LOCKED` to claim jobs, then commit before network work. PostgreSQL documents this locking option for queue-like consumers. [PostgreSQL locking](https://www.postgresql.org/docs/18/sql-select.html)

Job requirements:

- Thirty-second leases with a unique lease token.
- Completion writes must match the current lease token.
- Retry delays of 5 seconds, 30 seconds, 2 minutes, and 10 minutes for retry-safe operations.
- Persist errors and attempt counts.
- Expired leases can be reclaimed.
- Generation jobs that may already have contacted DOKU become unknown rather than being blindly replayed.
- Failed jobs remain visible to staff.
- Separate payment and email concurrency limits.
- No unbounded goroutine creation.

### 3.10 Frontend integration

Preserve the existing four-step structure.

**Schedule**

- Load configuration and availability from Go.
- Disable unavailable starts.
- Refetch availability when the date changes.
- Explain that availability is secured when payment starts.
- Treat server `409` as authoritative and offer another time.

**Details**

- Load menu choices from the backend.
- Use frontend checks for usability, but display backend field errors.
- Keep monetary calculation previews visibly subordinate to the server quote.
- Never import backend JSON into the customer bundle after migration.

**Review and payment**

- Request a fresh quote before payment creation.
- Show package, included items, extras, and final total.
- Disable repeated submission while retaining the same idempotency key.
- Render queued, preparing, pending, unknown, failed, expired, and review states.
- Replace `DummyQris` with the exact provider QR content.
- Preserve a white background and QR quiet zone; do not place logos over the code.
- Provide a QR download for customers paying from the same phone.
- Poll every two seconds while visible.
- Pause routine polling in hidden tabs and refresh immediately on focus.
- Back off after errors; do not overlap requests.
- Replace “Saya sudah bayar” simulation with “Periksa status pembayaran,” which only queues reconciliation.
- Derive countdown from server time and expiry, not a new browser timer.

**Confirmation**

- Fetch confirmed server state before displaying the ticket.
- Populate ticket, PNG export, share text, and calendar from server snapshots.
- A `?done=1` URL never proves payment.
- Reload restores the owned reservation from the backend.
- Keep only draft data, reservation identifiers, and idempotency intent in browser storage.
- Ignore legacy locally generated paid tickets.
- Distinguish payment QR from any ticket-identification QR; neither staff nor customer UI may treat an identifier alone as payment evidence.

### 3.11 Staff dashboard and authentication

Required pages:

- Login.
- Reservation list with date/status filters and cursor pagination.
- Reservation details with customer information, financial history, and audit trail.
- Blocked-period management.
- Payment-review queue.
- Failed-email queue.

Required actions:

- Add or remove a staff block.
- Request payment reconciliation.
- Cancel a reservation with a mandatory reason.
- Confirm a reviewed reservation only when payment is verified and a claim can be acquired.
- Record a full manual refund with external reference and reason.
- Retry a failed email.
- View operator actions and payment evidence.

Staff cancellation of a paid reservation releases its claim but retains the payment record and creates an outstanding refund task. Recording a refund does not erase the original payment.

Authentication:

- No public staff signup.
- Bootstrap the initial admin through an operator CLI.
- Store passwords with Argon2id; use explicit parameters and a mature implementation. [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Use opaque, server-side sessions with hashed tokens.
- Cookies: `Secure`, `HttpOnly`, `SameSite=Lax`, host-only.
- Staff sessions: eight-hour absolute expiry and thirty-minute idle expiry.
- Require CSRF protection and same-origin checks for browser mutations.
- Apply authorization on every staff endpoint.
- Rate-limit login attempts and expensive password verification.
- Log every staff mutation with actor, reason, and before/after state.
- Use resource versions to reject conflicting admin edits with `409`.

Guest sessions use separate cookies and permissions. Knowing a reservation UUID or booking code grants no access.

### 3.12 Email delivery

Move delivery responsibility to the Go worker.

- Confirmation creates one customer receipt and one staff alert.
- Both derive from committed reservation snapshots.
- Payment-review cases generate a staff alert.
- Email failure does not reverse payment or reservation confirmation.
- Store delivery attempts and provider message IDs.
- Use stable provider idempotency keys for automatic retries.
- Label provider acceptance accurately; do not claim inbox delivery without delivery evidence.
- Keep retries within the provider’s supported idempotency window.
- Staff-requested resends create a new audited delivery intent.

Resend supports sending through its email API; use its documented request and idempotency behavior. [Resend email API](https://resend.com/docs/api-reference/emails/send-email)

Local development uses an email capture service. Sandbox verification uses designated test recipients. WhatsApp delivery is outside this release.

---

## 4. Performance, operations, and implementation sequence

### 4.1 Meaning of the 500 ms requirement

The acceptance requirement is:

> Under the defined healthy-environment load test, every measured synchronous application API response must complete within 500 ms.

Measure at the public HTTPS entrypoint from a load generator in the same region, including proxy and application processing. Measure both successful responses and expected business errors.

This is a testable release condition, not a claim that arbitrary internet conditions or every future infrastructure failure can be bounded.

DOKU processing, customer payment time, email delivery, static assets, and page rendering have separate measurements.

### 4.2 Baseline environment and budgets

Baseline VPS: **4 vCPU, 8 GB RAM, SSD storage**, with application and PostgreSQL colocated.

| Component | Initial limit or target |
|---|---|
| Go application request deadline | 350 ms |
| Proxy upstream response deadline | 450 ms |
| API database pool | Maximum 15 connections |
| Worker database pool | Maximum 5 connections |
| API pool acquisition | Maximum 40 ms |
| Transaction lock wait | Maximum 50 ms |
| API SQL statement timeout | Maximum 150 ms, also bounded by request deadline |
| Payment HTTP request | Ten seconds, worker only |
| Customer status polling | Once every two seconds while visible |
| Healthy API p95 | Below 200 ms |
| Healthy API p99 | Below 350 ms |
| Acceptance maximum | At most 500 ms |
| Verified inbox event to persisted state | p95 below one second under baseline load |
| Customer display after persisted confirmation | Normally within the next polling interval |

Deadlines do not replace transactions or idempotency. A timed-out caller may be uncertain whether a commit succeeded; retrying the same request must resolve that uncertainty.

Do not “pass” performance tests by returning fast errors for valid requests. Unexpected errors must stay below 0.1% in the healthy-load test.

### 4.3 Query and caching policy

- Index reservation ownership, status, schedule, invoice references, job scheduling, and inbox processing.
- Use cursor pagination for staff lists.
- Avoid one query per menu item.
- Load selected catalog rows in a single query.
- Keep all external HTTP calls outside transactions.
- Cache public catalog/site/configuration for at most 60 seconds.
- Quotes always validate current authoritative data.
- Availability, reservation status, administration, and payment responses use `Cache-Control: no-store`.
- Remove build-token caching from operational data paths.
- Next.js pages must remain usable when the backend is unavailable during a frontend build.
- Run `EXPLAIN ANALYZE` for measured slow database queries before adding infrastructure.

### 4.4 Abuse controls

Initial limits:

- One active unpaid hold per guest session.
- Three newly created holds per guest per hour.
- Thirty new holds per source IP per hour.
- One queued reconciliation per payment.
- Customer refresh requests limited to one per ten seconds.
- Separate login limits and webhook limits.
- Bounded request bodies, pagination sizes, and worker concurrency.

Only trust forwarded client IP headers from the configured proxy.

Rate limits must not prevent DOKU from retrying valid notifications. Webhooks have independent capacity and authentication.

### 4.5 Observability

Record structured logs with:

- Request ID.
- Reservation/payment/job identifiers.
- Operation and duration.
- Result/error code.
- Provider operation and duration.
- Retry count and reconciliation outcome.

Never log secrets, session tokens, authorization headers, full customer payloads, or QR content.

Expose internal metrics for:

- API latency and errors by route.
- Database pool waits and query duration.
- Slot conflicts.
- Job age, retries, lease recovery, and failures.
- QR-generation latency and unknown outcomes.
- Signature failures and amount mismatches.
- Pending payments past deadline.
- Payment-review count.
- Email failures.
- Worker heartbeat.
- Backup age and restore verification.

Alert when the worker stops, backups become stale, payment jobs accumulate, or a verified payment cannot be applied.

### 4.6 Deployment and backup requirements

- Persist PostgreSQL using a named volume.
- Keep secrets outside Git and images.
- Separate migration privileges from application privileges.
- Use internal Docker networking for database connections.
- Configure HTTPS before registering the DOKU callback.
- Synchronize the server clock.
- Provide controlled shutdown for API and worker.
- Run migrations once per release, not independently from every container.
- Do not fall back to in-memory storage when PostgreSQL is unavailable.
- Keep sandbox mode explicit and reject production DOKU endpoints in this release.
- Back up the database hourly to encrypted off-server storage, retaining seven days of hourly backups and thirty days of daily backups.
- Perform a restore drill before acceptance.
- Target sandbox recovery point within one hour and recovery time within two hours.

A container volume alone is not a backup. PostgreSQL documents SQL dumps and continuous-archiving approaches separately. [PostgreSQL backup guidance](https://www.postgresql.org/docs/18/backup.html)

The single VPS is intentionally not highly available. Production payment activation requires a separate readiness review.

### 4.7 Ordered implementation work packages

The worker agent must follow this sequence. Each package ends with passing checks and an updated project memory entry.

| Phase | Required work | Exit condition |
|---|---|---|
| **0. Preserve baseline** | Inspect current dirty tree, preserve existing work, record baseline checks, save this specification and decisions | No existing changes lost; baseline documented |
| **1. Contract and configuration** | OpenAPI, DTOs, error codes, statuses, validated environment configuration, mock/sandbox modes | Frontend types generate; invalid configuration fails clearly |
| **2. Database foundation** | PostgreSQL service, migrations, repositories, constraints, sessions, jobs, inbox, audit tables | Fresh migration and repeat seed succeed; persistence survives restart |
| **3. Catalog and pricing** | Import the current 77-item seed, package and site data; implement configuration and quote endpoints | Server pricing tests pass; no runtime dependency on client-side seed copies |
| **4. Availability and reservations** | Resource claims, quote consumption, idempotent creation, guest ownership, expiry foundations | Concurrent attempts cannot double-book; retry cannot duplicate reservation |
| **5. Worker foundation** | Leases, deduplicated jobs, retry handling, heartbeat, graceful shutdown | Crash/restart tests recover jobs correctly |
| **6. DOKU adapter** | Token handling, SNAP generation/query, separate callback verifier, redacted fixtures | Mock contract tests pass; no legacy VA/wallet routing for reservations |
| **7. Financial processing** | Inbox processing, confirmation transaction, reconciliation, late payment and review behavior | Duplicate/racing events produce one correct result |
| **8. Customer integration** | Availability, quotes, asynchronous QR rendering, polling, server-backed ticket and refresh | Complete browser flow passes against mock gateway and real PostgreSQL |
| **9. Staff dashboard** | Login, lists, detail, blocks, review, cancellation, manual refund records, resend | Authorization and audit tests pass |
| **10. Notifications** | Durable customer/staff email jobs, templates, retry and delivery status | Email capture tests pass; no public browser-triggered payment receipt endpoint |
| **11. Performance and failure testing** | Load test, database query review, outage tests, recovery tests | 500 ms gate and reliability cases pass |
| **12. VPS sandbox deployment** | Images, HTTPS, secrets, migration, backup, monitoring | Deployment smoke tests and restore drill pass |
| **13. Real DOKU verification** | Provision merchant access, register callback, execute actual sandbox QRIS transaction | Redacted provider evidence demonstrates completed end-to-end payment |
| **14. Handoff** | Runbooks, API reference, environment template, test results, known limitations, project memory | Another operator can run, deploy, diagnose, and recover the system |

Phases 1–12 can proceed with the mock adapter while account provisioning is underway. Phase 13 remains mandatory for the “DOKU sandbox verified” label.

### 4.8 Instructions for the implementing agent

- Implement one phase at a time.
- Read repository instructions and current project memory before editing.
- Preserve the existing uncommitted work.
- Read the installed Next.js documentation before changing framework behavior.
- Keep provider code separate from reservation rules.
- Do not change business rules to make tests pass.
- Do not replace PostgreSQL integration tests with in-memory substitutes.
- Do not make real gateway calls from ordinary automated tests.
- Do not add public mock-payment or “mark paid” endpoints.
- Do not introduce automatic production fallback.
- Do not claim sandbox completion without provider evidence.
- Record actual commands and outcomes, including failures.
- Update OpenAPI, tests, and project memory together when a contract changes.
- Finish each phase with a focused commit once its changes are reviewable.
- Do not push or activate live payments as part of this sandbox implementation.

---

## 5. Test plan, rollout, and definition of done

### 5.1 Domain and pricing tests

Required scenarios:

- Correct base price and extra-item totals.
- Included drinks contribute no additional charge.
- Zero and three platters accepted; four rejected.
- Exactly five drinks required.
- Negative, fractional, excessive, duplicated, inactive, and unknown selections rejected.
- Browser-submitted price/status fields rejected.
- Quote expiry and catalog revision changes.
- Jakarta midnight boundaries and tomorrow/60-day limits.
- Reservations ending exactly at closing.
- Reservations crossing closing rejected.
- Indoor/outdoor preferences compete for the same resource.
- Adjacent intervals accepted; overlapping intervals rejected.

### 5.2 PostgreSQL and concurrency tests

Use a real PostgreSQL instance with production migrations.

- Fifty simultaneous requests for one slot produce exactly one reservation.
- Repeated identical idempotency keys produce one reservation and one payment job.
- Same key with changed payload is rejected.
- Staff blocks race safely with customer reservations.
- A transaction failure creates no partial reservation/payment/claim.
- Lost HTTP response followed by retry returns the original result.
- Confirming payment races safely with expiry.
- Paid cancellation releases the claim while retaining financial history.
- Database restart preserves reservations, sessions, inbox, and jobs.
- Two workers do not process the same active lease.
- A worker completing with an obsolete lease token cannot overwrite newer state.

### 5.3 Gateway and financial tests

- Correct token signature and token refresh behavior.
- Correct SNAP request signing and exact body handling.
- Separate non-SNAP callback signature verification.
- Wrong merchant, signature, body, or callback path rejected.
- Correct payment amount accepted.
- Incorrect amount or invoice quarantined.
- Decimal provider amounts parsed without floating-point rounding.
- QR-generation response missing required fields rejected.
- Provider timeout produces `unknown`, not a second invoice.
- Worker crash before call, during call, and after response.
- Callback arrives before QR-generation result.
- Duplicate success callback.
- Duplicate callback with different body.
- Pending/failure after verified success.
- Unknown invoice and unknown provider status.
- Expired QR hidden in the browser.
- Late payment after claim release produces review.
- Reconciliation recovers a missed callback.
- Database failure during webhook ingestion returns retryable failure.
- Database failure during confirmation does not partially issue a ticket or email.

Mocks must validate the protocol contract. They must not blindly return success for any request.

### 5.4 Customer and staff browser tests

- Full reservation through QR preparation, pending payment, and confirmation.
- Refresh during queued, pending, paid, and expired states.
- Double click and duplicate tabs.
- API timeout followed by retry.
- Slot taken after the customer viewed availability.
- Changed quote requires another review.
- Payment error never displays a confirmed ticket.
- Local storage tampering cannot produce payment success.
- Another guest cannot read the reservation.
- Countdown uses server expiry.
- Hidden-tab polling pauses and resumes correctly.
- QR download remains readable.
- Ticket PNG, calendar, and sharing use server values.
- Staff login/logout and session expiry.
- Unauthenticated and CSRF-protected admin operations.
- Staff block conflict.
- Reviewed payment cannot be confirmed into an occupied slot.
- Manual refund recording requires reason and reference.
- Email retry is audited.
- Keyboard navigation, mobile layouts, and accessible status announcements.

### 5.5 Performance acceptance test

Run against production-built containers with normal authentication, validation, logging, and database constraints enabled.

Test data:

- 100,000 historical reservations.
- Representative payment events, jobs, and audit records.
- Current catalog and package data.
- A realistic set of future bookings and blocked intervals.

Workload:

- Five-minute warm-up.
- Thirty minutes at 50 requests/second.
- Up to 100 active clients.
- Mix of catalog/configuration reads, availability reads, authorized status reads, quotes, and reservation creation/idempotent replay.
- Include the normal two-second polling pattern.
- Measure staff and webhook endpoints separately under concurrent customer load.
- Test booking contention separately from normal capacity.
- Use a controlled DOKU stub with slow responses and failures; do not load-test DOKU’s shared sandbox.

Pass conditions:

- Every measured synchronous API response completes within 500 ms.
- p95 below 200 ms and p99 below 350 ms.
- Unexpected errors below 0.1%.
- No lost reservations, duplicate financial effects, or double booking.
- Provider slowdown does not extend customer API response time.
- Worker queue drains after temporary provider failures.
- No continuous memory growth or exhausted database pool.
- Results include throughput, latency distribution, maximum, errors, hardware, and database size.

Also run a short overload test. The service must reject excess work quickly with controlled errors rather than accumulating unbounded work.

### 5.6 Real sandbox acceptance

After DOKU access is provisioned:

1. Create a reservation through the deployed customer page.
2. Verify that PostgreSQL contains the reservation, active claim, and queued payment.
3. Obtain a DOKU-generated QR.
4. Complete payment using the provider-approved test method.
5. Capture the callback and verify its signature.
6. Confirm exact reference and amount correlation.
7. Verify payment, reservation, claim, and email jobs in PostgreSQL.
8. Refresh the customer page.
9. Restart API and worker.
10. Verify the confirmed ticket remains available.
11. Replay the callback and confirm that nothing duplicates.
12. Test expiration and an unavailable-provider scenario.
13. Record redacted request IDs, references, timestamps, responses, and application results.

Do not publish merchant secrets or customer personal data in test artifacts.

### 5.7 Rollout and rollback

Rollout order:

1. Back up the database.
2. Apply additive migrations.
3. Seed configuration and catalog without overwriting existing operational records.
4. Deploy API and worker with new reservations disabled.
5. Verify readiness, worker heartbeat, and callback ingestion.
6. Deploy frontend and staff UI.
7. Enable reservations in mock mode for application acceptance.
8. Enable DOKU sandbox mode after its contract gate passes.
9. Run the real sandbox acceptance sequence.

Rollback rules:

- Disable new reservation creation first.
- Continue receiving and persisting callbacks.
- Continue reconciliation for already-created payments.
- Roll back application images only when compatible with the current schema.
- Do not automatically run destructive down migrations.
- Never discard inbox records, claims, payment attempts, or financial history to restore an older UI.

### 5.8 Required handoff deliverables

The completed implementation must include:

- This PRD and the final architecture decisions.
- OpenAPI specification and generated frontend types.
- PostgreSQL migrations and repeatable seed procedure.
- Docker Compose configuration and pinned images.
- Environment template containing no secrets.
- DOKU contract fixtures with sensitive values removed.
- Automated test commands and results.
- Performance report demonstrating the defined 500 ms requirement.
- Sandbox payment verification report.
- Staff account bootstrap/reset instructions.
- Deployment, rollback, backup, and restore runbooks.
- Payment exception and manual refund procedures.
- Updated project memory and clearly identified remaining limitations.

### 5.9 Definition of done

The release is complete only when:

- PostgreSQL is authoritative for reservations and payments.
- Availability cannot be oversold through concurrent requests.
- Every reservation amount is calculated and accepted server-side.
- The browser cannot manufacture payment success.
- QRIS generation and payment reconciliation run asynchronously.
- Refreshes and restarts preserve the correct state.
- Duplicate requests and callbacks cannot duplicate reservations, confirmation, or automatic notification jobs.
- Staff can investigate and resolve payment exceptions safely.
- Customer receipts and staff alerts are sent from committed backend events.
- The defined performance test passes without weakening correctness.
- Backup restoration has been demonstrated.
- The deployed application completes a real DOKU sandbox QRIS payment, or that provider milestone is explicitly reported as blocked with the application milestone separately documented.

