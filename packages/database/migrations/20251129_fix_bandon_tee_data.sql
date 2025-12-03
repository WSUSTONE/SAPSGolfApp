-- Fix tee data for Bandon courses based on official scorecards
-- Green tees use Men's rating/slope, Gold tees use Women's rating/slope
-- Format: slope / rating / par

-- Bandon Dunes (course_id: 432f05cb-c839-4658-b0a4-13ddb514aa9e)
-- Green Men: 135/71.1/72, Gold Women: 133/74.2/72
UPDATE tees SET 
  slope = 135,
  rating = 71.1,
  par_total = 72
WHERE course_id = '432f05cb-c839-4658-b0a4-13ddb514aa9e' AND LOWER(name) = 'green';

UPDATE tees SET 
  slope = 133,
  rating = 74.2,
  par_total = 72
WHERE course_id = '432f05cb-c839-4658-b0a4-13ddb514aa9e' AND LOWER(name) = 'gold';

-- Pacific Dunes (course_id: 3743b985-82b5-4334-aff4-aaf3726c05b8)
-- Green Men: 135/70.8/71, Gold Women: 142/74.6/71
UPDATE tees SET 
  slope = 135,
  rating = 70.8,
  par_total = 71
WHERE course_id = '3743b985-82b5-4334-aff4-aaf3726c05b8' AND LOWER(name) = 'green';

UPDATE tees SET 
  slope = 142,
  rating = 74.6,
  par_total = 71
WHERE course_id = '3743b985-82b5-4334-aff4-aaf3726c05b8' AND LOWER(name) = 'gold';

-- Old Macdonald (course_id: 0409b945-8404-41f5-9be1-dd64e291bdbe)
-- Green Men: 127/71.4/71, Gold Women: 127/74.1/71
UPDATE tees SET 
  slope = 127,
  rating = 71.4,
  par_total = 71
WHERE course_id = '0409b945-8404-41f5-9be1-dd64e291bdbe' AND LOWER(name) = 'green';

UPDATE tees SET 
  slope = 127,
  rating = 74.1,
  par_total = 71
WHERE course_id = '0409b945-8404-41f5-9be1-dd64e291bdbe' AND LOWER(name) = 'gold';

-- Bandon Trails (course_id: 6924e116-9f8e-4584-a09b-f248139c31d3)
-- Green Men: 137/72.0/71, Gold Women: 143/75.7/71
UPDATE tees SET 
  slope = 137,
  rating = 72.0,
  par_total = 71
WHERE course_id = '6924e116-9f8e-4584-a09b-f248139c31d3' AND LOWER(name) = 'green';

UPDATE tees SET 
  slope = 143,
  rating = 75.7,
  par_total = 71
WHERE course_id = '6924e116-9f8e-4584-a09b-f248139c31d3' AND LOWER(name) = 'gold';
