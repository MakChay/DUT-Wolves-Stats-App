/**
 * Read-only diagnosis of a USSA match from the live database.
 * Prints the match shape, opponent player flags and reports presence.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, getFirestore, query, where } from 'firebase/firestore'

const env = loadSecureEnv()
const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)
await signInWithEmailAndPassword(
  auth,
  env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL,
  env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD,
)

const matchId = process.argv[2] ?? 'ussa-wits-2026-women-2026-12-01-1115-A'
const matchSnap = await getDoc(doc(db, 'matches', matchId))
if (!matchSnap.exists()) {
  console.log('match missing', matchId)
  process.exit(0)
}
const match = matchSnap.data()
console.log('match', JSON.stringify({
  id: matchId,
  home: match.homeTeamId,
  away: match.awayTeamId,
  tipoff: match.tipoff,
  status: match.status,
  publicVisible: match.publicVisible,
  finalsStatsEnabled: match.finalsStatsEnabled,
}, null, 2))

for (const teamId of [match.homeTeamId, match.awayTeamId]) {
  const teamSnap = await getDoc(doc(db, 'teams', teamId))
  const team = teamSnap.data()
  const players = await getDocs(query(collection(db, 'players'), where('teamId', '==', teamId)))
  console.log(`\nteam ${teamId}`, JSON.stringify({
    name: team?.name,
    publicVisible: team?.publicVisible,
    players: players.size,
  }))
  for (const p of players.docs) {
    const d = p.data()
    console.log('  player', p.id, JSON.stringify({
      name: `${d.firstName ?? ''} ${d.lastName ?? ''}`.trim(),
      jersey: d.jerseyNumber,
      finalsParticipant: d.finalsParticipant,
      publicVisible: d.publicVisible,
      isActive: d.isActive,
      availability: d.availability,
    }))
  }
  const reports = await getDocs(query(collection(db, 'reports'), where('teamId', '==', teamId)))
  console.log(`  reports: ${reports.size}`)
}

await signOut(auth)
process.exit(0)
