import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  editingReviewApi,
  type EditingReviewAssignment,
  type EditingReviewQueueItem,
  type EditingReviewPhotoItem,
} from '../lib/editing-review.api';

const pageClass = 'min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10';

type ReviewTab = 'SUBMITTED_FOR_REVIEW' | 'REVISION_REQUESTED' | 'APPROVED' | 'READY_FOR_DELIVERY';
type ReviewAction = 'approve' | 'revision' | null;

const tabs: Array<{ id: ReviewTab; label: string; description: string }> = [
  { id: 'SUBMITTED_FOR_REVIEW', label: 'Awaiting review', description: 'Submitted by the editing team' },
  { id: 'REVISION_REQUESTED', label: 'Under revision', description: 'Returned for further changes' },
  { id: 'APPROVED', label: 'Approved', description: 'Approved by an authorised reviewer' },
  { id: 'READY_FOR_DELIVERY', label: 'Ready for delivery', description: 'Prepared for the customer delivery stage' },
];

function formatDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(status: string) {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function editorName(task: Pick<EditingReviewQueueItem, 'assignedTo'>) {
  return `${task.assignedTo.firstName} ${task.assignedTo.lastName}`.trim();
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    SUBMITTED_FOR_REVIEW: 'bg-[#fff4df] text-[#966b2e]',
    REVISION_REQUESTED: 'bg-[#fff0ed] text-[#a45e4d]',
    APPROVED: 'bg-[#edf6ef] text-[#47745a]',
    READY_FOR_DELIVERY: 'bg-[#eaf2f5] text-[#426b7d]',
  };
  return <span className={`inline-flex rounded-full px-3 py-1.5 text-[10px] font-semibold ${styles[status] ?? 'bg-[#f1efe8] text-[#6f8184]'}`}>{statusLabel(status)}</span>;
}

export function StaffEditingReviewPage() {
  const [queue, setQueue] = useState<EditingReviewQueueItem[]>([]);
  const [selected, setSelected] = useState<EditingReviewAssignment | null>(null);
  const [activeTab, setActiveTab] = useState<ReviewTab>('SUBMITTED_FOR_REVIEW');
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionModal, setActionModal] = useState<ReviewAction>(null);
  const [actionItem, setActionItem] = useState<EditingReviewPhotoItem | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');

  async function loadQueue(keepSelection = true) {
    setLoading(true);
    setError('');
    try {
      const response = await editingReviewApi.listQueue();
      setQueue(response.data);
      if (keepSelection && selected) {
        const stillPresent = response.data.some((item) => item.id === selected.id);
        if (stillPresent) {
          const detail = await editingReviewApi.getAssignment(selected.id);
          setSelected(detail.data);
        } else {
          setSelected(null);
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the editing review queue.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQueue(false);
  }, []);

  async function openAssignment(assignmentId: string) {
    setDetailLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await editingReviewApi.getAssignment(assignmentId);
      setSelected(response.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open this editing assignment.');
    } finally {
      setDetailLoading(false);
    }
  }

  const counts = useMemo(() => {
    const result: Record<ReviewTab, number> = {
      SUBMITTED_FOR_REVIEW: 0,
      REVISION_REQUESTED: 0,
      APPROVED: 0,
      READY_FOR_DELIVERY: 0,
    };
    for (const item of queue) result[item.status as ReviewTab] += 1;
    return result;
  }, [queue]);

  const filteredQueue = useMemo(
    () => queue.filter((item) => item.status === activeTab),
    [queue, activeTab],
  );

  const submittedPhotoCount = selected?.items.length ?? 0;
  const editedPhotoCount = selected?.items.filter((item) => item.currentRevision).length ?? 0;
  const canReview = selected?.status === 'SUBMITTED_FOR_REVIEW';

  function openAction(action: Exclude<ReviewAction, null>, item: EditingReviewPhotoItem) {
    setReviewNotes('');
    setError('');
    setActionItem(item);
    setActionModal(action);
  }

  async function submitReviewAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !actionModal || !actionItem || saving) return;
    if (actionModal === 'revision' && reviewNotes.trim().length < 5) {
      setError('Please explain the changes required before returning this assignment.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    const assignmentId = selected.id;
    try {
      if (actionModal === 'approve') {
        const result = await editingReviewApi.approvePhoto(assignmentId, actionItem.id, reviewNotes);
        setNotice(result.data.assignmentStatus === 'APPROVED'
          ? `${actionItem.photo.originalFileName} was approved. Every photograph in this assignment is now approved.`
          : result.data.assignmentStatus === 'REVISION_REQUESTED'
            ? `${actionItem.photo.originalFileName} was approved. The review round is complete; the remaining requested photographs have been returned for revision.`
            : `${actionItem.photo.originalFileName} was approved. The other submitted photographs remain in the review queue.`);
        if (result.data.assignmentStatus === 'APPROVED') setActiveTab('APPROVED');
        if (result.data.assignmentStatus === 'REVISION_REQUESTED') setActiveTab('REVISION_REQUESTED');
      } else {
        const result = await editingReviewApi.requestPhotoRevision(assignmentId, actionItem.id, reviewNotes);
        setNotice(result.data.assignmentStatus === 'REVISION_REQUESTED'
          ? `Revision recorded for ${actionItem.photo.originalFileName}. The review round is complete; the assigned staff member can now see all revision instructions in My Editing Tasks.`
          : `Revision recorded for ${actionItem.photo.originalFileName}. Other submitted photographs remain in the Secretary review queue.`);
        if (result.data.assignmentStatus === 'REVISION_REQUESTED') setActiveTab('REVISION_REQUESTED');
      }
      setActionModal(null);
      setActionItem(null);
      await loadQueue(false);
      const refreshed = await editingReviewApi.getAssignment(assignmentId);
      setSelected(refreshed.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The review decision could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={pageClass}>
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">Photo production · Quality control</p>
            <h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">Editing Review</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">
              Inspect each finished photograph beside its original proof. Approve individual images or send only the images needing changes back with clear instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadQueue()}
            disabled={loading || detailLoading || saving}
            className="inline-flex w-fit items-center gap-2 rounded-full border border-[#d8e1dc] bg-white px-5 py-3 text-xs font-semibold text-[#315767] shadow-sm transition hover:border-[#a8b9ad] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            {loading ? 'Refreshing…' : 'Refresh queue'}
          </button>
        </header>

        <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-2xl border p-4 text-left transition ${activeTab === tab.id ? 'border-[#b6a17d] bg-[#fffdf8] shadow-[0_8px_24px_rgba(55,76,67,0.06)]' : 'border-[#e8e4d8] bg-white hover:border-[#d1d9d0]'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#536f76]">{tab.label}</span>
                <span className="text-2xl font-semibold tabular-nums text-[#254f62]">{counts[tab.id]}</span>
              </div>
              <p className="mt-1 text-[10px] text-[#91a09d]">{tab.description}</p>
            </button>
          ))}
        </section>

        {error && (
          <div role="alert" className="mb-5 rounded-xl border border-[#eed8d0] bg-[#fff6f2] px-4 py-3 text-xs leading-5 text-[#a45e4d]">{error}</div>
        )}
        {notice && (
          <div role="status" className="mb-5 rounded-xl border border-[#d8e8dc] bg-[#f1f8f1] px-4 py-3 text-xs leading-5 text-[#47745c]">{notice}</div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(320px,0.78fr)_minmax(0,1.65fr)]">
          <section className="overflow-hidden rounded-2xl border border-[#e8e4d8] bg-white">
            <div className="border-b border-[#eeeae1] px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl text-[#254f62]">{tabs.find((tab) => tab.id === activeTab)?.label}</h2>
                  <p className="mt-1 text-[10px] text-[#91a09d]">{filteredQueue.length} assignment{filteredQueue.length === 1 ? '' : 's'}</p>
                </div>
                <span className="rounded-full bg-[#f5f3ec] px-3 py-1 text-[10px] font-semibold text-[#71838a]">Latest activity</span>
              </div>
            </div>

            {loading ? (
              <div className="px-5 py-12 text-center text-xs text-[#829196]">Loading editing assignments…</div>
            ) : filteredQueue.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f6f5ef] text-[#8b9c93]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 13h8M8 17h6" strokeLinecap="round"/></svg>
                </span>
                <h3 className="mt-4 font-serif text-lg text-[#345563]">Nothing in this section</h3>
                <p className="mt-2 text-xs leading-5 text-[#91a09d]">Assignments will appear here when their review status changes.</p>
              </div>
            ) : (
              <div className="max-h-[780px] space-y-2 overflow-y-auto p-3">
                {filteredQueue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void openAssignment(item.id)}
                    className={`w-full rounded-xl border p-4 text-left transition ${selected?.id === item.id ? 'border-[#b6a17d] bg-[#fbfaf5]' : 'border-[#f0ede6] hover:border-[#cbd7d0] hover:bg-[#fdfdfa]'}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#315767]">{item.title}</p>
                        <p className="mt-1 text-[10px] font-medium text-[#9a835d]">{item.booking.reference}</p>
                      </div>
                      <StatusPill status={item.status} />
                    </div>
                    <p className="mt-3 truncate text-[11px] text-[#6f8589]">{item.booking.client.firstName} {item.booking.client.lastName ?? ''}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#91a09d]">
                      <span>{editorName(item)} · {item.photoCount} photo{item.photoCount === 1 ? '' : 's'}</span>
                      <span>{formatDate(item.submittedAt ?? item.approvedAt ?? item.assignedAt)}</span>
                    </div>
                    {item.latestReview?.decision === 'REVISION_REQUESTED' && item.latestReview.notes && (
                      <p className="mt-3 line-clamp-2 rounded-lg bg-[#fff4f0] px-3 py-2 text-[10px] leading-5 text-[#9f6758]">{item.latestReview.notes}</p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="min-w-0 rounded-2xl border border-[#e8e4d8] bg-white p-4 sm:p-6">
            {!selected ? (
              <div className="flex min-h-[440px] items-center justify-center text-center">
                <div className="max-w-sm px-4">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f5f3ec] text-[#81968c]">
                    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg>
                  </span>
                  <h2 className="mt-4 font-serif text-2xl text-[#315767]">Review an assignment</h2>
                  <p className="mt-2 text-xs leading-6 text-[#87989a]">Choose a submitted assignment to compare each edited photograph with its original watermarked proof.</p>
                </div>
              </div>
            ) : detailLoading ? (
              <div className="flex min-h-[440px] items-center justify-center text-xs text-[#829196]">Preparing secure review images…</div>
            ) : (
              <>
                <div className="flex flex-col justify-between gap-4 border-b border-[#eeeae1] pb-5 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#a17c4e]">{selected.booking.reference}</p>
                      <StatusPill status={selected.status} />
                    </div>
                    <h2 className="mt-2 font-serif text-2xl text-[#254f62]">{selected.title}</h2>
                    <p className="mt-2 text-xs text-[#71838a]">{selected.booking.client.firstName} {selected.booking.client.lastName ?? ''} · {selected.booking.packageNameSnapshot}</p>
                    <p className="mt-1 text-[10px] text-[#91a09d]">Assigned to {selected.assignedTo.firstName} {selected.assignedTo.lastName} · Submitted {formatDate(selected.submittedAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openAssignment(selected.id)}
                      disabled={detailLoading || saving}
                      className="rounded-full border border-[#d8e1dc] px-4 py-2.5 text-[10px] font-semibold text-[#536f76] hover:bg-[#f7f8f4] disabled:opacity-50"
                    >Refresh image links</button>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl bg-[#f7f5ef] px-4 py-3"><p className="text-[10px] text-[#87989a]">Photographs</p><p className="mt-1 text-lg font-semibold text-[#315767]">{submittedPhotoCount}</p></div>
                  <div className="rounded-xl bg-[#f7f5ef] px-4 py-3"><p className="text-[10px] text-[#87989a]">Edited versions</p><p className="mt-1 text-lg font-semibold text-[#315767]">{editedPhotoCount}</p></div>
                  <div className="rounded-xl bg-[#f7f5ef] px-4 py-3"><p className="text-[10px] text-[#87989a]">Deadline</p><p className="mt-1 truncate text-sm font-semibold text-[#315767]">{formatDate(selected.dueAt)}</p></div>
                </div>

                {selected.instructions && (
                  <div className="mt-5 rounded-xl border border-[#e9eee7] bg-[#fcfcf9] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a17c4e]">Editing instructions</p>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[#71838a]">{selected.instructions}</p>
                  </div>
                )}

                <div className="mt-7">
                  <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-xl text-[#315767]">Photograph comparison</h3>
                      <p className="mt-1 text-[10px] text-[#91a09d]">Original proof is watermarked. Edited file is a temporary, secured preview.</p>
                    </div>
                    <span className="text-[10px] text-[#91a09d]">{selected.items.length} item{selected.items.length === 1 ? '' : 's'}</span>
                  </div>

                  <div className="space-y-5">
                    {selected.items.map((item, index) => (
                      <article key={item.id} className="overflow-hidden rounded-2xl border border-[#e8e4d8]">
                        <div className="flex items-center justify-between gap-3 border-b border-[#eeeae1] bg-[#fcfbf7] px-4 py-3">
                          <div className="min-w-0"><p className="text-xs font-semibold text-[#315767]">Photograph {index + 1}</p><p className="mt-1 truncate text-[10px] text-[#91a09d]">{item.photo.originalFileName}</p></div>
                          <span className={`shrink-0 rounded-full px-3 py-1 text-[9px] font-semibold ${item.status === 'APPROVED' ? 'bg-[#edf6ef] text-[#47745a]' : item.currentRevision ? 'bg-[#edf3f5] text-[#426b7d]' : 'bg-[#fff4df] text-[#966b2e]'}`}>{statusLabel(item.status)}</span>
                        </div>
                        <div className="grid gap-px bg-[#e9eee7] md:grid-cols-2">
                          <div className="bg-white p-3">
                            <div className="mb-2 flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8a9a95]">Original proof</span><span className="text-[9px] text-[#a1ada7]">Watermarked</span></div>
                            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-[#f3f4ef]">
                              {item.photo.previewUrl ? <img src={item.photo.previewUrl} alt={`Original watermarked proof ${item.photo.originalFileName}`} className="h-full w-full object-contain" /> : <p className="px-4 text-center text-[10px] text-[#9aa6a0]">Original proof preview unavailable</p>}
                            </div>
                          </div>
                          <div className="bg-white p-3">
                            <div className="mb-2 flex items-center justify-between"><span className="text-[9px] font-bold uppercase tracking-[0.14em] text-[#8a9a95]">Edited submission</span><span className="text-[9px] text-[#a1ada7]">{item.currentRevision ? `Version ${item.currentRevision.version}` : 'Not uploaded'}</span></div>
                            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-[#f3f4ef]">
                              {item.currentRevision?.previewUrl ? <img src={item.currentRevision.previewUrl} alt={`Edited submission ${item.currentRevision.originalFileName}`} className="h-full w-full object-contain" /> : <p className="px-4 text-center text-[10px] text-[#9aa6a0]">{item.currentRevision ? 'Secure edited preview unavailable. Refresh image links.' : 'No verified edited version was found.'}</p>}
                            </div>
                            {item.currentRevision && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[9px] text-[#91a09d]"><span className="max-w-[70%] truncate" title={item.currentRevision.originalFileName}>{item.currentRevision.originalFileName}</span><span>{formatBytes(item.currentRevision.sizeBytes)}</span></div>}
                          </div>
                        </div>
                        {item.currentRevision?.notes && <p className="border-t border-[#eeeae1] px-4 py-3 text-[10px] leading-5 text-[#71838a]">Editor note: {item.currentRevision.notes}</p>}
                        {canReview && item.status === 'SUBMITTED' && item.currentRevision && item.photo.previewUrl && item.currentRevision.previewUrl && (
                          <div className="flex flex-wrap justify-end gap-2 border-t border-[#eeeae1] bg-[#fcfcf9] px-4 py-3">
                            <button type="button" onClick={() => openAction('revision', item)} disabled={saving} className="rounded-full border border-[#ead8d2] px-4 py-2 text-[10px] font-semibold text-[#a45e4d] hover:bg-[#fff6f2] disabled:opacity-50">Request changes</button>
                            <button type="button" onClick={() => openAction('approve', item)} disabled={saving} className="rounded-full bg-[#47745a] px-4 py-2 text-[10px] font-semibold text-white hover:bg-[#3c644d] disabled:opacity-50">Approve photograph</button>
                          </div>
                        )}
                        {canReview && item.status === 'SUBMITTED' && (!item.photo.previewUrl || !item.currentRevision?.previewUrl) && (
                          <p className="border-t border-[#eeeae1] bg-[#fff9ed] px-4 py-3 text-[10px] leading-5 text-[#98713c]">
                            Review actions are paused until both the original proof and edited preview are available. Refresh this assignment after the preview is ready.
                          </p>
                        )}
                        {selected.reviews.filter((review) => review.taskItemId === item.id).length > 0 && (
                          <div className="border-t border-[#eeeae1] bg-[#faf9f5] px-4 py-3">
                            <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#8b9b94]">Review history for this photograph</p>
                            <div className="mt-2 space-y-2">
                              {selected.reviews.filter((review) => review.taskItemId === item.id).map((review) => (
                                <div key={review.id} className="text-[10px] leading-5 text-[#71838a]">
                                  <span className="font-semibold text-[#536f76]">{statusLabel(review.decision)}</span> · {review.reviewedBy.firstName} {review.reviewedBy.lastName} · {formatDate(review.createdAt)}
                                  {review.notes && <p className="mt-0.5 whitespace-pre-wrap text-[#8a7770]">{review.notes}</p>}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </div>


              </>
            )}
          </section>
        </div>
      </div>

      {actionModal && selected && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#142d36]/65 p-4 backdrop-blur-[4px]"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) { setActionModal(null); setActionItem(null); } }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="review-action-title" className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/60 bg-white shadow-[0_24px_90px_rgba(12,35,45,0.28)]">
            <div className={`px-6 py-5 text-white ${actionModal === 'approve' ? 'bg-[#315f50]' : 'bg-[#8e5d50]'}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/70">Secretary decision</p>
                  <h2 id="review-action-title" className="mt-1 font-serif text-2xl">{actionModal === 'approve' ? 'Approve this photograph' : 'Request changes to this photograph'}</h2>
                </div>
                <button type="button" onClick={() => { setActionModal(null); setActionItem(null); }} disabled={saving} aria-label="Close dialog" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round"/></svg></button>
              </div>
              <p className="mt-2 text-[11px] leading-5 text-white/80">{actionModal === 'approve' ? 'This photograph will be marked as approved. The assignment stays in review until every submitted photograph has a decision.' : 'Only this photograph will be marked for revision. The other submitted photographs remain in review; once every photo has a decision, the assignment returns to the assigned staff member.'}</p>
            </div>
            <form onSubmit={(event) => void submitReviewAction(event)} className="p-6">
              <p className="mb-4 truncate rounded-lg bg-[#f7f5ef] px-3 py-2 text-[10px] font-semibold text-[#536f76]">{actionItem?.photo.originalFileName}</p>
              <label className="block text-xs font-semibold text-[#536f76]">
                {actionModal === 'approve' ? 'Approval notes (optional)' : 'What needs to be changed?'}
                <textarea
                  value={reviewNotes}
                  onChange={(event) => setReviewNotes(event.target.value)}
                  rows={4}
                  maxLength={3000}
                  required={actionModal === 'revision'}
                  placeholder={actionModal === 'approve' ? 'Add any internal review notes…' : 'Describe the corrections required for the editor…'}
                  className="mt-2 w-full resize-y rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal leading-6 text-[#35535f] outline-none transition placeholder:text-[#a5b0aa] focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15"
                />
              </label>
              <div className="mt-2 flex justify-between text-[9px] text-[#9aa7a1]"><span>{actionModal === 'revision' ? 'A clear explanation is required.' : 'This note will be kept in the review history.'}</span><span>{reviewNotes.length}/3000</span></div>
              {error && <p role="alert" className="mt-3 rounded-lg bg-[#fff4f0] px-3 py-2 text-[10px] leading-5 text-[#a45e4d]">{error}</p>}
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => { setActionModal(null); setActionItem(null); }} disabled={saving} className="rounded-full border border-[#dfe7e1] px-5 py-3 text-[10px] font-semibold text-[#71838a] hover:bg-[#f8f8f4] disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={saving || (actionModal === 'revision' && reviewNotes.trim().length < 5)} className={`rounded-full px-5 py-3 text-[10px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${actionModal === 'approve' ? 'bg-[#47745a] hover:bg-[#3c644d]' : 'bg-[#a45e4d] hover:bg-[#8f5142]'}`}>{saving ? 'Saving decision…' : actionModal === 'approve' ? 'Confirm photo approval' : 'Send photo revision request'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
