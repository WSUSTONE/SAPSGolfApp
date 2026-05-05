import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';
import { supabase } from '../config/supabase';

const log = (...args) => __DEV__ && console.log('[Calendar]', ...args);

class CalendarService {
  constructor() {
    this.defaultCalendarId = null;
  }

  /**
   * Request calendar permission
   */
  async requestPermission() {
    const { status } = await Calendar.requestCalendarPermissionsAsync();
    return status === 'granted';
  }

  /**
   * Get or create SAPS Golf calendar
   */
  async getOrCreateCalendar() {
    const hasPermission = await this.requestPermission();
    if (!hasPermission) {
      throw new Error('Calendar permission denied');
    }

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    
    // Look for existing SAPS Golf calendar
    const sapsCalendar = calendars.find(cal => cal.title === 'SAPS Golf');
    
    if (!sapsCalendar) {
      // Create new calendar
      const defaultCalendarSource = Platform.OS === 'ios'
        ? calendars.find(cal => cal.source?.name === 'iCloud')?.source ||
          calendars.find(cal => cal.source?.type === Calendar.SourceType.CALDAV)?.source
        : { isLocalAccount: true, name: 'SAPS Golf', type: Calendar.SourceType.LOCAL };

      const calendarId = await Calendar.createCalendarAsync({
        title: 'SAPS Golf',
        color: '#1B5E20',
        entityType: Calendar.EntityTypes.EVENT,
        sourceId: defaultCalendarSource?.id,
        source: defaultCalendarSource,
        name: 'SAPS Golf',
        ownerAccount: 'personal',
        accessLevel: Calendar.CalendarAccessLevel.OWNER,
      });

      this.defaultCalendarId = calendarId;
      log('Created SAPS Golf calendar:', calendarId);
    } else {
      this.defaultCalendarId = sapsCalendar.id;
      log('Using existing SAPS Golf calendar:', sapsCalendar.id);
    }

    return this.defaultCalendarId;
  }

  /**
   * Add match to calendar
   */
  async addMatchToCalendar(playerId, match) {
    try {
      const calendarId = await this.getOrCreateCalendar();
      
      // Parse match date and time
      const matchDate = new Date(match.date);
      const startDate = match.tee_time 
        ? new Date(`${match.date.split('T')[0]}T${match.tee_time}`)
        : matchDate;
      const endDate = new Date(startDate.getTime() + 4 * 60 * 60 * 1000); // 4 hours

      const courseName = match.course_name || match.course?.name || 'TBD';
      const weekLabel = match.week_number ? ` (Wk ${match.week_number})` : '';

      // Resolve title names from the player's perspective.
      // Raw match rows from get_player_matches_by_id always store the home player
      // as player_id; the current user may be on either side.
      const iAmPlayer = !match.player_id || String(match.player_id) === String(playerId);
      const myName = iAmPlayer ? match.player_name : match.opponent_name;
      const theirName = iAmPlayer ? match.opponent_name : match.player_name;

      const homeTeam = match.home_team_name || match.home_team?.name
        || match.player_team_name || 'Home';
      const awayTeam = match.away_team_name || match.away_team?.name
        || match.opponent_team_name || 'Away';
      const titleLeft = myName || homeTeam;
      const titleRight = theirName || awayTeam;

      const eventDetails = {
        title: `⛳ ${titleLeft} vs ${titleRight}${weekLabel}`,
        startDate,
        endDate,
        location: courseName,
        notes: `SAPS Golf Match\n\nMatch #${match.match_number || match.week_number || ''}\nTee Time: ${match.tee_time || 'TBD'}\n\nGood luck!`,
        alarms: [
          { relativeOffset: -1440 }, // 24 hours before
          { relativeOffset: -60 },   // 1 hour before
        ],
        timeZone: 'America/New_York',
      };

      // Check if event already exists in database
      const existing = await this.getExistingEvent(playerId, match.id, match.tournament_id);
      
      // Also check device calendar directly for tournaments (where DB tracking may fail)
      let deviceEventId = null;
      if (!existing && (match.tournament_id || !match.match_id)) {
        deviceEventId = await this.findEventInCalendar(calendarId, eventDetails.title, startDate);
      }
      
      let eventId;
      if (existing?.device_event_id) {
        // Update existing event from database record
        try {
          await Calendar.updateEventAsync(existing.device_event_id, eventDetails);
          eventId = existing.device_event_id;
          log('Updated calendar event for match:', match.id);
        } catch (updateError) {
          // If update fails, delete (best-effort) and recreate
          log('Update failed, recreating event');
          try {
            await Calendar.deleteEventAsync(existing.device_event_id);
          } catch (deleteError) {
            log('Could not delete stale event (may already be gone):', deleteError);
          }
          eventId = await Calendar.createEventAsync(calendarId, eventDetails);
        }
      } else if (deviceEventId) {
        // Update existing event found in device calendar
        try {
          await Calendar.updateEventAsync(deviceEventId, eventDetails);
          eventId = deviceEventId;
          log('Updated existing device calendar event:', match.id);
        } catch (updateError) {
          log('Update failed, creating new event');
          eventId = await Calendar.createEventAsync(calendarId, eventDetails);
        }
      } else {
        // Create new event
        eventId = await Calendar.createEventAsync(calendarId, eventDetails);
        log('Created calendar event for match:', match.id);
      }

      // Save to database for sync tracking
      const isTournament = !!match.tournament_id;
      await this.saveCalendarEvent(playerId, {
        match_id: isTournament ? null : match.id,
        tournament_id: isTournament ? match.tournament_id : null,
        event_type: isTournament ? 'tournament' : 'match',
        device_calendar_id: calendarId,
        device_event_id: eventId,
        platform: Platform.OS,
        title: eventDetails.title,
        start_time: startDate.toISOString(),
        end_time: endDate.toISOString(),
        location: eventDetails.location,
      });

      return eventId;
    } catch (error) {
      console.error('Error adding match to calendar:', error);
      throw error;
    }
  }

  /**
   * Remove match from calendar
   */
  async removeMatchFromCalendar(playerId, matchId) {
    try {
      const existing = await this.getExistingEvent(playerId, matchId);
      
      if (existing?.device_event_id) {
        await Calendar.deleteEventAsync(existing.device_event_id);

        // Remove from database
        const { error: deleteError } = await supabase
          .from('calendar_events')
          .delete()
          .eq('id', existing.id);

        if (deleteError) {
          console.error('Failed to remove calendar_events record:', deleteError);
        } else {
          log('Removed calendar event for match:', matchId);
        }
      }
    } catch (error) {
      console.error('Error removing match from calendar:', error);
    }
  }

  /**
   * Find existing event in device calendar by title and start date
   */
  async findEventInCalendar(calendarId, title, matchDate) {
    try {
      // Search the entire match day so a changed tee time doesn't prevent finding the old event
      const startOfDay = new Date(matchDate);
      startOfDay.setHours(0, 0, 0, 0);
      const endOfDay = new Date(startOfDay);
      endOfDay.setHours(23, 59, 59, 999);

      const events = await Calendar.getEventsAsync([calendarId], startOfDay, endOfDay);
      
      // Match by title only — the time may have changed, which is exactly why we're searching
      const matchingEvent = events.find(event => event.title === title);

      return matchingEvent?.id || null;
    } catch (error) {
      log('Error finding event in calendar:', error);
      return null;
    }
  }

  /**
   * Check if a string is a valid UUID
   */
  isValidUUID(str) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
  }

  /**
   * Get existing calendar event from database
   */
  async getExistingEvent(playerId, matchId, tournamentId = null) {
    try {
      // For tournaments, lookup by tournament_id
      if (tournamentId && this.isValidUUID(tournamentId)) {
        const { data, error } = await supabase
          .from('calendar_events')
          .select('*')
          .eq('player_id', playerId)
          .eq('tournament_id', tournamentId)
          .eq('platform', Platform.OS)
          .maybeSingle();

        if (error && error.code !== 'PGRST116') throw error;
        return data;
      }

      // Skip database lookup for non-UUID test matches
      if (!this.isValidUUID(matchId)) {
        log('Skipping database lookup for test match ID:', matchId);
        return null;
      }

      const { data, error } = await supabase
        .from('calendar_events')
        .select('*')
        .eq('player_id', playerId)
        .eq('match_id', matchId)
        .eq('platform', Platform.OS)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') throw error;
      return data;
    } catch (error) {
      console.error('Error getting existing event:', error);
      return null;
    }
  }

  /**
   * Save calendar event to database
   */
  async saveCalendarEvent(playerId, eventData) {
    try {
      // Determine what type of event and validate ID
      const isTournament = eventData.event_type === 'tournament' || !!eventData.tournament_id;
      const idToCheck = isTournament ? eventData.tournament_id : eventData.match_id;
      
      if (!this.isValidUUID(idToCheck)) {
        log('Skipping database save for invalid ID:', idToCheck);
        return;
      }

      // Build upsert data - only include the relevant ID
      const upsertData = {
        player_id: playerId,
        event_type: eventData.event_type || 'match',
        device_calendar_id: eventData.device_calendar_id,
        device_event_id: eventData.device_event_id,
        platform: eventData.platform,
        title: eventData.title,
        start_time: eventData.start_time,
        end_time: eventData.end_time,
        location: eventData.location,
        last_synced_at: new Date().toISOString(),
      };

      // Only set the appropriate ID field
      if (isTournament) {
        upsertData.tournament_id = eventData.tournament_id;
        upsertData.match_id = null;
      } else {
        upsertData.match_id = eventData.match_id;
        upsertData.tournament_id = null;
      }

      const { error } = await supabase
        .from('calendar_events')
        .upsert(upsertData, {
          onConflict: isTournament 
            ? 'player_id,tournament_id,platform' 
            : 'player_id,match_id,platform'
        });

      if (error) throw error;
      log('Saved calendar event to database');
    } catch (error) {
      console.error('Error saving calendar event:', error);
    }
  }

  /**
   * Sync all upcoming matches to calendar
   */
  async syncUpcomingMatches(playerId, matches) {
    const results = {
      success: [],
      failed: [],
    };
    
    for (const match of matches) {
      try {
        const eventId = await this.addMatchToCalendar(playerId, match);
        results.success.push({ matchId: match.id, eventId });
      } catch (error) {
        results.failed.push({ matchId: match.id, error: error.message });
      }
    }

    log(`Synced ${results.success.length} matches, ${results.failed.length} failed`);
    return results;
  }

  /**
   * Remove all synced matches from calendar
   */
  async removeAllSyncedMatches(playerId) {
    try {
      // Get all synced events from database
      const { data: events, error } = await supabase
        .from('calendar_events')
        .select('*')
        .eq('player_id', playerId)
        .eq('platform', Platform.OS);

      if (error) throw error;

      // Delete each event from device calendar
      for (const event of events || []) {
        try {
          if (event.device_event_id) {
            await Calendar.deleteEventAsync(event.device_event_id);
          }
        } catch (deleteError) {
          console.error('Error deleting event:', deleteError);
        }
      }

      // Delete all from database
      await supabase
        .from('calendar_events')
        .delete()
        .eq('player_id', playerId)
        .eq('platform', Platform.OS);

      log('Removed all synced matches from calendar');
    } catch (error) {
      console.error('Error removing all synced matches:', error);
    }
  }

  /**
   * Check if calendar sync is enabled
   */
  async isCalendarSyncEnabled() {
    return await this.requestPermission();
  }
}

export const calendarService = new CalendarService();
export default calendarService;
