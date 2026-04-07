import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { StatusBar } from 'expo-status-bar';
import { Picker } from '@react-native-picker/picker';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';

const makeStyles = (colors) => StyleSheet.create({
  title: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: colors.textPrimary,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.semibold,
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  infoText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  successText: {
    fontSize: Typography.md,
    color: Colors.success,
    lineHeight: 20,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: BorderRadius.card,
    overflow: 'hidden',
  },
  picker: {
    width: '100%',
    color: colors.textPrimary,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countPill: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    minWidth: 28,
    alignItems: 'center',
  },
  countPillText: {
    color: Colors.white,
    fontWeight: Typography.bold,
    fontSize: 12,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: Spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
    marginTop: 1,
  },
  checkboxChecked: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  checkboxMark: {
    color: Colors.white,
    fontWeight: Typography.bold,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: Typography.sm,
    color: colors.textPrimary,
    lineHeight: 18,
    marginTop: 1,
  },
  primaryButton: {
    marginTop: Spacing.md,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: BorderRadius.button,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: Colors.white,
    fontSize: Typography.md,
    fontWeight: Typography.bold,
  },
  linkButton: {
    marginTop: Spacing.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  linkButtonText: {
    color: Colors.primary,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },
  signupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  signupName: {
    fontSize: Typography.md,
    color: colors.textPrimary,
    fontWeight: Typography.semibold,
  },
  signupMeta: {
    fontSize: Typography.sm,
    color: colors.textLight,
    marginTop: 2,
  },
  paidPill: {
    backgroundColor: Colors.success,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginLeft: Spacing.sm,
  },
  paidPillText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: Typography.bold,
  },
  alert: {
    borderRadius: BorderRadius.card,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  alertError: {
    backgroundColor: Colors.errorLight,
    borderWidth: 1,
    borderColor: Colors.error,
  },
  alertText: {
    color: Colors.error,
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
  },
  searchInput: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: BorderRadius.card,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    color: colors.textPrimary,
  },
});

export default function SeasonSignupScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, isLinked } = useAuth();

  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [signups, setSignups] = useState([]);
  const [playerSignup, setPlayerSignup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signupsLoading, setSignupsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');

  const selectedSeason = useMemo(
    () => seasons.find((s) => s.id === selectedSeasonId),
    [seasons, selectedSeasonId]
  );

  const filteredSignups = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    if (!q) return signups;
    return signups.filter((s) => (s.player_name || '').toLowerCase().includes(q));
  }, [signups, rosterSearch]);

  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        setLoading(true);
        setError(null);

        const currentDate = new Date().toISOString().split('T')[0];

        const { data, error: fetchError } = await supabase
          .from('seasons')
          .select('id, name, start_date, end_date, is_active')
          .eq('is_active', true)
          .gte('start_date', currentDate)
          .order('start_date', { ascending: true });

        if (fetchError) throw fetchError;

        setSeasons(Array.isArray(data) ? data : []);
        if (data && data.length > 0) {
          setSelectedSeasonId(data[0].id);
        } else {
          setSelectedSeasonId('');
        }
      } catch (err) {
        console.error('Error fetching seasons:', err);
        setError('Failed to load seasons. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    fetchSeasons();
  }, []);

  useEffect(() => {
    if (!selectedSeasonId) return;

    const fetchSignups = async () => {
      try {
        setSignupsLoading(true);
        setError(null);

        const { data: signupsData, error: signupsError } = await supabase.rpc(
          'get_season_signups',
          { p_season_id: selectedSeasonId }
        );

        if (signupsError) throw signupsError;
        setSignups(Array.isArray(signupsData) ? signupsData : []);

        if (user && isLinked) {
          const { data: playerSignupData, error: playerSignupError } =
            await supabase.rpc('get_player_season_signup', {
              p_season_id: selectedSeasonId,
            });

          if (playerSignupError) {
            console.error('Error checking player signup:', playerSignupError);
            setPlayerSignup(null);
          } else {
            const isValidSignup =
              !!playerSignupData &&
              typeof playerSignupData === 'object' &&
              playerSignupData.season_id === selectedSeasonId &&
              !!playerSignupData.signed_up_at;
            setPlayerSignup(isValidSignup ? playerSignupData : null);
          }
        } else {
          setPlayerSignup(null);
        }
      } catch (err) {
        console.error('Error fetching signups:', err);
        setError('Failed to load signups. Please try again.');
      } finally {
        setSignupsLoading(false);
      }
    };

    fetchSignups();
  }, [selectedSeasonId, user, isLinked]);

  const handleSignUp = useCallback(async () => {
    if (!selectedSeasonId) return;
    if (!rulesAccepted) {
      Alert.alert('Rules Agreement Required', 'Please accept the rules and guidelines before signing up.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const { data, error: signupError } = await supabase.rpc('sign_up_for_season', {
        p_season_id: selectedSeasonId,
      });

      if (signupError) throw signupError;

      setPlayerSignup(data || null);
      setRulesAccepted(false);

      const { data: refreshedSignups, error: refreshedError } = await supabase.rpc(
        'get_season_signups',
        { p_season_id: selectedSeasonId }
      );

      if (!refreshedError) {
        setSignups(Array.isArray(refreshedSignups) ? refreshedSignups : []);
      }
    } catch (err) {
      console.error('Error signing up:', err);
      setError('Failed to sign up for this season. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedSeasonId, rulesAccepted]);

  if (loading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <LoadingSpinner text="Loading seasons..." color={Colors.primary} />
      </View>
    );
  }

  if (!selectedSeasonId) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <ScrollView style={CommonStyles.scrollContent} contentContainerStyle={{ padding: Spacing.md }}>
          <Text style={styles.title}>Season Signup</Text>
          <EnhancedCard>
            <Text style={styles.infoText}>
              No active upcoming seasons are currently available for signup. Please check back later.
            </Text>
          </EnhancedCard>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      <ScrollView style={CommonStyles.scrollContent} contentContainerStyle={{ padding: Spacing.md }}>
        <Text style={styles.title}>Season Signup</Text>

        {error ? (
          <View style={[styles.alert, styles.alertError]}>
            <Text style={styles.alertText}>{error}</Text>
          </View>
        ) : null}

        <EnhancedCard style={{ marginBottom: Spacing.md }}>
          <Text style={styles.sectionTitle}>Season</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={selectedSeasonId}
              onValueChange={(value) => setSelectedSeasonId(value)}
              style={styles.picker}
            >
              {seasons.map((season) => (
                <Picker.Item key={season.id} label={season.name} value={season.id} />
              ))}
            </Picker>
          </View>
        </EnhancedCard>

        {playerSignup ? (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={styles.sectionTitle}>You’re all set</Text>
            <Text style={styles.successText}>
              You signed up on{' '}
              <Text style={{ fontWeight: Typography.bold }}>
                {new Date(playerSignup.signed_up_at).toLocaleDateString()}
              </Text>
              .
            </Text>
          </EnhancedCard>
        ) : (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={styles.sectionTitle}>Sign Up for {selectedSeason?.name || 'Season'}</Text>

            {!user || !isLinked ? (
              <Text style={styles.infoText}>
                Please log in (and make sure your account is linked) to sign up.
              </Text>
            ) : (
              <>
                <Text style={styles.infoText}>
                  By signing up, you agree to follow the SAPS rules and guidelines for the upcoming season.
                </Text>

                <TouchableOpacity
                  style={styles.checkboxRow}
                  onPress={() => setRulesAccepted((prev) => !prev)}
                  disabled={submitting}
                >
                  <View style={[styles.checkbox, rulesAccepted ? styles.checkboxChecked : null]}>
                    {rulesAccepted ? <Text style={styles.checkboxMark}>✓</Text> : null}
                  </View>
                  <Text style={styles.checkboxLabel}>
                    I have read and agree to the SAPS rules, bylaws, and code of conduct
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.primaryButton, (!rulesAccepted || submitting) ? styles.primaryButtonDisabled : null]}
                  onPress={handleSignUp}
                  disabled={!rulesAccepted || submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color={Colors.white} />
                  ) : (
                    <Text style={styles.primaryButtonText}>Sign Up</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.linkButton}
                  onPress={() => navigation.navigate('RulesAndBylaws')}
                >
                  <Text style={styles.linkButtonText}>View Rules & Bylaws</Text>
                </TouchableOpacity>
              </>
            )}
          </EnhancedCard>
        )}

        <EnhancedCard>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Players Signed Up</Text>
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{filteredSignups.length}</Text>
            </View>
          </View>

          <TextInput
            value={rosterSearch}
            onChangeText={setRosterSearch}
            placeholder="Search players"
            placeholderTextColor={Colors.textMuted}
            autoCorrect={false}
            style={styles.searchInput}
          />

          {signupsLoading ? (
            <View style={{ paddingVertical: Spacing.lg }}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : filteredSignups.length === 0 ? (
            <Text style={styles.infoText}>
              {rosterSearch.trim()
                ? 'No players match your search.'
                : 'No players have signed up yet. Be the first!'}
            </Text>
          ) : (
            <View style={{ marginTop: Spacing.sm }}>
              {filteredSignups.map((s) => (
                <View key={s.signup_id} style={styles.signupRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.signupName}>{s.player_name}</Text>
                    <Text style={styles.signupMeta}>
                      Signed up {new Date(s.signed_up_at).toLocaleDateString()}
                    </Text>
                  </View>
                  {s.paid_in_full ? (
                    <View style={styles.paidPill}>
                      <Text style={styles.paidPillText}>Paid</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </EnhancedCard>
      </ScrollView>
    </View>
  );
}

