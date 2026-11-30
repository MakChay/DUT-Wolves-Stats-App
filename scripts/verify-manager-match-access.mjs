/**
 * End-to-end read check for the Live Match Centre, using a throwaway manager
 * account that is deleted again afterwards. Verifies the exact Firestore reads
 * the match page makes for a both-teams fixture.
 *
 * Usage: node scripts/verify-manager-match-access.mjs [matchId]
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { deleteApp, getApps, initializeApp } from 'firebase/app'
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
} from 'firebase/firestore'

const env = loadSecureEnv()
const apiKey = env.VITE_FIREBASE_API_KEY
const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN
const projectId = env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves'
const appId = env.VITE_FIREBASE_APP_ID
const matchId = process.argv[2] ?? 'ussa-wits-2026-women-2026-12-01-1115-A'

const adminEmail = env.SEED_ADMIN_EMAIL || env.FIREBASE_ADMIN_EMAIL
const adminPassword = env.SEED_ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD
if (!adminEmail || !adminPassword) {
  console.error('Missing admin credentials in the secure env store.')
  process.exit(1)
}

const stamp = Date.now()
const testEmail = `rules-check-${stamp}@example.invalid`
const testPassword = `Check-${stamp}-Aa1!`

async function signUpThrowaway() {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: testPassword, returnSecureToken: true }),
    },
  )
  const body = await response.json()
  if (!response.ok) throw new Error(`Could not create the check account: ${body?.error?.message ?? response.status}`)
  return body
}

async function deleteAuthAccount(idToken) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  )
  return response.ok
}

const adminApp = initializeApp(
  { apiKey, authDomain, projectId, appId },
  `admin-check-${stamp}`,
)
const managerApp = initializeApp(
  { apiKey, authDomain, projectId, appId },
  `manager-check-${stamp}`,
)
const adminAuth = getAuth(adminApp)
const adminDb = getFirestore(adminApp)
let throwaway = null

try {
  throwaway = await signUpThrowaway()
  await signInWithEmailAndPassword(adminAuth, adminEmail, adminPassword)

  const matchSnap = await getDoc(doc(adminDb, 'matches', matchId))
  if (!matchSnap.exists()) throw new Error(`Match ${matchId} does not exist.`)
  const match = matchSnap.data()
  const dutIds = [match.homeTeamId, match.awayTeamId].filter((id) =>
    ['team-men', 'team-women'].includes(id),
  )
  const teamIds = [match.homeTeamId, match.awayTeamId]

  // Profile the throwaway account as the women's manager.
  await setDoc(doc(adminDb, 'users', throwaway.localId), {
    email: testEmail,
    displayName: 'Access Check Manager',
    role: 'manager',
    teamIds: ['team-women'],
    mustChangePassword: false,
    createdAt: new Date().toISOString(),
  })
  await signOut(adminAuth)

  const managerAuth = getAuth(managerApp)
  const managerDb = getFirestore(managerApp)
  await signInWithEmailAndPassword(managerAuth, testEmail, testPassword)

  const results = []
  const check = async (label, operation) => {
    try {
      const value = await operation
      results.push({ label, ok: true, size: Array.isArray(value) ? value.length : 1 })
    } catch (error) {
      results.push({ label, ok: false, error: error?.code ?? String(error) })
    }
  }

  await check('match document', () => getDoc(doc(managerDb, 'matches', matchId)))
  for (const id of teamIds) {
    await check(`players ${id}`, () =>
      getDocs(query(collection(managerDb, 'players'), where('teamId', '==', id))),
    )
    await check(`roster ${id}`, () =>
      getDocs(
        query(
          collection(managerDb, 'matchRosters'),
          where('matchId', '==', matchId),
          where('teamId', '==', id),
        ),
      ),
    )
  }
  await check('match events', () =>
    getDocs(query(collection(managerDb, 'matchEvents'), where('matchId', '==', matchId))),
  )
  await check('teams list', () => getDocs(collection(managerDb, 'teams')))
  for (const id of dutIds) {
    await check(`reports ${id}`, () =>
      getDocs(query(collection(managerDb, 'reports'), where('teamId', '==', id))),
    )
  }

  console.log(`Match: ${matchId}`)
  console.log(`Sides: ${teamIds.join(' vs ')}`)
  for (const row of results) {
    console.log(`  ${row.ok ? 'OK  ' : 'FAIL'} ${row.label}${row.ok ? ` (${row.size})` : ` -> ${row.error}`}`)
  }
  const failures = results.filter((row) => !row.ok)
  console.log(failures.length === 0 ? '\nAll manager reads succeeded.' : `\n${failures.length} read(s) failed.`)
  process.exitCode = failures.length === 0 ? 0 : 1

  await signOut(managerAuth)
} finally {
  try {
    await signInWithEmailAndPassword(adminAuth, adminEmail, adminPassword)
    if (throwaway?.localId) await deleteDoc(doc(adminDb, 'users', throwaway.localId)).catch(() => null)
    await signOut(adminAuth)
  } catch {
    console.error('Cleanup of the check profile failed; no secrets were printed.')
  }
  if (throwaway?.idToken) {
    const deleted = await deleteAuthAccount(throwaway.idToken)
    console.log(deleted ? 'Check account removed.' : 'Check account could not be removed.')
  }
  await deleteApp(managerApp).catch(() => null)
  await deleteApp(adminApp).catch(() => null)
}
