/**
 * Create the men's NWU Potchefstroom team and point the three Section A Pool B
 * fixtures at it (they were seeded as NWU Vaal). Dry-run by default; pass
 * --apply to write. Read-only otherwise.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, getDoc, getFirestore, setDoc, updateDoc } from 'firebase/firestore'

const apply = process.argv.includes('--apply')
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

const OLD = 'ussa26-men-nwu-vaal'
const NEW = 'ussa26-men-nwu-potch'
const MATCH_IDS = [
  'ussa-wits-2026-men-2026-12-01-0935-A', // UP v NWU
  'ussa-wits-2026-men-2026-12-02-1600-A', // NWU v UCT
  'ussa-wits-2026-men-2026-12-03-0935-A', // SU v NWU
]

const existingTeam = await getDoc(doc(db, 'teams', NEW))
if (!existingTeam.exists()) {
  console.log(`create teams/${NEW}: North-West University Potchefstroom Men`)
  if (apply) {
    await setDoc(doc(db, 'teams', NEW), {
      name: 'North-West University Potchefstroom Men',
      shortName: 'NWU Potch',
      gender: 'men',
      primaryColor: '#313741',
      managerId: '',
      coachIds: [],
      publicVisible: true,
    })
  }
}

for (const id of MATCH_IDS) {
  const snap = await getDoc(doc(db, 'matches', id))
  if (!snap.exists()) { console.log(`skip ${id}: not found`); continue }
  const data = snap.data()
  const changes = {}
  if (data.homeTeamId === OLD) changes.homeTeamId = NEW
  if (data.awayTeamId === OLD) changes.awayTeamId = NEW
  if (Object.keys(changes).length === 0) { console.log(`skip ${id}: no ${OLD} side`); continue }
  console.log(`${id}: ${data.homeTeamId} v ${data.awayTeamId} ->`, changes)
  if (apply) await updateDoc(doc(db, 'matches', id), changes)
}

console.log(apply ? 'APPLIED' : 'DRY RUN (pass --apply to write)')
await signOut(auth)
process.exit(0)
