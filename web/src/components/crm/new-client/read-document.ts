// A slot's text(s) turned into fields for the review. Shared by the app (use-client-draft.ts) and the
// reading eval (ocr-eval/draft-check.ts), so the eval measures exactly what the app does.
import { readAddressProof } from '@/lib/crm/document-extraction/address-proof';
import { readIne } from '@/lib/crm/document-extraction/ine';
import { readPolicy } from '@/lib/crm/document-extraction/policy';
import { readVehicleDocument } from '@/lib/crm/document-extraction/vehicle-document';
import { vote } from '@/lib/crm/document-extraction/vote';
import { GROUP_FIELDS, type SourceData } from './draft';
import type { Slot } from './use-document-reader';

/** The fields one text of a slot gives. */
export function extract(slot: Slot, text: string, today: Date = new Date()): SourceData {
  if (slot === 'ine') return { person: readIne(text, today) };
  if (slot === 'domicilio') return { person: readAddressProof(text) };
  if (slot === 'poliza') {
    const read = readPolicy(text);
    return {
      fields: read.policy,
      vehicle: read.vehicle,
      ...(read.person === undefined ? {} : { person: read.person }),
    };
  }
  return { vehicle: readVehicleDocument(text) };
}

/** Each reading of the document, voted field by field (vote.ts); one reading is used as it is. */
export function votedDocument(slot: Slot, texts: readonly string[]): SourceData | undefined {
  const readings = texts.filter((text) => text.trim() !== '').map((text) => extract(slot, text));
  const [only] = readings;
  if (readings.length <= 1) return only;
  const out: SourceData = {};
  for (const group of ['person', 'fields', 'vehicle'] as const) {
    if (readings.every((reading) => reading[group] === undefined)) continue;
    out[group] = vote(
      readings.map((reading) => reading[group] ?? {}),
      GROUP_FIELDS[group],
    );
  }
  return out;
}
