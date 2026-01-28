# SAPS Golf App - Reviewer Test Plan

Use this guide to help Apple and Google reviewers (and internal QA) navigate the app using pre-populated demo data. Provide this document along with reviewer credentials in App Store Connect and Play Console notes.

## Reviewer Credentials
- **Email**: reviewer@sapsgolf.com
- **Password**: ReviewTest123!
- **Membership**: Reviewer Demo Account (full access)

> Tip: Create multiple reviewer accounts if simultaneous testing is expected.

## Test Devices
- iPhone 15 Pro Max (iOS 17.x)
- iPad Pro 12.9" (optional)
- Pixel 8 (Android 14)
- Samsung Galaxy S22 (Android 13)

## Test Data Overview
- Sample events (next 30 days)
- Tee times seeded for upcoming week
- Member directory populated with 20 demo members
- Notifications enabled

---

## Test Flow Overview
1. Launch app and sign in
2. Review home/dashboard information
3. Explore event calendar and register for an event
4. Book a tee time
5. View member directory
6. Manage notifications
7. Edit profile settings
8. Log out

Estimated test time: 5-7 minutes

---

## Detailed Test Steps

### Step 1: Launch & Sign In
1. Open SAPS Golf app
2. Tap "Sign In"
3. Enter credentials (above)
4. Tap "Sign In"

**Expected Result**: User is authenticated and redirected to home screen.

### Step 2: Home Dashboard
1. Observe welcome message ("Welcome back, Reviewer")
2. Scroll to see upcoming events and quick actions
3. Tap featured announcement (if present)

**Expected Result**: Home screen loads with member name, upcoming events, and quick shortcuts.

### Step 3: Event Calendar & Registration
1. Tap "Events"
2. Navigate to current month (March)
3. Tap "Spring Championship"
4. Review event details (date, time, location)
5. Tap "Register"
6. Confirm registration

**Expected Result**: Registration succeeds; status changes to "Registered"; reminder added to calendar.

### Step 4: Tee Time Booking
1. Tap "Tee Times"
2. Select Saturday (next upcoming date)
3. Scroll through available times
4. Tap "Book" next to 8:00 AM slot
5. Confirm booking and add optional notes

**Expected Result**: Tee time booked successfully; confirmation message displayed; entry appears under "My Tee Times".

### Step 5: Member Directory
1. Tap "Members"
2. Use search to find "John Smith"
3. Tap on profile to view details
4. Tap "Message" (if enabled) or review contact info

**Expected Result**: Member list loads with demo data; search works; profile displays name, member number, and contact info.

### Step 6: Notifications
1. Tap bell icon in top-right
2. Review recent notifications (event reminder, tee time confirmation)
3. Tap any notification to open associated screen

**Expected Result**: Notifications list shows sample entries; tapping navigates to relevant screen.

### Step 7: Profile & Settings
1. Tap avatar/profile icon
2. Verify profile fields (name, email, membership ID)
3. Toggle notification preferences (on/off)
4. Review version number in About section

**Expected Result**: Profile info matches reviewer account; preference changes persist; version displayed (1.2.1).

### Step 8: Log Out
1. Scroll to bottom of settings
2. Tap "Log Out"

**Expected Result**: User is signed out and returned to sign-in screen.

---

## Optional Tests
- **Event Cancellation**: Cancel previously registered event
- **Tee Time Cancellation**: Cancel booked tee time
- **Password Reset**: Use "Forgot Password" flow (ensure email accessible)
- **Push Notification Test**: Use Expo push tool to send sample notification to reviewer device (requires device token)

---

## Known Limitations
- Member directory limited to demo data
- Messaging between members disabled in demo environment
- Payment processing disabled (if applicable)
- Some features require live club data not available in demo environment (clearly label in-app)

---

## Troubleshooting Tips
- If sign-in fails, verify internet connection and re-enter credentials
- If data doesn't load, pull to refresh or relaunch app
- For push notification testing on simulator, use in-app notification center instead

---

## Contact for Reviewers
- **Primary Contact**: juston@sapsgolf.com
- **Backup Contact**: support@sapsgolf.com
- **Response Time**: Within 12 hours during review period

Include direct phone number if required by Apple/Google for expedited communication.
