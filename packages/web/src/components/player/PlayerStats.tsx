import React from 'react';
import {
  Card,
  CardHeader,
  CardContent,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
  Typography,
  CircularProgress
} from '@mui/material';
import CustomGrid from '../CustomGrid';
import { PlayerSeasonStats } from '@saps-golf/shared';

interface PlayerStatsProps {
  playerStats: PlayerSeasonStats | null;
  isLoading: boolean;
  recentRounds?: Array<{
    date: string;
    course: string;
    score: number;
    net_score: number;
  }>;
}

/**
 * PlayerStats component displays player statistics and recent rounds
 */
const PlayerStatsComponent: React.FC<PlayerStatsProps> = ({
  playerStats,
  isLoading,
  recentRounds = []
}) => {
  if (isLoading) {
    return (
      <CustomGrid container justifyContent="center">
        <CircularProgress />
      </CustomGrid>
    );
  }

  return (
    <CustomGrid container spacing={3}>
      <CustomGrid item xs={12} md={6}>
        <Card>
          <CardHeader title="Season Statistics" />
          <Divider />
          <CardContent>
            {playerStats ? (
              <TableContainer>
                <Table size="small">
                  <TableBody>
                    <TableRow>
                      <TableCell component="th" scope="row">Matches Played</TableCell>
                      <TableCell align="right">{playerStats.matches_played}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Matches Won</TableCell>
                      <TableCell align="right">{playerStats.matches_won ?? 0}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Win Percentage</TableCell>
                      <TableCell align="right">
                        {playerStats.matches_played > 0 
                          ? `${(((playerStats.matches_won ?? 0) / playerStats.matches_played) * 100).toFixed(1)}%` 
                          : 'N/A'}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Points Earned</TableCell>
                      <TableCell align="right">{playerStats.total_points}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Average Points Per Match</TableCell>
                      <TableCell align="right">{Number.isFinite(playerStats.average_points) ? playerStats.average_points.toFixed(1) : '0.0'}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Low Gross Score</TableCell>
                      <TableCell align="right">{playerStats.low_gross_score ?? '-'}</TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell component="th" scope="row">Low Net Score</TableCell>
                      <TableCell align="right">{playerStats.low_net_score ?? '-'}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary" align="center">
                No statistics available
              </Typography>
            )}
          </CardContent>
        </Card>
      </CustomGrid>
      
      <CustomGrid item xs={12} md={6}>
        <Card>
          <CardHeader title="Last 10 Rounds" />
          <Divider />
          <CardContent>
            {recentRounds.length > 0 ? (
              <TableContainer>
                <Table size="small">
                  <TableBody>
                    {recentRounds.map((round, index) => (
                      <TableRow key={index}>
                        <TableCell>{round.date}</TableCell>
                        <TableCell>{round.course}</TableCell>
                        <TableCell align="right">{round.score}</TableCell>
                        <TableCell align="right">{round.net_score}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary" align="center">
                No recent rounds available
              </Typography>
            )}
          </CardContent>
        </Card>
      </CustomGrid>
    </CustomGrid>
  );
};

export default PlayerStatsComponent;
