export { eloWindow, findRandomOpponent, leaveQueue, pollMatch, purgeStaleQueue, type MatchResult } from './matchmaking';
export {
  cancelWaitingGame, chooseCategory, createFriendGame, forfeitGame, getCurrentQuestion, getGame, getInvite,
  joinFriendGame, listGames, processInactivity, submitAnswer, type AnswerOutcome, type InviteInfo,
} from './service';
export * from './types';
