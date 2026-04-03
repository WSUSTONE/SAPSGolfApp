import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * Saturday 5pm Tee Time Update Notifications
 * Sends update notifications if tee times have changed since Thursday
 * Cron: 0 17 * * 6 (Saturday at 5:00 PM)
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

    console.log(`Checking for tee time changes since Thursday for Monday: ${nextMonday.toISOString().split('T')[0]}`)

    // Get Thursday's timestamp for comparison (5pm Thursday)
    const thursdayNotification = new Date(today)
    thursdayNotification.setDate(today.getDate() - ((today.getDay() + 6) % 7 || 7) + 4) // Last Thursday
    thursdayNotification.setHours(17, 0, 0, 0)

    // Find player_matches that have been updated since Thursday 5pm
    const { data: updatedMatches, error: matchesError } = await supabaseClient
      .from('player_matches')
      .select(`
        id,
        player_id,
        match_id,
        tee_time,
        nine_played,
        updated_at,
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
      .gt('updated_at', thursdayNotification.toISOString())

    if (matchesError) {
      throw matchesError
    }

    if (!updatedMatches || updatedMatches.length === 0) {
      console.log('No tee time changes detected since Thursday')
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No tee time changes since Thursday notification',
          notifications_sent: 0,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Group by player
    const playerMatches = new Map<string, any[]>()
    for (const match of updatedMatches) {
      if (!playerMatches.has(match.player_id)) {
        playerMatches.set(match.player_id, [])
      }
      playerMatches.get(match.player_id)!.push(match)
    }

    const notificationResults = []
    const functionUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // Send update notifications to affected players
    for (const [playerId, playerMatchList] of playerMatches) {
      try {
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
          ? `⚠️ Tee Time Update: Monday ${teeTime}`
          : `⚠️ Tee Times Updated (${matchCount} matches)`

        const body = matchCount === 1
          ? `Your Monday tee time at ${courseName} has been updated to ${teeTime}. Tap to view details.`
          : `Your Monday tee times have been updated. You have ${matchCount} matches. Tap to view.`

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
            notification_type: 'tee_time_update',
            priority: 'high', // Higher priority for updates
            data: {
              type: 'tee_time_update',
              day: 'monday',
              notification_day: 'saturday',
              match_count: matchCount,
              screen: 'Dashboard',
            },
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error(`Failed to send update to player ${playerId}:`, errorText)
          notificationResults.push({ playerId, success: false, error: errorText })
        } else {
          const result = await response.json()
          notificationResults.push({ playerId, success: true, result })
          console.log(`Sent Saturday tee time update to player ${playerId}: ${title}`)
        }
      } catch (error) {
        console.error(`Error sending update to player ${playerId}:`, error)
        notificationResults.push({ playerId, success: false, error: error.message })
      }
    }

    const successful = notificationResults.filter(r => r.success).length
    const failed = notificationResults.filter(r => !r.success).length

    console.log(`Saturday tee time update notifications complete: ${successful} sent, ${failed} failed`)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Saturday tee time updates sent for Monday ${nextMonday.toISOString().split('T')[0]}`,
        notifications_sent: successful,
        notifications_failed: failed,
        total_players_notified: playerMatches.size,
        total_matches_updated: updatedMatches.length,
        results: notificationResults,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Error in Saturday tee time update notifications:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
