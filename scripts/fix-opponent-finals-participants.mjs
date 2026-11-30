/**
 * One-off: make opponent players readable to managers on both-teams fixtures.
 *
 * Managers may only read a non-DUT player when that player has
 * `finalsParticipant: true` (see firestore.rules). Bootstrap created the
 * number-only opponent squads before that flag existed, so the Live Match
 * Centre failed with "Missing or insufficient permissions" when it tried to
 * load the opposition squad.
 *
 * Dry run by default; pass --apply to write.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  writeBatch,
} from 'firebase/firestore'

const DUT_TEAM_IDS = new Set(['team-men', 'team-women'])
const apply = process.argv.includes('--apply')

const env = loadSecureEnv()
const email = env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL
const password = env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD
if (!email || !password) {
  console.error('Missing admin credentials in the secure env store.')
  process.exit(1)
}

const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
const db = getFirestore(app)

await signInWithEmailAndPassword(auth, email, password)

const matches = await getDocs(collection(db, 'matches'))
const teamIds = new Set()
const matchIds = []
for (const row of matches.docs) {
  const match = row.data()
  if (match.finalsStatsEnabled !== true) continue
  matchIds.push(row.id)
  for (const teamId of [match.homeTeamId, match.awayTeamId]) {
    if (teamId && !DUT_TEAM_IDS.has(teamId)) teamIds.add(teamId)
  }
}

console.log(`Finals-enabled matches: ${matchIds.length}`)
console.log(`Opponent teams to check: ${teamIds.size}`)
for (const matchId of matchIds) console.log('  match', matchId)

const updates = []
const allPlayers = (await getDocs(collection(db, 'players'))).docs
for (const teamId of teamIds) {
  const teamSnap = await getDoc(doc(db, 'teams', teamId))
  const teamName = teamSnap.data()?.name ?? teamId
  const members = allPlayers.filter((row) => row.data().teamId === teamId)
  const missing = members.filter((row) => row.data().finalsParticipant !== true)
  console.log(`  ${teamId} (${teamName}): ${members.length} players, ${missing.length} missing flag`)
  for (const row of missing) updates.push(row.ref)
}

console.log(`\nPlayers to update: ${updates.length}`)
if (!apply) {
  console.log('Dry run. Re-run with --apply to set finalsParticipant=true.')
} else {
  for (let offset = 0; offset < updates.length; offset += 400) {
    const batch = writeBatch(db)
    for (const ref of updates.slice(offset, offset + 400)) {
      batch.update(ref, { finalsParticipant: true })
    }
    await batch.commit()
  }
  console.log(`Updated ${updates.length} players.`)
}

await signOut(auth)
process.exit(0)
