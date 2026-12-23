import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { bookingManagementApi, type BookingAdminRecord } from '../lib/bookings.api';
import {
  photographyApi,
  type CreatePhotographySessionInput,
  type PhotographySessionRecord,
  type PhotographySessionStatus,
  type PhotographyStaffOption,
  type RawPhotoAsset,
} from '../lib/photography.api';

const MAX_RAW_PHOTO_BYTES = 512 * 1024 * 1024;
const RAW_PHOTO_ACCEPT = [
  '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.heic', '.heif', '.avif',
  '.cr2', '.cr3', '.nef', '.nrw', '.arw', '.srf', '.sr2', '.dng', '.raf',
  '.orf', '.rw2', '.pef', '.3fr', '.fff', '.iiq', '.kdc', '.mos', '.mrw',
  '.rwl', '.x3f', '.srw',
].join(',');

type QueuedPhotoStatus = 'QUEUED' | 'UPLOADING' | 'UPLOADED' | 'FAILED';

interface QueuedPhoto {
  id: string;
  file: File;
  status: QueuedPhotoStatus;
  progress: number;
  error?: string;
  assetId?: string;
}

const dateTimeLocalValue = (value: Date) => {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

function formatDate(value: string | null) {
  if (!value) return 'Not scheduled';
  return new Date(value).toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatStatus(status: PhotographySessionStatus) {
  return status.replaceAll('_', ' ');
}

function staffName(staff: PhotographyStaffOption) {
  return `${staff.firstName} ${staff.lastName}`.trim();
}

function errorMessage(reason: unknown, fallback: string) {
  return reason instanceof Error && reason.message.trim()
    ? reason.message
    : fallback;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function createQueueId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function RawPhotoPreviewGrid({
  assets,
  onRemove,
  onOpenRemove,
  removingId,
  removeError,
}: {
  assets: RawPhotoAsset[];
  onRemove?: (asset: RawPhotoAsset) => Promise<boolean> | boolean | void;
  onOpenRemove?: () => void;
  removingId?: string | null;
  removeError?: string | null;
}) {
  const [activePreview, setActivePreview] = useState<RawPhotoAsset | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<RawPhotoAsset | null>(null);

  async function confirmPendingRemoval() {
    if (!pendingRemoval || !onRemove || removingId === pendingRemoval.id) return;

    try {
      const removed = await onRemove(pendingRemoval);
      if (removed !== false) setPendingRemoval(null);
    } catch {
      // Keep the dialog open; the parent displays the operation error.
    }
  }

  if (!assets.length) {
    return (
      <p className="rounded-xl border border-dashed border-[#dfe7df] bg-white px-4 py-8 text-center text-xs text-[#89999a]">
        No original photographs have been registered for this session.
      </p>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {assets.map((asset) => (
          <article key={asset.id} className="overflow-hidden rounded-xl border border-[#e4eae4] bg-white">
            {asset.previewUrl && asset.previewStatus === 'READY' ? (
              <button
                type="button"
                onClick={() => setActivePreview(asset)}
                className="group relative block aspect-[4/3] w-full overflow-hidden bg-[#edf1ed] text-left"
                aria-label={`View preview of ${asset.originalFileName}`}
              >
                <img
                  src={asset.previewUrl}
                  alt={`Watermarked proof of ${asset.originalFileName}`}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  onError={(event) => {
                    event.currentTarget.style.opacity = '0';
                  }}
                />
                <span className="absolute bottom-2 left-2 rounded-full bg-white/90 px-2 py-1 text-[8px] font-bold uppercase tracking-wide text-[#557263]">
                  Watermarked preview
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
                    {asset.previewStatus === 'PENDING'
                      ? 'Preview processing'
                      : asset.previewStatus === 'UNSUPPORTED'
                        ? 'Preview unavailable for this format'
                        : 'Preview could not be generated'}
                  </p>
                </div>
              </div>
            )}
            <div className="px-3 py-2.5">
              <p className="truncate text-[10px] font-semibold text-[#405d67]" title={asset.originalFileName}>
                {asset.originalFileName}
              </p>
              <p className="mt-1 text-[9px] text-[#91a09a]">{formatBytes(asset.sizeBytes)}</p>
              {onRemove && (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    disabled={removingId === asset.id}
                    onClick={() => { onOpenRemove?.(); setPendingRemoval(asset); }}
                    className="rounded-full border border-[#eadbd5] px-3 py-1.5 text-[9px] font-semibold text-[#a36553] transition hover:bg-[#fff6f2] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {removingId === asset.id ? 'Removing…' : 'Remove from batch'}
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      {activePreview?.previewUrl && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-[#102630]/90 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActivePreview(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-label="Photograph preview" className="relative flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-[#172b33] shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-white">
              <p className="truncate text-xs font-medium">{activePreview.originalFileName}</p>
              <button type="button" onClick={() => setActivePreview(null)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/20 text-white hover:bg-white/10" aria-label="Close preview">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" /></svg>
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0b171d] p-3">
              <img src={activePreview.previewUrl} alt={`Watermarked proof of ${activePreview.originalFileName}`} className="max-h-[78dvh] max-w-full object-contain" />
            </div>
            <p className="px-4 py-2 text-center text-[9px] text-white/60">Watermarked proof · Original file remains private</p>
          </section>
        </div>
      )}

      {pendingRemoval && onRemove && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-[#142d36]/65 p-4 backdrop-blur-[4px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && removingId !== pendingRemoval.id) {
              setPendingRemoval(null);
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-photo-title"
            aria-describedby="remove-photo-description"
            className="w-full max-w-md overflow-hidden rounded-[1.6rem] border border-white/70 bg-white shadow-[0_28px_90px_rgba(12,35,45,0.32)]"
          >
            <div className="flex items-start gap-4 border-b border-[#edf0eb] px-5 py-5 sm:px-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fff1ed] text-[#a85f4e]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#a18457]">Photo intake</p>
                <h3 id="remove-photo-title" className="mt-1 font-serif text-xl text-[#294f62]">Remove this photograph?</h3>
                <p id="remove-photo-description" className="mt-1.5 text-xs leading-5 text-[#80908d]">This removes the uploaded original from the current photography batch. The action cannot be undone after private-storage cleanup.</p>
              </div>
              <button
                type="button"
                disabled={removingId === pendingRemoval.id}
                onClick={() => setPendingRemoval(null)}
                aria-label="Close remove photograph dialog"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#82918c] transition hover:bg-[#f3f5f1] disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" /></svg>
              </button>
            </div>

            <div className="px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3 rounded-xl border border-[#e7ece5] bg-[#fafbf8] p-3">
                {pendingRemoval.previewUrl && pendingRemoval.previewStatus === 'READY' ? (
                  <img src={pendingRemoval.previewUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-[#edf1ed] text-[#81918a]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></svg>
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#405d67]" title={pendingRemoval.originalFileName}>{pendingRemoval.originalFileName}</p>
                  <p className="mt-1 text-[10px] text-[#91a09a]">{formatBytes(pendingRemoval.sizeBytes)} · Original photograph</p>
                </div>
              </div>

              {removeError && (
                <p role="alert" className="mt-3 rounded-lg border border-[#eed8d0] bg-[#fff6f2] px-3 py-2.5 text-[11px] leading-5 text-[#a85f4e]">{removeError}</p>
              )}

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={removingId === pendingRemoval.id}
                  onClick={() => setPendingRemoval(null)}
                  className="rounded-full border border-[#dfe7df] px-5 py-3 text-[11px] font-semibold text-[#627a78] transition hover:bg-[#f7f8f5] disabled:opacity-50"
                >Cancel</button>
                <button
                  type="button"
                  onClick={() => void confirmPendingRemoval()}
                  disabled={removingId === pendingRemoval.id}
                  className="rounded-full bg-[#a85f4e] px-5 py-3 text-[11px] font-semibold text-white transition hover:bg-[#914e40] disabled:cursor-not-allowed disabled:opacity-60"
                >{removingId === pendingRemoval.id ? 'Removing photograph…' : 'Remove photograph'}</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function ReadOnlyRawPhotoGallery({ sessionId }: { sessionId: string }) {
  const [assets, setAssets] = useState<RawPhotoAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    photographyApi.listRawPhotos(sessionId)
      .then((response) => {
        if (active) setAssets(response.data);
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught, 'The original photographs could not be loaded.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId]);

  return (
    <section className="mt-4 rounded-xl border border-[#e4eae4] bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#a18457]">Originals received</p>
          <h3 className="mt-1 font-serif text-xl text-[#294f62]">Uploaded photographs</h3>
        </div>
        {!loading && <span className="rounded-full bg-[#edf3ee] px-3 py-1.5 text-[9px] font-bold text-[#557263]">{assets.length} registered</span>}
      </div>
      {loading ? (
        <p className="py-8 text-center text-xs text-[#879895]">Loading watermarked previews…</p>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-[#efdfd9] bg-[#fff8f5] px-3 py-3 text-xs text-[#9d705f]">{error}</div>
      ) : (
        <RawPhotoPreviewGrid assets={assets} />
      )}
    </section>
  );
}

function RawPhotoUploadWorkspace({
  session,
  onSubmitted,
}: {
  session: PhotographySessionRecord;
  onSubmitted: (photoCount: number) => void;
}) {
  const [assets, setAssets] = useState<RawPhotoAsset[]>([]);
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [pendingQueueRemoval, setPendingQueueRemoval] = useState<QueuedPhoto | null>(null);
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [removingAssetId, setRemovingAssetId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingAssets(true);
    setLoadError('');

    photographyApi.listRawPhotos(session.id)
      .then((response) => {
        if (active) setAssets(response.data);
      })
      .catch((caught: unknown) => {
        if (active) {
          setLoadError(errorMessage(caught, 'Could not load original photographs.'));
        }
      })
      .finally(() => {
        if (active) setLoadingAssets(false);
      });

    return () => {
      active = false;
    };
  }, [session.id]);

  function addFiles(fileList: FileList | null) {
    if (!fileList?.length) return;

    const incoming = Array.from(fileList);
    const accepted: QueuedPhoto[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (file.size <= 0) {
        rejected.push(`${file.name}: empty files cannot be uploaded.`);
        continue;
      }
      if (file.size > MAX_RAW_PHOTO_BYTES) {
        rejected.push(`${file.name}: exceeds the 512 MB per-photo limit.`);
        continue;
      }
      accepted.push({
        id: createQueueId(),
        file,
        status: 'QUEUED',
        progress: 0,
      });
    }

    if (accepted.length) {
      setQueue((current) => [...current, ...accepted]);
      setNotice(`${accepted.length} photograph${accepted.length === 1 ? '' : 's'} added to the upload queue.`);
    }
    setUploadError(rejected.join(' '));
  }

  function updateQueueItem(id: string, patch: Partial<QueuedPhoto>) {
    setQueue((current) => current.map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    ));
  }

  function retryQueueItem(id: string) {
    updateQueueItem(id, {
      status: 'QUEUED',
      progress: 0,
      error: undefined,
    });
    setUploadError('');
    setNotice('This photograph has been added back to the upload queue.');
  }

  async function uploadQueuedPhotos() {
    const pending = queue.filter((item) => item.status === 'QUEUED');
    if (!pending.length || uploading) return;

    setUploading(true);
    setUploadError('');
    setNotice('');

    // Upload sequentially to avoid overwhelming the browser or the object store
    // when photographers select a large batch of high-resolution originals for Cloudinary.
    for (const item of pending) {
      updateQueueItem(item.id, { status: 'UPLOADING', progress: 0, error: undefined });

      try {
        const response = await photographyApi.uploadRawPhoto(
          session.id,
          item.file,
          (progress) => updateQueueItem(item.id, { progress }),
        );

        setAssets((current) => current.some((asset) => asset.id === response.data.id)
          ? current
          : [response.data, ...current]);
        updateQueueItem(item.id, { status: 'UPLOADED', progress: 100, assetId: response.data.id, error: undefined });
      } catch (caught) {
        const message = errorMessage(caught, 'This photograph could not be uploaded.');
        updateQueueItem(item.id, { status: 'FAILED', error: message });
        setUploadError((current) => current ? `${current} ${item.file.name}: ${message}` : `${item.file.name}: ${message}`);
      }
    }

    // The upload-completion response confirms registration, but the thumbnail
    // URL is created by the separate preview pipeline. Reload the read model so
    // the gallery receives the signed, watermarked preview URL.
    try {
      const refreshed = await photographyApi.listRawPhotos(session.id);
      setAssets(refreshed.data);
    } catch (caught) {
      setLoadError(errorMessage(caught, 'Photographs uploaded, but their previews could not be refreshed yet.'));
    }

    setUploading(false);
  }

  function removeQueuedPhoto(queueId: string) {
    if (uploading || submitting) return;
    const photo = queue.find((item) => item.id === queueId);
    if (photo && (photo.status === 'QUEUED' || photo.status === 'FAILED')) {
      setPendingQueueRemoval(photo);
    }
  }

  function confirmRemoveQueuedPhoto() {
    if (!pendingQueueRemoval || uploading || submitting) return;
    setQueue((current) => current.filter((item) => item.id !== pendingQueueRemoval.id));
    setPendingQueueRemoval(null);
    setUploadError('');
    setNotice(`${pendingQueueRemoval.file.name} was removed from the upload queue. It was not uploaded.`);
  }

  async function removeUploadedPhoto(asset: RawPhotoAsset): Promise<boolean> {
    if (uploading || submitting || removingAssetId || session.status !== 'IN_PROGRESS') return false;

    setRemovingAssetId(asset.id);
    setRemoveError('');
    setNotice('');
    try {
      const result = await photographyApi.removeRawPhoto(session.id, asset.id);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setQueue((current) => current.filter((item) => item.assetId !== asset.id));
      setNotice(result.data.cleanupPending
        ? `${asset.originalFileName} was removed from the batch. The API has flagged private-storage cleanup for attention.`
        : `${asset.originalFileName} was removed from the batch.`);
      return true;
    } catch (caught) {
      setRemoveError(errorMessage(caught, 'The photograph could not be removed. Refresh the upload list and try again.'));
      return false;
    } finally {
      setRemovingAssetId(null);
    }
  }

  async function submitPhotos() {
    if (submitting || uploading || assets.length === 0) return;

    const unfinished = queue.some((item) =>
      item.status === 'QUEUED' || item.status === 'UPLOADING' || item.status === 'FAILED',
    );

    if (unfinished) {
      setUploadError('Upload every selected photograph successfully before submitting the batch.');
      return;
    }

    setSubmitting(true);
    setUploadError('');
    setNotice('');

    try {
      const response = await photographyApi.submitRawPhotoBatch(session.id);
      setNotice(`Successfully submitted ${response.data.photoCount} original photograph${response.data.photoCount === 1 ? '' : 's'}. Your photography assignment is completed.`);
      onSubmitted(response.data.photoCount);
    } catch (caught) {
      setUploadError(errorMessage(caught, 'The photograph batch could not be submitted. Please check the uploads and try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  const queuedCount = queue.filter((item) => item.status === 'QUEUED').length;
  const failedCount = queue.filter((item) => item.status === 'FAILED').length;
  const uploadedCount = assets.length;
  const hasUnfinishedFiles = queue.some((item) =>
    item.status === 'QUEUED' || item.status === 'UPLOADING' || item.status === 'FAILED',
  );

  return (
    <section className="mt-5 rounded-2xl border border-[#dfe8df] bg-[#fbfcf9] p-4 sm:p-5">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#9a8052]">Photographer workspace</p>
          <h4 className="mt-1 text-sm font-semibold text-[#315767]">Upload original photographs</h4>
          <p className="mt-1 text-xs leading-5 text-[#829196]">
            Select multiple original images. Each file is uploaded securely and verified before it is added to this booking.
          </p>
        </div>
        <span className="w-fit rounded-full bg-white px-3 py-1.5 text-[10px] font-semibold text-[#607b70]">
          {uploadedCount} verified {uploadedCount === 1 ? 'photo' : 'photos'}
        </span>
      </div>

      <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#aabdb0] bg-white px-4 py-7 text-center transition hover:border-[#668d78] hover:bg-[#fbfdfb]">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-[#edf4ee] text-xl text-[#4e8063]">
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15.5v3A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="mt-3 text-sm font-semibold text-[#315767]">Choose photographs</span>
        <span className="mt-1 text-xs text-[#829196]">Select multiple files from your computer</span>
        <span className="mt-2 text-[10px] text-[#9aa59e]">JPG, PNG, WEBP, TIFF, HEIC and supported RAW formats · 512 MB maximum per file</span>
        <input
          type="file"
          multiple
          accept={RAW_PHOTO_ACCEPT}
          disabled={uploading || submitting || session.status !== 'IN_PROGRESS'}
          onChange={(event) => {
            addFiles(event.target.files);
            event.target.value = '';
          }}
          className="sr-only"
        />
      </label>

      {loadError && (
        <div role="alert" className="mt-3 rounded-lg border border-[#eed8d0] bg-[#fff6f2] px-3 py-2 text-xs text-[#a85f4e]">
          {loadError}
        </div>
      )}
      {uploadError && (
        <div role="alert" className="mt-3 rounded-lg border border-[#eed8d0] bg-[#fff6f2] px-3 py-2 text-xs leading-5 text-[#a85f4e]">
          {uploadError}
        </div>
      )}
      {notice && (
        <div role="status" className="mt-3 rounded-lg border border-[#d8e8dc] bg-[#f1f8f1] px-3 py-2 text-xs text-[#47745c]">
          {notice}
        </div>
      )}

      {queue.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h5 className="text-xs font-semibold text-[#526e70]">Selected photographs</h5>
            <span className="text-[10px] text-[#829196]">{queue.length} selected</span>
          </div>
          <div className="space-y-2">
            {queue.map((item) => (
              <div key={item.id} className="rounded-xl border border-[#e6ece5] bg-white p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#315767]">{item.file.name}</p>
                    <p className="mt-0.5 text-[10px] text-[#95a19a]">{formatBytes(item.file.size)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === 'UPLOADED' && <span className="rounded-full bg-[#edf5ed] px-2.5 py-1 text-[10px] font-semibold text-[#47745c]">Verified</span>}
                    {item.status === 'UPLOADING' && <span className="rounded-full bg-[#eef3f8] px-2.5 py-1 text-[10px] font-semibold text-[#52728c]">Uploading {item.progress}%</span>}
                    {item.status === 'QUEUED' && <span className="rounded-full bg-[#f6f3eb] px-2.5 py-1 text-[10px] font-semibold text-[#8c754c]">Queued</span>}
                    {item.status === 'FAILED' && (
                      <>
                        <span className="rounded-full bg-[#fff1ed] px-2.5 py-1 text-[10px] font-semibold text-[#a85f4e]">Failed</span>
                        <button
                          type="button"
                          disabled={uploading || submitting}
                          onClick={() => retryQueueItem(item.id)}
                          className="rounded-full border border-[#eadad2] px-3 py-1.5 text-[10px] font-semibold text-[#a85f4e] disabled:opacity-50"
                        >
                          Retry upload
                        </button>
                      </>
                    )}
                    {(item.status === 'QUEUED' || item.status === 'FAILED') && (
                      <button
                        type="button"
                        disabled={uploading || submitting}
                        onClick={() => removeQueuedPhoto(item.id)}
                        className="rounded-full border border-[#e4e9e3] px-3 py-1.5 text-[10px] font-semibold text-[#7b8c87] disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {(item.status === 'UPLOADING' || item.status === 'UPLOADED') && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#edf1ec]">
                    <div
                      className="h-full rounded-full bg-[#6a9a7a] transition-all"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
                {item.error && <p className="mt-2 text-[10px] leading-5 text-[#a85f4e]">{item.error}</p>}
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void uploadQueuedPhotos()}
              disabled={uploading || submitting || queuedCount === 0}
              className="rounded-full bg-[#315c6e] px-4 py-2.5 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading ? 'Uploading photographs...' : `Upload ${queuedCount || ''} selected ${queuedCount === 1 ? 'photo' : 'photos'}`}
            </button>
            {failedCount > 0 && (
              <span className="text-[10px] leading-5 text-[#a85f4e]">
                {failedCount} upload(s) failed. Retry each failed photograph before submitting the batch.
              </span>
            )}
          </div>
        </div>
      )}

      <div className="mt-5 border-t border-[#e7ede6] pt-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h5 className="text-xs font-semibold text-[#526e70]">Verified original photographs</h5>
            <p className="mt-1 text-[10px] text-[#95a19a]">Only successfully registered originals are included in the submission. Remove any uploaded photograph you no longer want before submitting.</p>
          </div>
          <span className="text-xs font-semibold text-[#47745c]">{loadingAssets ? 'Loading...' : `${assets.length} ready`}</span>
        </div>

        {loadingAssets ? (
          <p className="mt-3 text-xs text-[#829196]">Loading uploaded photographs...</p>
        ) : assets.length > 0 ? (
          <div className="mt-3">
            <RawPhotoPreviewGrid
              assets={assets}
              onRemove={removeUploadedPhoto}
              onOpenRemove={() => setRemoveError('')}
              removingId={removingAssetId}
              removeError={removeError}
            />
          </div>
        ) : (
          <p className="mt-3 rounded-lg bg-white px-3 py-4 text-center text-xs text-[#95a19a]">
            No original photographs have been uploaded yet.
          </p>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10px] leading-5 text-[#95a19a]">
            Submission completes the photography assignment and records the actual time from Start to submission.
          </p>
          <button
            type="button"
            onClick={() => void submitPhotos()}
            disabled={submitting || uploading || loadingAssets || assets.length === 0 || hasUnfinishedFiles}
            className="shrink-0 rounded-full bg-[#4e8063] px-5 py-3 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Photos'}
          </button>
        </div>
      </div>

      {pendingQueueRemoval && (
        <div
          className="fixed inset-0 z-[125] flex items-center justify-center bg-[#142d36]/65 p-4 backdrop-blur-[4px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !uploading && !submitting) {
              setPendingQueueRemoval(null);
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="remove-queued-photo-title"
            aria-describedby="remove-queued-photo-description"
            className="w-full max-w-md overflow-hidden rounded-[1.6rem] border border-white/70 bg-white shadow-[0_28px_90px_rgba(12,35,45,0.32)]"
          >
            <div className="flex items-start gap-4 border-b border-[#edf0eb] px-5 py-5 sm:px-6">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fff1ed] text-[#a85f4e]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#a18457]">Photo selection</p>
                <h3 id="remove-queued-photo-title" className="mt-1 font-serif text-xl text-[#294f62]">Remove selected photograph?</h3>
                <p id="remove-queued-photo-description" className="mt-1.5 text-xs leading-5 text-[#80908d]">This file will be removed from the pending upload queue. It has not been uploaded or included in the photography submission.</p>
              </div>
              <button
                type="button"
                onClick={() => setPendingQueueRemoval(null)}
                aria-label="Close remove selected photograph dialog"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#82918c] transition hover:bg-[#f3f5f1]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" /></svg>
              </button>
            </div>
            <div className="px-5 py-5 sm:px-6">
              <div className="flex items-center gap-3 rounded-xl border border-[#e7ece5] bg-[#fafbf8] p-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-[#edf1ed] text-[#81918a]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z"/><path d="m4 16 5-5 4 4 2-2 5 5"/></svg>
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#405d67]" title={pendingQueueRemoval.file.name}>{pendingQueueRemoval.file.name}</p>
                  <p className="mt-1 text-[10px] text-[#91a09a]">{formatBytes(pendingQueueRemoval.file.size)} · Pending upload</p>
                </div>
              </div>
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => setPendingQueueRemoval(null)} className="rounded-full border border-[#dfe7df] px-5 py-3 text-[11px] font-semibold text-[#627a78] transition hover:bg-[#f7f8f5]">Keep photograph</button>
                <button type="button" onClick={confirmRemoveQueuedPhoto} className="rounded-full bg-[#a85f4e] px-5 py-3 text-[11px] font-semibold text-white transition hover:bg-[#914e40]">Remove from queue</button>
              </div>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export function StaffPhotographyPage() {
  const [sessions, setSessions] = useState<PhotographySessionRecord[]>([]);
  const [mySessions, setMySessions] = useState<PhotographySessionRecord[]>([]);
  const [photographers, setPhotographers] = useState<PhotographyStaffOption[]>([]);
  const [bookings, setBookings] = useState<BookingAdminRecord[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [sessionsLoadError, setSessionsLoadError] = useState('');
  const [notice, setNotice] = useState('');

  const [bookingId, setBookingId] = useState('');
  const [photographerId, setPhotographerId] = useState('');
  const [scheduledAt, setScheduledAt] = useState(dateTimeLocalValue(new Date()));
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [search, setSearch] = useState('');

  const schedulableBookings = useMemo(
    () => bookings.filter((booking) => !['CANCELLED', 'COMPLETED', 'ON_HOLD'].includes(booking.status)),
    [bookings],
  );

  const visibleSessions = canManage ? sessions : mySessions;
  const selectedSession = visibleSessions.find((session) => session.id === selectedSessionId) ?? null;

  const counts = useMemo(() => ({
    all: visibleSessions.length,
    upcoming: visibleSessions.filter((session) => session.status === 'SCHEDULED' || session.status === 'CONFIRMED').length,
    inProgress: visibleSessions.filter((session) => session.status === 'IN_PROGRESS').length,
    completed: visibleSessions.filter((session) => session.status === 'COMPLETED').length,
  }), [visibleSessions]);

  const filteredSessions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return [...visibleSessions]
      .filter((session) => {
        if (activeFilter === 'UPCOMING' && session.status !== 'SCHEDULED' && session.status !== 'CONFIRMED') return false;
        if (activeFilter !== 'ALL' && activeFilter !== 'UPCOMING' && session.status !== activeFilter) return false;
        if (!term) return true;
        const haystack = [
          session.booking.reference,
          session.booking.client.firstName,
          session.booking.client.lastName ?? '',
          session.booking.packageNameSnapshot,
          session.photographer.firstName,
          session.photographer.lastName,
          session.booking.occasion,
        ].join(' ').toLowerCase();
        return haystack.includes(term);
      })
      .sort((a, b) => {
        const aTime = a.scheduledAt ? new Date(a.scheduledAt).getTime() : 0;
        const bTime = b.scheduledAt ? new Date(b.scheduledAt).getTime() : 0;
        return bTime - aTime;
      });
  }, [visibleSessions, activeFilter, search]);

  useEffect(() => {
    if (!scheduleOpen && !selectedSessionId) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setScheduleOpen(false);
        setSelectedSessionId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scheduleOpen, selectedSessionId]);

  useEffect(() => {
    const modalOpen = scheduleOpen || Boolean(selectedSessionId);
    if (!modalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [scheduleOpen, selectedSessionId]);

  async function loadWorkspace() {
    setLoading(true);
    setError('');

    const [mineResult, allResult, staffResult, bookingsResult] = await Promise.allSettled([
      photographyApi.mine(),
      photographyApi.list(),
      photographyApi.eligiblePhotographers(),
      bookingManagementApi.list({ page: 1, limit: 50 }),
    ]);

    if (mineResult.status === 'fulfilled') setMySessions(mineResult.value.data);
    else setMySessions([]);

    // The eligible-photographers endpoint is protected by sessions.manage.
    const managerCanSchedule = staffResult.status === 'fulfilled';
    setCanManage(managerCanSchedule);

    if (allResult.status === 'fulfilled') {
      setSessions(allResult.value.data);
      setSessionsLoadError('');
    } else {
      setSessions([]);
      setSessionsLoadError(errorMessage(allResult.reason, 'The studio session list could not be loaded.'));
    }

    if (staffResult.status === 'fulfilled') setPhotographers(staffResult.value.data);
    else setPhotographers([]);

    if (bookingsResult.status === 'fulfilled') setBookings(bookingsResult.value.data.items);
    else setBookings([]);

    const loadIssues: string[] = [];

    if (!managerCanSchedule) {
      loadIssues.push(
        `Scheduling access could not be verified: ${errorMessage(
          staffResult.status === 'rejected' ? staffResult.reason : undefined,
          'The eligible-staff list could not be loaded.',
        )} Your staff role needs the sessions.manage permission to schedule photography sessions.`,
      );
    }

    if (managerCanSchedule && allResult.status === 'rejected') {
      loadIssues.push(
        `You have scheduling access, but the studio session list could not be loaded: ${errorMessage(
          allResult.reason,
          'The sessions endpoint returned an error.',
        )}`,
      );
    }

    if (managerCanSchedule && bookingsResult.status === 'rejected') {
      loadIssues.push(
        `Scheduling access is available, but bookings could not be loaded: ${errorMessage(
          bookingsResult.reason,
          'The bookings endpoint returned an error.',
        )} Check that your role has bookings.read permission.`,
      );
    }

    if (!managerCanSchedule && mineResult.status === 'rejected') {
      const mineError = errorMessage(mineResult.reason, 'Your assigned photography sessions could not be loaded.');
      loadIssues.push(mineError);
      setSessionsLoadError(mineError);
    } else if (!managerCanSchedule && mineResult.status === 'fulfilled') {
      setSessionsLoadError('');
    }

    setError(loadIssues.join(' '));
    setLoading(false);
  }

  useEffect(() => {
    void loadWorkspace();
    // Load once on page entry; refresh is triggered explicitly by the user or after mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function scheduleSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (!bookingId || !photographerId || !scheduledAt) {
        throw new Error('Select a booking, an assigned staff member and a session date.');
      }

      const input: CreatePhotographySessionInput = {
        bookingId,
        photographerId,
        scheduledAt: new Date(scheduledAt).toISOString(),
        durationMinutes: Number(durationMinutes),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      };

      const response = await photographyApi.create(input);
      setNotice(`Photography session scheduled for booking ${response.data.booking.reference}.`);
      setBookingId('');
      setPhotographerId('');
      setScheduledAt(dateTimeLocalValue(new Date()));
      setDurationMinutes('60');
      setLocation('');
      setNotes('');
      setScheduleOpen(false);
      await loadWorkspace();
    } catch (caught) {
      setError(errorMessage(caught, 'Could not schedule the photography session.'));
    } finally {
      setSaving(false);
    }
  }

  async function changeSessionStatus(
    session: PhotographySessionRecord,
    status: 'IN_PROGRESS' | 'CANCELLED',
  ) {
    setUpdatingId(session.id);
    setError('');
    setNotice('');

    try {
      const reason = status === 'CANCELLED'
        ? window.prompt('Why is this photography session being cancelled?')
        : undefined;
      if (status === 'CANCELLED' && !reason?.trim()) return;

      await photographyApi.updateStatus(session.id, status, reason?.trim());
      setNotice(`Session ${session.booking.reference} marked ${formatStatus(status).toLowerCase()}.`);
      await loadWorkspace();
    } catch (caught) {
      setError(errorMessage(caught, 'Could not update the photography session.'));
    } finally {
      setUpdatingId(null);
    }
  }

  function handlePhotoSubmission(session: PhotographySessionRecord, photoCount: number) {
    setNotice(`${photoCount} original photograph${photoCount === 1 ? '' : 's'} submitted for ${session.booking.reference}. The photography assignment is completed.`);
    void loadWorkspace();
  }

  function openScheduleModal() {
    setBookingId('');
    setPhotographerId('');
    setScheduledAt(dateTimeLocalValue(new Date()));
    setDurationMinutes('60');
    setLocation('');
    setNotes('');
    setScheduleOpen(true);
  }

  function statusClasses(status: PhotographySessionStatus) {
    if (status === 'COMPLETED') return 'bg-[#eaf3eb] text-[#4d7959]';
    if (status === 'IN_PROGRESS') return 'bg-[#e8f0f6] text-[#476d89]';
    if (status === 'CANCELLED') return 'bg-[#f8ece9] text-[#a66b58]';
    return 'bg-[#f4f0e6] text-[#8c754c]';
  }

  const filterTabs = [
    { key: 'ALL', label: 'All sessions', count: counts.all },
    { key: 'UPCOMING', label: 'Upcoming', count: counts.upcoming },
    { key: 'IN_PROGRESS', label: 'In progress', count: counts.inProgress },
    { key: 'COMPLETED', label: 'Completed', count: counts.completed },
    { key: 'CANCELLED', label: 'Cancelled', count: visibleSessions.filter((session) => session.status === 'CANCELLED').length },
  ] as const;

  return (
    <main className="min-h-screen bg-[#f4f5f2] px-4 py-7 text-[#294653] sm:px-6 lg:px-9 lg:py-9">
      <div className="mx-auto max-w-[1440px]">
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#a18457]">
              <span>Studio operations</span><span className="text-[#c6c9c1]">/</span><span>Photography</span>
            </div>
            <h1 className="mt-2 font-serif text-3xl tracking-tight text-[#254b5d] sm:text-[2.5rem]">Photography management</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#74858a]">
              Coordinate shoots, monitor original-photo submissions and keep every booking moving.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <Link
                to="/staff/photography/incoming"
                className="inline-flex items-center gap-2 rounded-xl border border-[#dce7df] bg-white px-4 py-3 text-xs font-semibold text-[#4d7661] shadow-sm transition hover:border-[#a9c2b1] hover:bg-[#f7faf7] focus:outline-none focus:ring-4 focus:ring-[#7da58b]/15"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M4 4.75h16v14.5H4z" strokeLinejoin="round" />
                  <path d="M4 8.5h16M8 4.75v3.5m8-3.5v3.5M8 13h8m-8 3h5" strokeLinecap="round" />
                </svg>
                Incoming originals
                <span aria-hidden="true" className="text-sm">→</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#dce3df] bg-white px-4 py-3 text-xs font-semibold text-[#536d75] shadow-sm transition hover:border-[#b8c9c1] hover:bg-[#fbfcfa] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {loading ? 'Refreshing' : 'Refresh'}
            </button>
            {canManage && (
              <button
                type="button"
                onClick={openScheduleModal}
                className="inline-flex items-center gap-2 rounded-xl bg-[#294f62] px-5 py-3 text-xs font-semibold text-white shadow-[0_8px_18px_rgba(41,79,98,0.16)] transition hover:bg-[#203f50] focus:outline-none focus:ring-4 focus:ring-[#294f62]/15"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14" strokeLinecap="round" /></svg>
                Schedule shoot
              </button>
            )}
          </div>
        </header>

        {(error || notice) && (
          <div className="mt-5 space-y-2">
            {error && <div role="alert" className="rounded-xl border border-[#ead7d0] bg-[#fff8f5] px-4 py-3 text-xs leading-5 text-[#9e604e]">{error}</div>}
            {notice && <div role="status" className="rounded-xl border border-[#d8e6d9] bg-[#f1f7f1] px-4 py-3 text-xs leading-5 text-[#4d7959]">{notice}</div>}
          </div>
        )}

        <section className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            { label: 'Total sessions', value: counts.all, detail: 'Across your visible workspace', icon: 'calendar' },
            { label: 'Upcoming shoots', value: counts.upcoming, detail: 'Scheduled and confirmed', icon: 'clock' },
            { label: 'Active shoots', value: counts.inProgress, detail: 'Originals being collected', icon: 'camera' },
            { label: 'Completed shoots', value: counts.completed, detail: 'Originals submitted', icon: 'check' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-[#e4e9e4] bg-white p-4 shadow-[0_3px_12px_rgba(34,61,69,0.025)] sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-medium text-[#829096]">{stat.label}</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight text-[#294f62]">{stat.value.toString().padStart(2, '0')}</p>
                  <p className="mt-1 text-[10px] leading-4 text-[#9aa5a3]">{stat.detail}</p>
                </div>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#f2f5f1] text-[#668174]">
                  {stat.icon === 'calendar' && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17" strokeLinecap="round"/></svg>}
                  {stat.icon === 'clock' && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2" strokeLinecap="round"/></svg>}
                  {stat.icon === 'camera' && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 8.5h3l1.5-2h7l1.5 2h3A1.5 1.5 0 0 1 21.5 10v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="13.5" r="3.5"/></svg>}
                  {stat.icon === 'check' && <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m5 12.5 4.2 4.2L19.5 6.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                </span>
              </div>
            </div>
          ))}
        </section>

        <section className="mt-8 overflow-hidden rounded-2xl border border-[#e2e8e3] bg-white shadow-[0_4px_18px_rgba(34,61,69,0.03)]">
          <div className="border-b border-[#edf0ec] px-4 py-5 sm:px-6">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#a18457]">Session register</p>
                <h2 className="mt-1 font-serif text-2xl text-[#294f62]">Photography jobs</h2>
                <p className="mt-1 text-xs text-[#879499]">Open a session to review its details and manage the original-photo upload.</p>
              </div>
              <div className="relative w-full lg:max-w-[310px]">
                <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9aa6a5]" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5" strokeLinecap="round"/></svg>
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search customer, booking or photographer"
                  className="w-full rounded-xl border border-[#e3e9e4] bg-[#fbfcfa] py-3 pl-9 pr-3 text-xs text-[#34535f] outline-none transition placeholder:text-[#a1acab] focus:border-[#91aa9c] focus:bg-white focus:ring-3 focus:ring-[#91aa9c]/15"
                />
              </div>
            </div>
            <div className="mt-5 flex gap-1 overflow-x-auto pb-0.5">
              {filterTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveFilter(tab.key)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold transition ${activeFilter === tab.key ? 'bg-[#294f62] text-white shadow-sm' : 'text-[#788a8e] hover:bg-[#f3f6f2] hover:text-[#395d69]'}`}
                >
                  {tab.label}
                  <span className={`rounded-md px-1.5 py-0.5 text-[9px] tabular-nums ${activeFilter === tab.key ? 'bg-white/15 text-white' : 'bg-[#f0f3ef] text-[#869491]'}`}>{tab.count}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="grid min-h-[260px] place-items-center px-6 py-14 text-center">
              <div><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#dce7df] border-t-[#527a68]"/><p className="mt-4 text-xs text-[#849397]">Loading photography sessions…</p></div>
            </div>
          ) : sessionsLoadError ? (
            <div role="alert" className="px-6 py-14 text-center text-sm text-[#a85f4e]">Could not load photography sessions: {sessionsLoadError}</div>
          ) : filteredSessions.length ? (
            <div className="divide-y divide-[#edf0ec]">
              {filteredSessions.map((session) => (
                <article key={session.id} className="px-4 py-4 transition hover:bg-[#fcfdfa] sm:px-6">
                  <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
                    <div className="flex min-w-0 items-start gap-3 sm:gap-4">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f1f4ef] font-serif text-base text-[#668172]">
                        {(session.booking.client.firstName[0] ?? 'C').toUpperCase()}{(session.booking.client.lastName?.[0] ?? '').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-[#345461]">{session.booking.client.firstName} {session.booking.client.lastName ?? ''}</h3>
                          <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.07em] ${statusClasses(session.status)}`}>{formatStatus(session.status)}</span>
                        </div>
                        <p className="mt-1 text-[10px] font-semibold tracking-wide text-[#a18457]">{session.booking.reference}</p>
                        <p className="mt-2 truncate text-xs text-[#637980]">{session.booking.packageNameSnapshot} <span className="px-1 text-[#c3cbc5]">·</span> {session.booking.occasion}</p>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-[#8b999b]">
                          <span className="inline-flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0" strokeLinecap="round"/></svg>{staffName(session.photographer)}</span>
                          <span className="inline-flex items-center gap-1.5"><svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2" strokeLinecap="round"/></svg>{formatDate(session.scheduledAt)}</span>
                          <span>{session.durationMinutes} min slot</span>
                          {session.location && <span>{session.location}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pl-14 xl:pl-0">
                      {(session.status === 'SCHEDULED' || session.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          disabled={updatingId === session.id}
                          onClick={() => void changeSessionStatus(session, 'IN_PROGRESS')}
                          className="rounded-lg bg-[#eaf1ec] px-3.5 py-2.5 text-[10px] font-semibold text-[#4c765d] transition hover:bg-[#dce9df] disabled:opacity-50"
                        >
                          {updatingId === session.id ? 'Updating…' : 'Start shoot'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(session.id)}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#dfe7e1] bg-white px-3.5 py-2.5 text-[10px] font-semibold text-[#486670] transition hover:border-[#b7c9bd] hover:bg-[#f8faf7]"
                      >
                        View details <span aria-hidden="true">→</span>
                      </button>
                      {canManage && (session.status === 'SCHEDULED' || session.status === 'CONFIRMED') && (
                        <button
                          type="button"
                          disabled={updatingId === session.id}
                          onClick={() => void changeSessionStatus(session, 'CANCELLED')}
                          className="rounded-lg px-2.5 py-2.5 text-[10px] font-medium text-[#a77a69] transition hover:bg-[#fbf3f0] disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                  {session.status === 'COMPLETED' && (
                    <div className="ml-14 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#62806b] sm:ml-[3.75rem]">
                      <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#6a9877]"/> Original-photo submission completed</span>
                      {session.completedAt && <span>{formatDate(session.completedAt)}</span>}
                      {typeof session.actualDurationSeconds === 'number' && <span>Actual working time: {Math.floor(session.actualDurationSeconds / 3600)}h {Math.floor((session.actualDurationSeconds % 3600) / 60)}m</span>}
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="px-6 py-16 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f1f5f0] text-[#739080]">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M7.5 3v4M16.5 3v4M3.5 10h17" strokeLinecap="round"/></svg>
              </div>
              <h3 className="mt-4 font-serif text-xl text-[#345563]">No sessions found</h3>
              <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-[#8b999b]">
                {search ? 'Try another search term or clear the current filter.' : canManage ? 'Schedule a photography session to get your studio workflow started.' : 'Photography assignments allocated to you will appear here.'}
              </p>
              {canManage && !search && (
                <button type="button" onClick={openScheduleModal} className="mt-4 rounded-lg bg-[#294f62] px-4 py-2.5 text-[10px] font-semibold text-white hover:bg-[#203f50]">Schedule first shoot</button>
              )}
            </div>
          )}
        </section>

        <footer className="mt-5 flex flex-col justify-between gap-1 px-1 text-[10px] text-[#9aa5a2] sm:flex-row">
          <span>{canManage ? 'Studio-wide photography register' : 'Your assigned photography work'}</span>
          <span>Obest Photo Studio · Photography operations</span>
        </footer>
      </div>

      {scheduleOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-[#132d38]/55 p-3 backdrop-blur-[3px] sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) setScheduleOpen(false);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="schedule-modal-title" className="my-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-white/50 bg-white shadow-[0_24px_90px_rgba(12,35,45,0.28)]">
            <div className="flex items-start justify-between gap-4 bg-[#294f62] px-5 py-5 text-white sm:px-7">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#d5bd91]">New assignment</p>
                <h2 id="schedule-modal-title" className="mt-1 font-serif text-2xl">Schedule a photography session</h2>
                <p className="mt-1 text-[11px] leading-5 text-[#d8e2e3]">Choose a booking, assign a photographer and set the shoot details.</p>
              </div>
              <button type="button" aria-label="Close schedule dialog" disabled={saving} onClick={() => setScheduleOpen(false)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-50">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round"/></svg>
              </button>
            </div>

            <form onSubmit={(event) => void scheduleSession(event)} className="max-h-[calc(100dvh-150px)] space-y-5 overflow-y-auto px-5 py-6 sm:px-7">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-[11px] font-semibold text-[#506b73] sm:col-span-2">
                  Booking / customer <span className="text-[#b26f5b]">*</span>
                  <select required value={bookingId} onChange={(event) => setBookingId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal text-[#35535f] outline-none transition focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15">
                    <option value="">Choose a booking</option>
                    {schedulableBookings.map((booking) => (
                      <option key={booking.id} value={booking.id}>
                        {booking.reference} · {booking.client.firstName} {booking.client.lastName ?? ''} · {booking.packageNameSnapshot}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-[11px] font-semibold text-[#506b73] sm:col-span-2">
                  Assign cameraman / photographer <span className="text-[#b26f5b]">*</span>
                  <select required value={photographerId} onChange={(event) => setPhotographerId(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal text-[#35535f] outline-none transition focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15">
                    <option value="">Choose a staff member</option>
                    {photographers.map((staff) => (
                      <option key={staff.id} value={staff.id}>{staffName(staff)}{staff.email ? ` · ${staff.email}` : ''}</option>
                    ))}
                  </select>
                  <span className="mt-1.5 block text-[10px] font-normal text-[#93a09e]">The assigned staff member will see this shoot in their photography workspace.</span>
                </label>

                <label className="block text-[11px] font-semibold text-[#506b73]">
                  Shoot date and time <span className="text-[#b26f5b]">*</span>
                  <input required type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} min={dateTimeLocalValue(new Date())} className="mt-2 w-full rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal text-[#35535f] outline-none focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15" />
                </label>

                <label className="block text-[11px] font-semibold text-[#506b73]">
                  Appointment duration
                  <div className="mt-2 flex items-center rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] focus-within:border-[#8eaa9b] focus-within:ring-3 focus-within:ring-[#8eaa9b]/15">
                    <input required type="number" min="15" max="720" step="15" value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} className="w-full rounded-xl bg-transparent px-3.5 py-3 text-xs font-normal text-[#35535f] outline-none" />
                    <span className="pr-3.5 text-[10px] text-[#93a09e]">minutes</span>
                  </div>
                </label>

                <label className="block text-[11px] font-semibold text-[#506b73] sm:col-span-2">
                  Shoot location
                  <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Studio or event location" className="mt-2 w-full rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal text-[#35535f] outline-none transition placeholder:text-[#a2aeaa] focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15" />
                </label>

                <label className="block text-[11px] font-semibold text-[#506b73] sm:col-span-2">
                  Instructions / shoot brief
                  <textarea rows={4} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Equipment, creative direction, customer arrangements or other instructions…" className="mt-2 w-full resize-y rounded-xl border border-[#dfe7e1] bg-[#fcfdfb] px-3.5 py-3 text-xs font-normal leading-5 text-[#35535f] outline-none transition placeholder:text-[#a2aeaa] focus:border-[#8eaa9b] focus:bg-white focus:ring-3 focus:ring-[#8eaa9b]/15" />
                </label>
              </div>

              {(!schedulableBookings.length || !photographers.length) && (
                <div className="rounded-xl border border-[#eee5d4] bg-[#fbf8f0] px-3.5 py-3 text-[10px] leading-5 text-[#8b7955]">
                  {!schedulableBookings.length && bookings.length === 0 && 'No bookings are available. Check your bookings.read permission and the bookings register.'}
                  {!schedulableBookings.length && bookings.length > 0 && 'There are currently no eligible bookings to schedule.'}
                  {!!schedulableBookings.length && !photographers.length && 'No active staff members are available with photography-session permissions.'}
                </div>
              )}

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-[#edf0ec] pt-4 sm:flex-row">
                <button type="button" disabled={saving} onClick={() => setScheduleOpen(false)} className="rounded-xl border border-[#dfe7e1] bg-white px-5 py-3 text-xs font-semibold text-[#62777d] transition hover:bg-[#f8faf7] disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={saving || !schedulableBookings.length || !photographers.length} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#294f62] px-5 py-3 text-xs font-semibold text-white shadow-sm transition hover:bg-[#203f50] disabled:cursor-not-allowed disabled:opacity-50">
                  {saving && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/35 border-t-white"/>}
                  {saving ? 'Creating assignment…' : 'Create photography assignment'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {selectedSession && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto bg-[#132d38]/55 p-3 backdrop-blur-[3px] sm:p-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedSessionId(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="session-modal-title" className="my-auto max-h-[calc(100dvh-24px)] w-full max-w-5xl overflow-hidden rounded-2xl border border-white/50 bg-[#f8faf7] shadow-[0_24px_90px_rgba(12,35,45,0.28)] sm:max-h-[calc(100dvh-48px)]">
            <div className="flex items-start justify-between gap-4 bg-white px-5 py-5 sm:px-7">
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#a18457]">Photography job · {selectedSession.booking.reference}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <h2 id="session-modal-title" className="font-serif text-2xl text-[#294f62]">{selectedSession.booking.client.firstName} {selectedSession.booking.client.lastName ?? ''}</h2>
                  <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.07em] ${statusClasses(selectedSession.status)}`}>{formatStatus(selectedSession.status)}</span>
                </div>
                <p className="mt-1 text-xs text-[#829096]">{selectedSession.booking.packageNameSnapshot} · {selectedSession.booking.occasion}</p>
              </div>
              <button type="button" aria-label="Close session details" onClick={() => setSelectedSessionId(null)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#e4eae5] bg-white text-[#6e8185] transition hover:bg-[#f2f5f1]">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round"/></svg>
              </button>
            </div>
            <div className="max-h-[calc(100dvh-105px)] overflow-y-auto px-4 py-5 sm:px-7 sm:py-6">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: 'Assigned photographer', value: staffName(selectedSession.photographer) },
                  { label: 'Scheduled date', value: formatDate(selectedSession.scheduledAt) },
                  { label: 'Appointment duration', value: `${selectedSession.durationMinutes} minutes` },
                  { label: 'Shoot location', value: selectedSession.location || 'Not specified' },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-[#e5ebe5] bg-white px-3.5 py-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[#98a4a1]">{item.label}</p>
                    <p className="mt-1.5 text-xs font-semibold text-[#45616b]">{item.value}</p>
                  </div>
                ))}
              </div>

              {selectedSession.notes && (
                <div className="mt-3 rounded-xl border border-[#e5ebe5] bg-white p-4">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-[#98a4a1]">Shoot instructions</p>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-6 text-[#657a80]">{selectedSession.notes}</p>
                </div>
              )}

              {(selectedSession.status === 'SCHEDULED' || selectedSession.status === 'CONFIRMED') && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2eae3] bg-white p-4">
                  <div>
                    <p className="text-xs font-semibold text-[#405f69]">This shoot has not started</p>
                    <p className="mt-1 text-[10px] text-[#8b999b]">The work timer starts when the assigned photographer starts the shoot.</p>
                  </div>
                  <button type="button" disabled={updatingId === selectedSession.id} onClick={() => void changeSessionStatus(selectedSession, 'IN_PROGRESS')} className="rounded-lg bg-[#294f62] px-4 py-2.5 text-[10px] font-semibold text-white transition hover:bg-[#203f50] disabled:opacity-50">{updatingId === selectedSession.id ? 'Starting…' : 'Start shoot'}</button>
                </div>
              )}

              {selectedSession.status === 'IN_PROGRESS' && (
                <div className="mt-4">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-[#a18457]">Original photo intake</p>
                      <h3 className="mt-1 font-serif text-xl text-[#294f62]">Photographer submission</h3>
                    </div>
                    <span className="rounded-full bg-[#e8f0f6] px-3 py-1.5 text-[9px] font-bold text-[#476d89]">In progress</span>
                  </div>
                  <RawPhotoUploadWorkspace
                    session={selectedSession}
                    onSubmitted={(photoCount) => handlePhotoSubmission(selectedSession, photoCount)}
                  />
                </div>
              )}

              {selectedSession.status === 'COMPLETED' && (
                <div className="mt-4 rounded-xl border border-[#dce9dc] bg-[#f0f7f0] p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-[#5c8968]">
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 12.5 4.2 4.2L19.5 6.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#456e50]">Original photographs submitted</p>
                      <p className="mt-1 text-[11px] leading-5 text-[#6f8b75]">{selectedSession.completedAt ? `Submitted ${formatDate(selectedSession.completedAt)}.` : 'The photographer has completed this assignment.'}</p>
                      {typeof selectedSession.actualDurationSeconds === 'number' && <p className="mt-1 text-[11px] text-[#6f8b75]">Recorded working time: {Math.floor(selectedSession.actualDurationSeconds / 3600)}h {Math.floor((selectedSession.actualDurationSeconds % 3600) / 60)}m.</p>}
                    </div>
                  </div>
                </div>
              )}

              {selectedSession.status === 'COMPLETED' && (
                <ReadOnlyRawPhotoGallery sessionId={selectedSession.id} />
              )}

              {selectedSession.status === 'CANCELLED' && (
                <div className="mt-4 rounded-xl border border-[#efdfd9] bg-[#fff8f5] p-4 text-xs text-[#9d705f]">This photography session has been cancelled.</div>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
