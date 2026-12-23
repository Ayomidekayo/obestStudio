import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  clientGalleryApi,
  type BookingSelectionReview,
  type EditingEditorOption,
} from '../lib/client-gallery.api';
import {
  photographyApi,
  type PhotographySessionRecord,
  type RawPhotoAsset,
} from '../lib/photography.api';

type QueueFilter = 'ALL' | 'READY' | 'PROCESSING' | 'ISSUES';

interface IncomingOriginalJob {
  session: PhotographySessionRecord;
  photos: RawPhotoAsset[];
  photosError: string | null;
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

function formatDate(value: string | null | undefined) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not recorded';
  return date.toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds: number | null) {
  if (seconds === null || !Number.isFinite(seconds)) return 'Not recorded';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

function customerName(session: PhotographySessionRecord) {
  return [session.booking.client.firstName, session.booking.client.lastName]
    .filter(Boolean)
    .join(' ')
    .trim() || 'Customer';
}

function previewCounts(photos: RawPhotoAsset[]) {
  return {
    ready: photos.filter((photo) => photo.previewStatus === 'READY' && Boolean(photo.previewUrl)).length,
    pending: photos.filter((photo) => photo.previewStatus === 'PENDING').length,
    failed: photos.filter((photo) => photo.previewStatus === 'FAILED').length,
    unsupported: photos.filter((photo) => photo.previewStatus === 'UNSUPPORTED').length,
  };
}

function jobReadiness(job: IncomingOriginalJob): 'READY' | 'PROCESSING' | 'ISSUES' {
  if (job.photosError) return 'ISSUES';
  const counts = previewCounts(job.photos);
  if (counts.pending > 0) return 'PROCESSING';
  if (counts.failed > 0 || counts.unsupported > 0 || counts.ready !== job.photos.length) return 'ISSUES';
  return 'READY';
}

function ReadinessBadge({ job }: { job: IncomingOriginalJob }) {
  const readiness = jobReadiness(job);
  const styles = {
    READY: 'bg-[#eaf3ec] text-[#4c765b]',
    PROCESSING: 'bg-[#fff5e6] text-[#9a7134]',
    ISSUES: 'bg-[#fff0ec] text-[#a36553]',
  };
  const labels = {
    READY: 'Ready for review',
    PROCESSING: 'Previews processing',
    ISSUES: 'Preview attention',
  };
  return <span className={`inline-flex items-center rounded-full px-3 py-1.5 text-[9px] font-bold ${styles[readiness]}`}>{labels[readiness]}</span>;
}

function PreviewTile({ photo, onOpen }: { photo: RawPhotoAsset; onOpen: (photo: RawPhotoAsset) => void }) {
  const hasPreview = photo.previewStatus === 'READY' && Boolean(photo.previewUrl);

  return (
    <article className="overflow-hidden rounded-xl border border-[#e5ebe5] bg-white">
      {hasPreview ? (
        <button
          type="button"
          onClick={() => onOpen(photo)}
          className="group relative block aspect-[4/3] w-full overflow-hidden bg-[#edf1ed] text-left"
          aria-label={`Open preview of ${photo.originalFileName}`}
        >
          <img
            src={photo.previewUrl ?? undefined}
            alt={`Watermarked proof of ${photo.originalFileName}`}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.035]"
          />
          <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-[#557263]">
            Proof preview
          </span>
        </button>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center bg-[#edf1ed] px-3 text-center">
          <div>
            <span className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-white text-[#83958d]">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="8.5" cy="9" r="1.5" />
                <path d="m21 15-5-5L5 20" />
              </svg>
            </span>
            <p className="mt-2 text-[9px] font-semibold text-[#71847b]">
              {photo.previewStatus === 'PENDING'
                ? 'Preview processing'
                : photo.previewStatus === 'UNSUPPORTED'
                  ? 'Preview unsupported'
                  : 'Preview needs attention'}
            </p>
          </div>
        </div>
      )}
      <div className="px-3 py-2.5">
        <p className="truncate text-[10px] font-semibold text-[#405d67]" title={photo.originalFileName}>{photo.originalFileName}</p>
        <p className="mt-1 text-[9px] text-[#91a09a]">{formatBytes(photo.sizeBytes)}</p>
      </div>
    </article>
  );
}

function PhotoLightbox({ photo, onClose }: { photo: RawPhotoAsset; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!photo.previewUrl) return null;

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-[#102630]/90 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-label="Photograph preview" className="relative flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#172b33] shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{photo.originalFileName}</p>
            <p className="mt-1 text-[9px] text-white/55">Watermarked proof · Original remains private</p>
          </div>
          <button type="button" onClick={onClose} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 text-white hover:bg-white/10" aria-label="Close preview">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" /></svg>
          </button>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0b171d] p-3 sm:p-6">
          <img src={photo.previewUrl} alt={`Watermarked proof of ${photo.originalFileName}`} className="max-h-[78dvh] max-w-full object-contain" />
        </div>
      </section>
    </div>
  );
}

export function StaffIncomingOriginalsPage() {
  const [jobs, setJobs] = useState<IncomingOriginalJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<QueueFilter>('ALL');
  const [activeJob, setActiveJob] = useState<IncomingOriginalJob | null>(null);
  const [activePhoto, setActivePhoto] = useState<RawPhotoAsset | null>(null);
  const [creatingGallery, setCreatingGallery] = useState(false);
  const [galleryUrl, setGalleryUrl] = useState('');
  const [galleryLinkId, setGalleryLinkId] = useState('');
  const [revokingGallery, setRevokingGallery] = useState(false);
  const [galleryLinkNotice, setGalleryLinkNotice] = useState('');
  const [galleryLinkError, setGalleryLinkError] = useState('');
  const [galleryLinkCopied, setGalleryLinkCopied] = useState(false);
  const [selectionReviewOpen, setSelectionReviewOpen] = useState(false);
  const [selectionLoading, setSelectionLoading] = useState(false);
  const [selectionReview, setSelectionReview] = useState<BookingSelectionReview | null>(null);
  const [selectionReviewError, setSelectionReviewError] = useState('');
  const [editors, setEditors] = useState<EditingEditorOption[]>([]);
  const [selectedEditorId, setSelectedEditorId] = useState('');
  const [assignmentPhotoIds, setAssignmentPhotoIds] = useState<string[]>([]);
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentInstructions, setAssignmentInstructions] = useState('');
  const [assignmentPriority, setAssignmentPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [assignmentDueAt, setAssignmentDueAt] = useState('');
  const [creatingAssignment, setCreatingAssignment] = useState(false);
  const [assignmentNotice, setAssignmentNotice] = useState('');

  const loadQueue = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await photographyApi.list();
      const submittedSessions = response.data
        .filter((session) => session.photoIntakeStatus === 'SUBMITTED' && session.status === 'COMPLETED')
        .sort((a, b) => {
          const aTime = new Date(a.photoUploadSubmittedAt ?? a.completedAt ?? a.updatedAt).getTime();
          const bTime = new Date(b.photoUploadSubmittedAt ?? b.completedAt ?? b.updatedAt).getTime();
          return bTime - aTime;
        });

      const incomingJobs = await Promise.all(
        submittedSessions.map(async (session): Promise<IncomingOriginalJob> => {
          try {
            const photoResponse = await photographyApi.listRawPhotos(session.id);
            return { session, photos: photoResponse.data, photosError: null };
          } catch (photoError) {
            return {
              session,
              photos: [],
              photosError: getErrorMessage(photoError, 'Photographs could not be loaded for this session.'),
            };
          }
        }),
      );

      setJobs(incomingJobs);
      setActiveJob((current) => current ? incomingJobs.find((job) => job.session.id === current.session.id) ?? null : null);
    } catch (caught) {
      setError(getErrorMessage(caught, 'Incoming original photographs could not be loaded.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const summary = useMemo(() => {
    const totalPhotos = jobs.reduce((sum, job) => sum + job.photos.length, 0);
    const readyPhotos = jobs.reduce((sum, job) => sum + previewCounts(job.photos).ready, 0);
    const processingJobs = jobs.filter((job) => jobReadiness(job) === 'PROCESSING').length;
    const attentionJobs = jobs.filter((job) => jobReadiness(job) === 'ISSUES').length;
    return { totalPhotos, readyPhotos, processingJobs, attentionJobs };
  }, [jobs]);

  const visibleJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const matchesSearch = !query || [
        job.session.booking.reference,
        customerName(job.session),
        job.session.booking.packageNameSnapshot,
        `${job.session.photographer.firstName} ${job.session.photographer.lastName}`,
      ].some((value) => value.toLowerCase().includes(query));

      const readiness = jobReadiness(job);
      const matchesFilter = filter === 'ALL'
        || (filter === 'READY' && readiness === 'READY')
        || (filter === 'PROCESSING' && readiness === 'PROCESSING')
        || (filter === 'ISSUES' && readiness === 'ISSUES');

      return matchesSearch && matchesFilter;
    });
  }, [filter, jobs, search]);

  const openJob = (job: IncomingOriginalJob) => {
    setActiveJob(job);
    setGalleryUrl('');
    setGalleryLinkId('');
    setGalleryLinkError('');
    setGalleryLinkNotice('');
    setGalleryLinkCopied(false);
    setSelectionReviewOpen(false);
    setSelectionReview(null);
    setSelectionReviewError('');
    setEditors([]);
    setSelectedEditorId('');
    setAssignmentPhotoIds([]);
    setAssignmentTitle(`Photo editing - ${job.session.booking.reference}`);
    setAssignmentInstructions('');
    setAssignmentPriority('NORMAL');
    setAssignmentDueAt('');
    setAssignmentNotice('');
  };

  const loadCustomerSelections = async () => {
    if (!activeJob) return;
    setSelectionLoading(true);
    setSelectionReviewError('');
    try {
      const [selectionResult, editorResult] = await Promise.all([
        clientGalleryApi.listSelections(activeJob.session.bookingId),
        clientGalleryApi.eligibleEditors(),
      ]);
      setSelectionReview(selectionResult.data);
      setEditors(editorResult.data);
      setAssignmentPhotoIds(selectionResult.data.selections
        .filter((selection) => selection.status === 'SELECTED' && Boolean(selection.photo.previewUrl))
        .map((selection) => selection.photoAssetId));
      setAssignmentTitle(`Photo editing - ${selectionResult.data.bookingReference}`);
      setSelectedEditorId((current) => editorResult.data.some((editor) => editor.id === current)
        ? current
        : editorResult.data[0]?.id ?? '');
      setSelectionReviewOpen(true);
    } catch (caught) {
      setSelectionReviewError(getErrorMessage(caught, 'Customer selections could not be loaded.'));
      setSelectionReviewOpen(true);
    } finally {
      setSelectionLoading(false);
    }
  };

  const toggleAssignmentPhoto = (photoAssetId: string, checked: boolean) => {
    setAssignmentPhotoIds((current) => checked
      ? [...new Set([...current, photoAssetId])]
      : current.filter((id) => id !== photoAssetId));
  };

  const createAssignmentFromSelections = async () => {
    if (!activeJob || creatingAssignment) return;
    if (!selectedEditorId) {
      setSelectionReviewError('Choose a staff member with photo-editing access before creating the assignment.');
      return;
    }
    if (assignmentPhotoIds.length === 0) {
      setSelectionReviewError('Select at least one unassigned customer photograph.');
      return;
    }
    if (!assignmentTitle.trim()) {
      setSelectionReviewError('Enter an assignment title.');
      return;
    }

    setCreatingAssignment(true);
    setSelectionReviewError('');
    setAssignmentNotice('');
    try {
      const result = await clientGalleryApi.createEditingAssignmentFromSelections({
        bookingId: activeJob.session.bookingId,
        editorId: selectedEditorId,
        photoAssetIds: assignmentPhotoIds,
        title: assignmentTitle.trim(),
        ...(assignmentInstructions.trim() ? { instructions: assignmentInstructions.trim() } : {}),
        priority: assignmentPriority,
        ...(assignmentDueAt ? { dueAt: new Date(assignmentDueAt).toISOString() } : {}),
      });
      setAssignmentNotice(`${result.data.items.length} photograph${result.data.items.length === 1 ? '' : 's'} assigned to ${result.data.assignedTo.firstName} ${result.data.assignedTo.lastName}.`);
      await loadCustomerSelections();
    } catch (caught) {
      setSelectionReviewError(getErrorMessage(caught, 'The editing assignment could not be created.'));
    } finally {
      setCreatingAssignment(false);
    }
  };

  const createCustomerSelectionLink = async () => {
    if (!activeJob || creatingGallery) return;
    const readyCount = previewCounts(activeJob.photos).ready;
    if (readyCount === 0) {
      setGalleryLinkError('At least one watermarked preview must be ready before creating a customer link.');
      return;
    }
    setCreatingGallery(true);
    setGalleryLinkError('');
    setGalleryUrl('');
    try {
      const result = await clientGalleryApi.create(activeJob.session.bookingId, 7);
      setGalleryUrl(result.data.url);
      setGalleryLinkId(result.data.id);
    } catch (caught) {
      setGalleryLinkError(getErrorMessage(caught, 'The customer selection link could not be created.'));
    } finally {
      setCreatingGallery(false);
    }
  };

  const copyCustomerSelectionLink = async () => {
    if (!galleryUrl) return;
    try {
      await navigator.clipboard.writeText(galleryUrl);
      setGalleryLinkCopied(true);
    } catch {
      setGalleryLinkCopied(false);
      setGalleryLinkError('Copy was blocked by the browser. Select and copy the link from the field.');
    }
  };

  const revokeCustomerSelectionLink = async () => {
    if (!galleryLinkId || revokingGallery) return;
    setRevokingGallery(true);
    setGalleryLinkError('');
    try {
      await clientGalleryApi.revoke(galleryLinkId);
      setGalleryUrl('');
      setGalleryLinkId('');
      setGalleryLinkCopied(false);
      setGalleryLinkNotice('The customer selection link has been revoked. It can no longer be used.');
    } catch (caught) {
      setGalleryLinkError(getErrorMessage(caught, 'The gallery link could not be revoked.'));
    } finally {
      setRevokingGallery(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f7f5ef] px-4 py-7 text-[#315767] sm:px-7 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.2em] text-[#a17c4e]">
              <span>Studio operations</span><span className="text-[#c7b69b]">/</span><span>Photography intake</span>
            </div>
            <h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">Incoming originals</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">
              Review photographs submitted by the cameramen, confirm the intake and prepare each booking for customer selection.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/staff/photography" className="rounded-full border border-[#d8e1dc] bg-white px-4 py-3 text-[10px] font-semibold text-[#59747a] transition hover:bg-[#f7faf7]">
              Photography schedule
            </Link>
            <button type="button" onClick={() => void loadQueue(true)} disabled={loading || refreshing} className="inline-flex items-center gap-2 rounded-full bg-[#315c6e] px-5 py-3 text-[10px] font-semibold text-white shadow-sm transition hover:bg-[#254e5e] disabled:cursor-not-allowed disabled:opacity-60">
              <svg viewBox="0 0 24 24" className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M20 7v5h-5M4 17v-5h5" strokeLinecap="round" strokeLinejoin="round"/><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" strokeLinecap="round" strokeLinejoin="round"/></svg>
              {refreshing ? 'Refreshing…' : 'Refresh queue'}
            </button>
          </div>
        </div>

        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard label="Submitted shoots" value={jobs.length} detail="Completed photo intakes" icon="layers" />
          <SummaryCard label="Original photographs" value={summary.totalPhotos} detail="Verified files received" icon="images" />
          <SummaryCard label="Proofs ready" value={summary.readyPhotos} detail="Watermarked previews available" icon="check" />
          <SummaryCard label="Needs attention" value={summary.processingJobs + summary.attentionJobs} detail={`${summary.processingJobs} processing · ${summary.attentionJobs} with issues`} icon="alert" />
        </section>

        <section className="mt-7 overflow-hidden rounded-2xl border border-[#e4e9e1] bg-white shadow-[0_8px_30px_rgba(47,76,69,0.035)]">
          <div className="border-b border-[#edf0eb] px-4 py-4 sm:px-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a18457]">Post-shoot handover</p>
                <h2 className="mt-1 font-serif text-xl text-[#294f62]">Submitted photography jobs</h2>
              </div>
              <div className="relative w-full lg:max-w-xs">
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa9a3]" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5" strokeLinecap="round"/></svg>
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search booking, customer or photographer" className="h-10 w-full rounded-full border border-[#e4eae4] bg-[#fbfcfa] pl-9 pr-4 text-[10px] text-[#49656e] outline-none transition placeholder:text-[#a5b0aa] focus:border-[#9db8a6] focus:bg-white" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {([
                ['ALL', 'All submissions', jobs.length],
                ['READY', 'Ready for review', jobs.filter((job) => jobReadiness(job) === 'READY').length],
                ['PROCESSING', 'Processing', summary.processingJobs],
                ['ISSUES', 'Needs attention', summary.attentionJobs],
              ] as const).map(([value, label, count]) => (
                <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full px-3.5 py-2 text-[9px] font-semibold transition ${filter === value ? 'bg-[#315c6e] text-white' : 'bg-[#f4f6f2] text-[#71858a] hover:bg-[#eaf0e9]'}`}>
                  {label} <span className={filter === value ? 'ml-1 text-white/70' : 'ml-1 text-[#9caaa1]'}>{count}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid min-h-64 place-items-center px-6 py-14 text-center">
              <div><span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#dce8df] border-t-[#347562]"/><p className="mt-4 text-xs font-semibold text-[#55717a]">Loading incoming submissions…</p><p className="mt-1 text-[10px] text-[#9aa8a1]">Retrieving submitted shoots and their proof photographs.</p></div>
            </div>
          ) : error ? (
            <div className="m-5 rounded-xl border border-[#efdfd9] bg-[#fff8f5] p-4 text-xs text-[#9d705f]" role="alert">
              <p className="font-semibold">The incoming queue could not be loaded.</p>
              <p className="mt-1 leading-5">{error}</p>
              <button type="button" onClick={() => void loadQueue()} className="mt-3 rounded-full bg-white px-4 py-2 text-[10px] font-semibold text-[#8e6759]">Try again</button>
            </div>
          ) : visibleJobs.length === 0 ? (
            <div className="grid min-h-64 place-items-center px-6 py-14 text-center">
              <div className="max-w-sm">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f0f4ef] text-[#789283]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 15-5-5L5 19"/></svg>
                </span>
                <h3 className="mt-4 font-serif text-xl text-[#355c68]">{jobs.length === 0 ? 'No submitted originals yet' : 'No matching submissions'}</h3>
                <p className="mt-2 text-xs leading-6 text-[#8b9a98]">
                  {jobs.length === 0
                    ? 'When a cameraman verifies and submits the original photographs, the job will appear here automatically.'
                    : 'Try another search term or choose a different intake filter.'}
                </p>
                {jobs.length === 0 && <Link to="/staff/photography" className="mt-5 inline-flex rounded-full bg-[#315c6e] px-5 py-2.5 text-[10px] font-semibold text-white">View photography schedule</Link>}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#edf0eb]">
              {visibleJobs.map((job) => {
                const counts = previewCounts(job.photos);
                const session = job.session;
                const thumbnails = job.photos.filter((photo) => photo.previewUrl && photo.previewStatus === 'READY').slice(0, 4);
                return (
                  <article key={session.id} className="px-4 py-5 transition hover:bg-[#fcfdfa] sm:px-6">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a18457]">{session.booking.reference}</span>
                          <ReadinessBadge job={job}/>
                        </div>
                        <h3 className="mt-2 font-serif text-xl text-[#294f62]">{customerName(session)}</h3>
                        <p className="mt-1 text-[10px] text-[#7f9293]">{session.booking.packageNameSnapshot} · {session.booking.occasion}</p>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[9px] text-[#81918d]">
                          <span><strong className="font-semibold text-[#5c747a]">Photographer:</strong> {session.photographer.firstName} {session.photographer.lastName}</span>
                          <span><strong className="font-semibold text-[#5c747a]">Submitted:</strong> {formatDate(session.photoUploadSubmittedAt ?? session.completedAt)}</span>
                          <span><strong className="font-semibold text-[#5c747a]">Working time:</strong> {formatDuration(session.actualDurationSeconds)}</span>
                        </div>
                        {job.photosError && <p className="mt-3 rounded-lg bg-[#fff5f1] px-3 py-2 text-[9px] text-[#a36553]">{job.photosError}</p>}
                        {!job.photosError && <p className="mt-3 text-[9px] text-[#71877c]">{job.photos.length} verified original{job.photos.length === 1 ? '' : 's'} · {counts.ready} proof previews ready{counts.pending ? ` · ${counts.pending} processing` : ''}{counts.failed + counts.unsupported ? ` · ${counts.failed + counts.unsupported} unavailable` : ''}</p>}
                      </div>

                      <div className="flex items-center gap-2 xl:w-[250px] xl:justify-end">
                        <div className="flex -space-x-3">
                          {thumbnails.map((photo) => (
                            <div key={photo.id} className="h-12 w-12 overflow-hidden rounded-xl border-2 border-white bg-[#edf1ed] shadow-sm">
                              <img src={photo.previewUrl ?? undefined} alt="" className="h-full w-full object-cover" loading="lazy"/>
                            </div>
                          ))}
                          {job.photos.length > thumbnails.length && <span className="grid h-12 w-12 place-items-center rounded-xl border-2 border-white bg-[#eaf0e9] text-[9px] font-bold text-[#5d7969] shadow-sm">+{job.photos.length - thumbnails.length}</span>}
                          {job.photos.length === 0 && <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#f0f3ef] text-[9px] text-[#94a29b]">—</span>}
                        </div>
                        <button type="button" onClick={() => openJob(job)} className="ml-auto rounded-full border border-[#d9e3dc] bg-white px-4 py-2.5 text-[9px] font-semibold text-[#426b6b] transition hover:border-[#9fb8a7] hover:bg-[#f6faf6] xl:ml-0">
                          Review photographs
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        <p className="mt-4 text-[9px] leading-5 text-[#9aa7a1]">This workspace shows only completed photography sessions whose original-photo intake has been submitted. Original masters remain private; only watermarked proof previews are displayed here.</p>
      </div>

      {activeJob && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#17333d]/45 p-3 backdrop-blur-sm sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveJob(null); }}>
          <section role="dialog" aria-modal="true" aria-label="Incoming original photographs" className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/70 bg-[#fbfcfa] shadow-[0_30px_100px_rgba(12,36,43,0.25)]">
            <header className="flex items-start justify-between gap-4 border-b border-[#e9eee7] bg-white px-5 py-4 sm:px-7">
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-[#a18457]">Incoming originals · {activeJob.session.booking.reference}</p>
                <h2 className="mt-1 truncate font-serif text-2xl text-[#294f62]">{customerName(activeJob.session)}</h2>
                <p className="mt-1 text-[10px] text-[#8b9b98]">{activeJob.session.booking.packageNameSnapshot} · Submitted {formatDate(activeJob.session.photoUploadSubmittedAt ?? activeJob.session.completedAt)}</p>
              </div>
              <button type="button" onClick={() => setActiveJob(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#e2e9e2] text-[#71858a] transition hover:bg-[#f4f7f3]" aria-label="Close incoming originals">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round"/></svg>
              </button>
            </header>
            <div className="grid grid-cols-2 gap-2 border-b border-[#edf0eb] bg-[#f6f8f4] px-5 py-3 sm:grid-cols-4 sm:px-7">
              <DetailMetric label="Photographer" value={`${activeJob.session.photographer.firstName} ${activeJob.session.photographer.lastName}`}/>
              <DetailMetric label="Originals received" value={String(activeJob.photos.length)}/>
              <DetailMetric label="Working time" value={formatDuration(activeJob.session.actualDurationSeconds)}/>
              <DetailMetric label="Upload submitted" value={formatDate(activeJob.session.photoUploadSubmittedAt ?? activeJob.session.completedAt)}/>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
              {activeJob.photosError ? (
                <div role="alert" className="rounded-xl border border-[#efdfd9] bg-[#fff8f5] p-4 text-xs text-[#9d705f]">{activeJob.photosError}</div>
              ) : activeJob.photos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#dfe7df] bg-white px-4 py-12 text-center text-xs text-[#89999a]">No registered photographs were found for this submission.</div>
              ) : (
                <>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div><h3 className="font-serif text-xl text-[#294f62]">Submitted photographs</h3><p className="mt-1 text-[10px] text-[#8b9b98]">Click a watermarked preview to inspect it at a larger size.</p></div>
                    <span className="rounded-full bg-[#eaf3ec] px-3 py-1.5 text-[9px] font-bold text-[#557763]">{previewCounts(activeJob.photos).ready} / {activeJob.photos.length} previews ready</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {activeJob.photos.map((photo) => <PreviewTile key={photo.id} photo={photo} onOpen={setActivePhoto}/>)}
                  </div>
                </>
              )}
              {selectionReviewOpen && (
                <section className="mt-8 rounded-2xl border border-[#dfe8df] bg-white p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#a18457]">Customer proofing</p>
                      <h3 className="mt-1 font-serif text-xl text-[#294f62]">Customer photo selections</h3>
                      <p className="mt-1 text-[10px] leading-5 text-[#8b9b98]">Assign only the photographs the customer has selected. Assigned selections become locked in the customer gallery.</p>
                    </div>
                    <button type="button" onClick={() => void loadCustomerSelections()} disabled={selectionLoading} className="rounded-full border border-[#dfe7df] px-4 py-2 text-[9px] font-semibold text-[#617a7a] disabled:opacity-50">
                      {selectionLoading ? 'Refreshing…' : 'Refresh selections'}
                    </button>
                  </div>

                  {selectionLoading && !selectionReview ? (
                    <p className="mt-5 rounded-xl bg-[#f7f9f6] px-4 py-6 text-center text-[10px] text-[#81938b]">Loading customer selections and available editors…</p>
                  ) : selectionReviewError && !selectionReview ? (
                    <p role="alert" className="mt-4 rounded-xl bg-[#fff6f2] px-4 py-3 text-[10px] text-[#a36553]">{selectionReviewError}</p>
                  ) : selectionReview ? (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <DetailMetric label="Package allowance" value={String(selectionReview.selectionLimit)} />
                        <DetailMetric label="Awaiting assignment" value={String(selectionReview.selectedCount)} />
                        <DetailMetric label="Already assigned" value={String(selectionReview.assignedCount)} />
                        <DetailMetric label="Customer total" value={String(selectionReview.totalCount)} />
                      </div>

                      {selectionReview.selections.length === 0 ? (
                        <div className="mt-4 rounded-xl border border-dashed border-[#dfe7df] bg-[#fafbf8] px-4 py-8 text-center">
                          <p className="text-xs font-semibold text-[#55717a]">No customer selections yet</p>
                          <p className="mt-1 text-[10px] text-[#91a09a]">The customer has not submitted any photographs through the selection gallery.</p>
                        </div>
                      ) : (
                        <>
                          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                            {selectionReview.selections.map((selection) => {
                              const assigned = selection.status === 'ASSIGNED';
                              const canAssign = !assigned && Boolean(selection.photo.previewUrl);
                              const checked = assignmentPhotoIds.includes(selection.photoAssetId);
                              return (
                                <label key={selection.id} className={`overflow-hidden rounded-xl border ${assigned ? 'border-[#e3e9e2] bg-[#f7f9f6]' : checked ? 'border-[#88a992] bg-[#f4f8f3]' : 'border-[#e5ebe5] bg-white'} ${canAssign ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                                  <div className="relative aspect-[4/3] bg-[#edf1ed]">
                                    {selection.photo.previewUrl ? (
                                      <img src={selection.photo.previewUrl} alt={`Watermarked proof ${selection.photo.originalFileName}`} className="h-full w-full object-cover" loading="lazy" />
                                    ) : (
                                      <div className="grid h-full place-items-center px-3 text-center text-[9px] text-[#9aa7a1]">Preview unavailable</div>
                                    )}
                                    <span className={`absolute left-2 top-2 rounded-full px-2 py-1 text-[8px] font-bold ${assigned ? 'bg-[#e7eee8] text-[#617967]' : 'bg-white/90 text-[#557763]'}`}>{assigned ? 'Assigned' : 'Selected'}</span>
                                  </div>
                                  <div className="flex items-start gap-2 p-2.5">
                                    <input type="checkbox" checked={checked} disabled={!canAssign} onChange={(event) => toggleAssignmentPhoto(selection.photoAssetId, event.target.checked)} className="mt-0.5 h-3.5 w-3.5 accent-[#557b65]" />
                                    <span className="min-w-0">
                                      <span className="block truncate text-[9px] font-semibold text-[#49656e]" title={selection.photo.originalFileName}>{selection.photo.originalFileName}</span>
                                      <span className="mt-1 block text-[8px] text-[#9aa7a1]">{assigned ? 'Already assigned to editing' : canAssign ? 'Ready to assign' : 'Preview unavailable'}</span>
                                    </span>
                                  </div>
                                </label>
                              );
                            })}
                          </div>

                          <div className="mt-5 border-t border-[#edf0eb] pt-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="font-serif text-lg text-[#294f62]">Create editing assignment</h4>
                              <span className="rounded-full bg-[#edf4ee] px-3 py-1.5 text-[9px] font-semibold text-[#5e7c67]">{assignmentPhotoIds.length} selected for assignment</span>
                            </div>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">
                              <label className="block">
                                <span className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-[#8b9b98]">Assign editing work to</span>
                                <select value={selectedEditorId} onChange={(event) => setSelectedEditorId(event.target.value)} className="h-10 w-full rounded-lg border border-[#e3eae2] bg-white px-3 text-[10px] text-[#49656e] outline-none focus:border-[#9db8a6]">
                                  <option value="">Choose an eligible staff member</option>
                                  {editors.map((editor) => <option key={editor.id} value={editor.id}>{editor.firstName} {editor.lastName}{editor.email ? ` · ${editor.email}` : ''}</option>)}
                                </select>
                                {editors.length === 0 && <span className="mt-1 block text-[9px] text-[#a36553]">No eligible staff member is available. A staff member must have both photo-editing permissions to receive this work.</span>}
                              </label>
                              <label className="block">
                                <span className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-[#8b9b98]">Assignment title</span>
                                <input value={assignmentTitle} onChange={(event) => setAssignmentTitle(event.target.value)} maxLength={140} className="h-10 w-full rounded-lg border border-[#e3eae2] bg-white px-3 text-[10px] text-[#49656e] outline-none focus:border-[#9db8a6]" />
                              </label>
                              <label className="block">
                                <span className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-[#8b9b98]">Priority</span>
                                <select value={assignmentPriority} onChange={(event) => setAssignmentPriority(event.target.value as 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT')} className="h-10 w-full rounded-lg border border-[#e3eae2] bg-white px-3 text-[10px] text-[#49656e] outline-none focus:border-[#9db8a6]">
                                  <option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option>
                                </select>
                              </label>
                              <label className="block">
                                <span className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-[#8b9b98]">Due date (optional)</span>
                                <input type="datetime-local" value={assignmentDueAt} onChange={(event) => setAssignmentDueAt(event.target.value)} className="h-10 w-full rounded-lg border border-[#e3eae2] bg-white px-3 text-[10px] text-[#49656e] outline-none focus:border-[#9db8a6]" />
                              </label>
                              <label className="block sm:col-span-2">
                                <span className="mb-1.5 block text-[9px] font-bold uppercase tracking-[0.1em] text-[#8b9b98]">Editing instructions (optional)</span>
                                <textarea value={assignmentInstructions} onChange={(event) => setAssignmentInstructions(event.target.value)} rows={3} maxLength={3000} placeholder="Describe the retouching style, colour treatment or customer requirements…" className="w-full rounded-lg border border-[#e3eae2] bg-white px-3 py-2.5 text-[10px] leading-5 text-[#49656e] outline-none placeholder:text-[#aab4ad] focus:border-[#9db8a6]" />
                              </label>
                            </div>
                            {selectionReviewError && <p role="alert" className="mt-3 rounded-lg bg-[#fff6f2] px-3 py-2 text-[10px] text-[#a36553]">{selectionReviewError}</p>}
                            {assignmentNotice && <p role="status" className="mt-3 rounded-lg bg-[#eff6ef] px-3 py-2 text-[10px] text-[#5d7a65]">{assignmentNotice}</p>}
                            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                              <button type="button" onClick={() => setSelectionReviewOpen(false)} className="rounded-full border border-[#dfe7df] bg-white px-4 py-2.5 text-[9px] font-semibold text-[#617a7a]">Hide selections</button>
                              <button type="button" onClick={() => void createAssignmentFromSelections()} disabled={creatingAssignment || assignmentPhotoIds.length === 0 || editors.length === 0} className="rounded-full bg-[#315c6e] px-5 py-2.5 text-[9px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                                {creatingAssignment ? 'Assigning photographs…' : 'Assign selected photographs'}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  ) : null}
                </section>
              )}
            </div>
            <footer className="border-t border-[#e9eee7] bg-white px-5 py-4 sm:px-7">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <p className="max-w-xl text-[9px] leading-5 text-[#94a19b]">Original files are not exposed in this review. Customer proofing uses separate watermarked previews and does not provide original downloads.</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadCustomerSelections()}
                    disabled={selectionLoading}
                    className="rounded-full border border-[#dfe7df] bg-white px-4 py-2.5 text-[10px] font-semibold text-[#617a7a] disabled:opacity-50"
                  >
                    {selectionLoading ? 'Loading selections…' : 'Review customer selections'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void createCustomerSelectionLink()}
                    disabled={creatingGallery || previewCounts(activeJob.photos).ready === 0}
                    className="rounded-full bg-[#315c6e] px-5 py-2.5 text-[10px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creatingGallery ? 'Creating link…' : 'Create customer selection link'}
                  </button>
                  <button type="button" onClick={() => setActiveJob(null)} className="rounded-full border border-[#dfe7df] bg-white px-5 py-2.5 text-[10px] font-semibold text-[#617a7a]">Close review</button>
                </div>
              </div>
              {galleryLinkError && <p role="alert" className="mt-3 rounded-lg bg-[#fff6f2] px-3 py-2 text-[10px] text-[#a36553]">{galleryLinkError}</p>}
              {galleryLinkNotice && <p role="status" className="mt-3 rounded-lg bg-[#eff6ef] px-3 py-2 text-[10px] text-[#5d7a65]">{galleryLinkNotice}</p>}
              {galleryUrl && (
                <div className="mt-3 rounded-xl border border-[#dce8dd] bg-[#f4f8f3] p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#65806c]">Customer selection link · Expires in 7 days</p>
                      <input readOnly value={galleryUrl} onFocus={(event) => event.currentTarget.select()} className="mt-2 h-9 w-full rounded-lg border border-[#dce6dc] bg-white px-3 text-[10px] text-[#45616b] outline-none" aria-label="Customer selection link" />
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => void copyCustomerSelectionLink()} className="rounded-full bg-[#557b65] px-5 py-2.5 text-[10px] font-semibold text-white">{galleryLinkCopied ? 'Copied' : 'Copy link'}</button>
                      <button type="button" onClick={() => void revokeCustomerSelectionLink()} disabled={revokingGallery} className="rounded-full border border-[#eadbd5] bg-white px-4 py-2.5 text-[10px] font-semibold text-[#9b695a] disabled:opacity-50">{revokingGallery ? 'Revoking…' : 'Revoke'}</button>
                    </div>
                  </div>
                  <p className="mt-2 text-[9px] leading-5 text-[#819489]">Send this link only to the booking customer. Anyone who receives it can view and select photographs until it expires or is revoked.</p>
                </div>
              )}
            </footer>
          </section>
        </div>
      )}

      {activePhoto && <PhotoLightbox photo={activePhoto} onClose={() => setActivePhoto(null)}/>}
    </main>
  );
}

function SummaryCard({ label, value, detail, icon }: { label: string; value: number; detail: string; icon: 'layers' | 'images' | 'check' | 'alert' }) {
  const iconPaths = {
    layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></>,
    images: <><rect x="3" y="4" width="15" height="14" rx="2"/><path d="m7 14 3-3 3 3 2-2 3 3M8 8h.01"/><path d="M7 20h14V8"/></>,
    check: <><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="9"/></>,
    alert: <><path d="M12 3 2.8 19h18.4L12 3Z"/><path d="M12 9v4m0 3h.01"/></>,
  };
  return (
    <article className="rounded-2xl border border-[#e4e9e1] bg-white p-4 shadow-[0_6px_24px_rgba(47,76,69,0.025)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#91a09a]">{label}</p><p className="mt-2 font-serif text-3xl text-[#294f62]">{value.toLocaleString('en-NG')}</p><p className="mt-1 text-[9px] text-[#9aa7a1]">{detail}</p></div>
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#eff4ef] text-[#638273]"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{iconPaths[icon]}</svg></span>
      </div>
    </article>
  );
}

function DetailMetric({ label, value }: { label: string; value: string }) {
  return <div className="min-w-0 rounded-xl border border-[#e6ece5] bg-white px-3 py-2.5"><p className="text-[8px] font-bold uppercase tracking-[0.1em] text-[#9ba8a0]">{label}</p><p className="mt-1 truncate text-[10px] font-semibold text-[#526d72]" title={value}>{value}</p></div>;
}
