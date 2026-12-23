import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, ImageOff, Play, Plus, Save, VideoOff } from 'lucide-react';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ActivePill } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { Switch } from '../../../components/ui/Switch';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Field, FieldGrid } from '../../../components/forms/Field';
import { HeadingPreview } from '../../../components/forms/HeadingPreview';
import { RowActions } from '../../../components/table/RowActions';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import { productMedia } from '../../../services/productMediaService';
import { errorMessage } from '../../../lib/http';
import { assetUrl } from '../../../lib/assetUrl';
import { checkHeading, checkText, counterFor } from '../../../lib/fieldRules';
import type {
  ProductMediaItem,
  ProductMediaKey,
  ProductMediaKind,
  ProductMediaOverview,
} from '../../../types/productMedia';
import { mediaListPath, productLabel, youtubeId } from './productMediaForm';

/**
 * The video gallery or the image gallery of one product page: a switch that
 * shows or hides the section, its heading, and the items themselves.
 */

/** Matches the section checks in the server's product media validator. */
const RULES = {
  eyebrow: { label: 'Small text above', min: 2, max: 120, required: false },
  heading: { label: 'Heading', min: 3, max: 300, required: true },
  subtext: { label: 'Line under the heading', min: 3, max: 600, required: false },
} as const;

interface Copy {
  eyebrow: string;
  heading: string;
  subtext: string;
}

type Pending =
  | { kind: 'visibility'; next: boolean }
  | { kind: 'delete'; item: ProductMediaItem }
  | { kind: 'status'; item: ProductMediaItem };

const toCopy = ({ section }: ProductMediaOverview): Copy => ({
  eyebrow: section.eyebrow ?? '',
  heading: section.heading,
  subtext: section.subtext ?? '',
});

export default function ProductMediaPage({
  product,
  kind,
}: {
  product: ProductMediaKey;
  kind: ProductMediaKind;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const api = useMemo(() => productMedia(product, kind), [product, kind]);
  const noun = kind === 'videos' ? 'video' : 'image';
  const page = productLabel(product);
  const listPath = mediaListPath(product, kind);

  const [data, setData] = useState<ProductMediaOverview | null>(null);
  const [copy, setCopy] = useState<Copy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);

  const load = useCallback(async () => {
    try {
      const found = await api.get();
      setData(found);
      setCopy(toCopy(found));
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) {
    return (
      <Card>
        <CardBody className="flex items-center justify-between gap-3">
          <p className="text-sm text-orange-700 dark:text-orange-400">
            Could not load the {noun}s — {loadError}
          </p>
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            Retry
          </Button>
        </CardBody>
      </Card>
    );
  }
  if (!data || !copy) return <Skeleton className="h-96 rounded-2xl" />;

  const { section, items, maxItems } = data;
  const liveCount = items.filter((item) => item.status === 'ACTIVE').length;
  const atLimit = items.length >= maxItems;

  const errors = {
    eyebrow: checkText(RULES.eyebrow, copy.eyebrow),
    heading: checkHeading(RULES.heading, copy.heading),
    subtext: checkText(RULES.subtext, copy.subtext),
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const stored = toCopy(data);
  const unsaved = (Object.keys(stored) as Array<keyof Copy>).some((k) => copy[k] !== stored[k]);

  /** Runs one change; the list is re-read afterwards so it always matches the server. */
  const run = async (change: () => Promise<unknown>, done: string, detail?: string) => {
    setBusy(true);
    try {
      await change();
      setData(await api.get());
      toast.success(done, detail);
      return true;
    } catch (error) {
      toast.error('That did not work', errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveCopy = async () => {
    const body = {
      eyebrow: copy.eyebrow.trim() || null,
      heading: copy.heading.trim(),
      subtext: copy.subtext.trim() || null,
    };
    if (await run(() => api.saveSection(body), 'Heading saved', 'Refresh the website to see it.')) {
      setCopy({ eyebrow: body.eyebrow ?? '', heading: body.heading, subtext: body.subtext ?? '' });
    }
  };

  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    void run(() => api.reorder(ids), 'Order saved');
  };

  const runPending = () => {
    if (!pending) return;
    if (pending.kind === 'visibility') {
      void run(
        () => api.setVisible(pending.next),
        pending.next ? 'The section is now shown' : 'The section is now hidden',
        'Refresh the website to see it.',
      );
    } else if (pending.kind === 'delete') {
      void run(() => api.removeItem(pending.item.id), `The ${noun} was deleted`);
    } else {
      const next = pending.item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      void run(
        () => api.setItemStatus(pending.item.id, next),
        next === 'ACTIVE' ? `The ${noun} is now shown` : `The ${noun} is now hidden`,
      );
    }
  };

  const dialog = (() => {
    if (!pending) return null;
    if (pending.kind === 'visibility') {
      return pending.next
        ? {
            title: `Show the ${noun} section`,
            text: `It will appear on the ${page} page straight away.`,
            confirm: 'Show section',
          }
        : {
            title: `Hide the ${noun} section`,
            text: `The whole section will leave the ${page} page straight away. Everything in it is kept here.`,
            confirm: 'Hide section',
          };
    }
    if (pending.kind === 'delete') {
      return {
        title: `Delete this ${noun}`,
        text: `“${pending.item.title}” will be removed for good. To keep it for later, hide it instead.`,
        confirm: 'Delete',
      };
    }
    return pending.item.status === 'ACTIVE'
      ? {
          title: `Hide this ${noun}`,
          text: `“${pending.item.title}” will leave the ${page} page but stay in this list.`,
          confirm: 'Hide',
        }
      : {
          title: `Show this ${noun}`,
          text: `“${pending.item.title}” will appear on the ${page} page.`,
          confirm: 'Show',
        };
  })();

  return (
    <div className="space-y-6">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <Switch
              checked={section.enabled}
              disabled={busy}
              onChange={(next) => setPending({ kind: 'visibility', next })}
              label={`Show the ${noun} section on the ${page} page`}
            />
            <p className="mt-1.5 text-xs text-charcoal-light dark:text-navy-300">
              {!section.enabled
                ? 'Hidden. Visitors do not see this section.'
                : liveCount === 0
                  ? `Not visible yet: it needs at least one ${noun} that is switched on.`
                  : `Visible, with ${liveCount} ${noun}${liveCount === 1 ? '' : 's'}.`}
            </p>
          </div>
          <ActivePill active={section.enabled && liveCount > 0}>
            {section.enabled && liveCount > 0 ? 'On the website' : 'Hidden'}
          </ActivePill>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Section heading" subtitle={`The words above the ${noun}s.`} />
        <CardBody className="space-y-4">
          <FieldGrid>
            <Field
              label={RULES.eyebrow.label}
              error={errors.eyebrow}
              hint={`Optional. ${counterFor(copy.eyebrow, RULES.eyebrow.max)}`}
            >
              <Input
                value={copy.eyebrow}
                invalid={!!errors.eyebrow}
                aria-label={RULES.eyebrow.label}
                onChange={(e) => setCopy({ ...copy, eyebrow: e.target.value })}
              />
            </Field>
            <Field
              label={RULES.heading.label}
              required
              error={errors.heading}
              hint={`Put ** around words to make them orange. ${counterFor(copy.heading, RULES.heading.max)}`}
            >
              <Input
                value={copy.heading}
                invalid={!!errors.heading}
                aria-label={RULES.heading.label}
                onChange={(e) => setCopy({ ...copy, heading: e.target.value })}
              />
            </Field>
          </FieldGrid>
          <Field
            label={RULES.subtext.label}
            error={errors.subtext}
            hint={`Optional. ${counterFor(copy.subtext, RULES.subtext.max)}`}
          >
            <Textarea
              rows={2}
              value={copy.subtext}
              invalid={!!errors.subtext}
              aria-label={RULES.subtext.label}
              onChange={(e) => setCopy({ ...copy, subtext: e.target.value })}
            />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-lg font-semibold text-charcoal dark:text-cream-100">
              <HeadingPreview heading={copy.heading} />
            </p>
            <Button
              variant="orange"
              size="sm"
              loading={busy}
              disabled={!unsaved || hasErrors}
              leftIcon={<Save className="h-3.5 w-3.5" />}
              onClick={() => void saveCopy()}
            >
              Save heading
            </Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title={kind === 'videos' ? 'Videos' : 'Images'}
          subtitle={`${items.length} of ${maxItems}. Visitors see them in this order; use the arrows to change it.`}
          action={
            <Button
              variant="orange"
              size="sm"
              leftIcon={<Plus className="h-4 w-4" />}
              disabled={atLimit}
              title={atLimit ? `This section holds at most ${maxItems}. Delete one first.` : undefined}
              onClick={() => navigate(`${listPath}/new`)}
            >
              Add {noun}
            </Button>
          }
        />
        <CardBody>
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-charcoal-light dark:text-navy-300">
              No {noun}s yet. The section stays off the page until you add one.
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((item, index) => (
                <li
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-cream-300 dark:border-navy-800"
                >
                  <button
                    type="button"
                    aria-label={`Edit ${item.title}`}
                    onClick={() => navigate(`${listPath}/${item.id}`)}
                    className="relative block aspect-video w-full overflow-hidden bg-cream-100 dark:bg-navy-950/50"
                  >
                    <Thumbnail item={item} kind={kind} />
                    <span className="absolute left-2 top-2 rounded-full bg-navy-900/80 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {index + 1}
                    </span>
                  </button>
                  <div className="flex flex-1 flex-col gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium text-charcoal dark:text-cream-100">
                        {item.title}
                      </p>
                      {item.caption && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-charcoal-light dark:text-navy-300">
                          {item.caption}
                        </p>
                      )}
                      {!item.media && (
                        <p className="mt-1 text-xs text-orange-700 dark:text-orange-400">
                          The file is missing, so the website skips this {noun}.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex">
                        <MoveButton
                          label={`Move ${item.title} earlier`}
                          disabled={busy || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </MoveButton>
                        <MoveButton
                          label={`Move ${item.title} later`}
                          disabled={busy || index === items.length - 1}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </MoveButton>
                      </div>
                      <RowActions
                        disabled={busy}
                        onEdit={() => navigate(`${listPath}/${item.id}`)}
                        onDelete={() => setPending({ kind: 'delete', item })}
                        toggle={{
                          checked: item.status === 'ACTIVE',
                          onChange: () => setPending({ kind: 'status', item }),
                          label: item.status === 'ACTIVE' ? `Hide ${item.title}` : `Show ${item.title}`,
                        }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <ConfirmDialog
        open={!!dialog}
        onClose={() => setPending(null)}
        onConfirm={runPending}
        title={dialog?.title}
        description={dialog?.text}
        confirmLabel={dialog?.confirm}
        variant={pending?.kind === 'delete' ? 'danger' : 'primary'}
      />
    </div>
  );
}

function MoveButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-charcoal-light transition-colors hover:bg-cream-100 disabled:cursor-not-allowed disabled:opacity-30 dark:text-navy-300 dark:hover:bg-navy-800"
    >
      {children}
    </button>
  );
}

/** A picture of the item: the image, the video's cover, or its first frame. */
function Thumbnail({ item, kind }: { item: ProductMediaItem; kind: ProductMediaKind }) {
  const youtube = item.mediaUrl ? youtubeId(item.mediaUrl) : null;
  const image =
    kind === 'images'
      ? item.media
      : (item.poster ?? (youtube ? `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg` : null));

  if (!item.media) {
    const Icon = kind === 'videos' ? VideoOff : ImageOff;
    return <Icon className="absolute inset-0 m-auto h-6 w-6 text-charcoal-light" />;
  }
  return (
    <>
      {image ? (
        <img src={assetUrl(image)} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <video
          src={`${assetUrl(item.media)}#t=0.5`}
          muted
          playsInline
          preload="metadata"
          className="h-full w-full object-cover"
        />
      )}
      {kind === 'videos' && (
        <span className="absolute inset-0 m-auto flex h-10 w-10 items-center justify-center rounded-full bg-orange-500 text-white shadow">
          <Play className="h-4 w-4 translate-x-px fill-current" />
        </span>
      )}
    </>
  );
}
