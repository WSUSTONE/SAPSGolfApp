import React, { useState } from 'react';
import {
  Box, Typography, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Avatar, Button, Popover, IconButton,
  useTheme,
} from '@mui/material';
import {
  Groups as GroupsIcon,
  Palette as PaletteIcon,
} from '@mui/icons-material';
import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
} from '@saps-golf/core';

interface Props {
  teams: SharedTournamentTeam[];
  teamPoints: Record<string, number>;
  players: SharedTournamentPlayer[];
  tournament: SharedTournament;
  isAdmin: boolean;
  getTeamColor: (team?: SharedTournamentTeam, fallbackIndex?: number) => string;
  getTeamTeeTimeSummary: (teamId: string) => string;
  onColorSave: (teamId: string, color: string) => Promise<void>;
}

const TournamentTeamsTab: React.FC<Props> = ({
  teams, teamPoints, players, tournament, isAdmin,
  getTeamColor, getTeamTeeTimeSummary, onColorSave,
}) => {
  const theme = useTheme();
  const [colorPickerAnchor, setColorPickerAnchor] = useState<HTMLElement | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [pendingColor, setPendingColor] = useState<string>('#000000');

  return (
    <Box>
      <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Teams</Typography>

      <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
        <Table sx={{ minWidth: { xs: 350, sm: 'auto' } }}>
          <TableHead>
            <TableRow>
              <TableCell>Team</TableCell>
              <TableCell>Players</TableCell>
              {tournament.scoring_type === 'scramble_6' && <TableCell>Tee Times</TableCell>}
              <TableCell align="right">Points</TableCell>
              {isAdmin && <TableCell align="center">Color</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {[...teams].sort((a, b) => (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)).map((team, index) => {
              const teamPlayers = players.filter(player => player.team_id === team.id);
              const teamColor = getTeamColor(team, index);
              return (
                <TableRow key={team.id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar sx={{ width: 30, height: 30, mr: 1, bgcolor: teamColor }}>
                        <GroupsIcon fontSize="small" />
                      </Avatar>
                      {team.name}
                    </Box>
                  </TableCell>
                  <TableCell>
                    {teamPlayers.length > 0 ? (
                      <Box>
                        {teamPlayers.map((player, idx) => (
                          <Typography key={player.id} variant="body2" component="span" sx={{ mr: 1 }}>
                            {player.player?.name || 'Unknown Player'}
                            {idx < teamPlayers.length - 1 ? ', ' : ''}
                          </Typography>
                        ))}
                      </Box>
                    ) : 'No players assigned'}
                  </TableCell>
                  {tournament.scoring_type === 'scramble_6' && (
                    <TableCell>{getTeamTeeTimeSummary(team.id)}</TableCell>
                  )}
                  <TableCell align="right">
                    <Typography variant="body1" fontWeight="bold">
                      {teamPoints[team.id]?.toFixed(1) || '0'}
                    </Typography>
                  </TableCell>
                  {isAdmin && (
                    <TableCell align="center">
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          setEditingTeamId(team.id);
                          setPendingColor(teamColor);
                          setColorPickerAnchor(e.currentTarget);
                        }}
                        sx={{
                          bgcolor: teamColor,
                          color: theme.palette.getContrastText(teamColor),
                          '&:hover': { bgcolor: teamColor, opacity: 0.8 },
                        }}
                      >
                        <PaletteIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Popover
        open={Boolean(colorPickerAnchor)}
        anchorEl={colorPickerAnchor}
        onClose={() => { setColorPickerAnchor(null); setEditingTeamId(null); }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <Typography variant="subtitle2">Select Team Color</Typography>
          <input
            type="color"
            value={pendingColor}
            onChange={(e) => setPendingColor(e.target.value)}
            style={{ width: 80, height: 80, border: 'none', borderRadius: 8, cursor: 'pointer', padding: 0 }}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button
              size="small"
              variant="outlined"
              onClick={() => { setColorPickerAnchor(null); setEditingTeamId(null); }}
            >
              Cancel
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={async () => {
                if (editingTeamId) {
                  await onColorSave(editingTeamId, pendingColor);
                  setColorPickerAnchor(null);
                  setEditingTeamId(null);
                }
              }}
            >
              Save
            </Button>
          </Box>
        </Box>
      </Popover>
    </Box>
  );
};

export default TournamentTeamsTab;
