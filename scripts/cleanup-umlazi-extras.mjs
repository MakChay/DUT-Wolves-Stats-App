/**
 * Remove leftover number-only Umlazi Blazers players not in the named roster.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, getDocs, getFirestore, query, where } from 'firebase/firestore'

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

const namedJerseys = new Set([0,3,4,5,6,7,9,10,13,15,32,40])
await signInWithEmailAndPassword(auth, email, password)
const snap = await getDocs(query(collection(db, 'players'), where('teamId', '==', 'team-umlazi-blazers-men')))
const extras = []
snap.forEach((d) => {
  const data = d.data()
  if (data.numberOnly === true && !namedJerseys.has(data.jerseyNumber)) {
    extras.push(d)
  }
})
console.log(`Found ${extras.length} extra number-only players to remove`)
for (const d of extras) console.log('  ', d.id, d.data().jerseyNumber)
if (apply) {
  for (const d of extras) await deleteDoc(d.ref)
  console.log(`Removed ${extras.length}`)
}
await signOut(auth)
process.exit(0)
