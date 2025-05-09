-- SAPS Golf App Database Schema
-- Run this in the Supabase SQL Editor to set up your database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Players Table
CREATE TABLE IF NOT EXISTS players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  index NUMERIC(4,1) NOT NULL,
  date_of_birth DATE,
  years_active INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seasons Table
CREATE TABLE IF NOT EXISTS seasons (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_active BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Teams Table
CREATE TABLE IF NOT EXISTS teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Team Players Table (join table for teams and players with rank)
CREATE TABLE IF NOT EXISTS team_players (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL, -- 1 is highest rank, 6 is lowest
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(team_id, player_id), -- A player can only be on a team once
  UNIQUE(team_id, rank) -- Each rank can only be assigned once per team
);

-- Matches Table
CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  date DATE NOT NULL,
  season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  home_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  away_team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  course TEXT NOT NULL, -- 'Blue Course' or 'Green Course'
  tee_time TEXT, -- Format: 'HH:MM'
  status TEXT NOT NULL DEFAULT 'scheduled', -- 'scheduled', 'in_progress', 'completed'
  week_number INTEGER NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT different_teams CHECK (home_team_id != away_team_id)
);

-- Player Matches Table (individual player results for a match)
CREATE TABLE IF NOT EXISTS player_matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  opponent_id UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  tee_id UUID REFERENCES tees(id), -- The tee this player is using for this match
  points NUMERIC(3,1) NOT NULL DEFAULT 0, -- Points earned in the match
  gross_score INTEGER, -- Raw score without handicap
  net_score INTEGER, -- Score after applying handicap
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(match_id, player_id) -- A player can only have one entry per match
);

-- Hole Scores Table (detailed hole-by-hole scores)
CREATE TABLE IF NOT EXISTS hole_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_match_id UUID NOT NULL REFERENCES player_matches(id) ON DELETE CASCADE,
  hole_number INTEGER NOT NULL CHECK (hole_number BETWEEN 1 AND 9),
  gross_score INTEGER NOT NULL,
  net_score INTEGER NOT NULL,
  points NUMERIC(3,1) NOT NULL DEFAULT 0, -- Points earned on this hole (0, 0.5, or 1)
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(player_match_id, hole_number) -- Each hole can only have one score per player match
);

-- Tees Table (information about different tee options)
CREATE TABLE IF NOT EXISTS tees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL, -- 'Championship', 'Men', 'Women', 'Senior', etc.
  color TEXT NOT NULL, -- 'Blue', 'White', 'Red', 'Gold', etc.
  slope INTEGER NOT NULL, -- Slope rating for the tee
  rating NUMERIC(4,1) NOT NULL, -- Course rating for the tee
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(name, color)
);

-- Course Data Table (hole information for Blue and Green courses with multiple tees)
CREATE TABLE IF NOT EXISTS course_data (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  course TEXT NOT NULL, -- 'Blue Course' or 'Green Course'
  tee_id UUID NOT NULL REFERENCES tees(id) ON DELETE CASCADE,
  hole_number INTEGER NOT NULL CHECK (hole_number BETWEEN 1 AND 9),
  par INTEGER NOT NULL,
  yardage INTEGER NOT NULL,
  stroke_index INTEGER NOT NULL CHECK (stroke_index BETWEEN 1 AND 9),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(course, tee_id, hole_number)
);
-- Insert sample tee data
INSERT INTO tees (name, color, slope, rating) VALUES
('Blue', 'Blue', 135, 73.2),
('White', 'White', 128, 70.5),
('Yellow', 'Yellow', 121, 68.3);

-- Create RLS policies
-- These policies control who can access what data

-- Disable Row Level Security for all tables
ALTER TABLE players DISABLE ROW LEVEL SECURITY;
ALTER TABLE seasons DISABLE ROW LEVEL SECURITY;
ALTER TABLE teams DISABLE ROW LEVEL SECURITY;
ALTER TABLE team_players DISABLE ROW LEVEL SECURITY;
ALTER TABLE matches DISABLE ROW LEVEL SECURITY;
ALTER TABLE player_matches DISABLE ROW LEVEL SECURITY;
ALTER TABLE hole_scores DISABLE ROW LEVEL SECURITY;
ALTER TABLE course_data DISABLE ROW LEVEL SECURITY;
ALTER TABLE tees DISABLE ROW LEVEL SECURITY;

-- Note: The policies below are kept for reference but won't be active since RLS is disabled

-- Create policy for authenticated users to read all data
CREATE POLICY "Authenticated users can read all data" 
ON players FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON seasons FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON teams FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON team_players FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON matches FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON player_matches FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON hole_scores FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON course_data FOR SELECT 
TO authenticated 
USING (true);

CREATE POLICY "Authenticated users can read all data" 
ON tees FOR SELECT 
TO authenticated 
USING (true);

-- Create policy for admin users to have full access
-- Note: You'll need to set up a way to identify admin users
-- This example assumes you have a custom claim 'role' with value 'admin'

-- Create function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (auth.jwt() ->> 'role')::TEXT = 'admin';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Admin policies for full access
CREATE POLICY "Admin users have full access" 
ON players FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON seasons FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON teams FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON team_players FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON matches FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON player_matches FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON hole_scores FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON course_data FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Admin users have full access" 
ON tees FOR ALL 
TO authenticated 
USING (is_admin())
WITH CHECK (is_admin());

-- Create triggers to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_players_modtime
BEFORE UPDATE ON players
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_seasons_modtime
BEFORE UPDATE ON seasons
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_teams_modtime
BEFORE UPDATE ON teams
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_team_players_modtime
BEFORE UPDATE ON team_players
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_matches_modtime
BEFORE UPDATE ON matches
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_player_matches_modtime
BEFORE UPDATE ON player_matches
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_hole_scores_modtime
BEFORE UPDATE ON hole_scores
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

CREATE TRIGGER update_tees_modtime
BEFORE UPDATE ON tees
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();

-- Create a view for team standings
CREATE OR REPLACE VIEW team_standings AS
WITH match_results AS (
  SELECT 
    m.id as match_id,
    m.season_id,
    m.week_number,
    m.home_team_id,
    m.away_team_id,
    SUM(CASE WHEN pm.player_id IN (SELECT player_id FROM team_players WHERE team_id = m.home_team_id) THEN pm.points ELSE 0 END) as home_points,
    SUM(CASE WHEN pm.player_id IN (SELECT player_id FROM team_players WHERE team_id = m.away_team_id) THEN pm.points ELSE 0 END) as away_points
  FROM 
    matches m
    JOIN player_matches pm ON m.id = pm.match_id
  WHERE 
    m.status = 'completed'
  GROUP BY 
    m.id, m.season_id, m.week_number, m.home_team_id, m.away_team_id
)
SELECT 
  s.id as season_id,
  s.name as season_name,
  t.id as team_id,
  t.name as team_name,
  COUNT(DISTINCT m.match_id) as matches_played,
  SUM(CASE 
    WHEN t.id = m.home_team_id THEN m.home_points
    WHEN t.id = m.away_team_id THEN m.away_points
    ELSE 0
  END) as total_points,
  RANK() OVER (PARTITION BY s.id ORDER BY SUM(CASE 
    WHEN t.id = m.home_team_id THEN m.home_points
    WHEN t.id = m.away_team_id THEN m.away_points
    ELSE 0
  END) DESC) as rank
FROM 
  teams t
  JOIN seasons s ON t.season_id = s.id
  LEFT JOIN match_results m ON (t.id = m.home_team_id OR t.id = m.away_team_id) AND t.season_id = m.season_id
GROUP BY 
  s.id, s.name, t.id, t.name
ORDER BY 
  s.id, rank;

-- Create a view for player statistics
CREATE OR REPLACE VIEW player_statistics AS
SELECT 
  p.id as player_id,
  p.name as player_name,
  p.index as player_index,
  COUNT(DISTINCT pm.match_id) as matches_played,
  SUM(pm.points) as total_points,
  AVG(pm.points) as average_points,
  AVG(pm.gross_score) as average_gross_score,
  AVG(pm.net_score) as average_net_score,
  RANK() OVER (ORDER BY AVG(pm.points) DESC) as rank
FROM 
  players p
  LEFT JOIN player_matches pm ON p.id = pm.player_id
GROUP BY 
  p.id, p.name, p.index
ORDER BY 
  average_points DESC;

-- Create a view for upcoming matches
CREATE OR REPLACE VIEW upcoming_matches AS
SELECT 
  m.id,
  m.date,
  m.course,
  m.tee_time,
  m.week_number,
  s.name as season_name,
  ht.name as home_team_name,
  at.name as away_team_name
FROM 
  matches m
  JOIN seasons s ON m.season_id = s.id
  JOIN teams ht ON m.home_team_id = ht.id
  JOIN teams at ON m.away_team_id = at.id
WHERE 
  m.status = 'scheduled'
  AND m.date >= CURRENT_DATE
ORDER BY 
  m.date, m.tee_time;
