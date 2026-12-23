import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Link2, Save } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Textarea } from '../../../components/ui/Textarea';
import { Switch } from '../../../components/ui/Switch';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Field } from '../../../components/forms/Field';
import { ImageSlotPicker } from '../../../components/forms/ImageSlotPicker';
import { useToast } from '../../../context/ToastContext';
import * as fileService from '../../../services/fileService';
import { productMedia } from '../../../services/productMediaService';
import { errorMessage } from '../../../lib/http';
import { assetUrl } from '../../../lib/assetUrl';
import { checkText, counterFor } from '../../../lib/fieldRules';
import type { ImageSpec } from '../../../lib/heroImageSpec';
import {
  CLEARED_IMAGE_SLOT,
  EMPTY_IMAGE_SLOT,
  imageSlotUrlError,
  pickedImageSlot,
  storedImageSlot,
  urlImageSlot,
  type ImageSlot,
} from '../../../lib/imageSlot';
import type {
  ProductMediaItem,
  ProductMediaItemInput,
  ProductMediaKey,
  ProductMediaKind,
} from '../../../types/productMedia';
import { VideoPicker } from '../homePage/IndustriesEntryEditPage';
import {
  ENTITY_TYPE,
  GALLERY_IMAGE_SPEC,
  mediaListPath,
  POSTER_SPEC,
  productLabel,
  videoLinkError,
  youtubeId,
} from './productMediaForm';

/**
 * Add or edit one video or image. An `:id` of 'new' means add.
 *
 * Files are uploaded on Save, so leaving the page never strands one.
 */

/** Matches the item checks in the server's product media validator. */
const TITLE = { label: 'Title', min: 2, max: 120, required: true } as const;
const CAPTION = { label: 'Short description', min: 3, max: 240, required: false } as const;

interface VideoSlot {
  source: 'upload' | 'link';
  fileId: string | null;
  file: File | null;
  link: string;
  /** What the picker plays: the stored upload, or the file just chosen. */
  preview: string | null;
  error: string | null;
}

const EMPTY_VIDEO: VideoSlot = {
  source: 'upload',
  fileId: null,
  file: null,
  link: '',
  preview: null,
  error: null,
};

interface Form {
  title: string;
  caption: string;
  live: boolean;
  video: VideoSlot;
  /** The picture itself in the image gallery; the cover in the video gallery. */
  image: ImageSlot;
}

const toForm = (item: ProductMediaItem, kind: ProductMediaKind): Form => ({
  title: item.title,
  caption: item.caption ?? '',
  live: item.status === 'ACTIVE',
  video:
    kind === 'videos'
      ? {
          source: item.mediaUrl ? 'link' : 'upload',
          // A file that has since been deleted is dropped, so Save asks for a new one.
          fileId: item.media ? item.mediaFileId : null,
          file: null,
          link: item.mediaUrl ?? '',
          preview: item.mediaFileId ? (assetUrl(item.media) ?? null) : null,
          error: null,
        }
      : EMPTY_VIDEO,
  image: storedImageSlot(
    kind === 'videos'
      ? { fileId: item.posterFileId, url: item.posterUrl, image: item.poster }
      : { fileId: item.mediaFileId, url: item.mediaUrl, image: item.media },
  ),
});

function videoProblem(video: VideoSlot): string | null {
  if (video.source === 'link') return videoLinkError(video.link);
  return video.error ?? (video.file || video.fileId ? null : 'Choose a video to upload.');
}

export default function ProductMediaItemPage({
  product,
  kind,
}: {
  product: ProductMediaKey;
  kind: ProductMediaKind;
}) {
  const { id = 'new' } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const isVideo = kind === 'videos';
  const noun = isVideo ? 'video' : 'image';
  const listPath = mediaListPath(product, kind);
  const navigate = useNavigate();
  const toast = useToast();
  const api = useMemo(() => productMedia(product, kind), [product, kind]);

  const [form, setForm] = useState<Form | null>(
    isNew
      ? { title: '', caption: '', live: true, video: EMPTY_VIDEO, image: EMPTY_IMAGE_SLOT }
      : null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const objectUrls = useRef<string[]>([]);
  useEffect(() => () => objectUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);
  const previewOf = (file: File) => {
    const url = URL.createObjectURL(file);
    objectUrls.current.push(url);
    return url;
  };

  useEffect(() => {
    if (isNew) return undefined;
    let cancelled = false;
    api
      .getItem(id)
      .then((item) => {
        if (!cancelled) setForm(toForm(item, kind));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [api, id, isNew, kind]);

  const header = (
    <PageHeader
      title={`${isNew ? 'Add' : 'Edit'} ${noun}`}
      description={`Shown in the ${noun} gallery on the ${productLabel(product)} page.`}
      actions={
        <Button
          variant="secondary"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          disabled={saving}
          onClick={() => navigate(listPath)}
        >
          Back
        </Button>
      }
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <Card>
          <CardBody>
            <p className="text-sm text-orange-700 dark:text-orange-400">{loadError}</p>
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
  const patchVideo = (changes: Partial<VideoSlot>) =>
    setForm((current) =>
      current ? { ...current, video: { ...current.video, ...changes } } : current,
    );

  const { video, image } = form;
  const imageProblem = image.error ?? imageSlotUrlError(image);
  const imageMissing = !isVideo && !image.file && !image.fileId && !image.url.trim();
  const errors = {
    title: checkText(TITLE, form.title),
    caption: checkText(CAPTION, form.caption),
    video: isVideo ? videoProblem(video) : null,
    image: imageProblem ?? (imageMissing ? 'Choose an image to upload.' : null),
  };
  const hasErrors = Object.values(errors).some(Boolean);
  // Format problems show at once; "required" ones wait until Save is pressed.
  const shown = {
    title: submitted || form.title ? errors.title : null,
    caption: errors.caption,
    video: submitted || video.error || video.link ? errors.video : null,
    image: submitted ? errors.image : imageProblem,
  };

  const pickVideo = (file: File) => {
    const error = !fileService.isAcceptedVideo(file)
      ? 'Unsupported format. Use an MP4 or WebM file.'
      : file.size > fileService.MAX_UPLOAD_BYTES
        ? 'Too large. The biggest upload is 64 MB; for a longer video, use a YouTube link.'
        : null;
    if (error) patchVideo({ error });
    else patchVideo({ file, fileId: null, preview: previewOf(file), error: null });
  };

  const pickImage = async (file: File, spec: ImageSpec) => {
    const problem = await fileService.checkImageFile(file, spec);
    patch({
      image: problem ? { ...image, error: problem } : pickedImageSlot(file, previewOf(file)),
    });
  };

  /** Uploads whatever was picked, and returns the pair the server stores. */
  const storeImage = async (entityType: string) => {
    if (image.file) {
      return { url: null, fileId: (await fileService.upload(image.file, entityType)).id };
    }
    return { url: image.url.trim() || null, fileId: image.url.trim() ? null : image.fileId };
  };

  const save = async () => {
    setSubmitted(true);
    if (hasErrors) {
      toast.error('Check the highlighted fields');
      return;
    }
    setSaving(true);
    try {
      let media: { url: string | null; fileId: string | null };
      let poster: typeof media = { url: null, fileId: null };
      if (isVideo) {
        media =
          video.source === 'link'
            ? { url: video.link.trim(), fileId: null }
            : {
                url: null,
                fileId: video.file
                  ? (await fileService.upload(video.file, ENTITY_TYPE.videos)).id
                  : video.fileId,
              };
        poster = await storeImage(ENTITY_TYPE.poster);
      } else {
        media = await storeImage(ENTITY_TYPE.images);
      }
      const body: ProductMediaItemInput = {
        title: form.title.trim(),
        caption: form.caption.trim() || null,
        mediaUrl: media.url,
        mediaFileId: media.fileId,
        posterUrl: poster.url,
        posterFileId: poster.fileId,
        status: form.live ? 'ACTIVE' : 'INACTIVE',
      };
      if (isNew) await api.createItem(body);
      else await api.updateItem(id, body);
      toast.success(
        `The ${noun} was ${isNew ? 'added' : 'saved'}`,
        'Refresh the website to see it.',
      );
      navigate(listPath);
    } catch (error) {
      toast.error(`Could not save the ${noun}`, errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const imagePicker = (spec: ImageSpec) => (
    <ImageSlotPicker
      spec={spec}
      slot={image}
      disabled={saving}
      boxClassName="h-32 w-56"
      urlInvalid={!!shown.image}
      onPick={(file) => void pickImage(file, spec)}
      onClear={() => patch({ image: CLEARED_IMAGE_SLOT })}
      onUrlChange={(url) => patch({ image: urlImageSlot(url) })}
    />
  );

  const linkId = youtubeId(video.link);
  const linkPlayable = video.source === 'link' && !videoLinkError(video.link);

  return (
    <>
      {header}
      <div className="max-w-3xl space-y-6">
        {isVideo ? (
          <>
            <Card>
              <CardHeader title="Video" subtitle="Upload a short clip, or link to a longer one." />
              <CardBody className="space-y-4">
                <Field label="Where the video comes from">
                  <Select
                    value={video.source}
                    disabled={saving}
                    aria-label="Where the video comes from"
                    onChange={(e) => patchVideo({ source: e.target.value as VideoSlot['source'] })}
                  >
                    <option value="upload">Upload a file (MP4 or WebM, up to 64 MB)</option>
                    <option value="link">YouTube or video link</option>
                  </Select>
                </Field>
                {video.source === 'upload' ? (
                  <Field label="Video file" required error={shown.video}>
                    <VideoPicker
                      preview={video.preview}
                      fileName={video.file?.name ?? null}
                      hasStored={!!video.fileId}
                      disabled={saving}
                      onPick={pickVideo}
                      onClear={() =>
                        patchVideo({ file: null, fileId: null, preview: null, error: null })
                      }
                    />
                  </Field>
                ) : (
                  <>
                    <Field
                      label="Video link"
                      required
                      error={shown.video}
                      hint="A YouTube link, or a link that ends in .mp4 or .webm."
                    >
                      <Input
                        value={video.link}
                        disabled={saving}
                        invalid={!!shown.video}
                        leftIcon={<Link2 className="h-3.5 w-3.5" />}
                        placeholder="https://www.youtube.com/watch?v=…"
                        aria-label="Video link"
                        onChange={(e) => patchVideo({ link: e.target.value })}
                      />
                    </Field>
                    {linkPlayable && (
                      <div className="aspect-video max-w-sm overflow-hidden rounded-xl bg-navy-900">
                        {linkId ? (
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${linkId}`}
                            title="Video preview"
                            allowFullScreen
                            className="h-full w-full"
                          />
                        ) : (
                          <video
                            key={video.link}
                            src={assetUrl(video.link.trim())}
                            controls
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full"
                          />
                        )}
                      </div>
                    )}
                  </>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader
                title="Cover image"
                subtitle="Optional. The picture visitors see before they press play. Without one, the video’s own picture is used."
              />
              <CardBody>
                <Field error={shown.image} hint={POSTER_SPEC.hint}>
                  {imagePicker(POSTER_SPEC)}
                </Field>
              </CardBody>
            </Card>
          </>
        ) : (
          <Card>
            <CardHeader title="Image" subtitle="Visitors click it to see it full size." />
            <CardBody>
              <Field label="Image" required error={shown.image} hint={GALLERY_IMAGE_SPEC.hint}>
                {imagePicker(GALLERY_IMAGE_SPEC)}
              </Field>
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title="Details" subtitle={`The words shown with the ${noun}.`} />
          <CardBody className="space-y-4">
            <Field
              label={TITLE.label}
              required
              error={shown.title}
              hint={counterFor(form.title, TITLE.max)}
            >
              <Input
                value={form.title}
                disabled={saving}
                invalid={!!shown.title}
                aria-label={TITLE.label}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </Field>
            <Field
              label={CAPTION.label}
              error={shown.caption}
              hint={`Optional. ${counterFor(form.caption, CAPTION.max)}`}
            >
              <Textarea
                rows={2}
                value={form.caption}
                disabled={saving}
                invalid={!!shown.caption}
                aria-label={CAPTION.label}
                onChange={(e) => patch({ caption: e.target.value })}
              />
            </Field>
            <Switch
              checked={form.live}
              disabled={saving}
              onChange={(live) => patch({ live })}
              label={`Show this ${noun} on the website`}
            />
          </CardBody>
        </Card>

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
            onClick={() => void save()}
          >
            Save {noun}
          </Button>
        </div>
      </div>
    </>
  );
}
