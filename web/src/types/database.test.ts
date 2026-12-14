import { expectTypeOf, it } from 'vitest';
import type { Database, Json } from './database';

it('DB-01 · generated CRM types preserve the observed fields, nullability and insert defaults', () => {
  type Contact = Database['public']['Tables']['contacts'];
  type Agent = Database['public']['Tables']['agents'];
  type ClientType = 'prospecto' | 'cliente' | 'antiguo_cliente';
  expectTypeOf<Contact['Row']['client_type']>().toEqualTypeOf<ClientType>();
  expectTypeOf<Contact['Row']['lines']>().toEqualTypeOf<string[]>();
  expectTypeOf<Contact['Insert']['client_type']>().toEqualTypeOf<ClientType | undefined>();
  expectTypeOf<Contact['Insert']['lines']>().toEqualTypeOf<string[] | undefined>();
  expectTypeOf<Agent['Row']['agent_type']>().toEqualTypeOf<string | null>();
  expectTypeOf<Agent['Insert']['agent_type']>().toEqualTypeOf<string | null | undefined>();
});

it('CRM-01 · search metadata remains nullable and generated text cannot be assigned', () => {
  type Contact = Database['public']['Tables']['contacts'];
  expectTypeOf<Contact['Row']['rfc']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Row']['search_text']>().toEqualTypeOf<string | null>();
  type GeneratedInput<Shape> =
    Extract<keyof Shape, 'search_text'> extends never
      ? undefined
      : Shape[Extract<keyof Shape, 'search_text'>];
  expectTypeOf<GeneratedInput<Contact['Insert']>>().toEqualTypeOf<undefined>();
  expectTypeOf<GeneratedInput<Contact['Update']>>().toEqualTypeOf<undefined>();
  expectTypeOf<'agent_page'>().not.toExtend<keyof Database['public']['Functions']>();
});

it('CRM-02 · policies.line is nullable with an insert default', () => {
  type Policy = Database['public']['Tables']['policies'];
  expectTypeOf<Policy['Row']['line']>().toEqualTypeOf<string | null>();
  expectTypeOf<Policy['Row']['vehicle_id']>().toEqualTypeOf<string | null>();
  expectTypeOf<Policy['Insert']['line']>().toEqualTypeOf<string | null | undefined>();
});

it('INTAKE-01 · contacts.curp, vehicles.version, client_documents and the new client RPC are typed', () => {
  type Contact = Database['public']['Tables']['contacts'];
  type Vehicle = Database['public']['Tables']['vehicles'];
  type Document = Database['public']['Tables']['client_documents'];
  type CreateClient = Database['public']['Functions']['portfolio_create_client'];
  expectTypeOf<Contact['Row']['curp']>().toEqualTypeOf<string | null>();
  expectTypeOf<Contact['Insert']['curp']>().toEqualTypeOf<string | null | undefined>();
  expectTypeOf<Vehicle['Row']['version']>().toEqualTypeOf<string | null>();
  expectTypeOf<Document['Row']['kind']>().toEqualTypeOf<string>();
  expectTypeOf<Document['Row']['vehicle_id']>().toEqualTypeOf<string | null>();
  expectTypeOf<Document['Row']['policy_id']>().toEqualTypeOf<string | null>();
  expectTypeOf<CreateClient['Args']>().toEqualTypeOf<{
    p_actor: string;
    p_agent: string;
    p_input: Json;
  }>();
  expectTypeOf<CreateClient['Returns']>().toEqualTypeOf<string>();
});

it('CARRIER-01 · multi-carrier observation tables, followups and RPC contracts are typed', () => {
  type Uploads = Database['public']['Tables']['carrier_uploads'];
  type ReceiptObs = Database['public']['Tables']['carrier_receipt_observations'];
  type RenewalObs = Database['public']['Tables']['carrier_renewal_observations'];
  type Followups = Database['public']['Tables']['client_followups'];
  type Functions = Database['public']['Functions'];

  expectTypeOf<Uploads['Row']['rolled_back_at']>().toEqualTypeOf<string | null>();
  expectTypeOf<Uploads['Row']['guardrails']>().toEqualTypeOf<string[]>();
  expectTypeOf<ReceiptObs['Row']['amount_centavos']>().toEqualTypeOf<number>();
  expectTypeOf<ReceiptObs['Row']['carrier_status']>().toEqualTypeOf<string | null>();
  expectTypeOf<RenewalObs['Row']['renewed_policy_number']>().toEqualTypeOf<string | null>();
  expectTypeOf<RenewalObs['Row']['previous_premium_centavos']>().toEqualTypeOf<number | null>();
  expectTypeOf<Followups['Row']['undone_at']>().toEqualTypeOf<string | null>();
  expectTypeOf<Followups['Row']['policy_id']>().toEqualTypeOf<string | null>();

  expectTypeOf<Functions['apply_carrier_upload']['Args']>().toEqualTypeOf<{
    p_actor: string;
    p_agent: string;
    p_payload: Json;
  }>();
  expectTypeOf<Functions['apply_carrier_upload']['Returns']>().toEqualTypeOf<Json>();
  type PolicyObs = Database['public']['Tables']['carrier_policy_observations'];
  expectTypeOf<PolicyObs['Row']['cause_text']>().toEqualTypeOf<string | null>();
  expectTypeOf<PolicyObs['Row']['premium_centavos']>().toEqualTypeOf<number | null>();
  expectTypeOf<Uploads['Row']['source_report']>().toEqualTypeOf<string | null>();
  expectTypeOf<RenewalObs['Row']['start_on']>().toEqualTypeOf<string | null>();
  expectTypeOf<RenewalObs['Row']['raw_carrier_status']>().toEqualTypeOf<string | null>();
  expectTypeOf<Functions['rollback_carrier_upload']['Args']>().toEqualTypeOf<{
    p_actor: string;
    p_agent: string;
    p_upload_id: string;
  }>();
  expectTypeOf<Functions['rollback_carrier_upload']['Returns']>().toEqualTypeOf<Json>();
  expectTypeOf<Functions['toggle_client_followup']['Args']>().toEqualTypeOf<{
    p_actor: string;
    p_agent: string;
    p_contact_id: string;
    p_done: boolean;
    p_item_key: string;
    p_note?: string;
    p_policy_id: string;
    p_reason: string;
    p_snooze_until: string;
  }>();
  expectTypeOf<Functions['toggle_client_followup']['Returns']>().toEqualTypeOf<Json>();
  expectTypeOf<Functions['set_contact_phone']['Args']>().toEqualTypeOf<{
    p_actor: string;
    p_agent: string;
    p_contact_id: string;
    p_phone: string;
  }>();
  expectTypeOf<Functions['set_contact_phone']['Returns']>().toEqualTypeOf<Json>();
});
