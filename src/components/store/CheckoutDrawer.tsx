import React from 'react';
import { Trash2, X } from 'lucide-react';
import type { PaymentMethod, PublicUser, TaxConfig } from '../../types';
import { formatMoney, type CurrencyCode } from '../../utils/currency';
import { CurrencySelector } from '../common/CurrencySelector';
import type { CartItem } from './PublicWebsite';

interface CheckoutDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveFromCart: (packageId: string) => void;
  currency: CurrencyCode;
  onCurrencyChange: (code: CurrencyCode) => void;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (method: PaymentMethod) => void;
  bankReference: string;
  onBankReferenceChange: (ref: string) => void;
  promoInput: string;
  onPromoInputChange: (val: string) => void;
  appliedCoupon: { code: string; discountPercent: number } | null;
  onClearCoupon: () => void;
  promoError: string | null;
  promoBusy: boolean;
  onApplyPromo: () => void;
  taxConfig: TaxConfig;
  cartTotal: number;
  discountUsd: number;
  taxUsd: number;
  finalTotal: number;
  checkoutError: string | null;
  checkoutBusy: boolean;
  user: PublicUser | null;
  onCheckoutSubmit: (e: React.FormEvent) => void;
  onNavigateLoginForCheckout: () => void;
}

export const CheckoutDrawer: React.FC<CheckoutDrawerProps> = ({
  open,
  onClose,
  cart,
  onRemoveFromCart,
  currency,
  onCurrencyChange,
  paymentMethod,
  onPaymentMethodChange,
  bankReference,
  onBankReferenceChange,
  promoInput,
  onPromoInputChange,
  appliedCoupon,
  onClearCoupon,
  promoError,
  promoBusy,
  onApplyPromo,
  taxConfig,
  cartTotal,
  discountUsd,
  taxUsd,
  finalTotal,
  checkoutError,
  checkoutBusy,
  user,
  onCheckoutSubmit,
  onNavigateLoginForCheckout,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
      <div className="bg-white w-full max-w-md h-full border-l border-[#E2E8F0] p-6 flex flex-col justify-between overflow-y-auto">
        <div>
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
            <h3 className="font-display text-lg font-semibold text-[#0F172A]">Order Checkout</h3>
            <div className="flex items-center gap-2">
              <CurrencySelector
                compact
                value={currency}
                onChange={onCurrencyChange}
                ariaLabel="Checkout currency selector"
              />
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
            {cart.length === 0 ? (
              <div className="p-4 text-xs text-[#64748B]">Your cart is empty.</div>
            ) : (
              cart.map((item) => (
                <div key={item.pkg.id} className="p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A]">{item.product.name}</div>
                    <div className="text-[11px] text-[#64748B]">{item.pkg.name}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatMoney(item.pkg.priceUsd, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveFromCart(item.pkg.id)}
                      className="text-[#64748B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {cart.length > 0 && (
            <form id="checkout-form" onSubmit={onCheckoutSubmit} className="mt-5 space-y-4">
              <div>
                <div className="text-xs font-medium text-[#334155] mb-2">Choose Payment Method</div>
                <div className="space-y-2">
                  {(
                    [
                      { id: 'GATEWAY', label: 'Online Payment Gateway', desc: 'Instant server confirmation & license issue.' },
                      { id: 'DIRECT_MERCHANT', label: 'Direct Merchant API (MFS / Card)', desc: 'Verified automatically by merchant callback.' },
                      { id: 'MANUAL_BANK', label: 'Manual Bank Transfer', desc: 'Requires Super Admin verification before license activation.' },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.id}
                      className={`block p-3 border rounded-lg cursor-pointer ${
                        paymentMethod === opt.id ? 'border-[#1E40AF] bg-blue-50/40' : 'border-[#E2E8F0]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === opt.id}
                          onChange={() => onPaymentMethodChange(opt.id)}
                        />
                        <span className="text-xs font-medium text-[#0F172A]">{opt.label}</span>
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5 pl-5">{opt.desc}</p>
                    </label>
                  ))}
                </div>
              </div>

              {paymentMethod === 'MANUAL_BANK' && (
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Bank Transfer Reference
                  </label>
                  <input
                    type="text"
                    value={bankReference}
                    onChange={(e) => onBankReferenceChange(e.target.value)}
                    placeholder="e.g. EFT-20261127-9041"
                    className="w-full px-3 py-2 text-xs border border-[#CBD5E1] rounded-lg"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[#E2E8F0]">
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Promo / Discount Code
                </label>
                {appliedCoupon ? (
                  <div className="flex items-center justify-between px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs">
                    <span className="font-mono font-medium text-emerald-900">
                      {appliedCoupon.code} ({appliedCoupon.discountPercent}% off)
                    </span>
                    <button
                      type="button"
                      onClick={onClearCoupon}
                      className="text-emerald-800 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => onPromoInputChange(e.target.value.toUpperCase())}
                      placeholder="e.g. VEKTOR10"
                      className="flex-1 px-3 py-2 text-xs font-mono uppercase border border-[#CBD5E1] rounded-lg"
                    />
                    <button
                      type="button"
                      disabled={promoBusy}
                      onClick={onApplyPromo}
                      className="px-3 py-2 text-xs font-medium text-[#0F172A] border border-[#CBD5E1] rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      {promoBusy ? '...' : 'Apply'}
                    </button>
                  </div>
                )}
                {promoError && (
                  <div className="text-[11px] text-[#DC2626] mt-1">{promoError}</div>
                )}
              </div>

              {checkoutError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-[#DC2626]">
                  {checkoutError}
                </div>
              )}
            </form>
          )}
        </div>

        {cart.length > 0 && (
          <div className="pt-4 border-t border-[#E2E8F0] mt-6 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#475569]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(cartTotal, currency)}</span>
            </div>
            {discountUsd > 0 && appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-[#16A34A]">
                <span>Discount ({appliedCoupon.code} · {appliedCoupon.discountPercent}%)</span>
                <span className="font-mono tabular-nums">-{formatMoney(discountUsd, currency)}</span>
              </div>
            )}
            {taxConfig.enabled && taxConfig.ratePercent > 0 && (
              <div className="flex items-center justify-between text-xs text-[#475569]">
                <span>{taxConfig.label} ({taxConfig.ratePercent}%)</span>
                <span className="font-mono tabular-nums">{formatMoney(taxUsd, currency)}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] mb-1">
              <span className="text-sm font-medium text-[#0F172A]">Total</span>
              <span className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums">
                {formatMoney(finalTotal, currency, { includeCode: currency !== 'USD' })}
              </span>
            </div>
            {currency !== 'USD' && (
              <div className="text-right font-mono text-[11px] text-[#64748B] mb-2">
                Canonical base total: ${finalTotal.toFixed(2)} USD
              </div>
            )}
            {!user ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateLoginForCheckout();
                }}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A]"
              >
                Sign In to Complete Order
              </button>
            ) : (
              <button
                type="submit"
                form="checkout-form"
                disabled={checkoutBusy}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#1E40AF] rounded-lg hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                {checkoutBusy ? 'Processing...' : 'Complete Order'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
