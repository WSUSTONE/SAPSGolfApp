import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * Tee Time Update Notifications
 * Called by a DB trigger whenever player_matches.tee_time is changed.
 * Sends a push notification to the affected player so they know to re-sync
 * their device calendar.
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

    const { player_id, match_id, new_tee_time } = await req.json()

    if (!player_id || !match_id) {
      return new Response(
        JSON.stringify({ success: false, error: 'player_id and match_id are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Fetch match details to build a useful notification message
    const { data: match, error: matchError } = await supabaseClient
      .from('matches')
      .select('date, course_name, home_team_name, away_team_name, week_number')
      .eq('id', match_id)
      .maybeSingle()

    if (matchError) {
      console.error('Failed to fetch match details:', matchError)
    }

    // Format the tee time for display
    const formattedTime = new_tee_time
      ? new Date(`2000-01-01T${new_tee_time}`).toLocaleTimeString('en-US', {
          hour: 'numeric',
          minute: '2-digit',
          hour12: true,
        })
      : 'TBD'

    const weekLabel = match?.week_number ? `Week ${match.week_number}` : 'your match'
    const courseName = match?.course_name || 'SAPS Course'

    const title = `📅 Tee Time Updated — ${weekLabel}`
    const body = `Your tee time has been updated to ${formattedTime} at ${courseName}. Open the app to sync your calendar.`

    const functionUrl = `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-push-notification`
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    const response = await fetch(functionUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        player_ids: [player_id],
        title,
        body,
        notification_type: 'tee_time_update',
        priority: 'high',
        data: {
          type: 'tee_time_update',
          match_id,
          new_tee_time: new_tee_time ?? '',
          screen: 'Dashboard',
        },
      }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error(`Failed to send tee time update notification to ${player_id}:`, errorText)
      return new Response(
        JSON.stringify({ success: false, error: errorText }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const result = await response.json()
    console.log(`Sent tee time update notification to player ${player_id}: ${formattedTime}`)

    return new Response(
      JSON.stringify({ success: true, player_id, new_tee_time, result }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Error in tee-time-update:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
