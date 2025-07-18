import React from 'react';
import { MatchDetails } from '@saps-golf/shared';

interface MatchHistoryProps {
  matches: MatchDetails[];
}

/**
 * MatchHistory component displays a player's past matches
 */
const MatchHistory: React.FC<MatchHistoryProps> = ({ matches }) => {
  return (
    <div>
      <h2>Match History</h2>
      <p>No match history available</p>
    </div>
  );
};

export default MatchHistory;
