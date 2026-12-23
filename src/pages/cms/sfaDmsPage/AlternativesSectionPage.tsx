import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { DataTable } from '../../../components/table/DataTable';
import { RowActions } from '../../../components/table/RowActions';
import { Button } from '../../../components/ui/Button';
import { ActivePill } from '../../../components/ui/Badge';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import { alternativesSection as service } from '../../../services/sfaDmsPageService';
import { errorMessage } from '../../../lib/http';
import { SectionCopyCard } from '../homePage/SectionCopyCard';
import { STATUS_LABELS, type ContentStatus } from '../../../types/homePage';
import type { SfaCapabilityRow } from '../../../types/sfaDmsPage';

/**
 * The capability cards on the SFA-DMS page: the copy above them, and the cards.
 *
 * The section used to score UpWon against named companies. It now shows only our
 * own capabilities, so there are no columns or scores to edit.
 */

const PATH = '/cms/products/sfa-dms/alternatives-section';

/** MAX_COMPARISON_ROWS on the server. */
const MAX_ROWS = 12;

type Pending =
  | { kind: 'deleteRow'; record: SfaCapabilityRow }
  | { kind: 'rowStatus'; record: SfaCapabilityRow; next: ContentStatus };

export default function SfaAlternativesSectionPage() {
  const [rows, setRows] = useState<SfaCapabilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const navigate = useNavigate();
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await service.rows.list());
      setLoadError(null);
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runPending = async () => {
    if (!pending) return;
    try {
      if (pending.kind === 'deleteRow') {
        await service.rows.remove(pending.record.id);
        toast.success('Capability deleted');
      } else {
        await service.rows.setStatus(pending.record.id, pending.next);
        toast.success(
          pending.next === 'ACTIVE' ? 'Capability activated' : 'Capability deactivated',
        );
      }
      await load();
    } catch (error) {
      toast.error('Action failed', errorMessage(error));
    } finally {
      setPending(null);
    }
  };

  const atRowLimit = rows.length >= MAX_ROWS;

  return (
    <>
      <SectionCopyCard
        pageKey="sfa-dms"
        sectionKey="alternatives"
        entryNoun="capability"
        placeholders={{
          eyebrow: 'One Connected System',
          heading: 'Everything Your Field Team Needs.\n**In One Connected System.**',
          subtext:
            'From the first retailer order to the final distributor claim, every step runs on the same data as your ERP. Nothing to re-type, export or reconcile.',
        }}
      />

      {loadError && (
        <div className="mt-6 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm dark:border-orange-900/40 dark:bg-orange-900/10">
          <p className="font-medium text-orange-800 dark:text-orange-300">
            Could not load the capabilities
          </p>
          <p className="mt-1 text-orange-700 dark:text-orange-400">{loadError}</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-charcoal dark:text-cream-100">
              The capabilities
            </h2>
            <p className="mt-0.5 text-xs text-charcoal-light dark:text-navy-300">
              One card each, in this order. Text after a dash or in brackets becomes the
              card&rsquo;s smaller second line.
            </p>
          </div>
          <Button
            variant="orange"
            leftIcon={<Plus className="h-4 w-4" />}
            disabled={atRowLimit}
            title={atRowLimit ? `The section holds at most ${MAX_ROWS} capabilities` : undefined}
            onClick={() => navigate(`${PATH}/rows/new`)}
          >
            New capability
          </Button>
        </div>

        <DataTable<SfaCapabilityRow>
          data={rows}
          loading={loading}
          emptyTitle="No capabilities yet"
          emptyDescription="Add the first capability to replace the site’s built-in cards."
          actionsHeader="Actions"
          actionsWidth="180px"
          onRowClick={(row) => navigate(`${PATH}/rows/${row.id}/view`)}
          columns={[
            {
              key: 'order',
              header: 'Sr. No',
              width: '76px',
              render: (row) => (
                <span className="tabular-nums text-charcoal-light dark:text-navy-300">
                  {rows.indexOf(row) + 1}
                </span>
              ),
            },
            {
              key: 'parameter',
              header: 'Capability',
              render: (row) => (
                <p className="text-charcoal dark:text-cream-100">{row.parameter}</p>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              width: '104px',
              render: (row) => (
                <ActivePill active={row.status === 'ACTIVE'}>
                  {STATUS_LABELS[row.status]}
                </ActivePill>
              ),
            },
          ]}
          rowActions={(row) => (
            <RowActions
              onView={() => navigate(`${PATH}/rows/${row.id}/view`)}
              onEdit={() => navigate(`${PATH}/rows/${row.id}`)}
              onDelete={() => setPending({ kind: 'deleteRow', record: row })}
              toggle={{
                checked: row.status === 'ACTIVE',
                onChange: (checked) =>
                  setPending({
                    kind: 'rowStatus',
                    record: row,
                    next: checked ? 'ACTIVE' : 'INACTIVE',
                  }),
                label: row.status === 'ACTIVE' ? 'Deactivate' : 'Activate',
              }}
            />
          )}
        />
      </section>

      <ConfirmDialog
        open={!!pending}
        onClose={() => setPending(null)}
        onConfirm={() => void runPending()}
        title={
          pending?.kind === 'deleteRow'
            ? 'Delete capability'
            : pending?.next === 'ACTIVE'
              ? 'Activate capability'
              : 'Deactivate capability'
        }
        description={
          pending?.kind === 'deleteRow'
            ? 'This permanently removes the capability card.'
            : pending?.next === 'ACTIVE'
              ? 'This capability will start appearing on the page.'
              : 'This capability will be removed from the live page but kept here.'
        }
        confirmLabel={pending?.kind === 'rowStatus' ? 'Confirm' : 'Delete'}
        variant={pending?.kind === 'rowStatus' ? 'primary' : 'danger'}
      />
    </>
  );
}
