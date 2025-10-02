/**
 * Simple test utility to verify password reset flow
 * Run this in browser console to test the flow
 */

export const testPasswordReset = async (email) => {
  try {
    console.log('🔄 Testing password reset for:', email);
    
    // Test the reset password request
    const response = await fetch('/api/test-reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 
        email,
        redirectTo: `${window.location.origin}/update-password`
      }),
    });
    
    const result = await response.json();
    
    if (result.success) {
      console.log('✅ Password reset email sent successfully');
      console.log('📧 Check your email for the reset link');
      console.log('🔗 The link should redirect to:', `${window.location.origin}/update-password`);
    } else {
      console.error('❌ Password reset failed:', result.error);
    }
    
    return result;
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { success: false, error: error.message };
  }
};

// Usage in browser console:
// testPasswordReset('your-email@example.com');
