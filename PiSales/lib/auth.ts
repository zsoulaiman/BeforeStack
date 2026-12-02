// Authentication utilities (Demo Implementation)

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string;
  roles?: string[];
}

export interface AuthSession {
  user: AuthUser;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

// Demo authentication - sign out function
export const signOut = () => {
  // Clear any local storage
  if (typeof window !== 'undefined') {
    localStorage.removeItem('cloudforge_user');
    localStorage.removeItem('cloudforge_session');
    localStorage.removeItem('mistio_user');
    localStorage.removeItem('google_user');
    window.location.href = '/auth/signin';
  }
};

// Get current session from localStorage (demo)
export const getCurrentSession = (): AuthSession | null => {
  if (typeof window === 'undefined') return null;
  
  const session = localStorage.getItem('cloudforge_session');
  return session ? JSON.parse(session) : null;
};