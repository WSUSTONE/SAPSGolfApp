import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Webhook URLs per channel
const WEBHOOK_GENERAL = Deno.env.get('DISCORD_WEBHOOK_GENERAL') || ''
const WEBHOOK_MATCHES = Deno.env.get('DISCORD_WEBHOOK_MATCHES') || ''
const WEBHOOK_DRAFT   = Deno.env.get('DISCORD_WEBHOOK_DRAFT')   || ''

type EventType =
  | 'match_time_changed'
  | 'scores_finalized'
  | 'announcement'
  | 'draft_reminder'
  | 'draft_pick'
  | 'season_update'
  | 'general'

interface DiscordPayload {
  type: EventType
  title: string
  body: string
  url?: string
  severity?: 'info' | 'warning' | 'error'
  timestamp?: string
  author?: string
  fields?: Array<{ name: string; value: string; inline?: boolean }>
  // scores_finalized extras
  homeTeam?: string
  awayTeam?: string
  homeScore?: number
  awayScore?: number
  playerName?: string
  opponentName?: string
}

// Route event types to the correct channel webhook
// Falls back to GENERAL if the target channel webhook isn't configured
function getWebhookUrl(type: EventType): string {
  switch (type) {
    case 'match_time_changed':
    case 'scores_finalized':
      return WEBHOOK_MATCHES || WEBHOOK_GENERAL
    case 'draft_reminder':
    case 'draft_pick':
      return WEBHOOK_DRAFT || WEBHOOK_GENERAL
    case 'announcement':
    case 'season_update':
    case 'general':
    default:
      return WEBHOOK_GENERAL
  }
}

// Emoji prefix per event type for visual distinction
const emojiMap: Record<EventType, string> = {
  match_time_changed: '\u{1F552}',  // clock
  scores_finalized: '\u{1F3CC}',    // golfer
  announcement: '\u{1F4E2}',        // loudspeaker
  draft_reminder: '\u{1F4CB}',      // clipboard
  draft_pick: '\u{1F3AF}',          // bullseye
  season_update: '\u{1F3C6}',       // trophy
  general: '\u{2139}',              // info
}

// Embed color per severity
const colorMap: Record<string, number> = {
  info: 0x34C759,    // green
  warning: 0xFF9500, // orange
  error: 0xFF3B30,   // red
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const payload: DiscordPayload = await req.json()
    const { type, title, body, url, severity = 'info', timestamp, author, fields } = payload

    if (!type || !title || !body) {
      throw new Error(`type, title, and body are required. Got: type=${type}, title=${title}, body=${!!body}`)
    }

    const webhookUrl = getWebhookUrl(type)
    if (!webhookUrl) {
      throw new Error(`No webhook configured for event type: ${type}`)
    }

    const emoji = emojiMap[type] || emojiMap.general

    // Build embed fields — for scores_finalized use a structured field layout
    let embedFields: Array<{ name: string; value: string; inline?: boolean }> = []
    let description = body

    if (type === 'scores_finalized' && payload.homeTeam && payload.awayTeam) {
      const hs = payload.homeScore ?? 0
      const as_ = payload.awayScore ?? 0

      description = ''

      embedFields = [
        { name: 'Teams', value: `**${payload.homeTeam}** vs **${payload.awayTeam}**`, inline: false },
        { name: `${payload.homeTeam}`, value: `**${hs}** pts`, inline: true },
        { name: `${payload.awayTeam}`, value: `**${as_}** pts`, inline: true },
      ]
    } else if (fields && fields.length > 0) {
      embedFields = fields
    }

    const embed: Record<string, unknown> = {
      title: `${emoji} ${title}`,
      description,
      color: colorMap[severity] ?? colorMap.info,
      timestamp: timestamp || new Date().toISOString(),
      footer: {
        text: author || 'SAPS Golf',
      },
    }

    if (url) embed.url = url
    if (embedFields.length > 0) embed.fields = embedFields

    const discordBody = {
      username: 'Saps Bot',
      embeds: [embed],
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(discordBody),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('Discord webhook error:', errText)
      throw new Error(`Discord webhook failed (${response.status}): ${errText}`)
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
