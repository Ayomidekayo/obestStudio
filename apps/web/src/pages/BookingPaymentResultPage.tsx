import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { bookingsApi, type PaymentVerification } from '../lib/bookings.api';
import { BrandMark } from '../components/BrandMark';

export function BookingPaymentResultPage() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get('reference') || searchParams.get('trxref') || '';
  const [result, setResult] = useState<PaymentVerification | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!reference) { setError('We could not find a payment reference.'); setLoading(false); return; }
    bookingsApi.verifyPayment(reference).then((response) => {
      if (active) setResult(response.data);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : 'We could not verify the payment.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reference]);

  return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-4 py-12"><section className="w-full max-w-xl rounded-[2rem] border border-[#e3e9e2] bg-white p-7 text-center shadow-sm sm:p-10"><BrandMark compact/>
    {loading ? <><div className="mx-auto mt-9 h-10 w-10 animate-spin rounded-full border-2 border-[#dce7dd] border-t-[#315c6e]"/><h1 className="mt-6 font-serif text-3xl text-[#254f62]">Verifying your payment</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">Please keep this page open while we confirm the transaction securely with Paystack.</p></> : error ? <><h1 className="mt-8 font-serif text-3xl text-[#254f62]">Payment verification needs attention</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">{error}</p><p className="mt-4 text-xs text-[#879895]">Keep your payment reference: {reference || 'not available'}.</p></> : result?.success ? <><div className="mx-auto mt-8 grid h-14 w-14 place-items-center rounded-full bg-[#edf5ed] text-2xl text-[#4d805e]">✓</div><h1 className="mt-6 font-serif text-3xl text-[#254f62]">Payment confirmed</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">Your payment has been verified. The studio will still review your preferred date and confirm the booking.</p><div className="mt-6 rounded-xl bg-[#f7f8f4] p-4 text-left"><p className="text-[10px] font-bold uppercase tracking-widest text-[#93a099]">Booking reference</p><p className="mt-2 break-all font-semibold text-[#315767]">{result.bookingReference}</p><p className="mt-3 text-xs text-[#71838a]">Payment status: {result.paymentStatus.replaceAll('_', ' ')}</p></div></> : <><h1 className="mt-8 font-serif text-3xl text-[#254f62]">Payment is not confirmed yet</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">{result?.message || 'Paystack has not confirmed this payment. No booking service will be released until it is verified.'}</p><p className="mt-4 text-xs text-[#879895]">Booking reference: {result?.bookingReference ?? 'Check your booking confirmation email or contact the studio.'}</p></>}
    <Link to="/" className="mt-8 inline-flex rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white">Return to website</Link>
  </section></main>;
}
