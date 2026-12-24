/**
 * Emojis the AI players show over their head, to tell human players something without words. They are part of
 * the player's state, so everyone in the game who can see the bot sees them.
 */
export type Emote = 'deer' | 'ball' | 'welcome' | 'angry';

/** What each one looks like. */
export const EMOTES: Record<Emote, string> = {
  /** Come hunt deer with us! */
  deer: '👋🦌',
  /** Come play keep-up with me! */
  ball: '👋🏐',
  /** Good to have you with us. */
  welcome: '👍',
  /** It is full here: go away. */
  angry: '😠',
};

/** What they say with it, where the emoji alone does not tell what it is about. */
export const EMOTE_TEXT: Partial<Record<Emote, string>> = { angry: 'Too crowded here!' };

/** An emoji stays up this long (seconds). */
export const EMOTE_SECONDS = 3;
