# SAPS Golf - Supabase Email & Redirect Configuration

> Last updated: 2026-03-31

This document covers **every** Supabase-sent email the app uses, the exact
redirect URLs each one needs, and the email template to paste into the
Supabase dashboard.

---

## 1. Supabase Dashboard — URL Configuration

**Authentication > URL Configuration**

### Site URL

```
https://saps.wsustone.com
```

> This is the fallback when no `redirectTo` / `emailRedirectTo` is provided,
> or when the provided URL is not in the allowlist. Getting this wrong is the
> #1 reason reset emails dump users on the homepage.

### Redirect URLs (allowlist)

Add **every** URL below. Order doesn't matter.

| URL                                              | Used by                        |
|--------------------------------------------------|--------------------------------|
| `https://saps.wsustone.com/player-setup`         | Confirm signup (web + mobile)  |
| `https://saps.wsustone.com/update-password`      | Reset password                 |
| `https://saps.wsustone.com/login`                | Magic link (if ever enabled)   |
| `https://saps.wsustone.com/**`                   | Wildcard catch-all (optional)  |

> The wildcard (`/**`) is a safety net. If you prefer strict control, use only
> the three explicit URLs above.

---

## 2. Email Types & What They Do

Supabase has **6** built-in email template slots. We actively use **3** of them.
The others should still have correct templates in case they're triggered.

| #  | Template name        | When it fires                                    | Where user should land          |
|----|----------------------|--------------------------------------------------|---------------------------------|
| 1  | **Confirm signup**   | New user registers (web or mobile)               | `/player-setup`                 |
| 2  | **Reset password**   | User requests "Forgot password"                  | `/update-password`              |
| 3  | **Magic link**       | OTP/magic-link sign-in (not currently used)      | `/login`                        |
| 4  | **Invite user**      | Admin invites a user (not currently used)        | `/player-setup`                 |
| 5  | **Email change**     | User changes their email (not currently used)    | `/login`                        |
| 6  | **Reauthentication** | Security-sensitive action confirmation            | (Supabase default is fine)      |

---

## 3. Code → Redirect URL Mapping

Below is exactly where each redirect is set in code and what URL it sends.

### 3a. Confirm Signup

| Source                                       | `emailRedirectTo` value                          |
|----------------------------------------------|--------------------------------------------------|
| `packages/web/src/pages/Register.tsx`        | `${window.location.origin}/player-setup`         |
| `packages/mobile/src/config/supabase.js`     | `${webAppBaseUrl}/player-setup`                  |
| `packages/core/src/services/authService.ts`  | `${origin}/player-setup` (via `getBrowserRedirectUrl`) |

**Effective URL:** `https://saps.wsustone.com/player-setup`

### 3b. Reset Password

| Source                                        | `redirectTo` value                                  |
|-----------------------------------------------|-----------------------------------------------------|
| `packages/web/src/pages/ResetPassword.tsx`    | `getResetRedirectUrl()` → canonical origin + `/update-password` |

**Effective URL:** `https://saps.wsustone.com/update-password`

> Mobile does not have its own reset-password screen. Users are directed to
> the web app's `/reset-password` page.

### 3c. Magic Link (not currently used)

No code currently calls `signInWithOtp`. If enabled, it would land on the
Site URL by default. Template should point to `/login`.

### 3d. Invite User (not currently used)

No code currently calls `inviteUserByEmail`. If enabled, template should
point to `/player-setup` so new invitees can set up their profile.

---

## 4. Email Templates (copy-paste into Supabase)

**Authentication > Email Templates**

> IMPORTANT: Every template MUST use `{{ .ConfirmationURL }}` — this is the
> Supabase variable that contains the full redirect URL with tokens.
> Never hardcode URLs or use `{{ .SiteURL }}` in the link href.

### 4a. Confirm Signup

**Subject:** `Confirm your SAPS Golf account`

```html
<h2>Welcome to SAPS Golf!</h2>

<p>Hi there,</p>

<p>Thank you for signing up for SAPS Golf! Please confirm your email address
by clicking the link below to complete your registration and set up your
player profile:</p>

<p><a href="{{ .ConfirmationURL }}"
      style="display:inline-block;padding:12px 24px;background:#1B5E20;color:#fff;
             text-decoration:none;border-radius:6px;font-weight:bold;">
   Confirm Email & Set Up Profile
</a></p>

<p style="color:#666;font-size:13px;">
If the button doesn't work, copy and paste this link into your browser:<br>
{{ .ConfirmationURL }}
</p>

<p>Welcome to the SAPS Golf community!</p>

<p>Regards,<br>
SAPS Golf Support<br>
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a></p>

<hr>
<p><small>If you didn't create an account with SAPS Golf, you can safely
ignore this email.</small></p>
```

### 4b. Reset Password

**Subject:** `Reset your SAPS Golf password`

```html
<h2>Reset Your Password</h2>

<p>Hello,</p>

<p>We received a request to reset your SAPS Golf password. Click the link
below to choose a new password:</p>

<p><a href="{{ .ConfirmationURL }}"
      style="display:inline-block;padding:12px 24px;background:#1B5E20;color:#fff;
             text-decoration:none;border-radius:6px;font-weight:bold;">
   Reset Password
</a></p>

<p style="color:#666;font-size:13px;">
If the button doesn't work, copy and paste this link into your browser:<br>
{{ .ConfirmationURL }}
</p>

<p>If you did not request a password reset, you can ignore this email.
Your password will remain unchanged.</p>

<p>Regards,<br>
SAPS Golf Support<br>
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a></p>
```

### 4c. Magic Link

**Subject:** `Sign in to SAPS Golf`

```html
<h2>Sign In to SAPS Golf</h2>

<p>Hello,</p>

<p>Click the link below to sign in to your SAPS Golf account:</p>

<p><a href="{{ .ConfirmationURL }}"
      style="display:inline-block;padding:12px 24px;background:#1B5E20;color:#fff;
             text-decoration:none;border-radius:6px;font-weight:bold;">
   Sign In
</a></p>

<p style="color:#666;font-size:13px;">
If the button doesn't work, copy and paste this link into your browser:<br>
{{ .ConfirmationURL }}
</p>

<p>If you didn't request this sign-in link, you can safely ignore this
email.</p>

<p>Regards,<br>
SAPS Golf Support<br>
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a></p>
```

### 4d. Invite User

**Subject:** `You've been invited to SAPS Golf`

```html
<h2>You're Invited to SAPS Golf!</h2>

<p>Hello,</p>

<p>You've been invited to join SAPS Golf. Click the link below to accept
your invitation and set up your player profile:</p>

<p><a href="{{ .ConfirmationURL }}"
      style="display:inline-block;padding:12px 24px;background:#1B5E20;color:#fff;
             text-decoration:none;border-radius:6px;font-weight:bold;">
   Accept Invitation
</a></p>

<p style="color:#666;font-size:13px;">
If the button doesn't work, copy and paste this link into your browser:<br>
{{ .ConfirmationURL }}
</p>

<p>Regards,<br>
SAPS Golf Support<br>
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a></p>
```

### 4e. Email Change

**Subject:** `Confirm your new SAPS Golf email`

```html
<h2>Confirm Email Change</h2>

<p>Hello,</p>

<p>You requested to change the email address on your SAPS Golf account.
Click the link below to confirm your new email:</p>

<p><a href="{{ .ConfirmationURL }}"
      style="display:inline-block;padding:12px 24px;background:#1B5E20;color:#fff;
             text-decoration:none;border-radius:6px;font-weight:bold;">
   Confirm New Email
</a></p>

<p style="color:#666;font-size:13px;">
If the button doesn't work, copy and paste this link into your browser:<br>
{{ .ConfirmationURL }}
</p>

<p>If you didn't request this change, please contact us immediately at
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a>.</p>

<p>Regards,<br>
SAPS Golf Support<br>
<a href="mailto:wsustone@gmail.com">wsustone@gmail.com</a></p>
```

---

## 5. Verification Checklist

After updating Supabase, test each flow end-to-end:

### Confirm Signup
1. Register a new account on the web
2. Open confirmation email
3. Right-click link > Copy link address
4. Verify URL contains `redirect_to=https%3A%2F%2Fsaps.wsustone.com%2Fplayer-setup`
5. Click link — should land on `/player-setup`

### Reset Password
1. Go to `/reset-password`, enter email, submit
2. Open reset email
3. Right-click link > Copy link address
4. Verify URL contains `redirect_to=https%3A%2F%2Fsaps.wsustone.com%2Fupdate-password`
5. Click link — should land on `/update-password` with the password form

### Mobile Signup
1. Register a new account in the mobile app
2. Open confirmation email
3. Verify redirect goes to `https://saps.wsustone.com/player-setup`
4. User completes setup in browser, then returns to mobile app

---

## 6. Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| Reset link goes to homepage | `redirectTo` URL not in allowlist | Add exact URL to Redirect URLs |
| Reset link goes to homepage | `www.` vs non-`www.` mismatch | Ensure Site URL matches exactly |
| Confirmation link has `localhost` | Site URL still set to localhost | Update Site URL to production |
| Email goes to spam | Using Supabase default SMTP | Set up custom SMTP (SendGrid, etc.) |
| "Invalid or expired link" on update-password | Hash tokens stripped by browser/email client | Ensure template uses `{{ .ConfirmationURL }}` not a hardcoded URL |

---

## 7. Links

- [Supabase URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase SMTP Setup](https://supabase.com/docs/guides/auth/auth-smtp)
