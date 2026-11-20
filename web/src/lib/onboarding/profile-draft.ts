// What the agent has typed in the profile screens, kept in the browser so a reload or a closed tab
// does not lose it. Nothing here is sent anywhere: the server only gets the answers at the end.
import type { ProfileField } from './profile';

export type ProfileValues = Record<ProfileField, string>;

export interface ProfileDraft {
  values: ProfileValues;
  /** Furthest screen reached: the agent can go back to any screen up to this one. */
  furthest: number;
}

/** One draft per agent, so two people sharing a browser do not see each other's answers. */
const keyFor = (email: string): string => `profile-draft:${email}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseValues(data: unknown): ProfileValues | undefined {
  if (!isRecord(data)) return undefined;
  const { description, publicEmail, city } = data;
  if (typeof description !== 'string') return undefined;
  if (typeof publicEmail !== 'string') return undefined;
  if (typeof city !== 'string') return undefined;
  return { description, publicEmail, city };
}

/** The draft in `raw`, or undefined when it is empty or not shaped like one. */
export function parseDraft(raw: string, lastStep: number): ProfileDraft | undefined {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(data)) return undefined;
  const values = parseValues(data['values']);
  const { furthest } = data;
  if (values === undefined) return undefined;
  if (typeof furthest !== 'number' || !Number.isInteger(furthest)) return undefined;
  return { values, furthest: Math.min(Math.max(furthest, 1), lastStep) };
}

// Storage can be missing or full (private mode, blocked cookies): the wizard still works without it.

/** The saved draft as text; empty when there is none. */
export function readDraft(email: string): string {
  try {
    return window.localStorage.getItem(keyFor(email)) ?? '';
  } catch {
    return '';
  }
}

export function saveDraft(email: string, draft: ProfileDraft): void {
  try {
    window.localStorage.setItem(keyFor(email), JSON.stringify(draft));
  } catch {
    // Nothing to do: the answers are still in memory.
  }
}

export function clearDraft(email: string): void {
  try {
    window.localStorage.removeItem(keyFor(email));
  } catch {
    // Nothing to do.
  }
}
