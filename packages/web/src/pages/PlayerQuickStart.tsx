import React from 'react';
import { Box, Typography, IconButton, Paper } from '@mui/material';
import { ArrowBack as ArrowBackIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

// Import the HTML content as a raw string
const htmlContent = `
<h1 id="saps-cup-player-guide">SAPS Cup Player Guide</h1>
<p>Welcome to the SAPS Cup! This guide will walk you through everything
you need to know as a player.</p>
<hr />
<h2 id="before-you-arrive">Before You Arrive</h2>
<h3 id="check-your-team-assignment">Check Your Team Assignment</h3>
<p>Open the SAPS Golf app and look at your <strong>Dashboard</strong>.
You'll see a "Tournament Matches" section showing which team you're on
and your upcoming matches.</p>
<h3 id="know-your-schedule">Know Your Schedule</h3>
<p>The tournament is organized into <strong>Sessions</strong> throughout
each day:</p>
<table>
<thead>
<tr>
<th>Session</th>
<th>Format</th>
<th>What to Expect</th>
</tr>
</thead>
<tbody>
<tr>
<td>Morning</td>
<td>Four-Ball</td>
<td>You and a partner each play your own ball. Best score counts.</td>
</tr>
<tr>
<td>Afternoon</td>
<td>Shamble</td>
<td>Both tee off, pick the best drive, then play your own ball in.</td>
</tr>
<tr>
<td>Singles</td>
<td>Singles</td>
<td>One-on-one match against an opponent.</td>
</tr>
</tbody>
</table>
<p>Your tee times are listed in the app under <strong>Tournaments →
Schedule</strong>.</p>
<h3 id="understand-your-handicap">Understand Your Handicap</h3>
<p>Your handicap is <strong>locked</strong> for the tournament based on
your index at registration. The app automatically adjusts it for each
format:</p>
<ul>
<li><strong>Four-Ball</strong>: 85% of your index</li>
<li><strong>Shamble</strong>: 75% of your index</li>
<li><strong>Singles</strong>: 100% of your index</li>
</ul>
<p>You can see your projected course handicap for each session in the
<strong>Players</strong> tab.</p>
<hr />
<h2 id="during-your-round">During Your Round</h2>
<h3 id="step-1-find-your-scorecard">Step 1: Find Your Scorecard</h3>
<p>From the Dashboard, tap on your match to open the scorecard. You'll
see:</p>
<ul>
<li>All players in your group</li>
<li>Everyone's course handicap</li>
<li>The hole-by-hole scoring grid</li>
</ul>
<h3 id="step-2-enter-scores-as-you-play">Step 2: Enter Scores as You
Play</h3>
<p>After each hole:</p>
<ol>
<li>Tap the cell for each player's score</li>
<li>Enter the <strong>gross score</strong> (actual strokes taken)</li>
<li>The app calculates net scores automatically</li>
</ol>
<blockquote>
<p><strong>Tip:</strong> You'll see dots (•) on holes where you receive
handicap strokes.</p>
</blockquote>
<h3 id="step-3-save-your-progress">Step 3: Save Your Progress</h3>
<p>Tap <strong>"Save Scores"</strong> periodically—don't wait until the
end!</p>
<ul>
<li>Scores sync to the cloud when you have signal</li>
<li>No signal? Don't worry—scores save locally and sync later</li>
</ul>
<h3 id="for-shamble-rounds">For Shamble Rounds</h3>
<p>You'll also need to mark whose drive the team used on each hole. Look
for the drive selection row on the scorecard.</p>
<hr />
<h2 id="after-your-round">After Your Round</h2>
<h3 id="review-the-scores">Review the Scores</h3>
<p>Before confirming, double-check:</p>
<ul>
<li>All 9 (or 18) holes are entered</li>
<li>Gross scores are correct</li>
<li>Net totals look right</li>
</ul>
<h3 id="confirm-your-scorecard">Confirm Your Scorecard</h3>
<p>Once you're satisfied:</p>
<ol>
<li>Tap <strong>"Confirm Scorecard"</strong></li>
<li>This locks in your team's scores</li>
</ol>
<h3 id="wait-for-your-opponents">Wait for Your Opponents</h3>
<p>The match isn't official until <strong>both teams confirm</strong>.
Once they do:</p>
<ul>
<li>Points are automatically awarded</li>
<li>Team standings update immediately</li>
</ul>
<blockquote>
<p>⚠️ <strong>Heads up:</strong> You can't change scores after both
teams confirm. Make sure everything is correct first!</p>
</blockquote>
<hr />
<h2 id="quick-tips">Quick Tips</h2>
<table>
<thead>
<tr>
<th>Do This</th>
<th>Not This</th>
</tr>
</thead>
<tbody>
<tr>
<td>Save scores after every few holes</td>
<td>Wait until the 19th hole to enter everything</td>
</tr>
<tr>
<td>Confirm promptly after your round</td>
<td>Leave your opponents waiting</td>
</tr>
<tr>
<td>Check your tee time the night before</td>
<td>Show up and hope for the best</td>
</tr>
<tr>
<td>Enter gross scores only</td>
<td>Try to enter net scores</td>
</tr>
</tbody>
</table>
<hr />
<h2 id="common-questions">Common Questions</h2>
<p><strong>Q: I can't find my match in the app.</strong><br />
Check that you're logged into the correct account and that an admin has
assigned you to a match.</p>
<p><strong>Q: My handicap seems wrong.</strong><br />
Remember, it's adjusted for the format (85%, 75%, etc.) and calculated
for the specific tees you're playing.</p>
<p><strong>Q: I accidentally confirmed too early.</strong><br />
Contact a tournament admin—they can reset the confirmation if
needed.</p>
<p><strong>Q: What if I lose cell signal?</strong><br />
Keep entering scores. They'll save locally and sync when you're back
online.</p>
<hr />
<h2 id="need-help">Need Help?</h2>
<p>Find a tournament administrator or check the full Tournament Guide in
the app for more details.</p>
<p>Good luck and have fun! ⛳</p>
`;

const PlayerQuickStart: React.FC = () => {
  const navigate = useNavigate();

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 800, mx: 'auto' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
        <IconButton onClick={() => navigate('/how-tos')} sx={{ mr: 1 }}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h5" component="h1">
          Player Quick Start Guide
        </Typography>
      </Box>

      <Paper 
        elevation={1} 
        sx={{ 
          p: { xs: 2, sm: 3 },
          '& h1': { fontSize: '1.75rem', fontWeight: 600, mb: 2, mt: 0 },
          '& h2': { fontSize: '1.35rem', fontWeight: 600, mt: 3, mb: 1.5, color: 'primary.main' },
          '& h3': { fontSize: '1.1rem', fontWeight: 600, mt: 2, mb: 1 },
          '& p': { mb: 1.5, lineHeight: 1.6 },
          '& ul, & ol': { pl: 3, mb: 1.5 },
          '& li': { mb: 0.5 },
          '& table': { 
            width: '100%', 
            borderCollapse: 'collapse', 
            mb: 2,
            '& th, & td': { 
              border: '1px solid', 
              borderColor: 'divider',
              p: 1,
              textAlign: 'left',
            },
            '& th': { 
              bgcolor: 'grey.100',
              fontWeight: 600,
            },
          },
          '& blockquote': { 
            borderLeft: 4, 
            borderColor: 'primary.main',
            pl: 2,
            py: 0.5,
            my: 2,
            bgcolor: 'grey.50',
            borderRadius: 1,
          },
          '& hr': { my: 3, border: 'none', borderTop: '1px solid', borderColor: 'divider' },
          '& strong': { fontWeight: 600 },
        }}
        dangerouslySetInnerHTML={{ __html: htmlContent }}
      />
    </Box>
  );
};

export default PlayerQuickStart;
