/**
 * Testing only: these Reddit users see the "Reset ALL game data" button and may call the wipe endpoint.
 * Remove the button (and this list) before submitting.
 */
export const ADMIN_USERS: readonly string[] = ['CreditDazzling2942'];

export const isAdmin = (username: string | null | undefined): boolean =>
  !!username && ADMIN_USERS.some((a) => a.toLowerCase() === username.toLowerCase());
