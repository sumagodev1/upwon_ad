import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';
import { Field, FieldGrid } from '../../../components/forms/Field';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import * as videoPopupService from '../../../services/videoPopupService';
import * as fileService from '../../../services/fileService';
import { errorMessage } from '../../../lib/http';
import { assetUrl } from '../../../lib/assetUrl';
import type { VideoPopup } from '../../../types/homePage';
import { VideoPicker } from '../homePage/IndustriesEntryEditPage';

/**
 * The popup a visitor sees once, the first time they open the website.
 *
 * One record on one screen, under its own menu item because it is site-wide
 * rather than a home page section.
 */

/** Uploads carry this tag so the public file route will serve them. */
const VIDEO_ENTITY_TYPE = 'home_popup_video';

/** Mirrors the server-side video popup validator. */
const RULES = {
  delaySeconds: { label: 'Open after (seconds)', min: 0, max: 10 },
  durationSeconds: { label: 'Close after (seconds)', min: 2, max: 15 },
} as const;

type NumberField = keyof typeof RULES;

interface Form {
  enabled: boolean;
  source: 'industries' | 'upload';
  delaySeconds: string;
  durationSeconds: string;
  fileId: string | null;
  file: File | null;
  preview: string | null;
  videoError: string | null;
}

const DEFAULTS: Form = {
  enabled: true,
  source: 'industries',
  delaySeconds: '0',
  durationSeconds: '3',
  fileId: null,
  file: null,
  preview: null,
  videoError: null,
};

const toForm = (popup: VideoPopup): Form => ({
  ...DEFAULTS,
  enabled: popup.enabled,
  source: popup.videoFileId ? 'upload' : 'industries',
  delaySeconds: String(popup.delaySeconds),
  durationSeconds: String(popup.durationSeconds),
  fileId: popup.videoFileId,
  preview: assetUrl(popup.video) ?? null,
});

function validateNumber(name: NumberField, raw: string): string | null {
  const { label, min, max } = RULES[name];
  const value = raw.trim();
  if (!value) return `${label} is required.`;
  if (!/^\d+$/.test(value)) return 'Use a whole number, such as 3.';
  const parsed = Number(value);
  return parsed < min || parsed > max ? `Must be between ${min} and ${max} seconds.` : null;
}

export default function VideoPopupPage() {
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const objectUrl = useRef<string | null>(null);
  const releaseObjectUrl = useCallback(() => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);
  useEffect(() => releaseObjectUrl, [releaseObjectUrl]);

  const load = useCallback(async () => {
    try {
      const found = await videoPopupService.get();
      setForm(found ? toForm(found) : { ...DEFAULTS });
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const header = (
    <PageHeader
      title="Video Popup"
      description="The short video new visitors see when they first open the website."
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <p className="text-sm text-orange-700 dark:text-orange-400">
              Could not load the video popup — {loadError}
            </p>
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              Retry
            </Button>
          </CardBody>
        </Card>
      </>
    );
  }

  if (!form) {
    return (
      <>
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </>
    );
  }

  const patch = (changes: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...changes } : current));

  // Shown as typed rather than on blur: the number fields always start valid.
  const errors = {
    delaySeconds: validateNumber('delaySeconds', form.delaySeconds),
    durationSeconds: validateNumber('durationSeconds', form.durationSeconds),
  };
  const videoMissing =
    form.source === 'upload' && !form.file && !form.fileId ? 'Choose a video file to upload.' : null;
  const hasErrors =
    Boolean(errors.delaySeconds || errors.durationSeconds) ||
    (form.source === 'upload' && Boolean(form.videoError || videoMissing));

  const pickVideo = (file: File) => {
    if (!fileService.isAcceptedVideo(file)) {
      patch({ videoError: 'Unsupported file type — use an MP4 or WebM video.' });
      return;
    }
    if (file.size > fileService.MAX_UPLOAD_BYTES) {
      patch({ videoError: 'Too large — the maximum upload size is 64 MB.' });
      return;
    }
    releaseObjectUrl();
    objectUrl.current = URL.createObjectURL(file);
    patch({ file, preview: objectUrl.current, videoError: null });
  };

  const save = async () => {
    setSaving(true);
    try {
      let videoFileId: string | null = null;
      if (form.source === 'upload') {
        // Uploaded on save, not on pick, so leaving the page orphans nothing.
        videoFileId = form.file
          ? (await fileService.upload(form.file, VIDEO_ENTITY_TYPE)).id
          : form.fileId;
      }
      const saved = await videoPopupService.save({
        enabled: form.enabled,
        videoFileId,
        delaySeconds: Number(form.delaySeconds),
        durationSeconds: Number(form.durationSeconds),
      });
      releaseObjectUrl();
      setForm(toForm(saved));
      setSubmitted(false);
      toast.success('Video popup saved', 'New visitors now get these settings.');
    } catch (error) {
      toast.error('Could not save the video popup', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const numberInput = (name: NumberField, hint: string) => (
    <Field label={RULES[name].label} required error={errors[name] ?? undefined} hint={hint}>
      <Input
        type="number"
        min={RULES[name].min}
        max={RULES[name].max}
        step={1}
        value={form[name]}
        aria-label={RULES[name].label}
        aria-invalid={!!errors[name]}
        onChange={(e) => patch({ [name]: e.target.value } as Partial<Form>)}
      />
    </Field>
  );

  return (
    <>
      {header}
      <Card>
        <CardHeader
          title="Popup settings"
          subtitle="Shown once per browser, the first time someone opens the website. To see it again yourself, open the site in a private window."
        />
        <CardBody className="space-y-5">
          <Switch
            checked={form.enabled}
            onChange={(enabled) => patch({ enabled })}
            label="Show the popup to new visitors"
          />

          <FieldGrid>
            {numberInput('delaySeconds', '0 opens it as soon as the video is ready. Up to 10.')}
            {numberInput('durationSeconds', 'Counted from when the video starts. 2 to 15.')}
          </FieldGrid>

          <Field
            label="Video"
            hint={
              form.source === 'industries' ? (
                <>
                  Plays the same video as Industries We Serve.{' '}
                  <Link to="/cms/home-page/industries-section" className="underline">
                    Change that video
                  </Link>{' '}
                  and the popup follows.
                </>
              ) : (
                'Only the popup uses this video.'
              )
            }
          >
            <Select
              value={form.source}
              aria-label="Video"
              onChange={(e) => patch({ source: e.target.value as Form['source'] })}
            >
              <option value="industries">Same as Industries We Serve</option>
              <option value="upload">Upload a different video</option>
            </Select>
          </Field>

          {form.source === 'upload' && (
            <Field
              label="Video file"
              required
              error={form.videoError ?? (submitted ? (videoMissing ?? undefined) : undefined)}
              hint="It plays without sound. A short, small file opens fastest."
            >
              <VideoPicker
                preview={form.preview}
                fileName={form.file?.name ?? null}
                hasStored={Boolean(form.fileId)}
                disabled={saving}
                onPick={pickVideo}
                onClear={() => {
                  releaseObjectUrl();
                  patch({ file: null, preview: null, fileId: null, videoError: null });
                }}
              />
            </Field>
          )}

          <div className="flex items-center justify-end gap-3">
            {submitted && hasErrors && (
              <p className="mr-auto text-xs text-orange-700 dark:text-orange-400">
                Fix the highlighted fields to continue.
              </p>
            )}
            <Button
              variant="orange"
              loading={saving}
              leftIcon={<Save className="h-4 w-4" />}
              onClick={() => {
                setSubmitted(true);
                if (hasErrors) {
                  toast.error('Check the highlighted fields');
                  return;
                }
                setConfirmOpen(true);
              }}
            >
              Save popup
            </Button>
          </div>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void save()}
        title="Update video popup"
        description="Are you sure you want to update the popup? New visitors to the public website will get these settings straight away."
        confirmLabel="Update"
        variant="primary"
      />
    </>
  );
}
