import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Pencil } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ActivePill } from '../../../components/ui/Badge';
import { Skeleton } from '../../../components/ui/Skeleton';
import * as outcomesSectionService from '../../../services/outcomesSectionService';
import { errorMessage } from '../../../lib/http';
import { STATUS_LABELS, type OutcomeEntry } from '../../../types/homePage';

/** One outcome card, read-only, roughly as the home page renders it. */

const LIST_PATH = '/cms/home-page/outcomes-section';

/** Shows a stored value, or a muted placeholder when there is none. */
function ReadOnlyField({
  label,
  value,
  children,
}: {
  label: string;
  value?: string | null;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-charcoal dark:text-cream-100">{label}</p>
      {children ??
        (value ? (
          <p className="whitespace-pre-line text-sm text-charcoal dark:text-cream-100">{value}</p>
        ) : (
          <p className="text-sm italic text-charcoal-light dark:text-navy-300">Not set</p>
        ))}
    </div>
  );
}

export default function OutcomeEntryViewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [entry, setEntry] = useState<OutcomeEntry | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    outcomesSectionService
      .getById(id)
      .then((found) => {
        if (!cancelled) setEntry(found);
      })
      .catch((error) => {
        if (!cancelled) setLoadError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [id]);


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

  if (!entry) return <ViewSkeleton />;

  return (
    <>
      <PageHeader
        eyebrow={
          <ActivePill active={entry.status === 'ACTIVE'}>
            {STATUS_LABELS[entry.status]}
          </ActivePill>
        }
        title="View outcome card"
        description="Read-only. Use Edit to change this card."
        actions={
          <>
            <Button
              variant="secondary"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              onClick={() => navigate(LIST_PATH)}
            >
              Back
            </Button>
            <Button
              variant="orange"
              leftIcon={<Pencil className="h-4 w-4" />}
              onClick={() => navigate(`${LIST_PATH}/${entry.id}`)}
            >
              Edit
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),360px]">

        <Card>
          <CardHeader title="Card" subtitle="Roughly as the home page renders it." />
          <CardBody>
            <div className="max-w-md rounded-3xl border border-cream-300 p-6 dark:border-navy-800">
              <p className="font-semibold text-charcoal dark:text-cream-100">{entry.brand}</p>
              <p className="text-xs uppercase tracking-wider text-charcoal-light dark:text-navy-300">
                {entry.location} · {entry.category}
              </p>
              <p className="mt-4 text-4xl font-bold text-orange-600">{entry.metricValue}</p>
              <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-charcoal dark:text-cream-100">
                {entry.metricLabel}
              </p>
              <p className="mt-4 rounded-xl border border-cream-300 p-3.5 text-sm italic text-charcoal dark:border-navy-800 dark:text-cream-100">
                “{entry.quote}”
              </p>
              {entry.linkLabel && entry.storyUrl && (
                <p className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-orange-600">
                  {entry.linkLabel}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </p>
              )}
            </div>
          </CardBody>
        </Card>

        <div className="space-y-6">

          <Card>
            <CardHeader title="Placement" />
            <CardBody className="space-y-4">
              <ReadOnlyField label="Status">
                <ActivePill active={entry.status === 'ACTIVE'}>
                  {STATUS_LABELS[entry.status]}
                </ActivePill>
              </ReadOnlyField>
              <ReadOnlyField
                label="Case study"
                value={entry.caseStudy ? entry.caseStudy.brand : 'Not connected'}
              />
              <ReadOnlyField label="Link address" value={entry.storyUrl} />
              <ReadOnlyField
                label="Position in section"
                value={String(entry.displayOrder + 1)}
              />
              <ReadOnlyField
                label="Last updated"
                value={new Date(entry.updatedAt).toLocaleString()}
              />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}

function ViewSkeleton() {
  return (
    <>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),360px]">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </>
  );
}
