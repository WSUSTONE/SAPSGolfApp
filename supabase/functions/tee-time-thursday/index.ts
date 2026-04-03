import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * Thursday 5pm Tee Time Notifications
 * Sends initial tee time notifications to all players for the upcoming Monday round
 * Cron: 0 17 * * 4 (Thursday at 5:00 PM)
 */

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Calculate next Monday's date
    const today = new Date()
    const nextMonday = new Date(today)
    nextMonday.setDate(today.getDate() + ((1 + 7 - today.getDay()) % 7 || 7))
    nextMonday.setHours(0, 0, 0, 0)

    const mondayEnd = new Date(nextMonday)
    mondayEnd.setHours(23, 59, 59, 999)

    console.log(`Sending Thursday tee time notifications for Monday: ${nextMonday.toISOString().split('T')[0]}`)

    // Get all scheduled matches for next Monday with player details
    const { data: matches, error: matchesError } = await supabaseClient
      .from('player_matches')
      .select(`
        id,
        player_id,
        match_id,
        tee_time,
        nine_played,
        players!inner(name),
        matches!inner(
          date,
          course_name,
          home_team_name,
          away_team_name
        )
      `)
      .eq('matches.date', nextMonday.toISOString().split('T')[0])
      .eq('status', 'scheduled')

    if (matchesError) {
      throw matchesError
    }

    if (!matches || matches.length === 0) {
      console.log('No scheduled matches found for next Monday')
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No scheduled matches for next Monday',
          notifications_sent: 0,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Group by player to send one notification per player with all their matches
    const playerMatches = new Map<string, any[]>()
    for (const match of matches) {
      if (!playerMatches.has(match.player_id)) {
        playerMatches.set(match.player_id, [])
      }
      playerMatches.get(match.player_id)!.push(match)
    }

    const notificationResults = []
    const functionUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // Send notifications to each player
    for (const [playerId, playerMatchList] of playerMatches) {
      try {
        // Build notification content
        const matchCount = playerMatchList.length
        const firstMatch = playerMatchList[0]
        const courseName = firstMatch.matches?.course_name || 'SAPS Course'
        const teeTime = firstMatch.tee_time 
          ? new Date(`2000-01-01T${firstMatch.tee_time}`).toLocaleTimeString('en-US', { 
              hour: 'numeric', 
              minute: '2-digit',
              hour12: true 
            })
          : 'TBD'

        const title = matchCount === 1 
          ? `🏌️ Your Tee Time: Monday ${teeTime}`
          : `🏌️ Your Monday Tee Times (${matchCount} matches)`

        const body = matchCount === 1
          ? `You're scheduled for ${courseName} at ${teeTime} on Monday. Tap to view details.`
          : `You have ${matchCount} matches scheduled for Monday. Tap to view your tee times.`

        // Call send-push-notification function
        const response = await fetch(functionUrl, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${serviceKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            player_ids: [playerId],
            title,
            body,
            notification_type: 'tee_time_initial',
            priority: 'normal',
            data: {
              type: 'tee_time_notification',
              day: 'monday',
              notification_day: 'thursday',
              match_count: matchCount,
              screen: 'Dashboard',
            },
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error(`Failed to send notification to player ${playerId}:`, errorText)
          notificationResults.push({ playerId, success: false, error: errorText })
        } else {
          const result = await response.json()
          notificationResults.push({ playerId, success: true, result })
          console.log(`Sent Thursday tee time notification to player ${playerId}: ${title}`)
        }
      } catch (error) {
        console.error(`Error sending notification to player ${playerId}:`, error)
        notificationResults.push({ playerId, success: false, error: error.message })
      }
    }

    const successful = notificationResults.filter(r => r.success).length
    const failed = notificationResults.filter(r => !r.success).length

    console.log(`Thursday tee time notifications complete: ${successful} sent, ${failed} failed`)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Thursday tee time notifications sent for Monday ${nextMonday.toISOString().split('T')[0]}`,
        notifications_sent: successful,
        notifications_failed: failed,
        total_players: playerMatches.size,
        total_matches: matches.length,
        results: notificationResults,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Error in Thursday tee time notifications:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
