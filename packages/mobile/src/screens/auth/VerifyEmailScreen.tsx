import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';
import { useNavigation, useRoute } from '@react-navigation/native';

export default function VerifyEmailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { email } = route.params as { email: string };
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text variant="headlineMedium" style={styles.title}>
          Verify Your Email
        </Text>
        
        <Text style={styles.message}>
          We've sent a verification email to:
        </Text>
        
        <Text style={[styles.email, { color: theme.colors.primary }]}>
          {email}
        </Text>
        
        <Text style={styles.instructions}>
          Please check your inbox and click the verification link to complete your registration.
        </Text>
        
        <Button
          mode="contained"
          onPress={() => navigation.navigate('Login')}
          style={styles.button}
        >
          Back to Sign In
        </Button>
        
        <Button
          mode="text"
          onPress={() => navigation.navigate('Signup')}
          style={styles.linkButton}
        >
          Use a different email
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  content: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  title: {
    textAlign: 'center',
    marginBottom: 24,
    fontWeight: 'bold',
  },
  message: {
    textAlign: 'center',
    marginBottom: 8,
    fontSize: 16,
  },
  email: {
    textAlign: 'center',
    marginBottom: 24,
    fontSize: 18,
    fontWeight: 'bold',
  },
  instructions: {
    textAlign: 'center',
    marginBottom: 32,
  },
  button: {
    marginTop: 8,
    paddingVertical: 6,
  },
  linkButton: {
    marginTop: 16,
  },
});
