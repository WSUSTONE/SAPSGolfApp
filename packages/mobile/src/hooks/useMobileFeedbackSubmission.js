import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Platform } from 'react-native';
import * as Network from 'expo-network';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { supabase } from '../config/supabase';

const FEEDBACK_COOLDOWN_MS = 10_000;
const MESSAGE_MIN = 5;
const MESSAGE_MAX = 2_000;

const hashText = async (text) => {
  if (!text) return null;
  try {
    return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
  } catch (error) {
    console.warn('[useMobileFeedbackSubmission] Failed to hash text', error);
    return null;
  }
};

const fetchIpAddress = async () => {
  try {
    return await Network.getIpAddressAsync();
  } catch (error) {
    console.warn('[useMobileFeedbackSubmission] Failed to fetch IP address', error);
    return null;
  }
};

export const useMobileFeedbackSubmission = () => {
  const [ipHash, setIpHash] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownMs, setCooldownMs] = useState(0);
  const cooldownTimerRef = useRef(null);

  useEffect(() => {
    let isMounted = true;

    (async () => {
      const ip = await fetchIpAddress();
      if (!ip || !isMounted) return;
      const hashed = await hashText(ip);
      if (isMounted) {
        setIpHash(hashed);
      }
    })();

    return () => {
      isMounted = false;
      if (cooldownTimerRef.current) {
        clearInterval(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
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
    async ({ category, message, playerId, playerName }) => {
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

      const windowDims = Dimensions.get('window');
      const metadata = {
        platform: Platform.OS,
        platformVersion: Platform.Version,
        appVersion:
          Constants?.expoConfig?.version ||
          Constants?.manifest?.version ||
          null,
        deviceName: Constants?.deviceName ?? null,
        viewport: {
          width: Math.round(windowDims.width),
          height: Math.round(windowDims.height),
        },
      };

      const payload = {
        p_player_id: playerId || null,
        p_player_name: playerName?.trim() || 'Anonymous',
        p_category: category?.trim() || null,
        p_message: trimmedMessage,
        p_user_agent: `${Platform.OS}; ${Platform.Version}`,
        p_ip_hash: ipHash,
        p_metadata: metadata,
        p_source: 'mobile',
      };

      try {
        const { error: rpcError } = await supabase.rpc('submit_feedback', payload);
        if (rpcError) {
          throw rpcError;
        }
        setCooldownMs(FEEDBACK_COOLDOWN_MS);
        return { success: true };
      } catch (rpcError) {
        const messageText =
          rpcError instanceof Error
            ? rpcError.message
            : 'Unable to submit feedback right now.';
        setError(messageText);
        throw new Error(messageText);
      } finally {
        setIsSubmitting(false);
      }
    },
    [cooldownSeconds, ipHash],
  );

  const clearError = useCallback(() => setError(null), []);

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
    clearError,
  };
};

export default useMobileFeedbackSubmission;
