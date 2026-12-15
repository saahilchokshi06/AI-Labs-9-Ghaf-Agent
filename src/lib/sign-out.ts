/**
 * Sign-out leaves the signed-in area first, then ends the session, so the signed-in pages'
 * guard never sends the user to /login on the way out. While it runs, the home page must not
 * send the (still signed-in) user back to their review.
 */
export const signOutState = { active: false };
