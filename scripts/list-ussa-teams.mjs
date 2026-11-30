/**
 * List live teams (id, name, gender, DUT flag). Read-only.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, getDocs, getFirestore } from 'firebase/firestore'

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
const snap = await getDocs(collection(db, 'teams'))
const rows = snap.docs.map((row) => ({ id: row.id, ...row.data() }))
  .filter((t) => /ussa26|nwu|potch|vaal/i.test(`${t.id} ${t.name ?? ''}`))
  .sort((a, b) => String(a.id).localeCompare(String(b.id)))
for (const t of rows) console.log(t.id, '|', t.name, '|', t.gender ?? '', '|', t.shortName ?? '')
await signOut(auth)
process.exit(0)
