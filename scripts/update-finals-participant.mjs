/**
 * One-off: set finalsParticipant=true on Umlazi Blazers players in live Firestore.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDocs, getFirestore, query, where, writeBatch } from 'firebase/firestore'

const env = loadSecureEnv()
const apply = process.argv.includes('--apply')
const email = env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL
const password = env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD
if (!email || !password) { console.error('Missing creds'); process.exit(1) }

const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)

await signInWithEmailAndPassword(auth, email, password)
const snap = await getDocs(query(collection(db, 'players'), where('teamId', '==', 'team-umlazi-blazers-men')))
console.log(`Found ${snap.size} Umlazi Blazers players`)
if (apply) {
  const batch = writeBatch(db)
  snap.forEach((d) => batch.update(d.ref, { finalsParticipant: true }))
  await batch.commit()
  console.log('Updated finalsParticipant=true')
}
await signOut(auth)
process.exit(0)
