import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { catalogApi, type PublicCatalogPackage } from '../lib/catalog.api';
import { bookingsApi, type BookingPaymentPlan, type BookingPaymentMethod } from '../lib/bookings.api';
import { manualTransfersApi } from '../lib/manual-transfers.api';
import { BrandMark } from '../components/BrandMark';
import { WhatsAppButton } from '../components/WhatsAppButton';

const formatNaira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(kobo / 100);
const today = (() => { const date = new Date(); const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000); return local.toISOString().slice(0, 10); })();

function Field({ label, value, onChange, type = 'text', required = false, placeholder, min }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder?: string; min?: string;
}) {
  return <label className="block text-xs font-semibold text-[#526e70]">{label}{required && <span className="ml-1 text-[#b86f48]">*</span>}<input type={type} required={required} min={min} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="mt-2 w-full rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal text-[#315564] outline-none transition placeholder:text-[#a4b1ae] focus:border-[#8cae9d] focus:ring-4 focus:ring-[#e7f0e9]" /></label>;
}

export function PublicBookingPage() {
  const { packageSlug = '' } = useParams();
  const navigate = useNavigate();
  const [packages, setPackages] = useState<PublicCatalogPackage[]>([]);
  const [paystackEnabled, setPaystackEnabled] = useState(false);
  const [bankTransferEnabled, setBankTransferEnabled] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<BookingPaymentMethod>('PAYSTACK');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<{ reference: string; message: string; totalKobo: number } | null>(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentPlan, setPaymentPlan] = useState<BookingPaymentPlan>('PAY_IN_FULL_NOW');
  const [termsAccepted, setTermsAccepted] = useState(false);

  useEffect(() => {
    let active = true;
    catalogApi.publicCatalog().then(async (response) => {
      if (!active) return;
      setPackages(response.data.packages);
      setPaystackEnabled(response.data.paymentOptions.paystackEnabled);
      const transfer = await manualTransfersApi.publicSettings();
      if (!active) return;
      setBankTransferEnabled(transfer.data.enabled);
      if (!response.data.paymentOptions.paystackEnabled && transfer.data.enabled) setPaymentMethod('BANK_TRANSFER');
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : 'We could not load this package. Please try again.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const packageItem = useMemo(() => packages.find((item) => item.slug === packageSlug), [packages, packageSlug]);
  const packagePrice = packageItem?.currentPriceKobo ?? packageItem?.priceKobo ?? 0;
  const hasActivePromotion = Boolean(packageItem && packagePrice < packageItem.priceKobo);
  const depositAmount = packageItem ? Math.ceil((packagePrice * packageItem.depositPercentage) / 100) : 0;
  const immediatePaymentAvailable = paystackEnabled || bankTransferEnabled;
  const canPayLater = Boolean(packageItem?.allowPayLater && packageItem.paymentPolicy !== 'FULL_PAYMENT');
  const canPayDeposit = Boolean(immediatePaymentAvailable && packageItem && packageItem.paymentPolicy !== 'FULL_PAYMENT');
  const canPayInFull = immediatePaymentAvailable;
  // Prefer immediate full payment as the default. Pay Later remains available
  // whenever the package allows it, but it is never preselected while an
  // immediate payment option is available.
  const availablePaymentPlans: BookingPaymentPlan[] = [
    ...(canPayInFull ? ['PAY_IN_FULL_NOW' as const] : []),
    ...(canPayDeposit ? ['PAY_DEPOSIT_NOW' as const] : []),
    ...(canPayLater ? ['PAY_LATER' as const] : []),
  ];
  const hasPaymentOption = availablePaymentPlans.length > 0;

  // A new package booking starts with the standard full-payment preference.
  // The availability effect below will select the first permitted fallback
  // (deposit, then Pay Later) when full payment is not available.
  useEffect(() => {
    setPaymentPlan('PAY_IN_FULL_NOW');
  }, [packageSlug]);

  useEffect(() => {
    if (!packageItem || !availablePaymentPlans.length) return;
    if (!availablePaymentPlans.includes(paymentPlan)) setPaymentPlan(availablePaymentPlans[0]);
  }, [packageItem, canPayLater, canPayDeposit, canPayInFull, paymentPlan]);

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSubmitting(true); setError('');
    try {
      if (!packageItem) throw new Error('This package is no longer available.');
      if (!termsAccepted) throw new Error('Please accept the booking terms to continue.');
      if (!availablePaymentPlans.includes(paymentPlan)) throw new Error('There is no available payment option for this package yet. Please contact the studio.');
      const trimmedEmail = email.trim();
      const trimmedNotes = notes.trim();
      const response = await bookingsApi.create({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        packageId: packageItem.id,
        paymentPlan,
        ...(paymentPlan !== 'PAY_LATER' ? { paymentMethod } : {}),
        occasion: packageItem.category || packageItem.name,
        termsAccepted: true,
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        ...(preferredDate ? { preferredDate } : {}),
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      });

      // Pay Later is the only immediate success path that should display the
      // booking confirmation page. An immediate-payment booking must always
      // continue to its selected payment destination.
      if (paymentPlan === 'PAY_LATER') {
        setConfirmation({
          reference: response.data.reference,
          message: response.data.message,
          totalKobo: response.data.totalKobo,
        });
        return;
      }

      if (paymentMethod === 'BANK_TRANSFER') {
        if (!response.data.receiptUploadToken) {
          setError(
            response.data.message ||
              'We could not prepare your bank-transfer instructions. Please contact the studio.',
          );
          return;
        }

        navigate(`/booking/transfer#${encodeURIComponent(response.data.receiptUploadToken)}`);
        return;
      }

      if (paymentMethod === 'PAYSTACK') {
        if (!response.data.authorizationUrl) {
          setError(
            response.data.message ||
              `Paystack checkout could not be opened. Booking reference: ${response.data.reference}`,
          );
          return;
        }

        window.location.assign(response.data.authorizationUrl);
        return;
      }

      setError('Please select a valid payment method and try again.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not submit your booking. Please try again.');
    } finally { setSubmitting(false); }
  }

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef]"><p className="text-sm text-[#829196]">Preparing your booking…</p></main>;
  if (confirmation) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-4 py-12"><section className="w-full max-w-xl rounded-[2rem] border border-[#e3e9e2] bg-white p-7 text-center shadow-sm sm:p-10"><div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#edf5ed] text-2xl text-[#4d805e]">✓</div><p className="mt-6 text-[10px] font-bold uppercase tracking-[0.22em] text-[#9a7c4f]">Booking received successfully</p><h1 className="mt-3 font-serif text-3xl text-[#254f62]">Thank you for choosing Obest.</h1><p className="mt-4 text-sm leading-7 text-[#71838a]">{confirmation.message}</p><div className="mt-7 rounded-2xl bg-[#f7f8f4] p-5 text-left"><p className="text-[10px] font-bold uppercase tracking-widest text-[#93a099]">Your booking reference</p><p className="mt-2 break-all text-lg font-semibold tracking-wide text-[#315767]">{confirmation.reference}</p><div className="mt-4 flex items-center justify-between text-sm"><span className="text-[#829196]">Package total</span><strong className="text-[#315767]">{formatNaira(confirmation.totalKobo)}</strong></div></div><p className="mt-5 text-xs leading-6 text-[#879895]">Please keep this reference. Your preferred date has been recorded. Our team will follow up with you to finalise the session schedule.</p><Link to="/" className="mt-7 inline-flex rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">Return to website</Link></section></main>;
  if (!packageItem) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-5 text-center"><div><h1 className="font-serif text-3xl text-[#254f62]">Package unavailable</h1><p className="mt-3 text-sm text-[#71838a]">This package may have been updated or temporarily removed.</p><Link to="/#packages" className="mt-6 inline-flex rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">View available packages</Link></div></main>;

  return <main className="min-h-screen bg-[#f7f5ef] text-[#254f62]">
    <header className="border-b border-[#e5e8e2] bg-[#fbfaf6]"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8"><BrandMark/><Link to="/#packages" className="text-xs font-semibold text-[#526f7b] hover:text-[#a17a43]">← Back to packages</Link></div></header>
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12 lg:py-12">
      <aside className="h-fit overflow-hidden rounded-[1.75rem] border border-[#e3e9e2] bg-white lg:sticky lg:top-8"><div className="h-64 bg-[#e8eee9] sm:h-80">{packageItem.imageUrl && <img src={packageItem.imageUrl} alt={packageItem.name} className="h-full w-full object-cover"/>}</div><div className="p-6 sm:p-7"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9a845e]">{packageItem.category}</p><h1 className="mt-3 font-serif text-3xl text-[#254f62]">{packageItem.name}</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">{packageItem.longDescription}</p><div className="mt-6 border-t border-[#edf0eb] pt-5">{hasActivePromotion && <p className="text-sm text-[#9aa5a0] line-through">{formatNaira(packageItem.priceKobo)}</p>}<p className="mt-1 text-2xl font-semibold text-[#254f62]">{formatNaira(packagePrice)}</p>{hasActivePromotion && packageItem.discountLabel && <span className="mt-2 inline-flex rounded-full bg-[#fff1df] px-3 py-1 text-[10px] font-bold text-[#9b6c31]">{packageItem.discountLabel}</span>}</div><div className="mt-5 space-y-2">{packageItem.features.map((feature) => <p key={feature} className="flex gap-2 text-xs leading-5 text-[#6f8283]"><span className="text-[#b58b4d]">✓</span>{feature}</p>)}</div></div></aside>

      <section className="rounded-[1.75rem] border border-[#e3e9e2] bg-white p-5 sm:p-8"><div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a17c4e]">Let's plan your session</p><h2 className="mt-3 font-serif text-3xl text-[#254f62]">Complete your booking</h2><p className="mt-3 text-sm leading-7 text-[#71838a]">Add your details to complete your booking. Our team will follow up with you about the session arrangements.</p></div>
        {error && <div role="alert" className="mt-5 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]">{error}</div>}
        <form onSubmit={(event) => void submitBooking(event)} className="mt-7 space-y-7">
          <div><h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[#78908a]">Your details</h3><div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="First name" value={firstName} onChange={setFirstName} required/><Field label="Last name" value={lastName} onChange={setLastName} required/><Field label="Email address" value={email} onChange={setEmail} type="email" required={paymentPlan !== 'PAY_LATER' && paymentMethod === 'PAYSTACK'} placeholder="you@example.com"/><Field label="Phone / WhatsApp number" value={phone} onChange={setPhone} type="tel" required placeholder="e.g. 080…"/></div></div>
          <div><h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[#78908a]">Your session</h3><div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label="Preferred date" value={preferredDate} onChange={setPreferredDate} type="date" min={today} required/><div className="sm:col-span-2"><label className="block text-xs font-semibold text-[#526e70]">Additional details<textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Tell us about your preferred style, event details, number of people or anything we should know." className="mt-2 w-full resize-y rounded-xl border border-[#dfe7df] bg-white px-4 py-3 text-sm font-normal leading-6 text-[#315564] outline-none transition placeholder:text-[#a4b1ae] focus:border-[#8cae9d] focus:ring-4 focus:ring-[#e7f0e9]"/></label></div></div></div>
          <div><div className="flex items-center justify-between gap-3"><h3 className="text-xs font-bold uppercase tracking-[0.15em] text-[#78908a]">Payment preference</h3><span className="text-[10px] text-[#95a19a]">Choose how to pay</span></div><div className="mt-4 grid gap-3">
            {immediatePaymentAvailable && <>
              <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${paymentPlan === 'PAY_IN_FULL_NOW' ? 'border-[#7da18c] bg-[#f3f8f2]' : 'border-[#e4eae3] hover:bg-[#fbfcf9]'}`}><input type="radio" name="paymentPlan" value="PAY_IN_FULL_NOW" checked={paymentPlan === 'PAY_IN_FULL_NOW'} onChange={() => setPaymentPlan('PAY_IN_FULL_NOW')} className="mt-1 accent-[#44775f]"/><span className="flex-1"><strong className="block text-sm text-[#315767]">Pay in full now</strong><span className="mt-1 block text-xs text-[#819198]">Pay {formatNaira(packagePrice)} now using your selected payment method.</span></span></label>
              {packageItem.paymentPolicy !== 'FULL_PAYMENT' && <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${paymentPlan === 'PAY_DEPOSIT_NOW' ? 'border-[#7da18c] bg-[#f3f8f2]' : 'border-[#e4eae3] hover:bg-[#fbfcf9]'}`}><input type="radio" name="paymentPlan" value="PAY_DEPOSIT_NOW" checked={paymentPlan === 'PAY_DEPOSIT_NOW'} onChange={() => setPaymentPlan('PAY_DEPOSIT_NOW')} className="mt-1 accent-[#44775f]"/><span className="flex-1"><strong className="block text-sm text-[#315767]">Pay a deposit now</strong><span className="mt-1 block text-xs text-[#819198]">Pay {packageItem.depositPercentage}% ({formatNaira(depositAmount)}) now; settle the balance later.</span></span></label>}
            </>}
            {paymentPlan !== 'PAY_LATER' && immediatePaymentAvailable && <div className="mt-2 rounded-xl border border-[#e4eae3] p-4"><p className="text-xs font-bold text-[#526e70]">Payment method</p><div className="mt-3 grid gap-3 sm:grid-cols-2">{paystackEnabled && <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${paymentMethod === 'PAYSTACK' ? 'border-[#7da18c] bg-[#f3f8f2]' : 'border-[#e4eae3]'}`}><input type="radio" name="paymentMethod" checked={paymentMethod === 'PAYSTACK'} onChange={() => setPaymentMethod('PAYSTACK')} className="mt-1"/><span><strong className="block text-xs">Paystack</strong><span className="mt-1 block text-[10px] text-[#819198]">Secure online checkout</span></span></label>}{bankTransferEnabled && <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${paymentMethod === 'BANK_TRANSFER' ? 'border-[#7da18c] bg-[#f3f8f2]' : 'border-[#e4eae3]'}`}><input type="radio" name="paymentMethod" checked={paymentMethod === 'BANK_TRANSFER'} onChange={() => setPaymentMethod('BANK_TRANSFER')} className="mt-1"/><span><strong className="block text-xs">Manual bank transfer</strong><span className="mt-1 block text-[10px] text-[#819198]">Transfer to the studio and upload your receipt</span></span></label>}</div></div>}
            {canPayLater && <label className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${paymentPlan === 'PAY_LATER' ? 'border-[#7da18c] bg-[#f3f8f2]' : 'border-[#e4eae3] hover:bg-[#fbfcf9]'}`}><input type="radio" name="paymentPlan" value="PAY_LATER" checked={paymentPlan === 'PAY_LATER'} onChange={() => setPaymentPlan('PAY_LATER')} className="mt-1 accent-[#44775f]"/><span className="flex-1"><strong className="block text-sm text-[#315767]">Pay later</strong><span className="mt-1 block text-xs text-[#819198]">Submit your booking now. The studio will follow up with you about payment and session arrangements.</span></span></label>}
            {!immediatePaymentAvailable && canPayLater && <p className="rounded-xl bg-[#f8f5ee] p-3 text-xs leading-6 text-[#8a7756]">Online payment is being configured. You can complete your booking now and the studio will follow up with payment instructions.</p>}
            {!hasPaymentOption && <p className="rounded-xl border border-[#eed8d0] bg-[#fff6f2] p-4 text-xs leading-6 text-[#a85f4e]">This package currently requires online payment, but secure checkout is not configured. Please contact the studio to complete your booking.</p>}
          </div></div>
          <label className="flex items-start gap-3 text-xs leading-6 text-[#71838a]"><input type="checkbox" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} className="mt-1 accent-[#44775f]"/><span>I understand that my selected date is my preferred date. The studio will follow up with me to finalise the session arrangements.</span></label>
          <div className="rounded-xl bg-[#f7f8f4] p-4"><div className="flex items-center justify-between text-xs text-[#829196]"><span>Package total</span><strong className="text-sm text-[#315767]">{formatNaira(packagePrice)}</strong></div>{paymentPlan === 'PAY_DEPOSIT_NOW' && <div className="mt-2 flex items-center justify-between text-xs text-[#829196]"><span>Due now</span><strong className="text-sm text-[#315767]">{formatNaira(depositAmount)}</strong></div>}<p className="mt-3 text-[10px] leading-5 text-[#91a09a]">Any active package promotion is already reflected in this price. The studio server recalculates the amount before secure checkout.</p></div>
          <button type="submit" disabled={submitting || !termsAccepted || !hasPaymentOption || !availablePaymentPlans.includes(paymentPlan)} className="w-full rounded-full bg-[#315c6e] px-6 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#396a7b] disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Submitting booking…' : !hasPaymentOption ? 'Contact the studio' : paymentPlan === 'PAY_LATER' ? 'Submit booking' : 'Continue to secure payment'}</button>
          <p className="text-center text-[10px] leading-5 text-[#97a29c]">Your contact details are used to manage your booking and communicate important session updates. Paystack checkout and manual bank transfers are handled through their respective secure flows.</p>
        </form>
      </section>
    </div>
    <WhatsAppButton message={`Hello Obest Photo Studio. I have a question about ${packageItem.name}.`}/>
  </main>;
}
