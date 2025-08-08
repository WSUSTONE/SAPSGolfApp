# SAPS Golf - Supabase Email Configuration Guide

## 🚨 Current Issues
- ❌ Confirmation emails contain localhost URLs
- ❌ Emails going to spam/junk folders
- ❌ No SAPS Golf branding in emails
- ❌ Generic sender name

## 🔧 Solutions

### 1. Configure Site URL and Redirect URLs

**In Supabase Dashboard:**
1. Go to: **Authentication** → **URL Configuration**
2. Update **Site URL**: 
   - For production: `https://your-domain.com` (when you have one)
   - For testing: `https://your-app-name.netlify.app` or similar
3. Add **Redirect URLs**:
   - `https://your-domain.com/**`
   - `exp://your-expo-app/**` (for mobile deep linking)

### 2. Custom Email Templates

**In Supabase Dashboard:**
1. Go to: **Authentication** → **Email Templates**
2. **Confirm signup** template:

```html
<h2>Welcome to SAPS Golf! 🏌️</h2>

<p>Hi there,</p>

<p>Thank you for signing up for SAPS Golf! To complete your registration, please confirm your email address by clicking the link below:</p>

<p><a href="{{ .ConfirmationURL }}">Confirm your email address</a></p>

<p>If the button above doesn't work, copy and paste this link into your browser:</p>
<p>{{ .ConfirmationURL }}</p>

<p>Welcome to the SAPS Golf community!</p>

<p>Best regards,<br>
The SAPS Golf Team</p>

<hr>
<p><small>If you didn't create an account with SAPS Golf, you can safely ignore this email.</small></p>
```

3. **Magic Link** template:
```html
<h2>Sign in to SAPS Golf 🏌️</h2>

<p>Hi there,</p>

<p>Click the link below to sign in to your SAPS Golf account:</p>

<p><a href="{{ .ConfirmationURL }}">Sign in to SAPS Golf</a></p>

<p>If the button above doesn't work, copy and paste this link into your browser:</p>
<p>{{ .ConfirmationURL }}</p>

<p>Best regards,<br>
The SAPS Golf Team</p>

<hr>
<p><small>If you didn't request this sign-in link, you can safely ignore this email.</small></p>
```

4. **Reset Password** template:
```html
<h2>Reset your SAPS Golf password 🏌️</h2>

<p>Hi there,</p>

<p>Someone requested a password reset for your SAPS Golf account. If this was you, click the link below to reset your password:</p>

<p><a href="{{ .ConfirmationURL }}">Reset your password</a></p>

<p>If the button above doesn't work, copy and paste this link into your browser:</p>
<p>{{ .ConfirmationURL }}</p>

<p>If you didn't request a password reset, you can safely ignore this email.</p>

<p>Best regards,<br>
The SAPS Golf Team</p>
```

### 3. Custom SMTP Configuration (Recommended)

**To avoid spam and improve deliverability:**

1. **Set up custom SMTP** (choose one):
   - **SendGrid** (recommended for apps)
   - **Mailgun** 
   - **AWS SES**
   - **Gmail SMTP** (for testing only)

2. **In Supabase Dashboard:**
   - Go to: **Settings** → **Auth** → **SMTP Settings**
   - Enable **Enable custom SMTP**
   - Configure your SMTP provider settings

**Example SendGrid Configuration:**
```
SMTP Host: smtp.sendgrid.net
SMTP Port: 587
SMTP User: apikey
SMTP Pass: [Your SendGrid API Key]
Sender Name: SAPS Golf
Sender Email: noreply@your-domain.com
```

### 4. Domain Configuration

**For production deployment:**

1. **Purchase a domain** (e.g., `sapsgolf.com`)
2. **Set up email subdomain**: `mail.sapsgolf.com`
3. **Configure DNS records** for your SMTP provider
4. **Update Supabase Site URL** to your domain

### 5. Mobile Deep Linking Setup

**For mobile app email confirmations:**

1. **Update app.config.js** with deep linking:
```javascript
export default {
  expo: {
    // ... existing config
    scheme: "sapsgolf",
    web: {
      bundler: "metro"
    }
  }
};
```

2. **Add redirect URL in Supabase**:
   - `sapsgolf://auth/callback`

3. **Handle deep links in your app** (AuthContext.js):
```javascript
import * as Linking from 'expo-linking';

// Add to AuthContext
useEffect(() => {
  const handleDeepLink = (url) => {
    // Handle email confirmation deep links
    if (url.includes('access_token')) {
      // Process the confirmation
    }
  };

  const subscription = Linking.addEventListener('url', handleDeepLink);
  return () => subscription?.remove();
}, []);
```

## 🚀 Quick Fixes for Testing

**Immediate improvements:**

1. **Update Site URL** in Supabase to a public URL (not localhost)
2. **Customize email templates** with SAPS Golf branding
3. **Add your domain** to redirect URLs
4. **Test with a non-Gmail email** (Gmail is strict about spam)

## 📋 Priority Order

1. **High Priority**: Update Site URL and email templates
2. **Medium Priority**: Set up custom SMTP
3. **Low Priority**: Custom domain and advanced deep linking

## 🔗 Useful Links

- [Supabase Auth Configuration](https://supabase.com/docs/guides/auth/auth-email)
- [Supabase Email Templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- [SendGrid Setup Guide](https://docs.sendgrid.com/for-developers/sending-email/getting-started-smtp)
