import { context, reddit, redis } from '@devvit/web/server';
import { ensurePrompt } from './comments';

const HUNT_COUNTER = 'redmort:hunt:count';

/** Create a RedMort game post. Each post gets the next hunt number, e.g. "RedMort — Hunt #12". */
export const createPost = async () => {
  const hunt = await redis.incrBy(HUNT_COUNTER, 1);
  const post = await reddit.submitCustomPost({
    title: `RedMort — Hunt #${hunt}: find the hidden Relic, if you dare`,
    textFallback: { text: 'RedMort is a dungeon-crawling hidden-object game. Open this post on new Reddit or the app to play.' },
  });
  // Post flair, so hunts are easy to spot and filter. Cosmetic: a subreddit without post flair still gets its post.
  if (context.subredditName) {
    try {
      await reddit.setPostFlair({
        subredditName: context.subredditName,
        postId: post.id,
        text: '☠ Daily Hunt',
        backgroundColor: '#5a0d0d',
        textColor: 'light',
      });
    } catch (e) {
      console.error('RedMort: could not set post flair', e);
    }
  }
  // The pinned thread where players share their runs.
  await ensurePrompt(post.id);
  return post;
};
