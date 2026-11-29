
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
            "appointments": {
                  Row: {
                    "blocked_until": string,"business_id": string,"cancel_reason": string | null,"conversation_id": string | null,"created_at": string,"customer_id": string,"ends_at": string,"google_event_id": string | null,"id": string,"service_id": string,"source": string,"staff_id": string,"starts_at": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_until": string,"business_id": string,"cancel_reason"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"customer_id": string,"ends_at": string,"google_event_id"?: string | null,"id"?: string,"service_id": string,"source"?: string,"staff_id": string,"starts_at": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "blocked_until"?: string,"business_id"?: string,"cancel_reason"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"customer_id"?: string,"ends_at"?: string,"google_event_id"?: string | null,"id"?: string,"service_id"?: string,"source"?: string,"staff_id"?: string,"starts_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "appointments_customer_id_business_id_fkey"
      columns: ["customer_id","business_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "appointments_service_id_business_id_fkey"
      columns: ["service_id","business_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "appointments_staff_id_business_id_fkey"
      columns: ["staff_id","business_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"business_closures": {
                  Row: {
                    "business_id": string,"date": string,"id": string,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"date": string,"id"?: string,"reason"?: string | null
                  }
                  Update: {
                    "business_id"?: string,"date"?: string,"id"?: string,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_closures_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"business_hours": {
                  Row: {
                    "business_id": string,"closed": boolean,"closes": string | null,"id": string,"opens": string | null,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"closed"?: boolean,"closes"?: string | null,"id"?: string,"opens"?: string | null,"weekday": number
                  }
                  Update: {
                    "business_id"?: string,"closed"?: boolean,"closes"?: string | null,"id"?: string,"opens"?: string | null,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "business_hours_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"businesses": {
                  Row: {
                    "address": string | null,"audio_retention_days": number,"booking_horizon_days": number,"created_at": string,"elevenlabs_agent_id": string | null,"greeting": string | null,"id": string,"language": string,"maps_url": string | null,"min_notice_min": number,"monthly_minutes_limit": number,"name": string,"onboarding_step": number,"phone_e164": string | null,"plan": string,"policies": string | null,"recording_notice": boolean,"timezone": string,"tone": string,"transfer_phone_e164": string | null,"updated_at": string,"vertical": string,"voice_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"audio_retention_days"?: number,"booking_horizon_days"?: number,"created_at"?: string,"elevenlabs_agent_id"?: string | null,"greeting"?: string | null,"id"?: string,"language"?: string,"maps_url"?: string | null,"min_notice_min"?: number,"monthly_minutes_limit"?: number,"name": string,"onboarding_step"?: number,"phone_e164"?: string | null,"plan"?: string,"policies"?: string | null,"recording_notice"?: boolean,"timezone"?: string,"tone"?: string,"transfer_phone_e164"?: string | null,"updated_at"?: string,"vertical"?: string,"voice_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"audio_retention_days"?: number,"booking_horizon_days"?: number,"created_at"?: string,"elevenlabs_agent_id"?: string | null,"greeting"?: string | null,"id"?: string,"language"?: string,"maps_url"?: string | null,"min_notice_min"?: number,"monthly_minutes_limit"?: number,"name"?: string,"onboarding_step"?: number,"phone_e164"?: string | null,"plan"?: string,"policies"?: string | null,"recording_notice"?: boolean,"timezone"?: string,"tone"?: string,"transfer_phone_e164"?: string | null,"updated_at"?: string,"vertical"?: string,"voice_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"calls": {
                  Row: {
                    "agent_id": string | null,"appointment_id": string | null,"audio_url": string | null,"business_id": string,"call_successful": string | null,"called_e164": string | null,"caller_e164": string | null,"complaint": boolean | null,"conversation_id": string,"cost_credits": number | null,"cost_usd": number | null,"created_at": string,"customer_id": string | null,"data_collection": Json | null,"duration_s": number | null,"evaluation": Json | null,"event_timestamp": number | null,"id": string,"language": string | null,"outcome": string | null,"sentiment": string | null,"started_at": string | null,"summary": string | null,"termination_reason": string | null,"transcript": Json | null,"wants_human": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id"?: string | null,"appointment_id"?: string | null,"audio_url"?: string | null,"business_id": string,"call_successful"?: string | null,"called_e164"?: string | null,"caller_e164"?: string | null,"complaint"?: boolean | null,"conversation_id": string,"cost_credits"?: number | null,"cost_usd"?: number | null,"created_at"?: string,"customer_id"?: string | null,"data_collection"?: Json | null,"duration_s"?: number | null,"evaluation"?: Json | null,"event_timestamp"?: number | null,"id"?: string,"language"?: string | null,"outcome"?: string | null,"sentiment"?: string | null,"started_at"?: string | null,"summary"?: string | null,"termination_reason"?: string | null,"transcript"?: Json | null,"wants_human"?: boolean | null
                  }
                  Update: {
                    "agent_id"?: string | null,"appointment_id"?: string | null,"audio_url"?: string | null,"business_id"?: string,"call_successful"?: string | null,"called_e164"?: string | null,"caller_e164"?: string | null,"complaint"?: boolean | null,"conversation_id"?: string,"cost_credits"?: number | null,"cost_usd"?: number | null,"created_at"?: string,"customer_id"?: string | null,"data_collection"?: Json | null,"duration_s"?: number | null,"evaluation"?: Json | null,"event_timestamp"?: number | null,"id"?: string,"language"?: string | null,"outcome"?: string | null,"sentiment"?: string | null,"started_at"?: string | null,"summary"?: string | null,"termination_reason"?: string | null,"transcript"?: Json | null,"wants_human"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "calls_appointment_id_business_id_fkey"
      columns: ["appointment_id","business_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "calls_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calls_customer_fk"
      columns: ["customer_id","business_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "business_id": string,"created_at": string,"id": string,"last_visit_at": string | null,"name": string | null,"notes": string | null,"phone_e164": string,"visits": number
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"id"?: string,"last_visit_at"?: string | null,"name"?: string | null,"notes"?: string | null,"phone_e164": string,"visits"?: number
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"id"?: string,"last_visit_at"?: string | null,"name"?: string | null,"notes"?: string | null,"phone_e164"?: string,"visits"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"faq": {
                  Row: {
                    "answer": string,"business_id": string,"created_at": string,"id": string,"question": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"business_id": string,"created_at"?: string,"id"?: string,"question": string
                  }
                  Update: {
                    "answer"?: string,"business_id"?: string,"created_at"?: string,"id"?: string,"question"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "faq_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"google_connections": {
                  Row: {
                    "business_id": string,"created_at": string,"google_email": string | null,"refresh_token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"google_email"?: string | null,"refresh_token": string,"updated_at"?: string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"google_email"?: string | null,"refresh_token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "google_connections_business_id_fkey"
      columns: ["business_id"]
isOneToOne: true
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"messages_taken": {
                  Row: {
                    "body": string,"business_id": string,"call_id": string | null,"caller_e164": string | null,"caller_name": string | null,"conversation_id": string | null,"created_at": string,"handled": boolean,"handled_at": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"business_id": string,"call_id"?: string | null,"caller_e164"?: string | null,"caller_name"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"handled"?: boolean,"handled_at"?: string | null,"id"?: string
                  }
                  Update: {
                    "body"?: string,"business_id"?: string,"call_id"?: string | null,"caller_e164"?: string | null,"caller_name"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"handled"?: boolean,"handled_at"?: string | null,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_taken_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_taken_call_id_business_id_fkey"
      columns: ["call_id","business_id"]
isOneToOne: false
      referencedRelation: "calls"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "appointment_id": string | null,"business_id": string,"channel": string,"created_at": string,"error": string | null,"id": string,"kind": string,"provider_sid": string | null,"sent_at": string | null,"status": string,"to_e164": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"business_id": string,"channel": string,"created_at"?: string,"error"?: string | null,"id"?: string,"kind": string,"provider_sid"?: string | null,"sent_at"?: string | null,"status"?: string,"to_e164"?: string | null
                  }
                  Update: {
                    "appointment_id"?: string | null,"business_id"?: string,"channel"?: string,"created_at"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"provider_sid"?: string | null,"sent_at"?: string | null,"status"?: string,"to_e164"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_appointment_id_business_id_fkey"
      columns: ["appointment_id","business_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "notifications_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"aliases": (string)[],"buffer_min": number,"business_id": string,"created_at": string,"description": string | null,"duration_min": number,"id": string,"name": string,"price_mxn": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"aliases"?: (string)[],"buffer_min"?: number,"business_id": string,"created_at"?: string,"description"?: string | null,"duration_min": number,"id"?: string,"name": string,"price_mxn"?: number | null
                  }
                  Update: {
                    "active"?: boolean,"aliases"?: (string)[],"buffer_min"?: number,"business_id"?: string,"created_at"?: string,"description"?: string | null,"duration_min"?: number,"id"?: string,"name"?: string,"price_mxn"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "active": boolean,"business_id": string,"created_at": string,"google_calendar_id": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"business_id": string,"created_at"?: string,"google_calendar_id"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"business_id"?: string,"created_at"?: string,"google_calendar_id"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_hours": {
                  Row: {
                    "business_id": string,"closes": string,"id": string,"opens": string,"staff_id": string,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"closes": string,"id"?: string,"opens": string,"staff_id": string,"weekday": number
                  }
                  Update: {
                    "business_id"?: string,"closes"?: string,"id"?: string,"opens"?: string,"staff_id"?: string,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_hours_staff_id_business_id_fkey"
      columns: ["staff_id","business_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"staff_services": {
                  Row: {
                    "business_id": string,"service_id": string,"staff_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"service_id": string,"staff_id": string
                  }
                  Update: {
                    "business_id"?: string,"service_id"?: string,"staff_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_services_service_id_business_id_fkey"
      columns: ["service_id","business_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","business_id"]
    },{
      foreignKeyName: "staff_services_staff_id_business_id_fkey"
      columns: ["staff_id","business_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id","business_id"]
    }
                  ]
                },"users_businesses": {
                  Row: {
                    "business_id": string,"created_at": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_id": string,"created_at"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "business_id"?: string,"created_at"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "users_businesses_business_id_fkey"
      columns: ["business_id"]
isOneToOne: false
      referencedRelation: "businesses"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_business":
{ Args: { "p_name": string,"p_timezone"?: string,"p_vertical"?: string }; Returns: string
                           },
"is_business_member":
{ Args: { "b": string }; Returns: boolean
                           },
"is_business_owner":
{ Args: { "b": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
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
            
          }
        }
} as const
