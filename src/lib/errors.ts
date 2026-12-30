import { BaseError, ContractFunctionRevertedError } from 'viem'

const REVERTS: Record<string, string> = {
  SelfJoin: 'You cannot join your own match.',
  InvalidStatus: 'This match is no longer in that state. Refresh and try again.',
  NotPlayer: 'Only the two players in this match can do that.',
  NotCreator: 'Only the match creator can do that.',
  DeadlinePassed: 'The deadline for this step has passed.',
  TimeoutUnavailable: 'No timeout can be settled yet.',
  AlreadyCommitted: 'Your score is already locked in.',
  AlreadyRevealed: 'Your score is already revealed.',
  CommitmentMismatch: 'The stored score does not match what you locked in.',
  ImplausibleTime: 'That time is not plausible for the time elapsed in this match.',
  InvalidScore: 'That score is outside the allowed window.',
  MatchNotFound: 'That match does not exist.',
  NothingToWithdraw: 'Nothing to withdraw.',
  ZoneAlreadyClaimed: 'You already claimed this zone today. Try again after 00:00 UTC.',
  DailyCapReached: 'You reached the daily reward cap of 0.30 USDC.',
  PoolEmpty: 'The reward pool is empty right now. Add USDC to the pool and try again.',
  InvalidWaves: 'Survive at least one wave in this zone first.',
  InvalidZone: 'Unknown zone.',
  NotHighScore: 'That is not higher than your onchain best.',
  ZeroAmount: 'Enter an amount above zero.',
  AlreadyUnlocked: 'You already own this gun.',
  InvalidItem: 'That item is not in the shop.',
  InvalidQuantity: 'That quantity is not allowed.',
}

/** Returns a user-facing message, or null when the user simply cancelled in their wallet. */
export function parseTxError(error: unknown): string | null {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  if (message.includes('user rejected') || message.includes('user denied') || message.includes('rejected the request')) {
    return null
  }
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError)
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName
      if (name && REVERTS[name]) return REVERTS[name]
    }
  }
  if (message.includes('insufficient funds') || message.includes('exceeds balance') || message.includes('transfer amount exceeds')) {
    return 'Insufficient USDC. Use Get test USDC in the sidebar, then try again.'
  }
  if (message.includes('network') || message.includes('timeout')) {
    return 'Network issue. Check your connection and try again.'
  }
  if (message.includes('reverted')) return 'Transaction failed. Please try again.'
  return 'Something went wrong. Please try again.'
}
