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

      const homeTeam = match.home_team_name || match.home_team?.name || 'Home';
      const awayTeam = match.away_team_name || match.away_team?.name || 'Away';
      const courseName = match.course_name || match.course?.name || 'TBD';

      const eventDetails = {
        title: `⛳ ${homeTeam} vs ${awayTeam}`,
        startDate,
        endDate,
        location: courseName,
        notes: `SAPS Golf Match\n\nMatch #${match.match_number || ''}\nTee Time: ${match.tee_time || 'TBD'}\n\nGood luck!`,
        alarms: [
          { relativeOffset: -1440 }, // 24 hours before
          { relativeOffset: -60 },   // 1 hour before
        ],
        timeZone: 'America/New_York',
      };

      // Check if event already exists
      const existing = await this.getExistingEvent(playerId, match.id);
      
      let eventId;
      if (existing?.device_event_id) {
        // Update existing event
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
      } else {
        // Create new event
        eventId = await Calendar.createEventAsync(calendarId, eventDetails);
        log('Created calendar event for match:', match.id);
      }

      // Save to database for sync tracking
      await this.saveCalendarEvent(playerId, {
        match_id: match.id,
        event_type: 'match',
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
   * Check if a string is a valid UUID
   */
  isValidUUID(str) {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
  }

  /**
   * Get existing calendar event from database
   */
  async getExistingEvent(playerId, matchId) {
    try {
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
      // Skip database save for non-UUID test matches
      if (!this.isValidUUID(eventData.match_id)) {
        log('Skipping database save for test match ID:', eventData.match_id);
        return;
      }

      const { error } = await supabase
        .from('calendar_events')
        .upsert({
          player_id: playerId,
          ...eventData,
          last_synced_at: new Date().toISOString(),
        }, {
          onConflict: 'player_id,match_id,platform'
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
