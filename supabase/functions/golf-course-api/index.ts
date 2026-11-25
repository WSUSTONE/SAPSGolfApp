import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const API_BASE_URL = 'https://api.golfcourseapi.com/v1'

/**
 * GolfCourseAPI proxy
 * Keeps the GolfCourseAPI key (secret GOLFCOURSE_API_KEY) on the server.
 * Admins only. Body: { action: 'search', query } or { action: 'course', id }.
 * Returns GolfCourseAPI's response body and status unchanged.
 */

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const apiKey = Deno.env.get('GOLFCOURSE_API_KEY')
    if (!apiKey) {
      return jsonResponse({ error: 'GOLFCOURSE_API_KEY is not configured' }, 500)
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } }
    )

    const { data: isAdmin, error: adminError } = await supabaseClient.rpc('is_app_admin')
    if (adminError || isAdmin !== true) {
      return jsonResponse({ error: 'Admin access required' }, 403)
    }

    const { action, query, id } = await req.json()

    let url: string
    if (action === 'search' && typeof query === 'string' && query.trim()) {
      url = `${API_BASE_URL}/search?search_query=${encodeURIComponent(query.trim())}`
    } else if (action === 'course' && id != null && String(id).trim()) {
      url = `${API_BASE_URL}/courses/${encodeURIComponent(String(id).trim())}`
    } else {
      return jsonResponse({ error: "Expected { action: 'search', query } or { action: 'course', id }" }, 400)
    }

    const upstream = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Key ${apiKey}` },
    })

    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500)
  }
})
