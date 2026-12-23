import { useEffect, useMemo, useState } from 'react';

import {
  editingApi,
  type EditingAssignment,
} from '../lib/editing.api';

const pageClass =
  'min-h-screen bg-[#f7f5ef] px-4 py-8 text-[#315767] sm:px-7 lg:px-10 lg:py-10';

const MAX_EDITED_FILE_BYTES = 50 * 1024 * 1024;

function formatDate(value: string | null) {
  if (!value) return 'No deadline';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';

  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function statusLabel(status: string) {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function mimeTypeForFile(file: File) {
  if (file.type) return file.type;

  const extension = file.name.split('.').pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    tif: 'image/tiff',
    tiff: 'image/tiff',
  };

  return extension ? mimeTypes[extension] ?? '' : '';
}

async function cloudinaryErrorMessage(response: Response) {
  try {
    const body = (await response.json()) as {
      error?: { message?: string };
    };
    return body.error?.message || `Cloudinary upload failed (${response.status}).`;
  } catch {
    return `Cloudinary upload failed (${response.status}).`;
  }
}

export function StaffEditingTasksPage() {
  const [tasks, setTasks] = useState<EditingAssignment[]>([]);
  const [selected, setSelected] = useState<EditingAssignment | null>(null);

  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [downloadingItemId, setDownloadingItemId] = useState<string | null>(null);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadTasks() {
    setLoading(true);
    setError('');

    try {
      const response = await editingApi.listMine();
      setTasks(response.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not load your editing assignments.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTasks();
  }, []);

  async function refreshSelectedTask(taskId: string) {
    const [taskResponse, listResponse] = await Promise.all([
      editingApi.getMine(taskId),
      editingApi.listMine(),
    ]);

    setSelected(taskResponse.data);
    setTasks(listResponse.data);
  }

  async function openTask(taskId: string) {
    setError('');
    setNotice('');

    try {
      const response = await editingApi.getMine(taskId);
      setSelected(response.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not retrieve this assignment.',
      );
    }
  }

  async function startTask() {
    if (!selected || starting) return;

    setStarting(true);
    setError('');
    setNotice('');

    try {
      await editingApi.start(selected.id);
      await refreshSelectedTask(selected.id);
      setNotice('Assignment started. You can now download originals and upload edited photographs.');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not start this assignment.',
      );
    } finally {
      setStarting(false);
    }
  }

  async function downloadOriginal(taskItemId: string) {
    if (!selected || selected.status !== 'IN_PROGRESS' || downloadingItemId) return;

    setDownloadingItemId(taskItemId);
    setError('');
    setNotice('');

    try {
      const response = await editingApi.getOriginalDownloadUrl(
        selected.id,
        taskItemId,
      );

      // The API issues a short-lived Cloudinary private-download URL only
      // after verifying the editor owns this task item.
      window.location.assign(response.data.downloadUrl);
      setNotice(`Download authorised for ${response.data.fileName}. The link expires at ${formatDate(response.data.expiresAt)}.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not authorise the original photograph download.',
      );
    } finally {
      setDownloadingItemId(null);
    }
  }

  async function uploadEditedFile(taskItemId: string, file: File) {
    if (!selected || selected.status !== 'IN_PROGRESS' || uploadingItemId) return;

    if (file.size <= 0 || file.size > MAX_EDITED_FILE_BYTES) {
      setError('Choose a non-empty edited image up to 50 MB.');
      return;
    }

    const mimeType = mimeTypeForFile(file);
    const allowedMimeTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/tiff',
    ]);

    if (!allowedMimeTypes.has(mimeType)) {
      setError('Edited files must be JPG, PNG, WebP or TIFF.');
      return;
    }

    setUploadingItemId(taskItemId);
    setError('');
    setNotice('');

    try {
      const intentResponse = await editingApi.createEditedPhotoUploadIntent(
        selected.id,
        taskItemId,
        {
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
        },
      );

      const intent = intentResponse.data;
      const formData = new FormData();
      formData.append('file', file);

      for (const [key, value] of Object.entries(intent.uploadFields)) {
        formData.append(key, value);
      }

      // The browser uploads directly to Cloudinary. The API never receives
      // the image bytes and never trusts this response as proof of storage.
      const cloudinaryResponse = await fetch(intent.uploadUrl, {
        method: 'POST',
        body: formData,
      });

      if (!cloudinaryResponse.ok) {
        throw new Error(await cloudinaryErrorMessage(cloudinaryResponse));
      }

      // The API verifies the uploaded asset with Cloudinary's Admin API,
      // checks the signed intent and records an EditingRevision.
      await editingApi.completeEditedPhotoUpload(
        selected.id,
        taskItemId,
        intent.intentToken,
      );

      await refreshSelectedTask(selected.id);
      setNotice(`${file.name} was uploaded and verified successfully.`);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not upload the edited photograph.',
      );
    } finally {
      setUploadingItemId(null);
    }
  }

  async function submitAssignmentForReview() {
    if (!selected || submitting) return;

    setSubmitting(true);
    setError('');
    setNotice('');

    try {
      await editingApi.submitForReview(selected.id);
      await refreshSelectedTask(selected.id);
      setNotice('Your editing assignment has been submitted to the Secretary for review.');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Could not submit the assignment for review.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const activeCount = useMemo(
    () => tasks.filter((task) => task.status === 'IN_PROGRESS').length,
    [tasks],
  );

  const pendingCount = useMemo(
    () => tasks.filter((task) => task.status === 'ASSIGNED').length,
    [tasks],
  );

  const revisionCount = useMemo(
    () => tasks.filter((task) => task.status === 'REVISION_REQUESTED').length,
    [tasks],
  );

  const allEditedPhotosUploaded = Boolean(
    selected &&
    selected.items.length > 0 &&
    selected.items.every((item) => item.status === 'SUBMITTED' || item.status === 'APPROVED'),
  );

  return (
    <main className={pageClass}>
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#a17c4e]">
            Photo production
          </p>

          <h1 className="mt-3 font-serif text-3xl text-[#254f62] sm:text-4xl">
            My Editing Tasks
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-7 text-[#71838a]">
            View your assigned photographs, download private originals,
            upload edited versions and submit completed work for review.
          </p>
        </div>

        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Assigned', value: pendingCount },
            { label: 'In progress', value: activeCount },
            { label: 'Revision requested', value: revisionCount },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[#e8e4d8] bg-white p-5"
            >
              <p className="text-xs text-[#71838a]">{item.label}</p>
              <p className="mt-2 text-3xl font-semibold text-[#254f62]">
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
          >
            {notice}
          </div>
        )}

        <div className="grid items-start gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="rounded-2xl border border-[#e8e4d8] bg-white p-5">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-serif text-xl text-[#254f62]">
                Assigned work
              </h2>

              <button
                type="button"
                onClick={() => void loadTasks()}
                disabled={loading}
                className="text-xs font-semibold text-[#a17c4e] hover:underline disabled:opacity-50"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>

            {loading ? (
              <p className="py-8 text-sm text-[#71838a]">
                Loading assignments...
              </p>
            ) : tasks.length === 0 ? (
              <div className="rounded-xl bg-[#f7f5ef] p-7 text-center">
                <h3 className="font-medium text-[#254f62]">
                  No editing assignments yet
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#71838a]">
                  New assignments from the Secretary will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void openTask(task.id)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      selected?.id === task.id
                        ? 'border-[#a17c4e] bg-[#faf8f2]'
                        : 'border-[#eeeae1] hover:border-[#c9b18a]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-[#254f62]">
                          {task.title}
                        </p>

                        <p className="mt-1 text-xs text-[#71838a]">
                          {task.booking.reference}
                        </p>
                      </div>

                      <span className="rounded-full bg-[#f1efe8] px-3 py-1 text-[10px] font-semibold">
                        {statusLabel(task.status)}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-[#71838a]">
                      <span>{task.items.length} photographs</span>
                      <span>Due: {formatDate(task.dueAt)}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-[#e8e4d8] bg-white p-5">
            {!selected ? (
              <div className="flex min-h-64 items-center justify-center text-center">
                <div>
                  <h2 className="font-serif text-xl text-[#254f62]">
                    Assignment details
                  </h2>
                  <p className="mt-2 text-sm text-[#71838a]">
                    Select an assignment to view its instructions and photographs.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#a17c4e]">
                      {selected.booking.reference}
                    </p>

                    <h2 className="mt-2 font-serif text-2xl text-[#254f62]">
                      {selected.title}
                    </h2>

                    <p className="mt-2 text-sm text-[#71838a]">
                      Customer: {selected.booking.client.firstName}{' '}
                      {selected.booking.client.lastName ?? ''}
                    </p>
                  </div>

                  <span className="rounded-full bg-[#f1efe8] px-3 py-1.5 text-xs font-semibold">
                    {statusLabel(selected.status)}
                  </span>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-[#f7f5ef] p-4">
                  <div>
                    <p className="text-xs text-[#71838a]">Priority</p>
                    <p className="mt-1 font-semibold">{selected.priority}</p>
                  </div>

                  <div>
                    <p className="text-xs text-[#71838a]">Deadline</p>
                    <p className="mt-1 text-sm font-semibold">
                      {formatDate(selected.dueAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <h3 className="font-semibold text-[#254f62]">
                    Editing instructions
                  </h3>

                  <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-[#71838a]">
                    {selected.instructions || 'No additional instructions provided.'}
                  </p>
                </div>

                {selected.status === 'REVISION_REQUESTED' && selected.reviews?.some(
                  (review) => review.taskItemId === null && review.decision === 'REVISION_REQUESTED',
                ) && (
                  <section className="mt-6 rounded-xl border border-[#f0d9d1] bg-[#fff7f3] p-4">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#a45e4d]">Secretary feedback · Assignment note</p>
                    {selected.reviews
                      .filter((review) => review.taskItemId === null && review.decision === 'REVISION_REQUESTED')
                      .map((review, index) => (
                        <div key={`${review.createdAt}-${index}`} className="mt-3 border-t border-[#f1ded7] pt-3 first:border-0 first:pt-0">
                          <span className="text-[9px] text-[#ad8379]">{formatDate(review.createdAt)}</span>
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-6 text-[#805d55]">
                            {review.notes || 'The Secretary requested a revision. Please contact the Secretary for more detail.'}
                          </p>
                        </div>
                      ))}
                  </section>
                )}

                <div className="mt-7">
                  <h3 className="mb-4 font-semibold text-[#254f62]">
                    Photographs assigned ({selected.items.length})
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {selected.items.map((item) => (
                      <article
                        key={item.id}
                        className="overflow-hidden rounded-xl border border-[#eeeae1]"
                      >
                        <div className="aspect-[4/3] bg-[#f7f5ef]">
                          {item.photo.previewUrl ? (
                            <img
                              src={item.photo.previewUrl}
                              alt={item.photo.originalFileName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full items-center justify-center p-3 text-center text-xs text-[#71838a]">
                              Watermarked preview unavailable
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 p-3">
                          <div>
                            <p className="truncate text-xs font-semibold">
                              {item.photo.originalFileName}
                            </p>
                            <p className="mt-1 text-[10px] text-[#71838a]">
                              {statusLabel(item.status)}
                            </p>
                          </div>

                          {selected.reviews?.filter(
                            (review) => review.taskItemId === item.id && review.decision === 'REVISION_REQUESTED',
                          ).map((review, index) => (
                            <div key={`${review.createdAt}-${index}`} className="rounded-lg border border-[#f0d9d1] bg-[#fff7f3] p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-[#a45e4d]">{item.status === 'REVISION_REQUESTED' || item.status === 'IN_PROGRESS' ? 'Secretary requested changes' : 'Previous revision notes'}</p>
                                <span className="text-[9px] text-[#ad8379]">{formatDate(review.createdAt)}</span>
                              </div>
                              <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-5 text-[#805d55]">
                                {review.notes || 'Please review this photograph with the Secretary.'}
                              </p>
                            </div>
                          ))}

                          {selected.status === 'IN_PROGRESS' && item.status === 'IN_PROGRESS' ? (
                            <div className="grid grid-cols-1 gap-2">
                              <button
                                type="button"
                                onClick={() => void downloadOriginal(item.id)}
                                disabled={downloadingItemId !== null || uploadingItemId !== null}
                                className="rounded-lg border border-[#254f62] px-3 py-2 text-xs font-semibold text-[#254f62] hover:bg-[#f7f5ef] disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {downloadingItemId === item.id
                                  ? 'Preparing download...'
                                  : 'Download original'}
                              </button>

                              <label
                                className={`cursor-pointer rounded-lg px-3 py-2 text-center text-xs font-semibold text-white ${
                                  uploadingItemId === item.id
                                    ? 'bg-[#8b9da2]'
                                    : 'bg-[#254f62] hover:bg-[#315f73]'
                                }`}
                              >
                                {uploadingItemId === item.id
                                  ? 'Uploading and verifying...'
                                  : 'Upload edited photograph'}

                                <input
                                  type="file"
                                  accept=".jpg,.jpeg,.png,.webp,.tif,.tiff,image/jpeg,image/png,image/webp,image/tiff"
                                  className="sr-only"
                                  disabled={uploadingItemId !== null || downloadingItemId !== null}
                                  onChange={(event) => {
                                    const file = event.currentTarget.files?.[0];
                                    event.currentTarget.value = '';
                                    if (file) void uploadEditedFile(item.id, file);
                                  }}
                                />
                              </label>
                            </div>
                          ) : selected.status === 'IN_PROGRESS' ? (
                            <p className="rounded-lg bg-[#f7f5ef] p-2 text-center text-[11px] leading-5 text-[#71838a]">
                              {item.status === 'APPROVED'
                                ? 'This photograph has been approved and is locked.'
                                : item.status === 'SUBMITTED'
                                  ? 'This photograph has already been submitted. It is locked while the other photographs are being completed.'
                                  : 'This photograph is not currently assigned for editing.'}
                            </p>
                          ) : (
                            <p className="rounded-lg bg-[#f7f5ef] p-2 text-center text-[11px] text-[#71838a]">
                              Start the assignment to access photographs assigned for editing.
                            </p>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>

                {['ASSIGNED', 'REVISION_REQUESTED'].includes(selected.status) && (
                  <button
                    type="button"
                    onClick={() => void startTask()}
                    disabled={starting}
                    className="mt-7 w-full rounded-xl bg-[#254f62] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#315f73] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {starting ? 'Starting assignment...' : 'Start assignment'}
                  </button>
                )}

                {selected.status === 'IN_PROGRESS' && (
                  <div className="mt-7 space-y-3">
                    <p className="rounded-xl bg-[#f7f5ef] p-4 text-sm text-[#315767]">
                      {allEditedPhotosUploaded
                        ? 'All assigned photographs have edited versions. You can submit this assignment for review.'
                        : `Upload an edited version for every photograph. ${selected.items.filter((item) => item.status === 'SUBMITTED' || item.status === 'APPROVED').length} of ${selected.items.length} completed.`}
                    </p>

                    <button
                      type="button"
                      onClick={() => void submitAssignmentForReview()}
                      disabled={!allEditedPhotosUploaded || submitting || uploadingItemId !== null}
                      className="w-full rounded-xl bg-[#a17c4e] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#8d6c44] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? 'Submitting for review...' : 'Submit assignment for review'}
                    </button>
                  </div>
                )}

                {selected.status === 'SUBMITTED_FOR_REVIEW' && (
                  <p className="mt-7 rounded-xl bg-[#f7f5ef] p-4 text-sm text-[#315767]">
                    Your assignment has been submitted and is awaiting the Secretary's review.
                  </p>
                )}

                {selected.status === 'APPROVED' ||
                selected.status === 'LOCKED' ||
                selected.status === 'READY_FOR_DELIVERY' ? (
                  <p className="mt-7 rounded-xl bg-[#f7f5ef] p-4 text-sm text-[#315767]">
                    This assignment has completed editing review.
                  </p>
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
