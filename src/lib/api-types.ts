// AUTO-GENERATED oleh scripts/gen-api-types.mjs. Jangan diedit manual.
// Sumber: openapi/openapi.yaml. Regenerate dengan: npm run api:types

export type AdminDiningTable = {
  id: string;
  number: number;
  label: string;
  area: string;
  active: boolean;
  token: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminDiningTableListResponse = {
  tables: AdminDiningTable[];
};

export type AdminLoginRequest = {
  email: string;
  password: string;
};

export type AdminReservationDetail = {
  reservation: Reservation;
  paymentEvents: PaymentEvent[];
  audit: AuditEntry[];
};

export type AdminReservationListResponse = {
  items: AdminReservationSummary[];
  nextCursor?: string;
};

export type AdminReservationSummary = ReservationSummary & {
  customerName: string;
  customerEmail: string;
};

export type AdminSession = {
  adminId: string;
  email: string;
  expiresAt: string;
  csrfToken: string;
};

export type AdminTableOrder = TableOrder & {
  refundRequired: boolean;
  refundedAt?: string;
  refundReference?: string;
  paidBy?: string;
};

export type AdminTableOrderListResponse = {
  orders: AdminTableOrder[];
  serverTime: string;
};

export type AuditEntry = {
  id: string;
  actor: string;
  action: string;
  entity: string;
  reason?: string;
  at: string;
};

export type AvailabilityResponse = {
  date: string;
  timezone: string;
  slots: AvailabilitySlot[];
};

export type AvailabilitySlot = {
  startHour: number;
  startAt: string;
  endAt: string;
  available: boolean;
};

export type Block = {
  id: string;
  startAt: string;
  endAt: string;
  reason: string;
  createdAt: string;
};

export type BlockListResponse = {
  blocks: Block[];
};

export type BlockRequest = {
  startAt: string;
  endAt: string;
  reason: string;
};

export type BookingWindow = {
  minDaysAhead: number;
  maxDaysAhead: number;
};

export type CancelRequest = {
  reason: string;
  version: number;
};

export type ChoiceGroup = {
  id: string;
  label: string;
  itemIds: string[];
};

export type ConfirmRequest = {
  reason: string;
  version: number;
};

export type CreateReservationRequest = {
  quoteId: string;
};

export type CreateTableOrderRequest = {
  tableToken: string;
  customerName: string;
  paymentMethod: TablePaymentMethod;
  expectedTotal: number;
  lines: TableOrderLineInput[];
};

export type CreateTablesRequest = {
  from: number;
  to?: number;
  area?: string;
};

export type CustomerInput = {
  name: string;
  email: string;
  phone: string;
  organization?: string;
};

export type DiningTable = {
  number: number;
  label: string;
  area: string;
};

export type EmailFailure = {
  id: string;
  reservationId: string;
  recipientKind: "customer" | "staff";
  templateVersion: string;
  attempts: number;
  lastError?: string;
  status: "failed" | "dead";
};

export type EmailFailureListResponse = {
  items: EmailFailure[];
};

export type EmailStatus = "queued" | "accepted" | "failed" | "disabled";

export type ErrorBody = {
  code: string;
  message: string;
  fields?: FieldError[];
};

export type ErrorEnvelope = {
  error: ErrorBody;
  requestId: string;
};

export type FieldError = {
  field: string;
  message: string;
};

export type GuestSessionResponse = {
  csrfToken: string;
  expiresAt: string;
};

export type HealthResponse = {
  status: "ok";
};

export type MenuCategory = {
  id: string;
  label: string;
  description: string;
  items: MenuItem[];
};

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  maxPrice?: number;
  description?: string;
  tags: string[];
  photo?: MenuPhoto;
  categoryId: string;
  active?: boolean;
};

export type MenuPhoto = {
  src: string;
  tile?: number;
};

export type MenuResponse = {
  count: number;
  categories: MenuCategory[];
};

export type NotificationState = {
  emailStatus: EmailStatus;
};

export type OpeningHours = {
  day: string;
  time: string;
};

export type PackageSnapshot = {
  id: string;
  price: number;
  currency: "IDR";
  durationMinutes: number;
  maxGuests: number;
  includedDrinks: number;
  includedPlatters: number;
  minSpend: number;
};

export type PaymentEvent = {
  id: string;
  source: "webhook" | "query" | "staff";
  status: PaymentStatus;
  amount: number;
  providerReference?: string;
  observedAt: string;
};

export type PaymentRefreshResponse = {
  status: "queued";
  retryAfterSeconds: number;
};

export type PaymentReview = {
  id: string;
  reservationId: string;
  reservationCode: string;
  amount: number;
  reason: string;
  status: "open" | "resolved" | "refunded";
  createdAt: string;
};

export type PaymentReviewListResponse = {
  items: PaymentReview[];
};

export type PaymentState = {
  status: PaymentStatus;
  attemptId?: string;
  checkoutUrl?: string;
  expiresAt: string;
  paidAt?: string;
  lastCheckedAt?: string;
};

export type PaymentStatus =
  "queued" | "creating" | "pending" | "unknown" | "paid" | "failed" | "expired";

export type QuoteItem = {
  itemId: string;
  name: string;
  selection: SelectionKind;
  quantity: number;
  includedQuantity: number;
  chargedQuantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type QuoteRequest = {
  packageId?: string;
  date: string;
  startHour: number;
  roomPreference: string;
  guestCount: number;
  tableLayout: string;
  purpose: string;
  customer: CustomerInput;
  notes?: string;
  platterQuantity: number;
  drinks: SelectionInput[];
  extras: SelectionInput[];
};

export type QuoteResponse = {
  quoteId: string;
  expiresAt: string;
  configurationRevision: number;
  resource: {
    id: string;
    label: string;
  };
  startAt: string;
  endAt: string;
  package: PackageSnapshot;
  items: QuoteItem[];
  total: number;
  currency: "IDR";
};

export type ReadinessResponse = {
  status: "ready" | "degraded";
  checks: Record<string, string>;
};

export type Refund = {
  id: string;
  paymentId: string;
  amount: number;
  externalReference: string;
  reason: string;
  recordedAt: string;
};

export type RefundRequest = {
  amount: number;
  externalReference: string;
  reason: string;
};

export type Reservation = {
  id: string;
  code: string;
  status: ReservationStatus;
  startAt: string;
  endAt: string;
  roomPreference: string;
  guestCount: number;
  tableLayout: string;
  purpose?: string;
  customer?: CustomerInput;
  notes?: string;
  items: ReservationItem[];
  package: PackageSnapshot;
  total: number;
  currency: "IDR";
  payment: PaymentState;
  notifications: NotificationState;
  serverTime: string;
  version: number;
};

export type ReservationConfig = {
  revision: number;
  timezone: "Asia/Jakarta";
  package: PackageSnapshot;
  packages: PackageSnapshot[];
  openingHours: WeekdayHours[];
  roomPreferences: ChoiceGroup[];
  tableLayouts: ChoiceGroup[];
  purposes: ChoiceGroup[];
  drinkGroups: ChoiceGroup[];
  extraGroups: ChoiceGroup[];
  bookingWindow: BookingWindow;
  rules: ReservationRules;
};

export type ReservationItem = {
  itemId: string;
  name: string;
  selection: SelectionKind;
  quantity: number;
  includedQuantity: number;
  chargedQuantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type ReservationListResponse = {
  reservations: ReservationSummary[];
};

export type ReservationRules = {
  paymentMinutes: number;
  graceMinutes: number;
  maxExtrasPerItem: number;
  maxNotesLength: number;
  maxOrganizationLength: number;
};

export type ReservationStatus =
  | "awaiting_payment"
  | "confirmed"
  | "expired"
  | "payment_failed"
  | "payment_review"
  | "cancelled";

export type ReservationSummary = {
  id: string;
  code: string;
  status: ReservationStatus;
  startAt: string;
  endAt: string;
  total: number;
  currency: "IDR";
  paymentStatus: PaymentStatus;
};

export type RetryNotificationResponse = {
  notificationId: string;
  status: "queued";
};

export type SelectionInput = {
  itemId: string;
  quantity: number;
};

export type SelectionKind = "drink" | "platter" | "extra";

export type Site = {
  name: string;
  address: string;
  instagram: string;
  whatsapp: string | null;
  maps: string | null;
  hours: OpeningHours[];
  featuredIds: string[];
};

export type TableHours = {
  open: string;
  close: string;
};

export type TableInfo = {
  table: DiningTable;
  orderingEnabled: boolean;
  isOpen: boolean;
  hours: TableHours | null;
  payment: TablePaymentOptions;
  addOns: Record<string, string[]>;
  limits: TableOrderLimits;
  serverTime: string;
};

export type TableOrder = {
  id: string;
  orderNo: number;
  displayNo: string;
  businessDate: string;
  table: DiningTable;
  customerName: string;
  paymentMethod: TablePaymentMethod;
  status: TableOrderStatus;
  total: number;
  currency: "IDR";
  lines: TableOrderLine[];
  payment: TableOrderPayment | null;
  timeline: TableOrderTimeline;
  cancelReason?: string;
  version: number;
  createdAt: string;
  serverTime: string;
};

export type TableOrderAddOn = {
  itemId: string;
  name: string;
  price: number;
};

export type TableOrderLimits = {
  maxLines: number;
  maxQuantity: number;
  maxAddOns: number;
  maxNoteLength: number;
  maxNameLength: number;
};

export type TableOrderLine = {
  itemId: string;
  name: string;
  serving?: "iced" | "hot";
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  addOns: TableOrderAddOn[];
  note?: string;
};

export type TableOrderLineInput = {
  itemId: string;
  quantity: number;
  addOns: string[];
  note?: string;
};

export type TableOrderListResponse = {
  orders: TableOrder[];
};

export type TableOrderPayment = {
  provider: "doku" | "static";
  state:
    | "preparing"
    | "pending"
    | "unknown"
    | "failed"
    | "paid"
    | "expired"
    | "closed"
    | "unpaid"
    | "claimed"
    | "missing";
  checkoutUrl?: string;
  expiresAt?: string;
  paidAt?: string;
  claimedAt?: string;
  missingAt?: string;
  qrContent?: string;
  merchantName?: string;
};

export type TableOrderRefundRequest = {
  reference: string;
  version: number;
};

export type TableOrderStatus =
  | "awaiting_payment"
  | "awaiting_cashier"
  | "payment_review"
  | "queued"
  | "preparing"
  | "delivering"
  | "completed"
  | "cancelled"
  | "expired";

export type TableOrderStatusRequest = {
  status: "queued" | "preparing" | "delivering" | "completed";
  version: number;
};

export type TableOrderTimeline = {
  paidAt?: string;
  queuedAt?: string;
  preparingAt?: string;
  deliveringAt?: string;
  completedAt?: string;
  cancelledAt?: string;
};

export type TableOrderVersionRequest = {
  version: number;
};

export type TablePaymentMethod = "qris" | "cashier";

export type TablePaymentOptions = {
  qris: boolean;
  cashier: boolean;
  paymentMinutes: number;
};

export type UpdateTableRequest = {
  area?: string;
  active?: boolean;
};

export type WebhookAck = {
  status: "ok" | "duplicate" | "quarantined";
};

export type WeekdayHours = {
  weekday: number;
  open: string;
  close: string;
};

export interface ApiOperations {
  "get /healthz": {
    responses: {
      200: HealthResponse;
    };
  };
  "get /readyz": {
    responses: {
      200: ReadinessResponse;
      503: ReadinessResponse;
    };
  };
  "get /v1/menu": {
    responses: {
      200: MenuResponse;
      503: ErrorEnvelope;
    };
  };
  "get /v1/site": {
    responses: {
      200: Site;
      503: ErrorEnvelope;
    };
  };
  "get /v1/reservation-config": {
    responses: {
      200: ReservationConfig;
      503: ErrorEnvelope;
    };
  };
  "get /v1/availability": {
    responses: {
      200: AvailabilityResponse;
      401: ErrorEnvelope;
      422: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "post /v1/guest-session": {
    responses: {
      200: GuestSessionResponse;
      429: ErrorEnvelope;
    };
  };
  "post /v1/reservation-quotes": {
    body: QuoteRequest;
    responses: {
      200: QuoteResponse;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
      429: ErrorEnvelope;
    };
  };
  "post /v1/reservations": {
    body: CreateReservationRequest;
    responses: {
      202: Reservation;
      400: ErrorEnvelope;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
      429: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "get /v1/reservations": {
    responses: {
      200: ReservationListResponse;
      401: ErrorEnvelope;
    };
  };
  "get /v1/reservations/{id}": {
    responses: {
      200: Reservation;
      404: ErrorEnvelope;
    };
  };
  "post /v1/reservations/{id}/payment-refresh": {
    responses: {
      202: PaymentRefreshResponse;
      404: ErrorEnvelope;
      429: ErrorEnvelope;
    };
  };
  "get /v1/tables/{token}": {
    responses: {
      200: TableInfo;
      404: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "post /v1/table-orders": {
    body: CreateTableOrderRequest;
    responses: {
      201: TableOrder;
      400: ErrorEnvelope;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
      429: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "get /v1/table-orders": {
    responses: {
      200: TableOrderListResponse;
      401: ErrorEnvelope;
      404: ErrorEnvelope;
    };
  };
  "get /v1/table-orders/{id}": {
    responses: {
      200: TableOrder;
      404: ErrorEnvelope;
    };
  };
  "post /v1/table-orders/{id}/payment-refresh": {
    responses: {
      202: PaymentRefreshResponse;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "post /v1/table-orders/{id}/payment-claim": {
    responses: {
      200: TableOrder;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/table-orders/{id}/cancel": {
    responses: {
      200: TableOrder;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/payments/doku/notification": {
    body: Record<string, unknown>;
    responses: {
      200: WebhookAck;
      401: ErrorEnvelope;
      413: ErrorEnvelope;
      503: ErrorEnvelope;
    };
  };
  "post /v1/orders": {
    responses: {
      410: ErrorEnvelope;
    };
  };
  "get /v1/orders/{id}": {
    responses: {
      410: ErrorEnvelope;
    };
  };
  "post /v1/admin/login": {
    body: AdminLoginRequest;
    responses: {
      200: AdminSession;
      401: ErrorEnvelope;
      429: ErrorEnvelope;
    };
  };
  "post /v1/admin/logout": {
    responses: {
      401: ErrorEnvelope;
    };
  };
  "get /v1/admin/session": {
    responses: {
      200: AdminSession;
      401: ErrorEnvelope;
    };
  };
  "get /v1/admin/reservations": {
    responses: {
      200: AdminReservationListResponse;
      401: ErrorEnvelope;
    };
  };
  "get /v1/admin/reservations/{id}": {
    responses: {
      200: AdminReservationDetail;
      401: ErrorEnvelope;
      404: ErrorEnvelope;
    };
  };
  "post /v1/admin/reservations/{id}/cancel": {
    body: CancelRequest;
    responses: {
      200: Reservation;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/admin/reservations/{id}/confirm": {
    body: ConfirmRequest;
    responses: {
      200: Reservation;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "post /v1/admin/reservations/{id}/reconcile": {
    responses: {
      202: PaymentRefreshResponse;
    };
  };
  "get /v1/admin/blocks": {
    responses: {
      200: BlockListResponse;
    };
  };
  "post /v1/admin/blocks": {
    body: BlockRequest;
    responses: {
      201: Block;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "delete /v1/admin/blocks/{id}": {
    responses: {
      404: ErrorEnvelope;
    };
  };
  "get /v1/admin/payment-reviews": {
    responses: {
      200: PaymentReviewListResponse;
    };
  };
  "post /v1/admin/payments/{paymentId}/refunds": {
    body: RefundRequest;
    responses: {
      201: Refund;
      409: ErrorEnvelope;
    };
  };
  "get /v1/admin/email-failures": {
    responses: {
      200: EmailFailureListResponse;
    };
  };
  "post /v1/admin/notifications/{notificationId}/retry": {
    responses: {
      202: RetryNotificationResponse;
      404: ErrorEnvelope;
    };
  };
  "get /v1/admin/table-orders": {
    responses: {
      200: AdminTableOrderListResponse;
      401: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "get /v1/admin/table-orders/{id}": {
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      404: ErrorEnvelope;
    };
  };
  "post /v1/admin/table-orders/{id}/confirm-payment": {
    body: TableOrderVersionRequest;
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/admin/table-orders/{id}/payment-missing": {
    body: TableOrderVersionRequest;
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/admin/table-orders/{id}/status": {
    body: TableOrderStatusRequest;
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
    };
  };
  "post /v1/admin/table-orders/{id}/cancel": {
    body: CancelRequest;
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "post /v1/admin/table-orders/{id}/refund": {
    body: TableOrderRefundRequest;
    responses: {
      200: AdminTableOrder;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "get /v1/admin/tables": {
    responses: {
      200: AdminDiningTableListResponse;
      401: ErrorEnvelope;
    };
  };
  "post /v1/admin/tables": {
    body: CreateTablesRequest;
    responses: {
      201: AdminDiningTableListResponse;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      409: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "patch /v1/admin/tables/{id}": {
    body: UpdateTableRequest;
    responses: {
      200: AdminDiningTable;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
      422: ErrorEnvelope;
    };
  };
  "post /v1/admin/tables/{id}/rotate-token": {
    responses: {
      200: AdminDiningTable;
      401: ErrorEnvelope;
      403: ErrorEnvelope;
      404: ErrorEnvelope;
    };
  };
}

export type ApiOperation = keyof ApiOperations;
