-- =============================================================================
-- Add gender column to tees table
--
-- Tees have separate slope/rating values for men and women (USGA standard).
-- Without a gender column duplicate tee rows are indistinguishable, which
-- caused women's tee data to be mapped to a men's season by mistake.
--
-- Values: 'men' | 'women' | null (unknown/legacy rows)
-- Default is null so existing rows are not silently miscategorised.
-- =============================================================================

ALTER TABLE public.tees
  ADD COLUMN IF NOT EXISTS gender text
    CHECK (gender IN ('men', 'women'));

-- ── Tag the 2026 Heron Lakes tees we know about ──────────────────────────────

-- Great Blue (2026) — men's tees
UPDATE public.tees SET gender = 'men' WHERE id IN (
  'b98bc871-2617-4f45-82ba-19ac3442326c',  -- BURGUNDY men 72.0/136
  '2ff63ac2-dfa0-42be-bcce-5f03b8d9628e',  -- BLUE     men 69.5/126
  '3040a0d2-31f7-4fee-8e0c-f14bd8b3b36e',  -- GREY     men 66.2/114
  '91ca8d58-c3ad-4bb6-8f01-71974dc08e5f',  -- GREEN    men 74.4/140
  'b65053da-3288-45ad-9ea6-bf6f9b335f45'   -- WHITE    men 61.5/105
);

-- Great Blue (2026) — women's tees
UPDATE public.tees SET gender = 'women' WHERE id IN (
  '1062486b-e923-4eeb-91be-c828b951b79d',  -- BURGUNDY women 78.4/141
  'd3593059-842e-4cb8-9408-fddce990dfc8',  -- BLUE     women 75.0/135
  'b184b343-9013-42eb-808a-ffe1ae5ec79a',  -- GREY     women 70.9/130
  '28477beb-42e0-4064-bea5-dad4dc4394a4'   -- WHITE    women 64.1/105
);

-- Greenback (2026) — men's tees
UPDATE public.tees SET gender = 'men' WHERE id IN (
  '77a22247-3e14-47dc-8553-7e6007aa16b0',  -- BURGUNDY men 70.1/127
  '66e44ecb-db7d-4987-9abd-f1659972d4f3',  -- BLUE     men 68.1/125
  'ad903b59-1132-4b79-a294-784c15e54c46',  -- GREY     men 65.8/114
  'bb0fe061-3bcd-4b62-97ff-442f427d0a57',  -- GREEN    men 71.9/136
  '13dcdd43-835e-4cb0-97f8-022fb672738d'   -- WHITE    men 60.3/105
);

-- Greenback (2026) — women's tees
UPDATE public.tees SET gender = 'women' WHERE id IN (
  'b188cf5a-841d-4cb0-8822-713fd1bedc44',  -- BURGUNDY women 75.6/136
  'd386da6c-6be0-4d2a-acbd-4be63f24b121'   -- BLUE     women 73.3/131
);
-- NOTE: Greenback women's GREY (69.8/127) and WHITE (62.5/100) do not appear
-- to exist in the database yet — they will need to be inserted separately.
