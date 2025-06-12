# Admin Functionality

## AdminService
Admin table should never be cleared or deleted when manipulating data

### Methods 
1. Ability to create, delete, update and reset seasons
    - Ability to reset season to initial state
    - Teams and players assigned to teams will not reset when season is reset. Only matches played and all scoring, leaderboards, and statistics will be reset.
    - Ability to delete season
    -- Deletes teams and associations but not players.
2. Ability to create, delete, update and reset courses
3. Ability to create, delete, update and reset players
4. Ability to create and update teams
5. Ability to create and update season long schedules


### Data Testing Tools
1. Ability to generate test data for players, teams, courses, and matches
    - Test users will be prefixed with [test] and have random index from 0-25
    - Ability to add members to teams uniquely so that no player is added to a team more than once
    - Ability to sort players on their team by index into the 6 position so that lowest index is postion 1.
    - Ability to generate matches for a given season and course
    - Ability to generate scores for a given match
    -- Scores will be generated for each player in the match with each hole worth 1 point and overall score for 3 points for a total of 12 points.
    --- Net score is used for calculating points
    - As matches are simulated (1 week at a time) the season statistics and leaderboards will get updated.
2. Ability to clean up oprhaned players form the scoreboard in a given season
