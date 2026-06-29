import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Chip,
  IconButton,
  Button,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  FormControlLabel,
  Alert,
  CircularProgress,
  Tooltip,
  Autocomplete,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Edit as EditIcon,
  Payment as PaymentIcon,
  CheckCircle as CheckCircleIcon,
  PersonAdd as PersonAddIcon,
  AssignmentInd as RosterIcon,
  HowToReg as RosteredIcon,
  PictureAsPdf as PdfIcon,
} from '@mui/icons-material';
import jsPDF from 'jspdf';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useDebugLogger } from '../../contexts/DebugLoggingContext';

interface TournamentSignupsTabProps {
  tournamentId: string;
  entryFee: number | null;
  isRegistrationOpen: boolean;
  maxParticipants: number | null;
}

interface TournamentSignup {
  signup_id: string;
  player_id: string;
  player_name: string;
  player_index: number | null;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
  notes: string | null;
}

interface SignupDetails {
  id: string;
  player_id: string;
  player_name: string;
  tournament_id: string;
  signed_up_at: string;
  paid_in_full: boolean;
  amount_paid: number;
  notes: string | null;
}

interface RegistrationStatus {
  is_registration_open: boolean;
  max_participants: number | null;
  current_signups: number;
  spots_remaining: number | null;
  registration_deadline: string | null;
  is_deadline_passed: boolean;
  entry_fee: number | null;
}

interface TournamentDecline {
  decline_id: string;
  player_id: string;
  player_name: string;
  declined_at: string;
  reason: string | null;
}

export default function TournamentSignupsTab({
  tournamentId,
  entryFee,
  isRegistrationOpen,
  maxParticipants,
}: TournamentSignupsTabProps) {
  const supabase = useSupabase();
  const log = useDebugLogger('tournaments', 'TournamentSignupsTab');
  const rpc = useCallback(
    <T,>(fn: string, params?: Record<string, unknown>) =>
      (supabase as unknown as { rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: T | null; error: unknown }> }).rpc(
        fn,
        params ?? {}
      ),
    [supabase]
  );

  const [signups, setSignups] = useState<TournamentSignup[]>([]);
  const [declines, setDeclines] = useState<TournamentDecline[]>([]);
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'player_name' | 'player_index' | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Add player dialog state
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [allPlayers, setAllPlayers] = useState<{ id: string; name: string }[]>([]);
  const [addPlayerOption, setAddPlayerOption] = useState<{ id: string; name: string } | null>(null);
  const [addPlayerId, setAddPlayerId] = useState('');
  const [addPaidInFull, setAddPaidInFull] = useState(false);
  const [addAmount, setAddAmount] = useState('0');
  const [addNotes, setAddNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Edit dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedSignup, setSelectedSignup] = useState<SignupDetails | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editPaidInFull, setEditPaidInFull] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [signupToDelete, setSignupToDelete] = useState<TournamentSignup | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Roster state
  const [rosteredPlayerIds, setRosteredPlayerIds] = useState<Set<string>>(new Set());
  const [rosteredPlayers, setRosteredPlayers] = useState<{ player_id: string; player_name: string; player_index: number | null }[]>([]);
  const [importingIds, setImportingIds] = useState<Set<string>>(new Set());

  const fetchAllPlayers = useCallback(async () => {
    const { data } = await (supabase as any)
      .from('players')
      .select('id, name')
      .eq('is_active', true)
      .order('name', { ascending: true });
    setAllPlayers(Array.isArray(data) ? data : []);
  }, [supabase]);

  const fetchRosteredPlayers = useCallback(async () => {
    const { data } = await (supabase as any)
      .from('tournament_players')
      .select('player_id, players(name, handicap_index)')
      .eq('tournament_id', tournamentId)
      .eq('is_active', true);
    const rows = (data ?? []) as any[];
    setRosteredPlayerIds(new Set(rows.map((r: any) => r.player_id)));
    setRosteredPlayers(rows.map((r: any) => ({
      player_id: r.player_id,
      player_name: r.players?.name ?? 'Unknown',
      player_index: r.players?.handicap_index ?? null,
    })));
  }, [supabase, tournamentId]);

  const fetchSignups = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const [
        { data: signupsData },
        { data: statusData },
        { data: declinesData },
      ] = await Promise.all([
        rpc<TournamentSignup[]>('get_tournament_signups', { p_tournament_id: tournamentId }),
        rpc<RegistrationStatus>('get_tournament_registration_status', { p_tournament_id: tournamentId }),
        rpc<TournamentDecline[]>('get_tournament_declines', { p_tournament_id: tournamentId }),
      ]);

      setSignups(Array.isArray(signupsData) ? signupsData : []);
      setDeclines(Array.isArray(declinesData) ? declinesData : []);
      if (statusData) {
        setRegistrationStatus(statusData);
      }
    } catch (err: any) {
      log('Error fetching signups:', err);
      setError(err.message || 'Failed to load signups');
    } finally {
      setLoading(false);
    }
  }, [tournamentId, rpc]);

  useEffect(() => {
    fetchSignups();
    fetchAllPlayers();
    fetchRosteredPlayers();
  }, [fetchSignups, fetchAllPlayers, fetchRosteredPlayers]);

  const handleImportToRoster = useCallback(async (signupIds: string[]) => {
    setImportingIds(prev => new Set([...prev, ...signupIds]));
    try {
      const { error: importError } = await (supabase as any).rpc('admin_import_signups_to_tournament', {
        p_tournament_id: tournamentId,
        p_signup_ids: signupIds,
      });
      if (importError) throw importError;
      await fetchRosteredPlayers();
    } catch (err: any) {
      log('Error importing to roster:', err);
      setError(err.message || 'Failed to import to roster');
    } finally {
      setImportingIds(prev => { const n = new Set(prev); signupIds.forEach(id => n.delete(id)); return n; });
    }
  }, [supabase, tournamentId, log, fetchRosteredPlayers]);

  const signedUpPlayerIds = useMemo(() => new Set(signups.map(s => s.player_id)), [signups]);

  const rosteredNotSignedUp = useMemo(
    () => rosteredPlayers.filter(r => !signedUpPlayerIds.has(r.player_id)),
    [rosteredPlayers, signedUpPlayerIds]
  );

  const signedUpNotRostered = useMemo(
    () => signups.filter(s => !rosteredPlayerIds.has(s.player_id)),
    [signups, rosteredPlayerIds]
  );

  const filteredSignups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let result = q ? signups.filter((s) => s.player_name.toLowerCase().includes(q)) : [...signups];
    if (sortBy) {
      result.sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortBy === 'player_name') {
          return a.player_name.localeCompare(b.player_name) * dir;
        }
        // sortBy === 'player_index'
        const ai = a.player_index ?? Infinity;
        const bi = b.player_index ?? Infinity;
        if (ai === bi) return 0;
        return (ai < bi ? -1 : 1) * dir;
      });
    }
    return result;
  }, [signups, searchQuery, sortBy, sortDir]);

  const handleEditClick = (signup: TournamentSignup) => {
    const detail: SignupDetails = {
      id: signup.signup_id,
      player_id: signup.player_id,
      player_name: signup.player_name,
      tournament_id: tournamentId,
      signed_up_at: signup.signed_up_at,
      paid_in_full: signup.paid_in_full,
      amount_paid: signup.amount_paid,
      notes: signup.notes,
    };
    setSelectedSignup(detail);
    setEditAmount(signup.amount_paid.toString());
    setEditPaidInFull(signup.paid_in_full);
    setEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedSignup) return;

    try {
      setSaving(true);
      const amount = parseFloat(editAmount) || 0;

      const { error: updateError } = await rpc('admin_update_tournament_signup_payment', {
        p_signup_id: selectedSignup.id,
        p_amount_paid: amount,
        p_paid_in_full: editPaidInFull
      });

      if (updateError) throw updateError;

      setEditDialogOpen(false);
      setSelectedSignup(null);
      await fetchSignups();
    } catch (err: any) {
      log('Error updating signup:', err);
      setError(err.message || 'Failed to update signup');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenAddDialog = () => {
    setAddPlayerId('');
    setAddPlayerOption(null);
    setAddPaidInFull(false);
    setAddAmount('0');
    setAddNotes('');
    setAddDialogOpen(true);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 36;
    const colW = (pageW - margin * 2) / 3;
    const rowH = 16;
    const hdrH = 20;
    let y = margin;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('Tournament Signups', pageW / 2, y, { align: 'center' });
    y += 24;

    doc.setFontSize(10);
    const paidCount = filteredSignups.filter(s => s.paid_in_full).length;
    const partialCount = filteredSignups.filter(s => !s.paid_in_full && s.amount_paid > 0).length;
    const unpaidCount = filteredSignups.length - paidCount - partialCount;
    doc.text(`Total: ${filteredSignups.length}  |  Paid: ${paidCount}  |  Partial: ${partialCount}  |  Unpaid: ${unpaidCount}`, margin, y);
    y += 20;

    // Header background
    doc.setFillColor(60, 100, 60);
    doc.rect(margin, y, pageW - margin * 2, hdrH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text('Player', margin + 6, y + 13);
    doc.text('Index', margin + colW + 6, y + 13);
    doc.text('Paid', margin + colW * 2 + 6, y + 13);
    y += hdrH;

    doc.setFont('helvetica', 'normal');

    filteredSignups.forEach((signup, i) => {
      // Alternate row background
      if (i % 2 === 1) {
        doc.setFillColor(240, 240, 240);
        doc.rect(margin, y, pageW - margin * 2, rowH, 'F');
      }
      doc.setTextColor(0, 0, 0);
      doc.text(signup.player_name, margin + 6, y + 12);
      doc.text(
        signup.player_index != null ? signup.player_index.toFixed(1) : '—',
        margin + colW + 6,
        y + 12
      );
      // Color-code payment status
      if (signup.paid_in_full) {
        doc.setTextColor(0, 128, 0);
        doc.text('Yes', margin + colW * 2 + 6, y + 12);
      } else if (signup.amount_paid > 0) {
        doc.setTextColor(200, 130, 0);
        doc.text(`Partial ($${signup.amount_paid})`, margin + colW * 2 + 6, y + 12);
      } else {
        doc.setTextColor(200, 0, 0);
        doc.text('No', margin + colW * 2 + 6, y + 12);
      }
      y += rowH;
    });

    // Bottom border
    doc.setDrawColor(200, 200, 200);
    doc.line(margin, y, pageW - margin, y);

    doc.save('tournament-signups.pdf');
  };

  const handleConfirmAdd = async () => {
    if (!addPlayerId) return;
    try {
      setAdding(true);
      const { error: addError } = await rpc('admin_add_tournament_signup', {
        p_tournament_id: tournamentId,
        p_player_id: addPlayerId,
        p_paid_in_full: addPaidInFull,
        p_amount_paid: parseFloat(addAmount) || 0
      });
      if (addError) throw addError;
      setAddDialogOpen(false);
      await fetchSignups();
    } catch (err: any) {
      log('Error adding signup:', err);
      setError(err.message || 'Failed to add signup');
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteClick = (signup: TournamentSignup) => {
    setSignupToDelete(signup);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!signupToDelete) return;

    try {
      setDeleting(true);
      const { error: deleteError } = await rpc('admin_remove_tournament_signup', {
        p_signup_id: signupToDelete.signup_id,
      });

      if (deleteError) throw deleteError;

      setDeleteDialogOpen(false);
      setSignupToDelete(null);
      await fetchSignups();
    } catch (err: any) {
      log('Error deleting signup:', err);
      setError(err.message || 'Failed to remove signup');
    } finally {
      setDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const isPaid = (signup: TournamentSignup) => {
    if (entryFee === null || entryFee === 0) return true;
    return signup.paid_in_full || signup.amount_paid >= entryFee;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" p={4}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Stats Summary */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <Chip
            label={`${signups.length} ${signups.length === 1 ? 'Player' : 'Players'} Signed Up`}
            color="primary"
            size="small"
          />
          <Chip
            label={`${rosteredPlayerIds.size} Rostered`}
            color="secondary"
            size="small"
          />
          {maxParticipants && (
            <Chip
              label={`${registrationStatus?.spots_remaining ?? maxParticipants - signups.length} Spots Remaining`}
              color={(registrationStatus?.spots_remaining ?? maxParticipants - signups.length) === 0 ? 'error' : 'success'}
              size="small"
            />
          )}
          {entryFee !== null && entryFee > 0 && (
            <>
              <Chip
                label={`${signups.filter(s => s.paid_in_full).length} Paid in Full`}
                color="success"
                size="small"
              />
              <Chip
                label={`${signups.filter(s => !isPaid(s)).length} Payment Pending`}
                color="warning"
                size="small"
              />
            </>
          )}
          {declines.length > 0 && (
            <Chip
              label={`${declines.length} Declined`}
              color="default"
              size="small"
              variant="outlined"
            />
          )}
          {signedUpNotRostered.length > 0 && (
            <Chip
              label={`${signedUpNotRostered.length} Signed Up, Not Rostered`}
              color="warning"
              size="small"
              variant="filled"
            />
          )}
          {rosteredNotSignedUp.length > 0 && (
            <Chip
              label={`${rosteredNotSignedUp.length} Rostered, Not Signed Up`}
              color="error"
              size="small"
              variant="filled"
            />
          )}
          <Box sx={{ flexGrow: 1 }} />
          <TextField
            size="small"
            placeholder="Search players..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{ minWidth: 200 }}
          />
          {(() => {
            const unrostered = signups.filter(s => !rosteredPlayerIds.has(s.player_id));
            if (unrostered.length === 0) return null;
            return (
              <Button
                variant="outlined"
                size="small"
                startIcon={<RosterIcon />}
                onClick={() => handleImportToRoster(unrostered.map(s => s.signup_id))}
                disabled={importingIds.size > 0}
              >
                Import All to Roster ({unrostered.length})
              </Button>
            );
          })()}
          <Button
            variant="outlined"
            size="small"
            startIcon={<PdfIcon />}
            onClick={handleExportPdf}
            disabled={signups.length === 0}
          >
            Export PDF
          </Button>
          <Button
            variant="contained"
            size="small"
            startIcon={<PersonAddIcon />}
            onClick={handleOpenAddDialog}
          >
            Add Player
          </Button>
        </Box>
      </Paper>

      {/* Signups Table */}
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'player_name'}
                  direction={sortBy === 'player_name' ? sortDir : 'asc'}
                  onClick={() => {
                    if (sortBy === 'player_name') {
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    } else {
                      setSortBy('player_name');
                      setSortDir('asc');
                    }
                  }}
                >
                  Player
                </TableSortLabel>
              </TableCell>
              <TableCell>
                <TableSortLabel
                  active={sortBy === 'player_index'}
                  direction={sortBy === 'player_index' ? sortDir : 'asc'}
                  onClick={() => {
                    if (sortBy === 'player_index') {
                      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                    } else {
                      setSortBy('player_index');
                      setSortDir('asc');
                    }
                  }}
                >
                  Index
                </TableSortLabel>
              </TableCell>
              <TableCell>Signed Up</TableCell>
              {entryFee !== null && entryFee > 0 && (
                <>
                  <TableCell>Amount Paid</TableCell>
                  <TableCell>Status</TableCell>
                </>
              )}
              <TableCell>Roster</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredSignups.length === 0 ? (
              <TableRow>
                <TableCell colSpan={entryFee ? 7 : 5} align="center">
                  <Typography variant="body2" color="text.secondary" sx={{ py: 3 }}>
                    {searchQuery ? 'No players match your search.' : 'No players have signed up yet.'}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              filteredSignups.map((signup) => (
                <TableRow key={signup.signup_id} hover>
                  <TableCell>{signup.player_name}</TableCell>
                  <TableCell>{signup.player_index != null ? signup.player_index.toFixed(1) : '—'}</TableCell>
                  <TableCell>{formatDate(signup.signed_up_at)}</TableCell>
                  {entryFee !== null && entryFee > 0 && (
                    <>
                      <TableCell>{formatCurrency(signup.amount_paid)}</TableCell>
                      <TableCell>
                        {signup.paid_in_full ? (
                          <Chip
                            size="small"
                            icon={<CheckCircleIcon />}
                            label="Paid"
                            color="success"
                          />
                        ) : signup.amount_paid > 0 ? (
                          <Chip
                            size="small"
                            icon={<PaymentIcon />}
                            label={`${formatCurrency(signup.amount_paid)} of ${formatCurrency(entryFee)}`}
                            color="warning"
                            variant="outlined"
                          />
                        ) : (
                          <Chip
                            size="small"
                            label="Unpaid"
                            color="error"
                            variant="outlined"
                          />
                        )}
                      </TableCell>
                    </>
                  )}
                  <TableCell>
                    {rosteredPlayerIds.has(signup.player_id) ? (
                      <Chip
                        size="small"
                        icon={<RosteredIcon />}
                        label="Rostered"
                        color="success"
                        variant="outlined"
                      />
                    ) : (
                      <Tooltip title="Add to tournament roster for scoring">
                        <span>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={
                              importingIds.has(signup.signup_id)
                                ? <CircularProgress size={12} />
                                : <RosterIcon fontSize="small" />
                            }
                            onClick={() => handleImportToRoster([signup.signup_id])}
                            disabled={importingIds.has(signup.signup_id)}
                            sx={{ whiteSpace: 'nowrap' }}
                          >
                            Add to Roster
                          </Button>
                        </span>
                      </Tooltip>
                    )}
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit Payment">
                      <IconButton
                        size="small"
                        onClick={() => handleEditClick(signup)}
                        disabled={entryFee === null || entryFee === 0}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Remove Signup">
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteClick(signup)}
                        color="error"
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Declined Section */}
      {declines.length > 0 && (
        <Paper sx={{ p: 2, mt: 2 }} variant="outlined">
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Declined ({declines.length})
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            These members have actively said they're not coming — skip them when sending signup reminders.
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Player</TableCell>
                <TableCell>Declined At</TableCell>
                <TableCell>Reason</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {declines.map(d => (
                <TableRow key={d.decline_id}>
                  <TableCell>{d.player_name}</TableCell>
                  <TableCell>{new Date(d.declined_at).toLocaleDateString()}</TableCell>
                  <TableCell>
                    {d.reason ? (
                      <Typography variant="body2" sx={{ fontStyle: 'italic' }}>
                        {d.reason}
                      </Typography>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        —
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}

      {/* Rostered without signup section */}
      {rosteredNotSignedUp.length > 0 && (
        <Paper sx={{ p: 2, mt: 2 }} variant="outlined">
          <Typography variant="subtitle2" sx={{ mb: 1, color: 'error.main' }}>
            Rostered Without Signup ({rosteredNotSignedUp.length})
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            These players are on the tournament roster but have no signup record — they were likely added directly. Consider adding a signup entry for them.
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Player</TableCell>
                <TableCell>Index</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rosteredNotSignedUp.map(r => (
                <TableRow key={r.player_id}>
                  <TableCell>{r.player_name}</TableCell>
                  <TableCell>{r.player_index != null ? r.player_index.toFixed(1) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}

      {/* Add Player Dialog */}
      <Dialog open={addDialogOpen} onClose={() => setAddDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Manually Add Player to Tournament</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Autocomplete
              options={allPlayers.filter(
                (p) =>
                  !signups.some((s) => s.player_id === p.id) &&
                  !declines.some((d) => d.player_id === p.id)
              )}
              getOptionLabel={(o) => o.name}
              value={addPlayerOption}
              onChange={(_e, val) => {
                setAddPlayerOption(val);
                setAddPlayerId(val?.id ?? '');
              }}
              renderInput={(params) => (
                <TextField {...params} label="Player" required />
              )}
              fullWidth
              autoHighlight
            />
            {entryFee !== null && entryFee > 0 && (
              <>
                <TextField
                  label="Amount Paid"
                  type="number"
                  value={addAmount}
                  onChange={(e) => setAddAmount(e.target.value)}
                  fullWidth
                  InputProps={{
                    startAdornment: <Typography sx={{ mr: 1 }}>$</Typography>,
                  }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={addPaidInFull}
                      onChange={(e) => setAddPaidInFull(e.target.checked)}
                    />
                  }
                  label="Paid in Full"
                />
              </>
            )}
            <TextField
              label="Notes (optional)"
              multiline
              rows={2}
              value={addNotes}
              onChange={(e) => setAddNotes(e.target.value)}
              fullWidth
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddDialogOpen(false)} disabled={adding}>Cancel</Button>
          <Button
            onClick={handleConfirmAdd}
            variant="contained"
            disabled={adding || !addPlayerId}
            startIcon={adding ? <CircularProgress size={16} /> : <PersonAddIcon />}
          >
            Add Player
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onClose={() => setEditDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Payment for {selectedSignup?.player_name}</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <TextField
              label="Amount Paid"
              type="number"
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              fullWidth
              InputProps={{
                startAdornment: <Typography sx={{ mr: 1 }}>$</Typography>,
              }}
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={editPaidInFull}
                  onChange={(e) => setEditPaidInFull(e.target.checked)}
                />
              }
              label="Paid in Full"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleSaveEdit}
            variant="contained"
            disabled={saving}
            startIcon={saving ? <CircularProgress size={16} /> : null}
          >
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Remove Signup</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to remove <strong>{signupToDelete?.player_name}</strong> from the tournament?
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={deleting}
            startIcon={deleting ? <CircularProgress size={16} /> : null}
          >
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
