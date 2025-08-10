import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  User,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { auth, db } from './firebase-config';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  subscription: 'free' | 'pro' | 'enterprise';
  createdAt: any;
  lastLogin: any;
}

export class AuthService {
  private googleProvider = new GoogleAuthProvider();

  async signInWithEmail(email: string, password: string): Promise<User> {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    await this.updateLastLogin(userCredential.user.uid);
    return userCredential.user;
  }

  async signUpWithEmail(email: string, password: string, displayName?: string): Promise<User> {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    if (displayName) {
      await updateProfile(user, { displayName });
    }

    await this.createUserProfile(user);
    return user;
  }

  async signInWithGoogle(): Promise<User> {
    const userCredential = await signInWithPopup(auth, this.googleProvider);
    const user = userCredential.user;
    
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (!userDoc.exists()) {
      await this.createUserProfile(user);
    } else {
      await this.updateLastLogin(user.uid);
    }
    
    return user;
  }

  async signOut(): Promise<void> {
    return signOut(auth);
  }

  async resetPassword(email: string): Promise<void> {
    return sendPasswordResetEmail(auth, email);
  }

  onAuthStateChange(callback: (user: User | null) => void): () => void {
    return onAuthStateChanged(auth, callback);
  }

  private async createUserProfile(user: User): Promise<void> {
    const userProfile: UserProfile = {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      subscription: 'free',
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp()
    };

    await setDoc(doc(db, 'users', user.uid), userProfile);
  }

  private async updateLastLogin(uid: string): Promise<void> {
    await setDoc(
      doc(db, 'users', uid),
      { lastLogin: serverTimestamp() },
      { merge: true }
    );
  }

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    const userDoc = await getDoc(doc(db, 'users', uid));
    return userDoc.exists() ? userDoc.data() as UserProfile : null;
  }

  getCurrentUser(): User | null {
    return auth.currentUser;
  }
}