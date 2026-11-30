/**
 * One-off: remove the internal practice fixtures and their rosters/events.
 * Dry run unless --apply.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, getDocs, getFirestore, query, where, writeBatch } from 'firebase/firestore'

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

const ids = ['practice-dut-league-2026-men-1','practice-dut-league-2026-men-2','practice-dut-league-2026-women-1','practice-dut-league-2026-women-2']

await signInWithEmailAndPassword(auth, email, password)
// collect rosters and events for these matches
const rostersSnap = await getDocs(collection(db, 'matchRosters'))
const eventsSnap = await getDocs(collection(db, 'matchEvents'))
const rosterDocs = rostersSnap.docs.filter((d) => ids.includes(d.data().matchId))
const eventDocs = eventsSnap.docs.filter((d) => ids.includes(d.data().matchId))
console.log(`Practice matches: ${ids.length}`)
console.log(`Rosters to remove: ${rosterDocs.length}`)
console.log(`Events to remove: ${eventDocs.length}`)

if (!apply) {
  console.log('\nDry run. Re-run with --apply.')
  await signOut(auth)
  process.exit(0)
}

const batch = writeBatch(db)
for (const id of ids) batch.delete(doc(db, 'matches', id))
for (const d of rosterDocs) batch.delete(d.ref)
for (const d of eventDocs) batch.delete(d.ref)
await batch.commit()
console.log('Removed practice matches, rosters, events.')
await signOut(auth)
process.exit(0)
