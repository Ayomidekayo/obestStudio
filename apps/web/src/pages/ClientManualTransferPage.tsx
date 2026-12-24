import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { manualTransfersApi, uploadReceiptToCloudinary, type PublicManualTransferDetails } from '../lib/manual-transfers.api';

const formatNaira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(kobo / 100);
const today = new Date().toISOString().slice(0, 10);

export function ClientManualTransferPage() {
  const location = useLocation();
  // Store the bearer capability in the URL fragment so browsers do not send it
  // in HTTP Referer headers when the page uploads directly to Cloudinary.
  const token = location.hash.slice(1);
  const [details, setDetails] = useState<PublicManualTransferDetails | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [amount, setAmount] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [transferDate, setTransferDate] = useState(today);
  const [customerNote, setCustomerNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function refresh() {
    const response = await manualTransfersApi.publicDetails(token);
    setDetails(response.data);
    setAmount((response.data.amountKobo / 100).toString());
  }

  useEffect(() => {
    let active = true;
    if (!token) { setError('This transfer link is invalid or incomplete.'); setLoading(false); return () => { active = false; }; }
    manualTransfersApi.publicDetails(token).then((response) => {
      if (!active) return;
      setDetails(response.data);
      setAmount((response.data.amountKobo / 100).toString());
    }).catch((caught) => {
      if (active) setError(caught instanceof Error ? caught.message : 'This payment link is unavailable.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(''); setNotice('');
    if (!file || !details) { setError('Select your transfer receipt first.'); return; }
    const amountKobo = Math.round(Number(amount) * 100);
    if (!Number.isFinite(amountKobo) || amountKobo !== details.amountKobo) {
      setError(`Enter the exact amount due: ${formatNaira(details.amountKobo)}.`); return;
    }
    setSubmitting(true);
    try {
      const intentResponse = await manualTransfersApi.createUploadIntent(token, {
        fileName: file.name, mimeType: file.type, sizeBytes: file.size,
      });
      await uploadReceiptToCloudinary(intentResponse.data, file);
      const result = await manualTransfersApi.completeUpload(token, intentResponse.data.receiptId, {
        transferAmountKobo: amountKobo,
        ...(transferReference.trim() ? { transferReference: transferReference.trim() } : {}),
        ...(transferDate ? { transferDate: new Date(`${transferDate}T12:00:00`).toISOString() } : {}),
        ...(customerNote.trim() ? { customerNote: customerNote.trim() } : {}),
      });
      setNotice(result.data.message);
      setFile(null);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'We could not submit your receipt. Please try again.');
      await refresh().catch(() => undefined);
    } finally { setSubmitting(false); }
  }

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef]"><p className="text-sm text-[#829196]">Loading transfer details…</p></main>;
  if (!details) return <main className="grid min-h-screen place-items-center bg-[#f7f5ef] px-4"><div className="max-w-md rounded-2xl bg-white p-7 text-center"><h1 className="font-serif text-2xl text-[#254f62]">Transfer link unavailable</h1><p className="mt-3 text-sm text-[#71838a]">{error || 'Please contact the studio for a new payment link.'}</p><Link to="/" className="mt-6 inline-flex rounded-full bg-[#315c6e] px-5 py-3 text-sm text-white">Return to website</Link></div></main>;

  const latestStatus = details.latestReceipt?.status;
  const isPaid = details.paymentStatus === 'SUCCESS';
  const awaitingReview = latestStatus === 'SUBMITTED';
  const bank = details.bankTransfer;

  return <main className="min-h-screen bg-[#f7f5ef] px-4 py-10 text-[#254f62]">
    <section className="mx-auto max-w-2xl rounded-[1.75rem] border border-[#e3e9e2] bg-white p-6 shadow-sm sm:p-9">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a17c4e]">Obest Photo Studio · Manual transfer</p>
      <h1 className="mt-3 font-serif text-3xl">Complete your bank transfer</h1>
      <p className="mt-3 text-sm leading-7 text-[#71838a]">Booking reference: <strong className="text-[#315767]">{details.bookingReference}</strong></p>
      <div className="mt-6 rounded-2xl bg-[#f7f8f4] p-5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-[#8a9a91]">Amount due</p>
        <p className="mt-2 text-3xl font-semibold">{formatNaira(details.amountKobo)}</p>
        {bank.enabled && <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
          <div><span className="block text-[10px] uppercase tracking-wider text-[#91a09a]">Bank</span><strong>{bank.bankName}</strong></div>
          <div><span className="block text-[10px] uppercase tracking-wider text-[#91a09a]">Account name</span><strong>{bank.accountName}</strong></div>
          <div className="sm:col-span-2"><span className="block text-[10px] uppercase tracking-wider text-[#91a09a]">Account number</span><div className="mt-1 flex items-center justify-between gap-3"><strong className="text-xl tracking-wider">{bank.accountNumber}</strong><button type="button" onClick={() => void navigator.clipboard?.writeText(bank.accountNumber ?? '')} className="rounded-full border border-[#d9e4dc] px-3 py-2 text-xs font-semibold">Copy</button></div></div>
        </div>}
        {bank.instructions && <p className="mt-4 border-t border-[#e6ece5] pt-4 text-xs leading-6 text-[#71838a]">{bank.instructions}</p>}
      </div>

      {isPaid ? <div className="mt-6 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] p-4 text-sm text-[#47745c]">This payment has been verified by the studio. Thank you.</div>
        : awaitingReview ? <div className="mt-6 rounded-xl border border-[#eadfbe] bg-[#fffaf0] p-4 text-sm leading-6 text-[#8c713b]">Your receipt has been received and is awaiting verification. The studio will confirm the payment after checking its bank account.</div>
        : details.latestReceipt?.status === 'REJECTED' ? <div className="mt-6 rounded-xl border border-[#eed8d0] bg-[#fff6f2] p-4 text-sm leading-6 text-[#a85f4e]">The previous receipt was not accepted. Reason: {details.latestReceipt.rejectionReason || 'Please contact the studio.'} You can submit a new receipt below.</div> : null}

      {!isPaid && !awaitingReview && details.canUploadReceipt && <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-[#78908a]">Upload transfer receipt</h2>
        {error && <p role="alert" className="rounded-xl bg-[#fff6f2] p-3 text-xs text-[#a85f4e]">{error}</p>}
        {notice && <p role="status" className="rounded-xl bg-[#f1f8f1] p-3 text-xs text-[#47745c]">{notice}</p>}
        <label className="block text-xs font-semibold">Receipt file <span className="font-normal text-[#829196]">(JPG, PNG, WebP or PDF · up to 8 MB)</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-xl border border-[#dfe7df] p-3 text-sm" /></label>
        <label className="block text-xs font-semibold">Amount transferred (₦)<input value={amount} onChange={(event) => setAmount(event.target.value)} type="number" min="1" step="0.01" required className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm" /></label>
        <label className="block text-xs font-semibold">Bank transfer reference (optional)<input value={transferReference} onChange={(event) => setTransferReference(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm" /></label>
        <label className="block text-xs font-semibold">Date transferred<input value={transferDate} max={today} onChange={(event) => setTransferDate(event.target.value)} type="date" className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm" /></label>
        <label className="block text-xs font-semibold">Additional note (optional)<textarea value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} rows={3} maxLength={500} className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm" /></label>
        <button disabled={submitting || !file} className="w-full rounded-full bg-[#315c6e] px-6 py-4 text-sm font-semibold text-white disabled:opacity-50">{submitting ? 'Submitting receipt…' : 'Submit receipt for verification'}</button>
        <p className="text-[10px] leading-5 text-[#97a29c]">Your receipt is stored privately. Uploading it does not mark the payment as complete. The studio will verify the actual bank transaction before confirming payment.</p>
      </form>}
      {!isPaid && !awaitingReview && !details.canUploadReceipt && <p className="mt-6 text-sm leading-6 text-[#71838a]">This payment is not currently accepting a receipt. Please contact the studio for assistance.</p>}
      <Link to="/" className="mt-8 inline-flex text-xs font-semibold text-[#526f7b]">← Return to website</Link>
    </section>
  </main>;
}
