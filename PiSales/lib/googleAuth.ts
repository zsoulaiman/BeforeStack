'use client';

export interface GoogleUser {
  id: string;
  email: string;
  name: string;
  picture: string;
  given_name: string;
  family_name: string;
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '1007972284505-q2jnku18acc1klallip56qjd0s0j27qk.apps.googleusercontent.com';
const REDIRECT_URI = typeof window !== 'undefined' ? `${window.location.origin}/api/auth/google/callback` : '';

export const getGoogleAuthUrl = () => {
  const rootUrl = 'https://accounts.google.com/o/oauth2/v2/auth';
  const options = {
    redirect_uri: REDIRECT_URI,
    client_id: GOOGLE_CLIENT_ID,
    access_type: 'offline',
    response_type: 'code',
    prompt: 'consent',
    scope: [
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ].join(' '),
  };

  const qs = new URLSearchParams(options);
  return `${rootUrl}?${qs.toString()}`;
};

export const signInWithGoogle = () => {
  window.location.href = getGoogleAuthUrl();
};

export const signOut = () => {
  localStorage.removeItem('google_user');
  localStorage.removeItem('mistio_user');
  localStorage.removeItem('cloudforge_user');
  localStorage.removeItem('cloudforge_session');
  window.location.href = '/auth/signin';
};

export const getCurrentUser = (): GoogleUser | null => {
  if (typeof window === 'undefined') return null;

  const stored = localStorage.getItem('google_user');
  return stored ? JSON.parse(stored) : null;
};

export const setCurrentUser = (user: GoogleUser) => {
  if (typeof window !== 'undefined') {
    localStorage.setItem('google_user', JSON.stringify(user));
  }
};