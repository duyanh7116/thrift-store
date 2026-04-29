import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyB7A30_hvmDRcKwGtHB_9LOp3ijnRyk4D4",
  authDomain: "communitythriftstore-ap.firebaseapp.com",
  projectId: "communitythriftstore-ap",
  storageBucket: "communitythriftstore-ap.firebasestorage.app",
  messagingSenderId: "206503334103",
  appId: "1:206503334103:web:a2f4967f2d90925bb3a092"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
