/// <reference types="https://deno.land/std@0.168.0/types.d.ts" />

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-discord-banner-secret',
}

type Severity = 'info' | 'warning' | 'error'

interface BannerPayload {
  record: {
    id: string
    message: string
    severity: string
    is_active: boolean
    created_at?: string
    updated_at?: string
  }
  old_record?: Record<string, unknown>
  channel?: string
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const FUNCTION_SECRET = Deno.env.get('DISCORD_BANNER_FUNCTION_SECRET') ?? ''
const privateClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).schema('private')

serve(async (req: Request): Promise<Response> => {
  console.log("Starting trigger banner trigger")
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
 
// Debug logs at the very top
  console.log('=== DISCORD BANNER TRIGGER DEBUG ===')
  console.log('Incoming headers:', Object.fromEntries(req.headers.entries()))
  console.log('Expected secret:', FUNCTION_SECRET)
  try {
    const bodyText = await req.text()
    console.log('Raw request body:', bodyText)
    
    const { record, channel, secret } = await req.json()
    console.log('Incoming secret from body:', secret)

    if (FUNCTION_SECRET && secret !== FUNCTION_SECRET) {
      console.log('SECRET MISMATCH - body secret:', secret, 'expected:', FUNCTION_SECRET)
      return new Response('Forbidden', { status: 403, headers: corsHeaders })
    }

    console.log('SECRET VALID - proceeding with banner processing')

    try {
      if (!record?.is_active || !record?.message) {
        console.log('Banner inactive or missing message, skipping Discord post')
        return new Response(
          JSON.stringify({ skipped: true, reason: 'not_active_or_no_message' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const severityMap: Record<string, Severity> = {
        info: 'info',
        success: 'info',
        warning: 'warning',
        error: 'error',
      }

      const severity: Severity = severityMap[record.severity] ?? 'info'
      const targetChannel = channel ?? 'announcements'

      const { data: webhookRow, error: webhookError } = await privateClient
        .from('discord_webhooks')
        .select('webhook_url')
        .eq('channel', targetChannel)
        .maybeSingle()

      if (webhookError) {
        throw webhookError
      }

      if (!webhookRow?.webhook_url) {
        console.warn(`No webhook configured for channel ${targetChannel}`)
        return new Response(
          JSON.stringify({ skipped: true, reason: 'missing_webhook', channel: targetChannel }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const colorMap: Record<Severity, number> = {
        info: 0x34C759,
        warning: 0xFF9500,
        error: 0xFF3B30,
      }

      const embed = {
        title: `Banner Updated (${record.severity ?? 'info'})`,
        description: record.message,
        color: colorMap[severity],
        timestamp: record.updated_at ?? record.created_at ?? new Date().toISOString(),
        footer: {
          text: 'SAPS Golf',
        },
      }

      const response = await fetch(webhookRow.webhook_url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'SAPS Golf',
          embeds: [embed],
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`Discord webhook failed: ${errorText}`)
      }

      return new Response(
        JSON.stringify({ success: true, channel: targetChannel }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      console.error('Error in discord-banner-trigger function:', error)
      return new Response(
        JSON.stringify({ error: message }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
  }  catch (err) {
    console.error('Error parsing request body:', err)
    return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
  } 
})
