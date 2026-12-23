import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ActivePill } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Input';
import { Textarea } from '../../../components/ui/Textarea';
import { Select } from '../../../components/ui/Select';
import { Field, FieldGrid } from '../../../components/forms/Field';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import * as outcomesSectionService from '../../../services/outcomesSectionService';
import { errorMessage } from '../../../lib/http';
import { linkError } from '../../../lib/fieldRules';

import {
  STATUS_LABELS,
  type ContentStatus,
  type CreateOutcomeEntryInput,
  type OutcomeEntry,
} from '../../../types/homePage';

/**
 * Create / edit one "Real Outcomes · Real Businesses" card, as a full page.
 *
 * `:id` of 'new' means create - the same sentinel the other CMS edit screens
 * use. The heading above the cards is edited on the section's own tab.
 */

const LIST_PATH = '/cms/home-page/outcomes-section';

/**
 * Field rules, mirroring the server-side outcomes section validator.
 *
 * Kept as data rather than inline `if`s so one `validateField` covers every
 * text field, and the counter under each input reads its max from the same
 * place the check does - they cannot drift apart.
 */
const RULES = {
  brand: { label: 'Client name', min: 2, max: 120 },
  location: { label: 'Location', min: 2, max: 120 },
  category: { label: 'Industry', min: 2, max: 120 },
  metricValue: { label: 'Headline figure', min: 1, max: 24 },
  metricLabel: { label: 'What the figure means', min: 2, max: 80 },
  quote: { label: 'Quote', min: 10, max: 300 },
  linkLabel: { label: 'Link text', min: 2, max: 60 },
} as const;

const STORY_URL_MAX = 500;

type TextFieldName = keyof typeof RULES;
type FieldName = TextFieldName | 'storyUrl';

type Form = Record<FieldName, string> & { status: ContentStatus };

const EMPTY: Form = {
  brand: '',
  location: '',
  category: '',
  metricValue: '',
  metricLabel: '',
  quote: '',
  linkLabel: '',
  storyUrl: '',
  status: 'ACTIVE',
};

const toForm = (entry: OutcomeEntry): Form => ({
  brand: entry.brand,
  location: entry.location,
  category: entry.category,
  metricValue: entry.metricValue,
  metricLabel: entry.metricLabel,
  quote: entry.quote,
  linkLabel: entry.linkLabel ?? '',
  storyUrl: entry.storyUrl ?? '',
  status: entry.status,
});

/** Which fields have been left, so errors appear on blur rather than on open. */
type Touched = Partial<Record<FieldName, boolean>>;

/** The card draws its own quotation marks, so the server drops a pasted pair. */
const stripQuoteMarks = (value: string): string =>
  value.replace(/^["\u201C\u201D]+|["\u201C\u201D]+$/g, '').trim();

/**
 * The standard check for one text field.
 *
 * @returns null when valid, otherwise the message to show under the input.
 */
function validateField(name: TextFieldName, raw: string): string | null {
  const rule = RULES[name];
  const value = name === 'quote' ? stripQuoteMarks(raw.trim()) : raw.trim();

  if (!value) return `${rule.label} is required.`;
  if (value.length < rule.min) {
    return `${rule.label} must be at least ${rule.min} characters.`;
  }
  if (value.length > rule.max) {
    return `${rule.label} must be ${rule.max} characters or fewer (currently ${value.length}).`;
  }
  return null;
}

/** The link is optional, but its text and its address only work as a pair. */
function validateLink(form: Form): Pick<Record<FieldName, string | null>, 'linkLabel' | 'storyUrl'> {
  const hasLabel = form.linkLabel.trim() !== '';
  const hasUrl = form.storyUrl.trim() !== '';
  return {
    linkLabel: hasLabel
      ? validateField('linkLabel', form.linkLabel)
      : hasUrl
        ? 'Add the link text, or clear the link address.'
        : null,
    storyUrl: hasUrl
      ? linkError(form.storyUrl, { label: 'Link address', max: STORY_URL_MAX })
      : hasLabel
        ? 'Add the link address, or clear the link text.'
        : null,
  };
}

export default function OutcomeEntryEditPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState<Form | null>(isNew ? { ...EMPTY } : null);
  const [entry, setEntry] = useState<OutcomeEntry | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState<Touched>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (isNew || !id) return;
    let cancelled = false;
    outcomesSectionService
      .getById(id)
      .then((found) => {
        if (cancelled) return;
        setEntry(found);
        setForm(toForm(found));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [id, isNew]);

  // Every text field's current error, recomputed each render. Cheap, and it
  // means the Save button and the inline messages can never disagree.
  const errors = useMemo(() => {
    if (!form) return {} as Record<FieldName, string | null>;
    return {
      brand: validateField('brand', form.brand),
      location: validateField('location', form.location),
      category: validateField('category', form.category),
      metricValue: validateField('metricValue', form.metricValue),
      metricLabel: validateField('metricLabel', form.metricLabel),
      quote: validateField('quote', form.quote),
      ...validateLink(form),
    };
  }, [form]);

  const hasErrors = Object.values(errors).some(Boolean);

  if (loadError) {
    return (
      <>
        <PageHeader title="Outcome card" description="Could not load this card." />
        <Card>
          <CardBody>
            <p className="text-sm text-orange-700 dark:text-orange-400">{loadError}</p>
            <Button variant="secondary" className="mt-4" onClick={() => navigate(LIST_PATH)}>
              Back to the section
            </Button>
          </CardBody>
        </Card>
      </>
    );
  }

  if (!form) return <EditSkeleton />;

  /** An error is shown once the field has been left, or once Save was pressed. */
  const errorFor = (name: FieldName): string | undefined =>
    submitted || touched[name] ? (errors[name] ?? undefined) : undefined;

  const patch = (changes: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...changes } : current));

  const save = async () => {
    setSaving(true);
    try {
      const body: CreateOutcomeEntryInput = {
        brand: form.brand.trim(),
        location: form.location.trim(),
        category: form.category.trim(),
        metricValue: form.metricValue.trim(),
        metricLabel: form.metricLabel.trim(),
        quote: stripQuoteMarks(form.quote.trim()),
        linkLabel: form.linkLabel.trim() || null,
        storyUrl: form.storyUrl.trim() || null,
        status: form.status,
      };

      if (isNew) {
        await outcomesSectionService.create(body);
        toast.success('Card created');
      } else {
        await outcomesSectionService.update(id!, body);
        toast.success('Card updated', 'The public home page now shows this content.');
      }
      navigate(LIST_PATH);
    } catch (error) {
      toast.error('Could not save card', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const textInput = (name: TextFieldName, placeholder: string, hint: string, required = true) => (
    <Field
      label={RULES[name].label}
      required={required}
      error={errorFor(name)}
      hint={`${hint} ${form[name].trim().length}/${RULES[name].max}`}
    >
      <Input
        value={form[name]}
        maxLength={RULES[name].max}
        placeholder={placeholder}
        aria-label={RULES[name].label}
        aria-invalid={!!errorFor(name)}
        onBlur={() => setTouched((t) => ({ ...t, [name]: true }))}
        onChange={(e) => patch({ [name]: e.target.value } as Partial<Form>)}
      />
    </Field>
  );

  return (
    <>
      <PageHeader
        eyebrow={
          entry && (
            <ActivePill active={entry.status === 'ACTIVE'}>
              {STATUS_LABELS[entry.status]}
            </ActivePill>
          )
        }
        title={isNew ? 'New outcome card' : 'Edit outcome card'}
        description="One card of “Real Outcomes · Real Businesses” on the home page."
        actions={
          <Button
            variant="secondary"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
            disabled={saving}
            onClick={() => navigate(LIST_PATH)}
          >
            Back
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr,360px]">

        <div className="space-y-6">
          <Card>
            <CardHeader title="The client" subtitle="The name and the line under it." />
            <CardBody className="space-y-4">
              {textInput('brand', 'Monginis', 'The card title.')}
              <FieldGrid>
                {textInput('location', 'Sambhajinagar', 'City or region.')}
                {textInput('category', 'Bakery & Confectionery', 'Shown after the location.')}
              </FieldGrid>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="The result" subtitle="The big orange figure and the quote under it." />
            <CardBody className="space-y-4">
              <FieldGrid>
                {textInput('metricValue', '35 → 200+', 'Keep it short; it is shown very large.')}
                {textInput('metricLabel', 'Outlets · no extra back-office', 'The line under the figure.')}
              </FieldGrid>
              <Field
                label={RULES.quote.label}
                required
                error={errorFor('quote')}
                hint={`Without quotation marks — the card draws its own. ${form.quote.trim().length}/${RULES.quote.max}`}
              >
                <Textarea
                  rows={3}
                  value={form.quote}
                  maxLength={RULES.quote.max}
                  placeholder="UpWon did not just replace software."
                  aria-label={RULES.quote.label}
                  aria-invalid={!!errorFor('quote')}
                  onBlur={() => setTouched((t) => ({ ...t, quote: true }))}
                  onChange={(e) => patch({ quote: e.target.value })}
                />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Link"
              subtitle="Optional. Leave both blank to show the card without a link."
            />
            <CardBody>
              <FieldGrid>
                {textInput('linkLabel', 'Read the Monginis story', 'The words visitors click.', false)}
                <Field
                  label="Link address"
                  error={errorFor('storyUrl')}
                  hint="A site path such as /clients/monginis, or a full https:// URL."
                >
                  <Input
                    value={form.storyUrl}
                    maxLength={STORY_URL_MAX}
                    placeholder="/clients/monginis"
                    aria-label="Link address"
                    aria-invalid={!!errorFor('storyUrl')}
                    onBlur={() => setTouched((t) => ({ ...t, storyUrl: true }))}
                    onChange={(e) => patch({ storyUrl: e.target.value })}
                  />
                </Field>
              </FieldGrid>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">

          <Card>
            <CardHeader title="Placement" />
            <CardBody>
              <Field
                label="Status"
                hint="Inactive keeps the card here but removes it from the live home page."
              >
                <Select
                  value={form.status}
                  onChange={(e) => patch({ status: e.target.value as ContentStatus })}
                >
                  <option value="ACTIVE">{STATUS_LABELS.ACTIVE}</option>
                  <option value="INACTIVE">{STATUS_LABELS.INACTIVE}</option>
                </Select>
              </Field>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 mt-6 border-t hairline bg-cream-50/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 dark:bg-navy-900/95">
        <div className="flex items-center justify-end gap-3">
          {submitted && hasErrors && (
            <p className="mr-auto text-xs text-orange-700 dark:text-orange-400">
              Fix the highlighted fields above to continue.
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
            {isNew ? 'Create card' : 'Save changes'}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void save()}
        title={isNew ? 'Create outcome card' : 'Update outcome card'}
        description={
          isNew
            ? 'Are you sure you want to create this card? An active card appears on the home page straight away.'
            : 'Are you sure you want to update this card? The public home page will show the new content straight away.'
        }
        confirmLabel={isNew ? 'Create' : 'Update'}
        variant="primary"
      />
    </>
  );
}

function EditSkeleton() {
  return (
    <>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr,360px]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    </>
  );
}
