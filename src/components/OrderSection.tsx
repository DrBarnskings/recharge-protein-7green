import { FormEvent, RefObject, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Minus,
  Package,
  Plus,
} from 'lucide-react';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  formatNaira,
  NIGERIAN_STATES,
  OrderFormData,
  PRODUCT,
  sanitizeQuantity,
} from '../data/product';
import { trackEvent } from '../analytics';

interface OrderSectionProps {
  quantity: number;
  onQuantityChange: (qty: number) => void;
  nameInputRef: RefObject<HTMLInputElement | null>;
}

type FormErrors = Partial<Record<keyof OrderFormData, string>>;

const STORAGE_KEY = 'seven_greens_order_draft_v1';
const QUICK_QUANTITIES = [1, 2, 3, 5] as const;

const EMPTY_FORM: Omit<OrderFormData, 'quantity'> = {
  fullName: '',
  phoneNumber: '',
  whatsappNumber: '',
  sameAsPhone: true,
  deliveryAddress: '',
  state: '',
  city: '',
};

function isValidPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function OrderSection({
  quantity,
  onQuantityChange,
  nameInputRef,
}: OrderSectionProps) {
  const [form, setForm] = useState<Omit<OrderFormData, 'quantity'>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Omit<OrderFormData, 'quantity'>>;
        return {
          fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
          phoneNumber: typeof parsed.phoneNumber === 'string' ? parsed.phoneNumber : '',
          whatsappNumber:
            typeof parsed.whatsappNumber === 'string' ? parsed.whatsappNumber : '',
          sameAsPhone:
            typeof parsed.sameAsPhone === 'boolean' ? parsed.sameAsPhone : true,
          deliveryAddress:
            typeof parsed.deliveryAddress === 'string' ? parsed.deliveryAddress : '',
          state: typeof parsed.state === 'string' ? parsed.state : '',
          city: typeof parsed.city === 'string' ? parsed.city : '',
        };
      }
    } catch {
      // Ignore storage access errors
    }
    return EMPTY_FORM;
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof OrderFormData, boolean>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedOrder, setSubmittedOrder] = useState<OrderFormData | null>(null);
  const [submitBannerError, setSubmitBannerError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [thumbError, setThumbError] = useState(false);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const formStartedRef = useRef(false);

  // Persist customer draft safely in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
    } catch {
      // Ignore storage quota errors
    }
  }, [form]);

  const subtotal = useMemo(
    () => sanitizeQuantity(quantity) * PRODUCT.unitPrice,
    [quantity]
  );

  const validate = (data: OrderFormData): FormErrors => {
    const next: FormErrors = {};
    if (data.fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name.';
    }
    if (!isValidPhone(data.phoneNumber)) {
      next.phoneNumber = 'Enter a valid phone number (at least 10 digits).';
    }
    if (!data.sameAsPhone && !isValidPhone(data.whatsappNumber)) {
      next.whatsappNumber = 'Enter a valid WhatsApp number (at least 10 digits).';
    }
    if (data.deliveryAddress.trim().length < 6) {
      next.deliveryAddress = 'Please enter your street address or landmark.';
    }
    if (!data.state) {
      next.state = 'Please select your state.';
    }
    if (data.city.trim().length < 2) {
      next.city = 'Please enter your city or town.';
    }
    if (data.quantity < 1 || data.quantity > 99) {
      next.quantity = 'Choose a quantity between 1 and 99.';
    }
    return next;
  };

  const handleFieldChange = <K extends keyof Omit<OrderFormData, 'quantity'>>(
    key: K,
    value: Omit<OrderFormData, 'quantity'>[K]
  ) => {
    if (!formStartedRef.current) {
      formStartedRef.current = true;
      trackEvent('form_start', {
        formId: 'order_form',
        label: 'Order Form Started',
      });
    }
    setForm((prev) => {
      const updated = { ...prev, [key]: value };
      if (submittedOrder) {
        setSubmittedOrder(null);
      }
      if (touched[key] || errors[key]) {
        const nextErrors = validate({ ...updated, quantity });
        setErrors((curr) => ({ ...curr, [key]: nextErrors[key] }));
      }
      return updated;
    });
    if (submitBannerError) {
      setSubmitBannerError(null);
    }
  };

  const handleBlur = (key: keyof OrderFormData) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
    const nextErrors = validate({ ...form, quantity });
    setErrors((prev) => ({ ...prev, [key]: nextErrors[key] }));
  };

  const handleQuantitySelect = (nextQty: number) => {
    const clean = sanitizeQuantity(nextQty);
    if (clean > quantity) {
      trackEvent('add_to_cart', {
        productId: 'recharge-protein-1kg',
        productName: PRODUCT.shortName,
        quantity: clean,
        delta: clean - quantity,
        value: clean * PRODUCT.unitPrice,
        currency: 'NGN',
      });
    } else if (clean < quantity) {
      trackEvent('remove_from_cart', {
        productId: 'recharge-protein-1kg',
        productName: PRODUCT.shortName,
        quantity: clean,
        delta: quantity - clean,
        value: clean * PRODUCT.unitPrice,
        currency: 'NGN',
      });
    }
    onQuantityChange(clean);
    if (submittedOrder) {
      setSubmittedOrder(null);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const orderData: OrderFormData = {
      ...form,
      whatsappNumber: form.sameAsPhone ? form.phoneNumber : form.whatsappNumber,
      quantity: sanitizeQuantity(quantity),
    };

    const nextErrors = validate(orderData);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setTouched({
        fullName: true,
        phoneNumber: true,
        whatsappNumber: true,
        deliveryAddress: true,
        state: true,
        city: true,
        quantity: true,
      });
      setSubmitBannerError('Please check the highlighted fields before placing your order.');
      return;
    }

    trackEvent('checkout_start', {
      productId: 'recharge-protein-1kg',
      productName: PRODUCT.shortName,
      quantity: orderData.quantity,
      value: orderData.quantity * PRODUCT.unitPrice,
      currency: 'NGN',
      state: orderData.state,
    });

    trackEvent('form_submit', {
      formId: 'order_form',
      quantity: orderData.quantity,
      value: orderData.quantity * PRODUCT.unitPrice,
      currency: 'NGN',
      state: orderData.state,
      city: orderData.city,
    });

    setErrors({});
    setSubmitBannerError(null);
    setIsSubmitting(true);

    // Brief visual feedback so customers clearly feel the order confirmation transition
    window.setTimeout(() => {
      setIsSubmitting(false);
      setSubmittedOrder(orderData);
      setCopied(false);
      window.requestAnimationFrame(() => {
        summaryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }, 350);
  };

  const whatsappMessage = useMemo(() => {
    if (!submittedOrder) return '';
    return buildWhatsAppOrderMessage(submittedOrder);
  }, [submittedOrder]);

  const whatsappUrl = useMemo(() => {
    if (!whatsappMessage) return '';
    return buildWhatsAppUrl(whatsappMessage);
  }, [whatsappMessage]);

  const handleCopyMessage = async () => {
    if (!whatsappMessage) return;
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopied(true);
      trackEvent('custom_event', {
        label: 'Copy Order Message',
        quantity: sanitizeQuantity(quantity),
      });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const inputBaseClass = (hasError: boolean) =>
    `w-full rounded-lg border bg-[#111111] px-4 py-3 text-sm text-[#FFF8E9] placeholder:text-[#FFF8E9]/35 transition-colors duration-150 focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-[#e0525c] focus:border-[#e0525c] focus:ring-[#e0525c]/30'
        : 'border-[#FFF8E9]/16 focus:border-[#D5AA58] focus:ring-[#D5AA58]/25'
    }`;

  return (
    <section
      id="order"
      className="bg-geometric-wine relative border-y border-[#FFF8E9]/10 py-16 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-[0.06em] text-[#D5AA58]">
            Direct Order · WhatsApp Checkout
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#FFF8E9] sm:text-4xl">
            Place your order in under a minute.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-[#FFF8E9]/82">
            Fill in your delivery details and choose your quantity. Your formatted order summary
            will be ready to send directly to Seven Greens on WhatsApp (
            <span className="tabular-nums font-semibold text-[#FFF8E9]">
              {PRODUCT.businessPhoneDisplay}
            </span>
            ).
          </p>
        </div>

        <div className="mt-10 grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left column: Order Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="rounded-2xl bg-[#161212]/95 p-6 shadow-2xl ring-1 ring-[#FFF8E9]/12 sm:p-8"
            >
              {submitBannerError && (
                <div
                  role="alert"
                  className="mb-6 flex items-start gap-3 rounded-lg bg-[#8F171F]/25 px-4 py-3 text-sm text-[#FFF8E9] ring-1 ring-[#e0525c]/50"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff8a92]" aria-hidden="true" />
                  <span>{submitBannerError}</span>
                </div>
              )}

              <div className="space-y-5">
                {/* Customer Full Name */}
                <div>
                  <label
                    htmlFor="fullName"
                    className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                  >
                    Customer Full Name <span className="text-[#D5AA58]">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    required
                    value={form.fullName}
                    onChange={(e) => handleFieldChange('fullName', e.target.value)}
                    onBlur={() => handleBlur('fullName')}
                    placeholder="e.g. Chinedu Okafor"
                    aria-invalid={Boolean(errors.fullName)}
                    aria-describedby={errors.fullName ? 'fullName-error' : undefined}
                    className={inputBaseClass(Boolean(errors.fullName))}
                  />
                  {errors.fullName && (
                    <p id="fullName-error" className="mt-1.5 text-xs text-[#ff9ea5]">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                {/* Phone & WhatsApp Numbers */}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="phoneNumber"
                      className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                    >
                      Phone Number <span className="text-[#D5AA58]">*</span>
                    </label>
                    <input
                      id="phoneNumber"
                      name="phoneNumber"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={form.phoneNumber}
                      onChange={(e) => handleFieldChange('phoneNumber', e.target.value)}
                      onBlur={() => handleBlur('phoneNumber')}
                      placeholder="e.g. 0803 123 4567"
                      aria-invalid={Boolean(errors.phoneNumber)}
                      aria-describedby={errors.phoneNumber ? 'phoneNumber-error' : undefined}
                      className={inputBaseClass(Boolean(errors.phoneNumber))}
                    />
                    {errors.phoneNumber && (
                      <p id="phoneNumber-error" className="mt-1.5 text-xs text-[#ff9ea5]">
                        {errors.phoneNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="whatsappNumber"
                      className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                    >
                      WhatsApp Number <span className="text-[#D5AA58]">*</span>
                    </label>
                    <input
                      id="whatsappNumber"
                      name="whatsappNumber"
                      type="tel"
                      inputMode="tel"
                      required={!form.sameAsPhone}
                      disabled={form.sameAsPhone}
                      value={form.sameAsPhone ? form.phoneNumber : form.whatsappNumber}
                      onChange={(e) => handleFieldChange('whatsappNumber', e.target.value)}
                      onBlur={() => handleBlur('whatsappNumber')}
                      placeholder="e.g. 0803 123 4567"
                      aria-invalid={Boolean(!form.sameAsPhone && errors.whatsappNumber)}
                      aria-describedby={
                        !form.sameAsPhone && errors.whatsappNumber
                          ? 'whatsappNumber-error'
                          : undefined
                      }
                      className={`${inputBaseClass(
                        Boolean(!form.sameAsPhone && errors.whatsappNumber)
                      )} disabled:cursor-not-allowed disabled:opacity-60`}
                    />
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-xs text-[#FFF8E9]/72">
                      <input
                        type="checkbox"
                        checked={form.sameAsPhone}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          handleFieldChange('sameAsPhone', checked);
                          if (checked) {
                            setErrors((prev) => ({ ...prev, whatsappNumber: undefined }));
                          }
                        }}
                        className="h-4 w-4 rounded border-[#FFF8E9]/25 bg-[#111111] accent-[#12633E]"
                      />
                      <span>Same as phone number</span>
                    </label>
                    {!form.sameAsPhone && errors.whatsappNumber && (
                      <p id="whatsappNumber-error" className="mt-1 text-xs text-[#ff9ea5]">
                        {errors.whatsappNumber}
                      </p>
                    )}
                  </div>
                </div>

                {/* Delivery Address */}
                <div>
                  <label
                    htmlFor="deliveryAddress"
                    className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                  >
                    Delivery Address <span className="text-[#D5AA58]">*</span>
                  </label>
                  <textarea
                    id="deliveryAddress"
                    name="deliveryAddress"
                    rows={3}
                    autoComplete="street-address"
                    required
                    value={form.deliveryAddress}
                    onChange={(e) => handleFieldChange('deliveryAddress', e.target.value)}
                    onBlur={() => handleBlur('deliveryAddress')}
                    placeholder="House number, street name, estate, or nearest landmark"
                    aria-invalid={Boolean(errors.deliveryAddress)}
                    aria-describedby={
                      errors.deliveryAddress ? 'deliveryAddress-error' : undefined
                    }
                    className={inputBaseClass(Boolean(errors.deliveryAddress))}
                  />
                  {errors.deliveryAddress && (
                    <p id="deliveryAddress-error" className="mt-1.5 text-xs text-[#ff9ea5]">
                      {errors.deliveryAddress}
                    </p>
                  )}
                </div>

                {/* State & City */}
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="state"
                      className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                    >
                      State <span className="text-[#D5AA58]">*</span>
                    </label>
                    <select
                      id="state"
                      name="state"
                      required
                      value={form.state}
                      onChange={(e) => handleFieldChange('state', e.target.value)}
                      onBlur={() => handleBlur('state')}
                      aria-invalid={Boolean(errors.state)}
                      aria-describedby={errors.state ? 'state-error' : undefined}
                      className={inputBaseClass(Boolean(errors.state))}
                    >
                      <option value="">Select your state</option>
                      {NIGERIAN_STATES.map((stateName) => (
                        <option key={stateName} value={stateName}>
                          {stateName}
                        </option>
                      ))}
                    </select>
                    {errors.state && (
                      <p id="state-error" className="mt-1.5 text-xs text-[#ff9ea5]">
                        {errors.state}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="city"
                      className="mb-1.5 block text-sm font-medium text-[#FFF8E9]"
                    >
                      City / Town <span className="text-[#D5AA58]">*</span>
                    </label>
                    <input
                      id="city"
                      name="city"
                      type="text"
                      autoComplete="address-level2"
                      required
                      value={form.city}
                      onChange={(e) => handleFieldChange('city', e.target.value)}
                      onBlur={() => handleBlur('city')}
                      placeholder="e.g. Ikeja, Wuse II, Port Harcourt"
                      aria-invalid={Boolean(errors.city)}
                      aria-describedby={errors.city ? 'city-error' : undefined}
                      className={inputBaseClass(Boolean(errors.city))}
                    />
                    {errors.city && (
                      <p id="city-error" className="mt-1.5 text-xs text-[#ff9ea5]">
                        {errors.city}
                      </p>
                    )}
                  </div>
                </div>

                {/* Quantity Selector */}
                <div className="border-t border-[#FFF8E9]/10 pt-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <label
                        htmlFor="quantity"
                        className="block text-sm font-medium text-[#FFF8E9]"
                      >
                        Quantity ({PRODUCT.packageSize} packs)
                      </label>
                      <p className="text-xs text-[#FFF8E9]/60 tabular-nums">
                        {formatNaira(PRODUCT.unitPrice)} each
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Quick quantity segmented buttons */}
                      <div
                        className="hidden items-center gap-1 rounded-lg bg-[#111111] p-1 ring-1 ring-[#FFF8E9]/10 sm:flex"
                        role="group"
                        aria-label="Quick quantity presets"
                      >
                        {QUICK_QUANTITIES.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => handleQuantitySelect(preset)}
                            className={`h-8 min-w-8 rounded-md px-2.5 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                              quantity === preset
                                ? 'bg-[#8F171F] text-[#FFF8E9]'
                                : 'text-[#FFF8E9]/70 hover:bg-[#FFF8E9]/10 hover:text-[#FFF8E9]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      {/* Stepper */}
                      <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#FFF8E9]/16 bg-[#111111]">
                        <button
                          type="button"
                          onClick={() => handleQuantitySelect(quantity - 1)}
                          disabled={quantity <= 1}
                          aria-label="Decrease quantity"
                          className="flex h-11 w-11 items-center justify-center text-[#FFF8E9] transition-colors hover:bg-[#FFF8E9]/10 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          id="quantity"
                          name="quantity"
                          type="number"
                          min={1}
                          max={99}
                          value={quantity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) {
                              handleQuantitySelect(val);
                            }
                          }}
                          className="h-11 w-14 border-x border-[#FFF8E9]/12 bg-transparent text-center font-display text-base font-bold tabular-nums text-[#FFF8E9] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleQuantitySelect(quantity + 1)}
                          disabled={quantity >= 99}
                          aria-label="Increase quantity"
                          className="flex h-11 w-11 items-center justify-center text-[#FFF8E9] transition-colors hover:bg-[#FFF8E9]/10 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mobile submit button (mirrors summary card CTA for smooth UX) */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#8F171F] px-6 text-base font-semibold text-[#FFF8E9] shadow-lg shadow-black/30 transition-all duration-150 hover:bg-[#a61d26] active:scale-[0.99] disabled:opacity-70 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      Preparing Your Order...
                    </>
                  ) : (
                    <>
                      Place My Order — {formatNaira(subtotal)}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right column: Sticky Order Summary & WhatsApp Ready Panel */}
          <div ref={summaryRef} className="lg:col-span-5 lg:sticky lg:top-24">
            {!submittedOrder ? (
              <div className="rounded-2xl bg-[#161212]/95 p-6 shadow-2xl ring-1 ring-[#FFF8E9]/12 sm:p-7">
                <h3 className="font-display text-lg font-bold text-[#FFF8E9]">Order Summary</h3>

                {/* Product preview row */}
                <div className="mt-5 flex items-center gap-4 border-b border-[#FFF8E9]/10 pb-5">
                  <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[#111111] ring-1 ring-[#FFF8E9]/12">
                    {!thumbError ? (
                      <img
                        src={PRODUCT.imageUrl}
                        alt={PRODUCT.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() => setThumbError(true)}
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#5D1018]">
                        <Package className="h-6 w-6 text-[#D5AA58]" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#D5AA58]">{PRODUCT.brand}</p>
                    <p className="truncate font-display text-base font-bold text-[#FFF8E9]">
                      {PRODUCT.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#FFF8E9]/65">
                      {PRODUCT.packageSize} · {PRODUCT.proteinClaim}
                    </p>
                  </div>
                </div>

                {/* Live calculation rows */}
                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#FFF8E9]/70">Unit Price</dt>
                    <dd className="font-medium tabular-nums text-[#FFF8E9]">
                      {formatNaira(PRODUCT.unitPrice)}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#FFF8E9]/70">Quantity</dt>
                    <dd className="font-medium tabular-nums text-[#FFF8E9]">
                      {quantity} {quantity === 1 ? 'pack' : 'packs'}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[#FFF8E9]/70">Subtotal</dt>
                    <dd className="font-semibold tabular-nums text-[#FFF8E9]">
                      {quantity} × {formatNaira(PRODUCT.unitPrice)} = {formatNaira(subtotal)}
                    </dd>
                  </div>

                  <div className="flex items-start justify-between gap-4 border-t border-[#FFF8E9]/10 pt-3">
                    <dt className="text-[#FFF8E9]/70">Delivery Fee</dt>
                    <dd className="text-right text-xs font-medium text-[#D5AA58]">
                      {form.state
                        ? `Confirmed on WhatsApp (${form.city ? `${form.city}, ` : ''}${form.state})`
                        : 'Select state · Confirmed on WhatsApp'}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between gap-4 border-t border-[#FFF8E9]/15 pt-4">
                    <dt className="font-display text-base font-bold text-[#FFF8E9]">
                      Total Amount
                    </dt>
                    <dd className="text-right">
                      <span className="font-display text-2xl font-bold tabular-nums text-[#FFF8E9]">
                        {formatNaira(subtotal)}
                      </span>
                      <span className="block text-[11px] font-medium text-[#FFF8E9]/60">
                        + delivery fee confirmed on WhatsApp
                      </span>
                    </dd>
                  </div>
                </dl>

                <p className="mt-5 rounded-lg bg-[#12633E]/15 px-4 py-3 text-xs leading-relaxed text-[#FFF8E9]/82 ring-1 ring-[#12633E]/35">
                  No online card payment required on this page. Complete the form and tap{' '}
                  <strong className="text-[#FFF8E9]">Place My Order</strong> to generate your
                  WhatsApp order message.
                </p>
              </div>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl bg-[#161212] p-6 shadow-2xl ring-1 ring-[#43b87d]/45 sm:p-7"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#12633E]/30 text-[#43b87d]">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#FFF8E9]">
                      Your order is ready to send
                    </h3>
                    <p className="text-xs text-[#FFF8E9]/68">
                      Tap below to open WhatsApp with your prefilled order.
                    </p>
                  </div>
                </div>

                {/* Prefilled WhatsApp message preview */}
                <pre className="mt-5 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#111111] p-4 font-sans text-xs leading-relaxed text-[#FFF8E9]/88 ring-1 ring-[#FFF8E9]/10">
                  {whatsappMessage}
                </pre>

                <div className="mt-5 flex flex-col gap-3">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      trackEvent('purchase', {
                        productId: 'recharge-protein-1kg',
                        productName: PRODUCT.shortName,
                        quantity: submittedOrder.quantity,
                        value: submittedOrder.quantity * PRODUCT.unitPrice,
                        currency: 'NGN',
                        state: submittedOrder.state,
                        city: submittedOrder.city,
                        label: 'Send Order on WhatsApp',
                      });
                    }}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#12633E] px-5 text-sm font-semibold text-[#FFF8E9] shadow-lg transition-colors duration-150 hover:bg-[#167a4c] whitespace-nowrap"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Send Order on WhatsApp
                    <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                  </a>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#FFF8E9]/18 px-3 text-xs font-semibold text-[#FFF8E9] transition-colors hover:bg-[#FFF8E9]/8 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#43b87d]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Message
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmittedOrder(null)}
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-[#FFF8E9]/18 px-3 text-xs font-semibold text-[#FFF8E9]/80 transition-colors hover:bg-[#FFF8E9]/8 hover:text-[#FFF8E9] cursor-pointer"
                    >
                      Edit Order
                    </button>
                  </div>
                </div>

                <p className="mt-4 text-center text-xs text-[#FFF8E9]/60">
                  Business WhatsApp:{' '}
                  <a
                    href={`tel:${PRODUCT.businessPhoneTel}`}
                    className="font-medium tabular-nums text-[#D5AA58] hover:underline"
                  >
                    {PRODUCT.businessPhoneDisplay}
                  </a>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
