import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import type { Database } from '@saps-golf/core/types/supabase';
import type { Player } from '@saps-golf/core';

const FEEDBACK_COOLDOWN_MS = 10_000;
const MESSAGE_MIN = 5;
const MESSAGE_MAX = 2000;

type SubmitFeedbackArgs = {
  email?: string;
  player?: Player | null;
  category?: string;
  message: string;
};

export const useFeedbackSubmission = () => {
  const supabase = useSupabase();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldownMs, setCooldownMs] = useState(0);
  const cooldownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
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
    async ({ email, player, category, message }: SubmitFeedbackArgs) => {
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

      const payload = {
        p_email: email?.trim() || null,
        p_category: category?.trim() || null,
        p_message: trimmedMessage,
        p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        p_ip_hash: null,
        p_metadata: {
          path: typeof window !== 'undefined' ? window.location.pathname : null,
          url: typeof window !== 'undefined' ? window.location.href : null,
          viewport:
            typeof window !== 'undefined'
              ? { width: window.innerWidth, height: window.innerHeight }
              : null,
        },
        p_source: 'web',
        p_player_id: player?.id || null,
        p_player_name: player?.name || null,
      };

      try {
        const { error: rpcError } = await supabase.rpc('submit_feedback', payload as any);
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
    [supabase, cooldownSeconds],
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
