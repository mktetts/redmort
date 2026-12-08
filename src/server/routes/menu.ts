import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, reddit } from '@devvit/web/server';
import { resetMyDay } from '../core/relic';
import { createPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const post = await createPost();
    return c.json<UiResponse>({ navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${post.id}` }, 200);
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create the RedMort post' }, 400);
  }
});

/** Moderator testing aid: replay today's daily and the drawing flow. */
menu.post('/reset-my-day', async (c) => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) return c.json<UiResponse>({ showToast: 'Log in to reset your day' }, 400);
    const summary = await resetMyDay(username);
    console.info(`[reset-my-day] ${summary}`);
    return c.json<UiResponse>({ showToast: summary }, 200);
  } catch (error) {
    console.error(`Error resetting day: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not reset your day' }, 400);
  }
});
