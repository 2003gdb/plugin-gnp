// Value shapes shared by the actions, the rows of the views and the Realtime notices
// (docs/01-architecture/portal-integration/README.md). They describe JSON: what the portal sends to
// POST /portal/v1/actions and what the Data API (PostgREST) returns for portal_api.
import { z } from 'zod';

/** A uuid: every id of the contract (tenant, conversation, fact, notice, message, action, user). */
export const uuidSchema = z.uuid();

/**
 * An instant (timestamptz), in ISO 8601 with its offset, as the Data API returns it:
 * `2026-11-12T18:18:31.663+00:00`. Instants are UTC (coding standards, section 4.3).
 */
export const instantSchema = z.iso.datetime({ offset: true });

/** A calendar date with no time nor zone, YYYY-MM-DD (coding standards, section 4.3). */
export const calendarDateSchema = z.iso.date();

/** A number of turns or versions: a non-negative integer. */
export const countSchema = z.int().nonnegative();
