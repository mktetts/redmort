import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import { createPost } from '../core/post';

export const scheduler = new Hono();

/**
 * Runs on the cron in devvit.json (`scheduler.tasks.post-new-hunt`): currently every hour ("0 * * * *")
 * for testing; switch the cron to once a day (e.g. "0 0 * * *") for the live game.
 */
scheduler.post('/post-new-hunt', async (c) => {
  try {
    const post = await createPost();
    console.log(`Scheduled hunt posted in r/${context.subredditName}: ${post.id}`);
    return c.json({ status: 'success', postId: post.id }, 200);
  } catch (error) {
    console.error('Scheduled post failed', error);
    return c.json({ status: 'error', message: 'Failed to create the scheduled post' }, 500);
  }
});
