export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      assessment_results: {
        Row: {
          assessment_id: string
          graded_at: string | null
          graded_by: string | null
          id: string
          remarks: string | null
          score: number
          student_id: string
        }
        Insert: {
          assessment_id: string
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          remarks?: string | null
          score: number
          student_id: string
        }
        Update: {
          assessment_id?: string
          graded_at?: string | null
          graded_by?: string | null
          id?: string
          remarks?: string | null
          score?: number
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessment_results_assessment_id_fkey"
            columns: ["assessment_id"]
            isOneToOne: false
            referencedRelation: "assessments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_results_graded_by_fkey"
            columns: ["graded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_results_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessment_results_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      assessments: {
        Row: {
          assessment_date: string
          course_id: string
          created_at: string | null
          created_by: string | null
          form_url: string | null
          id: string
          max_score: number
          sheet_url: string | null
          title: string
        }
        Insert: {
          assessment_date: string
          course_id: string
          created_at?: string | null
          created_by?: string | null
          form_url?: string | null
          id?: string
          max_score: number
          sheet_url?: string | null
          title: string
        }
        Update: {
          assessment_date?: string
          course_id?: string
          created_at?: string | null
          created_by?: string | null
          form_url?: string | null
          id?: string
          max_score?: number
          sheet_url?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assessments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assessments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          course_id: string
          created_at: string | null
          id: string
          marked_by: string | null
          session_date: string
          status: string
          student_id: string
        }
        Insert: {
          course_id: string
          created_at?: string | null
          id?: string
          marked_by?: string | null
          session_date: string
          status: string
          student_id: string
        }
        Update: {
          course_id?: string
          created_at?: string | null
          id?: string
          marked_by?: string | null
          session_date?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string | null
          changed_by: string | null
          id: number
          new_values: Json | null
          old_values: Json | null
          record_id: string
          request_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          changed_at?: string | null
          changed_by?: string | null
          id?: number
          new_values?: Json | null
          old_values?: Json | null
          record_id: string
          request_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string | null
          changed_by?: string | null
          id?: number
          new_values?: Json | null
          old_values?: Json | null
          record_id?: string
          request_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_settings: {
        Row: {
          display_name: string
          id: string
          invoice_prefix: string
          legal_name: string
          short_name: string
          support_email: string
          tagline: string
          updated_at: string
          verify_base_url: string
          website_url: string
        }
        Insert: {
          display_name?: string
          id?: string
          invoice_prefix?: string
          legal_name?: string
          short_name?: string
          support_email?: string
          tagline?: string
          updated_at?: string
          verify_base_url?: string
          website_url?: string
        }
        Update: {
          display_name?: string
          id?: string
          invoice_prefix?: string
          legal_name?: string
          short_name?: string
          support_email?: string
          tagline?: string
          updated_at?: string
          verify_base_url?: string
          website_url?: string
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          closes_classes: boolean
          created_at: string
          created_by: string | null
          end_date: string
          half_day: boolean
          id: string
          kind: string
          note: string
          start_date: string
          title: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          closes_classes?: boolean
          created_at?: string
          created_by?: string | null
          end_date: string
          half_day?: boolean
          id?: string
          kind: string
          note?: string
          start_date: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          closes_classes?: boolean
          created_at?: string
          created_by?: string | null
          end_date?: string
          half_day?: boolean
          id?: string
          kind?: string
          note?: string
          start_date?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_weekly_off: {
        Row: {
          updated_at: string
          updated_by: string | null
          weekday: number
          weeks: number[] | null
        }
        Insert: {
          updated_at?: string
          updated_by?: string | null
          weekday: number
          weeks?: number[] | null
        }
        Update: {
          updated_at?: string
          updated_by?: string | null
          weekday?: number
          weeks?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_weekly_off_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      certificates: {
        Row: {
          certificate_id: string
          course_name: string
          custom_note: string | null
          director_name: string | null
          end_date: string | null
          enrolment_id: string | null
          id: string
          issue_date: string
          issued_at: string
          revoke_reason: string | null
          revoked_at: string | null
          revoked_by: string | null
          skills: string[]
          start_date: string | null
          student_id: string
          student_name: string
          student_register_id: number
          trainer_name: string | null
        }
        Insert: {
          certificate_id: string
          course_name: string
          custom_note?: string | null
          director_name?: string | null
          end_date?: string | null
          enrolment_id?: string | null
          id?: string
          issue_date?: string
          issued_at?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          skills?: string[]
          start_date?: string | null
          student_id: string
          student_name: string
          student_register_id: number
          trainer_name?: string | null
        }
        Update: {
          certificate_id?: string
          course_name?: string
          custom_note?: string | null
          director_name?: string | null
          end_date?: string | null
          enrolment_id?: string | null
          id?: string
          issue_date?: string
          issued_at?: string
          revoke_reason?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          skills?: string[]
          start_date?: string | null
          student_id?: string
          student_name?: string
          student_register_id?: number
          trainer_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "certificates_enrolment_fkey"
            columns: ["enrolment_id", "student_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id", "student_id"]
          },
          {
            foreignKeyName: "certificates_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "attendance_summary"
            referencedColumns: ["register_id"]
          },
          {
            foreignKeyName: "certificates_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["register_id"]
          },
          {
            foreignKeyName: "certificates_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["register_id"]
          },
        ]
      }
      course_categories: {
        Row: {
          created_at: string
          duration: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          duration: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      course_materials: {
        Row: {
          course_id: string
          created_at: string | null
          id: string
          storage_path: string
          title: string
          type: string
          uploaded_by: string | null
        }
        Insert: {
          course_id: string
          created_at?: string | null
          id?: string
          storage_path: string
          title: string
          type: string
          uploaded_by?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string | null
          id?: string
          storage_path?: string
          title?: string
          type?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_materials_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_materials_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      course_trainers: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          course_id: string
          trainer_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          course_id: string
          trainer_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          course_id?: string
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_trainers_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_trainers_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_trainers_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          category_id: string | null
          created_at: string
          description: string | null
          duration: string | null
          fee: number
          gst_inclusive: boolean
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          duration?: string | null
          fee?: number
          gst_inclusive?: boolean
          id: string
          name: string
          updated_at?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          description?: string | null
          duration?: string | null
          fee?: number
          gst_inclusive?: boolean
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "course_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_update_replies: {
        Row: {
          author_id: string | null
          author_name: string
          body: string
          created_at: string
          id: string
          update_id: string
        }
        Insert: {
          author_id?: string | null
          author_name: string
          body: string
          created_at?: string
          id?: string
          update_id: string
        }
        Update: {
          author_id?: string | null
          author_name?: string
          body?: string
          created_at?: string
          id?: string
          update_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_update_replies_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_update_replies_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "daily_updates"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_updates: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          acknowledged_by_name: string | null
          activity: Json
          blockers: string
          created_at: string
          done: string
          id: string
          next_plan: string
          status: string
          updated_at: string
          user_id: string
          work_date: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          acknowledged_by_name?: string | null
          activity?: Json
          blockers?: string
          created_at?: string
          done?: string
          id?: string
          next_plan?: string
          status?: string
          updated_at?: string
          user_id: string
          work_date: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          acknowledged_by_name?: string | null
          activity?: Json
          blockers?: string
          created_at?: string
          done?: string
          id?: string
          next_plan?: string
          status?: string
          updated_at?: string
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_updates_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_updates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      enrolments: {
        Row: {
          batch: string
          batch_end_date: string | null
          batch_end_manual: boolean
          batch_start_date: string | null
          class_days: number[]
          course_id: string
          created_at: string
          id: string
          paid: number
          student_id: string
          total: number
          updated_at: string
        }
        Insert: {
          batch: string
          batch_end_date?: string | null
          batch_end_manual?: boolean
          batch_start_date?: string | null
          class_days: number[]
          course_id: string
          created_at?: string
          id?: string
          paid?: number
          student_id: string
          total: number
          updated_at?: string
        }
        Update: {
          batch?: string
          batch_end_date?: string | null
          batch_end_manual?: boolean
          batch_start_date?: string | null
          class_days?: number[]
          course_id?: string
          created_at?: string
          id?: string
          paid?: number
          student_id?: string
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrolments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrolments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrolments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      gst_settings: {
        Row: {
          enabled: boolean
          gstin: string | null
          id: string
          rate: number
          updated_at: string
        }
        Insert: {
          enabled?: boolean
          gstin?: string | null
          id?: string
          rate?: number
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          gstin?: string | null
          id?: string
          rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      idempotency_keys: {
        Row: {
          actor_id: string
          created_at: string
          expires_at: string
          idempotency_key: string
          request_hash: string
          response: Json | null
        }
        Insert: {
          actor_id: string
          created_at?: string
          expires_at?: string
          idempotency_key: string
          request_hash: string
          response?: Json | null
        }
        Update: {
          actor_id?: string
          created_at?: string
          expires_at?: string
          idempotency_key?: string
          request_hash?: string
          response?: Json | null
        }
        Relationships: []
      }
      invite_codes: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          is_used: boolean
          recipient_email: string | null
          role: string
          used_at: string | null
          used_by_user_id: string | null
        }
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          is_used?: boolean
          recipient_email?: string | null
          role: string
          used_at?: string | null
          used_by_user_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          is_used?: boolean
          recipient_email?: string | null
          role?: string
          used_at?: string | null
          used_by_user_id?: string | null
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          notification_id: string
          read_at: string
          user_id: string
        }
        Insert: {
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          entity_id: string | null
          entity_type: string | null
          id: string
          link: string | null
          message: string
          recipient_role: string
          title: string
          type: string
          urgent: boolean
          user_id: string | null
        }
        Insert: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          link?: string | null
          message: string
          recipient_role?: string
          title: string
          type?: string
          urgent?: boolean
          user_id?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          link?: string | null
          message?: string
          recipient_role?: string
          title?: string
          type?: string
          urgent?: boolean
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_parts: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          payment_id: string
          position: number
          transaction_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method: string
          payment_id: string
          position: number
          transaction_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          payment_id?: string
          position?: number
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_parts_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cgst: number
          created_at: string
          custom_note: string | null
          enrolment_id: string | null
          grand_total: number | null
          gst_inclusive: boolean
          gst_rate: number
          id: string
          instance_number: number | null
          invoice: string
          method: string
          payment_date: string
          payment_type: string | null
          sgst: number
          student_id: string
          student_register_id: number
          taxable_value: number | null
          transaction_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cgst?: number
          created_at?: string
          custom_note?: string | null
          enrolment_id?: string | null
          grand_total?: number | null
          gst_inclusive?: boolean
          gst_rate?: number
          id: string
          instance_number?: number | null
          invoice: string
          method: string
          payment_date?: string
          payment_type?: string | null
          sgst?: number
          student_id: string
          student_register_id: number
          taxable_value?: number | null
          transaction_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cgst?: number
          created_at?: string
          custom_note?: string | null
          enrolment_id?: string | null
          grand_total?: number | null
          gst_inclusive?: boolean
          gst_rate?: number
          id?: string
          instance_number?: number | null
          invoice?: string
          method?: string
          payment_date?: string
          payment_type?: string | null
          sgst?: number
          student_id?: string
          student_register_id?: number
          taxable_value?: number | null
          transaction_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_enrolment_fkey"
            columns: ["enrolment_id", "student_id"]
            isOneToOne: false
            referencedRelation: "enrolments"
            referencedColumns: ["id", "student_id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "attendance_summary"
            referencedColumns: ["register_id"]
          },
          {
            foreignKeyName: "payments_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["register_id"]
          },
          {
            foreignKeyName: "payments_student_register_id_fkey"
            columns: ["student_register_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["register_id"]
          },
        ]
      }
      profiles: {
        Row: {
          contact_details: Json
          course_scope: string
          created_at: string | null
          disabled_at: string | null
          disabled_by: string | null
          full_name: string
          id: string
          metadata: Json
          removed_at: string | null
          removed_by: string | null
          role: string
        }
        Insert: {
          contact_details?: Json
          course_scope?: string
          created_at?: string | null
          disabled_at?: string | null
          disabled_by?: string | null
          full_name: string
          id: string
          metadata?: Json
          removed_at?: string | null
          removed_by?: string | null
          role?: string
        }
        Update: {
          contact_details?: Json
          course_scope?: string
          created_at?: string | null
          disabled_at?: string | null
          disabled_by?: string | null
          full_name?: string
          id?: string
          metadata?: Json
          removed_at?: string | null
          removed_by?: string | null
          role?: string
        }
        Relationships: []
      }
      signatories: {
        Row: {
          created_at: string
          document: string
          id: string
          image: string
          name: string
          position: number
        }
        Insert: {
          created_at?: string
          document: string
          id: string
          image: string
          name: string
          position?: number
        }
        Update: {
          created_at?: string
          document?: string
          id?: string
          image?: string
          name?: string
          position?: number
        }
        Relationships: []
      }
      skill_tags: {
        Row: {
          created_at: string
          id: string
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      students: {
        Row: {
          alt_phone: string | null
          area: string | null
          batch: string
          batch_end_date: string | null
          batch_end_manual: boolean
          batch_start_date: string | null
          city: string | null
          class_days: number[]
          comments: string | null
          country: string | null
          course: string
          created_at: string
          dob: string | null
          email: string | null
          gender: string | null
          id: string
          knowledge_tags: string[]
          lead_source: string | null
          marital_status: string | null
          name: string
          paid: number
          phone: string
          register_id: number
          state: string | null
          status: string
          total: number
          updated_at: string
        }
        Insert: {
          alt_phone?: string | null
          area?: string | null
          batch: string
          batch_end_date?: string | null
          batch_end_manual?: boolean
          batch_start_date?: string | null
          city?: string | null
          class_days?: number[]
          comments?: string | null
          country?: string | null
          course: string
          created_at?: string
          dob?: string | null
          email?: string | null
          gender?: string | null
          id?: string
          knowledge_tags?: string[]
          lead_source?: string | null
          marital_status?: string | null
          name: string
          paid?: number
          phone: string
          register_id?: number
          state?: string | null
          status?: string
          total: number
          updated_at?: string
        }
        Update: {
          alt_phone?: string | null
          area?: string | null
          batch?: string
          batch_end_date?: string | null
          batch_end_manual?: boolean
          batch_start_date?: string | null
          city?: string | null
          class_days?: number[]
          comments?: string | null
          country?: string | null
          course?: string
          created_at?: string
          dob?: string | null
          email?: string | null
          gender?: string | null
          id?: string
          knowledge_tags?: string[]
          lead_source?: string | null
          marital_status?: string | null
          name?: string
          paid?: number
          phone?: string
          register_id?: number
          state?: string | null
          status?: string
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      user_pinned_courses: {
        Row: {
          course_id: string
          pinned_at: string
          user_id: string
        }
        Insert: {
          course_id: string
          pinned_at?: string
          user_id: string
        }
        Update: {
          course_id?: string
          pinned_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_pinned_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_pinned_courses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_signatures: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          for_certificate: boolean
          for_invoice: boolean
          for_log_sheet: boolean
          height: number
          image: string
          profile_id: string
          status: string
          updated_at: string
          width: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          for_certificate?: boolean
          for_invoice?: boolean
          for_log_sheet?: boolean
          height: number
          image: string
          profile_id: string
          status?: string
          updated_at?: string
          width: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          for_certificate?: boolean
          for_invoice?: boolean
          for_log_sheet?: boolean
          height?: number
          image?: string
          profile_id?: string
          status?: string
          updated_at?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_signatures_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_signatures_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verifiable_documents: {
        Row: {
          doc_type: string
          id: string
          issued_at: string | null
          reference_id: string
          revoked_at: string | null
          status: string
          verification_code: string
        }
        Insert: {
          doc_type: string
          id?: string
          issued_at?: string | null
          reference_id: string
          revoked_at?: string | null
          status?: string
          verification_code: string
        }
        Update: {
          doc_type?: string
          id?: string
          issued_at?: string | null
          reference_id?: string
          revoked_at?: string | null
          status?: string
          verification_code?: string
        }
        Relationships: []
      }
    }
    Views: {
      attendance_course_summary: {
        Row: {
          attendance_percent: number | null
          course_id: string | null
          course_name: string | null
          present_sessions: number | null
          sessions: number | null
          students: number | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_summary: {
        Row: {
          attendance_percent: number | null
          course_id: string | null
          course_name: string | null
          present_sessions: number | null
          register_id: number | null
          sessions: number | null
          student_id: string | null
          student_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "student_ledger_mismatches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_ledger_mismatches: {
        Row: {
          id: string | null
          ledger_paid: number | null
          paid: number | null
          register_id: number | null
          status: string | null
          total: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      acknowledge_daily_update: { Args: { p_update_id: string }; Returns: Json }
      add_daily_update_reply: {
        Args: { p_body: string; p_update_id: string }
        Returns: Json
      }
      admin_cancel_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: Json
      }
      admin_change_profile_role: {
        Args: { p_role: string; p_user_id: string }
        Returns: undefined
      }
      admin_remove_user: { Args: { p_user_id: string }; Returns: undefined }
      admin_revoke_certificate: {
        Args: { p_certificate_uuid: string; p_reason: string }
        Returns: undefined
      }
      admin_set_course_scope: {
        Args: { p_scope: string; p_user_id: string }
        Returns: undefined
      }
      admin_set_user_disabled: {
        Args: { p_disabled: boolean; p_user_id: string }
        Returns: undefined
      }
      approve_signature: {
        Args: {
          p_for_certificate: boolean
          p_for_invoice: boolean
          p_for_log_sheet: boolean
          p_profile_id: string
        }
        Returns: undefined
      }
      assert_payment_parts_balance: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      batch_end_for: {
        Args: { p_class_days?: number[]; p_duration: string; p_start: string }
        Returns: string
      }
      can_access_assessment: {
        Args: { p_assessment_id: string }
        Returns: boolean
      }
      can_access_course: { Args: { p_course_id: string }; Returns: boolean }
      can_access_course_name: {
        Args: { p_course_name: string }
        Returns: boolean
      }
      can_access_material_object: {
        Args: { p_object_name: string }
        Returns: boolean
      }
      classes_closed_on: { Args: { p_date: string }; Returns: boolean }
      compute_payment_tax: {
        Args: { p_amount: number; p_inclusive: boolean; p_rate: number }
        Returns: {
          cgst: number
          sgst: number
        }[]
      }
      consume_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number }
        Returns: Json
      }
      create_student_with_payment: {
        Args: {
          p_initial_payment_amount: number
          p_initial_payment_date: string
          p_student: Json
          p_verification_code: string
        }
        Returns: Json
      }
      create_student_with_payment_idempotent: {
        Args: {
          p_idempotency_key: string
          p_initial_payment_amount: number
          p_initial_payment_date: string
          p_request_hash: string
          p_student: Json
          p_verification_code: string
        }
        Returns: Json
      }
      current_india_date: { Args: never; Returns: string }
      delete_calendar_event: { Args: { p_id: string }; Returns: undefined }
      get_app_readiness: {
        Args: { p_expected_migration: string }
        Returns: {
          current_migration: string
          migration_matches: boolean
        }[]
      }
      get_calendar: { Args: { p_from: string; p_to: string }; Returns: Json }
      get_class_closures: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      get_dashboard_summary: { Args: never; Returns: Json }
      get_dashboard_summary_for_period: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: Json
      }
      get_working_calendar: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      idempotency_begin: {
        Args: { p_actor: string; p_hash: string; p_key: string }
        Returns: Json
      }
      idempotency_finish: {
        Args: { p_actor: string; p_key: string; p_response: Json }
        Returns: undefined
      }
      india_today: { Args: never; Returns: string }
      is_current_user_admin: { Args: never; Returns: boolean }
      is_current_user_manager: { Args: never; Returns: boolean }
      is_current_user_team_member: { Args: never; Returns: boolean }
      is_working_day: { Args: { p_date: string }; Returns: boolean }
      issue_certificate: {
        Args: {
          p_custom_note: string
          p_director_name: string
          p_end_date: string
          p_issue_date: string
          p_skills: string[]
          p_start_date: string
          p_student_register_id: number
          p_trainer_name: string
          p_verification_code: string
        }
        Returns: Json
      }
      manager_courses: {
        Args: never
        Returns: {
          category_id: string | null
          created_at: string
          description: string | null
          duration: string | null
          fee: number
          gst_inclusive: boolean
          id: string
          name: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "courses"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      manager_students: {
        Args: never
        Returns: {
          alt_phone: string | null
          area: string | null
          batch: string
          batch_end_date: string | null
          batch_end_manual: boolean
          batch_start_date: string | null
          city: string | null
          class_days: number[]
          comments: string | null
          country: string | null
          course: string
          created_at: string
          dob: string | null
          email: string | null
          gender: string | null
          id: string
          knowledge_tags: string[]
          lead_source: string | null
          marital_status: string | null
          name: string
          paid: number
          phone: string
          register_id: number
          state: string | null
          status: string
          total: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "students"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_daily_activity: { Args: { p_work_date?: string }; Returns: Json }
      normalize_payment_method: { Args: { p_method: string }; Returns: string }
      ordinal_label: { Args: { p_n: number }; Returns: string }
      profile_display_names: {
        Args: { p_ids: string[] }
        Returns: {
          full_name: string
          id: string
          role: string
        }[]
      }
      public_verify_document: {
        Args: { p_code: string }
        Returns: {
          amount_paise: number
          course_name: string
          credential_id: string
          director_name: string
          document_type: string
          end_date: string
          invoice_number: string
          issue_date: string
          issuer_name: string
          skills: string[]
          start_date: string
          status: string
          student_name: string
          trainer_name: string
        }[]
      }
      public_verify_invoice: { Args: { p_code: string }; Returns: Json }
      record_payment: {
        Args: {
          p_amount: number
          p_custom_note: string
          p_method: string
          p_parts?: Json
          p_payment_date: string
          p_payment_type: string
          p_student_register_id: number
          p_transaction_id: string
          p_verification_code: string
        }
        Returns: Json
      }
      record_payment_idempotent: {
        Args: {
          p_amount: number
          p_custom_note: string
          p_idempotency_key: string
          p_method: string
          p_parts?: Json
          p_payment_date: string
          p_payment_type: string
          p_request_hash: string
          p_student_register_id: number
          p_transaction_id: string
          p_verification_code: string
        }
        Returns: Json
      }
      redeem_invite_code: {
        Args: { p_code: string; p_email: string; p_user_id: string }
        Returns: string
      }
      refresh_automatic_batch_ends: { Args: never; Returns: number }
      remove_signatory: { Args: { p_name: string }; Returns: undefined }
      remove_signature: { Args: { p_profile_id: string }; Returns: undefined }
      save_calendar_event: {
        Args: {
          p_closes_classes?: boolean
          p_end_date?: string
          p_half_day?: boolean
          p_id: string
          p_kind: string
          p_note?: string
          p_start_date: string
          p_title: string
          p_user_id?: string
        }
        Returns: Json
      }
      save_daily_update: {
        Args: {
          p_blockers?: string
          p_done: string
          p_next_plan?: string
          p_status: string
          p_work_date: string
        }
        Returns: Json
      }
      save_my_signature: {
        Args: { p_height: number; p_image: string; p_width: number }
        Returns: string
      }
      save_signatory: {
        Args: {
          p_for_certificate: boolean
          p_for_invoice: boolean
          p_image?: string
          p_name: string
        }
        Returns: undefined
      }
      send_daily_update_reminders: {
        Args: { p_work_date?: string }
        Returns: number
      }
      sync_student_paid_from_ledger: {
        Args: { p_student_id: string }
        Returns: undefined
      }
      team_directory: {
        Args: never
        Returns: {
          full_name: string
          id: string
          role: string
        }[]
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
    Enums: {},
  },
} as const

