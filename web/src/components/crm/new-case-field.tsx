'use client';
import { useState } from 'react';
import type { JSX } from 'react';
import type { CaseSubjectRow } from '@insurance-agent-platform/contracts';
import type { CaseFile } from '@/lib/engine-portal/case-file';
import { CaseCorrection } from './case-correction';
import type { CorrectionOperations } from './case-correction';
import { availableCatalogFields, selectedCatalogTarget } from './catalog-fields';
import { fieldLabel } from './case-file-values';
import { ControlBox } from './controls/field';
import { SelectInput } from './controls/select-input';

export function NewCaseField({
  file,
  subject,
  operations,
  disabled,
}: {
  file: CaseFile;
  subject: CaseSubjectRow;
  operations: CorrectionOperations;
  disabled: boolean;
}): JSX.Element | null {
  const [choice, setChoice] = useState('');
  const fields = availableCatalogFields(file, subject);
  if (fields.length === 0) return null;
  const selected = fields.find((field) => field.field === choice);
  const target = selectedCatalogTarget(file, subject, choice);
  const blocked = disabled || file.status.consent_pending || file.status.consent_refused;
  return (
    <section className="space-y-3 border-t border-neutral-200 pt-4">
      <label className="block space-y-1 text-sm font-medium">
        Añadir dato del catálogo
        <ControlBox>
          <SelectInput
            label="Añadir dato del catálogo"
            value={selected?.field ?? ''}
            disabled={blocked}
            onChange={setChoice}
            options={[
              { value: '', label: 'Elige un dato para este sujeto' },
              ...fields.map((field) => ({ value: field.field, label: fieldLabel(field.field) })),
            ]}
          />
        </ControlBox>
      </label>
      <p className="text-xs text-neutral-500">
        Guarda el dato únicamente para este sujeto, con fuente e historial. Esta captura no declara
        requisitos de aseguradora ni copia datos de la agenda.
      </p>
      {target === null || selected === undefined ? null : (
        <CaseCorrection
          key={`${target.subjectId}:${target.field}`}
          target={target}
          operations={operations}
          disabled={blocked}
          metadata={selected}
          current={undefined}
        />
      )}
    </section>
  );
}
