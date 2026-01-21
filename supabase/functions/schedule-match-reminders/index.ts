import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const now = new Date()
    const twentyFourHoursFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
    const oneHourFromNow = new Date(now.getTime() + 60 * 60 * 1000)

    // Get matches happening in 24 hours (with 5 minute window)
    const { data: matches24h, error: error24h } = await supabaseClient
      .from('matches')
      .select(`
        id,
        date,
        tee_time,
        match_number,
        home_team:teams!matches_home_team_id_fkey(name),
        away_team:teams!matches_away_team_id_fkey(name),
        course:courses(name)
      `)
      .gte('date', twentyFourHoursFromNow.toISOString().split('T')[0])
      .lte('date', new Date(twentyFourHoursFromNow.getTime() + 5 * 60 * 1000).toISOString().split('T')[0])

    if (error24h) throw error24h

    // Get matches happening in 1 hour (with 5 minute window)
    const { data: matches1h, error: error1h } = await supabaseClient
      .from('matches')
      .select(`
        id,
        date,
        tee_time,
        match_number,
        home_team:teams!matches_home_team_id_fkey(name),
        away_team:teams!matches_away_team_id_fkey(name),
        course:courses(name)
      `)
      .gte('date', oneHourFromNow.toISOString().split('T')[0])
      .lte('date', new Date(oneHourFromNow.getTime() + 5 * 60 * 1000).toISOString().split('T')[0])

    if (error1h) throw error1h

    let totalSent = 0

    // Send 24-hour reminders
    if (matches24h && matches24h.length > 0) {
      for (const match of matches24h) {
        const sent = await sendMatchReminder(supabaseClient, match, '24_hours')
        totalSent += sent
      }
    }

    // Send 1-hour reminders
    if (matches1h && matches1h.length > 0) {
      for (const match of matches1h) {
        const sent = await sendMatchReminder(supabaseClient, match, '1_hour')
        totalSent += sent
      }
    }

    console.log(`Sent ${totalSent} match reminders`)

    return new Response(
      JSON.stringify({
        success: true,
        reminders_24h: matches24h?.length || 0,
        reminders_1h: matches1h?.length || 0,
        total_sent: totalSent,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('Error scheduling match reminders:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

async function sendMatchReminder(
  supabaseClient: any,
  match: any,
  reminderType: '24_hours' | '1_hour'
): Promise<number> {
  try {
    // Get all players in this match
    const { data: playerMatches, error: pmError } = await supabaseClient
      .from('player_matches')
      .select('player_id')
      .eq('match_id', match.id)

    if (pmError) throw pmError

    if (!playerMatches || playerMatches.length === 0) {
      console.log(`No players found for match ${match.id}`)
      return 0
    }

    const playerIds = playerMatches.map((pm: any) => pm.player_id)

    // Check notification preferences for each player
    const { data: preferences, error: prefError } = await supabaseClient
      .from('notification_preferences')
      .select('player_id, match_reminders')
      .in('player_id', playerIds)

    if (prefError) throw prefError

    // Filter players who have match reminders enabled (default true if no preference)
    const enabledPlayerIds = playerIds.filter((playerId: string) => {
      const pref = preferences?.find((p: any) => p.player_id === playerId)
      return pref ? pref.match_reminders : true
    })

    if (enabledPlayerIds.length === 0) {
      console.log(`No players with reminders enabled for match ${match.id}`)
      return 0
    }

    const timeText = reminderType === '24_hours' ? '24 hours' : '1 hour'
    const title = `Match Reminder - ${timeText}`
    const body = `Your match against ${match.away_team?.name || 'TBD'} starts in ${timeText}!\nTee Time: ${match.tee_time || 'TBD'}\nCourse: ${match.course?.name || 'TBD'}`

    // Call send-push-notification function
    const notificationResponse = await fetch(
      `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          player_ids: enabledPlayerIds,
          title,
          body,
          notification_type: 'match_reminder',
          data: {
            match_id: match.id,
            reminder_type: reminderType,
          },
        }),
      }
    )

    if (!notificationResponse.ok) {
      const error = await notificationResponse.text()
      console.error(`Failed to send notifications for match ${match.id}:`, error)
      return 0
    }

    const result = await notificationResponse.json()
    return result.sent || 0
  } catch (error) {
    console.error(`Error sending reminder for match ${match.id}:`, error)
    return 0
  }
}
