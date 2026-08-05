import { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
  TextField,
  Chip,
  Stack,
  Divider,
  Button,
} from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';
import { RookieChip } from '../components/RookieChip';
import { format } from 'date-fns';
import { parseDateLocal } from '@saps-golf/core';
import jsPDF from 'jspdf';
import logoUrl from '../assets/saps_512.png';

type WeekOption = {
  week_number: number;      // real league week; synthetic negative for tournament-only dates
  match_date: string | null;
  is_done: boolean;
  tournament_only?: boolean; // true = no league matches, this entry is a tournament day
  label?: string;           // display label (tournament name for tournament-only weeks)
};

// A tournament's tee-time groups for a given date (shown inline on the sheet).
type TournamentSection = {
  roundId: string;
  roundName: string;
  tournamentId: string;
  tournamentName: string;
  scoringType: string;
  groups: Array<{
    teeTime: string | null;
    startingHole: number | null;
    players: Array<{ name: string; teamName: string | null }>;
  }>;
};

type TeeSheetMatch = {
  id: string;
  match_id: string;
  player_id: string;
  opponent_id: string | null;
  player_name: string;
  opponent_name: string | null;
  home_team_name: string | null;
  away_team_name: string | null;
  course_name: string | null;
  tee_time: string | null;
  nine_played: string | null;
  player_handicap: number | null;
  player_tee_name: string | null;
  opponent_handicap: number | null;
  opponent_tee_name: string | null;
};

const formatTeeTime = (teeTime: string | null | undefined) => {
  if (!teeTime) return 'Unassigned';
  const [h, m] = teeTime.split(':');
  const hour = parseInt(h, 10);
  if (Number.isNaN(hour)) return teeTime;
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

const formatMatchDate = (dateString: string | null) => {
  if (!dateString) return null;
  const parsed = parseDateLocal(dateString);
  if (!parsed) return null;
  return format(parsed, 'MMM d');
};

const getSideLabel = (side: string | null | undefined) => {
  if (!side) return null;
  if (side === 'front') return 'Front 9';
  if (side === 'back') return 'Back 9';
  return side;
};

export default function WeeklyTeeSheet() {
  const { player, isAdmin, adminModeEnabled } = useAuth();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const [searchParams] = useSearchParams();

  const initialWeek = searchParams.get('week') ? Number(searchParams.get('week')) : null;
  const initialSeasonId = searchParams.get('seasonId');

  const [seasonId, setSeasonId] = useState<string | null>(initialSeasonId);
  const [weeks, setWeeks] = useState<WeekOption[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(initialWeek);
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState<TeeSheetMatch[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState<Set<string>>(new Set());
  const rookieLoadedRef = useRef(false);
  const [tournamentSections, setTournamentSections] = useState<TournamentSection[]>([]);

  const loadMeta = useCallback(async () => {
    setLoadingMeta(true);
    setError(null);

    try {
      let resolvedSeasonId = initialSeasonId || null;

      if (!resolvedSeasonId) {
        const { data: activeSeason } = await supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(1)
          .maybeSingle();

        resolvedSeasonId = activeSeason?.id ?? null;
      }

      if (!resolvedSeasonId) {
        setSeasonId(null);
        setWeeks([]);
        setSelectedWeek(null);
        return;
      }

      setSeasonId(resolvedSeasonId);

      const { data: seasonMatches } = await supabase
        .from('matches')
        .select('week_number, date, status')
        .eq('season_id', resolvedSeasonId)
        .order('week_number', { ascending: true });

      const weekMap = new Map<number, { date: string | null; allDone: boolean }>();
      (seasonMatches || []).forEach((m: any) => {
        if (m.week_number == null) return;
        const existing = weekMap.get(m.week_number);
        if (!existing) {
          weekMap.set(m.week_number, { date: m.date || null, allDone: m.status === 'completed' });
        } else {
          existing.allDone = existing.allDone && m.status === 'completed';
        }
      });

      const options: WeekOption[] = Array.from(weekMap.entries()).map(([week_number, { date, allDone }]) => ({
        week_number,
        match_date: date,
        is_done: allDone,
      }));

      // Add selectable entries for tournament days that have no league week, so a
      // tournament-only week (e.g. a year-end scramble) appears on this page.
      const { data: trounds } = await supabase
        .from('tournament_rounds' as any)
        .select('date, tournaments!inner(name, season_id)')
        .eq('tournaments.season_id', resolvedSeasonId)
        .not('date', 'is', null);
      const leagueDates = new Set(options.map((o) => o.match_date).filter(Boolean));
      const seenTournDates = new Set<string>();
      let synthetic = -1;
      for (const tr of (trounds ?? []) as any[]) {
        const d = tr.date as string;
        if (!d || leagueDates.has(d) || seenTournDates.has(d)) continue;
        seenTournDates.add(d);
        options.push({
          week_number: synthetic--,
          match_date: d,
          is_done: false,
          tournament_only: true,
          label: tr.tournaments?.name ?? 'Tournament',
        });
      }
      options.sort((a, b) => (a.match_date || '').localeCompare(b.match_date || ''));

      setWeeks(options);

      // Determine default week: URL param > current/upcoming week > first week
      let defaultWeek: number | null = null;
      if (initialWeek != null && options.some((w) => w.week_number === initialWeek)) {
        defaultWeek = initialWeek;
      } else {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Find week with match_date matching today, or closest upcoming week
        let currentWeek: typeof options[0] | null = null;
        let upcomingWeek: typeof options[0] | null = null;
        let smallestDiff = Infinity;

        for (const opt of options) {
          if (opt.match_date) {
            const matchDate = new Date(opt.match_date);
            matchDate.setHours(0, 0, 0, 0);

            // Check if this is today's week
            if (matchDate.getTime() === today.getTime()) {
              currentWeek = opt;
              break;
            }

            // Find closest upcoming week (match date >= today)
            const diff = matchDate.getTime() - today.getTime();
            if (diff >= 0 && diff < smallestDiff) {
              smallestDiff = diff;
              upcomingWeek = opt;
            }
          }
        }

        // Prefer today's week, then upcoming, then last week if all past, then first week
        defaultWeek =
          currentWeek?.week_number ??
          upcomingWeek?.week_number ??
          options[options.length - 1]?.week_number ??
          options[0]?.week_number ??
          null;
      }

      setSelectedWeek(defaultWeek);
    } catch (e) {
      console.error('Failed to load tee sheet metadata:', e);
      setError('Failed to load weeks.');
    } finally {
      setLoadingMeta(false);
    }
  }, [initialSeasonId, initialWeek, supabase]);

  const loadMatches = useCallback(async () => {
    if (!seasonId || selectedWeek == null) return;

    setLoadingMatches(true);
    setError(null);

    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(seasonId, selectedWeek);

      if (!result.success) {
        setError(result.error || 'Failed to load weekly tee sheet.');
        setMatches([]);
        return;
      }

      setMatches((result.data || []) as TeeSheetMatch[]);
    } catch (e) {
      console.error('Failed to load tee sheet matches:', e);
      setError('Failed to load weekly tee sheet.');
      setMatches([]);
    } finally {
      setLoadingMatches(false);
    }
  }, [seasonId, selectedWeek, serviceFactory]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  // Load tournament tee-time groups for the selected week's date (matched by date).
  useEffect(() => {
    const selDate = weeks.find((w) => w.week_number === selectedWeek)?.match_date ?? null;
    if (!seasonId || !selDate) { setTournamentSections([]); return; }
    let cancelled = false;
    (async () => {
      const { data: rounds } = await (supabase as any)
        .from('tournament_rounds')
        .select('id, tournament_id, name, round_number, tournaments!inner(name, scoring_type, season_id)')
        .eq('tournaments.season_id', seasonId)
        .eq('date', selDate);
      const roundList = (rounds ?? []) as any[];
      if (roundList.length === 0) { if (!cancelled) setTournamentSections([]); return; }

      const sections: TournamentSection[] = [];
      for (const r of roundList) {
        const { data: pg } = await (supabase as any).rpc('get_playing_groups', {
          p_tournament_id: r.tournament_id,
          p_round_id: r.id,
        });
        const groups = ((pg ?? []) as any[])
          .map((g: any) => ({
            teeTime: g.tee_time ?? null,
            startingHole: g.starting_hole ?? null,
            players: ((g.players ?? []) as any[]).map((p: any) => ({
              name: p.player_name ?? 'Unknown',
              teamName: p.team_name ?? null,
            })),
          }))
          .sort((a, b) => (a.teeTime || 'zz').localeCompare(b.teeTime || 'zz'));
        if (groups.length > 0) {
          sections.push({
            roundId: r.id,
            roundName: r.name ?? `Round ${r.round_number}`,
            tournamentId: r.tournament_id,
            tournamentName: r.tournaments?.name ?? 'Tournament',
            scoringType: r.tournaments?.scoring_type ?? '',
            groups,
          });
        }
      }
      if (!cancelled) setTournamentSections(sections);
    })();
    return () => { cancelled = true; };
  }, [seasonId, selectedWeek, weeks, supabase]);

  useEffect(() => {
    if (rookieLoadedRef.current) return;
    rookieLoadedRef.current = true;
    const year = new Date().getFullYear();
    supabase
      .from('players')
      .select('id, year_joined')
      .eq('year_joined', year)
      .then(({ data }) => {
        setRookiePlayerIds(new Set((data ?? []).map((p: any) => p.id)));
      });
  }, [supabase]);

  const dedupedMatches = useMemo(() => {
    const seen = new Set<string>();
    return matches.filter((pm) => {
      const ids = [pm.player_id, pm.opponent_id || ''].sort().join('|');
      const key = `${pm.match_id || pm.id}|${ids}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return dedupedMatches;

    return dedupedMatches.filter((pm) => {
      const values = [
        pm.player_name,
        pm.opponent_name,
        pm.home_team_name,
        pm.away_team_name,
        pm.course_name,
        formatTeeTime(pm.tee_time),
      ]
        .filter(Boolean)
        .map((v) => String(v).toLowerCase());

      return values.some((v) => v.includes(term));
    });
  }, [dedupedMatches, searchTerm]);

  const groupedByTeeTime = useMemo(() => {
    const groups: Record<string, TeeSheetMatch[]> = {};

    filteredMatches.forEach((pm) => {
      const key = pm.tee_time || 'unassigned';
      if (!groups[key]) groups[key] = [];
      groups[key].push(pm);
    });

    return Object.entries(groups)
      .sort(([a], [b]) => {
        if (a === 'unassigned') return 1;
        if (b === 'unassigned') return -1;
        return a.localeCompare(b);
      })
      .map(([teeTimeKey, rows]) => ({
        teeTimeKey,
        rows: rows.sort((a, b) => {
          const sideOrder = (side: string | null) => {
            if (side === 'front') return 0;
            if (side === 'back') return 1;
            return 2;
          };

          const sideCompare = sideOrder(a.nine_played) - sideOrder(b.nine_played);
          if (sideCompare !== 0) return sideCompare;

          const courseCompare = (a.course_name || '').localeCompare(b.course_name || '');
          if (courseCompare !== 0) return courseCompare;

          return (a.player_name || '').localeCompare(b.player_name || '');
        }),
      }));
  }, [filteredMatches]);

  const selectedWeekOption = weeks.find((w) => w.week_number === selectedWeek) ?? null;

  // Abbreviate a tee name for the compact PDF cell (e.g. "Light Blue" → "L.Blue")
  const abbrevTee = (name: string | null | undefined): string => {
    if (!name) return '';
    if (name.length <= 7) return name;
    const words = name.split(/\s+/);
    const last   = words[words.length - 1];
    const prefix = words.slice(0, -1).map(w => w[0]).join('');
    return `${prefix}.${last}`;
  };

  // Shorten a player name to first name + last initial when it would overflow
  const shortenName = (name: string | null | undefined, maxLen = 15): string => {
    if (!name) return '';
    if (name.length <= maxLen) return name;
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0]} ${parts[parts.length - 1][0]}.`;
    return name.slice(0, maxLen);
  };

  const handleDownloadPdf = async () => {
    // Fetch logo as data URL so jsPDF can embed it
    const logoDataUrl = await fetch(logoUrl)
      .then((r) => r.blob())
      .then((blob) => new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      }));

    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'letter' });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 36;

    // ── Column geometry ───────────────────────────────────────────────────────
    // | Time (narrow) | Front 9 (half of remainder) | Back 9 (half of remainder) |
    const TIME_COL_W = 52;
    const DIVIDER_W = 1;
    const dataW = pageW - margin * 2 - TIME_COL_W - DIVIDER_W * 2;
    const DATA_COL_W = dataW / 2;
    const timeX   = margin;
    const frontX  = margin + TIME_COL_W + DIVIDER_W;
    const backX   = frontX + DATA_COL_W + DIVIDER_W;

    // ── Sizing constants ──────────────────────────────────────────────────────
    const CELL_PAD  = 5;   // padding inside each data cell
    const ROW_H     = 13;  // height per matchup row
    const HDR_H     = 16;  // table header row height
    const MIN_ROW_H = ROW_H + CELL_PAD * 2; // minimum tee-time row height

    // ── Split each tee-time group into front / back ───────────────────────────
    type SplitRow = { teeTimeKey: string; front: TeeSheetMatch[]; back: TeeSheetMatch[] };
    const splitRows: SplitRow[] = groupedByTeeTime.map((g) => ({
      teeTimeKey: g.teeTimeKey,
      front: g.rows.filter((r) => r.nine_played === 'front'),
      back:  g.rows.filter((r) => r.nine_played === 'back'),
    })).filter((r) => r.front.length > 0 || r.back.length > 0);

    const rowContentH = (r: SplitRow) =>
      Math.max(r.front.length, r.back.length, 1) * ROW_H + CELL_PAD * 2;

    // ── Page header ───────────────────────────────────────────────────────────
    const weekLabel = selectedWeekOption
      ? `Round ${selectedWeekOption.week_number}${selectedWeekOption.match_date ? ` – ${format(parseDateLocal(selectedWeekOption.match_date)!, 'EEE, MMM d')}` : ''}`
      : `Week ${selectedWeek}`;

    const logoMaxH = 30;
    const logoDims = await new Promise<{ w: number; h: number }>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.src = logoDataUrl;
    });
    const logoW = (logoDims.w / logoDims.h) * logoMaxH;
    doc.addImage(logoDataUrl, 'PNG', margin, margin - 10, logoW, logoMaxH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('SAPS Golf League', pageW / 2, margin, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Tee Sheet – ${weekLabel}`, pageW / 2, margin + 14, { align: 'center' });

    // ── Table header (drawn once per page) ────────────────────────────────────
    const drawTableHeader = (y: number) => {
      // Time column — dark background
      doc.setFillColor(30, 30, 30);
      doc.rect(margin, y, TIME_COL_W, HDR_H, 'F');

      // Front 9 column — green
      doc.setFillColor(60, 100, 60);
      doc.rect(frontX, y, DATA_COL_W, HDR_H, 'F');

      // Back 9 column — blue
      doc.setFillColor(60, 60, 110);
      doc.rect(backX, y, DATA_COL_W, HDR_H, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);

      doc.text('Time',   timeX  + TIME_COL_W / 2, y + HDR_H - 5, { align: 'center' });
      doc.text('Front 9', frontX + DATA_COL_W / 2, y + HDR_H - 5, { align: 'center' });
      doc.text('Back 9',  backX  + DATA_COL_W / 2, y + HDR_H - 5, { align: 'center' });

      // Column dividers
      doc.setDrawColor(80, 80, 80);
      doc.setLineWidth(0.4);
      doc.line(frontX, y, frontX, y + HDR_H);
      doc.line(backX,  y, backX,  y + HDR_H);

      doc.setTextColor(0, 0, 0);
      return y + HDR_H;
    };

    // ── Draw one column's worth of matchup rows ───────────────────────────────
    const drawMatchCell = (
      rows: TeeSheetMatch[],
      x: number,
      cellY: number,
      cellH: number,
      isFront: boolean,
    ) => {
      rows.forEach((pm, idx) => {
        const ry = cellY + CELL_PAD + idx * ROW_H;

        // Zebra — slightly darker shade of the column tint
        if (idx % 2 === 1) {
          if (isFront) doc.setFillColor(210, 232, 210);
          else         doc.setFillColor(210, 210, 236);
          doc.rect(x, ry - 1, DATA_COL_W, ROW_H, 'F');
        }

        const hcp    = [pm.player_handicap   != null ? String(Math.round(pm.player_handicap))   : '–', abbrevTee(pm.player_tee_name)].filter(Boolean).join('·');
        const oppHcp = [pm.opponent_handicap != null ? String(Math.round(pm.opponent_handicap)) : '–', abbrevTee(pm.opponent_tee_name)].filter(Boolean).join('·');

        // ── player side (left half of data col) ──
        const halfW = DATA_COL_W / 2;
        // Reserve space for the HCP+tee label (measured at current font size)
        doc.setFontSize(7);
        const hcpW    = doc.getTextWidth(hcp)    + 2;
        const oppHcpW = doc.getTextWidth(oppHcp) + 2;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0, 0, 0);
        doc.text(shortenName(pm.player_name || 'Unknown'), x + CELL_PAD, ry + ROW_H - 4, { maxWidth: halfW - hcpW - CELL_PAD });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(70, 70, 70);
        doc.text(hcp, x + halfW - CELL_PAD, ry + ROW_H - 4, { align: 'right' });

        // Mid divider
        doc.setDrawColor(210, 210, 210);
        doc.setLineWidth(0.25);
        doc.line(x + halfW, ry, x + halfW, ry + ROW_H - 1);

        // ── opponent side (right half) ──
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0, 0, 0);
        doc.text(shortenName(pm.opponent_name || 'TBD'), x + halfW + CELL_PAD, ry + ROW_H - 4, { maxWidth: halfW - oppHcpW - CELL_PAD });

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(70, 70, 70);
        doc.text(oppHcp, x + DATA_COL_W - CELL_PAD, ry + ROW_H - 4, { align: 'right' });
      });

      // Empty-cell placeholder so the cell isn't visually blank
      if (rows.length === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(180, 180, 180);
        doc.text('—', x + DATA_COL_W / 2, cellY + cellH / 2 + 3, { align: 'center' });
      }

      doc.setTextColor(0, 0, 0);
    };

    // ── Draw one table row (tee time + both cells) ────────────────────────────
    const drawTableRow = (row: SplitRow, y: number, rh: number, shade: boolean) => {
      const tableW = pageW - margin * 2;

      // Row background (alternating)
      if (shade) {
        doc.setFillColor(252, 252, 252);
        doc.rect(margin, y, tableW, rh, 'F');
      }

      // ── Time cell ──
      const timeLabel = row.teeTimeKey === 'unassigned'
        ? 'Unassigned'
        : formatTeeTime(row.teeTimeKey);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(0, 0, 0);
      doc.text(timeLabel, timeX + TIME_COL_W / 2, y + rh / 2 + 3, { align: 'center' });

      // ── Column tint backgrounds ──
      if (shade) { doc.setFillColor(220, 238, 220); } else { doc.setFillColor(235, 245, 235); }
      doc.rect(frontX, y, DATA_COL_W, rh, 'F');
      if (shade) { doc.setFillColor(220, 220, 242); } else { doc.setFillColor(235, 235, 248); }
      doc.rect(backX, y, DATA_COL_W, rh, 'F');

      // ── Match cells ──
      drawMatchCell(row.front, frontX, y, rh, true);
      drawMatchCell(row.back,  backX,  y, rh, false);

      // ── Grid lines ──
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.4);
      // bottom border of row
      doc.line(margin, y + rh, margin + tableW, y + rh);
      // vertical dividers
      doc.line(frontX, y, frontX, y + rh);
      doc.line(backX,  y, backX,  y + rh);
      // mid dividers inside each data column
      doc.setDrawColor(225, 225, 225);
      doc.setLineWidth(0.25);
      doc.line(frontX + DATA_COL_W / 2, y, frontX + DATA_COL_W / 2, y + rh);
      doc.line(backX  + DATA_COL_W / 2, y, backX  + DATA_COL_W / 2, y + rh);
    };

    // ── Layout ────────────────────────────────────────────────────────────────
    let curY = margin + 30;
    curY = drawTableHeader(curY);

    // outer border top
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.5);
    doc.line(margin, margin + 30, margin + (pageW - margin * 2), margin + 30);

    splitRows.forEach((row, idx) => {
      const rh = Math.max(rowContentH(row), MIN_ROW_H);

      if (curY + rh > pageH - margin - 20) {
        // Draw outer right/left borders before page break
        doc.setDrawColor(160, 160, 160);
        doc.setLineWidth(0.5);
        doc.line(margin,                    margin + 30, margin,                    curY);
        doc.line(margin + (pageW - margin * 2), margin + 30, margin + (pageW - margin * 2), curY);

        doc.addPage();
        curY = margin;
        curY = drawTableHeader(curY);
        doc.setDrawColor(160, 160, 160);
        doc.setLineWidth(0.5);
        doc.line(margin, margin, margin + (pageW - margin * 2), margin);
      }

      drawTableRow(row, curY, rh, idx % 2 === 1);
      curY += rh;
    });

    // Outer border (left, right, bottom)
    const tableTop = margin + 30;
    const tableW   = pageW - margin * 2;
    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.5);
    doc.line(margin,          tableTop, margin,          curY);
    doc.line(margin + tableW, tableTop, margin + tableW, curY);

    // ── Page numbers ──────────────────────────────────────────────────────────
    const pageCount = (doc.internal as any).getNumberOfPages?.() ?? 1;
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(150, 150, 150);
      doc.text(`Page ${i} of ${pageCount}`, pageW / 2, pageH - 14, { align: 'center' });
    }

    doc.save(`tee-sheet-week${selectedWeek ?? ''}.pdf`);
  };

  const handleDownloadCsv = () => {
    const escape = (v: string | null | undefined) => {
      const s = v ?? '';
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };

    const rows: string[][] = [
      ['Tee Time', 'Nine', 'Course', 'Player', 'Player HCP', 'Player Tee', 'Opponent', 'Opponent HCP', 'Opponent Tee'],
    ];

    groupedByTeeTime.forEach((group) => {
      const timeLabel = group.teeTimeKey === 'unassigned' ? 'Unassigned' : formatTeeTime(group.teeTimeKey);
      group.rows.forEach((pm) => {
        rows.push([
          timeLabel,
          pm.nine_played === 'front' ? 'Front 9' : pm.nine_played === 'back' ? 'Back 9' : (pm.nine_played ?? ''),
          pm.course_name ?? '',
          pm.player_name ?? '',
          pm.player_handicap != null ? String(Math.round(pm.player_handicap)) : '',
          pm.player_tee_name ?? '',
          pm.opponent_name ?? '',
          pm.opponent_handicap != null ? String(Math.round(pm.opponent_handicap)) : '',
          pm.opponent_tee_name ?? '',
        ]);
      });
    });

    const csv = rows.map((r) => r.map(escape).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tee-sheet-week${selectedWeek ?? ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 }, maxWidth: 1200, mx: 'auto' }}>
      <MainHero title="Weekly Tee Sheet" subtitle="Grouped by tee time and searchable" />

      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
          {weeks.map((w) => {
            const isCompleted = w.is_done;
            const isSelected = selectedWeek === w.week_number;
            const adminActive = isAdmin && adminModeEnabled;
            const canClick = !isCompleted || adminActive;
            const dateLabel = formatMatchDate(w.match_date);

            // Check if this is today's week
            const isToday = (() => {
              if (!w.match_date) return false;
              const today = new Date();
              today.setHours(0, 0, 0, 0);
              const matchDate = new Date(w.match_date);
              matchDate.setHours(0, 0, 0, 0);
              return matchDate.getTime() === today.getTime();
            })();

            const baseLabel = w.tournament_only
              ? (dateLabel ? `${w.label ?? 'Tournament'} • ${dateLabel}` : (w.label ?? 'Tournament'))
              : (dateLabel ? `Week ${w.week_number} • ${dateLabel}` : `Week ${w.week_number}`);
            let label = baseLabel;
            if (isToday) label = `${baseLabel} (Today)`;
            else if (isCompleted) label = `${baseLabel}`;

            // Determine chip styling
            let chipColor: 'primary' | 'success' | 'default' = 'default';
            let chipVariant: 'filled' | 'outlined' = 'outlined';
            let chipBg: string | undefined;

            if (isSelected) {
              chipColor = 'primary';
              chipVariant = 'filled';
            } else if (isCompleted) {
              chipColor = 'success';
              chipVariant = 'filled';
            } else if (isToday) {
              // Neutral deactive color that works in dark/light mode
              chipColor = 'default';
              chipVariant = 'filled';
              chipBg = 'action.disabledBackground';
            }

            return (
              <Chip
                key={w.week_number}
                label={label}
                color={chipColor}
                icon={isCompleted ? <CheckCircleIcon sx={{ fontSize: '1rem' }} /> : undefined}
                onClick={canClick ? () => setSelectedWeek(w.week_number) : undefined}
                variant={chipVariant}
                sx={{
                  ...(!canClick ? { opacity: 0.8, cursor: 'default' } : {}),
                  ...(chipBg ? { bgcolor: chipBg } : {}),
                }}
              />
            );
          })}
        </Stack>

        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <TextField
            fullWidth
            label="Search player, team, course, or tee time"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            size="small"
          />
          {isAdmin && adminModeEnabled && (
            <>
              <Button
                variant="outlined"
                size="small"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadPdf}
                disabled={groupedByTeeTime.length === 0}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                PDF
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<DownloadIcon />}
                onClick={handleDownloadCsv}
                disabled={groupedByTeeTime.length === 0}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                CSV
              </Button>
            </>
          )}
        </Box>
      </Paper>

      {(loadingMeta || loadingMatches) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
          <CircularProgress size={22} />
          <Typography variant="body2" color="text.secondary">Loading tee sheet...</Typography>
        </Box>
      )}

      {!loadingMeta && !loadingMatches && error && (
        <Typography color="error" sx={{ py: 1 }}>{error}</Typography>
      )}

      {!loadingMeta && !loadingMatches && !error && groupedByTeeTime.length === 0 && (
        <Typography color="text.secondary">No tee times found for this week.</Typography>
      )}

      {!loadingMeta && !loadingMatches && groupedByTeeTime.map((group) => {
        const courseName = group.rows[0]?.course_name || null;
        return (
          <Paper key={group.teeTimeKey} sx={{ p: { xs: 1.5, sm: 2 }, mb: 1.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1, mb: 1 }}>
              <Typography variant="h6">
                {group.teeTimeKey === 'unassigned' ? 'Unassigned' : formatTeeTime(group.teeTimeKey)}
              </Typography>
              {courseName && (
                <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 1, minWidth: 0 }}>
                  {courseName}
                </Typography>
              )}
            </Box>
            <Divider sx={{ mb: 1 }} />
            <Stack spacing={1.25} divider={<Divider flexItem />}>
              {group.rows.map((pm) => {
                const playerHcp = pm.player_handicap != null ? Math.round(pm.player_handicap) : null;
                const oppHcp = pm.opponent_handicap != null ? Math.round(pm.opponent_handicap) : null;
                const playerSuffix = [playerHcp != null ? String(playerHcp) : null, pm.player_tee_name].filter(Boolean).join(' · ');
                const oppSuffix = [oppHcp != null ? String(oppHcp) : null, pm.opponent_tee_name].filter(Boolean).join(' · ');
                return (
                  <Box key={pm.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flex: 1, flexWrap: 'wrap' }}>
                        <Typography variant="body1" sx={{ fontWeight: 600 }}>
                          {pm.player_name || 'Unknown'}{playerSuffix ? ` (${playerSuffix})` : ''}
                        </Typography>
                        {rookiePlayerIds.has(pm.player_id) && <RookieChip />}
                        <Typography variant="body1" sx={{ fontWeight: 600 }}>{' vs '}</Typography>
                        <Typography variant="body1" sx={{ fontWeight: 600 }}>
                          {pm.opponent_name || 'TBD'}{oppSuffix ? ` (${oppSuffix})` : ''}
                        </Typography>
                        {pm.opponent_id && rookiePlayerIds.has(pm.opponent_id) && <RookieChip />}
                      </Box>
                      {getSideLabel(pm.nine_played) && (
                        <Chip
                          label={getSideLabel(pm.nine_played)}
                          size="small"
                          color="primary"
                          variant="outlined"
                          sx={{ fontWeight: 700 }}
                        />
                      )}
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                      {(pm.home_team_name || 'Team A')} vs {(pm.away_team_name || 'Team B')}
                    </Typography>
                  </Box>
                );
              })}
            </Stack>
          </Paper>
        );
      })}

      {/* Tournament tee times on this date (scramble / best-ball / b3o4 groups). */}
      {!loadingMeta && tournamentSections.map((section) => (
        <Paper
          key={section.roundId}
          sx={{ p: { xs: 1.5, sm: 2 }, mb: 1.5, borderLeft: '4px solid', borderColor: 'secondary.main' }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6">🏆 {section.tournamentName} · {section.roundName}</Typography>
            {section.scoringType && (
              <Chip label={section.scoringType.replace(/_/g, ' ')} size="small" variant="outlined" />
            )}
          </Box>
          <Divider sx={{ mb: 1 }} />
          <Stack spacing={1.25} divider={<Divider flexItem />}>
            {section.groups.map((g, gi) => {
              const teamName = g.players.find((p) => p.teamName)?.teamName ?? null;
              return (
                <Box key={gi}>
                  <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 1 }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {g.teeTime ? formatTeeTime(g.teeTime) : 'Unassigned'}
                    </Typography>
                    {teamName && <Typography variant="body2" color="text.secondary">{teamName}</Typography>}
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                    {g.players.map((p) => p.name).join(' · ') || '—'}
                  </Typography>
                </Box>
              );
            })}
          </Stack>
        </Paper>
      ))}

      {!player?.id && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Sign in with a linked player profile to view the weekly tee sheet.
        </Typography>
      )}
    </Box>
  );
}
