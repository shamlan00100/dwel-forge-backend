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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      agm_meetings: {
        Row: {
          agenda: Json
          building_id: string
          created_at: string
          created_by: string | null
          id: string
          is_postponed_session: boolean
          location: string | null
          minutes_path: string | null
          parent_meeting_id: string | null
          quorum_met: boolean | null
          scheduled_at: string
          status: string
          title: string
          updated_at: string
          voting_status: string
        }
        Insert: {
          agenda?: Json
          building_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_postponed_session?: boolean
          location?: string | null
          minutes_path?: string | null
          parent_meeting_id?: string | null
          quorum_met?: boolean | null
          scheduled_at: string
          status?: string
          title: string
          updated_at?: string
          voting_status?: string
        }
        Update: {
          agenda?: Json
          building_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_postponed_session?: boolean
          location?: string | null
          minutes_path?: string | null
          parent_meeting_id?: string | null
          quorum_met?: boolean | null
          scheduled_at?: string
          status?: string
          title?: string
          updated_at?: string
          voting_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "agm_meetings_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_meetings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_meetings_parent_meeting_id_fkey"
            columns: ["parent_meeting_id"]
            isOneToOne: false
            referencedRelation: "agm_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      agm_proxies: {
        Row: {
          agenda_votes: Json
          agm_meeting_id: string | null
          building_id: string
          created_at: string
          document_url: string | null
          id: string
          meeting_date: string
          owner_id: string
          proxy_holder_id: string
          status: string
          updated_at: string
        }
        Insert: {
          agenda_votes?: Json
          agm_meeting_id?: string | null
          building_id: string
          created_at?: string
          document_url?: string | null
          id?: string
          meeting_date: string
          owner_id: string
          proxy_holder_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          agenda_votes?: Json
          agm_meeting_id?: string | null
          building_id?: string
          created_at?: string
          document_url?: string | null
          id?: string
          meeting_date?: string
          owner_id?: string
          proxy_holder_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agm_proxies_agm_meeting_id_fkey"
            columns: ["agm_meeting_id"]
            isOneToOne: false
            referencedRelation: "agm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_proxies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_proxies_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_proxies_proxy_holder_id_fkey"
            columns: ["proxy_holder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agm_rsvps: {
        Row: {
          created_at: string
          id: string
          meeting_id: string
          notes: string | null
          owner_id: string
          response: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          meeting_id: string
          notes?: string | null
          owner_id: string
          response: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          meeting_id?: string
          notes?: string | null
          owner_id?: string
          response?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agm_rsvps_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "agm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_rsvps_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      agm_votes: {
        Row: {
          agenda_item_id: string
          cast_at: string
          channel: string
          created_at: string
          id: string
          meeting_id: string
          owner_id: string
          recorded_by: string | null
          updated_at: string
          vote: string
        }
        Insert: {
          agenda_item_id: string
          cast_at?: string
          channel: string
          created_at?: string
          id?: string
          meeting_id: string
          owner_id: string
          recorded_by?: string | null
          updated_at?: string
          vote: string
        }
        Update: {
          agenda_item_id?: string
          cast_at?: string
          channel?: string
          created_at?: string
          id?: string
          meeting_id?: string
          owner_id?: string
          recorded_by?: string | null
          updated_at?: string
          vote?: string
        }
        Relationships: [
          {
            foreignKeyName: "agm_votes_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "agm_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_votes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agm_votes_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      amenities: {
        Row: {
          building_id: string
          closing_time: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          offline_comment: string | null
          opening_time: string
          updated_at: string
        }
        Insert: {
          building_id: string
          closing_time?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          offline_comment?: string | null
          opening_time?: string
          updated_at?: string
        }
        Update: {
          building_id?: string
          closing_time?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          offline_comment?: string | null
          opening_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "amenities_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      amenity_reservations: {
        Row: {
          amenity_id: string
          created_at: string
          end_time: string
          id: string
          reservation_date: string
          reserved_by: string
          start_time: string
          status: string
          updated_at: string
        }
        Insert: {
          amenity_id: string
          created_at?: string
          end_time: string
          id?: string
          reservation_date: string
          reserved_by: string
          start_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          amenity_id?: string
          created_at?: string
          end_time?: string
          id?: string
          reservation_date?: string
          reserved_by?: string
          start_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "amenity_reservations_amenity_id_fkey"
            columns: ["amenity_id"]
            isOneToOne: false
            referencedRelation: "amenities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "amenity_reservations_reserved_by_fkey"
            columns: ["reserved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_cost_history: {
        Row: {
          amount: number
          asset_id: string
          capex_project_id: string | null
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          incurred_on: string
          source: string
        }
        Insert: {
          amount?: number
          asset_id: string
          capex_project_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          incurred_on?: string
          source?: string
        }
        Update: {
          amount?: number
          asset_id?: string
          capex_project_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          incurred_on?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_cost_history_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          building_id: string
          capex_project_id: string | null
          category: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          id: string
          install_date: string | null
          location: string | null
          name: string
          notes: string | null
          serial_number: string | null
          status: string
          updated_at: string
          useful_life_years: number | null
          vendor_name: string | null
          warranty_until: string | null
        }
        Insert: {
          building_id: string
          capex_project_id?: string | null
          category?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          install_date?: string | null
          location?: string | null
          name: string
          notes?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          useful_life_years?: number | null
          vendor_name?: string | null
          warranty_until?: string | null
        }
        Update: {
          building_id?: string
          capex_project_id?: string | null
          category?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          install_date?: string | null
          location?: string | null
          name?: string
          notes?: string | null
          serial_number?: string | null
          status?: string
          updated_at?: string
          useful_life_years?: number | null
          vendor_name?: string | null
          warranty_until?: string | null
        }
        Relationships: []
      }
      building_manager_pm: {
        Row: {
          created_at: string
          pm_id: string
          profile_id: string
        }
        Insert: {
          created_at?: string
          pm_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          pm_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_manager_pm_pm_id_fkey"
            columns: ["pm_id"]
            isOneToOne: false
            referencedRelation: "pm_companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "building_manager_pm_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      buildings: {
        Row: {
          address: string
          area: string | null
          billing_frequency: string
          building_code: string | null
          capex_contribution_per_sqm: number
          capex_contribution_percent: number
          created_at: string
          id: string
          maintenance_coverage_policy: boolean
          name: string
          pm_id: string
          rera_oa_number: string | null
          rera_strata_license: string | null
          reserve_fund_balance: number
          reserve_fund_notes: string | null
          reserve_fund_statement_path: string | null
          reserve_fund_updated_at: string | null
          service_charge_rate_per_sqm: number
          updated_at: string
        }
        Insert: {
          address: string
          area?: string | null
          billing_frequency?: string
          building_code?: string | null
          capex_contribution_per_sqm?: number
          capex_contribution_percent?: number
          created_at?: string
          id?: string
          maintenance_coverage_policy?: boolean
          name: string
          pm_id: string
          rera_oa_number?: string | null
          rera_strata_license?: string | null
          reserve_fund_balance?: number
          reserve_fund_notes?: string | null
          reserve_fund_statement_path?: string | null
          reserve_fund_updated_at?: string | null
          service_charge_rate_per_sqm?: number
          updated_at?: string
        }
        Update: {
          address?: string
          area?: string | null
          billing_frequency?: string
          building_code?: string | null
          capex_contribution_per_sqm?: number
          capex_contribution_percent?: number
          created_at?: string
          id?: string
          maintenance_coverage_policy?: boolean
          name?: string
          pm_id?: string
          rera_oa_number?: string | null
          rera_strata_license?: string | null
          reserve_fund_balance?: number
          reserve_fund_notes?: string | null
          reserve_fund_statement_path?: string | null
          reserve_fund_updated_at?: string | null
          service_charge_rate_per_sqm?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "buildings_pm_id_fkey"
            columns: ["pm_id"]
            isOneToOne: false
            referencedRelation: "pm_companies"
            referencedColumns: ["id"]
          },
        ]
      }
      capex_attachments: {
        Row: {
          capex_project_id: string
          created_at: string
          id: string
          kind: string
          label: string | null
          path: string
          uploaded_by: string | null
        }
        Insert: {
          capex_project_id: string
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          path: string
          uploaded_by?: string | null
        }
        Update: {
          capex_project_id?: string
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "capex_attachments_capex_project_id_fkey"
            columns: ["capex_project_id"]
            isOneToOne: false
            referencedRelation: "capex_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      capex_documents: {
        Row: {
          capex_project_id: string
          created_at: string
          doc_type: string
          file_name: string
          file_path: string
          id: string
          uploaded_by: string | null
        }
        Insert: {
          capex_project_id: string
          created_at?: string
          doc_type: string
          file_name: string
          file_path: string
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          capex_project_id?: string
          created_at?: string
          doc_type?: string
          file_name?: string
          file_path?: string
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "capex_documents_capex_project_id_fkey"
            columns: ["capex_project_id"]
            isOneToOne: false
            referencedRelation: "capex_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      capex_payments: {
        Row: {
          amount: number
          capex_project_id: string
          created_at: string
          created_by: string | null
          funded_from: string
          id: string
          invoice_no: string | null
          invoice_path: string | null
          notes: string | null
          paid_on: string
          vendor_name: string
        }
        Insert: {
          amount: number
          capex_project_id: string
          created_at?: string
          created_by?: string | null
          funded_from?: string
          id?: string
          invoice_no?: string | null
          invoice_path?: string | null
          notes?: string | null
          paid_on: string
          vendor_name: string
        }
        Update: {
          amount?: number
          capex_project_id?: string
          created_at?: string
          created_by?: string | null
          funded_from?: string
          id?: string
          invoice_no?: string | null
          invoice_path?: string | null
          notes?: string | null
          paid_on?: string
          vendor_name?: string
        }
        Relationships: []
      }
      capex_projects: {
        Row: {
          actual_cost: number | null
          building_id: string
          contractor_name: string | null
          created_at: string
          created_by: string | null
          description: string | null
          document_path: string | null
          end_date: string | null
          estimated_cost: number
          id: string
          start_date: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          actual_cost?: number | null
          building_id: string
          contractor_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_path?: string | null
          end_date?: string | null
          estimated_cost?: number
          id?: string
          start_date?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          actual_cost?: number | null
          building_id?: string
          contractor_name?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          document_path?: string | null
          end_date?: string | null
          estimated_cost?: number
          id?: string
          start_date?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "capex_projects_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "capex_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      capex_scanned_documents: {
        Row: {
          capex_project_id: string
          id: string
          path: string
          scanned_at: string
          scanned_by: string | null
        }
        Insert: {
          capex_project_id: string
          id?: string
          path: string
          scanned_at?: string
          scanned_by?: string | null
        }
        Update: {
          capex_project_id?: string
          id?: string
          path?: string
          scanned_at?: string
          scanned_by?: string | null
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      hoa_backlog_plans: {
        Row: {
          building_id: string
          created_at: string
          direct_debit_status: string
          id: string
          is_active: boolean
          landlord_id: string
          plan_duration_months: number
          suggested_monthly_add_on: number
          total_backlog_amount: number
          updated_at: string
          warnings_count: number
        }
        Insert: {
          building_id: string
          created_at?: string
          direct_debit_status?: string
          id?: string
          is_active?: boolean
          landlord_id: string
          plan_duration_months: number
          suggested_monthly_add_on: number
          total_backlog_amount: number
          updated_at?: string
          warnings_count?: number
        }
        Update: {
          building_id?: string
          created_at?: string
          direct_debit_status?: string
          id?: string
          is_active?: boolean
          landlord_id?: string
          plan_duration_months?: number
          suggested_monthly_add_on?: number
          total_backlog_amount?: number
          updated_at?: string
          warnings_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "hoa_backlog_plans_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hoa_backlog_plans_landlord_id_fkey"
            columns: ["landlord_id"]
            isOneToOne: false
            referencedRelation: "landlords"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          lease_id: string
          note: string | null
          period_start: string | null
          reference_code: string
          status: Database["public"]["Enums"]["invoice_status"]
          tarabut_authorized_at: string | null
          tarabut_payment_id: string | null
          tarabut_status: string | null
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at: string
          vat_amount: number
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          lease_id: string
          note?: string | null
          period_start?: string | null
          reference_code: string
          status?: Database["public"]["Enums"]["invoice_status"]
          tarabut_authorized_at?: string | null
          tarabut_payment_id?: string | null
          tarabut_status?: string | null
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          vat_amount?: number
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          lease_id?: string
          note?: string | null
          period_start?: string | null
          reference_code?: string
          status?: Database["public"]["Enums"]["invoice_status"]
          tarabut_authorized_at?: string | null
          tarabut_payment_id?: string | null
          tarabut_status?: string | null
          type?: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          vat_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_lease_id_fkey"
            columns: ["lease_id"]
            isOneToOne: false
            referencedRelation: "leases"
            referencedColumns: ["id"]
          },
        ]
      }
      landlords: {
        Row: {
          country_code: string | null
          created_at: string
          iban: string | null
          id: string
          is_bahraini_resident: boolean
          is_resident: boolean
          updated_at: string
        }
        Insert: {
          country_code?: string | null
          created_at?: string
          iban?: string | null
          id: string
          is_bahraini_resident?: boolean
          is_resident?: boolean
          updated_at?: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          iban?: string | null
          id?: string
          is_bahraini_resident?: boolean
          is_resident?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "landlords_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leases: {
        Row: {
          created_at: string
          document_path: string | null
          end_date: string
          id: string
          moj_registration_ref: string | null
          monthly_rent: number
          property_id: string
          start_date: string
          tenant_claimed_at: string | null
          tenant_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          document_path?: string | null
          end_date: string
          id?: string
          moj_registration_ref?: string | null
          monthly_rent: number
          property_id: string
          start_date: string
          tenant_claimed_at?: string | null
          tenant_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          document_path?: string | null
          end_date?: string
          id?: string
          moj_registration_ref?: string | null
          monthly_rent?: number
          property_id?: string
          start_date?: string
          tenant_claimed_at?: string | null
          tenant_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leases_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leases_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string | null
          paid_at: string | null
          payer_id: string | null
          payer_type: string
          reference_code: string | null
          status: string
          ticket_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method?: string | null
          paid_at?: string | null
          payer_id?: string | null
          payer_type: string
          reference_code?: string | null
          status?: string
          ticket_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string | null
          paid_at?: string | null
          payer_id?: string | null
          payer_type?: string
          reference_code?: string | null
          status?: string
          ticket_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_payments_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "maintenance_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_quotes: {
        Row: {
          created_at: string
          eta_days: number
          id: string
          notes: string | null
          price: number
          status: string
          ticket_id: string
          updated_at: string
          vendor_id: string
        }
        Insert: {
          created_at?: string
          eta_days: number
          id?: string
          notes?: string | null
          price: number
          status?: string
          ticket_id: string
          updated_at?: string
          vendor_id: string
        }
        Update: {
          created_at?: string
          eta_days?: number
          id?: string
          notes?: string | null
          price?: number
          status?: string
          ticket_id?: string
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_quotes_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "maintenance_tickets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_quotes_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_quotes_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_ticket_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          id: string
          payload: Json
          ticket_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          payload?: Json
          ticket_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          payload?: Json
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_ticket_events_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "maintenance_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_tickets: {
        Row: {
          actual_cost: number | null
          approval_comment: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          assigned_vendor_id: string | null
          building_id: string | null
          category: string
          created_at: string
          description: string
          estimated_cost: number | null
          id: string
          ledger_posted_at: string | null
          liability: string
          payer_type: string
          photo_url: string | null
          property_id: string
          reporter_id: string | null
          reporter_role: string
          resolved_at: string | null
          scope: string
          selected_quote_id: string | null
          status: string
          tenant_id: string | null
          title: string
          updated_at: string
          urgency: string
        }
        Insert: {
          actual_cost?: number | null
          approval_comment?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          assigned_vendor_id?: string | null
          building_id?: string | null
          category?: string
          created_at?: string
          description: string
          estimated_cost?: number | null
          id?: string
          ledger_posted_at?: string | null
          liability?: string
          payer_type?: string
          photo_url?: string | null
          property_id: string
          reporter_id?: string | null
          reporter_role?: string
          resolved_at?: string | null
          scope?: string
          selected_quote_id?: string | null
          status?: string
          tenant_id?: string | null
          title: string
          updated_at?: string
          urgency?: string
        }
        Update: {
          actual_cost?: number | null
          approval_comment?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          assigned_vendor_id?: string | null
          building_id?: string | null
          category?: string
          created_at?: string
          description?: string
          estimated_cost?: number | null
          id?: string
          ledger_posted_at?: string | null
          liability?: string
          payer_type?: string
          photo_url?: string | null
          property_id?: string
          reporter_id?: string | null
          reporter_role?: string
          resolved_at?: string | null
          scope?: string
          selected_quote_id?: string | null
          status?: string
          tenant_id?: string | null
          title?: string
          updated_at?: string
          urgency?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_tickets_assigned_vendor_id_fkey"
            columns: ["assigned_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_tickets_assigned_vendor_id_fkey"
            columns: ["assigned_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_tickets_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_tickets_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_order_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          order_id: string
          sender_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          order_id: string
          sender_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          order_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_order_messages_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "marketplace_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_orders: {
        Row: {
          amount: number
          commission_amount: number
          commission_invoice_no: string | null
          created_at: string
          description: string | null
          id: string
          paid_at: string | null
          payment_method: string | null
          photo_path: string | null
          quote_sent_at: string | null
          quoted_amount: number | null
          rejection_reason: string | null
          scheduled_at: string | null
          service_invoice_no: string | null
          status: Database["public"]["Enums"]["order_status"]
          tap_charge_id: string | null
          tenant_id: string
          updated_at: string
          vat_amount: number
          vendor_id: string
        }
        Insert: {
          amount: number
          commission_amount: number
          commission_invoice_no?: string | null
          created_at?: string
          description?: string | null
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          photo_path?: string | null
          quote_sent_at?: string | null
          quoted_amount?: number | null
          rejection_reason?: string | null
          scheduled_at?: string | null
          service_invoice_no?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          tap_charge_id?: string | null
          tenant_id: string
          updated_at?: string
          vat_amount?: number
          vendor_id: string
        }
        Update: {
          amount?: number
          commission_amount?: number
          commission_invoice_no?: string | null
          created_at?: string
          description?: string | null
          id?: string
          paid_at?: string | null
          payment_method?: string | null
          photo_path?: string | null
          quote_sent_at?: string | null
          quoted_amount?: number | null
          rejection_reason?: string | null
          scheduled_at?: string | null
          service_invoice_no?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          tap_charge_id?: string | null
          tenant_id?: string
          updated_at?: string
          vat_amount?: number
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketplace_orders_tenant_id_fkey"
            columns: ["tenant_id"]
            isOneToOne: false
            referencedRelation: "tenants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "marketplace_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      oa_board_member_documents: {
        Row: {
          board_member_id: string
          building_id: string
          created_at: string
          doc_type: string
          file_name: string
          file_path: string
          id: string
          uploaded_by: string | null
        }
        Insert: {
          board_member_id: string
          building_id: string
          created_at?: string
          doc_type: string
          file_name: string
          file_path: string
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          board_member_id?: string
          building_id?: string
          created_at?: string
          doc_type?: string
          file_name?: string
          file_path?: string
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oa_board_member_documents_board_member_id_fkey"
            columns: ["board_member_id"]
            isOneToOne: false
            referencedRelation: "oa_board_members"
            referencedColumns: ["id"]
          },
        ]
      }
      oa_board_members: {
        Row: {
          building_id: string
          created_at: string
          good_conduct_status: boolean
          id: string
          is_resident: boolean
          profile_id: string
          role: string
          term_end: string | null
          term_start: string | null
        }
        Insert: {
          building_id: string
          created_at?: string
          good_conduct_status?: boolean
          id?: string
          is_resident?: boolean
          profile_id: string
          role: string
          term_end?: string | null
          term_start?: string | null
        }
        Update: {
          building_id?: string
          created_at?: string
          good_conduct_status?: boolean
          id?: string
          is_resident?: boolean
          profile_id?: string
          role?: string
          term_end?: string | null
          term_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oa_board_members_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oa_board_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operating_expenses: {
        Row: {
          amount: number
          building_id: string
          category: string
          created_at: string
          created_by: string | null
          description: string | null
          expense_date: string
          funded_from: string
          id: string
          invoice_no: string | null
          invoice_path: string | null
          is_recurring: boolean
          next_due_date: string | null
          recurrence_months: number | null
          updated_at: string
          vendor_id: string | null
          vendor_name: string
        }
        Insert: {
          amount: number
          building_id: string
          category: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date: string
          funded_from?: string
          id?: string
          invoice_no?: string | null
          invoice_path?: string | null
          is_recurring?: boolean
          next_due_date?: string | null
          recurrence_months?: number | null
          updated_at?: string
          vendor_id?: string | null
          vendor_name: string
        }
        Update: {
          amount?: number
          building_id?: string
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          expense_date?: string
          funded_from?: string
          id?: string
          invoice_no?: string | null
          invoice_path?: string | null
          is_recurring?: boolean
          next_due_date?: string | null
          recurrence_months?: number | null
          updated_at?: string
          vendor_id?: string | null
          vendor_name?: string
        }
        Relationships: []
      }
      pm_companies: {
        Row: {
          contact_email: string
          cr_number: string
          created_at: string
          gateway_keys: Json
          gateway_provider: string | null
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          contact_email: string
          cr_number: string
          created_at?: string
          gateway_keys?: Json
          gateway_provider?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          contact_email?: string
          cr_number?: string
          created_at?: string
          gateway_keys?: Json
          gateway_provider?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          cpr_number: string | null
          created_at: string
          full_name: string
          id: string
          is_foreigner: boolean
          nationality_code: string | null
          onboarding_completed: boolean
          phone: string | null
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          cpr_number?: string | null
          created_at?: string
          full_name: string
          id: string
          is_foreigner?: boolean
          nationality_code?: string | null
          onboarding_completed?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          cpr_number?: string | null
          created_at?: string
          full_name?: string
          id?: string
          is_foreigner?: boolean
          nationality_code?: string | null
          onboarding_completed?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: []
      }
      properties: {
        Row: {
          area_sqm: number | null
          building_id: string
          created_at: string
          id: string
          is_leased: boolean
          is_owner_occupied: boolean
          is_vacant_and_seeking: boolean
          landlord_claimed_at: string | null
          landlord_id: string | null
          rera_ad_qr_url: string | null
          status: Database["public"]["Enums"]["property_status"]
          unit_key: string | null
          unit_mode: string | null
          unit_number: string
          updated_at: string
        }
        Insert: {
          area_sqm?: number | null
          building_id: string
          created_at?: string
          id?: string
          is_leased?: boolean
          is_owner_occupied?: boolean
          is_vacant_and_seeking?: boolean
          landlord_claimed_at?: string | null
          landlord_id?: string | null
          rera_ad_qr_url?: string | null
          status?: Database["public"]["Enums"]["property_status"]
          unit_key?: string | null
          unit_mode?: string | null
          unit_number: string
          updated_at?: string
        }
        Update: {
          area_sqm?: number | null
          building_id?: string
          created_at?: string
          id?: string
          is_leased?: boolean
          is_owner_occupied?: boolean
          is_vacant_and_seeking?: boolean
          landlord_claimed_at?: string | null
          landlord_id?: string | null
          rera_ad_qr_url?: string | null
          status?: Database["public"]["Enums"]["property_status"]
          unit_key?: string | null
          unit_mode?: string | null
          unit_number?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "properties_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_landlord_id_fkey"
            columns: ["landlord_id"]
            isOneToOne: false
            referencedRelation: "landlords"
            referencedColumns: ["id"]
          },
        ]
      }
      receipt_uploads: {
        Row: {
          created_at: string
          extracted_reference: string | null
          id: string
          invoice_id: string
          landlord_remarks: string | null
          ocr_ref_code: string | null
          reference_number: string | null
          screenshot_url: string
          updated_at: string
          uploaded_by: string
          verified_at: string | null
          verified_by: string | null
          verified_status: Database["public"]["Enums"]["receipt_status"]
        }
        Insert: {
          created_at?: string
          extracted_reference?: string | null
          id?: string
          invoice_id: string
          landlord_remarks?: string | null
          ocr_ref_code?: string | null
          reference_number?: string | null
          screenshot_url: string
          updated_at?: string
          uploaded_by: string
          verified_at?: string | null
          verified_by?: string | null
          verified_status?: Database["public"]["Enums"]["receipt_status"]
        }
        Update: {
          created_at?: string
          extracted_reference?: string | null
          id?: string
          invoice_id?: string
          landlord_remarks?: string | null
          ocr_ref_code?: string | null
          reference_number?: string | null
          screenshot_url?: string
          updated_at?: string
          uploaded_by?: string
          verified_at?: string | null
          verified_by?: string | null
          verified_status?: Database["public"]["Enums"]["receipt_status"]
        }
        Relationships: [
          {
            foreignKeyName: "receipt_uploads_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipt_uploads_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rera_audit_logs: {
        Row: {
          action: string
          created_at: string
          details: Json
          id: string
          performed_by: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json
          id?: string
          performed_by?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json
          id?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rera_audit_logs_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_charge_invoices: {
        Row: {
          area_sqm: number
          billed_to: string
          building_id: string
          capex_amount: number
          capex_rate: number
          created_at: string
          due_date: string
          id: string
          is_opening_balance: boolean
          landlord_id: string | null
          note: string | null
          opex_amount: number
          opex_rate: number
          paid_at: string | null
          paid_via: string | null
          period_end: string
          period_start: string
          property_id: string
          receipt_path: string | null
          status: string
          total_amount: number
          updated_at: string
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          area_sqm: number
          billed_to?: string
          building_id: string
          capex_amount: number
          capex_rate: number
          created_at?: string
          due_date: string
          id?: string
          is_opening_balance?: boolean
          landlord_id?: string | null
          note?: string | null
          opex_amount: number
          opex_rate: number
          paid_at?: string | null
          paid_via?: string | null
          period_end: string
          period_start: string
          property_id: string
          receipt_path?: string | null
          status?: string
          total_amount: number
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          area_sqm?: number
          billed_to?: string
          building_id?: string
          capex_amount?: number
          capex_rate?: number
          created_at?: string
          due_date?: string
          id?: string
          is_opening_balance?: boolean
          landlord_id?: string | null
          note?: string | null
          opex_amount?: number
          opex_rate?: number
          paid_at?: string | null
          paid_via?: string | null
          period_end?: string
          period_start?: string
          property_id?: string
          receipt_path?: string | null
          status?: string
          total_amount?: number
          updated_at?: string
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_charge_invoices_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_charge_invoices_landlord_id_fkey"
            columns: ["landlord_id"]
            isOneToOne: false
            referencedRelation: "landlords"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_charge_invoices_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tenants: {
        Row: {
          created_at: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tenants_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_invites: {
        Row: {
          building_id: string
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          full_name: string | null
          id: string
          invited_phone: string | null
          invited_role: Database["public"]["Enums"]["app_role"]
          property_id: string
          token: string
          used_at: string | null
          used_by: string | null
        }
        Insert: {
          building_id: string
          created_at?: string
          created_by?: string | null
          email: string
          expires_at?: string
          full_name?: string | null
          id?: string
          invited_phone?: string | null
          invited_role?: Database["public"]["Enums"]["app_role"]
          property_id: string
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          building_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          full_name?: string | null
          id?: string
          invited_phone?: string | null
          invited_role?: Database["public"]["Enums"]["app_role"]
          property_id?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendor_private: {
        Row: {
          agreement_path: string | null
          commission_rate: number
          created_at: string
          custom_commission_rate: number | null
          invite_code: string | null
          merchant_id: string | null
          payout_iban: string | null
          updated_at: string
          vendor_id: string
        }
        Insert: {
          agreement_path?: string | null
          commission_rate?: number
          created_at?: string
          custom_commission_rate?: number | null
          invite_code?: string | null
          merchant_id?: string | null
          payout_iban?: string | null
          updated_at?: string
          vendor_id: string
        }
        Update: {
          agreement_path?: string | null
          commission_rate?: number
          created_at?: string
          custom_commission_rate?: number | null
          invite_code?: string | null
          merchant_id?: string | null
          payout_iban?: string | null
          updated_at?: string
          vendor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendor_private_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendor_private_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: true
            referencedRelation: "vendors_public"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          agreement_path: string | null
          commission_rate: number
          company_name: string
          coverage_areas: string[]
          coverage_scope: string
          cr_number: string | null
          created_at: string
          custom_commission_rate: number | null
          id: string
          invite_code: string | null
          merchant_id: string | null
          payout_iban: string | null
          profile_id: string | null
          service_type: Database["public"]["Enums"]["vendor_service_type"]
          updated_at: string
        }
        Insert: {
          agreement_path?: string | null
          commission_rate?: number
          company_name: string
          coverage_areas?: string[]
          coverage_scope?: string
          cr_number?: string | null
          created_at?: string
          custom_commission_rate?: number | null
          id?: string
          invite_code?: string | null
          merchant_id?: string | null
          payout_iban?: string | null
          profile_id?: string | null
          service_type: Database["public"]["Enums"]["vendor_service_type"]
          updated_at?: string
        }
        Update: {
          agreement_path?: string | null
          commission_rate?: number
          company_name?: string
          coverage_areas?: string[]
          coverage_scope?: string
          cr_number?: string | null
          created_at?: string
          custom_commission_rate?: number | null
          id?: string
          invite_code?: string | null
          merchant_id?: string | null
          payout_iban?: string | null
          profile_id?: string | null
          service_type?: Database["public"]["Enums"]["vendor_service_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendors_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist_signups: {
        Row: {
          company: string | null
          completed_at: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          invited_role: Database["public"]["Enums"]["app_role"] | null
          invited_user_id: string | null
          link_sent_at: string | null
          message: string | null
          phone: string | null
          role_interest: string | null
          status: string
        }
        Insert: {
          company?: string | null
          completed_at?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          invited_role?: Database["public"]["Enums"]["app_role"] | null
          invited_user_id?: string | null
          link_sent_at?: string | null
          message?: string | null
          phone?: string | null
          role_interest?: string | null
          status?: string
        }
        Update: {
          company?: string | null
          completed_at?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          invited_role?: Database["public"]["Enums"]["app_role"] | null
          invited_user_id?: string | null
          link_sent_at?: string | null
          message?: string | null
          phone?: string | null
          role_interest?: string | null
          status?: string
        }
        Relationships: []
      }
    }
    Views: {
      owner_voting_status: {
        Row: {
          building_id: string | null
          has_arrears: boolean | null
          landlord_id: string | null
          total_area_sqm: number | null
          units_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "properties_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_landlord_id_fkey"
            columns: ["landlord_id"]
            isOneToOne: false
            referencedRelation: "landlords"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors_public: {
        Row: {
          company_name: string | null
          coverage_areas: string[] | null
          coverage_scope: string | null
          cr_number: string | null
          id: string | null
          service_type:
            | Database["public"]["Enums"]["vendor_service_type"]
            | null
        }
        Insert: {
          company_name?: string | null
          coverage_areas?: string[] | null
          coverage_scope?: string | null
          cr_number?: string | null
          id?: string | null
          service_type?:
            | Database["public"]["Enums"]["vendor_service_type"]
            | null
        }
        Update: {
          company_name?: string | null
          coverage_areas?: string[] | null
          coverage_scope?: string | null
          cr_number?: string | null
          id?: string | null
          service_type?:
            | Database["public"]["Enums"]["vendor_service_type"]
            | null
        }
        Relationships: []
      }
    }
    Functions: {
      _rent_ref_code: { Args: never; Returns: string }
      accept_unit_invite: { Args: { p_token: string }; Returns: Json }
      admin_accept_invite_for: {
        Args: { p_token: string; p_user_id: string }
        Returns: Json
      }
      admin_find_user_id_by_email: {
        Args: { p_email: string }
        Returns: string
      }
      assign_agm_proxy: {
        Args: {
          p_holder_id: string
          p_meeting_id: string
          p_signed_name: string
          p_votes: Json
        }
        Returns: string
      }
      bm_can_see_profile: { Args: { p_profile: string }; Returns: boolean }
      bm_can_see_property: { Args: { p_property: string }; Returns: boolean }
      cast_agm_vote: {
        Args: {
          p_agenda_item_id: string
          p_channel?: string
          p_meeting_id: string
          p_owner_id?: string
          p_vote: string
        }
        Returns: string
      }
      create_adhoc_rent_invoice: {
        Args: {
          p_amount: number
          p_due: string
          p_lease: string
          p_note?: string
        }
        Returns: string
      }
      create_postponed_session: {
        Args: {
          p_location: string
          p_meeting_id: string
          p_scheduled_at: string
        }
        Returns: string
      }
      current_pm_id: { Args: never; Returns: string }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: { Args: never; Returns: undefined }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      generate_rent_invoices: {
        Args: { p_property?: string }
        Returns: {
          created: number
          skipped: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_board_member_of_building: {
        Args: { p_building: string }
        Returns: boolean
      }
      is_landlord_of_lease: { Args: { p_lease: string }; Returns: boolean }
      is_owner_in_building: { Args: { p_building: string }; Returns: boolean }
      is_pm_of_building: { Args: { p_building: string }; Returns: boolean }
      is_tenant_in_building: { Args: { p_building: string }; Returns: boolean }
      is_tenant_of_property: { Args: { p_property: string }; Returns: boolean }
      landlord_add_unit: {
        Args: { p_building_id: string; p_mode: string; p_unit_number: string }
        Returns: string
      }
      landlord_invite_tenant: {
        Args: {
          p_email: string
          p_expires_days?: number
          p_full_name?: string
          p_phone?: string
          p_property_id: string
        }
        Returns: {
          id: string
          token: string
        }[]
      }
      landlord_link_building: {
        Args: { p_building_code: string }
        Returns: string
      }
      landlord_pay_service_charge: {
        Args: {
          p_invoice_id: string
          p_paid_via: string
          p_receipt_path: string
        }
        Returns: undefined
      }
      landlord_set_unit_mode: {
        Args: { p_mode: string; p_property_id: string }
        Returns: undefined
      }
      landlord_upsert_lease: {
        Args: {
          p_document_path: string
          p_end_date: string
          p_moj_ref: string
          p_monthly_rent: number
          p_property_id: string
          p_start_date: string
        }
        Returns: string
      }
      list_building_co_owners: {
        Args: { p_building: string }
        Returns: {
          full_name: string
          profile_id: string
          units: string
        }[]
      }
      mark_overdue_invoices: { Args: never; Returns: number }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      peek_unit_invite: {
        Args: { p_token: string }
        Returns: {
          email: string
          expired: boolean
          expires_at: string
          invited_role: string
          used: boolean
        }[]
      }
      pm_add_empty_unit: {
        Args: { p_building_id: string; p_unit_number: string }
        Returns: string
      }
      pm_add_empty_units_bulk: {
        Args: { p_building_id: string; p_unit_numbers: string[] }
        Returns: {
          created: number
          skipped: number
        }[]
      }
      pm_bootstrap_company: {
        Args: { p_contact_email: string; p_cr_number: string; p_name: string }
        Returns: string
      }
      pm_generate_service_charges: {
        Args: { p_building_id: string; p_period_start: string }
        Returns: number
      }
      pm_import_unit_row: {
        Args: {
          p_area_sqm: number
          p_building_id: string
          p_lease_end: string
          p_lease_start: string
          p_moj_ref: string
          p_monthly_rent: number
          p_owner_cpr: string
          p_owner_full_name: string
          p_owner_iban: string
          p_owner_id: string
          p_owner_phone: string
          p_tenant_cpr: string
          p_tenant_full_name: string
          p_tenant_id: string
          p_tenant_phone: string
          p_unit_mode: string
          p_unit_number: string
        }
        Returns: Json
      }
      pm_invite_unit_owner: {
        Args: {
          p_email: string
          p_expires_days?: number
          p_full_name?: string
          p_phone?: string
          p_property_id: string
        }
        Returns: {
          id: string
          token: string
        }[]
      }
      pm_set_opening_balance: {
        Args: { p_amount: number; p_property: string }
        Returns: string
      }
      pm_verify_service_charge: {
        Args: { p_approve: boolean; p_invoice_id: string; p_remarks: string }
        Returns: undefined
      }
      promote_ticket_to_capex: {
        Args: { p_ticket_id: string }
        Returns: string
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      route_maintenance_ticket: {
        Args: { p_ticket_id: string }
        Returns: undefined
      }
      select_maintenance_quote: {
        Args: { p_quote_id: string }
        Returns: undefined
      }
      set_agm_voting_status: {
        Args: { p_meeting_id: string; p_status: string }
        Returns: undefined
      }
      tenant_claim_unit: { Args: { p_unit_key: string }; Returns: Json }
      vault_object_building: { Args: { p_name: string }; Returns: string }
      vendor_claim_invite: { Args: { p_code: string }; Returns: string }
    }
    Enums: {
      app_role:
        | "tenant"
        | "landlord"
        | "building_manager"
        | "vendor"
        | "super_admin"
      invoice_status: "pending" | "paid" | "unpaid" | "overdue"
      invoice_type: "rent" | "service_charge" | "utility"
      order_status:
        | "pending"
        | "completed"
        | "cancelled"
        | "approved"
        | "rejected"
        | "quoted"
        | "paid"
      property_status: "vacant" | "occupied" | "maintenance"
      receipt_status: "pending" | "approved" | "rejected"
      vendor_service_type:
        | "cleaning"
        | "car_wash"
        | "pet_care"
        | "maintenance"
        | "hvac"
        | "plumbing"
        | "electrical"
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
        "tenant",
        "landlord",
        "building_manager",
        "vendor",
        "super_admin",
      ],
      invoice_status: ["pending", "paid", "unpaid", "overdue"],
      invoice_type: ["rent", "service_charge", "utility"],
      order_status: [
        "pending",
        "completed",
        "cancelled",
        "approved",
        "rejected",
        "quoted",
        "paid",
      ],
      property_status: ["vacant", "occupied", "maintenance"],
      receipt_status: ["pending", "approved", "rejected"],
      vendor_service_type: [
        "cleaning",
        "car_wash",
        "pet_care",
        "maintenance",
        "hvac",
        "plumbing",
        "electrical",
      ],
    },
  },
} as const
