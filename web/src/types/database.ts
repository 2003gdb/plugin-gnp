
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
                    "agent_type": string | null,"bot_enabled": boolean,"city": string | null,"created_at": string,"description": string | null,"email": string,"id": string,"name": string,"onboarding_step": number,"public_email": string | null,"slug": string | null,"whatsapp_interest_at": string | null,"whatsapp_message_template": string | null,"whatsapp_message_templates": NonNullable<Json>,"whatsapp_templates_revision": number
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_type"?: string | null,"bot_enabled"?: boolean,"city"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string,"id": string,"name"?: string,"onboarding_step"?: number,"public_email"?: string | null,"slug"?: string | null,"whatsapp_interest_at"?: string | null,"whatsapp_message_template"?: string | null,"whatsapp_message_templates"?: NonNullable<Json>,"whatsapp_templates_revision"?: number
                  }
                  Update: {
                    "agent_type"?: string | null,"bot_enabled"?: boolean,"city"?: string | null,"created_at"?: string,"description"?: string | null,"email"?: string,"id"?: string,"name"?: string,"onboarding_step"?: number,"public_email"?: string | null,"slug"?: string | null,"whatsapp_interest_at"?: string | null,"whatsapp_message_template"?: string | null,"whatsapp_message_templates"?: NonNullable<Json>,"whatsapp_templates_revision"?: number
                  }
                  Relationships: [
                    
                  ]
                },"carrier_policy_observations": {
                  Row: {
                    "agent_id": string,"cancelled_on": string | null,"carrier": string,"cause_code": string | null,"cause_text": string | null,"client_name": string,"client_name_key": string,"currency": string,"extra": NonNullable<Json>,"id": string,"observed_at": string,"payment_frequency": string | null,"policy_number": string,"premium_centavos": number | null,"report_kind": string,"source_row_number": number,"upload_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"cancelled_on"?: string | null,"carrier": string,"cause_code"?: string | null,"cause_text"?: string | null,"client_name": string,"client_name_key": string,"currency"?: string,"extra"?: NonNullable<Json>,"id"?: string,"observed_at"?: string,"payment_frequency"?: string | null,"policy_number": string,"premium_centavos"?: number | null,"report_kind"?: string,"source_row_number": number,"upload_id": string
                  }
                  Update: {
                    "agent_id"?: string,"cancelled_on"?: string | null,"carrier"?: string,"cause_code"?: string | null,"cause_text"?: string | null,"client_name"?: string,"client_name_key"?: string,"currency"?: string,"extra"?: NonNullable<Json>,"id"?: string,"observed_at"?: string,"payment_frequency"?: string | null,"policy_number"?: string,"premium_centavos"?: number | null,"report_kind"?: string,"source_row_number"?: number,"upload_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrier_policy_observations_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrier_policy_observations_agent_id_upload_id_fkey"
      columns: ["agent_id","upload_id"]
isOneToOne: false
      referencedRelation: "carrier_uploads"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"carrier_receipt_observations": {
                  Row: {
                    "agent_id": string,"amount_centavos": number,"cancelled_on": string | null,"carrier": string,"carrier_status": string | null,"channel": string,"client_name": string,"client_name_key": string,"currency": string,"external_folio": string,"extra": NonNullable<Json>,"id": string,"is_additional_contribution": boolean,"line": string | null,"observed_at": string,"paid_on": string | null,"period_end": string | null,"period_start": string | null,"policy_number": string,"raw_carrier_status": string | null,"receipt_type": string | null,"report_kind": string,"source_row_number": number,"upload_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"amount_centavos": number,"cancelled_on"?: string | null,"carrier": string,"carrier_status"?: string | null,"channel": string,"client_name": string,"client_name_key": string,"currency"?: string,"external_folio": string,"extra"?: NonNullable<Json>,"id"?: string,"is_additional_contribution"?: boolean,"line"?: string | null,"observed_at"?: string,"paid_on"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"policy_number": string,"raw_carrier_status"?: string | null,"receipt_type"?: string | null,"report_kind": string,"source_row_number": number,"upload_id": string
                  }
                  Update: {
                    "agent_id"?: string,"amount_centavos"?: number,"cancelled_on"?: string | null,"carrier"?: string,"carrier_status"?: string | null,"channel"?: string,"client_name"?: string,"client_name_key"?: string,"currency"?: string,"external_folio"?: string,"extra"?: NonNullable<Json>,"id"?: string,"is_additional_contribution"?: boolean,"line"?: string | null,"observed_at"?: string,"paid_on"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"policy_number"?: string,"raw_carrier_status"?: string | null,"receipt_type"?: string | null,"report_kind"?: string,"source_row_number"?: number,"upload_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrier_receipt_observations_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrier_receipt_observations_agent_id_upload_id_fkey"
      columns: ["agent_id","upload_id"]
isOneToOne: false
      referencedRelation: "carrier_uploads"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"carrier_renewal_observations": {
                  Row: {
                    "agent_id": string,"carrier": string,"channel": string,"client_name": string,"client_name_key": string,"end_on": string,"extra": NonNullable<Json>,"id": string,"line": string,"low_mileage_badge": string | null,"new_premium_centavos": number | null,"observed_at": string,"payment_frequency": string | null,"policy_number": string,"policy_version": string | null,"previous_premium_centavos": number | null,"raw_carrier_status": string | null,"rejection_reason": string | null,"renewal_status": string,"renewed_policy_number": string | null,"source_row_number": number,"start_on": string | null,"upload_id": string,"vehicle_description": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"carrier": string,"channel": string,"client_name": string,"client_name_key": string,"end_on": string,"extra"?: NonNullable<Json>,"id"?: string,"line"?: string,"low_mileage_badge"?: string | null,"new_premium_centavos"?: number | null,"observed_at"?: string,"payment_frequency"?: string | null,"policy_number": string,"policy_version"?: string | null,"previous_premium_centavos"?: number | null,"raw_carrier_status"?: string | null,"rejection_reason"?: string | null,"renewal_status": string,"renewed_policy_number"?: string | null,"source_row_number": number,"start_on"?: string | null,"upload_id": string,"vehicle_description"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"carrier"?: string,"channel"?: string,"client_name"?: string,"client_name_key"?: string,"end_on"?: string,"extra"?: NonNullable<Json>,"id"?: string,"line"?: string,"low_mileage_badge"?: string | null,"new_premium_centavos"?: number | null,"observed_at"?: string,"payment_frequency"?: string | null,"policy_number"?: string,"policy_version"?: string | null,"previous_premium_centavos"?: number | null,"raw_carrier_status"?: string | null,"rejection_reason"?: string | null,"renewal_status"?: string,"renewed_policy_number"?: string | null,"source_row_number"?: number,"start_on"?: string | null,"upload_id"?: string,"vehicle_description"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrier_renewal_observations_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "carrier_renewal_observations_agent_id_upload_id_fkey"
      columns: ["agent_id","upload_id"]
isOneToOne: false
      referencedRelation: "carrier_uploads"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"carrier_uploads": {
                  Row: {
                    "agent_id": string,"carrier": string,"counts": NonNullable<Json>,"detection_mode": string,"file_name": string | null,"file_sha256": string,"guardrails": (string)[],"header_signature": string,"id": string,"report_kind": string,"rolled_back_at": string | null,"row_errors": NonNullable<Json>,"source_as_of": string | null,"source_report": string | null,"uploaded_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"carrier": string,"counts"?: NonNullable<Json>,"detection_mode": string,"file_name"?: string | null,"file_sha256": string,"guardrails"?: (string)[],"header_signature": string,"id"?: string,"report_kind": string,"rolled_back_at"?: string | null,"row_errors"?: NonNullable<Json>,"source_as_of"?: string | null,"source_report"?: string | null,"uploaded_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"carrier"?: string,"counts"?: NonNullable<Json>,"detection_mode"?: string,"file_name"?: string | null,"file_sha256"?: string,"guardrails"?: (string)[],"header_signature"?: string,"id"?: string,"report_kind"?: string,"rolled_back_at"?: string | null,"row_errors"?: NonNullable<Json>,"source_as_of"?: string | null,"source_report"?: string | null,"uploaded_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carrier_uploads_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"client_followups": {
                  Row: {
                    "agent_id": string,"contact_id": string,"contacted_at": string,"id": string,"item_key": string,"note": string | null,"policy_id": string | null,"reason": string,"resolved_at": string | null,"snooze_until": string | null,"status": string,"undone_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"contact_id": string,"contacted_at"?: string,"id"?: string,"item_key": string,"note"?: string | null,"policy_id"?: string | null,"reason": string,"resolved_at"?: string | null,"snooze_until"?: string | null,"status"?: string,"undone_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"contact_id"?: string,"contacted_at"?: string,"id"?: string,"item_key"?: string,"note"?: string | null,"policy_id"?: string | null,"reason"?: string,"resolved_at"?: string | null,"snooze_until"?: string | null,"status"?: string,"undone_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_followups_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    },{
      foreignKeyName: "client_followups_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_followups_agent_id_policy_id_fkey"
      columns: ["agent_id","policy_id"]
isOneToOne: false
      referencedRelation: "policies"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"client_documents": {
                  Row: {
                    "agent_id": string,"contact_id": string,"created_at": string,"created_by": string | null,"file_name": string,"id": string,"kind": string,"mime_type": string,"policy_id": string | null,"size_bytes": number,"storage_path": string,"vehicle_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"file_name": string,"id"?: string,"kind": string,"mime_type": string,"policy_id"?: string | null,"size_bytes": number,"storage_path": string,"vehicle_id"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"file_name"?: string,"id"?: string,"kind"?: string,"mime_type"?: string,"policy_id"?: string | null,"size_bytes"?: number,"storage_path"?: string,"vehicle_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_documents_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_documents_contact_id_fkey"
      columns: ["contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_documents_policy_id_fkey"
      columns: ["policy_id"]
isOneToOne: false
      referencedRelation: "policies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_documents_vehicle_id_fkey"
      columns: ["vehicle_id"]
isOneToOne: false
      referencedRelation: "vehicles"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "address_type": string | null,"age": number | null,"agent_id": string,"birth_country": string | null,"birth_date": string | null,"business": string | null,"business_name": string | null,"client_type": Database["public"]['Enums']["client_type"],"colony": string | null,"completeness": number,"country": string | null,"created_at": string,"curp": string | null,"data": NonNullable<Json>,"direct_contact": boolean,"drives": boolean | null,"email": string | null,"ext_number": string | null,"extra": NonNullable<Json>,"first_names": string | null,"fiscal_address": Json | null,"fiscal_address_same": boolean | null,"fiscal_name": string | null,"fiscal_regime": string | null,"gender": string | null,"group_main_id": string | null,"id": string,"incorporation_date": string | null,"insurers": (string)[],"int_number": string | null,"last_name_1": string | null,"last_name_2": string | null,"lines": (string)[],"mercantile_folio": string | null,"municipality": string | null,"name": string,"nationality": string | null,"notes": string | null,"occupation": string | null,"other_insurance": boolean | null,"other_insurer": string | null,"pep": boolean | null,"pep_agency": string | null,"pep_role": string | null,"person_type": string | null,"phone": string | null,"phone_type": string | null,"postal_code": string | null,"relationship": string | null,"rfc": string | null,"search_text": string | null,"state": string | null,"street": string | null,"updated_at": string,"conditions": boolean | null,"conditions_status": string | null,"economic_dependent": boolean | null,"income_range": string | null,"marital_status": string | null,"medical_service": string | null,"medical_service_other": string | null,"retirement": string | null,"retirement_other": string | null,"wa_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_type"?: string | null,"age"?: number | null,"agent_id": string,"birth_country"?: string | null,"birth_date"?: string | null,"business"?: string | null,"business_name"?: string | null,"client_type"?: Database["public"]['Enums']["client_type"],"colony"?: string | null,"completeness"?: never,"country"?: string | null,"created_at"?: string,"curp"?: string | null,"data"?: NonNullable<Json>,"direct_contact"?: boolean,"drives"?: boolean | null,"email"?: string | null,"ext_number"?: string | null,"extra"?: NonNullable<Json>,"first_names"?: string | null,"fiscal_address"?: Json | null,"fiscal_address_same"?: boolean | null,"fiscal_name"?: string | null,"fiscal_regime"?: string | null,"gender"?: string | null,"group_main_id"?: string | null,"id"?: string,"incorporation_date"?: string | null,"insurers"?: (string)[],"int_number"?: string | null,"last_name_1"?: string | null,"last_name_2"?: string | null,"lines"?: (string)[],"mercantile_folio"?: string | null,"municipality"?: string | null,"name"?: string,"nationality"?: string | null,"notes"?: string | null,"occupation"?: string | null,"other_insurance"?: boolean | null,"other_insurer"?: string | null,"pep"?: boolean | null,"pep_agency"?: string | null,"pep_role"?: string | null,"person_type"?: string | null,"phone"?: string | null,"phone_type"?: string | null,"postal_code"?: string | null,"relationship"?: string | null,"rfc"?: string | null,"search_text"?: never,"state"?: string | null,"street"?: string | null,"updated_at"?: string,"conditions"?: boolean | null,"conditions_status"?: string | null,"economic_dependent"?: boolean | null,"income_range"?: string | null,"marital_status"?: string | null,"medical_service"?: string | null,"medical_service_other"?: string | null,"retirement"?: string | null,"retirement_other"?: string | null,"wa_id"?: string | null
                  }
                  Update: {
                    "address_type"?: string | null,"age"?: number | null,"agent_id"?: string,"birth_country"?: string | null,"birth_date"?: string | null,"business"?: string | null,"business_name"?: string | null,"client_type"?: Database["public"]['Enums']["client_type"],"colony"?: string | null,"completeness"?: never,"country"?: string | null,"created_at"?: string,"curp"?: string | null,"data"?: NonNullable<Json>,"direct_contact"?: boolean,"drives"?: boolean | null,"email"?: string | null,"ext_number"?: string | null,"extra"?: NonNullable<Json>,"first_names"?: string | null,"fiscal_address"?: Json | null,"fiscal_address_same"?: boolean | null,"fiscal_name"?: string | null,"fiscal_regime"?: string | null,"gender"?: string | null,"group_main_id"?: string | null,"id"?: string,"incorporation_date"?: string | null,"insurers"?: (string)[],"int_number"?: string | null,"last_name_1"?: string | null,"last_name_2"?: string | null,"lines"?: (string)[],"mercantile_folio"?: string | null,"municipality"?: string | null,"name"?: string,"nationality"?: string | null,"notes"?: string | null,"occupation"?: string | null,"other_insurance"?: boolean | null,"other_insurer"?: string | null,"pep"?: boolean | null,"pep_agency"?: string | null,"pep_role"?: string | null,"person_type"?: string | null,"phone"?: string | null,"phone_type"?: string | null,"postal_code"?: string | null,"relationship"?: string | null,"rfc"?: string | null,"search_text"?: never,"state"?: string | null,"street"?: string | null,"updated_at"?: string,"conditions"?: boolean | null,"conditions_status"?: string | null,"economic_dependent"?: boolean | null,"income_range"?: string | null,"marital_status"?: string | null,"medical_service"?: string | null,"medical_service_other"?: string | null,"retirement"?: string | null,"retirement_other"?: string | null,"wa_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contacts_group_main_fkey"
      columns: ["agent_id","group_main_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"field_changes": {
                  Row: {
                    "agent_id": string,"changed_at": string,"changed_by": string | null,"entity": string,"entity_id": string,"field": string,"id": number,"new_value": Json | null,"old_value": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"changed_at"?: string,"changed_by"?: string | null,"entity": string,"entity_id": string,"field": string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null
                  }
                  Update: {
                    "agent_id"?: string,"changed_at"?: string,"changed_by"?: string | null,"entity"?: string,"entity_id"?: string,"field"?: string,"id"?: never,"new_value"?: Json | null,"old_value"?: Json | null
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
                },"gnp_observation_uploads": {
                  Row: {
                    "agent_id": string,"detection_mode": string,"diagnostics": NonNullable<Json>,"file_name": string | null,"file_sha256": string,"header_signature": string,"id": string,"ingested_at": string,"ingested_by": string,"report_kind": string,"result_counts": NonNullable<Json>,"source_as_of": string | null,"withdrawn_at": string | null,"withdrawn_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"detection_mode": string,"diagnostics": NonNullable<Json>,"file_name"?: string | null,"file_sha256": string,"header_signature": string,"id"?: string,"ingested_at"?: string,"ingested_by": string,"report_kind": string,"result_counts"?: NonNullable<Json>,"source_as_of"?: string | null,"withdrawn_at"?: string | null,"withdrawn_by"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"detection_mode"?: string,"diagnostics"?: NonNullable<Json>,"file_name"?: string | null,"file_sha256"?: string,"header_signature"?: string,"id"?: string,"ingested_at"?: string,"ingested_by"?: string,"report_kind"?: string,"result_counts"?: NonNullable<Json>,"source_as_of"?: string | null,"withdrawn_at"?: string | null,"withdrawn_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gnp_observation_uploads_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"gnp_observations": {
                  Row: {
                    "agent_id": string,"evidence": NonNullable<Json>,"external_folio": string | null,"policy_number": string,"review_status": string,"source_row_number": number,"upload_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"evidence": NonNullable<Json>,"external_folio"?: string | null,"policy_number": string,"review_status": string,"source_row_number": number,"upload_id": string
                  }
                  Update: {
                    "agent_id"?: string,"evidence"?: NonNullable<Json>,"external_folio"?: string | null,"policy_number"?: string,"review_status"?: string,"source_row_number"?: number,"upload_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gnp_observations_agent_id_upload_id_fkey"
      columns: ["agent_id","upload_id"]
isOneToOne: false
      referencedRelation: "gnp_observation_uploads"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"import_batches": {
                  Row: {
                    "agent_id": string,"batch": string,"counts": NonNullable<Json>,"created_at": string,"kind": string,"previous": NonNullable<Json>,"removed_contacts": NonNullable<Json>,"source_batch": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"batch": string,"counts"?: NonNullable<Json>,"created_at"?: string,"kind": string,"previous"?: NonNullable<Json>,"removed_contacts"?: NonNullable<Json>,"source_batch"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"batch"?: string,"counts"?: NonNullable<Json>,"created_at"?: string,"kind"?: string,"previous"?: NonNullable<Json>,"removed_contacts"?: NonNullable<Json>,"source_batch"?: string | null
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
                    {
      foreignKeyName: "not_family_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    },{
      foreignKeyName: "not_family_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "not_family_agent_id_other_id_fkey"
      columns: ["agent_id","other_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"portfolio_invites": {
                  Row: {
                    "agent_id": string,"created_at": string,"email": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"created_at"?: string,"email": string,"name": string
                  }
                  Update: {
                    "agent_id"?: string,"created_at"?: string,"email"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_invites_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },"portfolio_members": {
                  Row: {
                    "agent_id": string,"created_at": string,"email": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"created_at"?: string,"email": string,"name": string,"user_id": string
                  }
                  Update: {
                    "agent_id"?: string,"created_at"?: string,"email"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "portfolio_members_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    }
                  ]
                },
"policies": {
                  Row: {
                    "agent_id": string,"agent_info": NonNullable<Json>,"beneficiary_clause": string | null,"business_name": string | null,"cancel_cause": string | null,"cancel_date": string | null,"cancel_ot": string | null,"cancelled": boolean,"commission": number | null,"commission_paid": string | null,"coverages": NonNullable<Json>,"created_at": string,"discounts": (string)[],"end_on": string | null,"extra": NonNullable<Json>,"id": string,"indemnity_type": string | null,"installment_surcharge": number | null,"insurer": string,"issued_on": string | null,"line": string | null,"net_premium": number | null,"new_or_renewal": string | null,"observations": string | null,"package": string | null,"payment_channel": string | null,"payment_date": string | null,"payment_frequency": string | null,"payment_status": string | null,"payments_count": number | null,"policy_fee": number | null,"policy_number": string | null,"previous_policy_number": string | null,"product": string | null,"receipts": NonNullable<Json>,"renewal_policy_number": string | null,"review_notes": (string)[],"source": Json | null,"special_authorization": boolean | null,"start_on": string | null,"tax": number | null,"total_premium": number | null,"updated_at": string,"vehicle_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"agent_info"?: NonNullable<Json>,"beneficiary_clause"?: string | null,"business_name"?: string | null,"cancel_cause"?: string | null,"cancel_date"?: string | null,"cancel_ot"?: string | null,"cancelled"?: boolean,"commission"?: number | null,"commission_paid"?: string | null,"coverages"?: NonNullable<Json>,"created_at"?: string,"discounts"?: (string)[],"end_on"?: string | null,"extra"?: NonNullable<Json>,"id"?: string,"indemnity_type"?: string | null,"installment_surcharge"?: number | null,"insurer": string,"issued_on"?: string | null,"line"?: string | null,"net_premium"?: number | null,"new_or_renewal"?: string | null,"observations"?: string | null,"package"?: string | null,"payment_channel"?: string | null,"payment_date"?: string | null,"payment_frequency"?: string | null,"payment_status"?: string | null,"payments_count"?: number | null,"policy_fee"?: number | null,"policy_number"?: string | null,"previous_policy_number"?: string | null,"product"?: string | null,"receipts"?: NonNullable<Json>,"renewal_policy_number"?: string | null,"review_notes"?: (string)[],"source"?: Json | null,"special_authorization"?: boolean | null,"start_on"?: string | null,"tax"?: number | null,"total_premium"?: number | null,"updated_at"?: string,"vehicle_id"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"agent_info"?: NonNullable<Json>,"beneficiary_clause"?: string | null,"business_name"?: string | null,"cancel_cause"?: string | null,"cancel_date"?: string | null,"cancel_ot"?: string | null,"cancelled"?: boolean,"commission"?: number | null,"commission_paid"?: string | null,"coverages"?: NonNullable<Json>,"created_at"?: string,"discounts"?: (string)[],"end_on"?: string | null,"extra"?: NonNullable<Json>,"id"?: string,"indemnity_type"?: string | null,"installment_surcharge"?: number | null,"insurer"?: string,"issued_on"?: string | null,"line"?: string | null,"net_premium"?: number | null,"new_or_renewal"?: string | null,"observations"?: string | null,"package"?: string | null,"payment_channel"?: string | null,"payment_date"?: string | null,"payment_frequency"?: string | null,"payment_status"?: string | null,"payments_count"?: number | null,"policy_fee"?: number | null,"policy_number"?: string | null,"previous_policy_number"?: string | null,"product"?: string | null,"receipts"?: NonNullable<Json>,"renewal_policy_number"?: string | null,"review_notes"?: (string)[],"source"?: Json | null,"special_authorization"?: boolean | null,"start_on"?: string | null,"tax"?: number | null,"total_premium"?: number | null,"updated_at"?: string,"vehicle_id"?: string | null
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
                },"policy_case_links": {
                  Row: {
                    "agent_id": string,"confirmation_id": string,"conversation_id": string,"legacy_contact_id": string,"linked_at": string,"linked_by": string,"policy_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"confirmation_id": string,"conversation_id": string,"legacy_contact_id": string,"linked_at"?: string,"linked_by": string,"policy_id": string
                  }
                  Update: {
                    "agent_id"?: string,"confirmation_id"?: string,"conversation_id"?: string,"legacy_contact_id"?: string,"linked_at"?: string,"linked_by"?: string,"policy_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policy_case_links_confirmation_id_fkey"
      columns: ["confirmation_id"]
isOneToOne: false
      referencedRelation: "policy_term_confirmations"
      referencedColumns: ["id"]
    }
                  ]
                },"policy_people": {
                  Row: {
                    "agent_id": string,"contact_id": string,"policy_id": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"contact_id": string,"policy_id": string,"role": string
                  }
                  Update: {
                    "agent_id"?: string,"contact_id"?: string,"policy_id"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "policy_people_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    },{
      foreignKeyName: "policy_people_agent_id_policy_id_fkey"
      columns: ["agent_id","policy_id"]
isOneToOne: false
      referencedRelation: "policies"
      referencedColumns: ["agent_id","id"]
    }
                  ]
                },"policy_term_confirmations": {
                  Row: {
                    "agent_id": string,"confirmed_at": string,"confirmed_by": string,"end_on": string,"evidence_ref": string,"id": string,"insurer": string,"invalidated_at": string | null,"issued_on": string,"policy_id": string,"policy_number": string,"start_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"confirmed_at"?: string,"confirmed_by": string,"end_on": string,"evidence_ref": string,"id"?: string,"insurer": string,"invalidated_at"?: string | null,"issued_on": string,"policy_id": string,"policy_number": string,"start_on": string
                  }
                  Update: {
                    "agent_id"?: string,"confirmed_at"?: string,"confirmed_by"?: string,"end_on"?: string,"evidence_ref"?: string,"id"?: string,"insurer"?: string,"invalidated_at"?: string | null,"issued_on"?: string,"policy_id"?: string,"policy_number"?: string,"start_on"?: string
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
                },"vehicles": {
                  Row: {
                    "agent_id": string,"brand": string | null,"circulation_state": string | null,"contact_id": string | null,"created_at": string,"description": string | null,"engine_number": string | null,"extra": NonNullable<Json>,"gnp_catalog_key": string | null,"id": string,"insured": boolean,"model_year": number | null,"origin": string,"plates": string | null,"source": Json | null,"sub_brand": string | null,"updated_at": string,"use": string | null,"vehicle_type": string | null,"verification_due_on": string | null,"version": string | null,"vin": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"brand"?: string | null,"circulation_state"?: string | null,"contact_id"?: string | null,"created_at"?: string,"description"?: string | null,"engine_number"?: string | null,"extra"?: NonNullable<Json>,"gnp_catalog_key"?: string | null,"id"?: string,"insured"?: boolean,"model_year"?: number | null,"origin"?: string,"plates"?: string | null,"source"?: Json | null,"sub_brand"?: string | null,"updated_at"?: string,"use"?: string | null,"vehicle_type"?: string | null,"verification_due_on"?: string | null,"version"?: string | null,"vin"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"brand"?: string | null,"circulation_state"?: string | null,"contact_id"?: string | null,"created_at"?: string,"description"?: string | null,"engine_number"?: string | null,"extra"?: NonNullable<Json>,"gnp_catalog_key"?: string | null,"id"?: string,"insured"?: boolean,"model_year"?: number | null,"origin"?: string,"plates"?: string | null,"source"?: Json | null,"sub_brand"?: string | null,"updated_at"?: string,"use"?: string | null,"vehicle_type"?: string | null,"verification_due_on"?: string | null,"version"?: string | null,"vin"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "vehicles_agent_id_contact_id_fkey"
      columns: ["agent_id","contact_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["agent_id","id"]
    },{
      foreignKeyName: "vehicles_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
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
            "admin_portal_read":
{ Args: { "p_action": string,"p_conversation": string,"p_offset": number,"p_tenant": string,"p_view": string }; Returns: Json
                           },
"agent_insurers":
{ Args: { "p_agent": string }; Returns: string[]
                           },
"agent_portfolio_matches":
{ Args: { "p_agent": string,"p_pattern": string }; Returns: string[]
                           },
"apply_carrier_upload":
{ Args: { "p_actor": string,"p_agent": string,"p_payload": Json }; Returns: Json
                           },
"apply_carrier_upload_batch":
{ Args: { "p_actor": string,"p_agent": string,"p_files": Json }; Returns: Json
                           },
"carrier_report_date_issue":
{ Args: { "p_agent": string,"p_carrier": string,"p_kind": string,"p_report": string,"p_sha": string,"p_cutoff": string | null }; Returns: string | null
                           },
"claim_discarded_client_uploads":
{ Args: { "p_agent": string,"p_paths": string[] }; Returns: string[]
                           },
"claim_gender_suggestion":
{ Args: { "p_agent": string }; Returns: boolean
                           },
"confirm_policy_term":
{ Args: { "p_actor": string,"p_agent": string,"p_evidence_ref": string,"p_expected_updated_at": string,"p_policy": string }; Returns: string
                           },
"confirm_policy_term_for_case":
{ Args: { "p_actor": string,"p_agent": string,"p_conversation": string,"p_evidence_ref": string,"p_expected_updated_at": string,"p_policy": string }; Returns: string
                           },
"edit_portfolio_field":
{ Args: { "p_actor": string,"p_agent": string,"p_entity": string,"p_expected": string,"p_field": string,"p_id": string,"p_value": Json }; Returns: string
                           },
"import_portfolio":
{ Args: { "p_agent": string,"p_dry_run"?: boolean,"p_payload": Json }; Returns: Json
                           },
"name_parts":
{ Args: { "p_name": string }; Returns: Record<string, unknown>
                           },
"merge_vehicles":
{ Args: { "p_actor": string,"p_agent": string,"p_drop_id": string,"p_keep_id": string,"p_overrides"?: Json }; Returns: Json
                           },
"portfolio_add":
{ Args: { "p_actor": string,"p_agent": string,"p_contact": string,"p_fields": Json,"p_kind": string,"p_vehicle": string }; Returns: string
                           },
"portfolio_create_client":
{ Args: { "p_actor": string,"p_agent": string,"p_input": Json }; Returns: string
                           },
"portfolio_editable":
{ Args: { "p_entity": string }; Returns: (string)[]
                           },
"refresh_client_stage":
{ Args: { "p_agent": string,"p_contact": string }; Returns: undefined
                           },
"refresh_contact_insurers":
{ Args: { "p_contact": string }; Returns: undefined
                           },
"rollback_carrier_upload":
{ Args: { "p_actor": string,"p_agent": string,"p_upload_id": string }; Returns: Json
                           },
"rollback_portfolio":
{ Args: { "p_agent": string,"p_batch": string }; Returns: Json
                           },
"insurer_key":
{ Args: { "name": string }; Returns: string
                           },
"policy_number_key":
{ Args: { "number": string }; Returns: string
                           },
"search_norm":
{ Args: { "t": string }; Returns: string
                           },
"set_client_followup_status":
{ Args: { "p_actor": string,"p_agent": string,"p_contact_id": string,"p_item_key": string,"p_note"?: string,"p_policy_id": string,"p_reason": string,"p_status": string }; Returns: Json
                           },
"set_contact_phone":
{ Args: { "p_actor": string,"p_agent": string,"p_contact_id": string,"p_phone": string }; Returns: Json
                           },
"set_group":
{ Args: { "p_actor": string,"p_agent": string,"p_contact": string,"p_main": string,"p_op": string }; Returns: undefined
                           },
"stage_gnp_carrier_upload_batch":
{ Args: { "p_actor": string,"p_agent": string,"p_files": Json }; Returns: Json
                           },
"toggle_client_followup":
{ Args: { "p_actor": string,"p_agent": string,"p_contact_id": string,"p_done": boolean,"p_item_key": string,"p_note"?: string,"p_policy_id": string,"p_reason": string,"p_snooze_until": string }; Returns: Json
                           },
"withdraw_gnp_carrier_upload":
{ Args: { "p_actor": string,"p_agent": string,"p_upload_id": string }; Returns: Json
                           },
"withdraw_gnp_carrier_upload_batch":
{ Args: { "p_actor": string,"p_agent": string,"p_upload_ids": (string)[] }; Returns: Json
                           }
          }
          Enums: {
            "client_type": "prospecto"|"cliente"|"antiguo_cliente","connection_status": "pending"|"connected"|"disconnected"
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
            "client_type": ["prospecto", "cliente", "antiguo_cliente"],"connection_status": ["pending", "connected", "disconnected"]
          }
        }
} as const

/** `apply_carrier_upload` result (one file). The generated RPC type stays `Json`; cast to this. */
export interface ApplyCarrierUploadResult {
  upload_id: string
  already_imported: boolean
  counts?: { observations: number; new_contacts: number; new_policies: number; updated_policies: number }
}

/** `rollback_carrier_upload` result. */
export interface RollbackCarrierUploadResult {
  rolled_back: boolean
  upload_id: string
  deleted_policies: number
  deleted_contacts: number
}
