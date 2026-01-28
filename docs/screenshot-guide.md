# SAPS Golf App - Screenshot Capture Guide

## Overview

This guide provides detailed instructions for capturing high-quality screenshots for both Apple App Store and Google Play Store submissions.

---

## Device Requirements

### iOS Screenshots
**Primary Device**: iPhone 15 Pro Max (6.7" display)
- Resolution: 1290 x 2796 pixels
- Orientation: Portrait
- Status Bar: Clean (100% battery, full signal, no time shown or set to 9:41 AM)

**Optional**: iPad Pro 12.9"
- Resolution: 2048 x 2732 pixels
- Orientation: Portrait

### Android Screenshots
**Primary Device**: Pixel 7 Pro or similar
- Resolution: 1080 x 1920 pixels (recommended)
- Orientation: Portrait
- Status Bar: Clean (100% battery, full signal)

---

## Screenshot Sequence

Capture 6-8 screenshots in the following order:

### Screenshot 1: Welcome/Login Screen
**Purpose**: First impression, shows branding and professionalism

**Setup**:
- Clean login screen
- No keyboard visible
- SAPS Golf logo prominently displayed
- Login/Sign In buttons visible

**Caption**: "Welcome to SAPS Golf - Your Club Community"

**Notes**:
- Ensure branding is clear and professional
- Good lighting/contrast
- No user data visible

---

### Screenshot 2: Dashboard/Home Screen
**Purpose**: Shows main navigation and feature overview

**Setup**:
- User logged in
- Main navigation visible
- Quick access tiles/cards displayed
- Shows upcoming events preview
- Member name/profile visible

**Caption**: "Easy Access to Everything You Need"

**Notes**:
- Should show 2-3 upcoming events
- Clean, organized layout
- All icons and text clearly visible

---

### Screenshot 3: Event Calendar
**Purpose**: Demonstrates event browsing and discovery

**Setup**:
- Calendar view with multiple events visible
- Mix of event types (tournaments, social events, club meetings)
- Current date highlighted
- At least 3-4 events visible in current month
- Clean calendar interface

**Caption**: "Never Miss an Event or Tournament"

**Notes**:
- Use realistic event names (e.g., "Member-Guest Tournament", "Ladies Day", "Board Meeting")
- Show variety of event types
- Ensure dates are current/future

---

### Screenshot 4: Event Details
**Purpose**: Shows detailed event information and registration

**Setup**:
- Open a specific event detail page
- Event title, date, time clearly visible
- Event description shown
- Registration button prominent
- Attendee count visible
- Event location/details displayed

**Caption**: "Detailed Event Info & Easy Registration"

**Notes**:
- Use an appealing event (e.g., "Spring Championship Tournament")
- Show RSVP/registration status
- Include event image if available

---

### Screenshot 5: Draft Center
**Purpose**: Highlights live draft tracking and pick management

**Setup**:
- Draft board screen with rounds and picks visible
- Current round highlighted
- Player availability indicators (e.g., available, taken)
- Notes or status indicators displayed
- "View Details" or similar CTA visible

**Caption**: "Follow Live Draft Picks"

**Notes**:
- Show realistic draft names (e.g., "Spring Shootout Draft")
- Include pick numbers, team names, and player avatars
- Use color coding for available vs. taken picks
- Ensure current pick is clearly highlighted

---

### Screenshot 6: Player Lookup
**Purpose**: Demonstrates search and player insights for non-admin members

**Setup**:
- Player Lookup tab with search bar
- Search results showing 4-6 members
- Player cards with avatar, handicap, membership type
- Favorite icon or quick action buttons visible
- Clean, organized list

**Caption**: "Look Up Every Member"

**Notes**:
- Use generic placeholder names (e.g., "John Smith", "Jane Doe")
- Include profile pictures (use stock photos or avatars)
- Show handicaps, roles, or draft availability
- Ensure privacy - no real member data

---

### Screenshot 7: Notifications
**Purpose**: Demonstrates alerts for tournaments, drafts, and announcements

**Setup**:
- Notification center or list
- 3-4 sample notifications visible
- Mix of notification types:
  - Tournament reminder
  - Draft pick update
  - Club announcement
  - Weekly match recap
- Timestamps visible
- Unread indicators shown

**Caption**: "Stay Informed with Smart Notifications"

**Notes**:
- Use realistic notification text
- Show variety of notification types
- Include icons for different notification categories (event, draft, announcement)
- Ensure text is readable

---

### Screenshot 8: User Profile (Optional)
**Purpose**: Shows personalization and account management

**Setup**:
- User profile screen
- Profile picture, name, member number
- Settings/preferences visible
- Membership information
- Edit profile option visible

**Caption**: "Manage Your Profile & Preferences"

**Notes**:
- Use placeholder user data
- Show customization options
- Include logout/settings access
- Professional appearance

---

## Capture Instructions

### Using iOS Simulator (Xcode)

1. **Launch Simulator**:
   ```bash
   cd packages/mobile
   npm run ios
   ```

2. **Select Device**: 
   - Window > Device > iPhone 15 Pro Max

3. **Clean Status Bar**:
   - Features > Toggle Status Bar (or Cmd+Shift+S)
   - Set time to 9:41 AM (Apple's standard)

4. **Capture Screenshot**:
   - File > New Screen Shot (or Cmd+S)
   - Screenshots saved to Desktop

5. **Navigate and Capture**:
   - Navigate to each screen
   - Ensure all content is loaded
   - Take screenshot
   - Name file descriptively (e.g., "01-welcome.png")

### Using Android Emulator (Android Studio)

1. **Launch Emulator**:
   ```bash
   cd packages/mobile
   npm run android
   ```

2. **Select Device**: 
   - Pixel 7 Pro or similar high-resolution device

3. **Clean Status Bar**:
   - Extended Controls > Settings > Show Status Bar
   - Set battery to 100%, full signal

4. **Capture Screenshot**:
   - Camera icon in emulator toolbar
   - Or use Cmd+S (Mac) / Ctrl+S (Windows)

5. **Navigate and Capture**:
   - Navigate to each screen
   - Ensure all content is loaded
   - Take screenshot
   - Name file descriptively (e.g., "01-welcome.png")

---

## Post-Processing

### Required Edits

1. **Remove Sensitive Data**:
   - Replace real member names with placeholders
   - Remove actual phone numbers/emails
   - Use generic profile pictures

2. **Enhance Clarity**:
   - Ensure text is crisp and readable
   - Adjust brightness/contrast if needed
   - Crop to exact dimensions if necessary

3. **Add Device Frames (Optional)**:
   - Use tools like Figma, Sketch, or online frame generators
   - Add iPhone/Android device frame around screenshot
   - Adds professional polish to store listing

### Tools for Post-Processing

- **Screenshot Framing**: 
  - Figma (free)
  - Sketch
  - MockUPhone (online, free)
  - Previewed.app

- **Image Editing**:
  - Preview (Mac)
  - Photoshop
  - GIMP (free)
  - Canva

- **Batch Processing**:
  - ImageMagick (command line)
  - Photoshop Actions
  - Sketch/Figma batch export

---

## File Naming Convention

Use consistent naming for organization:

```
ios-6.7-01-welcome.png
ios-6.7-02-dashboard.png
ios-6.7-03-calendar.png
ios-6.7-04-event-details.png
ios-6.7-05-draft.png
ios-6.7-06-player-lookup.png
ios-6.7-07-notifications.png
ios-6.7-08-profile.png

android-1080-01-welcome.png
android-1080-02-dashboard.png
android-1080-03-calendar.png
...
```

---

## Quality Checklist

Before submitting screenshots, verify:

- [ ] Correct dimensions for target device
- [ ] No real user data visible
- [ ] Status bar is clean (battery, signal, time)
- [ ] All text is readable and crisp
- [ ] No loading spinners or incomplete content
- [ ] Consistent lighting/theme across all screenshots
- [ ] No debug information or developer tools visible
- [ ] Images are PNG or JPG format
- [ ] File sizes are reasonable (< 5MB each)
- [ ] Screenshots show actual app functionality
- [ ] Sequence tells a logical story
- [ ] All interactive elements are visible

---

## Store Upload Order

Upload screenshots in the order they should appear in the store:

1. Welcome/Login
2. Dashboard
3. Event Calendar
4. Event Details
5. Draft Center
6. Player Lookup
7. Notifications
8. Profile (optional)

This order tells the story: "Welcome → Explore → Engage in Tournaments → Track Drafts → Connect"

---

## Tips for Best Results

1. **Use Real-Looking Data**: Create realistic demo events, member names, and content
2. **Show Variety**: Display different types of events, times, and features
3. **Highlight Key Features**: Ensure each screenshot showcases a specific feature
4. **Maintain Consistency**: Use same theme, time of day, and style across all screenshots
5. **Test on Device**: View screenshots on actual phones to ensure readability
6. **Get Feedback**: Have others review screenshots before submission
7. **Update Regularly**: Refresh screenshots when app design changes significantly

---

## Common Mistakes to Avoid

- ❌ Using screenshots with real member data
- ❌ Showing error messages or bugs
- ❌ Including developer/debug information
- ❌ Using low-resolution or blurry images
- ❌ Showing empty states or "no data" screens
- ❌ Including outdated UI or old branding
- ❌ Using screenshots from different app versions
- ❌ Forgetting to clean status bar
- ❌ Showing personal notifications or messages
- ❌ Using inconsistent device frames or styles

---

## Next Steps

1. ✅ Set up iOS Simulator with iPhone 15 Pro Max
2. ✅ Set up Android Emulator with Pixel 7 Pro
3. ✅ Prepare demo data (events, tournaments, drafts, members)
4. ✅ Capture all 8 screenshots for iOS
5. ✅ Capture all 8 screenshots for Android
6. ✅ Post-process and add device frames (optional)
7. ✅ Review quality checklist
8. ✅ Upload to App Store Connect and Google Play Console
