import { Fragment, useCallback, useState } from 'react';
import { DEFAULT_CHECKOUT_FIELDS, awaitsPayment, shippingCost, shipUnitsOf, type DeliveryAddress } from '@tma-shop/shared';
import { useNavigate } from 'react-router-dom';
import { Button, Cell, List, Placeholder, Section } from '@telegram-apps/telegram-ui';
import { Input } from '../components/Field.js';
import { api, ApiClientError } from '../api/client.js';
import { useCart } from '../providers/CartProvider.js';
import { useSession } from '../providers/SessionProvider.js';
import { useMainButton } from '../hooks/useMainButton.js';
import { useSecurityPhrase } from '../lib/securityPhrase.js';
import { SecurityPhraseSetup } from '../components/SecurityPhrase.js';
import { formatPrice } from '../lib/format.js';
import { convertedPrice, otherPayment } from '../lib/exchange.js';
import { lineName } from '../lib/variants.js';
import { useAsync } from '../hooks/useAsync.js';
import { Loader } from '../components/Loader.js';
import { useShop, useShopPath } from '../providers/ShopProvider.js';
import {
  AddressForm,
  DetailsFields,
  addressComplete,
  asksDetails,
  cleanDetails,
  detailsProblem,
  effectiveFields,
  EMPTY_ADDRESS,
  withPhoneCode,
} from '../components/AddressForm.js';
import {
  cryptoAvailable,
  encryptAddress,
  saveOrderDetails,
  loadSavedAddress,
  saveAddress,
} from '../lib/addressCrypto.js';
import { askWriteAccess } from '../lib/writeAccess.js';
import { productTitle } from '../lib/localize.js';
import { t } from '../i18n/index.js';

export function CartPage(): React.JSX.Element {
  const navigate = useNavigate();
  const to = useShopPath();
  const closed = useShop().shop.isClosed;
  const { cart, loading, setQuantity, remove, refresh, joinTesting, leaveTesting } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { user } = useSession();
  // Pre-filled with the customer's Telegram @username when they have one.
  const [contact, setContact] = useState(user?.username ? `@${user.username}` : '');
  const contactName = contact.trim().replace(/^@/, '');
  const shop = useAsync(() => api.getShop(), []);
  // An order already waiting for payment: warn before placing a second one.
  const myOrders = useAsync(() => api.getOrders(), []);
  const unpaid = (myOrders.data ?? []).filter(awaitsPayment);
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [duplicateOk, setDuplicateOk] = useState(false);

  // Shipping: shops with active zones ask for a zone and a delivery address.
  const zones = (shop.data?.shippingZones ?? []).filter((z) => z.isActive);
  const needsShipping = zones.length > 0;
  const [zoneId, setZoneId] = useState<string | null>(null);
  const zone = zones.find((z) => z.id === zoneId) ?? (zones.length === 1 ? zones[0] : undefined);
  // What the GB asks for. Details other than the @ are encrypted, so they need its key.
  const fields = effectiveFields(shop.data?.checkoutFields ?? DEFAULT_CHECKOUT_FIELDS, needsShipping);
  const contactOptional = fields.contact === 'optional';
  const contactValid = /^[A-Za-z0-9_]{5,32}$/.test(contactName) || (contactOptional && contactName === '');
  const askDetails = needsShipping || (asksDetails(fields) && Boolean(shop.data?.addressPublicKey));
  const [address, setAddress] = useState<DeliveryAddress>(() => {
    const saved = loadSavedAddress();
    if (saved) return withPhoneCode({ ...EMPTY_ADDRESS, ...saved });
    const name = user?.firstName ?? '';
    return { ...EMPTY_ADDRESS, name };
  });
  const [remember, setRemember] = useState(true);
  // Testings joined here are part of the total, but not of what the products cost.
  const testingTotal = (cart?.testings ?? []).reduce((sum, x) => sum + x.amount, 0);
  const itemsTotal = cart ? cart.total - cart.fee - testingTotal : 0;
  // Testings this cart could join (it holds what they test), not joined yet.
  const testingList = useAsync(() => api.getTestings(), [cart?.lines.length ?? 0]);
  const offers = (testingList.data ?? []).filter(
    (x) =>
      x.status === 'open' &&
      !x.joined &&
      !x.exempt &&
      x.feeMode === 'optional' &&
      !(cart?.testings ?? []).some((c) => c.testingId === x.id) &&
      (cart?.lines ?? []).some(
        (line) => line.product.id === x.productId && (x.variantId === null || line.variant?.id === x.variantId),
      ),
  );
  const [testingBusy, setTestingBusy] = useState<string | null>(null);
  const onTesting = (id: string, action: () => Promise<void>): void => {
    setTestingBusy(id);
    void action().finally(() => setTestingBusy(null));
  };
  // Products below their minimum (all variants together): checkout waits.
  const shortfalls = (() => {
    const byProduct = new Map<string, { name: string; min: number; quantity: number }>();
    for (const line of cart?.lines ?? []) {
      const entry = byProduct.get(line.product.id) ?? {
        name: productTitle(line.product),
        min: line.product.minQuantity,
        quantity: 0,
      };
      entry.quantity += line.quantity;
      byProduct.set(line.product.id, entry);
    }
    return [...byProduct.values()].filter((p) => p.quantity < p.min);
  })();
  // VIPs may not pay shipping in this GB.
  const vipFreeShipping = (cart?.isVip ?? false) && (shop.data?.vipNoShipping ?? false);
  // What the cart counts for free shipping by units (each product as it says).
  const shipUnits = (cart?.lines ?? []).reduce(
    (sum, line) => sum + line.quantity * shipUnitsOf(line.product, line.variant),
    0,
  );
  const shipping = zone ? shippingCost(zone, itemsTotal, vipFreeShipping, shipUnits) : 0;
  const grandTotal = (cart?.total ?? 0) + shipping;
  // The GB's minimum: how far it would get with this order (when amounts are shown).
  const goal = shop.data?.goal ?? null;
  const goalAfter =
    goal && !goal.reached && goal.target !== null && goal.ordered !== null && cart && cart.lines.length > 0
      ? Math.floor(((goal.ordered + itemsTotal) * 100) / goal.target)
      : null;
  // For information: the total in the other token, if the GB lets you pay with it.
  const other = shop.data && cart ? otherPayment(shop.data, cart.currency) : null;
  // A price, with its value in the other token underneath (for information).
  const money = (amount: number): React.ReactNode =>
    cart && other ? (
      <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
        <span>{formatPrice(amount, cart.currency)}</span>
        <span style={{ fontSize: 12, opacity: 0.6 }}>≈ {convertedPrice(amount, other)}</span>
      </span>
    ) : cart ? (
      formatPrice(amount, cart.currency)
    ) : (
      ''
    );
  const { phrase } = useSecurityPhrase();
  const checkout = useCallback(async (force = false) => {
    // A security phrase first (asked once): how the customer tells our bot from a fake one.
    if (phrase === null) {
      setError(t('phrase.neededToOrder'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!force && !duplicateOk && unpaid.length > 0) {
      setDuplicateWarning(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setDuplicateWarning(false);
    setBusy(true);
    setError(null);
    // What is missing is said at the top of the page, where the message is.
    const missing = (message: string): void => {
      setError(message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    try {
      if (shortfalls.length > 0) {
        missing(t('cart.belowMinimum'));
        return;
      }
      if (!contactValid) {
        missing(t('cart.needUsername'));
        return;
      }
      let details: { shippingZoneId?: string; encryptedAddress: string } | null = null;
      let sentDetails: DeliveryAddress | null = null;
      if (needsShipping) {
        if (!zone) {
          missing(t('cart.needZone'));
          return;
        }
        if (!addressComplete(address)) {
          missing(t('cart.needAddress'));
          return;
        }
      }
      if (askDetails) {
        const config = shop.data;
        const problem = detailsProblem(address, fields);
        if (problem) {
          missing(t(problem));
          return;
        }
        if (!config?.addressPublicKey || !config.addressKeyFingerprint || !cryptoAvailable()) {
          missing(t('cart.noDeliveryYet'));
          return;
        }
        const clean = cleanDetails(address, fields, needsShipping);
        sentDetails = clean;
        details = {
          ...(zone ? { shippingZoneId: zone.id } : {}),
          encryptedAddress: await encryptAddress(
            clean,
            config.addressPublicKey,
            config.addressKeyFingerprint,
          ),
        };
        // Remembered only on this phone, to prefill the next order.
        saveAddress(remember ? { ...address, ...clean } : null);
      }
      const { orderId } = await api.createOrder(contactName || null, details);
      // A copy on this device only, so the customer can see what they sent.
      if (sentDetails) saveOrderDetails(orderId, sentDetails);
      // The server empties the cart when it creates the order.
      void refresh();
      // So the bot can tell the customer how the order goes.
      void askWriteAccess();
      // Show the wallets and collect the transaction hash.
      navigate(to(`/orders/${orderId}`), { replace: true });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : t('cart.checkoutFailed'));
    } finally {
      setBusy(false);
    }
  }, [
    phrase,
    navigate,
    to,
    refresh,
    contactValid,
    contactName,
    needsShipping,
    askDetails,
    fields,
    shop.data,
    zone,
    address,
    remember,
    unpaid.length,
    duplicateOk,
    shortfalls.length,
  ]);

  const hasItems = (cart?.lines.length ?? 0) > 0;
  const onCheckout = useCallback(() => void checkout(), [checkout]);

  useMainButton({
    text: cart
      ? t('cart.checkoutTotal', { total: formatPrice(grandTotal, cart.currency) })
      : t('cart.checkout'),
    visible: hasItems && !closed,
    // Wait for the shop config so checkout never picks the wrong payment flow.
    // Otherwise always pressable: if something is missing, tapping says what.
    enabled: shop.data !== null,
    loading: busy || shop.loading,
    onClick: onCheckout,
  });

  if (loading && !cart) return <Loader />;

  if (closed) {
    return (
      <Placeholder header={t('closed.title')} description={t('closed.hint')}>
        <span style={{ fontSize: 48 }}>🔒</span>
      </Placeholder>
    );
  }

  if (!hasItems) {
    return (
      <Placeholder header={t('cart.empty')} description={t('cart.emptyHint')}>
        <span style={{ fontSize: 48 }}>🛒</span>
      </Placeholder>
    );
  }

  const firstUnpaid = unpaid[0];
  // Where the customer is: what is done, and what the button will ask for next.
  const steps = [
    { label: t('cart.stepReview'), done: hasItems && shortfalls.length === 0 },
    ...(needsShipping
      ? [{ label: t('cart.stepShipping'), done: zone !== undefined && addressComplete(address) }]
      : []),
    {
      label: t('cart.stepContact'),
      done: contactValid && (!askDetails || detailsProblem(address, fields) === null),
    },
  ];

  return (
    <List>
      {phrase === null && <SecurityPhraseSetup required onSaved={() => setError(null)} />}
      {duplicateWarning && firstUnpaid && (
        <Section header={t('cart.duplicateTitle')}>
          <Cell multiline>
            {unpaid.length === 1
              ? t('cart.duplicateOne', {
                  id: firstUnpaid.id.slice(0, 8),
                  amount: formatPrice(firstUnpaid.amountDue, firstUnpaid.currency),
                })
              : t('cart.duplicateMany', { count: unpaid.length })}
          </Cell>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 16px 16px' }}>
            <Button
              stretched
              onClick={() =>
                navigate(to(unpaid.length === 1 ? `/orders/${firstUnpaid.id}` : '/orders'))
              }
            >
              {unpaid.length === 1 ? t('cart.duplicatePay') : t('cart.duplicateSee')}
            </Button>
            <Button
              stretched
              mode="bezeled"
              onClick={() => {
                setDuplicateOk(true);
                void checkout(true);
              }}
            >
              {t('cart.duplicateContinue')}
            </Button>
          </div>
        </Section>
      )}
      {(error ?? shop.error) && (
        <div className="gb-notice gb-notice--error" role="alert">
          <Cell multiline>
            {error ?? shop.error}
          </Cell>
        </div>
      )}
      {shortfalls.length > 0 && (
        <Section header={t('cart.minimumTitle')}>
          {shortfalls.map((s) => (
            <Cell key={s.name} multiline style={{ color: 'var(--tgui--destructive_text_color)' }}>
              {t('cart.minimumLine', { name: s.name, min: s.min, quantity: s.quantity })}
            </Cell>
          ))}
        </Section>
      )}
      <CartSteps steps={steps} />
      <Section header={`1 · ${t('cart.title')}`}>
        {cart?.lines.map((line) => (
          <Cell
            key={line.id}
            subtitle={formatPrice(line.unitPrice, cart.currency)}
            after={money(line.subtotal)}
            description={
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 4 }}>
                <Button
                  size="s"
                  mode="bezeled"
                  onClick={() => void setQuantity(line.id, line.quantity - 1)}
                >
                  −
                </Button>
                <span>{line.quantity}</span>
                <Button
                  size="s"
                  mode="bezeled"
                  onClick={() => void setQuantity(line.id, line.quantity + 1)}
                >
                  +
                </Button>
                <Button size="s" mode="plain" onClick={() => void remove(line.id)}>
                  {t('cart.remove')}
                </Button>
              </div>
            }
            multiline
          >
            {lineName(productTitle(line.product), line.variant?.label)}
          </Cell>
        ))}
      </Section>
      <Section>
        {cart?.isVip && <Cell multiline>{t('cart.vip')}</Cell>}
        {cart && cart.fee > 0 && (
          <Cell after={money(cart.fee)}>
            {shop.data?.orderFeeLabel ?? t('cart.serviceFee')}
          </Cell>
        )}
        {(cart?.testings ?? []).map((x) => (
          <Cell
            key={x.testingId}
            after={money(x.amount)}
            subtitle={
              [
                x.mandatory ? t('testing.mandatoryChip') : null,
                x.extra > 0 ? t('testing.extraIncluded', { amount: formatPrice(x.extra, cart?.currency ?? '') }) : null,
                x.volunteer ? t('testing.volunteerChip') : null,
              ]
                .filter(Boolean)
                .join(' · ') || undefined
            }
            description={
              <span className="gb-cart-testing-actions">
                {/* Anything on top of the fee helps get more tests done. */}
                {x.amount > 0 && (
                  <ExtraEditor
                    extra={x.extra}
                    currency={cart?.currency ?? ''}
                    busy={testingBusy === x.testingId}
                    onSave={(extra) => onTesting(x.testingId, () => joinTesting(x.testingId, x.volunteer, extra))}
                  />
                )}
                {/* A mandatory fee comes with the product: only an optional one can be left out. */}
                {!x.mandatory && (
                  <Button
                    size="s"
                    mode="plain"
                    loading={testingBusy === x.testingId}
                    onClick={() => onTesting(x.testingId, () => leaveTesting(x.testingId))}
                  >
                    {t('cart.remove')}
                  </Button>
                )}
              </span>
            }
            multiline
          >
            {t('testing.cartLine', { item: x.label })}
          </Cell>
        ))}
        {needsShipping && (
          <Cell after={zone && cart ? money(shipping) : '—'}>
            {zone ? t('cart.shippingZoneLine', { zone: zone.name }) : t('cart.shipping')}
          </Cell>
        )}
        <Cell after={cart ? formatPrice(grandTotal, cart.currency) : ''}>{t('cart.total')}</Cell>
        {goalAfter !== null && <Cell multiline>{t('goal.withYourOrder', { percent: goalAfter })}</Cell>}
        {other && cart && cart.lines.length > 0 && (
          <Cell multiline subtitle={t('exchange.choose', { a: cart.currency, b: other.token })}>
            {t('exchange.total', { price: convertedPrice(grandTotal, other) })}
          </Cell>
        )}
      </Section>
      {cart && offers.length > 0 && (
        <Section header={t('testing.offerTitle')} footer={t('testing.offerFooter')}>
          {offers.map((x) => (
            <Cell
              key={x.id}
              subtitle={t('testing.offerSubtitle', {
                lab: x.lab,
                amount: x.contribution > 0 ? formatPrice(x.contribution, x.currency) : t('testing.free'),
              })}
              after={
                <Button
                  size="s"
                  mode="bezeled"
                  loading={testingBusy === x.id}
                  onClick={() => onTesting(x.id, () => joinTesting(x.id, false))}
                >
                  {t('testing.join')}
                </Button>
              }
              multiline
            >
              {x.variantLabel ? `${x.productTitle} · ${x.variantLabel}` : x.productTitle}
            </Cell>
          ))}
        </Section>
      )}
      {needsShipping && cart && (
        <Section header={`2 · ${t('cart.shippingZone')}`}>
          {zones.map((z) => {
            const cost = shippingCost(z, itemsTotal, vipFreeShipping, shipUnits);
            const unitsLeft =
              z.freeFromUnits && shipUnits < z.freeFromUnits ? (z.freeFromUnits - shipUnits) / 100 : null;
            return (
              <Cell
                key={z.id}
                onClick={() => setZoneId(z.id)}
                subtitle={
                  [
                    z.freeFrom !== null
                      ? t('cart.freeFrom', {
                          amount:
                            formatPrice(z.freeFrom, cart.currency) +
                            (other ? ` (≈ ${convertedPrice(z.freeFrom, other)})` : ''),
                        })
                      : null,
                    // Still paying: how many units are missing for it to be free.
                    cost > 0 && unitsLeft !== null ? t('cart.freeUnitsLeft', { count: unitsLeft }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
                after={
                  <span>
                    {cost === 0 ? t('cart.free') : money(cost)}
                    {zone?.id === z.id ? ' ✓' : ''}
                  </span>
                }
              >
                {z.name}
              </Cell>
            );
          })}
        </Section>
      )}
      {needsShipping && <AddressForm value={address} onChange={setAddress} />}
      <Section
        header={`${needsShipping ? 3 : 2} · ${t(askDetails ? 'details.title' : 'cart.usernameSection')}`}
        footer={[
          contactValid && contactName !== ''
            ? t('cart.usernameOk')
            : contactOptional
              ? t('cart.usernameOptional')
              : t('cart.usernameRule'),
          askDetails ? t('details.footer') : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {askDetails && <DetailsFields value={address} onChange={setAddress} fields={fields} />}
        <Input
          header={contactOptional ? `${t('cart.usernameField')} (${t('details.optional')})` : `${t('cart.usernameField')} *`}
          placeholder={t('cart.usernamePlaceholder')}
          status={contact.trim() === '' || contactValid ? 'default' : 'error'}
          value={contact}
          onChange={(e) => setContact(e.target.value)}
        />
      </Section>
      {askDetails && (
        <Section>
          <Cell onClick={() => setRemember((r) => !r)} after={remember ? '✓' : ''} multiline>
            {t('cart.rememberAddress')}
          </Cell>
        </Section>
      )}
    </List>
  );
}

/** 1 Review → 2 Shipping → 3 Contact: done ones in green, the current one highlighted. */
function CartSteps({
  steps,
}: {
  steps: Array<{ label: string; done: boolean }>;
}): React.JSX.Element {
  const current = steps.findIndex((step) => !step.done);
  return (
    <div className="gb-steps">
      {steps.map((step, i) => (
        <Fragment key={step.label}>
          {i > 0 && (
            <span
              className={steps[i - 1]?.done ? 'gb-step-line gb-step-line--done' : 'gb-step-line'}
            />
          )}
          <span
            className={
              step.done
                ? 'gb-step-dot gb-step-dot--done'
                : i === current
                  ? 'gb-step-dot gb-step-dot--now'
                  : 'gb-step-dot'
            }
          >
            {step.done ? '✓' : i + 1}
          </span>
          <span className={i === current ? 'gb-step--now' : undefined}>{step.label}</span>
        </Fragment>
      ))}
    </div>
  );
}

/** Paying something on top of the testing fee: a small field opened on demand. */
function ExtraEditor({
  extra,
  currency,
  busy,
  onSave,
}: {
  extra: number;
  currency: string;
  busy: boolean;
  onSave: (extra: number) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(extra > 0 ? (extra / 100).toFixed(2) : '');
  const valid = text.trim() === '' || /^\d+([.,]\d{1,2})?$/.test(text.trim());
  if (!open) {
    return (
      <Button size="s" mode="plain" onClick={() => setOpen(true)}>
        {extra > 0 ? t('testing.extraChange') : t('testing.extraAdd')}
      </Button>
    );
  }
  return (
    <span className="gb-cart-testing-extra">
      <Input
        header={t('testing.extraField', { currency })}
        type="text"
        inputMode="decimal"
        placeholder="5.00"
        value={text}
        status={valid ? 'default' : 'error'}
        onChange={(e) => setText(e.target.value)}
      />
      <span className="gb-cart-testing-actions">
        <Button
          size="s"
          disabled={!valid}
          loading={busy}
          onClick={() => {
            onSave(text.trim() === '' ? 0 : Math.round(Number(text.trim().replace(',', '.')) * 100));
            setOpen(false);
          }}
        >
          {t('common.save')}
        </Button>
        <Button size="s" mode="plain" onClick={() => setOpen(false)}>
          {t('common.cancel')}
        </Button>
      </span>
    </span>
  );
}
