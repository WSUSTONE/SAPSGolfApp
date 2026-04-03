import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * Sunday 5pm Final Tee Time Notifications
 * Sends final tee time confirmations (or any last-minute changes since Saturday)
 * Cron: 0 17 * * 0 (Sunday at 5:00 PM)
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

    // Calculate tomorrow (Monday)'s date
    const today = new Date()
    const tomorrow = new Date(today)
    tomorrow.setDate(today.getDate() + 1)
    tomorrow.setHours(0, 0, 0, 0)

    console.log(`Sending final tee time confirmations for tomorrow (Monday): ${tomorrow.toISOString().split('T')[0]}`)

    // Get Saturday's timestamp for comparison (5pm Saturday)
    const saturdayNotification = new Date(today)
    saturdayNotification.setDate(today.getDate() - ((today.getDay() + 6) % 7 || 7) + 6) // Last Saturday
    saturdayNotification.setHours(17, 0, 0, 0)

    // First, get all scheduled matches for tomorrow
    const { data: allMatches, error: allMatchesError } = await supabaseClient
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
      .eq('matches.date', tomorrow.toISOString().split('T')[0])
      .eq('status', 'scheduled')

    if (allMatchesError) {
      throw allMatchesError
    }

    if (!allMatches || allMatches.length === 0) {
      console.log('No scheduled matches found for tomorrow (Monday)')
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No scheduled matches for tomorrow',
          notifications_sent: 0,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Separate matches into: updated since Saturday (changes), and others (confirmations)
    const changedMatches = allMatches.filter(m => new Date(m.updated_at) > saturdayNotification)
    const unchangedMatches = allMatches.filter(m => new Date(m.updated_at) <= saturdayNotification)

    // Group all by player for consolidated notifications
    const playerMatches = new Map<string, { changed: any[], unchanged: any[] }>()
    
    for (const match of changedMatches) {
      if (!playerMatches.has(match.player_id)) {
        playerMatches.set(match.player_id, { changed: [], unchanged: [] })
      }
      playerMatches.get(match.player_id)!.changed.push(match)
    }
    
    for (const match of unchangedMatches) {
      if (!playerMatches.has(match.player_id)) {
        playerMatches.set(match.player_id, { changed: [], unchanged: [] })
      }
      playerMatches.get(match.player_id)!.unchanged.push(match)
    }

    const notificationResults = []
    const functionUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    // Send notifications to each player
    for (const [playerId, matchGroups] of playerMatches) {
      try {
        const totalMatches = matchGroups.changed.length + matchGroups.unchanged.length
        const hasChanges = matchGroups.changed.length > 0
        
        // Use first match for display (prioritize changed matches if any)
        const displayMatch = hasChanges ? matchGroups.changed[0] : matchGroups.unchanged[0]
        const courseName = displayMatch.matches?.course_name || 'SAPS Course'
        const teeTime = displayMatch.tee_time 
          ? new Date(`2000-01-01T${displayMatch.tee_time}`).toLocaleTimeString('en-US', { 
              hour: 'numeric', 
              minute: '2-digit',
              hour12: true 
            })
          : 'TBD'

        let title: string
        let body: string

        if (hasChanges) {
          // Player has changes - send update notification
          title = totalMatches === 1 
            ? `🚨 Final Update: Monday ${teeTime}`
            : `🚨 Final Tee Time Updates (${totalMatches} matches)`
          
          body = totalMatches === 1
            ? `Last-minute change: Your Monday tee time at ${courseName} is now ${teeTime}.`
            : `Last-minute changes to your Monday tee times. You have ${totalMatches} matches. Tap to view.`
        } else {
          // No changes - send confirmation/reminder
          title = totalMatches === 1 
            ? `⏰ Tomorrow: Monday ${teeTime}`
            : `⏰ Tomorrow's Tee Times (${totalMatches} matches)`
          
          body = totalMatches === 1
            ? `Reminder: You're teeing off at ${courseName} tomorrow at ${teeTime}.`
            : `Reminder: You have ${totalMatches} matches tomorrow (Monday). Tap to view your schedule.`
        }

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
            notification_type: hasChanges ? 'tee_time_final_update' : 'tee_time_reminder',
            priority: hasChanges ? 'high' : 'normal',
            data: {
              type: hasChanges ? 'tee_time_final_update' : 'tee_time_reminder',
              day: 'monday',
              notification_day: 'sunday',
              match_count: totalMatches,
              has_changes: hasChanges,
              screen: 'Dashboard',
            },
          }),
        })

        if (!response.ok) {
          const errorText = await response.text()
          console.error(`Failed to send Sunday notification to player ${playerId}:`, errorText)
          notificationResults.push({ playerId, success: false, error: errorText, hasChanges })
        } else {
          const result = await response.json()
          notificationResults.push({ playerId, success: true, result, hasChanges })
          console.log(`Sent Sunday ${hasChanges ? 'update' : 'reminder'} to player ${playerId}: ${title}`)
        }
      } catch (error) {
        console.error(`Error sending Sunday notification to player ${playerId}:`, error)
        notificationResults.push({ playerId, success: false, error: error.message })
      }
    }

    const successful = notificationResults.filter(r => r.success).length
    const failed = notificationResults.filter(r => !r.success).length
    const withChanges = notificationResults.filter(r => r.hasChanges).length

    console.log(`Sunday final notifications complete: ${successful} sent (${withChanges} with changes), ${failed} failed`)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Sunday final notifications sent for Monday ${tomorrow.toISOString().split('T')[0]}`,
        notifications_sent: successful,
        notifications_failed: failed,
        total_players: playerMatches.size,
        total_matches: allMatches.length,
        players_with_changes: withChanges,
        results: notificationResults,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Error in Sunday final tee time notifications:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
