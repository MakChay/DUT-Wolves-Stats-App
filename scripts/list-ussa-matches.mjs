/**
 * List live USSA Wits 2026 matches with team ids and stats flags.
 * Read-only. Add --enable to set finalsStatsEnabled=true on DUT matches.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDocs, getFirestore, query, updateDoc, where } from 'firebase/firestore'

const env = loadSecureEnv()
const email = env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL
const password = env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD
if (!email || !password) { console.error('Missing creds'); process.exit(1) }

const DUT_IDS = ['team-men', 'team-women']
const isDut = (m) => DUT_IDS.includes(m.homeTeamId) || DUT_IDS.includes(m.awayTeamId)
const apply = process.argv.includes('--enable')
const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)
await signInWithEmailAndPassword(auth, email, password)

const snap = await getDocs(query(collection(db, 'matches'), where('competitionId', '==', 'comp-ussa-wits-2026-draft')))
const rows = snap.docs
  .map((row) => ({ id: row.id, ...row.data() }))
  .sort((a, b) => String(a.tipoff ?? '').localeCompare(String(b.tipoff ?? '')))

for (const m of rows) {
  const dut = isDut(m)
  console.log(
    [
      m.id,
      m.tipoff ?? '?',
      `${m.homeTeamId ?? '?'} v ${m.awayTeamId ?? '?'}`,
      `status=${m.status}`,
      `draft=${m.isDraft}`,
      `public=${m.publicVisible}`,
      `both=${m.finalsStatsEnabled ?? false}`,
      m.pool ? `pool=${m.pool}` : '',
      m.round ? `round=${m.round}` : '',
      dut ? 'DUT' : '',
    ].filter(Boolean).join(' | '),
  )
}

if (apply) {
  const targets = rows.filter((m) => isDut(m) && m.finalsStatsEnabled !== true)
  for (const m of targets) {
    await updateDoc(doc(db, 'matches', m.id), { finalsStatsEnabled: true })
    console.log('enabled both-teams:', m.id)
  }
  console.log(`enabled ${targets.length} match(es)`)
}

await signOut(auth)
process.exit(0)
