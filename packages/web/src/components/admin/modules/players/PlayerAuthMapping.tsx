import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Link as LinkIcon,
  LinkOff as UnlinkIcon,
  Email as EmailIcon,
  Person as PersonIcon,
  AutoFixHigh as AutoIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useAdmin } from '../../../../contexts/AdminContext';
import { Player } from '@saps-golf/core';
import AdminHero from '../../common/AdminHero';
import { RookieChip } from '../../../../components/RookieChip';

interface AuthUser {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at?: string;
}

type PlayerWithJoinYear = Omit<Player, 'years_active' | 'year_joined'> & {
  year_joined?: number | null;
  years_active?: number | null;
};

interface PlayerAuthMapping {
  id: string;
  player_id: string;
  auth_user_id: string;
  email: string;
  linked_at: string;
  linked_by: string;
  is_verified: boolean;
  notes?: string;
  player?: PlayerWithJoinYear;
  auth_user?: AuthUser;
}

interface UnlinkedPlayer extends PlayerWithJoinYear {
  potential_matches?: AuthUser[];
}

const normalizePlayerRecord = (raw: any): PlayerWithJoinYear => ({
  id: raw?.player_id ?? raw?.id ?? '',
  name: raw?.player_name ?? raw?.name ?? 'Unknown Player',
  email: raw?.player_email ?? raw?.email ?? 'unknown@example.com',
  phone: raw?.player_phone ?? raw?.phone ?? null,
  index: raw?.player_index ?? raw?.index ?? 0,
  date_of_birth: raw?.player_date_of_birth ?? raw?.date_of_birth ?? null,
  year_joined:
    raw?.player_year_joined
    ?? raw?.year_joined
    ?? (raw?.player_years_active != null
      ? new Date().getFullYear() - Number(raw.player_years_active)
      : raw?.years_active != null
        ? new Date().getFullYear() - Number(raw.years_active)
        : null),
  created_at: raw?.player_created_at ?? raw?.created_at ?? null,
  updated_at: raw?.player_updated_at ?? raw?.updated_at ?? null,
  is_active: raw?.player_is_active ?? raw?.is_active ?? false,
  is_admin: raw?.player_is_admin ?? raw?.is_admin ?? undefined,
});

const PlayerAuthMapping: React.FC = () => {
  const { adminService, showNotification, showConfirmDialog } = useAdmin();

  const requireAdminService = () => {
    if (!adminService) {
      throw new Error('Admin service not initialized');
    }
    return adminService;
  };
  
  // State management
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [mappings, setMappings] = useState<PlayerAuthMapping[]>([]);
  const [unlinkedPlayers, setUnlinkedPlayers] = useState<UnlinkedPlayer[]>([]);
  const [authUsers, setAuthUsers] = useState<AuthUser[]>([]);
  
  // Dialog states
  const [linkDialog, setLinkDialog] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerWithJoinYear | null>(null);
  const [selectedAuthUser, setSelectedAuthUser] = useState<string>('');
  const [linkNotes, setLinkNotes] = useState('');
  
  // Search states
  const [playerSearch, setPlayerSearch] = useState('');
  const [mappingSearch, setMappingSearch] = useState('');

  // Load data on component mount
  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    setLoading(true);
    try {
      await Promise.all([
        loadMappings(),
        loadUnlinkedPlayers(),
        loadAuthUsers()
      ]);
    } catch (error) {
      console.error('Error loading player-auth mapping data:', error);
      showNotification('Error loading data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMappings = async () => {
    try {
      // Use the new comprehensive RPC function (bypass TypeScript strict typing)
      const supabaseClient = requireAdminService().getSupabaseClient();
      const { data: allMappings, error } = await (supabaseClient as any)
        .rpc('get_all_player_auth_mappings');

      if (error) {
        console.error('RPC function error:', error);
        throw error;
      }

      // Transform the data to match the expected format
      const transformedMappings = Array.isArray(allMappings)
        ? allMappings.map((item: any) => ({
            id: item.mapping_id,
            player_id: item.player_id,
            auth_user_id: item.auth_user_id,
            email: item.mapping_email || item.player_email,
            linked_at: item.linked_at,
            linked_by: item.linked_by,
            is_verified: item.is_verified,
            notes: item.notes,
            player: normalizePlayerRecord(item),
          }))
        : [];

      setMappings(transformedMappings);
    } catch (error) {
      console.error('Error loading mappings:', error);
      showNotification('Error loading player mappings', 'error');
    }
  };

  const loadUnlinkedPlayers = async () => {
    try {
      // Use the new comprehensive RPC function
      const supabaseClient = requireAdminService().getSupabaseClient();
      const { data: unlinkedData, error } = await (supabaseClient as any)
        .rpc('get_all_unlinked_players');

      if (error) {
        console.error('Unlinked players RPC error:', error);
        throw error;
      }

      // Transform the data to match expected format (skip auth matching for now)
      const playersWithMatches = Array.isArray(unlinkedData)
        ? unlinkedData.map((player: any) => ({
            ...normalizePlayerRecord(player),
            potential_matches: [], // Skip auth matching - requires service role permissions
          }))
        : [];

      setUnlinkedPlayers(playersWithMatches);
    } catch (error) {
      console.error('Error loading unlinked players:', error);
      showNotification('Error loading unlinked players', 'error');
    }
  };

  const loadAuthUsers = async () => {
    try {
      const supabaseClient = requireAdminService().getSupabaseClient();
      const { data } = await supabaseClient.auth.admin.listUsers();
      const users = data.users?.map((user: any) => ({
        id: user.id,
        email: user.email || '',
        created_at: user.created_at,
        last_sign_in_at: user.last_sign_in_at
      })) || [];
      
      setAuthUsers(users);
    } catch (error) {
      console.error('Error loading auth users:', error);
    }
  };

  const handleAutoLinkByEmail = async () => {
    if (!await showConfirmDialog(
      'Auto-Link Players by Email',
      'This will automatically link players to auth accounts with matching email addresses. Continue?'
    )) return;

    setLoading(true);
    try {
      let linkedCount = 0;
      
      const supabaseClient = requireAdminService().getSupabaseClient();
      for (const player of unlinkedPlayers) {
        if (player.email && player.potential_matches && player.potential_matches.length === 1) {
          const authUser = player.potential_matches[0];
          
          const { error } = await supabaseClient
            .from('player_auth_mappings')
            .insert({
              player_id: player.id,
              auth_user_id: authUser.id,
              email: player.email,
              is_verified: true,
              notes: 'Auto-linked by email match'
            });
          
          if (!error) {
            linkedCount++;
          }
        }
      }
      
      showNotification(`Successfully auto-linked ${linkedCount} players`, 'success');
      await loadAllData();
    } catch (error) {
      console.error('Error auto-linking players:', error);
      showNotification('Error during auto-linking', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleManualLink = async () => {
    if (!selectedPlayer || !selectedAuthUser) return;

    try {
      const supabaseClient = requireAdminService().getSupabaseClient();
      const { error } = await supabaseClient
        .from('player_auth_mappings')
        .insert({
          player_id: selectedPlayer.id,
          auth_user_id: selectedAuthUser,
          email: selectedPlayer.email || '',
          is_verified: true,
          notes: linkNotes || 'Manually linked by admin'
        });

      if (error) throw error;

      showNotification('Player successfully linked to auth account', 'success');
      setLinkDialog(false);
      setSelectedPlayer(null);
      setSelectedAuthUser('');
      setLinkNotes('');
      await loadAllData();
    } catch (error) {
      console.error('Error linking player:', error);
      showNotification('Error linking player', 'error');
    }
  };

  const handleUnlink = async (mapping: PlayerAuthMapping) => {
    if (!await showConfirmDialog(
      'Unlink Player',
      `Are you sure you want to unlink ${mapping.player?.name} from their auth account?`
    )) return;

    try {
      const supabaseClient = requireAdminService().getSupabaseClient();
      const { error } = await supabaseClient
        .from('player_auth_mappings')
        .delete()
        .eq('id', mapping.id);

      if (error) throw error;

      showNotification('Player successfully unlinked', 'success');
      await loadAllData();
    } catch (error) {
      console.error('Error unlinking player:', error);
      showNotification('Error unlinking player', 'error');
    }
  };

  const openLinkDialog = (player: PlayerWithJoinYear) => {
    setSelectedPlayer(player);
    setLinkDialog(true);
  };

  // Filter functions
  const filteredMappings = mappings.filter(mapping =>
    mapping.player?.name?.toLowerCase().includes(mappingSearch.toLowerCase()) ||
    mapping.email?.toLowerCase().includes(mappingSearch.toLowerCase())
  );

  const filteredUnlinkedPlayers = unlinkedPlayers.filter(player =>
    player.name?.toLowerCase().includes(playerSearch.toLowerCase()) ||
    player.email?.toLowerCase().includes(playerSearch.toLowerCase())
  );

  const availableAuthUsers = authUsers.filter(user => 
    !mappings.some(mapping => mapping.auth_user_id === user.id)
  );

  return (
    <Box>
      <AdminHero
        title="Player-Auth Account Mapping"
        subtitle="Manage the relationship between player profiles and authentication accounts"
        theme="green"
      />

      <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 3 }}>
        <Tab label={`Linked Players (${mappings.length})`} />
        <Tab label={`Unlinked Players (${unlinkedPlayers.length})`} />
      </Tabs>

      {/* Linked Players Tab */}
      {tabValue === 0 && (
        <Paper sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Linked Players</Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                size="small"
                placeholder="Search linked players..."
                value={mappingSearch}
                onChange={(e) => setMappingSearch(e.target.value)}
                InputProps={{
                  startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                }}
              />
              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={loadAllData}
                disabled={loading}
              >
                Refresh
              </Button>
            </Box>
          </Box>

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Player Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Linked Date</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Notes</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredMappings.map((mapping) => (
                  <TableRow key={mapping.id}>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <PersonIcon color="primary" />
                        {mapping.player?.name}
                        {mapping.player?.year_joined === new Date().getFullYear() && <RookieChip />}
                      </Box>
                    </TableCell>
                    <TableCell>{mapping.email}</TableCell>
                    <TableCell>
                      {new Date(mapping.linked_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={mapping.is_verified ? 'Verified' : 'Unverified'}
                        color={mapping.is_verified ? 'success' : 'warning'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>{mapping.notes || '-'}</TableCell>
                    <TableCell>
                      <IconButton
                        color="error"
                        onClick={() => handleUnlink(mapping)}
                        title="Unlink player"
                      >
                        <UnlinkIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Unlinked Players Tab */}
      {tabValue === 1 && (
        <Paper sx={{ p: 3 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Unlinked Players</Typography>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextField
                size="small"
                placeholder="Search unlinked players..."
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                InputProps={{
                  startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                }}
              />
              <Button
                variant="contained"
                startIcon={<AutoIcon />}
                onClick={handleAutoLinkByEmail}
                disabled={loading}
              >
                Auto-Link by Email
              </Button>
            </Box>
          </Box>

          {unlinkedPlayers.filter(p => p.potential_matches && p.potential_matches.length > 0).length > 0 && (
            <Alert severity="info" sx={{ mb: 2 }}>
              {unlinkedPlayers.filter(p => p.potential_matches && p.potential_matches.length === 1).length} players 
              have exact email matches and can be auto-linked.
            </Alert>
          )}

          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Player Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Potential Matches</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredUnlinkedPlayers.map((player) => (
                  <TableRow key={player.id}>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <PersonIcon color="disabled" />
                        {player.name}
                        {player.year_joined === new Date().getFullYear() && <RookieChip />}
                      </Box>
                    </TableCell>
                    <TableCell>{player.email || 'No email'}</TableCell>
                    <TableCell>
                      {player.potential_matches && player.potential_matches.length > 0 ? (
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          {player.potential_matches.map((match) => (
                            <Chip
                              key={match.id}
                              label={match.email}
                              color="primary"
                              size="small"
                              icon={<EmailIcon />}
                            />
                          ))}
                        </Box>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          No email matches
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<LinkIcon />}
                        onClick={() => openLinkDialog(player)}
                      >
                        Link Manually
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Manual Link Dialog */}
      <Dialog open={linkDialog} onClose={() => setLinkDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Link Player to Auth Account</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1 }}>
            <Typography variant="body2" gutterBottom>
              Player: <strong>{selectedPlayer?.name}</strong>
            </Typography>
            <Typography variant="body2" gutterBottom sx={{ mb: 3 }}>
              Player Email: <strong>{selectedPlayer?.email || 'No email'}</strong>
            </Typography>
            
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel>Select Auth Account</InputLabel>
              <Select
                value={selectedAuthUser}
                onChange={(e) => setSelectedAuthUser(e.target.value)}
                label="Select Auth Account"
              >
                {availableAuthUsers.map((user) => (
                  <MenuItem key={user.id} value={user.id}>
                    {user.email} (Created: {new Date(user.created_at).toLocaleDateString()})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              fullWidth
              label="Notes (optional)"
              multiline
              rows={3}
              value={linkNotes}
              onChange={(e) => setLinkNotes(e.target.value)}
              placeholder="Reason for manual linking, email change, etc."
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLinkDialog(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleManualLink}
            disabled={!selectedAuthUser}
          >
            Link Player
          </Button>
        </DialogActions>
      </Dialog>

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
          <CircularProgress />
        </Box>
      )}
    </Box>
  );
};

export default PlayerAuthMapping;
