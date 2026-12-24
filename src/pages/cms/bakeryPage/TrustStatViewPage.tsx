import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ImageOff, Pencil } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ActivePill, Badge } from '../../../components/ui/Badge';
import { Skeleton } from '../../../components/ui/Skeleton';
import { trustSection as service } from '../../../services/bakeryPageService';
import { errorMessage } from '../../../lib/http';
import { assetUrl } from '../../../lib/assetUrl';
import { cn } from '../../../lib/cn';
import { STATUS_LABELS } from '../../../types/homePage';
import type { BakeryTrustStat } from '../../../types/bakeryPage';

/**
 * One figure from the trust row, read-only.
 *
 * Not the edit form with its inputs disabled: a form full of greyed-out boxes
 * reads as "broken" rather than "not yours to change". This shows the cell as
 * the row draws it.
 */

const LIST_PATH = '/cms/industries/bakery-confectionery/trust-section';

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
          <p className="break-words text-sm text-charcoal dark:text-cream-100">{value}</p>
        ) : (
          <p className="text-sm italic text-charcoal-light dark:text-navy-300">Not set</p>
        ))}
    </div>
  );
}

export default function BakeryTrustStatViewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [stat, setStat] = useState<BakeryTrustStat | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    service.stats
      .getById(id)
      .then((found) => {
        if (!cancelled) setStat(found);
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
        <PageHeader title="Figure" description="Could not load this figure." />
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

  if (!stat) return <ViewSkeleton />;

  /** Where the illustration comes from, in words: uploaded, linked, or none. */
  const iconSource = stat.iconFileId
    ? 'Uploaded to the CMS'
    : stat.iconUrl
      ? stat.iconUrl
      : null;

  return (
    <>
      <PageHeader
        eyebrow={
          <ActivePill active={stat.status === 'ACTIVE'}>{STATUS_LABELS[stat.status]}</ActivePill>
        }
        title="View figure"
        description="Read-only. Use Edit to change this figure."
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
              onClick={() => navigate(`${LIST_PATH}/stats/${stat.id}`)}
            >
              Edit
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr),360px]">
        <Card>
          <CardHeader title="The cell" subtitle="As the row draws it." />
          <CardBody>
            <div
              className={cn(
                'flex max-w-sm items-center gap-4 rounded-3xl border p-5',
                stat.isFeatured
                  ? 'border-orange-200 bg-orange-50 dark:border-orange-900/40 dark:bg-orange-900/10'
                  : 'border-cream-300 bg-white dark:border-navy-800 dark:bg-navy-950/50',
              )}
            >
              <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full border border-cream-300 bg-white dark:border-navy-800">
                {stat.icon ? (
                  <img
                    src={assetUrl(stat.icon) ?? undefined}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageOff className="h-5 w-5 text-charcoal-light dark:text-navy-300" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    'text-4xl font-semibold tracking-tight text-charcoal dark:text-cream-100',
                    stat.isFeatured && 'underline decoration-orange-500 underline-offset-4',
                  )}
                >
                  {stat.value}
                </p>
                <p className="mt-1 text-[14px] text-charcoal-light dark:text-navy-300">
                  {stat.label}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody className="space-y-4">
              <ReadOnlyField label="Figure" value={stat.value} />
              <ReadOnlyField label="What it counts" value={stat.label} />
              <ReadOnlyField label="Illustration source" value={iconSource} />
              <ReadOnlyField label="Highlight">
                {stat.isFeatured ? (
                  <Badge tone="orange" dot>
                    Featured
                  </Badge>
                ) : (
                  <p className="text-sm italic text-charcoal-light dark:text-navy-300">
                    Not featured
                  </p>
                )}
              </ReadOnlyField>
              <ReadOnlyField label="Status">
                <ActivePill active={stat.status === 'ACTIVE'}>
                  {STATUS_LABELS[stat.status]}
                </ActivePill>
              </ReadOnlyField>
              <ReadOnlyField label="Position in row" value={String(stat.displayOrder + 1)} />
              <ReadOnlyField
                label="Last updated"
                value={new Date(stat.updatedAt).toLocaleString()}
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
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </>
  );
}
