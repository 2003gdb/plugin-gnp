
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
                    "agent_id": string,"bot_paused": boolean,"bot_version": number,"client_type": Database["public"]['Enums']["client_type"],"coverage": string | null,"created_at": string,"data": NonNullable<Json>,"id": string,"last_contact_at": string | null,"last_message_at": string | null,"lines": (string)[],"name": string,"next_contact_on": string | null,"plates": string | null,"policy_number": string | null,"policy_start_on": string | null,"rfc": string | null,"search_text": string | null,"stage": Database["public"]['Enums']["contact_stage"],"updated_at": string,"vin": string | null,"wa_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"bot_paused"?: boolean,"bot_version"?: number,"client_type"?: Database["public"]['Enums']["client_type"],"coverage"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"last_contact_at"?: string | null,"last_message_at"?: string | null,"lines"?: (string)[],"name"?: string,"next_contact_on"?: string | null,"plates"?: string | null,"policy_number"?: string | null,"policy_start_on"?: string | null,"rfc"?: string | null,"search_text"?: never,"stage"?: Database["public"]['Enums']["contact_stage"],"updated_at"?: string,"vin"?: string | null,"wa_id"?: string | null
                  }
                  Update: {
                    "agent_id"?: string,"bot_paused"?: boolean,"bot_version"?: number,"client_type"?: Database["public"]['Enums']["client_type"],"coverage"?: string | null,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"last_contact_at"?: string | null,"last_message_at"?: string | null,"lines"?: (string)[],"name"?: string,"next_contact_on"?: string | null,"plates"?: string | null,"policy_number"?: string | null,"policy_start_on"?: string | null,"rfc"?: string | null,"search_text"?: never,"stage"?: Database["public"]['Enums']["contact_stage"],"updated_at"?: string,"vin"?: string | null,"wa_id"?: string | null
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
            "search_norm":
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
