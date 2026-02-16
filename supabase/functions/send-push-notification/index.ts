import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface NotificationPayload {
  player_ids?: string[]
  title: string
  body: string
  data?: Record<string, unknown>
  notification_type?: string
  priority?: 'low' | 'normal' | 'high'
  persist_notification?: boolean
}

interface DeliveryResult {
  player_id: string
  platform: string | null
  success: boolean
  error?: string
  fcm_error_code?: string
}

interface PushTokenRow {
  player_id: string
  token: string
  platform: string | null
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const payload: NotificationPayload = await req.json()
    const {
      player_ids,
      title,
      body,
      data = {},
      notification_type = 'system',
      priority = 'normal',
      persist_notification = true,
    } = payload

    const uniquePlayerIds = [...new Set((player_ids || []).filter(Boolean))]

    if (uniquePlayerIds.length === 0) {
      throw new Error('player_ids is required')
    }

    if (!title || !body) {
      throw new Error('title and body are required')
    }

    const fcmData = toFcmData(data)

    let persisted = 0
    if (persist_notification) {
      const notificationRows = uniquePlayerIds.map((playerId) => ({
        player_id: playerId,
        type: notification_type,
        title,
        body,
        data,
        priority,
        sent_at: new Date().toISOString(),
        read_at: null,
      }))

      const { error: persistError } = await supabaseClient
        .from('notifications')
        .insert(notificationRows)

      if (persistError) {
        throw persistError
      }

      persisted = notificationRows.length
    }

    // Get FCM tokens for the players
    const { data: tokens, error: tokensError } = await supabaseClient
      .from('push_tokens')
      .select('player_id, token, platform')
      .in('player_id', uniquePlayerIds)
      .eq('is_active', true)

    if (tokensError) throw tokensError

    if (!tokens || tokens.length === 0) {
      console.log('No active push tokens found for players:', uniquePlayerIds)
      return new Response(
        JSON.stringify({
          success: true,
          sent: 0,
          failed: 0,
          total: 0,
          targeted_players: uniquePlayerIds.length,
          persisted,
          message: 'No active tokens found',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Get Firebase service account credentials from environment
    const firebaseCredentials = Deno.env.get('FIREBASE_SERVICE_ACCOUNT')
    if (!firebaseCredentials) {
      console.error('FIREBASE_SERVICE_ACCOUNT not configured')
      return new Response(
        JSON.stringify({
          success: false,
          error: 'FIREBASE_SERVICE_ACCOUNT not configured',
          sent: 0,
          failed: tokens.length,
          total: tokens.length,
          targeted_players: uniquePlayerIds.length,
          persisted,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const serviceAccount = JSON.parse(firebaseCredentials)

    // Get OAuth2 access token for Firebase
    const accessToken = await getAccessToken(serviceAccount)

    // Send notifications via FCM HTTP v1 API
    const projectId = serviceAccount.project_id
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`

    const pushTokens = (tokens ?? []) as PushTokenRow[]

    const results: DeliveryResult[] = await Promise.all(
      pushTokens.map(async (tokenData): Promise<DeliveryResult> => {
        try {
          if (isExpoPushToken(tokenData.token)) {
            return {
              player_id: tokenData.player_id,
              platform: tokenData.platform,
              success: false,
              error: 'Unsupported Expo push token for FCM endpoint',
              fcm_error_code: 'UNSUPPORTED_TOKEN_TYPE',
            }
          }

          const normalizedPlatform = normalizePlatform(tokenData.platform)

          const fcmMessage: Record<string, unknown> = {
            token: tokenData.token,
            notification: {
              title,
              body,
            },
            data: fcmData,
          }

          if (normalizedPlatform === 'ios') {
            fcmMessage.apns = {
              headers: {
                'apns-priority': priority === 'high' ? '10' : '5',
              },
              payload: {
                aps: {
                  sound: 'default',
                  badge: 1,
                },
              },
            }
          } else if (normalizedPlatform === 'android') {
            fcmMessage.android = {
              priority: priority === 'high' ? 'high' : 'normal',
              notification: {
                sound: 'default',
                channel_id: 'default',
              },
            }
          } else if (normalizedPlatform === 'web') {
            fcmMessage.webpush = {
              headers: {
                Urgency: priority === 'high' ? 'high' : 'normal',
              },
            }
          }

          const response = await fetch(fcmUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ message: fcmMessage }),
          })

          if (!response.ok) {
            const responseText = await response.text()
            const parsed = parseFcmResponseError(responseText)
            console.error(`Failed to send to ${tokenData.player_id} (${tokenData.platform}):`, responseText)

            return {
              player_id: tokenData.player_id,
              platform: tokenData.platform,
              success: false,
              error: parsed.message,
              fcm_error_code: parsed.code,
            }
          }

          return { player_id: tokenData.player_id, platform: tokenData.platform, success: true }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown send error'
          console.error(`Unexpected send error for ${tokenData.player_id} (${tokenData.platform}):`, error)
          return {
            player_id: tokenData.player_id,
            platform: tokenData.platform,
            success: false,
            error: errorMessage,
          }
        }
      })
    )

    const successful = results.filter((r) => r.success).length
    const failures = results.filter((r) => !r.success)
    const failed = failures.length
    const hasThirdPartyAuthError = failures.some((f) => f.fcm_error_code === 'THIRD_PARTY_AUTH_ERROR')
    const sent_by_platform = summarizeByPlatform(results.filter((r) => r.success))
    const failures_by_platform = summarizeByPlatform(failures)
    const failures_by_code = summarizeByErrorCode(failures)

    console.log(`Sent ${successful} notifications, ${failed} failed`)

    return new Response(
      JSON.stringify({
        success: true,
        sent: successful,
        failed,
        total: tokens.length,
        targeted_players: uniquePlayerIds.length,
        persisted,
        failures: failures.slice(0, 10),
        sent_by_platform,
        failures_by_platform,
        failures_by_code,
        warning: hasThirdPartyAuthError
          ? 'FCM returned THIRD_PARTY_AUTH_ERROR for at least one token. If these are iOS devices, configure APNs authentication in Firebase Console > Project Settings > Cloud Messaging.'
          : undefined,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    console.error('Error sending push notification:', error)
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

function toFcmData(data: Record<string, unknown>): Record<string, string> {
  return Object.entries(data || {}).reduce((acc, [key, value]) => {
    if (value === null || value === undefined) {
      return acc
    }

    acc[key] = typeof value === 'string' ? value : JSON.stringify(value)
    return acc
  }, {} as Record<string, string>)
}

function normalizePlatform(platform: string | null | undefined): 'ios' | 'android' | 'web' | null {
  if (!platform) return null

  const normalized = platform.toLowerCase()
  if (normalized === 'ios' || normalized === 'android' || normalized === 'web') {
    return normalized
  }

  return null
}

function isExpoPushToken(token: string): boolean {
  return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[')
}

function summarizeByPlatform(results: DeliveryResult[]): Record<string, number> {
  return results.reduce((acc, result) => {
    const key = normalizePlatform(result.platform) ?? result.platform ?? 'unknown'
    acc[key] = (acc[key] ?? 0) + 1
    return acc
  }, {} as Record<string, number>)
}

function summarizeByErrorCode(results: DeliveryResult[]): Record<string, number> {
  return results.reduce((acc, result) => {
    const key = result.fcm_error_code ?? 'UNKNOWN'
    acc[key] = (acc[key] ?? 0) + 1
    return acc
  }, {} as Record<string, number>)
}

function toBase64Url(input: string): string {
  return btoa(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function getAccessToken(serviceAccount: any): Promise<string> {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  
  const now = Math.floor(Date.now() / 1000)
  const claims = toBase64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  }))
  
  const signatureInput = `${header}.${claims}`
  
  // Import private key
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(serviceAccount.private_key),
    {
      name: 'RSASSA-PKCS1-v1_5',
      hash: 'SHA-256',
    },
    false,
    ['sign']
  )
  
  // Sign the JWT
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signatureInput)
  )
  
  const sig = toBase64Url(String.fromCharCode(...new Uint8Array(signature)))
  
  const jwt = `${signatureInput}.${sig}`
  
  // Exchange JWT for access token
  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${jwt}`,
  })
  
  if (!tokenResponse.ok) {
    const errBody = await tokenResponse.text()
    console.error('OAuth2 token exchange failed:', tokenResponse.status, errBody)
    throw new Error(`Failed to get access token: ${tokenResponse.status} ${errBody}`)
  }
  
  const tokenData = await tokenResponse.json()
  return tokenData.access_token
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  // Handle both literal \n and actual newlines in the PEM string
  const normalized = pem.replace(/\\n/g, '\n')
  const b64 = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s/g, '')
  
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

function parseFcmResponseError(responseText: string): { message: string; code?: string } {
  try {
    const parsed = JSON.parse(responseText)
    const message = parsed?.error?.message ?? responseText
    const details = Array.isArray(parsed?.error?.details) ? parsed.error.details : []
    const fcmDetail = details.find(
      (detail: any) => detail?.['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError'
    )
    const code = fcmDetail?.errorCode ?? parsed?.error?.status
    return { message, code }
  } catch {
    return { message: responseText }
  }
}
