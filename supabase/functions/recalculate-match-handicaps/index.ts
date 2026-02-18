/**
 * Edge Function: recalculate-match-handicaps
 *
 * Recalculates player_handicap / opponent_handicap for all scheduled matches
 * on a target date (defaults to tomorrow) using current player indexes.
 *
 * Invoke manually:
 *   POST /functions/v1/recalculate-match-handicaps
 *   Body (optional): { "date": "2026-02-19" }
 *
 * Scheduled invocation (pg_cron or Supabase scheduled functions):
 *   Call daily at e.g. 06:00 UTC with no body — will process tomorrow's matches.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Determine target date: body param or tomorrow
    let targetDate: string;
    try {
      const body = await req.json();
      targetDate = body?.date ?? null;
    } catch {
      targetDate = null as any;
    }

    if (!targetDate) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      targetDate = tomorrow.toISOString().split('T')[0];
    }

    console.log(`[recalculate-match-handicaps] Recalculating for date: ${targetDate}`);

    const { data, error } = await supabase.rpc('recalculate_handicaps_for_date', {
      p_date: targetDate,
    });

    if (error) {
      console.error('[recalculate-match-handicaps] RPC error:', error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    console.log('[recalculate-match-handicaps] Result:', data);

    return new Response(JSON.stringify({ success: true, result: data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('[recalculate-match-handicaps] Unexpected error:', err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
