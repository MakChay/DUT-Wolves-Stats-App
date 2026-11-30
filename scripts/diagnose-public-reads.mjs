/**
 * Diagnostic: run each public-site Firestore read signed out, report which fail.
 * Read-only. Prints collection names and error codes only.
 */
import { loadSecureEnv } from './lib/secure-env.mjs'
import { getApps, initializeApp } from 'firebase/app'
import { collection, getDocs, getFirestore, query, where } from 'firebase/firestore'
import { getAuth, signOut } from 'firebase/auth'

const env = loadSecureEnv()
const app = getApps().length > 0 ? getApps()[0] : initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dut-wolves',
  appId: env.VITE_FIREBASE_APP_ID,
})
const auth = getAuth(app)
await signOut(auth).catch(() => {})
const db = getFirestore(app)

const checks = {
  'teams publicVisible': () => getDocs(query(collection(db, 'teams'), where('publicVisible', '==', true))),
  'publicPlayers all': () => getDocs(collection(db, 'publicPlayers')),
  'matches publicVisible': () => getDocs(query(collection(db, 'matches'), where('publicVisible', '==', true))),
  'competitions all': () => getDocs(collection(db, 'competitions')),
  'media published': () => getDocs(query(collection(db, 'media'), where('status', '==', 'published'))),
  'matchSnapshots all': () => getDocs(collection(db, 'matchSnapshots')),
  'publicMatchEvents per match': async () => {
    const matches = await getDocs(query(collection(db, 'matches'), where('publicVisible', '==', true)))
    const ids = matches.docs.map((row) => row.id)
    const failed = []
    let size = 0
    for (const id of ids) {
      try {
        size += (await getDocs(query(collection(db, 'publicMatchEvents'), where('matchId', '==', id)))).size
      } catch (error) {
        failed.push(`${id} (${error.code ?? error.message})`)
      }
    }
    if (failed.length) throw new Error(`failed for ${failed.length} matches: ${failed.slice(0, 5).join(', ')}`)
    return { size }
  },
  'publicMatchEvents in-list': async () => {
    const matches = await getDocs(query(collection(db, 'matches'), where('publicVisible', '==', true)))
    const ids = matches.docs.map((row) => row.id).slice(0, 10)
    return getDocs(query(collection(db, 'publicMatchEvents'), where('matchId', 'in', ids)))
  },
}

for (const chunkSize of [10, 20, 25, 30]) {
  checks[`publicMatchEvents in chunks of ${chunkSize}`] = async () => {
    const matches = await getDocs(query(collection(db, 'matches'), where('publicVisible', '==', true)))
    const ids = matches.docs.map((row) => row.id)
    let size = 0
    for (let offset = 0; offset < ids.length; offset += chunkSize) {
      const chunk = ids.slice(offset, offset + chunkSize)
      const snap = await getDocs(query(collection(db, 'publicMatchEvents'), where('matchId', 'in', chunk)))
      size += snap.size
    }
    return { size }
  }
}

for (const [name, run] of Object.entries(checks)) {
  try {
    const snap = await run()
    console.log(`OK    ${name}: ${snap.size} docs`)
  } catch (error) {
    console.log(`FAIL  ${name}: ${error.code ?? error.message}`)
  }
}
process.exit(0)
