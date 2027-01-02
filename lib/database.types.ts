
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
            "automatic_emails": {
                  Row: {
                    "on_since": string | null,"template": string
                  }
                  ComputedFields: never
                  Insert: {
                    "on_since"?: string | null,"template": string
                  }
                  Update: {
                    "on_since"?: string | null,"template"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bank_balance": {
                  Row: {
                    "amount": number,"id": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number,"id"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"id"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blanxer_sync_state": {
                  Row: {
                    "id": boolean,"last_synced_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"last_synced_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"last_synced_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"campaign_recipients": {
                  Row: {
                    "campaign_id": string,"customer_id": string,"sent_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"customer_id": string,"sent_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "campaign_id"?: string,"customer_id"?: string,"sent_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_recipients_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_recipients_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "body_template": string,"created_at": string,"id": string,"name": string,"segment_filter": NonNullable<Json>,"status": Database["public"]['Enums']["campaign_status"],"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_template": string,"created_at"?: string,"id"?: string,"name": string,"segment_filter"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["campaign_status"],"subject": string
                  }
                  Update: {
                    "body_template"?: string,"created_at"?: string,"id"?: string,"name"?: string,"segment_filter"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["campaign_status"],"subject"?: string
                  }
                  Relationships: [
                    
                  ]
                },"customers": {
                  Row: {
                    "blanxer_customer_id": string | null,"created_at": string,"email": string | null,"id": string,"name": string,"phone": string | null,"subscribed_to_marketing": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "blanxer_customer_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"phone"?: string | null,"subscribed_to_marketing"?: boolean
                  }
                  Update: {
                    "blanxer_customer_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null,"subscribed_to_marketing"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"email_log": {
                  Row: {
                    "customer_id": string,"error_message": string | null,"id": string,"order_id": string | null,"sent_at": string,"status": Database["public"]['Enums']["email_status"],"template_used": string,"type": Database["public"]['Enums']["email_type"],"zoho_message_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "customer_id": string,"error_message"?: string | null,"id"?: string,"order_id"?: string | null,"sent_at"?: string,"status": Database["public"]['Enums']["email_status"],"template_used": string,"type": Database["public"]['Enums']["email_type"],"zoho_message_id"?: string | null
                  }
                  Update: {
                    "customer_id"?: string,"error_message"?: string | null,"id"?: string,"order_id"?: string | null,"sent_at"?: string,"status"?: Database["public"]['Enums']["email_status"],"template_used"?: string,"type"?: Database["public"]['Enums']["email_type"],"zoho_message_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_log_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_log_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_log_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "stg_order_items"
      referencedColumns: ["order_id"]
    },{
      foreignKeyName: "email_log_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "stg_orders"
      referencedColumns: ["order_id"]
    }
                  ]
                },"events": {
                  Row: {
                    "added_by_staff": boolean,"created_at": string,"date_confirmed": boolean,"ends_on": string,"id": string,"name": string,"note": string | null,"skipped": boolean,"starts_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by_staff"?: boolean,"created_at"?: string,"date_confirmed"?: boolean,"ends_on": string,"id"?: string,"name": string,"note"?: string | null,"skipped"?: boolean,"starts_on": string
                  }
                  Update: {
                    "added_by_staff"?: boolean,"created_at"?: string,"date_confirmed"?: boolean,"ends_on"?: string,"id"?: string,"name"?: string,"note"?: string | null,"skipped"?: boolean,"starts_on"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_bills": {
                  Row: {
                    "created_at": string,"expense_id": string,"id": string,"name": string,"path": string,"size_bytes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expense_id": string,"id"?: string,"name": string,"path": string,"size_bytes": number
                  }
                  Update: {
                    "created_at"?: string,"expense_id"?: string,"id"?: string,"name"?: string,"path"?: string,"size_bytes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_bills_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: false
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_categories": {
                  Row: {
                    "created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expense_repayments": {
                  Row: {
                    "expense_id": string,"paid_on": string | null,"repay_to": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expense_id": string,"paid_on"?: string | null,"repay_to"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "expense_id"?: string,"paid_on"?: string | null,"repay_to"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_repayments_expense_id_fkey"
      columns: ["expense_id"]
isOneToOne: true
      referencedRelation: "expenses"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"amount_usd": number | null,"category_id": string,"created_at": string,"expense_date": string,"id": string,"note": string | null,"paid_by": string | null,"paid_to": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"amount_usd"?: number | null,"category_id": string,"created_at"?: string,"expense_date": string,"id"?: string,"note"?: string | null,"paid_by"?: string | null,"paid_to"?: string | null
                  }
                  Update: {
                    "amount"?: number,"amount_usd"?: number | null,"category_id"?: string,"created_at"?: string,"expense_date"?: string,"id"?: string,"note"?: string | null,"paid_by"?: string | null,"paid_to"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "expense_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"meta_ad_accounts": {
                  Row: {
                    "ad_account_id": string,"audience_settled_through": string | null,"currency": string | null,"last_synced_at": string | null,"settled_through": string | null,"timezone_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_account_id": string,"audience_settled_through"?: string | null,"currency"?: string | null,"last_synced_at"?: string | null,"settled_through"?: string | null,"timezone_name"?: string | null
                  }
                  Update: {
                    "ad_account_id"?: string,"audience_settled_through"?: string | null,"currency"?: string | null,"last_synced_at"?: string | null,"settled_through"?: string | null,"timezone_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"meta_ad_products": {
                  Row: {
                    "ad_id": string,"matched_at": string,"matched_by": string,"product_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id": string,"matched_at"?: string,"matched_by": string,"product_name"?: string | null
                  }
                  Update: {
                    "ad_id"?: string,"matched_at"?: string,"matched_by"?: string,"product_name"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"meta_ads": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"caption": string | null,"fetched_at": string,"name": string | null,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_account_id": string,"ad_id": string,"caption"?: string | null,"fetched_at"?: string,"name"?: string | null,"payload": NonNullable<Json>
                  }
                  Update: {
                    "ad_account_id"?: string,"ad_id"?: string,"caption"?: string | null,"fetched_at"?: string,"name"?: string | null,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"month_reports": {
                  Row: {
                    "closed_at": string,"figures": NonNullable<Json>,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string,"figures": NonNullable<Json>,"month": string
                  }
                  Update: {
                    "closed_at"?: string,"figures"?: NonNullable<Json>,"month"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "month_reports_month_fkey"
      columns: ["month"]
isOneToOne: true
      referencedRelation: "monthly_statements"
      referencedColumns: ["month"]
    }
                  ]
                },"month_versions": {
                  Row: {
                    "figures": Json | null,"id": string,"month": string,"replaced_at": string,"saved_at": string,"statement": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "figures"?: Json | null,"id"?: string,"month": string,"replaced_at"?: string,"saved_at": string,"statement": NonNullable<Json>
                  }
                  Update: {
                    "figures"?: Json | null,"id"?: string,"month"?: string,"replaced_at"?: string,"saved_at"?: string,"statement"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "month_versions_month_fkey"
      columns: ["month"]
isOneToOne: false
      referencedRelation: "monthly_statements"
      referencedColumns: ["month"]
    }
                  ]
                },"monthly_statements": {
                  Row: {
                    "balance_as_of": string,"category_breakdown": NonNullable<Json>,"closing_balance": number,"expenses": number,"generated_at": string,"id": string,"margin_percent": number,"month": string,"notes": string | null,"opening_balance": number | null,"prev_month_profit": number | null,"prev_month_revenue": number | null,"profit": number,"return_amount": number,"revenue": number,"top_colors": NonNullable<Json>,"top_device_models": NonNullable<Json>,"top_products": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "balance_as_of": string,"category_breakdown"?: NonNullable<Json>,"closing_balance": number,"expenses": number,"generated_at"?: string,"id"?: string,"margin_percent": number,"month": string,"notes"?: string | null,"opening_balance"?: number | null,"prev_month_profit"?: number | null,"prev_month_revenue"?: number | null,"profit": number,"return_amount"?: number,"revenue": number,"top_colors"?: NonNullable<Json>,"top_device_models"?: NonNullable<Json>,"top_products"?: NonNullable<Json>
                  }
                  Update: {
                    "balance_as_of"?: string,"category_breakdown"?: NonNullable<Json>,"closing_balance"?: number,"expenses"?: number,"generated_at"?: string,"id"?: string,"margin_percent"?: number,"month"?: string,"notes"?: string | null,"opening_balance"?: number | null,"prev_month_profit"?: number | null,"prev_month_revenue"?: number | null,"profit"?: number,"return_amount"?: number,"revenue"?: number,"top_colors"?: NonNullable<Json>,"top_device_models"?: NonNullable<Json>,"top_products"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"order_offers": {
                  Row: {
                    "code": string | null,"created_at": string,"customer_id": string,"expires_at": string,"id": string,"order_id": string,"template": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"customer_id": string,"expires_at": string,"id"?: string,"order_id": string,"template": string,"used_at"?: string | null
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"customer_id"?: string,"expires_at"?: string,"id"?: string,"order_id"?: string,"template"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_offers_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_offers_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_offers_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "stg_order_items"
      referencedColumns: ["order_id"]
    },{
      foreignKeyName: "order_offers_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "stg_orders"
      referencedColumns: ["order_id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address": string | null,"blanxer_id": string | null,"blanxer_order_number": string | null,"blanxer_status": string | null,"blanxer_updated_at": string | null,"created_at": string,"customer_id": string | null,"delivered_at": string | null,"delivery_charge": number | null,"dispatched_at": string | null,"id": string,"parsed_items": NonNullable<Json>,"raw_pasted_text": string | null,"source": string,"status": Database["public"]['Enums']["order_status"] | null,"status_updated_at": string,"subtotal": number | null,"total": number | null,"tracking_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"blanxer_id"?: string | null,"blanxer_order_number"?: string | null,"blanxer_status"?: string | null,"blanxer_updated_at"?: string | null,"created_at"?: string,"customer_id"?: string | null,"delivered_at"?: string | null,"delivery_charge"?: number | null,"dispatched_at"?: string | null,"id"?: string,"parsed_items"?: NonNullable<Json>,"raw_pasted_text"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["order_status"] | null,"status_updated_at"?: string,"subtotal"?: number | null,"total"?: number | null,"tracking_url"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"blanxer_id"?: string | null,"blanxer_order_number"?: string | null,"blanxer_status"?: string | null,"blanxer_updated_at"?: string | null,"created_at"?: string,"customer_id"?: string | null,"delivered_at"?: string | null,"delivery_charge"?: number | null,"dispatched_at"?: string | null,"id"?: string,"parsed_items"?: NonNullable<Json>,"raw_pasted_text"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["order_status"] | null,"status_updated_at"?: string,"subtotal"?: number | null,"total"?: number | null,"tracking_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"raw_blanxer_orders": {
                  Row: {
                    "blanxer_id": string,"blanxer_updated_at": string | null,"fetched_at": string,"id": string,"list_created_at": string,"order_number": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "blanxer_id": string,"blanxer_updated_at"?: string | null,"fetched_at"?: string,"id"?: string,"list_created_at": string,"order_number": string,"payload": NonNullable<Json>
                  }
                  Update: {
                    "blanxer_id"?: string,"blanxer_updated_at"?: string | null,"fetched_at"?: string,"id"?: string,"list_created_at"?: string,"order_number"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"raw_blanxer_products": {
                  Row: {
                    "blanxer_product_id": string,"fetched_at": string,"name": string | null,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "blanxer_product_id": string,"fetched_at"?: string,"name"?: string | null,"payload": NonNullable<Json>
                  }
                  Update: {
                    "blanxer_product_id"?: string,"fetched_at"?: string,"name"?: string | null,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"raw_meta_ad_audience": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"age": string,"day": string,"fetched_at": string,"gender": string,"id": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_account_id": string,"ad_id": string,"age": string,"day": string,"fetched_at"?: string,"gender": string,"id"?: string,"payload": NonNullable<Json>
                  }
                  Update: {
                    "ad_account_id"?: string,"ad_id"?: string,"age"?: string,"day"?: string,"fetched_at"?: string,"gender"?: string,"id"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"raw_meta_ad_insights": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"day": string,"fetched_at": string,"id": string,"payload": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_account_id": string,"ad_id": string,"day": string,"fetched_at"?: string,"id"?: string,"payload": NonNullable<Json>
                  }
                  Update: {
                    "ad_account_id"?: string,"ad_id"?: string,"day"?: string,"fetched_at"?: string,"id"?: string,"payload"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"restock_settings": {
                  Row: {
                    "cover_weeks": number,"id": boolean,"lead_weeks": number,"safety_weeks": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_weeks"?: number,"id"?: boolean,"lead_weeks"?: number,"safety_weeks"?: number,"updated_at"?: string
                  }
                  Update: {
                    "cover_weeks"?: number,"id"?: boolean,"lead_weeks"?: number,"safety_weeks"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sales_targets": {
                  Row: {
                    "amount": number,"month": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"month": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"month"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"system_status": {
                  Row: {
                    "id": boolean,"last_error": string | null,"updated_at": string,"zoho_connected": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"last_error"?: string | null,"updated_at"?: string,"zoho_connected"?: boolean
                  }
                  Update: {
                    "id"?: boolean,"last_error"?: string | null,"updated_at"?: string,"zoho_connected"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"test_recipients": {
                  Row: {
                    "created_at": string,"email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string
                  }
                  Relationships: [
                    
                  ]
                },"zoho_oauth_state": {
                  Row: {
                    "access_token": string | null,"expires_at": string | null,"id": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token"?: string | null,"expires_at"?: string | null,"id"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "access_token"?: string | null,"expires_at"?: string | null,"id"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "ad_audience_by_product": {
                  Row: {
                    "age": string,"boosts": number | null,"clicks": number | null,"conversations": number | null,"day": string,"deep_conversations": number | null,"gender": string,"impressions": number | null,"meta_orders": number | null,"product_name": string | null,"row_key": string | null,"spend": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"daily_metrics": {
                  Row: {
                    "ad_clicks": number | null,"ad_conversations": number | null,"ad_currency": string | null,"ad_impressions": number | null,"ad_link_clicks": number | null,"ad_meta_orders": number | null,"ad_spend": number | null,"average_order_value": number | null,"cancelled_orders": number | null,"day": string | null,"expenses": number | null,"gross_profit": number | null,"lines_without_cost": number | null,"new_customers": number | null,"orders": number | null,"product_cost": number | null,"returned_orders": number | null,"returning_orders": number | null,"revenue": number | null,"staff_orders": number | null,"staff_revenue": number | null,"units": number | null,"website_orders": number | null,"website_revenue": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"restock_suggestions": {
                  Row: {
                    "cost_per_item": number | null,"cover_weeks": number,"last_sale_day": string | null,"lead_weeks": number,"option_name": string | null,"order_cost": number | null,"order_qty": number | null,"price": number | null,"product_id": string,"product_name": string | null,"safety_weeks": number,"status": string | null,"stock": number | null,"trend": string | null,"units_30": number | null,"units_7": number | null,"units_90": number | null,"variant_id": string | null,"variant_position": number | null,"weekly_rate": number | null,"weeks_left": number | null,"window_days": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_ad_actions": {
                  Row: {
                    "action_type": string | null,"ad_id": string,"day": string,"value": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_ad_audience": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"age": string,"clicks": number | null,"conversations": number | null,"currency": string | null,"day": string,"deep_conversations": number | null,"gender": string,"impressions": number | null,"meta_orders": number | null,"reach": number | null,"spend": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_ad_results": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"ad_name": string | null,"campaign_id": string | null,"campaign_name": string | null,"clicks": number | null,"conversations": number | null,"currency": string | null,"day": string,"deep_conversations": number | null,"engagements": number | null,"impressions": number | null,"link_clicks": number | null,"meta_orders": number | null,"spend": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_ad_spend": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"ad_name": string | null,"adset_id": string | null,"campaign_id": string | null,"campaign_name": string | null,"clicks": number | null,"currency": string | null,"day": string,"impressions": number | null,"link_clicks": number | null,"reach": number | null,"spend": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_ads": {
                  Row: {
                    "ad_account_id": string,"ad_id": string,"caption": string | null,"matched_by": string | null,"name": string | null,"product_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_order_items": {
                  Row: {
                    "blanxer_status": string | null,"color": string | null,"cost_per_item": number | null,"created_at": string,"is_revenue": boolean | null,"line_cost": number | null,"line_number": number | null,"line_total": number | null,"order_day": string | null,"order_id": string,"product_id": string | null,"product_name": string | null,"qty": number | null,"returned_qty": number | null,"sku": string | null,"unit_price": number | null,"variant": string | null,"variant_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"stg_orders": {
                  Row: {
                    "blanxer_id": string | null,"blanxer_status": string | null,"channel": string | null,"channel_code": number | null,"city": string | null,"courier_fee": number | null,"created_at": string,"customer_id": string | null,"customer_order_seq": number | null,"delivered_at": string | null,"delivery_charge": number | null,"discount_code": string | null,"dispatched_at": string | null,"has_raw": boolean | null,"is_revenue": boolean | null,"logistics_status": string | null,"net_revenue": number | null,"order_day": string | null,"order_id": string,"order_number": string | null,"payment_method": string | null,"payment_status": string | null,"promo_total": number | null,"site_origin": string | null,"source": string,"subtotal": number | null,"total": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    }
                  ]
                },"stg_product_variants": {
                  Row: {
                    "cost_per_item": number | null,"option_name": string | null,"price": number | null,"product_created_at": string | null,"product_id": string,"product_name": string | null,"product_status": string | null,"stock": number | null,"variant_id": string | null,"variant_position": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"variant_sales": {
                  Row: {
                    "last_sale_day": string | null,"units_30": number | null,"units_7": number | null,"units_90": number | null,"variant_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "close_month":
{ Args: { "p": Json }; Returns: undefined
                           },
"raw_decimal":
{ Args: { "value": Json }; Returns: number
                           },
"raw_number":
{ Args: { "value": Json }; Returns: number
                           },
"update_month_figures":
{ Args: { "p": Json }; Returns: undefined
                           }
          }
          Enums: {
            "campaign_status": "draft"|"sending"|"sent","email_status": "sent"|"failed","email_type": "transactional"|"marketing","order_status": "received"|"dispatched"|"out_for_delivery"|"delivered"|"cancelled"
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
            "campaign_status": ["draft", "sending", "sent"],"email_status": ["sent", "failed"],"email_type": ["transactional", "marketing"],"order_status": ["received", "dispatched", "out_for_delivery", "delivered", "cancelled"]
          }
        }
} as const
