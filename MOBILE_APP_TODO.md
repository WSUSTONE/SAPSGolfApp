# SAPS Golf Mobile App TODO

## Monorepo Structure
- [x] Set up packages/web, packages/mobile, packages/shared
- [x] Move existing web app to packages/web
- [x] Configure npm scripts for the monorepo
- [x] Set up shared types based on web app

## Mobile App Core Features
- [ ] Implement ScorecardScreen component
  - [ ] Create hole-by-hole scoring interface
  - [ ] Implement player matchup visualization
  - [ ] Add real-time score calculation and point allocation
  - [ ] Build match summary view
  - [ ] Optimize for touch input with large touch targets
  - [ ] Add gesture-based score entry

- [ ] Add offline support
  - [ ] Implement local storage for scores
  - [ ] Set up sync logic for when connectivity is restored
  - [ ] Handle conflict resolution

- [ ] Set up mobile-specific Supabase client
  - [ ] Adapt shared Supabase client for React Native
  - [ ] Implement AsyncStorage for session persistence
  - [ ] Add connectivity detection and retry logic

- [ ] Enhance UX for on-course use
  - [ ] Add vibration feedback on score entry
  - [ ] Implement quick score adjustment (+/-) buttons
  - [ ] Optimize battery usage

## Testing and Deployment
- [ ] Set up Jest testing for the mobile app
- [ ] Implement CI/CD pipeline for the mobile app
- [ ] Prepare for App Store submission
