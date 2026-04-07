import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../config/supabase';
import { Colors, Typography, Spacing, BorderRadius } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * Modal that allows admins to select a player to impersonate.
 */
export const PlayerImpersonationModal = ({ visible, onClose }) => {
  const { impersonatePlayer, isAdmin, player: currentPlayer } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const insets = useSafeAreaInsets();
  const [players, setPlayers] = useState([]);
  const [filteredPlayers, setFilteredPlayers] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState(null);

  useEffect(() => {
    if (visible && isAdmin) {
      fetchPlayers();
    }
  }, [visible, isAdmin]);

  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredPlayers(players);
    } else {
      const term = searchTerm.toLowerCase();
      setFilteredPlayers(
        players.filter(
          (p) =>
            p.name?.toLowerCase().includes(term) ||
            p.email?.toLowerCase().includes(term)
        )
      );
    }
  }, [searchTerm, players]);

  const fetchPlayers = async () => {
    setLoading(true);
    try {
      const { data: allPlayers, error } = await supabase
        .from('players')
        .select('*')
        .order('name');

      if (error) throw error;

      // Exclude current player from the list
      const otherPlayers = (allPlayers || []).filter(
        (p) => p.id !== currentPlayer?.id
      );


      setPlayers(otherPlayers);
      setFilteredPlayers(otherPlayers);
    } catch (error) {
      console.error('Failed to fetch players:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPlayer = (player) => {
    setSelectedPlayer(player);
  };

  const handleImpersonate = async () => {
    if (selectedPlayer) {
      await impersonatePlayer(selectedPlayer);
      handleClose();
    }
  };

  const handleClose = () => {
    setSearchTerm('');
    setSelectedPlayer(null);
    onClose();
  };

  if (!isAdmin) {
    return null;
  }

  const renderPlayerItem = ({ item }) => {
    const isSelected = selectedPlayer?.id === item.id;

    return (
      <TouchableOpacity
        style={[styles.playerItem, isSelected && styles.playerItemSelected]}
        onPress={() => handleSelectPlayer(item)}
      >
        <View style={styles.playerAvatar}>
          <Ionicons
            name="person-circle"
            size={40}
            color={isSelected ? Colors.primary : colors.textSecondary}
          />
        </View>
        <View style={styles.playerInfo}>
          <Text style={[styles.playerName, isSelected && styles.playerNameSelected]}>
            {item.name}
          </Text>
          {item.email && (
            <Text style={styles.playerEmail}>{item.email}</Text>
          )}
          {item.index != null && (
            <Text style={styles.playerHandicap}>HCP: {item.index}</Text>
          )}
        </View>
        {isSelected && (
          <Ionicons name="checkmark-circle" size={24} color={Colors.primary} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <View style={[styles.container, { paddingTop: insets.top }]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={colors.textPrimary} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Ionicons name="person-circle" size={24} color={Colors.primary} />
            <Text style={styles.headerTitle}>Impersonate Player</Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>

        <Text style={styles.subtitle}>
          View the app as another player for debugging purposes
        </Text>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or email..."
            placeholderTextColor={colors.textSecondary}
            value={searchTerm}
            onChangeText={setSearchTerm}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchTerm.length > 0 && (
            <TouchableOpacity onPress={() => setSearchTerm('')}>
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Player List */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading players...</Text>
          </View>
        ) : filteredPlayers.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={48} color={colors.textSecondary} />
            <Text style={styles.emptyText}>
              {searchTerm
                ? 'No players match your search'
                : 'No players found'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filteredPlayers}
            keyExtractor={(item) => item.id}
            renderItem={renderPlayerItem}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          />
        )}

        {/* Action Buttons */}
        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md }]}>
          <TouchableOpacity
            style={styles.cancelButton}
            onPress={handleClose}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.impersonateButton,
              !selectedPlayer && styles.impersonateButtonDisabled,
            ]}
            onPress={handleImpersonate}
            disabled={!selectedPlayer}
          >
            <Ionicons name="eye" size={20} color={Colors.white} />
            <Text style={styles.impersonateButtonText}>
              View as {selectedPlayer?.name || 'Player'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  closeButton: {
    padding: Spacing.xs,
  },
  headerTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  headerTitle: {
    fontSize: Typography.lg,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  headerSpacer: {
    width: 32,
  },
  subtitle: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    marginHorizontal: Spacing.md,
    marginVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.md,
    color: colors.textPrimary,
    marginLeft: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
  },
  playerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  playerItemSelected: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primaryLight || '#e3f2fd',
  },
  playerAvatar: {
    marginRight: Spacing.md,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  playerNameSelected: {
    color: Colors.primary,
  },
  playerEmail: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  playerHandicap: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    gap: Spacing.sm,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  impersonateButton: {
    flex: 2,
    flexDirection: 'row',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  impersonateButtonDisabled: {
    backgroundColor: Colors.gray300 || '#ccc',
  },
  impersonateButtonText: {
    fontSize: Typography.md,
    color: Colors.white,
    fontWeight: '600',
  },
});

export default PlayerImpersonationModal;
