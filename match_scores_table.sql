-- Create match_scores table for storing hole-by-hole scores
CREATE TABLE IF NOT EXISTS public.match_scores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
    player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    hole_number INTEGER NOT NULL,
    gross_score INTEGER NOT NULL,
    net_score INTEGER,
    points NUMERIC(3, 1),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(match_id, player_id, hole_number)
);

-- Add RLS policies
ALTER TABLE public.match_scores ENABLE ROW LEVEL SECURITY;

-- Allow users to view any match scores
CREATE POLICY "Users can view any match scores" ON public.match_scores
    FOR SELECT USING (true);

-- Allow authenticated users to insert their own scores
CREATE POLICY "Users can insert their own scores" ON public.match_scores
    FOR INSERT TO authenticated
    WITH CHECK (player_id = auth.uid() OR 
               EXISTS (
                   SELECT 1 FROM public.players 
                   WHERE id = auth.uid() AND 
                   (app_metadata->>'role')::text = 'admin'
               ));

-- Allow authenticated users to update their own scores
CREATE POLICY "Users can update their own scores" ON public.match_scores
    FOR UPDATE TO authenticated
    USING (player_id = auth.uid() OR 
          EXISTS (
              SELECT 1 FROM public.players 
              WHERE id = auth.uid() AND 
              (app_metadata->>'role')::text = 'admin'
          ))
    WITH CHECK (player_id = auth.uid() OR 
               EXISTS (
                   SELECT 1 FROM public.players 
                   WHERE id = auth.uid() AND 
                   (app_metadata->>'role')::text = 'admin'
               ));

-- Allow authenticated users to delete their own scores
CREATE POLICY "Users can delete their own scores" ON public.match_scores
    FOR DELETE TO authenticated
    USING (player_id = auth.uid() OR 
          EXISTS (
              SELECT 1 FROM public.players 
              WHERE id = auth.uid() AND 
              (app_metadata->>'role')::text = 'admin'
          ));

-- Add indexes for performance
CREATE INDEX IF NOT EXISTS match_scores_match_id_idx ON public.match_scores(match_id);
CREATE INDEX IF NOT EXISTS match_scores_player_id_idx ON public.match_scores(player_id);

-- Add trigger to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_match_scores_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_match_scores_updated_at
BEFORE UPDATE ON public.match_scores
FOR EACH ROW
EXECUTE FUNCTION update_match_scores_updated_at();
