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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          actor: string | null
          created_at: string
          details: string | null
          id: string
          module: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          created_at?: string
          details?: string | null
          id?: string
          module: string
          status?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          created_at?: string
          details?: string | null
          id?: string
          module?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          preferences: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          preferences?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          email: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          button_text: string | null
          button_url: string | null
          created_at: string
          id: string
          image_url: string | null
          message: string
          publish_date: string
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          button_text?: string | null
          button_url?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          message: string
          publish_date?: string
          status?: string
          title: string
        }
        Update: {
          button_text?: string | null
          button_url?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          message?: string
          publish_date?: string
          status?: string
          title?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string | null
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string | null
        }
        Relationships: []
      }
      bot_action_locks: {
        Row: {
          created_at: string
          lock_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          lock_key: string
        }
        Update: {
          created_at?: string
          lock_key?: string
        }
        Relationships: []
      }
      bot_alert_deliveries: {
        Row: {
          alert_id: string
          attempts: number
          chat_id: number
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          next_attempt_at: string
          profile_id: string
          sent_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          alert_id: string
          attempts?: number
          chat_id: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          profile_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          alert_id?: string
          attempts?: number
          chat_id?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          profile_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_alert_deliveries_alert_id_fkey"
            columns: ["alert_id"]
            isOneToOne: false
            referencedRelation: "bot_alerts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bot_alert_deliveries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_alerts: {
        Row: {
          audience: number
          created_at: string
          id: string
          image_url: string | null
          kind: string
          message: string
          product_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          audience?: number
          created_at?: string
          id?: string
          image_url?: string | null
          kind: string
          message: string
          product_id?: string | null
          source?: string
        }
        Update: {
          audience?: number
          created_at?: string
          id?: string
          image_url?: string | null
          kind?: string
          message?: string
          product_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_error_logs: {
        Row: {
          category: string
          context: string | null
          created_at: string
          id: string
          message: string
          telegram_user_id: number | null
        }
        ComputedFields: never
        Insert: {
          category: string
          context?: string | null
          created_at?: string
          id?: string
          message: string
          telegram_user_id?: number | null
        }
        Update: {
          category?: string
          context?: string | null
          created_at?: string
          id?: string
          message?: string
          telegram_user_id?: number | null
        }
        Relationships: []
      }
      bot_stock_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          processed_at: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          processed_at?: string | null
          product_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          processed_at?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_stock_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_awards: {
        Row: {
          awarded_at: string
          campaign_id: string
          credits_awarded: number
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          campaign_id: string
          credits_awarded: number
          id?: string
          user_id: string
        }
        Update: {
          awarded_at?: string
          campaign_id?: string
          credits_awarded?: number
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_awards_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_awards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          bonus_credits: number
          campaign_type: string
          conditions: string | null
          created_at: string
          description: string | null
          end_date: string | null
          id: string
          name: string
          start_date: string | null
          status: string
          target_referrals: number
        }
        ComputedFields: never
        Insert: {
          bonus_credits?: number
          campaign_type?: string
          conditions?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          name: string
          start_date?: string | null
          status?: string
          target_referrals?: number
        }
        Update: {
          bonus_credits?: number
          campaign_type?: string
          conditions?: string | null
          created_at?: string
          description?: string | null
          end_date?: string | null
          id?: string
          name?: string
          start_date?: string | null
          status?: string
          target_referrals?: number
        }
        Relationships: []
      }
      communities: {
        Row: {
          created_at: string
          display_order: number
          enabled: boolean
          icon: string | null
          id: string
          name: string
          platform: string
          telegram_chat_id: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          enabled?: boolean
          icon?: string | null
          id?: string
          name: string
          platform?: string
          telegram_chat_id?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          created_at?: string
          display_order?: number
          enabled?: boolean
          icon?: string | null
          id?: string
          name?: string
          platform?: string
          telegram_chat_id?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          transaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          transaction_type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          transaction_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      crm_customers: {
        Row: {
          country: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          telegram_user_id: number | null
          telegram_username: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          telegram_user_id?: number | null
          telegram_username?: string | null
          updated_at?: string
        }
        Update: {
          country?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          telegram_user_id?: number | null
          telegram_username?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      crm_deliveries: {
        Row: {
          created_at: string
          delivered_at: string | null
          details: string | null
          id: string
          method: string
          order_id: string
          order_item_id: string | null
          recipient: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delivered_at?: string | null
          details?: string | null
          id?: string
          method?: string
          order_id: string
          order_item_id?: string | null
          recipient?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          delivered_at?: string | null
          details?: string | null
          id?: string
          method?: string
          order_id?: string
          order_item_id?: string | null
          recipient?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_deliveries_order_item_id_fkey"
            columns: ["order_item_id"]
            isOneToOne: false
            referencedRelation: "crm_order_items"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_expenses: {
        Row: {
          amount: number
          batch_id: string | null
          category: string
          created_at: string
          currency: string
          description: string | null
          expense_date: string
          id: string
          order_id: string | null
          updated_at: string
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          batch_id?: string | null
          category: string
          created_at?: string
          currency?: string
          description?: string | null
          expense_date?: string
          id?: string
          order_id?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Update: {
          amount?: number
          batch_id?: string | null
          category?: string
          created_at?: string
          currency?: string
          description?: string | null
          expense_date?: string
          id?: string
          order_id?: string | null
          updated_at?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "crm_expenses_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "crm_inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_expenses_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_inventory_batches: {
        Row: {
          batch_code: string | null
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          notes: string | null
          product_id: string
          purchased_at: string
          quantity_remaining: number
          quantity_total: number
          supplier: string | null
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_code?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          notes?: string | null
          product_id: string
          purchased_at?: string
          quantity_remaining: number
          quantity_total: number
          supplier?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          batch_code?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          notes?: string | null
          product_id?: string
          purchased_at?: string
          quantity_remaining?: number
          quantity_total?: number
          supplier?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_inventory_batches_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_order_items: {
        Row: {
          batch_id: string | null
          created_at: string
          currency: string
          id: string
          line_cost: number | null
          line_total: number | null
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          unit_cost_price: number
          unit_sale_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          line_cost?: never
          line_total?: never
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          unit_cost_price: number
          unit_sale_price: number
          updated_at?: string
        }
        Update: {
          batch_id?: string | null
          created_at?: string
          currency?: string
          id?: string
          line_cost?: never
          line_total?: never
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          unit_cost_price?: number
          unit_sale_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_order_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "crm_inventory_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_orders: {
        Row: {
          created_at: string
          currency: string
          customer_id: string | null
          discount: number
          external_order_id: string | null
          id: string
          notes: string | null
          order_number: string
          ordered_at: string
          payment_status: string
          source: string | null
          status: string
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          customer_id?: string | null
          discount?: number
          external_order_id?: string | null
          id?: string
          notes?: string | null
          order_number?: string
          ordered_at?: string
          payment_status?: string
          source?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          customer_id?: string | null
          discount?: number
          external_order_id?: string | null
          id?: string
          notes?: string | null
          order_number?: string
          ordered_at?: string
          payment_status?: string
          source?: string | null
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          fee: number
          id: string
          method: string
          notes: string | null
          order_id: string
          paid_at: string | null
          reference: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          fee?: number
          id?: string
          method: string
          notes?: string | null
          order_id: string
          paid_at?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          fee?: number
          id?: string
          method?: string
          notes?: string | null
          order_id?: string
          paid_at?: string | null
          reference?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      crm_products: {
        Row: {
          active: boolean
          created_at: string
          currency: string
          default_cost_price: number
          default_sale_price: number
          description: string | null
          id: string
          last_synced_at: string | null
          name: string
          reseller_currency: string | null
          reseller_product_id: string | null
          reseller_stock: number | null
          sku: string | null
          updated_at: string
          wholesale_price: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          currency?: string
          default_cost_price?: number
          default_sale_price?: number
          description?: string | null
          id?: string
          last_synced_at?: string | null
          name: string
          reseller_currency?: string | null
          reseller_product_id?: string | null
          reseller_stock?: number | null
          sku?: string | null
          updated_at?: string
          wholesale_price?: number | null
        }
        Update: {
          active?: boolean
          created_at?: string
          currency?: string
          default_cost_price?: number
          default_sale_price?: number
          description?: string | null
          id?: string
          last_synced_at?: string | null
          name?: string
          reseller_currency?: string | null
          reseller_product_id?: string | null
          reseller_stock?: number | null
          sku?: string | null
          updated_at?: string
          wholesale_price?: number | null
        }
        Relationships: []
      }
      crm_refunds: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          order_id: string
          payment_id: string | null
          reason: string | null
          refunded_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          order_id: string
          payment_id?: string | null
          reason?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          order_id?: string
          payment_id?: string | null
          reason?: string | null
          refunded_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "crm_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "crm_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "crm_refunds_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "crm_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_runs: {
        Row: {
          error_count: number
          job_name: string
          last_error: string | null
          last_finished_at: string | null
          last_ok: boolean | null
          last_result: Json | null
          last_started_at: string | null
          run_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          error_count?: number
          job_name: string
          last_error?: string | null
          last_finished_at?: string | null
          last_ok?: boolean | null
          last_result?: Json | null
          last_started_at?: string | null
          run_count?: number
          updated_at?: string
        }
        Update: {
          error_count?: number
          job_name?: string
          last_error?: string | null
          last_finished_at?: string | null
          last_ok?: boolean | null
          last_result?: Json | null
          last_started_at?: string | null
          run_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_notices: {
        Row: {
          body: string
          created_at: string
          id: string
          order_id: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          order_id?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      extension_guide_pages: {
        Row: {
          body: string
          created_at: string
          display_order: number
          heading: string
          id: string
          published: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          display_order?: number
          heading: string
          id?: string
          published?: boolean
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          display_order?: number
          heading?: string
          id?: string
          published?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      fraud_flags: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fraud_flags_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_sync_runs: {
        Row: {
          added: number
          finished_at: string | null
          id: string
          message: string | null
          provider: string
          started_at: string
          status: string
          total: number
          trigger: string
          updated: number
        }
        ComputedFields: never
        Insert: {
          added?: number
          finished_at?: string | null
          id?: string
          message?: string | null
          provider: string
          started_at?: string
          status: string
          total?: number
          trigger?: string
          updated?: number
        }
        Update: {
          added?: number
          finished_at?: string | null
          id?: string
          message?: string | null
          provider?: string
          started_at?: string
          status?: string
          total?: number
          trigger?: string
          updated?: number
        }
        Relationships: []
      }
      license_credit_events: {
        Row: {
          balance_after: number
          created_at: string
          delta: number
          id: string
          license_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          balance_after: number
          created_at?: string
          delta: number
          id?: string
          license_id: string
          reason?: string
        }
        Update: {
          balance_after?: number
          created_at?: string
          delta?: number
          id?: string
          license_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_credit_events_license_id_fkey"
            columns: ["license_id"]
            isOneToOne: false
            referencedRelation: "licenses"
            referencedColumns: ["id"]
          },
        ]
      }
      license_inventory: {
        Row: {
          added_at: string
          created_at: string
          duration_days: number
          id: string
          license_key: string
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          created_at?: string
          duration_days: number
          id?: string
          license_key: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
        }
        Update: {
          added_at?: string
          created_at?: string
          duration_days?: number
          id?: string
          license_key?: string
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_inventory_redeemed_by_fkey"
            columns: ["redeemed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      license_redemptions: {
        Row: {
          credits_used: number
          duration_days: number
          id: string
          license_key: string
          redeemed_at: string
          reward_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          credits_used: number
          duration_days: number
          id?: string
          license_key: string
          redeemed_at?: string
          reward_name: string
          user_id: string
        }
        Update: {
          credits_used?: number
          duration_days?: number
          id?: string
          license_key?: string
          redeemed_at?: string
          reward_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "license_redemptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      licenses: {
        Row: {
          activated_at: string | null
          check_count: number
          created_at: string
          created_by: string | null
          credit_balance: number | null
          credit_total: number | null
          device_id: string | null
          duration_seconds: number | null
          expires_at: string | null
          id: string
          last_seen_at: string | null
          license_key: string
          note: string | null
          plan_days: number | null
          status: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          check_count?: number
          created_at?: string
          created_by?: string | null
          credit_balance?: number | null
          credit_total?: number | null
          device_id?: string | null
          duration_seconds?: number | null
          expires_at?: string | null
          id?: string
          last_seen_at?: string | null
          license_key: string
          note?: string | null
          plan_days?: number | null
          status?: string
        }
        Update: {
          activated_at?: string | null
          check_count?: number
          created_at?: string
          created_by?: string | null
          credit_balance?: number | null
          credit_total?: number | null
          device_id?: string | null
          duration_seconds?: number | null
          expires_at?: string | null
          id?: string
          last_seen_at?: string | null
          license_key?: string
          note?: string | null
          plan_days?: number | null
          status?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          read?: boolean
          title?: string
          user_id?: string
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
      payment_methods: {
        Row: {
          channel: string
          config: NonNullable<Json>
          created_at: string
          currency: string
          display_order: number
          enabled: boolean
          id: string
          instructions: string | null
          name: string
          network: string | null
          provider: string
          recipient: string | null
          recipient_label: string | null
          reference_label: string | null
          settlement_asset: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          config?: NonNullable<Json>
          created_at?: string
          currency?: string
          display_order?: number
          enabled?: boolean
          id?: string
          instructions?: string | null
          name: string
          network?: string | null
          provider?: string
          recipient?: string | null
          recipient_label?: string | null
          reference_label?: string | null
          settlement_asset?: string | null
          updated_at?: string
        }
        Update: {
          channel?: string
          config?: NonNullable<Json>
          created_at?: string
          currency?: string
          display_order?: number
          enabled?: boolean
          id?: string
          instructions?: string | null
          name?: string
          network?: string | null
          provider?: string
          recipient?: string | null
          recipient_label?: string | null
          reference_label?: string | null
          settlement_asset?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          enabled: boolean
          icon_url: string | null
          id: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          enabled?: boolean
          icon_url?: string | null
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          enabled?: boolean
          icon_url?: string | null
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_files: {
        Row: {
          created_at: string
          display_order: number
          enabled: boolean
          file_url: string | null
          id: string
          label: string
          product_id: string
          telegram_file_id: string | null
          version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          enabled?: boolean
          file_url?: string | null
          id?: string
          label: string
          product_id: string
          telegram_file_id?: string | null
          version?: string | null
        }
        Update: {
          created_at?: string
          display_order?: number
          enabled?: boolean
          file_url?: string | null
          id?: string
          label?: string
          product_id?: string
          telegram_file_id?: string | null
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_files_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_prices: {
        Row: {
          amount: number
          created_at: string
          credit_cost: number
          currency: string
          display_order: number
          duration_days: number | null
          enabled: boolean
          id: string
          label: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          credit_cost?: number
          currency?: string
          display_order?: number
          duration_days?: number | null
          enabled?: boolean
          id?: string
          label: string
          product_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          credit_cost?: number
          currency?: string
          display_order?: number
          duration_days?: number | null
          enabled?: boolean
          id?: string
          label?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_prices_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_reviews: {
        Row: {
          created_at: string
          id: string
          order_id: string
          product_id: string
          profile_id: string
          rating: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          product_id: string
          profile_id: string
          rating: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          product_id?: string
          profile_id?: string
          rating?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_stock_alerts: {
        Row: {
          created_at: string
          id: string
          notified_at: string | null
          notify_pending_at: string | null
          product_id: string
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          notified_at?: string | null
          notify_pending_at?: string | null
          product_id: string
          profile_id: string
        }
        Update: {
          created_at?: string
          id?: string
          notified_at?: string | null
          notify_pending_at?: string | null
          product_id?: string
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_stock_alerts_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_stock_alerts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          activation_method: string | null
          activation_steps: NonNullable<Json>
          availability: string
          banner_url: string | null
          category_id: string | null
          created_at: string
          credit_cost: number
          credits_per_interval: number | null
          currency: string
          delivery_method: string
          delivery_time: string | null
          description: string | null
          display_order: number
          download_file_path: string | null
          download_url: string | null
          duration_label: string | null
          emoji: string | null
          extra_sections: NonNullable<Json>
          featured: boolean
          features: NonNullable<Json>
          giveaway_enabled: boolean
          hidden_as_duplicate: boolean
          icon_url: string | null
          id: string
          image_auto_attempted_at: string | null
          image_url: string | null
          important_notes: NonNullable<Json>
          installation_guide_url: string | null
          installation_instructions: string | null
          is_free: boolean
          license_required: boolean
          logo_url: string | null
          margin_override: number | null
          markup_fixed: number | null
          markup_fixed_inr: number | null
          match_override: string | null
          max_per_order: number
          min_per_order: number
          name: string
          own_stock: boolean
          price: number
          price_inr: number | null
          price_stars: number | null
          price_usdt: number | null
          private_delivery_notes: string | null
          product_type: string
          referral_required: boolean
          renewal_interval: string | null
          replacement_policy: string | null
          requirements: NonNullable<Json>
          requires_buyer_email: boolean
          reseller_product_id: string | null
          review_pending: boolean
          shop_order: number
          shop_published: boolean
          short_description: string | null
          short_name: string | null
          slug: string | null
          status: string
          stock_mode: string
          stock_quantity: number | null
          supplier_content_locked: boolean
          supplier_original_description: string | null
          supplier_removed: boolean
          telegram_image_file_id: string | null
          telegram_image_source: string | null
          terms: string | null
          tutorial_url: string | null
          updated_at: string
          warranty_label: string | null
        }
        ComputedFields: never
        Insert: {
          activation_method?: string | null
          activation_steps?: NonNullable<Json>
          availability?: string
          banner_url?: string | null
          category_id?: string | null
          created_at?: string
          credit_cost?: number
          credits_per_interval?: number | null
          currency?: string
          delivery_method?: string
          delivery_time?: string | null
          description?: string | null
          display_order?: number
          download_file_path?: string | null
          download_url?: string | null
          duration_label?: string | null
          emoji?: string | null
          extra_sections?: NonNullable<Json>
          featured?: boolean
          features?: NonNullable<Json>
          giveaway_enabled?: boolean
          hidden_as_duplicate?: boolean
          icon_url?: string | null
          id?: string
          image_auto_attempted_at?: string | null
          image_url?: string | null
          important_notes?: NonNullable<Json>
          installation_guide_url?: string | null
          installation_instructions?: string | null
          is_free?: boolean
          license_required?: boolean
          logo_url?: string | null
          margin_override?: number | null
          markup_fixed?: number | null
          markup_fixed_inr?: number | null
          match_override?: string | null
          max_per_order?: number
          min_per_order?: number
          name: string
          own_stock?: boolean
          price?: number
          price_inr?: number | null
          price_stars?: number | null
          price_usdt?: number | null
          private_delivery_notes?: string | null
          product_type?: string
          referral_required?: boolean
          renewal_interval?: string | null
          replacement_policy?: string | null
          requirements?: NonNullable<Json>
          requires_buyer_email?: boolean
          reseller_product_id?: string | null
          review_pending?: boolean
          shop_order?: number
          shop_published?: boolean
          short_description?: string | null
          short_name?: string | null
          slug?: string | null
          status?: string
          stock_mode?: string
          stock_quantity?: number | null
          supplier_content_locked?: boolean
          supplier_original_description?: string | null
          supplier_removed?: boolean
          telegram_image_file_id?: string | null
          telegram_image_source?: string | null
          terms?: string | null
          tutorial_url?: string | null
          updated_at?: string
          warranty_label?: string | null
        }
        Update: {
          activation_method?: string | null
          activation_steps?: NonNullable<Json>
          availability?: string
          banner_url?: string | null
          category_id?: string | null
          created_at?: string
          credit_cost?: number
          credits_per_interval?: number | null
          currency?: string
          delivery_method?: string
          delivery_time?: string | null
          description?: string | null
          display_order?: number
          download_file_path?: string | null
          download_url?: string | null
          duration_label?: string | null
          emoji?: string | null
          extra_sections?: NonNullable<Json>
          featured?: boolean
          features?: NonNullable<Json>
          giveaway_enabled?: boolean
          hidden_as_duplicate?: boolean
          icon_url?: string | null
          id?: string
          image_auto_attempted_at?: string | null
          image_url?: string | null
          important_notes?: NonNullable<Json>
          installation_guide_url?: string | null
          installation_instructions?: string | null
          is_free?: boolean
          license_required?: boolean
          logo_url?: string | null
          margin_override?: number | null
          markup_fixed?: number | null
          markup_fixed_inr?: number | null
          match_override?: string | null
          max_per_order?: number
          min_per_order?: number
          name?: string
          own_stock?: boolean
          price?: number
          price_inr?: number | null
          price_stars?: number | null
          price_usdt?: number | null
          private_delivery_notes?: string | null
          product_type?: string
          referral_required?: boolean
          renewal_interval?: string | null
          replacement_policy?: string | null
          requirements?: NonNullable<Json>
          requires_buyer_email?: boolean
          reseller_product_id?: string | null
          review_pending?: boolean
          shop_order?: number
          shop_published?: boolean
          short_description?: string | null
          short_name?: string | null
          slug?: string | null
          status?: string
          stock_mode?: string
          stock_quantity?: number | null
          supplier_content_locked?: boolean
          supplier_original_description?: string | null
          supplier_removed?: boolean
          telegram_image_file_id?: string | null
          telegram_image_source?: string | null
          terms?: string | null
          tutorial_url?: string | null
          updated_at?: string
          warranty_label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bot_blocked_at: string | null
          country_code: string | null
          created_at: string
          credits_available: number
          credits_earned: number
          credits_spent: number
          display_currency: string | null
          first_name: string | null
          id: string
          language_code: string | null
          last_name: string | null
          member_number: number | null
          promo_opt_out: boolean
          referral_code: string
          referred_by: string | null
          status: string
          telegram_user_id: number
          telegram_username: string | null
          updated_at: string
          web_token: string
        }
        ComputedFields: never
        Insert: {
          bot_blocked_at?: string | null
          country_code?: string | null
          created_at?: string
          credits_available?: number
          credits_earned?: number
          credits_spent?: number
          display_currency?: string | null
          first_name?: string | null
          id?: string
          language_code?: string | null
          last_name?: string | null
          member_number?: number | null
          promo_opt_out?: boolean
          referral_code: string
          referred_by?: string | null
          status?: string
          telegram_user_id: number
          telegram_username?: string | null
          updated_at?: string
          web_token?: string
        }
        Update: {
          bot_blocked_at?: string | null
          country_code?: string | null
          created_at?: string
          credits_available?: number
          credits_earned?: number
          credits_spent?: number
          display_currency?: string | null
          first_name?: string | null
          id?: string
          language_code?: string | null
          last_name?: string | null
          member_number?: number | null
          promo_opt_out?: boolean
          referral_code?: string
          referred_by?: string | null
          status?: string
          telegram_user_id?: number
          telegram_username?: string | null
          updated_at?: string
          web_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_referred_by_fkey"
            columns: ["referred_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          credit_awarded: boolean
          id: string
          referred_user_id: string
          referrer_id: string
          status: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_awarded?: boolean
          id?: string
          referred_user_id: string
          referrer_id: string
          status?: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          credit_awarded?: boolean
          id?: string
          referred_user_id?: string
          referrer_id?: string
          status?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_user_id_fkey"
            columns: ["referred_user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reseller_feeds: {
        Row: {
          created_at: string
          feed_url: string
          id: string
          key_cipher: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feed_url: string
          id: string
          key_cipher?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          feed_url?: string
          id?: string
          key_cipher?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      reseller_notice_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          new_inr: number | null
          new_usd: number | null
          old_inr: number | null
          old_usd: number | null
          processed_at: string | null
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          new_inr?: number | null
          new_usd?: number | null
          old_inr?: number | null
          old_usd?: number | null
          processed_at?: string | null
          product_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          new_inr?: number | null
          new_usd?: number | null
          old_inr?: number | null
          old_usd?: number | null
          processed_at?: string | null
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reseller_notice_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          created_at: string
          credit_cost: number
          description: string | null
          display_order: number
          duration_days: number
          enabled: boolean
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_cost: number
          description?: string | null
          display_order?: number
          duration_days: number
          enabled?: boolean
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          credit_cost?: number
          description?: string | null
          display_order?: number
          duration_days?: number
          enabled?: boolean
          id?: string
          name?: string
        }
        Relationships: []
      }
      shop_bot_cart_requests: {
        Row: {
          created_at: string
          profile_id: string
          request_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          profile_id: string
          request_key: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          request_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_bot_cart_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_bot_carts: {
        Row: {
          checkout_key: string
          items: NonNullable<Json>
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checkout_key?: string
          items?: NonNullable<Json>
          profile_id: string
          updated_at?: string
        }
        Update: {
          checkout_key?: string
          items?: NonNullable<Json>
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_bot_carts_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_bot_coupon_choices: {
        Row: {
          code: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_bot_sessions: {
        Row: {
          data: NonNullable<Json>
          profile_id: string
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          profile_id: string
          state: string
          updated_at?: string
        }
        Update: {
          data?: NonNullable<Json>
          profile_id?: string
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_bot_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_broadcast_campaigns: {
        Row: {
          channel_chat_id: string | null
          coupon_id: string | null
          created_at: string
          id: string
          kind: string
          last_run_at: string | null
          message: string
          name: string
          next_run_at: string
          product_id: string | null
          repeat_interval: string
          schedule_at: string
          status: string
          target: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          channel_chat_id?: string | null
          coupon_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          last_run_at?: string | null
          message?: string
          name: string
          next_run_at?: string
          product_id?: string | null
          repeat_interval?: string
          schedule_at?: string
          status?: string
          target?: string
          updated_at?: string
        }
        Update: {
          channel_chat_id?: string | null
          coupon_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          last_run_at?: string | null
          message?: string
          name?: string
          next_run_at?: string
          product_id?: string | null
          repeat_interval?: string
          schedule_at?: string
          status?: string
          target?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_broadcast_campaigns_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "shop_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_broadcast_campaigns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_broadcast_deliveries: {
        Row: {
          attempts: number
          campaign_id: string
          created_at: string
          dedupe_key: string
          id: string
          last_error: string | null
          message: string
          next_attempt_at: string
          profile_id: string | null
          scheduled_for: string
          sent_at: string | null
          status: string
          target_chat_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          created_at?: string
          dedupe_key: string
          id?: string
          last_error?: string | null
          message: string
          next_attempt_at?: string
          profile_id?: string | null
          scheduled_for: string
          sent_at?: string | null
          status?: string
          target_chat_id: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          created_at?: string
          dedupe_key?: string
          id?: string
          last_error?: string | null
          message?: string
          next_attempt_at?: string
          profile_id?: string | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          target_chat_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_broadcast_deliveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "shop_broadcast_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_broadcast_deliveries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_coupon_redemptions: {
        Row: {
          amount: number
          coupon_id: string
          created_at: string
          currency: string
          customer_key: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          coupon_id: string
          created_at?: string
          currency: string
          customer_key: string
          id?: string
          order_id: string
        }
        Update: {
          amount?: number
          coupon_id?: string
          created_at?: string
          currency?: string
          customer_key?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "shop_coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_coupons: {
        Row: {
          active: boolean
          aliases: string[]
          channels: string[]
          code: string
          created_at: string
          description: string | null
          discount_type: string
          ends_at: string | null
          id: string
          max_discount_usd: number | null
          max_total_uses: number | null
          min_order_usd: number
          per_customer_limit: number | null
          product_ids: string[]
          starts_at: string | null
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          aliases?: string[]
          channels?: string[]
          code: string
          created_at?: string
          description?: string | null
          discount_type?: string
          ends_at?: string | null
          id?: string
          max_discount_usd?: number | null
          max_total_uses?: number | null
          min_order_usd?: number
          per_customer_limit?: number | null
          product_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          value: number
        }
        Update: {
          active?: boolean
          aliases?: string[]
          channels?: string[]
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          ends_at?: string | null
          id?: string
          max_discount_usd?: number | null
          max_total_uses?: number | null
          min_order_usd?: number
          per_customer_limit?: number | null
          product_ids?: string[]
          starts_at?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      shop_crm_action_requests: {
        Row: {
          action: string
          created_at: string
          http_status: number | null
          request_key: string
          response: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          http_status?: number | null
          request_key: string
          response?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          action?: string
          created_at?: string
          http_status?: number | null
          request_key?: string
          response?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_crm_entity_outbox: {
        Row: {
          attempts: number
          claim_token: string | null
          created_at: string
          entity: string
          external_id: string
          id: string
          last_error: string | null
          locked_until: string | null
          payload: NonNullable<Json>
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claim_token?: string | null
          created_at?: string
          entity: string
          external_id: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          payload: NonNullable<Json>
          sent_at?: string | null
        }
        Update: {
          attempts?: number
          claim_token?: string | null
          created_at?: string
          entity?: string
          external_id?: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          payload?: NonNullable<Json>
          sent_at?: string | null
        }
        Relationships: []
      }
      shop_crm_outbox: {
        Row: {
          attempts: number
          claim_token: string | null
          created_at: string
          id: string
          last_error: string | null
          locked_until: string | null
          order_id: string
          payload: Json | null
          sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claim_token?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          order_id: string
          payload?: Json | null
          sent_at?: string | null
        }
        Update: {
          attempts?: number
          claim_token?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          locked_until?: string | null
          order_id?: string
          payload?: Json | null
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_crm_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_cron_jobs: {
        Row: {
          job_id: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          job_id: number
          name: string
          updated_at?: string
        }
        Update: {
          job_id?: number
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_customer_accounts: {
        Row: {
          country_code: string | null
          created_at: string
          email: string | null
          first_name: string | null
          last_name: string | null
          linked_at: string | null
          linked_telegram_user_id: number | null
          member_number: number
          middle_name: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          last_name?: string | null
          linked_at?: string | null
          linked_telegram_user_id?: number | null
          member_number?: number
          middle_name?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          country_code?: string | null
          created_at?: string
          email?: string | null
          first_name?: string | null
          last_name?: string | null
          linked_at?: string | null
          linked_telegram_user_id?: number | null
          member_number?: number
          middle_name?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      shop_delivery_jobs: {
        Row: {
          attempts: number
          channel: string
          created_at: string
          id: string
          idempotency_key: string | null
          kind: string | null
          last_error: string | null
          next_attempt_at: string | null
          order_id: string
          payload: NonNullable<Json>
          sent_at: string | null
          status: string
          target: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string | null
          last_error?: string | null
          next_attempt_at?: string | null
          order_id: string
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          target?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: string
          created_at?: string
          id?: string
          idempotency_key?: string | null
          kind?: string | null
          last_error?: string | null
          next_attempt_at?: string | null
          order_id?: string
          payload?: NonNullable<Json>
          sent_at?: string | null
          status?: string
          target?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_delivery_jobs_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_fulfillments: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          kind: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          order_id: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_inventory_items: {
        Row: {
          assigned_at: string | null
          content: string
          created_at: string
          id: string
          order_id: string | null
          product_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          content: string
          created_at?: string
          id?: string
          order_id?: string | null
          product_id: string
          status?: string
        }
        Update: {
          assigned_at?: string | null
          content?: string
          created_at?: string
          id?: string
          order_id?: string | null
          product_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_inventory_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_inventory_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_order_events: {
        Row: {
          actor: string | null
          created_at: string
          details: string | null
          event: string
          id: string
          order_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          created_at?: string
          details?: string | null
          event: string
          id?: string
          order_id: string
        }
        Update: {
          actor?: string | null
          created_at?: string
          details?: string | null
          event?: string
          id?: string
          order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_order_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_order_items: {
        Row: {
          created_at: string
          currency: string
          delivery_email: string | null
          id: string
          line_total: number | null
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          snapshot: NonNullable<Json>
          unit_price: number | null
          unit_stars: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          delivery_email?: string | null
          id?: string
          line_total?: number | null
          order_id: string
          product_id?: string | null
          product_name: string
          quantity?: number
          snapshot?: NonNullable<Json>
          unit_price?: number | null
          unit_stars?: number | null
        }
        Update: {
          created_at?: string
          currency?: string
          delivery_email?: string | null
          id?: string
          line_total?: number | null
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          snapshot?: NonNullable<Json>
          unit_price?: number | null
          unit_stars?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "shop_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_orders: {
        Row: {
          activation_email: string | null
          approved_by: string | null
          channel: string
          checkout_key: string | null
          confirmed_at: string | null
          coupon_code: string | null
          created_at: string
          currency: string
          customer_external_id: string | null
          customer_first_seen_at: string | null
          customer_name: string | null
          customer_user_id: string | null
          delayed_at: string | null
          delivered_at: string | null
          delivery_emails: string | null
          discount: number
          email_body: string | null
          email_confirmed_at: string | null
          email_draft_generated_at: string | null
          email_subject: string | null
          expires_at: string | null
          id: string
          info_request: string | null
          order_number: string
          payment_evidence_url: string | null
          payment_method_id: string | null
          payment_method_name: string | null
          payment_network: string | null
          payment_recipient: string | null
          payment_reference: string | null
          profile_id: string | null
          reject_reason: string | null
          rejected_at: string | null
          review_alert_sent_at: string | null
          review_notes: string | null
          reviewed_at: string | null
          stars_total: number | null
          status: string
          stock_consumed: boolean
          stock_reserved: boolean
          submitted_at: string | null
          subtotal: number | null
          telegram_charge_id: string | null
          telegram_user_id: number | null
          total: number | null
          updated_at: string
          shop_order_crm_eligible: boolean | null
        }
        ComputedFields: "shop_order_crm_eligible"
        Insert: {
          activation_email?: string | null
          approved_by?: string | null
          channel?: string
          checkout_key?: string | null
          confirmed_at?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_external_id?: string | null
          customer_first_seen_at?: string | null
          customer_name?: string | null
          customer_user_id?: string | null
          delayed_at?: string | null
          delivered_at?: string | null
          delivery_emails?: string | null
          discount?: number
          email_body?: string | null
          email_confirmed_at?: string | null
          email_draft_generated_at?: string | null
          email_subject?: string | null
          expires_at?: string | null
          id?: string
          info_request?: string | null
          order_number?: string
          payment_evidence_url?: string | null
          payment_method_id?: string | null
          payment_method_name?: string | null
          payment_network?: string | null
          payment_recipient?: string | null
          payment_reference?: string | null
          profile_id?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          review_alert_sent_at?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          stars_total?: number | null
          status?: string
          stock_consumed?: boolean
          stock_reserved?: boolean
          submitted_at?: string | null
          subtotal?: number | null
          telegram_charge_id?: string | null
          telegram_user_id?: number | null
          total?: number | null
          updated_at?: string
        }
        Update: {
          activation_email?: string | null
          approved_by?: string | null
          channel?: string
          checkout_key?: string | null
          confirmed_at?: string | null
          coupon_code?: string | null
          created_at?: string
          currency?: string
          customer_external_id?: string | null
          customer_first_seen_at?: string | null
          customer_name?: string | null
          customer_user_id?: string | null
          delayed_at?: string | null
          delivered_at?: string | null
          delivery_emails?: string | null
          discount?: number
          email_body?: string | null
          email_confirmed_at?: string | null
          email_draft_generated_at?: string | null
          email_subject?: string | null
          expires_at?: string | null
          id?: string
          info_request?: string | null
          order_number?: string
          payment_evidence_url?: string | null
          payment_method_id?: string | null
          payment_method_name?: string | null
          payment_network?: string | null
          payment_recipient?: string | null
          payment_reference?: string | null
          profile_id?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          review_alert_sent_at?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          stars_total?: number | null
          status?: string
          stock_consumed?: boolean
          stock_reserved?: boolean
          submitted_at?: string | null
          subtotal?: number | null
          telegram_charge_id?: string | null
          telegram_user_id?: number | null
          total?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_orders_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_orders_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_webhook_work: {
        Row: {
          attempts: number
          claim_token: string | null
          locked_until: string
          status: string
          update_id: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claim_token?: string | null
          locked_until?: string
          status?: string
          update_id: number
          updated_at?: string
        }
        Update: {
          attempts?: number
          claim_token?: string | null
          locked_until?: string
          status?: string
          update_id?: number
          updated_at?: string
        }
        Relationships: []
      }
      social_tasks: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          enabled: boolean
          id: string
          name: string
          platform: string
          required: boolean
          telegram_chat_id: string | null
          url: string | null
          verification_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          enabled?: boolean
          id?: string
          name: string
          platform: string
          required?: boolean
          telegram_chat_id?: string | null
          url?: string | null
          verification_type?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          enabled?: boolean
          id?: string
          name?: string
          platform?: string
          required?: boolean
          telegram_chat_id?: string | null
          url?: string | null
          verification_type?: string
        }
        Relationships: []
      }
      store_offers: {
        Row: {
          badge: string | null
          created_at: string
          cta_text: string
          cta_url: string | null
          description: string | null
          ends_at: string | null
          featured: boolean
          headline: string | null
          id: string
          image_url: string | null
          priority: number
          product_id: string | null
          source: string
          starts_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          created_at?: string
          cta_text?: string
          cta_url?: string | null
          description?: string | null
          ends_at?: string | null
          featured?: boolean
          headline?: string | null
          id?: string
          image_url?: string | null
          priority?: number
          product_id?: string | null
          source?: string
          starts_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          badge?: string | null
          created_at?: string
          cta_text?: string
          cta_url?: string | null
          description?: string | null
          ends_at?: string | null
          featured?: boolean
          headline?: string | null
          id?: string
          image_url?: string | null
          priority?: number
          product_id?: string | null
          source?: string
          starts_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_offers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      task_completions: {
        Row: {
          completed: boolean
          completed_at: string | null
          id: string
          task_id: string
          user_id: string
          verification_method: string
          verification_status: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          id?: string
          task_id: string
          user_id: string
          verification_method?: string
          verification_status?: string
          verified_at?: string | null
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          id?: string
          task_id?: string
          user_id?: string
          verification_method?: string
          verification_status?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_completions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "social_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_processed_updates: {
        Row: {
          processed_at: string
          update_id: number
        }
        ComputedFields: never
        Insert: {
          processed_at?: string
          update_id: number
        }
        Update: {
          processed_at?: string
          update_id?: number
        }
        Relationships: []
      }
      wallet_topup_requests: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          credit_usd: number | null
          currency: string
          evidence_url: string | null
          id: string
          method: string
          network: string | null
          profile_id: string
          recipient_used: string
          reference: string | null
          reviewed_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          credit_usd?: number | null
          currency: string
          evidence_url?: string | null
          id?: string
          method: string
          network?: string | null
          profile_id: string
          recipient_used: string
          reference?: string | null
          reviewed_at?: string | null
          status?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          credit_usd?: number | null
          currency?: string
          evidence_url?: string | null
          id?: string
          method?: string
          network?: string | null
          profile_id?: string
          recipient_used?: string
          reference?: string | null
          reviewed_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topup_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_topup_sessions: {
        Row: {
          amount: number | null
          method_id: string
          profile_id: string
          reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          method_id: string
          profile_id: string
          reference?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number | null
          method_id?: string
          profile_id?: string
          reference?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topup_sessions_method_id_fkey"
            columns: ["method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_topup_sessions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          actor: string
          amount_usd: number
          balance_after: number
          created_at: string
          id: string
          kind: string
          note: string | null
          order_id: string | null
          profile_id: string
        }
        ComputedFields: never
        Insert: {
          actor?: string
          amount_usd: number
          balance_after: number
          created_at?: string
          id?: string
          kind: string
          note?: string | null
          order_id?: string | null
          profile_id: string
        }
        Update: {
          actor?: string
          amount_usd?: number
          balance_after?: number
          created_at?: string
          id?: string
          kind?: string
          note?: string | null
          order_id?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "shop_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance_usd: number
          created_at: string
          profile_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_usd?: number
          created_at?: string
          profile_id: string
          updated_at?: string
        }
        Update: {
          balance_usd?: number
          created_at?: string
          profile_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_verified_profile: {
        Args: { _user_id: string }
        Returns: {
          activated: boolean
          referral_awarded: boolean
        }[]
      }
      admin_product_order_sources: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      award_referral: { Args: { _referred_user_id: string }; Returns: boolean }
      bot_alert_claim: {
        Args: { _limit: number }
        Returns: {
          chat_id: number
          delivery_id: string
          image_url: string
          kind: string
          message: string
          product_id: string
          profile_id: string
        }[]
      }
      bot_alert_enqueue: {
        Args: {
          _image_url: string
          _kind: string
          _message: string
          _not_before: string
          _product_id: string
          _source: string
        }
        Returns: Json
      }
      bot_alert_expire_stale: { Args: { _hours: number }; Returns: number }
      bot_alert_summary: {
        Args: { _limit: number }
        Returns: {
          audience: number
          created_at: string
          due: number
          failed: number
          id: string
          kind: string
          message: string
          product_id: string
          sent: number
          source: string
          waiting: number
        }[]
      }
      bot_buyer_stats: { Args: { _profile_id: string }; Returns: Json }
      complete_reseller_notice: {
        Args: { _event_id: string; _image: string; _message: string }
        Returns: boolean
      }
      crm_record_sale: {
        Args: {
          _currency: string
          _customer_id: string
          _new_customer_name: string
          _notes: string
          _paid: boolean
          _payment_fee: number
          _payment_method: string
          _product_id: string
          _quantity: number
          _source: string
          _unit_price: number
        }
        Returns: string
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      license_adjust_credits: {
        Args: { p_delta: number; p_license_id: string; p_reason: string }
        Returns: Json
      }
      product_public_stats: {
        Args: { _product_ids: string[] }
        Returns: {
          product_id: string
          rating_avg: number
          rating_count: number
          sold: number
        }[]
      }
      redeem_reward: {
        Args: { _generated_key: string; _reward_id: string; _user_id: string }
        Returns: {
          credits_used: number
          duration_days: number
          license_key: string
          reward_name: string
        }[]
      }
      reject_referral: { Args: { _referral_id: string }; Returns: boolean }
      require_admin: { Args: { _user_id: string }; Returns: boolean }
      shop_admin_wallet_deduct: {
        Args: { _amount: number; _note: string; _profile: string }
        Returns: boolean
      }
      shop_assign_inventory: { Args: { _order: string }; Returns: number }
      shop_bot_cart_change: {
        Args: {
          _add: boolean
          _product: string
          _profile: string
          _quantity: number
          _request: string
        }
        Returns: Json
      }
      shop_cancel_atomic: {
        Args: { _actor: string; _id: string; _reason: string; _status: string }
        Returns: boolean
      }
      shop_checkout_bot_cart: {
        Args: {
          _coupon?: string
          _create?: boolean
          _key: string
          _method: string
          _profile: string
        }
        Returns: Json
      }
      shop_checkout_cart: {
        Args: { _create?: boolean; _input: Json }
        Returns: Json
      }
      shop_claim_crm_entities: {
        Args: { _token: string }
        Returns: {
          attempts: number
          claim_token: string | null
          created_at: string
          entity: string
          external_id: string
          id: string
          last_error: string | null
          locked_until: string | null
          payload: NonNullable<Json>
          sent_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "shop_crm_entity_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      shop_claim_crm_outbox: {
        Args: { _token: string }
        Returns: {
          attempts: number
          claim_token: string | null
          created_at: string
          id: string
          last_error: string | null
          locked_until: string | null
          order_id: string
          payload: Json | null
          sent_at: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "shop_crm_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      shop_claim_webhook:
        | { Args: { _id: number }; Returns: boolean }
        | { Args: { _id: number; _token: string }; Returns: string }
      shop_coupon_evaluate: {
        Args: {
          _channel: string
          _code: string
          _currency: string
          _customer_key: string
          _lock?: boolean
          _product_id: string
          _subtotal: number
        }
        Returns: Json
      }
      shop_create_order_atomic: { Args: { _input: Json }; Returns: Json }
      shop_crm_customer_id: {
        Args: {
          _customer: string
          _emails: string
          _profile: string
          _telegram: number
        }
        Returns: string
      }
      shop_crm_order_snapshot: { Args: { _order_id: string }; Returns: Json }
      shop_crm_upsert_product: { Args: { _input: Json }; Returns: string }
      shop_customer_stats: { Args: { _id: string }; Returns: Json }
      shop_enqueue_customer: { Args: { _id: string }; Returns: undefined }
      shop_enqueue_topup: { Args: { _id: string }; Returns: undefined }
      shop_expire_unpaid: {
        Args: { _customer?: string; _profile?: string }
        Returns: number
      }
      shop_inr_rate: { Args: Record<PropertyKey, never>; Returns: number }
      shop_mark_delayed: { Args: Record<PropertyKey, never>; Returns: number }
      shop_member_summaries: { Args: { _ids: string[] }; Returns: Json }
      shop_order_crm_eligible: {
        Args: {
          o: Omit<
            Database["public"]["Tables"]["shop_orders"]["Row"],
            Database["public"]["Tables"]["shop_orders"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      shop_order_transition_allowed: {
        Args: { _confirmed: boolean; _from: string; _to: string }
        Returns: boolean
      }
      shop_pause_crm_when_drained: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      shop_refund_wallet_atomic: {
        Args: { _id: string; _reason: string }
        Returns: boolean
      }
      shop_release_stock: { Args: { _order_id: string }; Returns: boolean }
      shop_remove_supplier: { Args: { _provider: string }; Returns: number }
      shop_reserve_stock: {
        Args: { _product_id: string; _qty: number }
        Returns: boolean
      }
      shop_review_wallet_topup: {
        Args: {
          _approve: boolean
          _credit_usd?: number
          _id: string
          _note: string
        }
        Returns: Json
      }
      shop_set_crm_cron: { Args: { _active: boolean }; Returns: undefined }
      shop_supplier_of: { Args: { _rid: string }; Returns: string }
      shop_transition_order: {
        Args: {
          _actor: string
          _id: string
          _patch?: Json
          _reason?: string
          _to: string
        }
        Returns: Json
      }
      wallet_credit: {
        Args: {
          _actor?: string
          _amount: number
          _kind: string
          _note?: string
          _order_id?: string
          _profile_id: string
        }
        Returns: number
      }
      wallet_debit: {
        Args: {
          _amount: number
          _note?: string
          _order_id?: string
          _profile_id: string
        }
        Returns: boolean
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
