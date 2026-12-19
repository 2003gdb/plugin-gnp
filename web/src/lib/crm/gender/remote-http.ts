import 'server-only';
import { get } from 'node:https';
import { z } from 'zod';
import { meetsThreshold, type Gender } from './rules';

const responseSchema = z.object({
  name: z.string(),
  country_id: z.literal('MX'),
  gender: z.enum(['female', 'male']).nullable(),
  probability: z.number(),
  count: z.number(),
});

export type ProviderResult =
  | { ok: true; gender: Gender | null }
  | { ok: false; reason: 'rate_limited' | 'http' | 'invalid_response' | 'unavailable' };

// The API requires the key in the query. Use a direct HTTPS request so Next's fetch
// cache, development URL logger and redirect handling never see this address.
export function requestGenderize(name: string, key: string): Promise<ProviderResult> {
  const url = new URL('https://api.genderize.io');
  url.search = new URLSearchParams({ name, country_id: 'MX', apikey: key }).toString();
  return new Promise((resolve) => {
    const request = get(url, { signal: AbortSignal.timeout(2200) }, (response) => {
      if (response.statusCode !== 200) {
        resolve({ ok: false, reason: response.statusCode === 429 ? 'rate_limited' : 'http' });
        response.destroy();
        return;
      }
      let body = '';
      response.setEncoding('utf8');
      response.on('error', () => {
        resolve({ ok: false, reason: 'unavailable' });
      });
      response.on('data', (chunk: string) => {
        body += chunk;
        if (body.length > 4096) {
          resolve({ ok: false, reason: 'invalid_response' });
          response.destroy();
        }
      });
      response.on('end', () => {
        try {
          const parsed = responseSchema.safeParse(JSON.parse(body));
          if (!parsed.success || parsed.data.name.normalize('NFC').toUpperCase() !== name) {
            resolve({ ok: false, reason: 'invalid_response' });
            return;
          }
          const { gender, probability, count } = parsed.data;
          const usable = gender !== null && meetsThreshold(probability, count);
          resolve({
            ok: true,
            gender: usable ? (gender === 'female' ? 'femenino' : 'masculino') : null,
          });
        } catch {
          resolve({ ok: false, reason: 'invalid_response' });
        }
      });
    });
    request.on('error', () => {
      resolve({ ok: false, reason: 'unavailable' });
    });
  });
}
