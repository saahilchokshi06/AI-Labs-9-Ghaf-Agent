export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      account_links: {
        Row: {
          account_id: string
          created_at: string
          ui_language: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          created_at?: string
          ui_language?: string | null
          user_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          ui_language?: string | null
          user_id?: string
        }
        Relationships: []
      }
      activity_log: {
        Row: {
          action: string
          created_at: string
          customer_id: string | null
          id: string
          inputs: NonNullable<Json>
          result_summary: string
          role: string
          ticket_code: string | null
          user_email: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          customer_id?: string | null
          id?: string
          inputs?: NonNullable<Json>
          result_summary?: string
          role: string
          ticket_code?: string | null
          user_email: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          customer_id?: string | null
          id?: string
          inputs?: NonNullable<Json>
          result_summary?: string
          role?: string
          ticket_code?: string | null
          user_email?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_activity_log: {
        Row: {
          answer: string
          answer_kind: string
          customer_id: string | null
          id: string
          model: string | null
          question: string
          role: string
          sources: NonNullable<Json>
          time: string
          user_account_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          answer_kind: string
          customer_id?: string | null
          id?: string
          model?: string | null
          question: string
          role: string
          sources?: NonNullable<Json>
          time?: string
          user_account_id: string
        }
        Update: {
          answer?: string
          answer_kind?: string
          customer_id?: string | null
          id?: string
          model?: string | null
          question?: string
          role?: string
          sources?: NonNullable<Json>
          time?: string
          user_account_id?: string
        }
        Relationships: []
      }
      applications: {
        Row: {
          application_id: string
          application_status: string | null
          business_type: string | null
          first_sent_at: string | null
          further_document_requests: string | null
          imported_at: string
          source_file: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          application_status?: string | null
          business_type?: string | null
          first_sent_at?: string | null
          further_document_requests?: string | null
          imported_at?: string
          source_file: string
        }
        Update: {
          application_id?: string
          application_status?: string | null
          business_type?: string | null
          first_sent_at?: string | null
          further_document_requests?: string | null
          imported_at?: string
          source_file?: string
        }
        Relationships: []
      }
      blocked_request_log: {
        Row: {
          actor_role: string
          attempt_key: string
          customer_id: string
          document_code: string
          fingerprint: string | null
          occurred_at: string
          reason: string
          stage: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor_role: string
          attempt_key: string
          customer_id: string
          document_code: string
          fingerprint?: string | null
          occurred_at?: string
          reason?: string
          stage: string
          user_id?: string | null
        }
        Update: {
          actor_role?: string
          attempt_key?: string
          customer_id?: string
          document_code?: string
          fingerprint?: string | null
          occurred_at?: string
          reason?: string
          stage?: string
          user_id?: string | null
        }
        Relationships: []
      }
      business_activity_log: {
        Row: {
          action: string
          customer_id: string
          event_key: string
          id: string
          occurred_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          customer_id: string
          event_key: string
          id?: string
          occurred_at?: string
          user_id: string
        }
        Update: {
          action?: string
          customer_id?: string
          event_key?: string
          id?: string
          occurred_at?: string
          user_id?: string
        }
        Relationships: []
      }
      business_profiles: {
        Row: {
          added_at: string
          customer_id: string
          nickname: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          customer_id: string
          nickname?: string | null
          user_id: string
        }
        Update: {
          added_at?: string
          customer_id?: string
          nickname?: string | null
          user_id?: string
        }
        Relationships: []
      }
      chat_feedback_log: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          lang: string
          message_key: string
          rating: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          lang?: string
          message_key: string
          rating: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          lang?: string
          message_key?: string
          rating?: string
        }
        Relationships: []
      }
      customer_document_requests: {
        Row: {
          batch_id: string
          customer_id: string
          document_code: string
          id: string
          opened_at: string | null
          proposal_id: string
          reason_ar: string
          reason_en: string
          retired_at: string | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          customer_id: string
          document_code: string
          id?: string
          opened_at?: string | null
          proposal_id: string
          reason_ar: string
          reason_en: string
          retired_at?: string | null
          sent_at?: string | null
        }
        Update: {
          batch_id?: string
          customer_id?: string
          document_code?: string
          id?: string
          opened_at?: string | null
          proposal_id?: string
          reason_ar?: string
          reason_en?: string
          retired_at?: string | null
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_document_requests_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "document_setup_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_document_requests_document_code_fkey"
            columns: ["document_code"]
            isOneToOne: false
            referencedRelation: "document_rules"
            referencedColumns: ["document_code"]
          },
          {
            foreignKeyName: "customer_document_requests_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: true
            referencedRelation: "document_setup_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_profiles: {
        Row: {
          account_operators: number | null
          business_type: string | null
          checklist_snapshot: string | null
          completed_at: string | null
          confirmed_at: string | null
          country_incorporated: string | null
          customer_id: string
          employees_band: string | null
          full_name: string | null
          holds_bank_account: boolean | null
          holds_financial_licence: boolean | null
          legal_name: string | null
          licence_number: string | null
          licence_types: string[]
          mobile: string | null
          owned_outside_uae: boolean | null
          owner_countries: string[]
          owners_25pct: number | null
          position: string | null
          preferred_language: string | null
          regulator: string | null
          sanctioned_links: string[]
          sections_saved: string[]
          sectors: string[]
          trade_licence_number: string | null
          trading_name: string | null
          updated_at: string
          work_email: string | null
          year_established: number | null
        }
        ComputedFields: never
        Insert: {
          account_operators?: number | null
          business_type?: string | null
          checklist_snapshot?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          country_incorporated?: string | null
          customer_id: string
          employees_band?: string | null
          full_name?: string | null
          holds_bank_account?: boolean | null
          holds_financial_licence?: boolean | null
          legal_name?: string | null
          licence_number?: string | null
          licence_types?: string[]
          mobile?: string | null
          owned_outside_uae?: boolean | null
          owner_countries?: string[]
          owners_25pct?: number | null
          position?: string | null
          preferred_language?: string | null
          regulator?: string | null
          sanctioned_links?: string[]
          sections_saved?: string[]
          sectors?: string[]
          trade_licence_number?: string | null
          trading_name?: string | null
          updated_at?: string
          work_email?: string | null
          year_established?: number | null
        }
        Update: {
          account_operators?: number | null
          business_type?: string | null
          checklist_snapshot?: string | null
          completed_at?: string | null
          confirmed_at?: string | null
          country_incorporated?: string | null
          customer_id?: string
          employees_band?: string | null
          full_name?: string | null
          holds_bank_account?: boolean | null
          holds_financial_licence?: boolean | null
          legal_name?: string | null
          licence_number?: string | null
          licence_types?: string[]
          mobile?: string | null
          owned_outside_uae?: boolean | null
          owner_countries?: string[]
          owners_25pct?: number | null
          position?: string | null
          preferred_language?: string | null
          regulator?: string | null
          sanctioned_links?: string[]
          sections_saved?: string[]
          sectors?: string[]
          trade_licence_number?: string | null
          trading_name?: string | null
          updated_at?: string
          work_email?: string | null
          year_established?: number | null
        }
        Relationships: []
      }
      customer_reviews: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          completed_at: string | null
          customer_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          completed_at?: string | null
          customer_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          completed_at?: string | null
          customer_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      demo_customers: {
        Row: {
          business_name: string
          contact_name: string
          customer_id: string
          is_sample: boolean
        }
        ComputedFields: never
        Insert: {
          business_name: string
          contact_name: string
          customer_id: string
          is_sample?: boolean
        }
        Update: {
          business_name?: string
          contact_name?: string
          customer_id?: string
          is_sample?: boolean
        }
        Relationships: []
      }
      demo_review_dates: {
        Row: {
          customer_id: string
          due_offset_days: number
          opened_offset_days: number
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          due_offset_days?: number
          opened_offset_days?: number
        }
        Update: {
          customer_id?: string
          due_offset_days?: number
          opened_offset_days?: number
        }
        Relationships: []
      }
      demo_seed_snapshot: {
        Row: {
          captured_at: string
          rows: NonNullable<Json>
          table_name: string
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          rows: NonNullable<Json>
          table_name: string
        }
        Update: {
          captured_at?: string
          rows?: NonNullable<Json>
          table_name?: string
        }
        Relationships: []
      }
      document_check_log: {
        Row: {
          customer_id: string
          cutoff_date: string | null
          document_code: string
          evaluated_on: string
          fingerprint: string
          id: string
          outcome: string
          response_language: string
          rule_failed: string | null
          rule_snapshot: Json | null
          submission_key: string
          time: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          cutoff_date?: string | null
          document_code: string
          evaluated_on: string
          fingerprint: string
          id?: string
          outcome: string
          response_language?: string
          rule_failed?: string | null
          rule_snapshot?: Json | null
          submission_key: string
          time?: string
        }
        Update: {
          customer_id?: string
          cutoff_date?: string | null
          document_code?: string
          evaluated_on?: string
          fingerprint?: string
          id?: string
          outcome?: string
          response_language?: string
          rule_failed?: string | null
          rule_snapshot?: Json | null
          submission_key?: string
          time?: string
        }
        Relationships: []
      }
      document_register: {
        Row: {
          application_id: string | null
          check_result: string | null
          document_code: string | null
          document_id: string
          imported_at: string
          language: string | null
          readable: string | null
          reason_not_accepted: string | null
          sent_at: string | null
          source_file: string
        }
        ComputedFields: never
        Insert: {
          application_id?: string | null
          check_result?: string | null
          document_code?: string | null
          document_id: string
          imported_at?: string
          language?: string | null
          readable?: string | null
          reason_not_accepted?: string | null
          sent_at?: string | null
          source_file: string
        }
        Update: {
          application_id?: string | null
          check_result?: string | null
          document_code?: string | null
          document_id?: string
          imported_at?: string
          language?: string | null
          readable?: string | null
          reason_not_accepted?: string | null
          sent_at?: string | null
          source_file?: string
        }
        Relationships: []
      }
      document_requests: {
        Row: {
          answered: string | null
          application_id: string | null
          document_code: string | null
          imported_at: string
          reason: string | null
          request_id: string
          requested_at: string | null
          source_file: string
          working_days_to_answer: string | null
        }
        ComputedFields: never
        Insert: {
          answered?: string | null
          application_id?: string | null
          document_code?: string | null
          imported_at?: string
          reason?: string | null
          request_id: string
          requested_at?: string | null
          source_file: string
          working_days_to_answer?: string | null
        }
        Update: {
          answered?: string | null
          application_id?: string | null
          document_code?: string | null
          imported_at?: string
          reason?: string | null
          request_id?: string
          requested_at?: string | null
          source_file?: string
          working_days_to_answer?: string | null
        }
        Relationships: []
      }
      document_rule_versions: {
        Row: {
          batch_id: string
          changes: NonNullable<Json>
          document_code: string
          id: string
          proposal_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          changes: NonNullable<Json>
          document_code: string
          id?: string
          proposal_id: string
          version: number
        }
        Update: {
          batch_id?: string
          changes?: NonNullable<Json>
          document_code?: string
          id?: string
          proposal_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "document_rule_versions_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "document_setup_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_rule_versions_document_code_fkey"
            columns: ["document_code"]
            isOneToOne: false
            referencedRelation: "document_rules"
            referencedColumns: ["document_code"]
          },
          {
            foreignKeyName: "document_rule_versions_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: true
            referencedRelation: "document_setup_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      document_rules: {
        Row: {
          document_code: string
          document_type: string | null
          imported_at: string
          issued_within: string | null
          source: string | null
          source_file: string
          valid_rule: string | null
          who_sends_it: string | null
        }
        ComputedFields: never
        Insert: {
          document_code: string
          document_type?: string | null
          imported_at?: string
          issued_within?: string | null
          source?: string | null
          source_file?: string
          valid_rule?: string | null
          who_sends_it?: string | null
        }
        Update: {
          document_code?: string
          document_type?: string | null
          imported_at?: string
          issued_within?: string | null
          source?: string | null
          source_file?: string
          valid_rule?: string | null
          who_sends_it?: string | null
        }
        Relationships: []
      }
      document_setup_activity: {
        Row: {
          action: string
          actor_id: string
          actor_role: string
          batch_id: string | null
          changes: NonNullable<Json>
          created_at: string
          id: string
          mode: string
          proposal_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          actor_role: string
          batch_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          mode: string
          proposal_id: string
          reason: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_role?: string
          batch_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          mode?: string
          proposal_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_setup_activity_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "document_setup_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_setup_activity_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "document_setup_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      document_setup_batches: {
        Row: {
          activated_at: string | null
          actor_id: string
          created_at: string
          decision: string
          effective_at: string
          id: string
          mode: string
          proposal_ids: string[]
          reason: string
          undone_at: string | null
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          actor_id: string
          created_at?: string
          decision: string
          effective_at?: string
          id: string
          mode: string
          proposal_ids: string[]
          reason: string
          undone_at?: string | null
        }
        Update: {
          activated_at?: string | null
          actor_id?: string
          created_at?: string
          decision?: string
          effective_at?: string
          id?: string
          mode?: string
          proposal_ids?: string[]
          reason?: string
          undone_at?: string | null
        }
        Relationships: []
      }
      document_setup_proposals: {
        Row: {
          base_version: number
          batch_id: string | null
          changes: NonNullable<Json>
          created_at: string
          customer_id: string | null
          document_code: string
          id: string
          kind: string
          proposed_by: string
          proposed_role: string
          reason: string
          reason_ar: string
          reason_en: string
          source: string
          status: string
        }
        ComputedFields: never
        Insert: {
          base_version?: number
          batch_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          customer_id?: string | null
          document_code: string
          id: string
          kind: string
          proposed_by: string
          proposed_role: string
          reason: string
          reason_ar: string
          reason_en: string
          source: string
          status?: string
        }
        Update: {
          base_version?: number
          batch_id?: string | null
          changes?: NonNullable<Json>
          created_at?: string
          customer_id?: string | null
          document_code?: string
          id?: string
          kind?: string
          proposed_by?: string
          proposed_role?: string
          reason?: string
          reason_ar?: string
          reason_en?: string
          source?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_setup_proposals_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "document_setup_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_setup_proposals_document_code_fkey"
            columns: ["document_code"]
            isOneToOne: false
            referencedRelation: "document_rules"
            referencedColumns: ["document_code"]
          },
        ]
      }
      document_uploads: {
        Row: {
          customer_id: string
          document_code: string
          file_name: string
          file_path: string
          id: string
          mime_type: string
          page_count: number | null
          replaces_document_id: string | null
          size_bytes: number
          slot: number
          source_upload_id: string | null
          submission_key: string | null
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          document_code: string
          file_name: string
          file_path: string
          id?: string
          mime_type: string
          page_count?: number | null
          replaces_document_id?: string | null
          size_bytes: number
          slot?: number
          source_upload_id?: string | null
          submission_key?: string | null
          uploaded_at?: string
        }
        Update: {
          customer_id?: string
          document_code?: string
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string
          page_count?: number | null
          replaces_document_id?: string | null
          size_bytes?: number
          slot?: number
          source_upload_id?: string | null
          submission_key?: string | null
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_uploads_replaces_document_id_fkey"
            columns: ["replaces_document_id"]
            isOneToOne: false
            referencedRelation: "document_uploads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_uploads_source_upload_id_fkey"
            columns: ["source_upload_id"]
            isOneToOne: false
            referencedRelation: "document_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      eligibility_countries: {
        Row: {
          basis: string | null
          code: string
          country: string
          group: string
          imported_at: string
          open_account: string
          receive_payments_from: string
          send_payments_to: string
          source_file: string
        }
        ComputedFields: never
        Insert: {
          basis?: string | null
          code: string
          country: string
          group: string
          imported_at?: string
          open_account: string
          receive_payments_from: string
          send_payments_to: string
          source_file?: string
        }
        Update: {
          basis?: string | null
          code?: string
          country?: string
          group?: string
          imported_at?: string
          open_account?: string
          receive_payments_from?: string
          send_payments_to?: string
          source_file?: string
        }
        Relationships: []
      }
      eligibility_industries: {
        Row: {
          imported_at: string
          industry: string
          source_file: string
          status: string
        }
        ComputedFields: never
        Insert: {
          imported_at?: string
          industry: string
          source_file?: string
          status: string
        }
        Update: {
          imported_at?: string
          industry?: string
          source_file?: string
          status?: string
        }
        Relationships: []
      }
      fix_guides: {
        Row: {
          body_ar: string
          body_en: string
          reason_key: string
          source: string
          title_ar: string
          title_en: string
        }
        ComputedFields: never
        Insert: {
          body_ar: string
          body_en: string
          reason_key: string
          source?: string
          title_ar: string
          title_en: string
        }
        Update: {
          body_ar?: string
          body_en?: string
          reason_key?: string
          source?: string
          title_ar?: string
          title_en?: string
        }
        Relationships: []
      }
      handover_log: {
        Row: {
          app_checked: string
          app_told_user: string
          customer_id: string
          document_code: string | null
          event_key: string
          event_source: string
          id: string
          is_exception: boolean
          time: string
          user_words: string
        }
        ComputedFields: never
        Insert: {
          app_checked: string
          app_told_user: string
          customer_id: string
          document_code?: string | null
          event_key: string
          event_source: string
          id?: string
          is_exception?: boolean
          time?: string
          user_words: string
        }
        Update: {
          app_checked?: string
          app_told_user?: string
          customer_id?: string
          document_code?: string | null
          event_key?: string
          event_source?: string
          id?: string
          is_exception?: boolean
          time?: string
          user_words?: string
        }
        Relationships: []
      }
      periodic_review: {
        Row: {
          applicant_id: string | null
          business_type: string | null
          customer_id: string
          document_code: string
          document_type: string | null
          ghaf_holds_document: string | null
          held_document_received_date: string | null
          held_expiry_date: string | null
          held_issue_date: string | null
          held_still_valid_and_current_at_review: string | null
          imported_at: string
          industry_risk: string | null
          on_ghaf_review_request_list: string | null
          review_due_date: string | null
          source_file: string
          why_not_valid_or_current: string | null
        }
        ComputedFields: never
        Insert: {
          applicant_id?: string | null
          business_type?: string | null
          customer_id: string
          document_code: string
          document_type?: string | null
          ghaf_holds_document?: string | null
          held_document_received_date?: string | null
          held_expiry_date?: string | null
          held_issue_date?: string | null
          held_still_valid_and_current_at_review?: string | null
          imported_at?: string
          industry_risk?: string | null
          on_ghaf_review_request_list?: string | null
          review_due_date?: string | null
          source_file?: string
          why_not_valid_or_current?: string | null
        }
        Update: {
          applicant_id?: string | null
          business_type?: string | null
          customer_id?: string
          document_code?: string
          document_type?: string | null
          ghaf_holds_document?: string | null
          held_document_received_date?: string | null
          held_expiry_date?: string | null
          held_issue_date?: string | null
          held_still_valid_and_current_at_review?: string | null
          imported_at?: string
          industry_risk?: string | null
          on_ghaf_review_request_list?: string | null
          review_due_date?: string | null
          source_file?: string
          why_not_valid_or_current?: string | null
        }
        Relationships: []
      }
      reminder_log: {
        Row: {
          channel: string
          customer_id: string
          document_code: string | null
          id: string
          kind: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          channel: string
          customer_id: string
          document_code?: string | null
          id?: string
          kind: string
          sent_at?: string
        }
        Update: {
          channel?: string
          customer_id?: string
          document_code?: string | null
          id?: string
          kind?: string
          sent_at?: string
        }
        Relationships: []
      }
      reminder_preferences: {
        Row: {
          channel_mode: string
          customer_id: string
          preferred_day: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_mode?: string
          customer_id: string
          preferred_day?: string
          updated_at?: string
        }
        Update: {
          channel_mode?: string
          customer_id?: string
          preferred_day?: string
          updated_at?: string
        }
        Relationships: []
      }
      review_log: {
        Row: {
          asked_codes: string[]
          customer_id: string
          id: string
          logged_at: string
          reused_codes: string[]
        }
        ComputedFields: never
        Insert: {
          asked_codes?: string[]
          customer_id: string
          id?: string
          logged_at?: string
          reused_codes?: string[]
        }
        Update: {
          asked_codes?: string[]
          customer_id?: string
          id?: string
          logged_at?: string
          reused_codes?: string[]
        }
        Relationships: []
      }
      ticket_history: {
        Row: {
          action: string
          actor_id: string
          actor_role: string
          created_at: string
          customer_message: string | null
          detail: string | null
          from_status: string | null
          id: string
          internal_note: string | null
          outcome: string | null
          reason_key: string | null
          source_submission_key: string | null
          ticket_code: string
          ticket_id: string
          to_status: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          actor_role: string
          created_at?: string
          customer_message?: string | null
          detail?: string | null
          from_status?: string | null
          id?: string
          internal_note?: string | null
          outcome?: string | null
          reason_key?: string | null
          source_submission_key?: string | null
          ticket_code: string
          ticket_id: string
          to_status: string
        }
        Update: {
          action?: string
          actor_id?: string
          actor_role?: string
          created_at?: string
          customer_message?: string | null
          detail?: string | null
          from_status?: string | null
          id?: string
          internal_note?: string | null
          outcome?: string | null
          reason_key?: string | null
          source_submission_key?: string | null
          ticket_code?: string
          ticket_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_history_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_messages: {
        Row: {
          body: string
          created_at: string
          customer_id: string
          document_code: string | null
          id: string
          lang: string
          reason_key: string
          resolved_at: string | null
          sent_by: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          customer_id: string
          document_code?: string | null
          id?: string
          lang?: string
          reason_key: string
          resolved_at?: string | null
          sent_by: string
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          customer_id?: string
          document_code?: string | null
          id?: string
          lang?: string
          reason_key?: string
          resolved_at?: string | null
          sent_by?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      tickets: {
        Row: {
          assigned_to: string | null
          callback_language: string | null
          callback_slot: string | null
          checks: NonNullable<Json>
          current_submission_key: string | null
          customer_id: string
          decided_at: string | null
          decided_by: string | null
          document_code: string | null
          id: string
          merged_into: string | null
          origin: string
          possible_alteration: boolean
          progress_snapshot: string | null
          registered_at: string
          source_event_key: string | null
          status: string
          taken_by: string | null
          ticket_code: string
          ticket_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          callback_language?: string | null
          callback_slot?: string | null
          checks?: NonNullable<Json>
          current_submission_key?: string | null
          customer_id: string
          decided_at?: string | null
          decided_by?: string | null
          document_code?: string | null
          id?: string
          merged_into?: string | null
          origin: string
          possible_alteration?: boolean
          progress_snapshot?: string | null
          registered_at?: string
          source_event_key?: string | null
          status: string
          taken_by?: string | null
          ticket_code: string
          ticket_type: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          callback_language?: string | null
          callback_slot?: string | null
          checks?: NonNullable<Json>
          current_submission_key?: string | null
          customer_id?: string
          decided_at?: string | null
          decided_by?: string | null
          document_code?: string | null
          id?: string
          merged_into?: string | null
          origin?: string
          possible_alteration?: boolean
          progress_snapshot?: string | null
          registered_at?: string
          source_event_key?: string | null
          status?: string
          taken_by?: string | null
          ticket_code?: string
          ticket_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vault_access_log: {
        Row: {
          auth_method: string
          customer_id: string
          id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          auth_method?: string
          customer_id: string
          id?: string
          viewed_at?: string
        }
        Update: {
          auth_method?: string
          customer_id?: string
          id?: string
          viewed_at?: string
        }
        Relationships: []
      }
      vault_credentials: {
        Row: {
          customer_id: string
          password_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          password_hash: string
          updated_at?: string
        }
        Update: {
          customer_id?: string
          password_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      vault_otp_codes: {
        Row: {
          code_hash: string
          created_at: string
          customer_id: string
          expires_at: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          customer_id: string
          expires_at: string
          id?: string
          used_at?: string | null
        }
        Update: {
          code_hash?: string
          created_at?: string
          customer_id?: string
          expires_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: []
      }
      vault_sessions: {
        Row: {
          customer_id: string
          session_id: string
          user_id: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          customer_id: string
          session_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          customer_id?: string
          session_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      check_vault_password: {
        Args: { p_customer: string; p_password: string }
        Returns: boolean
      }
      decide_document_setup: {
        Args: {
          p_batch: string
          p_decision: string
          p_ids: string[]
          p_mode: string
          p_reason: string
        }
        Returns: string
      }
      decide_document_setup_logged: {
        Args: {
          p_batch: string
          p_decision: string
          p_ids: string[]
          p_mode: string
          p_reason: string
        }
        Returns: Json
      }
      ensure_shared_upload_ticket: { Args: { p_key: string }; Returns: string }
      get_document_setup_history: {
        Args: { p_code: string; p_page: number }
        Returns: Json
      }
      get_live_customer_document_requests: {
        Args: { p_customer: string }
        Returns: Json
      }
      get_live_document_setup_rules: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_staff_insights: {
        Args: {
          p_document?: string
          p_from: string
          p_to: string
          p_type?: string
        }
        Returns: Json
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      insights_check_group: { Args: { reason: string }; Returns: string }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      my_account_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_business_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      next_customer_id: { Args: Record<PropertyKey, never>; Returns: string }
      open_customer_document_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      open_eligibility_ticket: {
        Args: { p_customer: string; p_detail: string; p_status: string }
        Returns: string
      }
      propose_document_setup: {
        Args: {
          p_ar: string
          p_base: number
          p_changes: Json
          p_code: string
          p_customer: string
          p_en: string
          p_id: string
          p_kind: string
          p_reason: string
          p_source: string
        }
        Returns: string
      }
      propose_document_setup_logged: {
        Args: {
          p_ar: string
          p_base: number
          p_changes: Json
          p_code: string
          p_customer: string
          p_en: string
          p_id: string
          p_kind: string
          p_reason: string
          p_source: string
        }
        Returns: Json
      }
      record_checklist_change: {
        Args: { p_customer: string; p_detail: string }
        Returns: undefined
      }
      record_live_document_setup: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_document_ticket: { Args: { p_upload: string }; Returns: string }
      rename_my_business: {
        Args: { p_customer: string; p_event: string; p_nickname: string }
        Returns: undefined
      }
      reset_demo_data: { Args: Record<PropertyKey, never>; Returns: Json }
      set_vault_password: {
        Args: { p_customer: string; p_password: string }
        Returns: undefined
      }
      setup_held_valid: {
        Args: { p_code: string; p_customer: string }
        Returns: boolean
      }
      setup_live_version: { Args: { p_code: string }; Returns: number }
      setup_rule_supported: { Args: { c: Json }; Returns: boolean }
      undo_document_setup: { Args: { p_batch: string }; Returns: undefined }
    }
    Enums: {
      app_role:
        | "customer"
        | "service_officer"
        | "compliance_officer"
        | "senior_compliance_officer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "customer",
        "service_officer",
        "compliance_officer",
        "senior_compliance_officer",
      ],
    },
  },
} as const
