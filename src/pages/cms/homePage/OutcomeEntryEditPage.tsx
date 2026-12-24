import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
  type OutcomeCaseStudy,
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
type FieldName = TextFieldName | 'storyUrl' | 'caseId';

/** 'manual' is the picker's "not connected" choice; '' is "nothing chosen yet". */
const MANUAL = 'manual';

type Form = Record<FieldName, string> & { status: ContentStatus };

const EMPTY: Form = {
  caseId: '',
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
  caseId: entry.caseId ?? MANUAL,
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

/** What a connected card shows: the case study's details, and its own page. */
const fromStudy = (study: OutcomeCaseStudy): Partial<Form> => ({
  brand: study.brand,
  location: study.location,
  category: study.category,
  storyUrl: study.slug ? `/clients/${study.slug}` : '',
});

/** The button's text on a connected card; its address is the case study's. */
function validateStudyLink(form: Form, study: OutcomeCaseStudy | undefined): string | null {
  if (!form.linkLabel.trim()) return null;
  if (study && !study.slug) {
    return 'This case study has no story page to link to. Leave this blank, or add a story URL to the case study first.';
  }
  return validateField('linkLabel', form.linkLabel);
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
  const [studies, setStudies] = useState<OutcomeCaseStudy[] | null>(null);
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

  useEffect(() => {
    let cancelled = false;
    outcomesSectionService
      .listCaseStudies()
      .then((found) => {
        if (!cancelled) setStudies(found);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const connected = !!form && form.caseId !== '' && form.caseId !== MANUAL;
  const study = connected ? studies?.find((s) => s.id === form.caseId) : undefined;

  // Every text field's current error, recomputed each render. Cheap, and it
  // means the Save button and the inline messages can never disagree.
  const errors = useMemo(() => {
    if (!form) return {} as Record<FieldName, string | null>;
    // A connected card's client details are the case study's, already checked there.
    const own = (name: TextFieldName) => (connected ? null : validateField(name, form[name]));
    return {
      caseId: form.caseId ? null : 'Choose a case study, or “Not connected”.',
      brand: own('brand'),
      location: own('location'),
      category: own('category'),
      metricValue: validateField('metricValue', form.metricValue),
      metricLabel: validateField('metricLabel', form.metricLabel),
      quote: validateField('quote', form.quote),
      ...(connected
        ? { linkLabel: validateStudyLink(form, study), storyUrl: null }
        : validateLink(form)),
    };
  }, [form, connected, study]);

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

  if (!form || !studies) return <EditSkeleton />;

  /** An error is shown once the field has been left, or once Save was pressed. */
  const errorFor = (name: FieldName): string | undefined =>
    submitted || touched[name] ? (errors[name] ?? undefined) : undefined;

  const patch = (changes: Partial<Form>) =>
    setForm((current) => (current ? { ...current, ...changes } : current));

  const chooseStudy = (caseId: string) => {
    const next = studies.find((s) => s.id === caseId);
    // Disconnecting keeps the details on screen as a starting point to edit.
    if (!next) return patch({ caseId });
    const previous = form.linkLabel.trim();
    const suggested = !previous || previous === (study && defaultLinkLabel(study));
    patch({
      caseId,
      ...fromStudy(next),
      ...(suggested ? { linkLabel: next.slug ? defaultLinkLabel(next) : '' } : {}),
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const body: CreateOutcomeEntryInput = {
        caseId: connected ? form.caseId : null,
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),360px]">

        <div className="space-y-6">
          <Card>
            <CardHeader
              title="The client"
              subtitle="Pick a case study and the card uses its client name, location, industry and page."
            />
            <CardBody className="space-y-4">
              <Field
                label="Case study"
                required
                error={errorFor('caseId')}
                hint={
                  connected
                    ? 'When you edit this case study, the home page card updates by itself.'
                    : 'Choose “Not connected” to type the client details yourself.'
                }
              >
                <Select
                  value={form.caseId}
                  aria-label="Case study"
                  aria-invalid={!!errorFor('caseId')}
                  onBlur={() => setTouched((t) => ({ ...t, caseId: true }))}
                  onChange={(e) => chooseStudy(e.target.value)}
                >
                  {form.caseId === '' && <option value="">Choose a case study…</option>}
                  {studies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.brand}
                      {s.status === 'ACTIVE' ? '' : ' (inactive)'}
                    </option>
                  ))}
                  <option value={MANUAL}>Not connected — type the details myself</option>
                </Select>
              </Field>

              {study && <StudyDetails study={study} />}

              {form.caseId === MANUAL && (
                <>
                  {textInput('brand', 'Monginis', 'The card title.')}
                  <FieldGrid>
                    {textInput('location', 'Sambhajinagar', 'City or region.')}
                    {textInput('category', 'Bakery & Confectionery', 'Shown after the location.')}
                  </FieldGrid>
                </>
              )}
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
              subtitle={
                connected
                  ? 'Optional. Opens the case study’s page. Leave blank to show the card without a link.'
                  : 'Optional. Leave both blank to show the card without a link.'
              }
            />
            <CardBody>
              <FieldGrid>
                {textInput('linkLabel', 'Read the Monginis story', 'The words visitors click.', false)}
                {!connected && (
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
                )}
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

const defaultLinkLabel = (study: OutcomeCaseStudy): string =>
  `Read the ${study.brand} story`.slice(0, RULES.linkLabel.max);

/** The connected case study's details, read-only, with the way to edit them. */
function StudyDetails({ study }: { study: OutcomeCaseStudy }) {
  const warning = !study.slug
    ? 'This case study has no story page, so the card shows no link.'
    : study.status !== 'ACTIVE'
      ? 'This case study is inactive, so the card shows no link until it is active again.'
      : null;

  return (
    <div className="rounded-xl border border-cream-300 bg-cream-50 p-4 dark:border-navy-800 dark:bg-navy-950/40">
      <p className="font-medium text-charcoal dark:text-cream-100">{study.brand}</p>
      <p className="mt-0.5 text-sm text-charcoal-light dark:text-navy-300">
        {study.location} · {study.category}
      </p>
      {study.slug && (
        <p className="mt-0.5 text-sm text-charcoal-light dark:text-navy-300">
          Page: /clients/{study.slug}
        </p>
      )}
      {warning && <p className="mt-2 text-xs text-orange-700 dark:text-orange-400">{warning}</p>}
      <Link
        to={`/cms/clients/cases-section/${study.id}`}
        className="mt-3 inline-block text-xs font-semibold text-orange-700 hover:underline dark:text-orange-400"
      >
        Edit these details in the case study
      </Link>
    </div>
  );
}

function EditSkeleton() {
  return (
    <>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),360px]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
    </>
  );
}
