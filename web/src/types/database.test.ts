import { expectTypeOf, it } from 'vitest';
import type { Database } from './database';

it('DB-01 · generated CRM types preserve the observed fields, nullability and insert defaults', () => {
  type Contact = Database['public']['Tables']['contacts'];
  type Agent = Database['public']['Tables']['agents'];
  type ClientType = 'prospecto' | 'cliente' | 'antiguo_cliente';
  expectTypeOf<Contact['Row']['client_type']>().toEqualTypeOf<ClientType>();
  expectTypeOf<Contact['Row']['lines']>().toEqualTypeOf<string[]>();
  expectTypeOf<Contact['Row']['policy_number']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['policy_start_on']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['next_contact_on']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['coverage']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Insert']['client_type']>().toEqualTypeOf<ClientType | undefined>();
  expectTypeOf<Contact['Insert']['lines']>().toEqualTypeOf<string[] | undefined>();
  expectTypeOf<Contact['Update']['coverage']>().toEqualTypeOf<string | null | undefined>();
  expectTypeOf<Agent['Row']['agent_type']>().toEqualTypeOf<string | null>();
  expectTypeOf<Agent['Insert']['agent_type']>().toEqualTypeOf<string | null | undefined>();
  expectTypeOf<Database['public']['Enums']['contact_stage']>().toEqualTypeOf<
    'nuevo' | 'en_proceso' | 'listo' | 'cotizado' | 'cerrado'
  >();
});

it('CRM-01 · search metadata remains nullable and generated text cannot be assigned', () => {
  type Contact = Database['public']['Tables']['contacts'];
  expectTypeOf<Contact['Row']['rfc']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['vin']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['plates']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['last_contact_at']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['search_text']>().toEqualTypeOf<string | null>();
  type GeneratedInput<Shape> =
    Extract<keyof Shape, 'search_text'> extends never
      ? undefined
      : Shape[Extract<keyof Shape, 'search_text'>];
  expectTypeOf<GeneratedInput<Contact['Insert']>>().toEqualTypeOf<undefined>();
  expectTypeOf<GeneratedInput<Contact['Update']>>().toEqualTypeOf<undefined>();
  expectTypeOf<'agent_page'>().not.toExtend<keyof Database['public']['Functions']>();
});
