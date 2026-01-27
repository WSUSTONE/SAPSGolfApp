import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Map event types to Discord webhook URLs (environment variables)
const WEBHOOK_MAP: Record<string, string> = {
  announcement: Deno.env.get('DISCORD_WEBHOOK_ANNOUNCEMENTS') || '',
  tournament: Deno.env.get('DISCORD_WEBHOOK_TOURNAMENTS') || '',
  match: Deno.env.get('DISCORD_WEBHOOK_MATCHES') || '',
  score: Deno.env.get('DISCORD_WEBHOOK_SCORES') || '',
  app_update: Deno.env.get('DISCORD_WEBHOOK_APP_UPDATES') || '',
}

interface DiscordPayload {
  type: 'announcement' | 'tournament' | 'match' | 'score' | 'app_update'
  title: string
  body: string
  url?: string
  severity?: 'info' | 'warning' | 'error'
  timestamp?: string
  author?: string
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const payload: DiscordPayload = await req.json()
    const { type, title, body, url, severity = 'info', timestamp, author } = payload

    if (!type || !title || !body) {
      throw new Error('type, title, and body are required')
    }

    const webhookUrl = WEBHOOK_MAP[type]
    if (!webhookUrl) {
      throw new Error(`No webhook configured for type: ${type}`)
    }

    // Discord embed colors based on severity
    const colorMap = {
      info: 0x34C759, // green
      warning: 0xFF9500, // orange
      error: 0xFF3B30, // red
    }

    const embed = {
      title,
      description: body,
      url,
      color: colorMap[severity],
      timestamp: timestamp || new Date().toISOString(),
      footer: {
        text: author || 'SAPS Golf',
      },
    }

    const discordPayload = {
      username: 'SAPS Golf',
      avatar_url: 'https://saps-golf.com/assets/saps_512.png', // Update with actual URL
      embeds: [embed],
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(discordPayload),
    })

    if (!response.ok) {
      const error = await response.text()
      console.error('Discord webhook error:', error)
      throw new Error(`Discord webhook failed: ${error}`)
    }

    return new Response(
      JSON.stringify({ success: true, type, title }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('Error in discord-webhook function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
