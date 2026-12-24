import { useEffect, useState } from 'react';
import { manualTransfersApi, type ManualTransferReceipt } from '../lib/manual-transfers.api';

const formatNaira = (kobo: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(kobo / 100);
const formatDate = (value: string) => new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export function StaffManualTransfersPage() {
  const [receipts, setReceipts] = useState<ManualTransferReceipt[]>([]);
  const [filter, setFilter] = useState('SUBMITTED');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true); setError('');
    try { const response = await manualTransfersApi.listReceipts(filter); setReceipts(response.data); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not load transfer receipts.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, [filter]);

  async function openReceipt(receipt: ManualTransferReceipt) {
    setError('');
    try {
      const response = await manualTransfersApi.receiptFile(receipt.id);
      window.open(response.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not open the receipt.'); }
  }

  async function decide(receipt: ManualTransferReceipt, decision: 'APPROVE' | 'REJECT') {
    setBusyId(receipt.id); setError(''); setNotice('');
    try {
      if (decision === 'APPROVE') {
        await manualTransfersApi.review(receipt.id, { decision: 'APPROVE' });
        setNotice(`Payment ${receipt.payment.reference} has been verified and credited to booking ${receipt.payment.booking.reference}.`);
      } else {
        if (rejectionReason.trim().length < 3) { setError('Provide a reason for rejecting this receipt.'); return; }
        await manualTransfersApi.review(receipt.id, { decision: 'REJECT', rejectionReason: rejectionReason.trim() });
        setNotice(`Receipt for ${receipt.payment.booking.reference} was rejected. The customer can submit another receipt.`);
        setRejectingId(null); setRejectionReason('');
      }
      await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not process this receipt.'); }
    finally { setBusyId(null); }
  }

  return <main className="min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10">
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div><p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">Payments · Manual bank transfer</p><h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">Transfer receipts</h1><p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">Review customer-submitted receipts against the actual credit received in the studio bank account. A receipt upload alone never confirms payment.</p></div>
        <button type="button" onClick={() => void load()} disabled={loading} className="w-fit rounded-full border border-[#d6dfdc] bg-white px-5 py-3 text-xs font-semibold disabled:opacity-50">{loading ? 'Refreshing…' : 'Refresh receipts'}</button>
      </div>
      {error && <p role="alert" className="mt-6 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs text-[#a85f4e]">{error}</p>}
      {notice && <p role="status" className="mt-6 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] px-4 py-3 text-xs text-[#47745c]">{notice}</p>}
      <div className="mt-7 flex flex-col gap-3 rounded-2xl border border-[#e2e8e1] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-semibold">Receipt review queue</p><p className="mt-1 text-xs text-[#829196]">Open the private receipt before deciding.</p></div>
        <select value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-xl border border-[#e2e8e1] bg-white px-4 py-3 text-sm"><option value="SUBMITTED">Awaiting review</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="ALL">All receipts</option></select>
      </div>
      {loading ? <p className="py-20 text-center text-sm text-[#829196]">Loading receipts…</p> : receipts.length === 0 ? <div className="mt-6 rounded-2xl border border-dashed border-[#d9e3da] bg-white p-12 text-center"><p className="font-serif text-xl text-[#315767]">No receipts in this view</p><p className="mt-2 text-sm text-[#829196]">New customer submissions will appear here.</p></div> : <div className="mt-6 space-y-4">
        {receipts.map((receipt) => <article key={receipt.id} className="rounded-[1.5rem] border border-[#e2e8e1] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
            <div><div className="flex flex-wrap items-center gap-2"><span className="text-[10px] font-bold uppercase tracking-widest text-[#9a7c4f]">{receipt.payment.booking.reference}</span><span className={`rounded-full px-3 py-1 text-[10px] font-bold ${receipt.status === 'SUBMITTED' ? 'bg-[#fff4dd] text-[#967233]' : receipt.status === 'APPROVED' ? 'bg-[#edf5ed] text-[#47745c]' : 'bg-[#fff1ed] text-[#a85f4e]'}`}>{receipt.status.replaceAll('_', ' ')}</span></div><h2 className="mt-2 text-lg font-semibold text-[#315767]">{receipt.payment.booking.client.firstName} {receipt.payment.booking.client.lastName ?? ''}</h2><p className="mt-1 text-xs text-[#829196]">{receipt.payment.booking.client.phone ?? 'No phone'} · {receipt.payment.booking.client.email ?? 'No email'}</p></div>
            <div className="text-left lg:text-right"><p className="text-[10px] uppercase tracking-widest text-[#91a09a]">Payment amount</p><p className="mt-1 text-2xl font-semibold text-[#254f62]">{formatNaira(receipt.payment.amountKobo)}</p><p className="mt-1 text-[10px] text-[#829196]">{receipt.payment.reference}</p></div>
          </div>
          <div className="mt-5 grid gap-3 rounded-xl bg-[#f8f9f5] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="text-[#91a09a]">Customer says transferred</p><strong className="mt-1 block">{receipt.transferAmountKobo ? formatNaira(receipt.transferAmountKobo) : 'Not provided'}</strong></div>
            <div><p className="text-[#91a09a]">Transfer date</p><strong className="mt-1 block">{receipt.transferDate ? formatDate(receipt.transferDate) : 'Not provided'}</strong></div>
            <div><p className="text-[#91a09a]">Transfer reference</p><strong className="mt-1 block break-all">{receipt.transferReference || 'Not provided'}</strong></div>
            <div><p className="text-[#91a09a]">Receipt submitted</p><strong className="mt-1 block">{formatDate(receipt.createdAt)}</strong></div>
          </div>
          {receipt.customerNote && <p className="mt-3 text-xs leading-6 text-[#71838a]">Customer note: {receipt.customerNote}</p>}
          {receipt.rejectionReason && <p className="mt-3 text-xs leading-6 text-[#a85f4e]">Rejection reason: {receipt.rejectionReason}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void openReceipt(receipt)} className="rounded-full border border-[#d6dfdc] px-4 py-2.5 text-xs font-semibold">View private receipt · {receipt.originalFileName}</button>
            {receipt.status === 'SUBMITTED' && <>
              <button type="button" disabled={busyId === receipt.id} onClick={() => void decide(receipt, 'APPROVE')} className="rounded-full bg-[#315c6e] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{busyId === receipt.id ? 'Processing…' : 'Verify funds received'}</button>
              <button type="button" disabled={busyId === receipt.id} onClick={() => { setRejectingId(rejectingId === receipt.id ? null : receipt.id); setRejectionReason(''); }} className="rounded-full border border-[#eed8d0] px-5 py-2.5 text-xs font-semibold text-[#a85f4e]">Reject receipt</button>
            </>}
          </div>
          {rejectingId === receipt.id && <div className="mt-4 rounded-xl border border-[#eed8d0] bg-[#fffaf8] p-4"><label className="block text-xs font-semibold text-[#815e53]">Reason for rejection<textarea value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} rows={3} maxLength={500} placeholder="For example: the transfer has not appeared in the studio account." className="mt-2 w-full rounded-xl border border-[#eadbd5] bg-white px-4 py-3 text-sm outline-none focus:border-[#bd8d7d]" /></label><div className="mt-3 flex gap-2"><button type="button" disabled={busyId === receipt.id} onClick={() => void decide(receipt, 'REJECT')} className="rounded-full bg-[#a85f4e] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50">Confirm rejection</button><button type="button" onClick={() => setRejectingId(null)} className="rounded-full border border-[#eadbd5] px-5 py-2.5 text-xs">Cancel</button></div></div>}
          <p className="mt-4 text-[10px] leading-5 text-[#99a49d]">Only approve after confirming the credit in the actual bank account. Do not rely on the uploaded image or screenshot as proof of receipt.</p>
        </article>)}
      </div>}
    </div>
  </main>;
}
