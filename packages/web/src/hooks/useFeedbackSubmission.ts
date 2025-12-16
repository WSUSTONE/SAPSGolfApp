import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import type { Database } from '@saps-golf/shared/types/supabase';

const FEEDBACK_COOLDOWN_MS = 10_000;
const MESSAGE_MIN = 5;
const MESSAGE_MAX = 2000;

type SubmitFeedbackArgs = {
  email?: string;
  category?: string;
  message: string;
};

const hashText = async (text: string): Promise<string | null> => {
  if (!text) return null;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(text);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (error) {
    console.warn('[useFeedbackSubmission] Failed to hash text', error);
  }
  return null;
};

const fetchClientIp = async (): Promise<string | null> => {
  const endpoints = [
    'https://api.ipify.org?format=json',
    'https://api64.ipify.org?format=json',
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint);
      if (!response.ok) continue;
      const data = await response.json();
      if (data?.ip) return data.ip as string;
    } catch (error) {
      console.warn('[useFeedbackSubmission] Failed to fetch IP from', endpoint, error);
    }
  }
  return null;
};

export const useFeedbackSubmission = () => {
  const supabase = useSupabase();
  const [ipHash, setIpHash] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownMs, setCooldownMs] = useState(0);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      const ip = await fetchClientIp();
      if (!ip || !isMounted) return;
      const hashed = await hashText(ip);
      if (isMounted && hashed) {
        setIpHash(hashed);
      }
    })();

    return () => {
      isMounted = false;
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cooldownMs <= 0) {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
      return;
    }

    cooldownTimerRef.current = setInterval(() => {
      setCooldownMs((prev) => {
        if (prev <= 1000) {
          if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
          }
          return 0;
        }
        return prev - 1000;
      });
    }, 1000);

    return () => {
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, [cooldownMs]);

  const cooldownSeconds = useMemo(
    () => (cooldownMs > 0 ? Math.ceil(cooldownMs / 1000) : 0),
    [cooldownMs],
  );

  const submitFeedback = useCallback(
    async ({ email, category, message }: SubmitFeedbackArgs) => {
      const trimmedMessage = message.trim();
      if (trimmedMessage.length < MESSAGE_MIN) {
        throw new Error('Feedback is too short.');
      }
      if (trimmedMessage.length > MESSAGE_MAX) {
        throw new Error('Feedback is too long.');
      }
      if (cooldownSeconds > 0) {
        throw new Error('Please wait before sending more feedback.');
      }

      setIsSubmitting(true);
      setError(null);

      const payload: Database['public']['Functions']['submit_feedback']['Args'] = {
        p_email: email?.trim() || null,
        p_category: category?.trim() || null,
        p_message: trimmedMessage,
        p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        p_ip_hash: ipHash,
        p_metadata: {
          path: typeof window !== 'undefined' ? window.location.pathname : null,
          url: typeof window !== 'undefined' ? window.location.href : null,
          viewport:
            typeof window !== 'undefined'
              ? { width: window.innerWidth, height: window.innerHeight }
              : null,
        },
        p_source: 'web',
      };

      try {
        const { error: rpcError } = await supabase.rpc('submit_feedback', payload);
        if (rpcError) {
          throw rpcError;
        }
        setCooldownMs(FEEDBACK_COOLDOWN_MS);
        return { success: true } as const;
      } catch (rpcError) {
        const message =
          rpcError instanceof Error
            ? rpcError.message
            : 'Unable to submit feedback right now.';
        setError(message);
        throw new Error(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [supabase, cooldownSeconds, ipHash],
  );

  return {
    submitFeedback,
    isSubmitting,
    error,
    cooldownSeconds,
    limits: {
      minLength: MESSAGE_MIN,
      maxLength: MESSAGE_MAX,
      cooldownMs: FEEDBACK_COOLDOWN_MS,
    },
  };
};

export type FeedbackSubmissionHook = ReturnType<typeof useFeedbackSubmission>;
