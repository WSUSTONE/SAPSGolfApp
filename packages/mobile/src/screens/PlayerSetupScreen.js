import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useTheme } from '../contexts/ThemeContext';

export default function PlayerSetupScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, refreshPlayerLink, signOut } = useAuth();
  const [isChecking, setIsChecking] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [existingPlayer, setExistingPlayer] = useState(null);
  const [showClaimOption, setShowClaimOption] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showAlreadyClaimed, setShowAlreadyClaimed] = useState(false);

  const resolveJoinYear = (playerRecord) => {
    if (!playerRecord) return null;
    if (playerRecord.year_joined != null) return Number(playerRecord.year_joined);
    if (playerRecord.years_active != null) return new Date().getFullYear() - Number(playerRecord.years_active);
    return null;
  };
  
  const [form, setForm] = useState({
    name: user?.user_metadata?.full_name || '',
    email: user?.email || '',
    phone: '',
    index: '0',
    dateOfBirth: '',
    yearJoined: String(new Date().getFullYear()),
    discordHandle: '',
  });

  useEffect(() => {
    checkPlayerProfile();
  }, [user]);

  const checkPlayerProfile = async () => {
    if (!user?.email) {
      setIsChecking(false);
      return;
    }

    try {
      const normalizedEmail = user.email.toLowerCase().trim();
      
      // Check if player profile exists for this email
      const { data: emailStatus, error: statusError } = await supabase.rpc('check_email_auth_status', {
        p_email: normalizedEmail
      });

      if (statusError) {
        console.error('Failed to check email status:', statusError);
        setError('Unable to check player profile. Please try again.');
        setIsChecking(false);
        return;
      }

      if (emailStatus?.player_exists && emailStatus.player_id) {
        // Player profile exists - check if already claimed
        if (emailStatus.is_claimed) {
          // If this auth user is already mapped, suppress noisy popup and let auth context settle.
          const { data: existingMapping } = await supabase
            .from('player_auth_mappings')
            .select('player_id')
            .eq('auth_user_id', user.id)
            .limit(1);

          const linkedToCurrentUser = Boolean(existingMapping && existingMapping.length > 0);

          if (!linkedToCurrentUser) {
            setShowAlreadyClaimed(true);
          }

          setShowClaimOption(false);
          setShowCreateForm(false);
          return;
        }
        
        // Unclaimed player - fetch full details and offer to claim
        const { data: playerData, error: playerError } = await supabase
          .from('players')
          .select('*')
          .eq('id', emailStatus.player_id)
          .single();

        if (playerError) {
          console.error('Failed to fetch player details:', playerError);
          setShowCreateForm(true);
        } else {
          setExistingPlayer(playerData);
          setShowClaimOption(true);
          setForm({
            name: playerData.name || '',
            email: playerData.email || user.email,
            phone: playerData.phone || '',
            index: String(playerData.index || 0),
            dateOfBirth: playerData.date_of_birth ? playerData.date_of_birth.split('T')[0] : '',
            yearJoined: String(resolveJoinYear(playerData) || new Date().getFullYear()),
            discordHandle: playerData.discord_handle || '',
          });
        }
      } else {
        // No player profile exists - show create form
        setShowCreateForm(true);
        setForm(prev => ({ ...prev, email: user.email || '' }));
      }
    } catch (err) {
      console.error('Error checking player profile:', err);
      setError('An error occurred. Please try again.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleClaimProfile = async () => {
    if (!existingPlayer || !user) return;

    setIsSubmitting(true);
    setError(null);

    try {
      // Link existing player to auth account
      const { error: linkError } = await supabase.rpc('link_player_to_auth', {
        p_player_id: existingPlayer.id,
        p_auth_user_id: user.id,
        p_email: user.email,
        p_notes: 'Self-service signup - claimed existing profile'
      });

      if (linkError) {
        // If the link already exists for THIS user, treat as success
        const isAlreadyLinked =
          linkError.code === '23505' ||
          linkError.message?.toLowerCase().includes('duplicate') ||
          linkError.message?.toLowerCase().includes('already');

        if (isAlreadyLinked) {
          const { data: myMapping } = await supabase
            .from('player_auth_mappings')
            .select('player_id')
            .eq('auth_user_id', user.id)
            .eq('player_id', existingPlayer.id)
            .single();

          if (myMapping) {
            Alert.alert('Already Linked', 'This profile is already linked to your account.');
            return;
          }
        }

        throw new Error(
          linkError.message?.includes('already')
            ? 'This player profile is already linked to another account. Please contact an administrator.'
            : linkError.message || 'Failed to link player profile'
        );
      }

      await refreshPlayerLink();
    } catch (err) {
      setError(err.message || 'Failed to claim player profile.');
      Alert.alert('Error', err.message || 'Failed to claim player profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateProfile = async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      if (!user) {
        throw new Error('You must be logged in to create a profile');
      }

      if (!form.name || !form.email) {
        throw new Error('Name and email are required');
      }

      // Create new player using RPC
      const { data: newPlayer, error: createError } = await supabase.rpc('create_player_for_signup', {
        p_name: form.name.trim(),
        p_email: form.email.trim().toLowerCase(),
        p_phone: form.phone.trim() || null,
        p_index: parseFloat(form.index) || 0,
        p_date_of_birth: form.dateOfBirth.trim() || null,
        p_year_joined: parseInt(form.yearJoined, 10) || null,
      });

      if (createError) {
        // Detect duplicate email — guide user to claim flow instead of showing raw DB error
        const isDuplicate =
          createError.code === '23505' ||
          createError.message?.toLowerCase().includes('duplicate') ||
          createError.message?.toLowerCase().includes('players_email_key') ||
          createError.message?.toLowerCase().includes('already exists');

        if (isDuplicate) {
          await _redirectToClaimForEmail(form.email.trim().toLowerCase());
          return;
        }

        throw new Error(createError.message || 'Failed to create player profile');
      }

      if (!newPlayer) {
        throw new Error('Failed to create player profile — please try again');
      }

      // Updated SQL returns already_exists:true when a player with this email
      // already exists rather than throwing a constraint error
      if (newPlayer.already_exists) {
        await _redirectToClaimForEmail(form.email.trim().toLowerCase(), newPlayer.id);
        return;
      }

      // Update discord_handle if provided — non-fatal if this fails
      if (form.discordHandle.trim()) {
        const { error: discordError } = await supabase
          .from('players')
          .update({ discord_handle: form.discordHandle.trim() })
          .eq('id', newPlayer.id);

        if (discordError) {
          console.warn('Failed to save Discord handle:', discordError);
          // Continue — profile was created, Discord handle can be set later
        }
      }

      // Link new player to auth account
      const { error: linkError } = await supabase.rpc('link_player_to_auth', {
        p_player_id: newPlayer.id,
        p_auth_user_id: user.id,
        p_email: user.email,
        p_notes: 'Self-service signup - new player',
      });

      if (linkError) {
        // Profile was created but linking failed — surface a specific message
        throw new Error(
          'Your profile was created but could not be linked to your account. ' +
          'Please contact an administrator or try signing in again.'
        );
      }

      await refreshPlayerLink();
    } catch (err) {
      setError(err.message || 'Failed to create player profile.');
      Alert.alert('Error', err.message || 'Failed to create player profile.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fetch an existing player by email and transition to the claim UI.
  // playerId is optional — if we already know it from the RPC response we
  // can skip the extra SELECT.
  const _redirectToClaimForEmail = async (email, playerId = null) => {
    let playerData = null;

    if (playerId) {
      const { data } = await supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .single();
      playerData = data;
    } else {
      const { data } = await supabase
        .from('players')
        .select('*')
        .eq('email', email)
        .single();
      playerData = data;
    }

    if (playerData) {
      setExistingPlayer(playerData);
      setShowCreateForm(false);
      setShowClaimOption(true);
      setError(
        'A player with this email already exists. ' +
        'You can claim the existing profile below.'
      );
    } else {
      setError(
        'A player with this email already exists but could not be loaded. ' +
        'Please contact an administrator.'
      );
    }
  };

  if (isChecking) {
    return (
      <View style={styles.loadingContainer}>
        <LoadingSpinner text="Checking for existing profile..." color={colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Please log in to continue</Text>
      </View>
    );
  }

  if (showAlreadyClaimed) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', padding: 32 }]}>
        <StatusBar style="auto" />
        <Text style={{ fontSize: 48, marginBottom: 16 }}>🔒</Text>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.textPrimary, textAlign: 'center', marginBottom: 12 }}>
          Profile Already Claimed
        </Text>
        <Text style={{ fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 }}>
          The player profile associated with{'\n'}
          <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{user.email}</Text>
          {'\n'}is already linked to a different account.{'\n\n'}
          Please contact a league administrator to resolve this.
        </Text>
        <TouchableOpacity
          style={[styles.secondaryButton, { width: '100%' }]}
          onPress={signOut}
        >
          <Text style={styles.secondaryButtonText}>Sign Out & Try Another Account</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>🏌️ Complete Your Profile</Text>
        </View>

        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Show claim option if existing player found */}
        {showClaimOption && existingPlayer && (
          <View style={styles.form}>
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>
                We found an existing player profile for <Text style={styles.boldText}>{existingPlayer.name}</Text> with your email address.
              </Text>
            </View>

            <View style={styles.profileCard}>
              <Text style={styles.profileTitle}>Existing Profile</Text>
              <View style={styles.profileDetail}>
                <Text style={styles.profileLabel}>Name:</Text>
                <Text style={styles.profileValue}>{existingPlayer.name}</Text>
              </View>
              <View style={styles.profileDetail}>
                <Text style={styles.profileLabel}>Email:</Text>
                <Text style={styles.profileValue}>{existingPlayer.email}</Text>
              </View>
              {existingPlayer.phone && (
                <View style={styles.profileDetail}>
                  <Text style={styles.profileLabel}>Phone:</Text>
                  <Text style={styles.profileValue}>{existingPlayer.phone}</Text>
                </View>
              )}
              <View style={styles.profileDetail}>
                <Text style={styles.profileLabel}>Handicap Index:</Text>
                <Text style={styles.profileValue}>{existingPlayer.index?.toFixed(1) || 'Not set'}</Text>
              </View>
              <View style={styles.profileDetail}>
                <Text style={styles.profileLabel}>Year Joined:</Text>
                <Text style={styles.profileValue}>{resolveJoinYear(existingPlayer) || 'N/A'}</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.primaryButton, isSubmitting && styles.disabledButton]}
              onPress={handleClaimProfile}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.textOnPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Claim This Profile</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.secondaryButton}
              onPress={() => {
                setShowClaimOption(false);
                setShowCreateForm(true);
                setForm({
                  name: '',
                  email: user?.email || '',
                  phone: '',
                  index: '0',
                  dateOfBirth: '',
                  yearJoined: String(new Date().getFullYear()),
                  discordHandle: '',
                });
              }}
              disabled={isSubmitting}
            >
              <Text style={styles.secondaryButtonText}>Create New Profile Instead</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Show create form if no existing player or user chose to create new */}
        {showCreateForm && (
          <View style={styles.form}>
            <Text style={styles.subtitle}>
              Please complete your player details. Your account will be reviewed by an administrator.
            </Text>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Name *</Text>
              <TextInput
                style={styles.input}
                value={form.name}
                onChangeText={(text) => setForm({ ...form, name: text })}
                placeholder="Enter your full name"
                autoCapitalize="words"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Email *</Text>
              <TextInput
                style={[styles.input, styles.disabledInput]}
                value={form.email}
                editable={false}
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={form.phone}
                onChangeText={(text) => setForm({ ...form, phone: text })}
                placeholder="Enter your phone number"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Handicap Index</Text>
              <TextInput
                style={styles.input}
                value={form.index}
                onChangeText={(text) => setForm({ ...form, index: text })}
                placeholder="0.0"
                keyboardType="decimal-pad"
              />
              <Text style={styles.helperText}>Optional - can be set by admin later</Text>
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Date of Birth</Text>
              <TextInput
                style={styles.input}
                value={form.dateOfBirth}
                onChangeText={(text) => setForm({ ...form, dateOfBirth: text })}
                placeholder="YYYY-MM-DD"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Year Joined SAPS</Text>
              <TextInput
                style={styles.input}
                value={form.yearJoined}
                onChangeText={(text) => setForm({ ...form, yearJoined: text })}
                placeholder="YYYY"
                keyboardType="number-pad"
              />
            </View>

            <View style={styles.inputContainer}>
              <Text style={styles.label}>Discord Handle</Text>
              <TextInput
                style={styles.input}
                value={form.discordHandle}
                onChangeText={(text) => setForm({ ...form, discordHandle: text })}
                placeholder="e.g., johnsmith"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Text style={styles.helperText}>Optional - your Discord username for league notifications</Text>
            </View>

            <TouchableOpacity 
              style={[styles.primaryButton, isSubmitting && styles.disabledButton]}
              onPress={handleCreateProfile}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <ActivityIndicator color={colors.textOnPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Create Player Profile</Text>
              )}
            </TouchableOpacity>

            {showClaimOption && (
              <TouchableOpacity 
                style={styles.textButton}
                onPress={() => {
                  setShowCreateForm(false);
                  setShowClaimOption(true);
                }}
                disabled={isSubmitting}
              >
                <Text style={styles.textButtonText}>Back to Claim Profile</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Always-visible escape hatch — user may have signed in with wrong account */}
        <TouchableOpacity
          style={styles.signOutLink}
          onPress={signOut}
          disabled={isSubmitting}
        >
          <Text style={styles.signOutLinkText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.backgroundSecondary,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: colors.textLight,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
    marginTop: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: colors.textLight,
    marginBottom: 20,
    textAlign: 'center',
  },
  form: {
    backgroundColor: colors.cardBackground,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  infoBox: {
    backgroundColor: colors.info + '22',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  infoText: {
    fontSize: 14,
    color: colors.info,
  },
  boldText: {
    fontWeight: 'bold',
  },
  profileCard: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  profileDetail: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  profileLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    width: 120,
  },
  profileValue: {
    fontSize: 14,
    color: colors.textLight,
    flex: 1,
  },
  inputContainer: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: colors.cardBackground,
    color: colors.textPrimary,
  },
  disabledInput: {
    backgroundColor: colors.backgroundSecondary,
    color: colors.textLight,
  },
  helperText: {
    fontSize: 12,
    color: colors.textLight,
    marginTop: 4,
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  disabledButton: {
    backgroundColor: colors.textLight,
  },
  primaryButtonText: {
    color: colors.textOnPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  secondaryButtonText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '500',
  },
  textButton: {
    alignItems: 'center',
    padding: 12,
    marginTop: 8,
  },
  textButtonText: {
    color: colors.primary,
    fontSize: 14,
  },
  signOutLink: {
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 8,
  },
  signOutLinkText: {
    color: colors.textLight,
    fontSize: 13,
  },
  errorContainer: {
    backgroundColor: colors.error + '22',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
  },
});
