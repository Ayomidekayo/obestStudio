import { useEffect, useState, type FormEvent } from 'react';
import { manualTransfersApi } from '../lib/manual-transfers.api';

export function StaffBankTransferSettingsPage() {
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [instructions, setInstructions] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    manualTransfersApi.staffSettings().then((response) => {
      if (!active) return;
      const value = response.data;
      setBankName(value.bankName); setAccountName(value.accountName); setAccountNumber(value.accountNumber);
      setInstructions(value.instructions ?? ''); setEnabled(value.enabled);
    }).catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Could not load bank details.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await manualTransfersApi.updateSettings({ bankName, accountName, accountNumber, instructions, enabled });
      setNotice('Bank-transfer details saved successfully.');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save bank-transfer details.'); }
    finally { setSaving(false); }
  }

  return <main className="min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10"><div className="mx-auto max-w-3xl">
    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">Payment configuration</p><h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">Bank-transfer details</h1><p className="mt-3 text-sm leading-7 text-[#71838a]">These details are displayed to customers who choose manual bank transfer. Changes apply to new payment instructions; existing payment links retain the bank details supplied when they were created.</p>
    {error && <p role="alert" className="mt-6 rounded-xl bg-[#fff6f2] p-3 text-xs text-[#a85f4e]">{error}</p>}{notice && <p role="status" className="mt-6 rounded-xl bg-[#f1f8f1] p-3 text-xs text-[#47745c]">{notice}</p>}
    {loading ? <p className="py-20 text-center text-sm text-[#829196]">Loading settings…</p> : <form onSubmit={(event) => void submit(event)} className="mt-7 space-y-5 rounded-[1.5rem] border border-[#e2e8e1] bg-white p-6 sm:p-8">
      <label className="block text-xs font-semibold">Bank name<input required value={bankName} onChange={(event) => setBankName(event.target.value)} placeholder="e.g. First Bank" className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm font-normal" /></label>
      <label className="block text-xs font-semibold">Account name<input required value={accountName} onChange={(event) => setAccountName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm font-normal" /></label>
      <label className="block text-xs font-semibold">10-digit account number<input required inputMode="numeric" maxLength={10} pattern="[0-9]{10}" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, '').slice(0, 10))} className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm font-normal" /></label>
      <label className="block text-xs font-semibold">Customer instructions (optional)<textarea rows={4} maxLength={1000} value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Please use your booking reference as the transfer narration." className="mt-2 w-full rounded-xl border border-[#dfe7df] px-4 py-3 text-sm font-normal" /></label>
      <label className="flex items-start gap-3 rounded-xl bg-[#f7f8f4] p-4 text-sm"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} className="mt-1" /><span><strong>Enable manual bank transfer</strong><span className="mt-1 block text-xs leading-5 text-[#829196]">When disabled, customers will not be offered manual bank transfer for new bookings.</span></span></label>
      <button disabled={saving} className="rounded-full bg-[#315c6e] px-6 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save bank details'}</button>
    </form>}
  </div></main>;
}
