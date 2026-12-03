
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "agents": {
                  Row: {
                    "agent_type": string | null,"bot_enabled": boolean,"city": string | null,"created_at": string,"description": string | null,"email": string,"id": string,"name": string,"onboarding_step": number,"public_email": string | null,"slug": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_type"?: string | null,"bot_enabled"?: boolean,"city"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string,"id": string,"name"?: string,"onboarding_step"?: number,"public_email"?: string | null,"slug"?: string | null
                  }
                  Update: {
                    "agent_type"?: string | null,"bot_enabled"?: boolean,"city"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string,"id"?: string,"name"?: string,"onboarding_step"?: number,"public_email"?: string | null,"slug"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"contacts": {
                  Row: {
                    "agent_id": string,"bot_paused": boolean,"bot_version": number,"client_type": Database["public"]['Enums']["client_type"],"coverage": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"insurers": (string)[],"last_contact_at": string | null,"last_message_at": string | null,"lines": (string)[],"name": string,"next_contact_on": string | null,"plates": string | null,"policy_number": string | null,"policy_start_on": string | null,"rfc": string | null,"search_text": string | null,"stage": Database["public"]['Enums']["contact_stage"],"updated_at": string,"vin": string | null,"wa_id": string | null,"address_type": string | null,"birth_country": string | null,"birth_date": string | null,"business_name": string | null,"colony": string | null,"country": string | null,"email": string | null,"ext_number": string | null,"first_names": string | null,"fiscal_name": string | null,"fiscal_regime": string | null,"gender": string | null,"group_main_id": string | null,"incorporation_date": string | null,"int_number": string | null,"last_name_1": string | null,"last_name_2": string | null,"mercantile_folio": string | null,"municipality": string | null,"nationality": string | null,"pep_agency": string | null,"pep_role": string | null,"person_type": string | null,"phone": string | null,"phone_type": string | null,"postal_code": string | null,"state": string | null,"street": string | null,"fiscal_address_same": boolean | null,"pep": boolean | null,"fiscal_address": Json | null,"extra": NonNullable<Json>,"business": string | null,"occupation": string | null,"relationship": string | null,"age": number | null,"drives": boolean | null,"other_insurance": boolean | null,"other_insurer": string | null,"direct_contact": boolean,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_type"?: string | null,"birth_country"?: string | null,"birth_date"?: string | null,"business_name"?: string | null,"colony"?: string | null,"country"?: string | null,"email"?: string | null,"ext_number"?: string | null,"first_names"?: string | null,"fiscal_name"?: string | null,"fiscal_regime"?: string | null,"gender"?: string | null,"group_main_id"?: string | null,"incorporation_date"?: string | null,"int_number"?: string | null,"last_name_1"?: string | null,"last_name_2"?: string | null,"mercantile_folio"?: string | null,"municipality"?: string | null,"nationality"?: string | null,"pep_agency"?: string | null,"pep_role"?: string | null,"person_type"?: string | null,"phone"?: string | null,"phone_type"?: string | null,"postal_code"?: string | null,"state"?: string | null,"street"?: string | null,"fiscal_address_same"?: boolean | null,"pep"?: boolean | null,"fiscal_address"?: Json | null,"extra"?: NonNullable<Json>,"business"?: string | null,"occupation"?: string | null,"relationship"?: string | null,"age"?: number | null,"drives"?: boolean | null,"other_insurance"?: boolean | null,"other_insurer"?: string | null,"direct_contact"?: boolean,"notes"?: string | null,"agent_id": string,"bot_paused"?: boolean,"bot_version"?: number,"client_type"?: Database["public"]['Enums']["client_type"],"coverage"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"insurers"?: (string)[],"last_contact_at"?: string | null,"last_message_at"?: string | null,"lines"?: (string)[],"name"?: string,"next_contact_on"?: string | null,"plates"?: string | null,"policy_number"?: string | null,"policy_start_on"?: string | null,"rfc"?: string | null,"search_text"?: never,"stage"?: Database["public"]['Enums']["contact_stage"],"updated_at"?: string,"vin"?: string | null,"wa_id"?: string | null
                  }
                  Update: {
                    "address_type"?: string | null,"birth_country"?: string | null,"birth_date"?: string | null,"business_name"?: string | null,"colony"?: string | null,"country"?: string | null,"email"?: string | null,"ext_number"?: string | null,"first_names"?: string | null,"fiscal_name"?: string | null,"fiscal_regime"?: string | null,"gender"?: string | null,"group_main_id"?: string | null,"incorporation_date"?: string | null,"int_number"?: string | null,"last_name_1"?: string | null,"last_name_2"?: string | null,"mercantile_folio"?: string | null,"municipality"?: string | null,"nationality"?: string | null,"pep_agency"?: string | null,"pep_role"?: string | null,"person_type"?: string | null,"phone"?: string | null,"phone_type"?: string | null,"postal_code"?: string | null,"state"?: string | null,"street"?: string | null,"fiscal_address_same"?: boolean | null,"pep"?: boolean | null,"fiscal_address"?: Json | null,"extra"?: NonNullable<Json>,"business"?: string | null,"occupation"?: string | null,"relationship"?: string | null,"age"?: number | null,"drives"?: boolean | null,"other_insurance"?: boolean | null,"other_insurer"?: string | null,"direct_contact"?: boolean,"notes"?: string | null,"agent_id"?: string,"bot_paused"?: boolean,"bot_version"?: number,"client_type"?: Database["public"]['Enums']["client_type"],"coverage"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"insurers"?: (string)[],"last_contact_at"?: string | null,"last_message_at"?: string | null,"lines"?: (string)[],"name"?: string,"next_contact_on"?: string | null,"plates"?: string | null,"policy_number"?: string | null,"policy_start_on"?: string | null,"rfc"?: string | null,"search_text"?: never,"stage"?: Database["public"]['Enums']["contact_stage"],"updated_at"?: string,"vin"?: string | null,"wa_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_gnp_settings": {
                  Row: {
                    "agent_id": string,"business_name": string | null,"payment_channel": string,"discounts": (string)[],"special_authorization": boolean,"agent_cua": string | null,"agent_contract": string | null,"agent_folio": string | null,"agent_da": string | null,"distribution_pct": number | null,"commission_cession_pct": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"business_name"?: string | null,"payment_channel"?: string,"discounts"?: (string)[],"special_authorization"?: boolean,"agent_cua"?: string | null,"agent_contract"?: string | null,"agent_folio"?: string | null,"agent_da"?: string | null,"distribution_pct"?: number | null,"commission_cession_pct"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"business_name"?: string | null,"payment_channel"?: string,"discounts"?: (string)[],"special_authorization"?: boolean,"agent_cua"?: string | null,"agent_contract"?: string | null,"agent_folio"?: string | null,"agent_da"?: string | null,"distribution_pct"?: number | null,"commission_cession_pct"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_gnp_settings_agent_id_fkey"
      columns: ["agent_id"]
      isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"field_changes": {
                  Row: {
                    "id": number,"agent_id": string,"entity": string,"entity_id": string,"field": string,"old_value": Json | null,"new_value": Json | null,"changed_by": string | null,"changed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"agent_id": string,"entity": string,"entity_id": string,"field": string,"old_value"?: Json | null,"new_value"?: Json | null,"changed_by"?: string | null,"changed_at"?: string
                  }
                  Update: {
                    "id"?: number,"agent_id"?: string,"entity"?: string,"entity_id"?: string,"field"?: string,"old_value"?: Json | null,"new_value"?: Json | null,"changed_by"?: string | null,"changed_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "field_changes_agent_id_fkey"
      columns: ["agent_id"]
      isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"import_batches": {
                  Row: {
                    "batch": string,"agent_id": string,"kind": string,"source_batch": string | null,"counts": NonNullable<Json>,"removed_contacts": NonNullable<Json>,"previous": NonNullable<Json>,"created_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch": string,"agent_id": string,"kind": string,"source_batch"?: string | null,"counts"?: NonNullable<Json>,"removed_contacts"?: NonNullable<Json>,"previous"?: NonNullable<Json>,"created_at"?: string
                  }
                  Update: {
                    "batch"?: string,"agent_id"?: string,"kind"?: string,"source_batch"?: string | null,"counts"?: NonNullable<Json>,"removed_contacts"?: NonNullable<Json>,"previous"?: NonNullable<Json>,"created_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "import_batches_agent_id_fkey"
      columns: ["agent_id"]
      isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"policies": {
                  Row: {
                    "id": string,"agent_id": string,"vehicle_id": string | null,"insurer": string,"policy_number": string | null,"previous_policy_number": string | null,"renewal_policy_number": string | null,"issued_on": string | null,"start_on": string | null,"end_on": string | null,"new_or_renewal": string | null,"business_name": string | null,"product": string | null,"package": string | null,"indemnity_type": string | null,"payment_channel": string | null,"payment_frequency": string | null,"payments_count": number | null,"net_premium": number | null,"policy_fee": number | null,"installment_surcharge": number | null,"tax": number | null,"total_premium": number | null,"commission": number | null,"commission_paid": string | null,"commission_expected_on": string | null,"payment_status": string | null,"payment_date": string | null,"receipts": NonNullable<Json>,"coverages": NonNullable<Json>,"discounts": (string)[],"special_authorization": boolean | null,"agent_info": NonNullable<Json>,"beneficiary_clause": string | null,"cancel_ot": string | null,"cancel_date": string | null,"cancelled": boolean,"observations": string | null,"review_notes": (string)[],"extra": NonNullable<Json>,"source": Json | null,"created_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"agent_id": string,"vehicle_id"?: string | null,"insurer": string,"policy_number"?: string | null,"previous_policy_number"?: string | null,"renewal_policy_number"?: string | null,"issued_on"?: string | null,"start_on"?: string | null,"end_on"?: string | null,"new_or_renewal"?: string | null,"business_name"?: string | null,"product"?: string | null,"package"?: string | null,"indemnity_type"?: string | null,"payment_channel"?: string | null,"payment_frequency"?: string | null,"payments_count"?: number | null,"net_premium"?: number | null,"policy_fee"?: number | null,"installment_surcharge"?: number | null,"tax"?: number | null,"total_premium"?: number | null,"commission"?: number | null,"commission_paid"?: string | null,"commission_expected_on"?: string | null,"payment_status"?: string | null,"payment_date"?: string | null,"receipts"?: NonNullable<Json>,"coverages"?: NonNullable<Json>,"discounts"?: (string)[],"special_authorization"?: boolean | null,"agent_info"?: NonNullable<Json>,"beneficiary_clause"?: string | null,"cancel_ot"?: string | null,"cancel_date"?: string | null,"cancelled"?: boolean,"observations"?: string | null,"review_notes"?: (string)[],"extra"?: NonNullable<Json>,"source"?: Json | null,"created_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"agent_id"?: string,"vehicle_id"?: string | null,"insurer"?: string,"policy_number"?: string | null,"previous_policy_number"?: string | null,"renewal_policy_number"?: string | null,"issued_on"?: string | null,"start_on"?: string | null,"end_on"?: string | null,"new_or_renewal"?: string | null,"business_name"?: string | null,"product"?: string | null,"package"?: string | null,"indemnity_type"?: string | null,"payment_channel"?: string | null,"payment_frequency"?: string | null,"payments_count"?: number | null,"net_premium"?: number | null,"policy_fee"?: number | null,"installment_surcharge"?: number | null,"tax"?: number | null,"total_premium"?: number | null,"commission"?: number | null,"commission_paid"?: string | null,"commission_expected_on"?: string | null,"payment_status"?: string | null,"payment_date"?: string | null,"receipts"?: NonNullable<Json>,"coverages"?: NonNullable<Json>,"discounts"?: (string)[],"special_authorization"?: boolean | null,"agent_info"?: NonNullable<Json>,"beneficiary_clause"?: string | null,"cancel_ot"?: string | null,"cancel_date"?: string | null,"cancelled"?: boolean,"observations"?: string | null,"review_notes"?: (string)[],"extra"?: NonNullable<Json>,"source"?: Json | null,"created_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policies_agent_id_fkey"
      columns: ["agent_id"]
      isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "policies_agent_id_vehicle_id_fkey"
      columns: ["agent_id","vehicle_id"]
      isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"policy_receipts": {
                  Row: {
                    "id": string,"agent_id": string,"policy_id": string,"number": number,"amount": number,"due_on": string,"paid_amount": number,"payment_method": string | null
                  }
                  Insert: {
                    "id"?: string,"agent_id": string,"policy_id": string,"number": number,"amount": number,"due_on": string,"paid_amount"?: number,"payment_method"?: string | null
                  }
                  Update: {
                    "id"?: string,"agent_id"?: string,"policy_id"?: string,"number"?: number,"amount"?: number,"due_on"?: string,"paid_amount"?: number,"payment_method"?: string | null
                  }
                  ComputedFields: never
                  Relationships: [{
                    foreignKeyName: "policy_receipts_agent_id_policy_id_fkey"
                    columns: ["agent_id","policy_id"]
                    isOneToOne: false
                    referencedRelation: "policies"
                    referencedColumns: ["agent_id","id"]
                  }]
                },"policy_commission_deposits": {
                  Row: {
                    "id": string,"agent_id": string,"policy_id": string,"amount": number,"deposited_on": string
                  }
                  Insert: {
                    "id"?: string,"agent_id": string,"policy_id": string,"amount": number,"deposited_on": string
                  }
                  Update: {
                    "id"?: string,"agent_id"?: string,"policy_id"?: string,"amount"?: number,"deposited_on"?: string
                  }
                  ComputedFields: never
                  Relationships: [{
                    foreignKeyName: "policy_commission_deposits_agent_id_policy_id_fkey"
                    columns: ["agent_id","policy_id"]
                    isOneToOne: false
                    referencedRelation: "policies"
                    referencedColumns: ["agent_id","id"]
                  }]
                },"policy_people": {
                  Row: {
                    "agent_id": string,"policy_id": string,"contact_id": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"policy_id": string,"contact_id": string,"role": string
                  }
                  Update: {
                    "agent_id"?: string,"policy_id"?: string,"contact_id"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policy_people_agent_id_policy_id_fkey"
      columns: ["agent_id","policy_id"]
      isOneToOne: false
      referencedRelation: "policies"
      referencedColumns: ["agent_id","id"]
    },{
      foreignKeyName: "policy_people_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
      isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"vehicles": {
                  Row: {
                    "id": string,"agent_id": string,"contact_id": string | null,"vin": string | null,"plates": string | null,"engine_number": string | null,"brand": string | null,"sub_brand": string | null,"description": string | null,"model_year": number | null,"vehicle_type": string | null,"origin": string,"use": string | null,"circulation_state": string | null,"gnp_catalog_key": string | null,"insured": boolean,"extra": NonNullable<Json>,"source": Json | null,"created_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"agent_id": string,"contact_id"?: string | null,"vin"?: string | null,"plates"?: string | null,"engine_number"?: string | null,"brand"?: string | null,"sub_brand"?: string | null,"description"?: string | null,"model_year"?: number | null,"vehicle_type"?: string | null,"origin"?: string,"use"?: string | null,"circulation_state"?: string | null,"gnp_catalog_key"?: string | null,"insured"?: boolean,"extra"?: NonNullable<Json>,"source"?: Json | null,"created_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"agent_id"?: string,"contact_id"?: string | null,"vin"?: string | null,"plates"?: string | null,"engine_number"?: string | null,"brand"?: string | null,"sub_brand"?: string | null,"description"?: string | null,"model_year"?: number | null,"vehicle_type"?: string | null,"origin"?: string,"use"?: string | null,"circulation_state"?: string | null,"gnp_catalog_key"?: string | null,"insured"?: boolean,"extra"?: NonNullable<Json>,"source"?: Json | null,"created_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_agent_id_fkey"
      columns: ["agent_id"]
      isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vehicles_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
      isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "agent_id": string,"body": string,"contact_id": string,"created_at": string,"error": string | null,"id": string,"provider_message_id": string | null,"sender": Database["public"]['Enums']["message_sender"],"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"body": string,"contact_id": string,"created_at"?: string,"error"?: string | null,"id"?: string,"provider_message_id"?: string | null,"sender": Database["public"]['Enums']["message_sender"],"status"?: string
                  }
                  Update: {
                    "agent_id"?: string,"body"?: string,"contact_id"?: string,"created_at"?: string,"error"?: string | null,"id"?: string,"provider_message_id"?: string | null,"sender"?: Database["public"]['Enums']["message_sender"],"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    }
                  ]
                },"not_family": {
                  Row: {
                    "agent_id": string,"contact_id": string,"other_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"contact_id": string,"other_id": string
                  }
                  Update: {
                    "agent_id"?: string,"contact_id"?: string,"other_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"portal_admins": {
                  Row: {
                    "granted_at": string,"granted_by": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"granted_by": string,"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"granted_by"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portal_admins_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"whatsapp_connections": {
                  Row: {
                    "agent_id": string,"connected_at": string | null,"disconnected_at": string | null,"display_phone": string | null,"kapso_customer_id": string | null,"phone_number_id": string | null,"provider": string,"status": Database["public"]['Enums']["connection_status"],"status_reason": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"connected_at"?: string | null,"disconnected_at"?: string | null,"display_phone"?: string | null,"kapso_customer_id"?: string | null,"phone_number_id"?: string | null,"provider"?: string,"status"?: Database["public"]['Enums']["connection_status"],"status_reason"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"connected_at"?: string | null,"disconnected_at"?: string | null,"display_phone"?: string | null,"kapso_customer_id"?: string | null,"phone_number_id"?: string | null,"provider"?: string,"status"?: Database["public"]['Enums']["connection_status"],"status_reason"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "whatsapp_connections_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: true
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "agent_insurers":
{ Args: { "p_agent": string }; Returns: string[]
                           },"admin_portal_read":
{ Args: { "p_tenant": string; "p_view": string; "p_conversation": string | null; "p_action": string | null; "p_offset": number }; Returns: Json
                           },"agent_portfolio_matches":
{ Args: { "p_pattern": string; "p_agent": string }; Returns: string[]
                           },"edit_portfolio_field":
{ Args: { "p_agent": string; "p_actor": string; "p_entity": string; "p_id": string; "p_field": string; "p_value": Json; "p_expected": string }; Returns: string | null
                           },"save_policy_finance":
{ Args: { "p_agent": string; "p_actor": string; "p_policy": string; "p_kind": string; "p_value": Json }; Returns: undefined
                           },"portfolio_add":
{ Args: { "p_agent": string; "p_actor": string; "p_kind": string; "p_fields": Json; "p_contact": string | null; "p_vehicle": string | null }; Returns: string
                           },"set_group":
{ Args: { "p_agent": string; "p_actor": string; "p_op": string; "p_contact": string; "p_main": string | null }; Returns: undefined
                           },"import_portfolio":
{ Args: { "p_agent": string; "p_payload": Json; "p_dry_run"?: boolean }; Returns: Json
                           },"rollback_portfolio":
{ Args: { "p_agent": string; "p_batch": string }; Returns: Json
                           },"search_norm":
{ Args: { "t": string }; Returns: string
                           }
          }
          Enums: {
            "client_type": "prospecto"|"cliente"|"antiguo_cliente","connection_status": "pending"|"connected"|"disconnected","contact_stage": "nuevo"|"en_proceso"|"listo"|"cotizado"|"cerrado","message_sender": "customer"|"bot"|"agent"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "client_type": ["prospecto", "cliente", "antiguo_cliente"],"connection_status": ["pending", "connected", "disconnected"],"contact_stage": ["nuevo", "en_proceso", "listo", "cotizado", "cerrado"],"message_sender": ["customer", "bot", "agent"]
          }
        }
} as const
