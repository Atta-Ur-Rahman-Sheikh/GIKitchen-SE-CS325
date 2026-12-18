import { useState } from 'react';
import { useStore } from '../state/store.jsx';
import Sprite from '../pixel/Sprite.jsx';

export function discussionLink(recipe, kind, id) {
  const tab = kind === 'reviews' || kind === 'replies' ? 'reviews' : 'qa';
  return `/recipe/${encodeURIComponent(recipe)}?activity=${id}&kind=${kind}&tab=${tab}`;
}

export default function PostLike({ post, kind }) {
  const { me, requireLogin, setPostLike, notify } = useStore();
  const [pending, setPending] = useState(null);
  const [float, setFloat] = useState(false);
  const noun = kind === 'reviews' ? 'review' : 'question';
  const liked = pending ?? post.liked;
  const count = post.likes + (liked === post.liked ? 0 : liked ? 1 : -1);
  const total = count === 1 ? '1 like' : count + ' likes';
  if (me?.id === post.user) {
    return count ? <span className="post-total"><Sprite name="heart" size={18} />{total}</span> : null;
  }

  async function toggle() {
    if (pending !== null || !requireLogin('like this ' + noun, discussionLink(post.recipe, kind, post.id))) return;
    setFloat(false);
    setPending(!post.liked);
    try {
      await setPostLike(kind, post.id, !post.liked);
      setFloat(!post.liked);
    }
    catch (err) { notify(err.message || 'Couldn’t save your like. Try again.', 'heart', 'error'); }
    finally { setPending(null); }
  }

  return <button type="button" className="post-like" aria-pressed={liked} aria-busy={pending !== null}
    aria-label={`Like this ${noun}, ${total}`} onClick={toggle}>
    <span className={float && liked ? 'heart-fx like-float' : 'heart-fx'}
      onAnimationEnd={(e) => { if (e.animationName === 'heart-flight') setFloat(false); }}>
      <Sprite name="heart" size={20} />
    </span>
    {liked ? 'Liked' : 'Like'}
    {count > 0 && <b>{count}</b>}
  </button>;
}
