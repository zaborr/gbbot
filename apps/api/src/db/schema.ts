import {
  bigint,
  boolean,
  customType,
  index,
  integer,
  jsonb,
  primaryKey,
  pgEnum,
  serial,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import type {
  LabTest,
  AdminCreateOrderRequest,
  LabProgress,
  Blacklist,
  TestingFeeMode,
  BotGroupStatus,
  BotSwitchNotices,
  Lang,
  BotStatus,
  BotSwitchReason,
  CreatorAccountStatus,
  OrderChangeLogEntry,
  OrderChangeRequest,
  OrderStatus,
  PaymentLogEntry,
  PriceTier,
  ProductOption,
  ShippingZone,
  PaymentCheck,
  PaymentSetup,
  VipClub,
  CheckoutFields,
  TestingTier,
  TestingDraw,
  TestingInvite,
  TestingExtraState,
  WebRole,
} from '@tma-shop/shared';


export const orderStatusEnum = pgEnum('order_status', [
  'pending',
  'awaiting_payment',
  'paid',
  'cancelled',
  'shipped',
  'fulfilled',
]);

export const shops = pgTable('shops', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** URL-friendly unique name. */
  slug: text('slug').notNull().unique('shops_slug_unique'),
  /** Spanish (the main text). */
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  /** English version, for apps not in Spanish (null = same as Spanish). */
  nameEn: text('name_en'),
  descriptionEn: text('description_en'),
  imageUrl: text('image_url'),
  /** Hidden shops are only visible to their admins and platform super-admins. */
  isVisible: boolean('is_visible').notNull().default(true),
  /** Visible shops only show to VIP club members (and admins). */
  vipOnly: boolean('vip_only').notNull().default(false),
  /** With `vipOnly`: the guests see it too (at normal prices). */
  allowGuests: boolean('allow_guests').notNull().default(false),
  /** Customers see "Organised by" with the team's names. */
  showOrganizers: boolean('show_organizers').notNull().default(true),
  /** Closed: no new orders; existing ones can still be looked at and managed. */
  closedAt: timestamp('closed_at', { withTimezone: true }),
  /** Scheduled closing: from this moment the GB is closed. */
  closesAt: timestamp('closes_at', { withTimezone: true }),
  /** Hours before a scheduled closing when customers get the big notice. */
  closingWarnHours: integer('closing_warn_hours').notNull().default(24),
  /** Minimum (products, minor units) for the GB to go ahead; null = none. */
  goalAmount: integer('goal_amount'),
  /** Customers see the amounts of the goal, or only percentages. */
  goalShowAmount: boolean('goal_show_amount').notNull().default(true),
  /** Highest milestone (50, 80, 100) already announced to the buyers. */
  goalNotified: integer('goal_notified').notNull().default(0),
  /** The shop's own VIP club. */
  vipClub: jsonb('vip_club').$type<VipClub>().notNull().default({ groups: [], userIds: [], usernames: [] }),
  /** Whether members of the platform's VIP club count as VIPs here too. */
  useGlobalVipClub: boolean('use_global_vip_club').notNull().default(true),
  /** Guests: may see the GB when it is "VIP and guests only", without VIP prices. */
  guestList: jsonb('guest_list').$type<VipClub>().notNull().default({ groups: [], userIds: [], usernames: [] }),
  /** Whether the platform's guests count as guests here too. */
  useGlobalGuests: boolean('use_global_guests').notNull().default(true),
  /** People who must not see this GB (ids, and @usernames not seen yet). */
  blacklist: jsonb('blacklist').$type<Blacklist>().notNull().default({ userIds: [], usernames: [] }),
  sortOrder: integer('sort_order').notNull().default(0),
  /** Telegram ids of this GB's managers ("gestores"): they run it day to day. */
  adminIds: jsonb('admin_ids').$type<number[]>().notNull().default([]),
  /** Managers added by @username who have not opened the app yet (lowercase, no "@"). */
  adminUsernames: jsonb('admin_usernames').$type<string[]>().notNull().default([]),
  /**
   * Its administrators: also its team, payments, visibility, copies and
   * deleting it (none = only the platform super-admins).
   */
  ownerIds: jsonb('owner_ids').$type<number[]>().notNull().default([]),
  /** Administrators added by @username who have not opened the app yet. */
  ownerUsernames: jsonb('owner_usernames').$type<string[]>().notNull().default([]),
  /** Receiving addresses and accepted networks/tokens (null = none yet). */
  paymentSetup: jsonb('payment_setup').$type<PaymentSetup>(),
  currency: text('currency').notNull().default('USDC'),
  /** Fixed fee added once to every order (minor units of the order's token). */
  orderFee: integer('order_fee').notNull().default(0),
  /** Paying up to this much too much counts as paying the price (minor units, 0 = off). */
  overpayMargin: integer('overpay_margin').notNull().default(0),
  orderFeeLabel: text('order_fee_label').notNull().default('Service fee'),
  /** The GB's VIPs do not pay the per-order fee. */
  vipNoFee: boolean('vip_no_fee').notNull().default(false),
  /** The fee VIPs pay instead (0 = none); null = the same as everyone. Kept in step with vipNoFee. */
  vipOrderFee: integer('vip_order_fee'),
  /** The GB's VIPs do not pay shipping. */
  vipNoShipping: boolean('vip_no_shipping').notNull().default(false),
  /** Text customers must accept before entering the GB (null = none). */
  disclaimer: text('disclaimer'),
  /** Goes up when customers must accept the text again. */
  disclaimerVersion: integer('disclaimer_version').notNull().default(0),
  /** Unpaid orders are cancelled after this many hours without activity (0 = never). */
  autoCancelHours: integer('auto_cancel_hours').notNull().default(48),
  /** Shipping zones with a flat cost per order. */
  shippingZones: jsonb('shipping_zones').$type<ShippingZone[]>().notNull().default([]),
  /** Collective lab testing of products is turned on (administrators). */
  testingEnabled: boolean('testing_enabled').notNull().default(false),
  /** What checkout asks for (see CheckoutFields). */
  checkoutFields: jsonb('checkout_fields')
    .$type<CheckoutFields>()
    .notNull()
    .default({ contact: 'required', name: 'off', email: 'off', phone: 'off', notes: 'off' }),
  /** RSA-OAEP public key (base64 SPKI) used to encrypt delivery addresses. */
  addressPublicKey: text('address_public_key'),
  addressKeyFingerprint: text('address_key_fingerprint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [unique('categories_shop_slug_unique').on(table.shopId, table.slug)],
);

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    slug: text('slug').notNull(),
    /** Spanish (the main text). */
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    /** English version, shown to everyone whose app is not in Spanish (null = same as Spanish). */
    titleEn: text('title_en'),
    descriptionEn: text('description_en'),
    /** Price in cents of the token (1290 = 12.90 USDC). */
    price: integer('price').notNull(),
    /** Fixed price for the GB's VIPs (no tiers); NULL = none. */
    vipPrice: integer('vip_price'),
    currency: text('currency').notNull(),
    imageUrl: text('image_url'),
    /** NULL means the product is not stock-tracked. Unused when it has variants. */
    stock: integer('stock'),
    isActive: boolean('is_active').notNull().default(true),
    /** Only the GB's VIPs see it and can buy it; for everyone else it does not exist. */
    vipOnly: boolean('vip_only').notNull().default(false),
    /**
     * `donation`: made with a testing (at 1 a unit) for what its buyers give;
     * hidden everywhere products are listed, it only shows as order lines.
     */
    kind: text('kind').$type<'sale' | 'donation' | 'extra'>().notNull().default('sale'),
    /** Minimum units per order, all variants together (1 = none). */
    minQuantity: integer('min_quantity').notNull().default(1),
    /** What one unit counts for free shipping, in hundredths (100 = 1). */
    shipUnits: integer('ship_units').notNull().default(100),
    /** Option groups (Color, Size…); empty for a product without variants. */
    options: jsonb('options').$type<ProductOption[]>().notNull().default([]),
    /** Quantity breaks on the product's price, sorted by `minQty`. */
    priceTiers: jsonb('price_tiers').$type<PriceTier[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('products_shop_slug_unique').on(table.shopId, table.slug)],
);

/** One combination of a product's option values, with optional own price and stock. */
export const productVariants = pgTable('product_variants', {
  id: uuid('id').primaryKey().defaultRandom(),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'cascade' }),
  /** One value per option, in the product's option order. */
  optionValues: jsonb('option_values').$type<string[]>().notNull(),
  /** Own price; NULL = the product's price. */
  price: integer('price'),
  /** Own VIP price; NULL = the product's VIP price. */
  vipPrice: integer('vip_price'),
  /** NULL = not stock-tracked. */
  stock: integer('stock'),
  /** NULL = counts for shipping as its product. */
  shipUnits: integer('ship_units'),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
});

export const users = pgTable('users', {
  telegramId: bigint('telegram_id', { mode: 'number' }).primaryKey(),
  firstName: text('first_name').notNull(),
  username: text('username'),
  languageCode: text('language_code'),
  /** Language chosen in the app ('en' | 'es' | 'it' | 'pt'); null = follow Telegram. */
  preferredLang: text('preferred_lang'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** Last time they opened the Mini App; inactive users are deleted (retention). */
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  /** Closed the "how it works" sheet (kept here so it shows once on every device). */
  howToSeen: boolean('how_to_seen').notNull().default(false),
  /**
   * Their security phrase (encrypted): the official bot shows it in the app
   * and when paying, so a fake bot is told apart. Needed before ordering.
   */
  securityPhrase: text('security_phrase'),
});

export const carts = pgTable(
  'carts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('carts_shop_user_unique').on(table.shopId, table.userId)],
);

export const cartItems = pgTable(
  'cart_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    unique('cart_items_cart_product_variant_unique')
      .on(table.cartId, table.productId, table.variantId)
      .nullsNotDistinct(),
  ],
);

export const orders = pgTable('orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  shopId: uuid('shop_id')
    .notNull()
    .references(() => shops.id, { onDelete: 'cascade' }),
  /** Customer; null once the order is anonymized (data retention). */
  userId: bigint('user_id', { mode: 'number' }).references(() => users.telegramId, {
    onDelete: 'set null',
  }),
  status: orderStatusEnum('status').notNull().default('pending'),
  /** Placed by a VIP: VIP prices apply to it, also when it is changed later. */
  isVip: boolean('is_vip').notNull().default(false),
  /** Only to take part in a testing from outside: no products, nothing to send. */
  external: boolean('external').notNull().default(false),
  /** The testing an order from outside is for. */
  externalTestingId: uuid('external_testing_id'),
  /** Total including `fee`. */
  total: integer('total').notNull(),
  /** Per-order fee charged once, frozen at creation. */
  fee: integer('fee').notNull().default(0),
  /** Shipping charged once, frozen at creation (0 = free or not shipped). */
  shipping: integer('shipping').notNull().default(0),
  /** Contributions to product testings (part of `total`; see testing_entries). */
  testing: integer('testing').notNull().default(0),
  /** Drawn to donate one vial of each of these (product · variant): taken from the package. */
  donatedVials: jsonb('donated_vials').$type<string[]>().notNull().default([]),
  /**
   * Shipped (or delivered) and waiting only for a donation to be paid: where
   * it goes back once paid (or once the donation comes off).
   */
  resumeStatus: text('resume_status').$type<OrderStatus>(),
  shippingZoneName: text('shipping_zone_name'),
  /** Address encrypted on the customer's device; the server cannot read it. */
  encryptedAddress: text('encrypted_address'),
  addressKeyFingerprint: text('address_key_fingerprint'),
  /** Details the customer added later, each encrypted on their device (they only fill gaps). */
  addressExtras: jsonb('address_extras').$type<Array<{ encrypted: string; at: string }>>().notNull().default([]),
  currency: text('currency').notNull(),
  /** Crypto payment method label chosen by the customer, e.g. "USDC · Base". */
  paymentNetwork: text('payment_network'),
  /** Crypto transaction hash submitted by the customer for manual review. */
  paymentTxHash: text('payment_tx_hash'),
  /** Payment method id of that transaction, e.g. `usdc-base`. */
  paymentMethodId: text('payment_method_id'),
  /** Result of the automatic on-chain check of that transaction. */
  paymentCheck: jsonb('payment_check').$type<PaymentCheck>(),
  /** The transaction under review pays in the other token: which one and at what rate (×10 000). */
  paymentExchange: jsonb('payment_exchange').$type<{ token: string; rate: number }>(),
  /** Customer's Telegram username (without @) given at checkout. */
  contactUsername: text('contact_username'),
  /** A customer with no Telegram: their name (orders the staff make for them). */
  offlineName: text('offline_name'),
  /** Who brought the order (an intermediary), noted by the staff. */
  via: text('via'),
  /** Shipment tracking number or link, set when the order is shipped. */
  trackingNumber: text('tracking_number'),
  /** Who carries it (Correos, GLS…), set when the order is shipped. */
  carrier: text('carrier'),
  /** Last message from the shop to the customer about this order. */
  statusNote: text('status_note'),
  /**
   * Shipping label asked of the customer (for zones without a shipping
   * method): when, with what note, the bot's message (a reply to it brings the
   * file) and when it arrived. The file is in order_labels.
   */
  label: jsonb('label').$type<OrderLabelState | null>(),
  /** Confirmed money received, net of refunds (minor units of `currency`). */
  amountPaid: integer('amount_paid').notNull().default(0),
  /** Amount covered by the transaction currently awaiting verification. */
  amountSubmitted: integer('amount_submitted').notNull().default(0),
  /** Whether tracked stock was already decremented for this order's items. */
  stockApplied: boolean('stock_applied').notNull().default(false),
  /** Customer's pending modification, awaiting admin approval. */
  changeRequest: jsonb('change_request').$type<OrderChangeRequest>(),
  /** What happened to the customer's changes (asked, withdrawn, rejected, approved…), oldest first. */
  changeLog: jsonb('change_log').$type<OrderChangeLogEntry[]>().notNull().default([]),
  /** Confirmed payments and refunds, oldest first. */
  paymentLog: jsonb('payment_log').$type<PaymentLogEntry[]>().notNull().default([]),
  /** When it was delivered or cancelled; retention counts from here. */
  closedAt: timestamp('closed_at', { withTimezone: true }),
  /** When the address and the link to the customer were removed (retention). */
  anonymizedAt: timestamp('anonymized_at', { withTimezone: true }),
  /** When the bot reminded the customer to pay (sent once per order). */
  paymentReminderAt: timestamp('payment_reminder_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Platform-wide settings (a single row, id = 1). */
export const platformSettings = pgTable('platform_settings', {
  id: integer('id').primaryKey().default(1),
  /** Days after an order is closed before its address and customer link go. */
  addressRetentionDays: integer('address_retention_days').notNull().default(30),
  /** Days an untouched cart is kept. */
  cartRetentionDays: integer('cart_retention_days').notNull().default(30),
  /** Days without opening the app before a user with no orders is deleted. */
  inactiveUserDays: integer('inactive_user_days').notNull().default(30),
  lastRetentionRunAt: timestamp('last_retention_run_at', { withTimezone: true }),
  /** The platform-wide VIP club (shops can count its members as their VIPs). */
  vipClub: jsonb('vip_club').$type<VipClub>().notNull().default({ groups: [], userIds: [], usernames: [] }),
  /** The platform-wide guests (shops can count them as their guests). */
  guestList: jsonb('guest_list').$type<VipClub>().notNull().default({ groups: [], userIds: [], usernames: [] }),
  /** Organisers: may create GBs and run the ones they own. */
  organizerIds: jsonb('organizer_ids').$type<number[]>().notNull().default([]),
  /** Organisers added by @username not seen yet (lowercase, no "@"). */
  organizerUsernames: jsonb('organizer_usernames').$type<string[]>().notNull().default([]),
  /**
   * Supervisors: administrators of every GB (as a GB's administrators, not its
   * owners), with nothing of the platform's.
   */
  supervisorIds: jsonb('supervisor_ids').$type<number[]>().notNull().default([]),
  /** Supervisors added by @username not seen yet (lowercase, no "@"). */
  supervisorUsernames: jsonb('supervisor_usernames').$type<string[]>().notNull().default([]),
  /** Shown on the web's entrance (e.g. "the bot is down: use the web"); null: none. */
  webBanner: text('web_banner'),
  /** People who must not see any GB. */
  blacklist: jsonb('blacklist').$type<Blacklist>().notNull().default({ userIds: [], usernames: [] }),
  /**
   * Private mode: only members see anything (whoever bought, is on a list, has
   * a web account, is staff); everyone else gets the entrance with the game.
   */
  privateMode: boolean('private_mode').notNull().default(false),
  /**
   * Members by list (private mode): in its groups (the bot checks), or by id or
   * @username. Not VIP nor guest: only lets them in.
   */
  memberClub: jsonb('member_club').$type<VipClub>().notNull().default({ groups: [], userIds: [], usernames: [] }),
  /**
   * From then on, members coming through Telegram must have made their web
   * account (username and password) to see the GBs. Null: no such rule.
   */
  accountDeadline: timestamp('account_deadline', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const orderItems = pgTable('order_items', {
  id: uuid('id').primaryKey().defaultRandom(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => products.id, { onDelete: 'restrict' }),
  /** Snapshot of the product title (Spanish) and its English version. */
  title: text('title').notNull(),
  titleEn: text('title_en'),
  variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
  /** Snapshot of the variant's label at order time, e.g. "Red / M". */
  variantLabel: text('variant_label'),
  unitPrice: integer('unit_price').notNull(),
  quantity: integer('quantity').notNull(),
  subtotal: integer('subtotal').notNull(),
  /** A donation to a testing: its units not paid yet (they come off if not paid in time). */
  donationUnpaid: integer('donation_unpaid').notNull().default(0),
  /** A testing's line (what was given, a share of its extra round), not a product bought. */
  testing: boolean('testing').notNull().default(false),
});

/**
 * Collective lab testing of one product, or of one of its variants: buyers add
 * a contribution to their order and each tier (lab test) is ordered once the
 * money raised covers it. See packages/shared/src/testing.ts.
 */
export const testings = pgTable(
  'testings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /** The variant tested (products with variants); its buyers take part. */
    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'restrict' }),
    /** The product's token when it was created: contributions are paid in it. */
    currency: text('currency').notNull(),
    lab: text('lab').notNull(),
    /** The testing fee, paid once per buyer (minor units). */
    contribution: integer('contribution').notNull(),
    /** Who pays the fee: everyone, whoever chooses to, or everyone but VIPs. */
    feeMode: text('fee_mode').$type<TestingFeeMode>().notNull().default('mandatory'),
    /** Hidden: what the organiser puts in the pot for each unit sold (minor units). */
    perUnit: integer('per_unit').notNull().default(0),
    /** Its donation product (order lines of what buyers give, 1 a unit). */
    donationProductId: uuid('donation_product_id').references(() => products.id, { onDelete: 'set null' }),
    /** How long buyers can give once the GB closes, and until when (set at closing). */
    donationHours: integer('donation_hours').notNull().default(48),
    /** Vials in each unit sold (a kit of 10): a donor gives one, and gets its share of the price back. */
    vialsPerUnit: integer('vials_per_unit').notNull().default(10),
    donationsUntil: timestamp('donations_until', { withTimezone: true }),
    /** The time to give is over: what was not paid was taken off the orders. */
    donationsDone: boolean('donations_done').notNull().default(false),
    /** The reminder a day before the time to give ends was sent. */
    donationsReminded: boolean('donations_reminded').notNull().default(false),
    /**
     * Made once the GB was closed: no fee at buying; those who bought join
     * with their part (the fee) until its time to give ends.
     */
    posterior: boolean('posterior').notNull().default(false),
    /** People who bought elsewhere (or nothing) can join with an order of only the fee. */
    allowExternal: boolean('allow_external').notNull().default(false),
    /**
     * The extra round: once the time to give ends, those in it sign up (with a
     * cap) to cover the tests still missing, at equal shares. Its money only
     * pays those tests; what is not used goes back.
     */
    extraEnabled: boolean('extra_enabled').notNull().default(false),
    /** Lowest cap to sign up (0: the fee). */
    extraMin: integer('extra_min').notNull().default(0),
    /** Hours to sign up, and to pay one's share. */
    extraSignupHours: integer('extra_signup_hours').notNull().default(24),
    extraPayHours: integer('extra_pay_hours').notNull().default(48),
    /** The payment round: each with their cap, or among everyone in the testing. */
    extraMode: text('extra_mode').$type<'cap' | 'all'>().notNull().default('cap'),
    extra: jsonb('extra').$type<TestingExtraState>(),
    /** Its hidden product: the order line of each share. */
    extraProductId: uuid('extra_product_id').references(() => products.id, { onDelete: 'set null' }),
    /** The report of the tests done in the extra round (sent to those who paid it). */
    extraReport: jsonb('extra_report').$type<{ fileId: string; kind: 'document' | 'photo'; sentAt: string }>(),
    /** Leftovers below this per person are not sent back. */
    refundThreshold: integer('refund_threshold').notNull().default(200),
    tiers: jsonb('tiers').$type<TestingTier[]>().notNull(),
    status: text('status').notNull().default('open'),
    /** How many tiers the participants were told are covered. */
    notifiedTiers: integer('notified_tiers').notNull().default(0),
    /** The draw of donors (block, candidates, result). */
    draw: jsonb('draw').$type<TestingDraw>(),
    /** Put in by hand before they opened the bot: they join when they do. */
    invites: jsonb('invites').$type<TestingInvite[]>().notNull().default([]),
    /** No longer used (money of the first testing model). */
    settlement: jsonb('settlement'),
    /** The lab report (a file in Telegram) and when it was sent to the participants. */
    report: jsonb('report').$type<{ fileId: string; kind: 'document' | 'photo'; sentAt: string }>(),
    /** The bot asked an organiser for the report: their reply carries it. */
    reportRequest: jsonb('report_request').$type<{ chatId: number; messageId: number; kind?: 'base' | 'extra' }>(),
    /** After the draw: when the vials went to the lab, when it got them, and when results are expected. */
    labProgress: jsonb('lab_progress').$type<LabProgress>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('testings_shop_idx').on(table.shopId),
  ],
);

/** Someone's contribution to a testing, on one of their orders (one per person). */
export const testingEntries = pgTable(
  'testing_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testingId: uuid('testing_id')
      .notNull()
      .references(() => testings.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    /** Null once the order is anonymized (data retention). */
    userId: bigint('user_id', { mode: 'number' }).references(() => users.telegramId, {
      onDelete: 'set null',
    }),
    /** What it adds to the order (minor units of the testing's currency): the fee and `extra`. */
    amount: integer('amount').notNull(),
    /** Paid on top of the fee, to help. */
    extra: integer('extra').notNull().default(0),
    /** Offers to donate a vial. */
    volunteer: boolean('volunteer').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('testing_entries_testing_order_unique').on(table.testingId, table.orderId),
    index('testing_entries_order_idx').on(table.orderId),
  ],
);

/** Someone signed up to the extra round of a testing, on one of their orders. */
/**
 * The labs a GB works with, and their tests with prices: a testing's tiers
 * are picked from here instead of typed every time.
 */
export const labs = pgTable(
  'labs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    currency: text('currency').notNull(),
    tests: jsonb('tests').$type<LabTest[]>().notNull().default([]),
    notes: text('notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('labs_shop_idx').on(table.shopId)],
);

/** Bytes kept in the database (a lab report's file). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

/**
 * Every lab report sent (base or extra round), kept for good: a copy of the
 * file (so it does not depend on Telegram or on the bot in use), who sent it
 * and to how many. Re-sending one (a correction) adds a row; the newest is
 * the one shown first.
 */
export const testingReports = pgTable(
  'testing_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testingId: uuid('testing_id')
      .notNull()
      .references(() => testings.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'base' | 'extra'>().notNull(),
    fileKind: text('file_kind').$type<'document' | 'photo'>().notNull(),
    /** Telegram's id of the file, for the bot that received it. */
    fileId: text('file_id').notNull(),
    fileName: text('file_name'),
    mime: text('mime'),
    /** The file itself (null when it could not be downloaded). */
    data: bytea('data'),
    size: integer('size'),
    uploadedBy: bigint('uploaded_by', { mode: 'number' }),
    delivered: integer('delivered').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('testing_reports_shop_idx').on(table.shopId), index('testing_reports_testing_idx').on(table.testingId)],
);

export const testingExtraMembers = pgTable(
  'testing_extra_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testingId: uuid('testing_id')
      .notNull()
      .references(() => testings.id, { onDelete: 'cascade' }),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    userId: bigint('user_id', { mode: 'number' }).references(() => users.telegramId, { onDelete: 'set null' }),
    /** The most they would pay (minor units). */
    cap: integer('cap').notNull(),
    /** What they were asked to pay once shared out. */
    share: integer('share').notNull().default(0),
    /** signed → in (asked to pay) or out (cap below the share) → paid or failed. */
    /** signed → in or out → paid or failed; second round: paid → stay or left → topup → paid (or left). */
    state: text('state')
      .$type<'signed' | 'in' | 'out' | 'paid' | 'failed' | 'stay' | 'left' | 'topup'>()
      .notNull()
      .default('signed'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique('testing_extra_members_testing_order_unique').on(table.testingId, table.orderId)],
);

/** Testings ticked in a cart: they become entries when the order is placed. */
export const cartTestings = pgTable(
  'cart_testings',
  {
    cartId: uuid('cart_id')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade' }),
    testingId: uuid('testing_id')
      .notNull()
      .references(() => testings.id, { onDelete: 'cascade' }),
    volunteer: boolean('volunteer').notNull().default(false),
    /** Paid on top of the fee, to help. */
    extra: integer('extra').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.cartId, table.testingId] })],
);

// --- relations (used by Drizzle's relational query API) ---

/**
 * A file someone sent to the bot (a products CSV or a GB backup), kept for a
 * day so the Mini App can open it for import. Deleted once used.
 */
export const botUploads = pgTable(
  'bot_uploads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' }).notNull(),
    /** `csv` (products) or `backup` (a GB as JSON). */
    kind: text('kind').$type<'csv' | 'backup'>().notNull(),
    fileName: text('file_name').notNull(),
    content: text('content').notNull(),
    /** For a CSV: the GB it is for, once chosen. */
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'cascade' }),
    /** For a CSV and someone running several GBs: the GBs offered as buttons. */
    shopChoices: jsonb('shop_choices').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('bot_uploads_expires_idx').on(table.expiresAt)],
);

/** A message an admin sent to a GB's buyers through the bot, and how it went. */
export const broadcasts = pgTable(
  'broadcasts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    senderId: bigint('sender_id', { mode: 'number' }).notNull(),
    /** Who it went to: `orders`, `paid`, `unpaid`, `cart`, `testing` or `donors`. */
    audience: text('audience').notNull(),
    /** For `testing` and `donors`: which testing. */
    testingId: uuid('testing_id'),
    text: text('text').notNull(),
    recipients: integer('recipients').notNull().default(0),
    sent: integer('sent').notNull().default(0),
    failed: integer('failed').notNull().default(0),
    /** Who it could not reach (Telegram ids), so the organisers can write to them. */
    failedIds: jsonb('failed_ids').$type<number[]>().notNull().default([]),
    status: text('status').$type<'sending' | 'done'>().notNull().default('sending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [index('broadcasts_shop_idx').on(table.shopId, table.createdAt)],
);

/** Who accepted a GB's disclaimer, and which version. Goes with the user. */
export const disclaimerAcceptances = pgTable(
  'disclaimer_acceptances',
  {
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.shopId, table.userId] })],
);

/** Messages the bot deletes from a chat later (e.g. shipping lists with addresses). */
export const expiringBotMessages = pgTable(
  'expiring_bot_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chatId: bigint('chat_id', { mode: 'number' }).notNull(),
    messageId: integer('message_id').notNull(),
    deleteAt: timestamp('delete_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('expiring_bot_messages_delete_idx').on(table.deleteAt)],
);

export const shopsRelations = relations(shops, ({ many }) => ({
  categories: many(categories),
  products: many(products),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  shop: one(shops, { fields: [categories.shopId], references: [shops.id] }),
  products: many(products),
}));

export const productsRelations = relations(products, ({ one }) => ({
  shop: one(shops, { fields: [products.shopId], references: [shops.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
}));

export const cartsRelations = relations(carts, ({ one, many }) => ({
  user: one(users, { fields: [carts.userId], references: [users.telegramId] }),
  items: many(cartItems),
}));

export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
  product: one(products, { fields: [cartItems.productId], references: [products.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.telegramId] }),
  items: many(orderItems),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  product: one(products, { fields: [orderItems.productId], references: [products.id] }),
}));

/**
 * Platform super-admins who sign in on the web (username, password and an
 * authenticator code) instead of through Telegram. In sessions they appear
 * with a negative id (-id) so they never collide with Telegram users.
 */
export const webAdmins = pgTable('web_admins', {
  id: serial('id').primaryKey(),
  /** Lowercase. */
  username: text('username').notNull().unique(),
  /**
   * `platform`: everything; `platform_limited`: everything but managing web
   * accounts; `linked`: what its Telegram account may do in the bot.
   */
  role: text('role').$type<WebRole>().notNull().default('platform'),
  /** `linked` accounts: the Telegram user they act as (one web account each). */
  telegramId: bigint('telegram_id', { mode: 'number' })
    .unique()
    .references(() => users.telegramId, { onDelete: 'cascade' }),
  /** scrypt: "salt:hash", both base64. */
  passwordHash: text('password_hash').notNull(),
  /**
   * Base32 secret of the authenticator app (TOTP). None: a customer's account
   * (username and password), which only buys.
   */
  totpSecret: text('totp_secret'),
  /** Last 30-second step whose code was used: a code works only once. */
  totpLastStep: bigint('totp_last_step', { mode: 'number' }).notNull().default(0),
  /** Goes up on a reset, so sessions opened before stop working. */
  sessionVersion: integer('session_version').notNull().default(1),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  /** Last notice of the inbox this admin has seen. */
  noticesSeenId: integer('notices_seen_id').notNull().default(0),
  /**
   * How the Telegram account was tied: `confirmed` (Telegram proved it: the
   * Mini App or the login bot) or `staff` (an ID a staff member gave, with no
   * proof yet; `linkedBy` says who).
   */
  linkState: text('link_state').$type<'confirmed' | 'staff'>().notNull().default('confirmed'),
  linkedBy: bigint('linked_by', { mode: 'number' }),
  /** The invitation the account was opened with. */
  inviteId: uuid('invite_id').references((): AnyPgColumn => invites.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Inbox of the web administrators: what the bot tells the platform admins in
 * Telegram (new or deleted GBs, wallet changes, orders of GBs without a team),
 * in every app language.
 */
export const webNotices = pgTable(
  'web_notices',
  {
    id: serial('id').primaryKey(),
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    texts: jsonb('texts').$type<Record<string, string>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('web_notices_created_at_idx').on(table.createdAt)],
);

/**
 * The Telegram bots the platform answers as: the active one, spares ready to
 * take over and the ones Telegram closed. The token is stored encrypted.
 */
export const bots = pgTable(
  'bots',
  {
    /** Telegram's id for the bot (the number before ":" in its token). */
    id: bigint('id', { mode: 'number' }).primaryKey(),
    username: text('username'),
    token: text('token').notNull(),
    status: text('status').$type<BotStatus>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    activatedAt: timestamp('activated_at', { withTimezone: true }),
    downAt: timestamp('down_at', { withTimezone: true }),
    downReason: text('down_reason'),
    /** The creator account that made it (null: created by hand). */
    accountId: integer('account_id').references(() => creatorAccounts.id, { onDelete: 'set null' }),
    /** When the name, descriptions and photo were last put on it. */
    appearanceAt: timestamp('appearance_at', { withTimezone: true }),
  },
  (table) => [index('bots_status_idx').on(table.status)],
);


/** Each time another bot took over: when, which ones, why and who did it. */
export const botSwitches = pgTable(
  'bot_switches',
  {
    id: serial('id').primaryKey(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
    fromBotId: bigint('from_bot_id', { mode: 'number' }),
    toBotId: bigint('to_bot_id', { mode: 'number' }).notNull(),
    reason: text('reason').$type<BotSwitchReason>().notNull(),
    /** Who did it from the panel (null: done by the server). */
    byUser: bigint('by_user', { mode: 'number' }),
    /** What the notices of this switch did (admins, channel, groups). */
    notices: jsonb('notices').$type<BotSwitchNotices>(),
  },
  (table) => [index('bot_switches_at_idx').on(table.at)],
);

/**
 * Telegram user accounts the server acts as (through the creator service) to
 * create bots and post the notices. api_hash and session are encrypted.
 */
export const creatorAccounts = pgTable('creator_accounts', {
  id: serial('id').primaryKey(),
  phone: text('phone').notNull(),
  apiId: integer('api_id').notNull(),
  apiHash: text('api_hash').notNull(),
  session: text('session'),
  status: text('status').$type<CreatorAccountStatus>().notNull(),
  telegramId: bigint('telegram_id', { mode: 'number' }),
  username: text('username'),
  firstName: text('first_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  lastError: text('last_error'),
});

/** How the bots look (name, descriptions, photo) and how many spares to keep. One row. */
export const botSettings = pgTable('bot_settings', {
  id: integer('id').primaryKey().default(1),
  usernamePrefix: text('username_prefix').notNull().default('gb'),
  name: text('name').notNull().default(''),
  descriptions: jsonb('descriptions').$type<Partial<Record<Lang, string>>>().notNull().default({}),
  shortDescriptions: jsonb('short_descriptions').$type<Partial<Record<Lang, string>>>().notNull().default({}),
  /** Profile photo, base64 JPEG/PNG. */
  photo: text('photo'),
  reserveCount: integer('reserve_count').notNull().default(2),
  reserveEveryDays: integer('reserve_every_days').notNull().default(3),
  /** How often to ask Telegram whether the active bot still works. */
  watchMinutes: integer('watch_minutes').notNull().default(5),
  /** How often a creator account looks at the bot as users see it (restricted, scam…). */
  userCheckMinutes: integer('user_check_minutes').notNull().default(30),
  /** Whether a spare takes over by itself when the bot goes down. */
  autoSwitch: boolean('auto_switch').notNull().default(true),
  /** The notices channel (@name or id) where the new bot is announced. */
  noticesChannel: text('notices_channel'),
  /** What is posted there ({bot} = the new @); empty: the default text. */
  noticeText: text('notice_text').notNull().default(''),
  /** Whether the creator account writes privately to the platform administrators. */
  dmAdmins: boolean('dm_admins').notNull().default(true),
  /** Whether the active bot could be put in each guests/VIP group, by chat id. */
  /** Fingerprint of the BOT_TOKEN last seen in .env: a different one means it was changed by hand. */
  envTokenHash: text('env_token_hash'),
  groupStatus: jsonb('group_status').$type<Record<string, BotGroupStatus>>().notNull().default({}),
  lastError: text('last_error'),
  lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Images uploaded from the app (a GB's picture), kept here so they go with the
 * backups and nobody's browser asks another site for them. Served at
 * /api/images/:id; one no longer used is deleted.
 */
export const images = pgTable(
  'images',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    mime: text('mime').notNull(),
    data: bytea('data').notNull(),
    size: integer('size').notNull(),
    uploadedBy: bigint('uploaded_by', { mode: 'number' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('images_shop_idx').on(table.shopId)],
);

export interface OrderLabelState {
  requestedAt: string;
  note: string | null;
  /** The bot's message asking for it: a reply to it is the label. */
  messageId: number | null;
  receivedAt: string | null;
  fileName: string | null;
}

/** The shipping label a customer sent for an order (one per order: a new one replaces it). */
export const orderLabels = pgTable('order_labels', {
  orderId: uuid('order_id')
    .primaryKey()
    .references(() => orders.id, { onDelete: 'cascade' }),
  mime: text('mime').notNull(),
  fileName: text('file_name').notNull(),
  data: bytea('data').notNull(),
  size: integer('size').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** An order the organisers made for someone who has not opened the bot yet: made when they do. */
export const pendingOrders = pgTable(
  'pending_orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    /** Lowercase @username (no "@") or the Telegram ID as text. */
    who: text('who').notNull(),
    request: jsonb('request').$type<AdminCreateOrderRequest>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('pending_orders_who_idx').on(table.who)],
);

/**
 * Keys an organiser gives a customer to use the GB on the web (when the bot is
 * down): only their hash is kept. One customer, one GB; they expire or are
 * taken back.
 */
export const webKeys = pgTable(
  'web_keys',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id, { onDelete: 'cascade' }),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    hash: text('hash').notNull().unique(),
    createdBy: bigint('created_by', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [index('web_keys_user_idx').on(table.userId)],
);

/** What the bot told a customer who has a web key: readable on the web even if the bot is down. */
export const customerNotices = pgTable(
  'customer_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: bigint('user_id', { mode: 'number' })
      .notNull()
      .references(() => users.telegramId, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('customer_notices_user_idx').on(table.userId, table.createdAt)],
);

/**
 * Who was last seen in a VIP/guest group (only "is a member", never more): so
 * VIPs stay VIPs when Telegram cannot be asked (the bot down). Gone after a
 * while, and as soon as Telegram says they left.
 */
export const groupMembers = pgTable(
  'group_members',
  {
    chatId: bigint('chat_id', { mode: 'number' }).notNull(),
    userId: bigint('user_id', { mode: 'number' }).notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.chatId, table.userId] })],
);

/**
 * Invitations to open a web account. `group`: one code for many people, until
 * it expires (who they are comes from Telegram, through the login bot).
 * `personal`: for one Telegram ID a staff member gave, used once.
 * Only the code's hash is kept.
 */
export const invites = pgTable(
  'invites',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    hash: text('hash').notNull().unique(),
    kind: text('kind').$type<'group' | 'personal'>().notNull(),
    telegramId: bigint('telegram_id', { mode: 'number' }),
    /** The GB it was made from (where its VIP applies). */
    shopId: uuid('shop_id').references(() => shops.id, { onDelete: 'set null' }),
    /** Personal only: VIP in that GB or in every GB. */
    vip: text('vip').$type<'none' | 'shop' | 'platform'>().notNull().default('none'),
    createdBy: bigint('created_by', { mode: 'number' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    uses: integer('uses').notNull().default(0),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (table) => [index('invites_shop_idx').on(table.shopId)],
);
