// The signing key. It is made from SIGNER_SECRET and never leaves this process; only the address is public.
import { randomBytes } from 'node:crypto'
import { concat, keccak256, pad, toHex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { CHAIN_ID, TOURNAMENT } from './chain.mjs'

const SECRET = process.env.SIGNER_SECRET
if (!SECRET || SECRET.length < 16) {
  console.error('SIGNER_SECRET is missing or too short. On Render it is created for you by render.yaml.')
  process.exit(1)
}

export const account = privateKeyToAccount(keccak256(toHex(`blue-story-signer:${SECRET}`)))

const domain = () => ({ name: 'ArcTournament', version: '1', chainId: CHAIN_ID, verifyingContract: TOURNAMENT })

const scoreTypes = {
  Score: [
    { name: 'player', type: 'address' },
    { name: 'week', type: 'uint32' },
    { name: 'kind', type: 'uint8' },
    { name: 'id', type: 'uint8' },
    { name: 'points', type: 'uint16' },
    { name: 'day', type: 'uint32' },
    { name: 'nonce', type: 'uint256' },
    { name: 'expires', type: 'uint64' },
  ],
}
const resultTypes = {
  Result: [
    { name: 'week', type: 'uint32' },
    { name: 'winnersHash', type: 'bytes32' },
  ],
}

export const KINDS = { wave: 1, quest: 2, raid: 3, raidrank: 4, minigame: 5 }

const newNonce = () => BigInt(`0x${randomBytes(32).toString('hex')}`)

/** Signs one score. The nonce is random and single use; the contract refuses a nonce twice. */
export async function signScore({ player, week, kind, id, points, day }) {
  const expires = BigInt((day + 1) * 86400)
  const nonce = newNonce()
  const message = { player, week, kind, id, points, day, nonce, expires }
  const signature = await account.signTypedData({ domain: domain(), types: scoreTypes, primaryType: 'Score', message })
  return { score: { player, week, kind, id, points, day, nonce: nonce.toString(), expires: expires.toString() }, signature }
}

export async function signResult(week, winners) {
  // abi.encodePacked on an address[] pads every address to 32 bytes, so this matches the contract's hash
  const winnersHash = keccak256(concat(winners.map((a) => pad(a, { size: 32 }))))
  const signature = await account.signTypedData({ domain: domain(), types: resultTypes, primaryType: 'Result', message: { week, winnersHash } })
  return { week, winners, signature }
}
