'use client';

import React, { createContext, useContext, useState } from 'react';

interface AuthContextType {
  user: any | null;
  userProfile: any | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any | null>({ uid: 'demo-user', email: 'demo@example.com' });
  const [userProfile, setUserProfile] = useState<any | null>({ 
    displayName: 'Demo User',
    subscription: 'free',
    metadata: {
      resumeCount: 3,
      applicationCount: 12
    }
  });
  const [loading, setLoading] = useState(false);

  const signIn = async (email: string, password: string) => {
    console.log('Sign in:', email);
  };

  const signUp = async (email: string, password: string, displayName?: string) => {
    console.log('Sign up:', email);
  };

  const signInWithGoogle = async () => {
    console.log('Sign in with Google');
  };

  const signOut = async () => {
    console.log('Sign out');
    setUser(null);
    setUserProfile(null);
  };

  const resetPassword = async (email: string) => {
    console.log('Reset password:', email);
  };

  const value: AuthContextType = {
    user,
    userProfile,
    loading,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
    resetPassword
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}