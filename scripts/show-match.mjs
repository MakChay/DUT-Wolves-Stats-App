/**
 * Print one live USSA match document in full (admin).
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, getDoc, getFirestore } from 'firebase/firestore'

const env = loadSecureEnv()
const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)
await signInWithEmailAndPassword(auth, env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD)
const id = process.argv[2] ?? 'ussa-wits-2026-women-2026-12-01-1115-A'
const snap = await getDoc(doc(db, 'matches', id))
console.log(JSON.stringify(snap.data(), null, 2))
await signOut(auth)
process.exit(0)
