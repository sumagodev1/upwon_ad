import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { PageHeader } from '../../../components/layout/PageHeader';
import { Card, CardBody, CardHeader } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Switch } from '../../../components/ui/Switch';
import { Field, FieldGrid } from '../../../components/forms/Field';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useToast } from '../../../context/ToastContext';
import * as contactNumbersService from '../../../services/contactNumbersService';
import { errorMessage } from '../../../lib/http';
import type { ContactNumbersInput } from '../../../types/contactNumbers';
import { checkPhoneLike, PHONE_MAX } from '../contact/contactForm';

/**
 * The numbers on every page of the website: the round WhatsApp and Call buttons
 * and the toll-free number in the navbar. One record on one screen.
 */

/** LABEL_MAX in the server's contact numbers validator. */
const LABEL_MAX = 20;

type TextField = 'whatsappNumber' | 'callNumber' | 'tollFreeNumber' | 'tollFreeLabel';

/** What the website shows today, for a server that has no record yet. */
const DEFAULTS: ContactNumbersInput = {
  whatsappNumber: '+91 93568 98277',
  whatsappEnabled: true,
  callNumber: '1800-123-4567',
  callEnabled: true,
  tollFreeNumber: '1800-123-4567',
  tollFreeLabel: 'Sales',
  tollFreeEnabled: true,
};

const toForm = (found: ContactNumbersInput): ContactNumbersInput => ({
  whatsappNumber: found.whatsappNumber,
  whatsappEnabled: found.whatsappEnabled,
  callNumber: found.callNumber,
  callEnabled: found.callEnabled,
  tollFreeNumber: found.tollFreeNumber,
  tollFreeLabel: found.tollFreeLabel,
  tollFreeEnabled: found.tollFreeEnabled,
});

function checkWhatsapp(raw: string): string | null {
  const error = checkPhoneLike('WhatsApp number', raw);
  if (error) return error;
  return raw.trim().startsWith('+')
    ? null
    : 'WhatsApp number must start with the country code, such as +91.';
}

function checkLabel(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Label is required.';
  if (value.length < 2) return 'Label must be at least 2 characters.';
  return value.length > LABEL_MAX
    ? `Label must be ${LABEL_MAX} characters or fewer (currently ${value.length}).`
    : null;
}

export default function ContactNumbersPage() {
  const toast = useToast();
  const [form, setForm] = useState<ContactNumbersInput | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const found = await contactNumbersService.get();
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
      title="Contact Numbers"
      description="The WhatsApp and Call buttons and the toll-free number shown on every page of the website."
    />
  );

  if (loadError) {
    return (
      <>
        {header}
        <Card>
          <CardBody className="flex items-center justify-between gap-3">
            <p className="text-sm text-orange-700 dark:text-orange-400">
              Could not load the contact numbers — {loadError}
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

  const patch = (changes: Partial<ContactNumbersInput>) =>
    setForm((current) => (current ? { ...current, ...changes } : current));

  // Shown as typed rather than on blur: every field starts valid.
  const errors: Record<TextField, string | null> = {
    whatsappNumber: checkWhatsapp(form.whatsappNumber),
    callNumber: checkPhoneLike('Call number', form.callNumber),
    tollFreeNumber: checkPhoneLike('Toll-free number', form.tollFreeNumber),
    tollFreeLabel: checkLabel(form.tollFreeLabel),
  };
  const hasErrors = Object.values(errors).some(Boolean);

  const save = async () => {
    setSaving(true);
    try {
      const saved = await contactNumbersService.save({
        ...form,
        whatsappNumber: form.whatsappNumber.trim(),
        callNumber: form.callNumber.trim(),
        tollFreeNumber: form.tollFreeNumber.trim(),
        tollFreeLabel: form.tollFreeLabel.trim(),
      });
      setForm(toForm(saved));
      setSubmitted(false);
      toast.success('Contact numbers saved', 'The website now uses these numbers.');
    } catch (error) {
      toast.error('Could not save the contact numbers', errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const textInput = (name: TextField, label: string, hint: string, placeholder: string) => (
    <Field label={label} required error={errors[name] ?? undefined} hint={hint}>
      <Input
        type={name === 'tollFreeLabel' ? 'text' : 'tel'}
        value={form[name]}
        placeholder={placeholder}
        maxLength={name === 'tollFreeLabel' ? LABEL_MAX : PHONE_MAX}
        aria-label={label}
        aria-invalid={!!errors[name]}
        onChange={(e) => patch({ [name]: e.target.value } as Partial<ContactNumbersInput>)}
      />
    </Field>
  );

  return (
    <>
      {header}
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="WhatsApp button"
            subtitle="The green round button at the bottom right. The website’s other WhatsApp links follow these settings too, except the Contact page’s details card, which has its own number."
          />
          <CardBody className="space-y-5">
            <Switch
              checked={form.whatsappEnabled}
              onChange={(whatsappEnabled) => patch({ whatsappEnabled })}
              label="Show the WhatsApp button"
            />
            {textInput(
              'whatsappNumber',
              'WhatsApp number',
              'Start with the country code. Spaces and dashes are fine.',
              '+91 93568 98277',
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Call button"
            subtitle="The orange round button under WhatsApp, Call in the bottom bar on phones, and Call us on product pages."
          />
          <CardBody className="space-y-5">
            <Switch
              checked={form.callEnabled}
              onChange={(callEnabled) => patch({ callEnabled })}
              label="Show the Call button"
            />
            {textInput(
              'callNumber',
              'Call number',
              'The number the visitor’s phone dials.',
              '1800-123-4567',
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Navbar toll-free number"
            subtitle="Shown at the top of every page on large screens, and inside the menu on phones and tablets."
          />
          <CardBody className="space-y-5">
            <Switch
              checked={form.tollFreeEnabled}
              onChange={(tollFreeEnabled) => patch({ tollFreeEnabled })}
              label="Show the toll-free number"
            />
            <FieldGrid>
              {textInput(
                'tollFreeNumber',
                'Toll-free number',
                'Shown exactly as you type it.',
                '1800-123-4567',
              )}
              {textInput(
                'tollFreeLabel',
                'Label',
                `The small word after “Toll-Free”. Up to ${LABEL_MAX} characters.`,
                'Sales',
              )}
            </FieldGrid>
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
            onClick={() => {
              setSubmitted(true);
              if (hasErrors) {
                toast.error('Check the highlighted fields');
                return;
              }
              setConfirmOpen(true);
            }}
          >
            Save numbers
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void save()}
        title="Update contact numbers"
        description="Are you sure you want to update these numbers? Visitors to the public website will see and call them straight away."
        confirmLabel="Update"
        variant="primary"
      />
    </>
  );
}
