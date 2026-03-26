import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';

export type DiscordEventType =
  | 'match_time_changed'
  | 'scores_finalized'
  | 'announcement'
  | 'draft_reminder'
  | 'draft_pick'
  | 'season_update'
  | 'general';

export interface DiscordNotification {
  type: DiscordEventType;
  title: string;
  body: string;
  url?: string;
  severity?: 'info' | 'warning' | 'error';
  author?: string;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  // scores_finalized structured data (used by Edge Function for rich embed)
  homeTeam?: string;
  awayTeam?: string;
  homeScore?: number;
  awayScore?: number;
  playerName?: string;
  opponentName?: string;
}

export class DiscordService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Send a notification to the Saps_bot Discord channel via Edge Function.
   * Fails silently (logs error but doesn't throw) so Discord issues
   * never block the main app flow.
   */
  async notify(notification: DiscordNotification): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await this.supabase.functions.invoke('discord-webhook', {
        body: notification,
      });

      if (error) {
        console.error('[DiscordService] Edge Function error:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (err: any) {
      console.error('[DiscordService] Unexpected error:', err);
      return { success: false, error: err.message };
    }
  }

  // ── Convenience helpers for specific event types ──

  async notifyMatchTimeChanged(
    matchInfo: { homeTeam: string; awayTeam: string; date: string; courseName: string; notes?: string }
  ) {
    return this.notify({
      type: 'match_time_changed',
      title: 'Match Time Updated',
      body: `**${matchInfo.homeTeam}** vs **${matchInfo.awayTeam}**\n${matchInfo.date} at ${matchInfo.courseName}`,
      severity: 'warning',
      fields: matchInfo.notes ? [{ name: 'Notes', value: matchInfo.notes }] : undefined,
    });
  }

  async notifyScoresFinalized(
    matchInfo: { homeTeam: string; awayTeam: string; homeScore: number; awayScore: number; week: number; playerName?: string; opponentName?: string }
  ) {
    const winner = matchInfo.homeScore > matchInfo.awayScore
      ? matchInfo.homeTeam
      : matchInfo.awayScore > matchInfo.homeScore
        ? matchInfo.awayTeam
        : 'Tie';

    const weekLabel = matchInfo.week > 0 ? `Week ${matchInfo.week}` : 'Match';
    const player = matchInfo.playerName || matchInfo.homeTeam;
    const opponent = matchInfo.opponentName || matchInfo.awayTeam;
    const resultTitle = matchInfo.homeScore > matchInfo.awayScore
      ? `${player} defeats ${opponent}`
      : matchInfo.awayScore > matchInfo.homeScore
        ? `${opponent} defeats ${player}`
        : `${player} ties ${opponent}`;
    return this.notify({
      type: 'scores_finalized',
      title: `${weekLabel} • ${resultTitle}`,
      body: winner === 'Tie' ? `🤝 It's a tie!` : `🏆 ${winner} wins!`,
      severity: 'info',
      homeTeam: matchInfo.homeTeam,
      awayTeam: matchInfo.awayTeam,
      homeScore: matchInfo.homeScore,
      awayScore: matchInfo.awayScore,
      playerName: matchInfo.playerName,
      opponentName: matchInfo.opponentName,
    });
  }

  async notifyAnnouncement(
    info: { message: string; severity?: 'info' | 'warning' | 'error'; author?: string }
  ) {
    return this.notify({
      type: 'announcement',
      title: 'Announcement',
      body: info.message,
      severity: info.severity || 'info',
      author: info.author,
    });
  }

  async notifyDraftReminder(
    info: { draftDate: string; seasonName?: string }
  ) {
    return this.notify({
      type: 'draft_reminder',
      title: 'Draft Reminder',
      body: `The draft is coming up on **${info.draftDate}**${info.seasonName ? ` for ${info.seasonName}` : ''}. Make sure you're ready!`,
      severity: 'warning',
    });
  }

  async notifyDraftPick(
    info: { teamName: string; playerName: string; round: number; pickNumber: number; positionLabel?: string; discordHandle?: string | null }
  ) {
    const handleDisplay = info.discordHandle
      ? (info.discordHandle.startsWith('@') ? info.discordHandle : `@${info.discordHandle}`)
      : null;
    const playerDisplay = handleDisplay
      ? `**${info.playerName}** (${handleDisplay})`
      : `**${info.playerName}**`;

    return this.notify({
      type: 'draft_pick',
      title: `Draft Pick #${info.pickNumber}`,
      body: `**${info.teamName}** selected ${playerDisplay}`,
      severity: 'info',
      fields: [
        { name: 'Round', value: `${info.round}`, inline: true },
        { name: 'Position', value: info.positionLabel || `Pick ${info.pickNumber}`, inline: true },
      ],
    });
  }

  async notifySeasonUpdate(
    info: { title: string; body: string }
  ) {
    return this.notify({
      type: 'season_update',
      title: info.title,
      body: info.body,
      severity: 'info',
    });
  }
}
