import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {
  Check,
  Download,
  Heart,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  MessageCircle,
  Plus,
  Send,
  Share2,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { isNetworkOrOfflineError } from '../firebase';
import {
  getAvatarColorClass,
  getUserProfileDisplayName,
  type UserProfile,
} from '../types/directory';
import type {
  PhotoComment,
  PhotoPost,
  VideoComment,
  VideoPost,
} from '../types/posts';
import {
  addPhotoCommentToFirestore,
  addVideoCommentToFirestore,
  deletePhotoCommentFromFirestore,
  deleteVideoCommentFromFirestore,
  subscribePhotoPostComments,
  subscribeVideoComments,
} from '../services/firestoreService';
import { toBengaliDigits } from '../utils/bengali';
import { compressChatImage } from '../utils/chatMedia';
import { parseYouTubeUrl } from '../utils/youtube';

type FeedTab = 'posts' | 'videos';

interface PhotoPostsViewProps {
  posts: PhotoPost[];
  videos: VideoPost[];
  activeUser: UserProfile;
  profiles: UserProfile[];
  onCreatePost: (params: {
    authorId: string;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    caption: string;
    imageDataUrl: string;
  }) => Promise<string>;
  onToggleLike: (postId: string, userId: string) => Promise<void>;
  onSharePost: (postId: string) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onCreateVideo: (params: {
    authorId: string;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    title: string;
    youtubeUrl: string;
  }) => Promise<string>;
  onToggleVideoLike: (videoId: string, userId: string) => Promise<void>;
  onShareVideo: (videoId: string) => Promise<void>;
  onDeleteVideo: (videoId: string) => Promise<void>;
  onError: (err: Error) => void;
  activeTab?: FeedTab;
  onChangeTab?: (tab: FeedTab) => void;
  photoUploadTrigger?: number;
  onFeedScroll?: (direction: 'up' | 'down') => void;
  onOverlayChange?: (isOpen: boolean) => void;
  isOfflineData?: boolean;
  dataError?: string | null;
  onRetryLoad?: () => void;
}

const YOUTUBE_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

function formatPostTimeBn(timestampMs: number): string {
  const diffMs = Math.max(0, Date.now() - timestampMs);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'এইমাত্র';
  if (mins < 60) return `${toBengaliDigits(mins)} মিনিট আগে`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${toBengaliDigits(hours)} ঘণ্টা আগে`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${toBengaliDigits(days)} দিন আগে`;

  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
    }).format(new Date(timestampMs));
  } catch {
    return '';
  }
}

interface PhotoCommentsSheetProps {
  post: PhotoPost;
  activeUser: UserProfile;
  profiles: UserProfile[];
  brokenPhotoIds: Record<string, boolean>;
  onMarkBrokenPhoto: (userId: string) => void;
  onToggleLike: (postId: string) => Promise<void>;
  isLiking: boolean;
  onClose: () => void;
  onError: (err: Error) => void;
}

function PhotoCommentsSheet({
  post,
  activeUser,
  profiles,
  brokenPhotoIds,
  onMarkBrokenPhoto,
  onToggleLike,
  isLiking,
  onClose,
  onError,
}: PhotoCommentsSheetProps) {
  const [comments, setComments] = useState<PhotoComment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const touchStartYRef = useRef<number | null>(null);
  const shouldScrollToBottomRef = useRef(false);
  const commentsCountRef = useRef(0);

  useEffect(() => {
    commentsCountRef.current = comments.length;
  }, [comments.length]);

  useEffect(() => {
    setIsLoading(true);
    setCommentsError(null);
    const unsub = subscribePhotoPostComments(
      post.id,
      (items) => {
        commentsCountRef.current = items.length;
        setComments(items);
        setIsLoading(false);
        setCommentsError(null);
        if (shouldScrollToBottomRef.current) {
          shouldScrollToBottomRef.current = false;
          requestAnimationFrame(() => {
            if (listRef.current) {
              listRef.current.scrollTop = listRef.current.scrollHeight;
            }
          });
        }
      },
      (err) => {
        setIsLoading(false);
        if (isNetworkOrOfflineError(err)) {
          if (commentsCountRef.current > 0) {
            setIsUsingCache(true);
            setCommentsError(null);
            return;
          }
          setCommentsError('ইন্টারনেট সংযোগ নেই। সংরক্ষিত মন্তব্য পাওয়া যায়নি।');
          return;
        }
        onError(err);
      },
      (meta) => {
        setIsUsingCache(meta.fromCache);
      }
    );
    return () => unsub();
  }, [post.id, onError, retryKey]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [onClose]);

  const handleSubmitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = commentText.trim();
    if (!clean || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);
    shouldScrollToBottomRef.current = true;
    try {
      await addPhotoCommentToFirestore({
        postId: post.id,
        authorId: activeUser.id,
        authorName: getUserProfileDisplayName(activeUser),
        authorRoll: activeUser.roll,
        authorClass: activeUser.className,
        text: clean,
      });
      setCommentText('');
    } catch (err) {
      shouldScrollToBottomRef.current = false;
      if (isNetworkOrOfflineError(err)) {
        setActionError('ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে মন্তব্য পাঠান।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setActionError(null);
    try {
      await deletePhotoCommentFromFirestore(post.id, commentId);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        setActionError('ইন্টারনেট সংযোগ নেই। মন্তব্যটি এখন মুছা যায়নি।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const handleSheetTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
  };

  const handleSheetTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null) return;
    const endY = event.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const deltaY = endY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (deltaY > 64) {
      onClose();
    }
  };

  const matchedPostAuthor = profiles.find((p) => p.id === post.authorId);
  const postAuthorName =
    matchedPostAuthor && matchedPostAuthor.name.trim()
      ? matchedPostAuthor.name.trim()
      : post.authorName;
  const postAuthorPhoto =
    matchedPostAuthor?.photoDataUrl?.trim() && !brokenPhotoIds[post.authorId]
      ? matchedPostAuthor.photoDataUrl.trim()
      : '';
  const isPostLiked = post.likedByUserIds.includes(activeUser.id);

  const activePhoto =
    activeUser.photoDataUrl.trim() && !brokenPhotoIds[activeUser.id]
      ? activeUser.photoDataUrl.trim()
      : '';
  const activeName = getUserProfileDisplayName(activeUser);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="পোস্টের ছবি ও মন্তব্য"
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col justify-between overflow-hidden animate-comment-backdrop"
    >
      {/* Upper Section: Post Photo displayed above the bottom sheet */}
      <div
        onClick={onClose}
        className="relative flex-1 min-h-0 flex items-center justify-center px-2 sm:px-6 pt-14 pb-3 overflow-hidden"
      >
        {/* Top Floating Header over Photo */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute top-0 inset-x-0 z-10 px-3 sm:px-5 pt-2.5 pb-5 bg-gradient-to-b from-black/80 via-black/45 to-transparent flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {postAuthorPhoto ? (
              <img
                src={postAuthorPhoto}
                alt={postAuthorName}
                onError={() => onMarkBrokenPhoto(post.authorId)}
                className="w-9 h-9 rounded-full object-cover ring-2 ring-white/25 shrink-0"
              />
            ) : (
              <span
                className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center ring-2 ring-white/25 shrink-0 ${
                  getAvatarColorClass(post.authorId)
                }`}
              >
                {postAuthorName.charAt(0)}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {postAuthorName}
              </p>
              <p className="text-[11px] text-white/75 truncate">
                {formatPostTimeBn(post.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {post.imageDataUrl && (
              <a
                href={post.imageDataUrl}
                download={`photo-post-${post.id}.jpg`}
                aria-label="ছবি ডাউনলোড করুন"
                title="ছবি ডাউনলোড করুন"
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-xs"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer backdrop-blur-xs"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {post.imageDataUrl ? (
          <img
            src={post.imageDataUrl}
            alt={post.caption || `${postAuthorName}-এর পোস্ট`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg select-none"
          />
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full bg-white/10 border border-white/15 rounded-2xl px-5 py-4 text-center"
          >
            <p className="text-sm sm:text-base text-white/95 leading-relaxed whitespace-pre-line break-words">
              {post.caption}
            </p>
          </div>
        )}
      </div>

      {/* Bottom Sheet Popup rising from bottom */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl mx-auto h-[58dvh] max-h-[60dvh] bg-white text-slate-900 rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.35)] flex flex-col overflow-hidden shrink-0 animate-comment-sheet"
      >
        {/* Drag handle & Sheet Header (swipe down to close) */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchEnd={handleSheetTouchEnd}
          className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-slate-100 shrink-0 select-none"
        >
          <div
            aria-hidden="true"
            className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto mb-2.5"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>মন্তব্য</span>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  ({toBengaliDigits(post.commentsCount)})
                </span>
              </h2>
              {post.caption && post.imageDataUrl && (
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {post.caption}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void onToggleLike(post.id)}
                disabled={isLiking}
                aria-pressed={isPostLiked}
                className={`min-h-[40px] px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isPostLiked
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                <Heart
                  className={`w-4 h-4 shrink-0 ${
                    isPostLiked ? 'fill-rose-600 text-rose-600' : ''
                  }`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {toBengaliDigits(post.likesCount)}
                </span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="মন্তব্য বন্ধ করুন"
                className="w-10 h-10 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Comments List */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 bg-slate-50/70 flex flex-col gap-3"
        >
          {isUsingCache && comments.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="self-center inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-[11px] font-medium text-amber-800"
            >
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>অফলাইন ডেটা দেখানো হচ্ছে</span>
            </div>
          )}
          {actionError && (
            <p
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center"
            >
              {actionError}
            </p>
          )}
          {isLoading ? (
            <p className="text-xs text-slate-500 text-center py-6">
              মন্তব্য লোড হচ্ছে...
            </p>
          ) : comments.length === 0 ? (
            commentsError ? (
              <div className="flex flex-col items-center justify-center gap-2.5 py-8 text-center">
                <p className="text-xs sm:text-sm text-slate-600">
                  {commentsError}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryKey((prev) => prev + 1)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  পুনরায় চেষ্টা করুন
                </button>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500 text-center py-10">
                এখনো কোনো মন্তব্য নেই। প্রথম মন্তব্যটি লিখুন।
              </p>
            )
          ) : (
            comments.map((comment) => {
              const matched = profiles.find((p) => p.id === comment.authorId);
              const authorName =
                matched && matched.name.trim()
                  ? matched.name.trim()
                  : comment.authorName;
              const authorPhoto =
                matched?.photoDataUrl?.trim() &&
                !brokenPhotoIds[comment.authorId]
                  ? matched.photoDataUrl.trim()
                  : '';
              const isOwn = comment.authorId === activeUser.id;

              return (
                <div key={comment.id} className="flex items-start gap-2.5">
                  {authorPhoto ? (
                    <img
                      src={authorPhoto}
                      alt={authorName}
                      onError={() => onMarkBrokenPhoto(comment.authorId)}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                    />
                  ) : (
                    <span
                      className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                        getAvatarColorClass(comment.authorId)
                      }`}
                    >
                      {authorName.charAt(0)}
                    </span>
                  )}

                  <div className="flex-1 min-w-0 bg-white border border-slate-200/80 rounded-2xl px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-1.5 text-xs min-w-0">
                        <span className="font-bold text-slate-900 truncate">
                          {authorName}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">
                          {formatPostTimeBn(comment.createdAt)}
                        </span>
                      </div>
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(comment.id)}
                          aria-label="মন্তব্য মুছুন"
                          className="text-slate-400 hover:text-red-600 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 mt-1 leading-relaxed break-words">
                      {comment.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Comment Composer */}
        <form
          onSubmit={handleSubmitComment}
          className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0"
        >
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={activeName}
              onError={() => onMarkBrokenPhoto(activeUser.id)}
              className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <span
              className={`w-9 h-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                getAvatarColorClass(activeUser.id)
              }`}
            >
              {activeName.charAt(0)}
            </span>
          )}

          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="মন্তব্য লিখুন..."
            maxLength={500}
            className="flex-1 min-w-0 min-h-[44px] px-4 py-2 rounded-full border border-slate-200 bg-slate-100/80 focus:bg-white text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />

          <button
            type="submit"
            disabled={!commentText.trim() || isSubmitting}
            aria-label="মন্তব্য পাঠান"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>পাঠান</span>
          </button>
        </form>
      </div>
    </div>
  );
}

interface VideoCommentsDrawerProps {
  video: VideoPost;
  activeUser: UserProfile;
  profiles: UserProfile[];
  brokenPhotoIds: Record<string, boolean>;
  onMarkBrokenPhoto: (userId: string) => void;
  onClose: () => void;
  onError: (err: Error) => void;
}

function VideoCommentsDrawer({
  video,
  activeUser,
  profiles,
  brokenPhotoIds,
  onMarkBrokenPhoto,
  onClose,
  onError,
}: VideoCommentsDrawerProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUsingCache, setIsUsingCache] = useState(false);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const commentsCountRef = useRef(0);

  useEffect(() => {
    commentsCountRef.current = comments.length;
  }, [comments.length]);

  useEffect(() => {
    setIsLoading(true);
    setCommentsError(null);
    const unsub = subscribeVideoComments(
      video.id,
      (items) => {
        commentsCountRef.current = items.length;
        setComments(items);
        setIsLoading(false);
        setCommentsError(null);
      },
      (err) => {
        setIsLoading(false);
        if (isNetworkOrOfflineError(err)) {
          if (commentsCountRef.current > 0) {
            setIsUsingCache(true);
            setCommentsError(null);
            return;
          }
          setCommentsError('ইন্টারনেট সংযোগ নেই। সংরক্ষিত মন্তব্য পাওয়া যায়নি।');
          return;
        }
        onError(err);
      },
      (meta) => {
        setIsUsingCache(meta.fromCache);
      }
    );
    return () => unsub();
  }, [video.id, onError, retryKey]);

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleSubmitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = commentText.trim();
    if (!clean || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      await addVideoCommentToFirestore({
        videoId: video.id,
        authorId: activeUser.id,
        authorName: getUserProfileDisplayName(activeUser),
        authorRoll: activeUser.roll,
        authorClass: activeUser.className,
        text: clean,
      });
      setCommentText('');
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        setActionError('ইন্টারনেট সংযোগ নেই। সংযোগ ফিরে এলে মন্তব্য পাঠান।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setActionError(null);
    try {
      await deleteVideoCommentFromFirestore(video.id, commentId);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        setActionError('ইন্টারনেট সংযোগ নেই। মন্তব্যটি এখন মুছা যায়নি।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const activePhoto =
    activeUser.photoDataUrl.trim() && !brokenPhotoIds[activeUser.id]
      ? activeUser.photoDataUrl.trim()
      : '';
  const activeName = getUserProfileDisplayName(activeUser);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ভিডিও মন্তব্য"
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white text-slate-900 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[82dvh] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <span>মন্তব্য</span>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                ({toBengaliDigits(video.commentsCount)})
              </span>
            </h2>
            {video.title && (
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {video.title}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="মন্তব্য বন্ধ করুন"
            className="w-10 h-10 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 flex flex-col gap-3 bg-slate-50/70">
          {isUsingCache && comments.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="self-center inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-[11px] font-medium text-amber-800"
            >
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>অফলাইন ডেটা দেখানো হচ্ছে</span>
            </div>
          )}
          {actionError && (
            <p
              role="alert"
              className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center"
            >
              {actionError}
            </p>
          )}
          {isLoading ? (
            <p className="text-xs text-slate-500 text-center py-6">
              মন্তব্য লোড হচ্ছে...
            </p>
          ) : comments.length === 0 ? (
            commentsError ? (
              <div className="flex flex-col items-center justify-center gap-2.5 py-8 text-center">
                <p className="text-xs sm:text-sm text-slate-600">
                  {commentsError}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryKey((prev) => prev + 1)}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  পুনরায় চেষ্টা করুন
                </button>
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-500 text-center py-8">
                এখনো কোনো মন্তব্য নেই। প্রথম মন্তব্যটি লিখুন।
              </p>
            )
          ) : (
            comments.map((comment) => {
              const matched = profiles.find((p) => p.id === comment.authorId);
              const authorName =
                matched && matched.name.trim()
                  ? matched.name.trim()
                  : comment.authorName;
              const authorPhoto =
                matched?.photoDataUrl?.trim() &&
                !brokenPhotoIds[comment.authorId]
                  ? matched.photoDataUrl.trim()
                  : '';
              const isOwn = comment.authorId === activeUser.id;

              return (
                <div key={comment.id} className="flex items-start gap-2.5">
                  {authorPhoto ? (
                    <img
                      src={authorPhoto}
                      alt={authorName}
                      onError={() => onMarkBrokenPhoto(comment.authorId)}
                      className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                    />
                  ) : (
                    <span
                      className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                        getAvatarColorClass(comment.authorId)
                      }`}
                    >
                      {authorName.charAt(0)}
                    </span>
                  )}

                  <div className="flex-1 min-w-0 bg-white border border-slate-200/80 rounded-2xl px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-1.5 text-xs min-w-0">
                        <span className="font-bold text-slate-900 truncate">
                          {authorName}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">
                          {formatPostTimeBn(comment.createdAt)}
                        </span>
                      </div>
                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(comment.id)}
                          aria-label="মন্তব্য মুছুন"
                          className="text-slate-400 hover:text-red-600 p-1 rounded-lg transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 mt-1 leading-relaxed break-words">
                      {comment.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleSubmitComment}
          className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0"
        >
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={activeName}
              onError={() => onMarkBrokenPhoto(activeUser.id)}
              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <span
              className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                getAvatarColorClass(activeUser.id)
              }`}
            >
              {activeName.charAt(0)}
            </span>
          )}

          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="মন্তব্য লিখুন..."
            maxLength={500}
            className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
          />

          <button
            type="submit"
            disabled={!commentText.trim() || isSubmitting}
            aria-label="মন্তব্য পাঠান"
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>পাঠান</span>
          </button>
        </form>
      </div>
    </div>
  );
}

export default function PhotoPostsView({
  posts,
  videos,
  activeUser,
  profiles,
  onCreatePost,
  onToggleLike,
  onSharePost,
  onDeletePost,
  onCreateVideo,
  onToggleVideoLike,
  onShareVideo,
  onDeleteVideo,
  onError,
  activeTab: controlledTab,
  onChangeTab,
  photoUploadTrigger = 0,
  onFeedScroll,
  onOverlayChange,
  isOfflineData = false,
  dataError = null,
  onRetryLoad,
}: PhotoPostsViewProps) {
  const [internalTab, setInternalTab] = useState<FeedTab>('posts');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: FeedTab) => {
    setInternalTab(tab);
    onChangeTab?.(tab);
  };

  // Unified composer state (text, photo & video all in one place)
  const [caption, setCaption] = useState('');
  const [selectedImageDataUrl, setSelectedImageDataUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [composerFeedback, setComposerFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [videoTitleInput, setVideoTitleInput] = useState('');
  const [isPublishingVideo, setIsPublishingVideo] = useState(false);
  const [videoFeedback, setVideoFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [uploadModalMode, setUploadModalMode] = useState<'post' | 'video'>(
    'post'
  );

  // Feed interaction states (keyed per rendered instance so infinite cycles stay independent)
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(
    null
  );
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [likingItemId, setLikingItemId] = useState<string | null>(null);
  const [shareToastByKey, setShareToastByKey] = useState<
    Record<string, string>
  >({});
  const [feedNotice, setFeedNotice] = useState<string | null>(null);
  const [brokenPhotoIds, setBrokenPhotoIds] = useState<Record<string, boolean>>(
    {}
  );

  // Seamless infinite loop cycle counts
  const [postLoopCycles, setPostLoopCycles] = useState<number>(() =>
    posts.length > 0 ? Math.max(2, Math.ceil(6 / posts.length)) : 1
  );
  const [videoLoopCycles, setVideoLoopCycles] = useState<number>(() =>
    videos.length > 0 ? Math.max(3, Math.ceil(8 / videos.length)) : 1
  );

  // Full-screen video player state
  const [activeVideoKey, setActiveVideoKey] = useState<string>('');
  const [activeVideoIndex, setActiveVideoIndex] = useState<number>(0);
  const [isVideoMuted, setIsVideoMuted] = useState<boolean>(true);
  const [loadedVideoKeys, setLoadedVideoKeys] = useState<
    Record<string, boolean>
  >({});
  const [playingVideoKeys, setPlayingVideoKeys] = useState<
    Record<string, boolean>
  >({});
  const [activeCommentVideoId, setActiveCommentVideoId] = useState<string | null>(
    null
  );
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const captionInputRef = useRef<HTMLTextAreaElement>(null);
  const videoUrlInputRef = useRef<HTMLInputElement>(null);
  const postSentinelRef = useRef<HTMLDivElement>(null);
  const videoSentinelRef = useRef<HTMLDivElement>(null);
  const videoScrollRef = useRef<HTMLDivElement>(null);
  const videoIframesRef = useRef<Map<string, HTMLIFrameElement>>(new Map());
  const activeVideoKeyRef = useRef<string>('');
  const activeVideoIndexRef = useRef<number>(0);
  const videoLoopCyclesRef = useRef<number>(videoLoopCycles);
  const wheelCooldownUntilRef = useRef<number>(0);
  const isVideoMutedRef = useRef<boolean>(true);
  const lastVideoScrollTopRef = useRef<number>(0);
  const lastUploadTriggerRef = useRef<number>(0);

  const activeName = getUserProfileDisplayName(activeUser);
  const activePhoto =
    activeUser.photoDataUrl.trim() && !brokenPhotoIds[activeUser.id]
      ? activeUser.photoDataUrl.trim()
      : '';

  const parsedVideoPreview = useMemo(
    () => parseYouTubeUrl(videoUrlInput),
    [videoUrlInput]
  );

  const activeCommentPost = useMemo(
    () =>
      activeCommentPostId
        ? posts.find((p) => p.id === activeCommentPostId) ?? null
        : null,
    [activeCommentPostId, posts]
  );

  const activeCommentVideo = useMemo(
    () =>
      activeCommentVideoId
        ? videos.find((v) => v.id === activeCommentVideoId) ?? null
        : null,
    [activeCommentVideoId, videos]
  );

  // Open unified upload modal when triggered from bottom navigation bar
  useEffect(() => {
    if (
      photoUploadTrigger <= 0 ||
      photoUploadTrigger === lastUploadTriggerRef.current
    ) {
      return;
    }
    lastUploadTriggerRef.current = photoUploadTrigger;
    setComposerFeedback(null);
    setVideoFeedback(null);
    setActiveCommentPostId(null);
    setActiveCommentVideoId(null);
    setConfirmDeleteKey(null);
    setUploadModalMode(activeTab === 'videos' ? 'video' : 'post');
    setIsUploadModalOpen(true);
    window.requestAnimationFrame(() => {
      if (activeTab === 'videos') {
        videoUrlInputRef.current?.focus();
      } else {
        captionInputRef.current?.focus();
      }
    });
  }, [photoUploadTrigger, activeTab]);

  // Keep bottom navigation hidden while comment sheets or upload modal are open
  useEffect(() => {
    const isOverlayOpen =
      Boolean(activeCommentPostId) ||
      Boolean(activeCommentVideoId) ||
      isUploadModalOpen;
    onOverlayChange?.(isOverlayOpen);
    return () => {
      onOverlayChange?.(false);
    };
  }, [
    activeCommentPostId,
    activeCommentVideoId,
    isUploadModalOpen,
    onOverlayChange,
  ]);

  // Lock page body scroll when full-screen video viewer is active
  useEffect(() => {
    if (activeTab !== 'videos') return;
    lastVideoScrollTopRef.current = 0;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeTab]);

  // Ensure enough initial cycles when data loads/changes
  useEffect(() => {
    if (posts.length === 0) return;
    const minCycles = Math.max(2, Math.ceil(6 / posts.length));
    setPostLoopCycles((prev) => (prev < minCycles ? minCycles : prev));
  }, [posts.length]);

  useEffect(() => {
    videoLoopCyclesRef.current = videoLoopCycles;
  }, [videoLoopCycles]);

  useEffect(() => {
    if (videos.length === 0) {
      activeVideoKeyRef.current = '';
      activeVideoIndexRef.current = 0;
      setActiveVideoKey('');
      setActiveVideoIndex(0);
      return;
    }
    const minCycles = Math.max(3, Math.ceil(8 / videos.length));
    setVideoLoopCycles((prev) => (prev < minCycles ? minCycles : prev));
    setActiveVideoKey((prev) => {
      const nextKey = prev || `${videos[0].id}-vc0`;
      activeVideoKeyRef.current = nextKey;
      return nextKey;
    });
  }, [videos]);

  // Append next loop cycle well before reaching the end of posts
  useEffect(() => {
    if (activeTab !== 'posts' || posts.length === 0) return;
    const target = postSentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPostLoopCycles((prev) => prev + 1);
        }
      },
      { rootMargin: '0px 0px 1400px 0px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeTab, posts.length, postLoopCycles]);

  // Track active full-screen video slide and append next loop cycles seamlessly
  useEffect(() => {
    if (activeTab !== 'videos' || videos.length === 0) return;
    const container = videoScrollRef.current;
    if (!container || typeof IntersectionObserver === 'undefined') return;

    const slideObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.55) {
            const el = entry.target as HTMLElement;
            const key = el.dataset.slideKey;
            const idx = Number(el.dataset.slideIndex ?? 0);
            if (key) {
              activeVideoKeyRef.current = key;
              activeVideoIndexRef.current = idx;
              setActiveVideoIndex(idx);
              setActiveVideoKey(key);
            }
          }
        }
      },
      { root: container, threshold: 0.6 }
    );

    const slides = container.querySelectorAll('[data-slide-key]');
    slides.forEach((slide) => slideObserver.observe(slide));

    const sentinel = videoSentinelRef.current;
    let sentinelObserver: IntersectionObserver | null = null;
    if (sentinel) {
      sentinelObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setVideoLoopCycles((prev) => prev + 1);
          }
        },
        { root: container, rootMargin: '0px 0px 1800px 0px' }
      );
      sentinelObserver.observe(sentinel);
    }

    return () => {
      slideObserver.disconnect();
      sentinelObserver?.disconnect();
    };
  }, [activeTab, videos.length, videoLoopCycles]);

  const scrollToVideoSlide = (targetIndex: number) => {
    const container = videoScrollRef.current;
    if (
      !container ||
      targetIndex < 0 ||
      targetIndex === activeVideoIndexRef.current
    ) {
      return;
    }

    const totalLoaded = videos.length * videoLoopCyclesRef.current;
    if (targetIndex >= totalLoaded - 3) {
      setVideoLoopCycles((prev) => prev + 1);
    }

    const isScrollingDown = targetIndex > activeVideoIndexRef.current;
    onFeedScroll?.(isScrollingDown ? 'down' : 'up');
    activeVideoIndexRef.current = targetIndex;
    const slide = container.querySelector<HTMLElement>(
      `[data-slide-index="${targetIndex}"]`
    );
    const targetTop = slide
      ? slide.offsetTop
      : targetIndex * container.clientHeight;
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  // Sensitive single-flick touch swipe & wheel scroll so even a small scroll snaps the full next/prev video
  useEffect(() => {
    if (
      activeTab !== 'videos' ||
      isUploadModalOpen ||
      Boolean(activeCommentVideoId) ||
      videos.length === 0
    ) {
      return;
    }

    const container = videoScrollRef.current;
    if (!container) return;

    let touchStartY = 0;
    let touchStartX = 0;
    let snappedInTouch = false;

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      touchStartY = event.touches[0].clientY;
      touchStartX = event.touches[0].clientX;
      snappedInTouch = false;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      const dy = touchStartY - event.touches[0].clientY;
      const dx = Math.abs(event.touches[0].clientX - touchStartX);

      if (Math.abs(dy) > 10 && Math.abs(dy) > dx) {
        event.preventDefault();
      }

      if (!snappedInTouch && Math.abs(dy) >= 22 && Math.abs(dy) > dx) {
        snappedInTouch = true;
        const nextIdx =
          dy > 0
            ? activeVideoIndexRef.current + 1
            : Math.max(0, activeVideoIndexRef.current - 1);
        scrollToVideoSlide(nextIdx);
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (snappedInTouch || event.changedTouches.length === 0) return;
      const dy = touchStartY - event.changedTouches[0].clientY;
      const dx = Math.abs(event.changedTouches[0].clientX - touchStartX);

      if (Math.abs(dy) >= 18 && Math.abs(dy) > dx) {
        snappedInTouch = true;
        const nextIdx =
          dy > 0
            ? activeVideoIndexRef.current + 1
            : Math.max(0, activeVideoIndexRef.current - 1);
        scrollToVideoSlide(nextIdx);
      }
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (Math.abs(event.deltaY) < 4) return;
      const now = Date.now();
      if (now < wheelCooldownUntilRef.current) return;
      wheelCooldownUntilRef.current = now + 480;

      const nextIdx =
        event.deltaY > 0
          ? activeVideoIndexRef.current + 1
          : Math.max(0, activeVideoIndexRef.current - 1);
      scrollToVideoSlide(nextIdx);
    };

    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: false });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('wheel', handleWheel);
    };
  }, [
    activeTab,
    isUploadModalOpen,
    activeCommentVideoId,
    videos.length,
  ]);

  // Keyboard Up/Down navigation for full-screen desktop video feed
  useEffect(() => {
    if (
      activeTab !== 'videos' ||
      isUploadModalOpen ||
      Boolean(activeCommentVideoId) ||
      videos.length === 0
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const nextIdx =
          event.key === 'ArrowDown'
            ? activeVideoIndexRef.current + 1
            : Math.max(0, activeVideoIndexRef.current - 1);
        event.preventDefault();
        scrollToVideoSlide(nextIdx);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTab,
    isUploadModalOpen,
    activeCommentVideoId,
    videos.length,
  ]);

  const sendVideoCommand = (
    iframe: HTMLIFrameElement | undefined | null,
    func: string,
    args: unknown[] = []
  ) => {
    if (!iframe?.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // Ignore cross-origin postMessage errors before iframe readiness
    }
  };

  // Pause & rewind any preloaded (non-active) iframes once buffered at 0:00
  useEffect(() => {
    if (activeTab !== 'videos') return;

    const handlePlayerMessage = (event: MessageEvent) => {
      if (
        event.origin !== 'https://www.youtube-nocookie.com' &&
        event.origin !== 'https://www.youtube.com'
      ) {
        return;
      }
      if (typeof event.data !== 'string') return;
      let payload: {
        event?: string;
        id?: string;
        info?: { playerState?: number };
      };
      try {
        payload = JSON.parse(event.data) as typeof payload;
      } catch {
        return;
      }

      const senderKey = payload.id;
      if (!senderKey) return;
      const iframe = videoIframesRef.current.get(senderKey);
      if (!iframe) return;

      const isPreloadSlide = senderKey !== activeVideoKeyRef.current;
      if (isPreloadSlide) {
        if (
          payload.event === 'onReady' ||
          (payload.event === 'infoDelivery' && payload.info?.playerState === 1)
        ) {
          sendVideoCommand(iframe, 'mute');
          sendVideoCommand(iframe, 'pauseVideo');
          sendVideoCommand(iframe, 'seekTo', [0, true]);
        }
      } else {
        if (payload.event === 'onReady') {
          sendVideoCommand(iframe, isVideoMutedRef.current ? 'mute' : 'unMute');
          sendVideoCommand(iframe, 'playVideo');
        }
        if (
          (payload.event === 'infoDelivery' &&
            payload.info?.playerState === 1) ||
          (payload.event === 'onStateChange' &&
            (payload.info as unknown) === 1)
        ) {
          setPlayingVideoKeys((prev) =>
            prev[senderKey] ? prev : { ...prev, [senderKey]: true }
          );
        }
      }
    };

    window.addEventListener('message', handlePlayerMessage);
    return () => window.removeEventListener('message', handlePlayerMessage);
  }, [activeTab]);

  // Sync playback when activeVideoKey changes: play active, pause/mute preloaded
  useEffect(() => {
    if (activeTab !== 'videos' || !activeVideoKey) return;

    setPlayingVideoKeys((prev) =>
      prev[activeVideoKey] ? { [activeVideoKey]: true } : {}
    );

    for (const [key, iframe] of videoIframesRef.current.entries()) {
      if (key === activeVideoKey) {
        sendVideoCommand(iframe, isVideoMutedRef.current ? 'mute' : 'unMute');
        sendVideoCommand(iframe, 'playVideo');
      } else {
        sendVideoCommand(iframe, 'mute');
        sendVideoCommand(iframe, 'pauseVideo');
      }
    }

    const fallbackTimer = window.setTimeout(() => {
      setPlayingVideoKeys((prev) =>
        prev[activeVideoKey] ? prev : { ...prev, [activeVideoKey]: true }
      );
    }, 750);

    return () => window.clearTimeout(fallbackTimer);
  }, [activeTab, activeVideoKey]);

  const markBrokenPhoto = (userId: string) => {
    setBrokenPhotoIds((prev) =>
      prev[userId] ? prev : { ...prev, [userId]: true }
    );
  };

  const handleImageFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setComposerFeedback({
        type: 'error',
        message: 'শুধুমাত্র ছবির ফাইল নির্বাচন করুন।',
      });
      return;
    }

    setIsProcessingImage(true);
    setComposerFeedback(null);

    try {
      const dataUrl = await compressChatImage(file, 800);
      setSelectedImageDataUrl(dataUrl);
      setUploadModalMode('post');
      setIsUploadModalOpen(true);
    } catch (err) {
      setComposerFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি প্রক্রিয়াকরণ করা যায়নি।',
      });
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleImageFile(event.target.files?.[0]);
  };

  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleImageFile(event.dataTransfer.files?.[0]);
  };

  const handleOpenUploadModal = (mode: 'post' | 'video') => {
    setComposerFeedback(null);
    setVideoFeedback(null);
    setUploadModalMode(mode);
    setIsUploadModalOpen(true);
    window.requestAnimationFrame(() => {
      if (mode === 'video') {
        videoUrlInputRef.current?.focus();
      } else {
        captionInputRef.current?.focus();
      }
    });
  };

  const handleToggleVideoMute = () => {
    setIsVideoMuted((prev) => {
      const nextMuted = !prev;
      isVideoMutedRef.current = nextMuted;
      const activeIframe = videoIframesRef.current.get(
        activeVideoKeyRef.current
      );
      sendVideoCommand(activeIframe, nextMuted ? 'mute' : 'unMute');
      return nextMuted;
    });
  };

  const handleSubmitPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      (!selectedImageDataUrl && !caption.trim()) ||
      isPublishing ||
      isProcessingImage
    ) {
      return;
    }

    setIsPublishing(true);
    setComposerFeedback(null);

    try {
      await onCreatePost({
        authorId: activeUser.id,
        authorName: activeName,
        authorRoll: activeUser.roll,
        authorClass: activeUser.className,
        caption,
        imageDataUrl: selectedImageDataUrl,
      });
      setCaption('');
      setSelectedImageDataUrl('');
      setIsUploadModalOpen(false);
      setComposerFeedback(null);
      setActiveTab('posts');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setComposerFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'পোস্ট করা যায়নি।',
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSubmitVideo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPublishingVideo) return;

    const parsed = parseYouTubeUrl(videoUrlInput);
    if (!parsed) {
      setVideoFeedback({
        type: 'error',
        message: 'সঠিক YouTube ভিডিও লিংক দিন (যেমন: youtube.com বা youtu.be)।',
      });
      return;
    }

    setIsPublishingVideo(true);
    setVideoFeedback(null);

    try {
      await onCreateVideo({
        authorId: activeUser.id,
        authorName: activeName,
        authorRoll: activeUser.roll,
        authorClass: activeUser.className,
        title: videoTitleInput,
        youtubeUrl: parsed.canonicalUrl,
      });
      setVideoUrlInput('');
      setVideoTitleInput('');
      setIsUploadModalOpen(false);
      setVideoFeedback(null);
      setActiveTab('videos');
      window.requestAnimationFrame(() => {
        videoScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      });
    } catch (err) {
      setVideoFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ভিডিও আপলোড করা যায়নি।',
      });
    } finally {
      setIsPublishingVideo(false);
    }
  };

  const showFeedNotice = (message: string) => {
    setFeedNotice(message);
    window.setTimeout(() => {
      setFeedNotice((curr) => (curr === message ? null : curr));
    }, 3200);
  };

  const handleToggleLike = async (postId: string) => {
    const key = `post-${postId}`;
    if (likingItemId === key) return;
    setLikingItemId(key);
    try {
      await onToggleLike(postId, activeUser.id);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        showFeedNotice('ইন্টারনেট সংযোগ নেই। সংযোগ এলে আবার চেষ্টা করুন।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setLikingItemId((curr) => (curr === key ? null : curr));
    }
  };

  const handleToggleVideoLike = async (videoId: string) => {
    const key = `vid-${videoId}`;
    if (likingItemId === key) return;
    setLikingItemId(key);
    try {
      await onToggleVideoLike(videoId, activeUser.id);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        showFeedNotice('ইন্টারনেট সংযোগ নেই। সংযোগ এলে আবার চেষ্টা করুন।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    } finally {
      setLikingItemId((curr) => (curr === key ? null : curr));
    }
  };

  const handleOpenPostComments = (postId: string) => {
    setActiveCommentPostId(postId);
  };

  const shareContent = async (params: {
    instanceKey: string;
    title: string;
    text: string;
    url: string;
    onShared: () => Promise<void>;
  }) => {
    let sharedSuccessfully = false;
    let feedbackMsg = 'শেয়ার লিংক কপি হয়েছে';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: params.title,
          text: params.text,
          url: params.url,
        });
        sharedSuccessfully = true;
        feedbackMsg = 'শেয়ার করা হয়েছে';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    if (!sharedSuccessfully) {
      const textToCopy = `${params.text}\n${params.url}`;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(textToCopy);
          sharedSuccessfully = true;
        }
      } catch {
        // Fallback below
      }

      if (!sharedSuccessfully) {
        try {
          const textarea = document.createElement('textarea');
          textarea.value = textToCopy;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand('copy');
          document.body.removeChild(textarea);
          sharedSuccessfully = true;
        } catch {
          feedbackMsg = 'শেয়ার করা হয়েছে';
          sharedSuccessfully = true;
        }
      }
    }

    if (sharedSuccessfully) {
      setShareToastByKey((prev) => ({
        ...prev,
        [params.instanceKey]: feedbackMsg,
      }));
      window.setTimeout(() => {
        setShareToastByKey((prev) => {
          const next = { ...prev };
          delete next[params.instanceKey];
          return next;
        });
      }, 2600);

      try {
        await params.onShared();
      } catch (err) {
        if (!isNetworkOrOfflineError(err)) {
          onError(err instanceof Error ? err : new Error(String(err)));
        }
      }
    }
  };

  const handleSharePost = async (
    post: PhotoPost,
    authorName: string,
    instanceKey: string
  ) => {
    await shareContent({
      instanceKey,
      title: `${authorName} — কুড়িঘর শিশু একাডেমী`,
      text: post.caption
        ? `${authorName}: "${post.caption}"`
        : `${authorName} একটি ছবি শেয়ার করেছেন।`,
      url: window.location.href,
      onShared: () => onSharePost(post.id),
    });
  };

  const handleShareVideo = async (
    video: VideoPost,
    authorName: string,
    instanceKey: string
  ) => {
    await shareContent({
      instanceKey,
      title: video.title
        ? `${video.title} — ${authorName}`
        : `${authorName} — কুড়িঘর শিশু একাডেমী`,
      text: video.title
        ? `${authorName}: "${video.title}"`
        : `${authorName} একটি ভিডিও শেয়ার করেছেন।`,
      url: window.location.href,
      onShared: () => onShareVideo(video.id),
    });
  };

  const handleConfirmDeletePost = async (postId: string) => {
    try {
      await onDeletePost(postId);
      setConfirmDeleteKey(null);
      setActiveCommentPostId((curr) => (curr === postId ? null : curr));
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        showFeedNotice('ইন্টারনেট সংযোগ নেই। পোস্টটি এখন মুছা যায়নি।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  const handleConfirmDeleteVideo = async (videoId: string) => {
    try {
      await onDeleteVideo(videoId);
      setConfirmDeleteKey(null);
      setActiveCommentVideoId((curr) => (curr === videoId ? null : curr));
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        showFeedNotice('ইন্টারনেট সংযোগ নেই। ভিডিওটি এখন মুছা যায়নি।');
      } else {
        onError(err instanceof Error ? err : new Error(String(err)));
      }
    }
  };

  return (
    <section
      aria-label="পোস্ট ও ভিডিও"
      className="flex-1 w-full max-w-2xl mx-auto px-3 sm:px-6 pt-5 sm:pt-7 pb-24 flex flex-col gap-4"
    >

      {/* Hidden File Input for Photo Posts */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="ছবি আপলোড করুন"
      />

      {activeTab === 'posts' ? (
        <>
          {/* Compact Single-Row Entry Bar opening the unified Upload Modal */}
          <div className="bg-white border border-slate-200/95 rounded-2xl px-3.5 sm:px-4 py-3 flex items-center gap-2.5 sm:gap-3 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.1)]">
            {activePhoto ? (
              <img
                src={activePhoto}
                alt={activeName}
                onError={() => markBrokenPhoto(activeUser.id)}
                className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
              />
            ) : (
              <span
                className={`w-10 h-10 rounded-full text-sm font-bold flex items-center justify-center shrink-0 ${
                  getAvatarColorClass(activeUser.id)
                }`}
              >
                {activeName.charAt(0)}
              </span>
            )}

            <button
              type="button"
              onClick={() => handleOpenUploadModal('post')}
              className="flex-1 min-w-0 min-h-[42px] px-4 py-2 rounded-full border border-slate-300 bg-white hover:bg-slate-50 text-left text-sm sm:text-base text-slate-600 truncate transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20"
            >
              {caption.trim() ? caption.trim() : 'আপনার মনে কী আছে?'}
            </button>

            <button
              type="button"
              onClick={() => handleOpenUploadModal('post')}
              aria-label="ছবি বা ভিডিও পোস্ট করুন"
              title="ছবি বা ভিডিও পোস্ট করুন"
              className="w-10 h-10 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>

          {isOfflineData && posts.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="self-center inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200/80 px-3 py-1 text-[11px] font-medium text-amber-800"
            >
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>অফলাইন ডেটা দেখানো হচ্ছে</span>
            </div>
          )}

          {feedNotice && (
            <div
              role="status"
              aria-live="polite"
              className="self-center rounded-xl bg-slate-900 text-white px-3.5 py-2 text-xs font-medium shadow-sm"
            >
              {feedNotice}
            </div>
          )}

          {/* Seamless Infinitely Looping Photo Posts Feed */}
          {posts.length === 0 ? (
            dataError ? (
              <div className="bg-white border border-slate-200/95 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center gap-3 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.1)]">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center">
                  <WifiOff className="w-7 h-7" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1 max-w-xs">
                  <p className="text-base font-semibold text-slate-900">
                    পোস্ট লোড করা যায়নি
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    {dataError}
                  </p>
                </div>
                {onRetryLoad && (
                  <button
                    type="button"
                    onClick={onRetryLoad}
                    className="mt-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    পুনরায় চেষ্টা করুন
                  </button>
                )}
              </div>
            ) : (
              <div className="bg-white border border-slate-200/95 rounded-2xl py-14 px-6 flex flex-col items-center justify-center text-center gap-3 shadow-[0_8px_22px_-8px_rgba(15,23,42,0.1)]">
                <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <ImagePlus className="w-7 h-7" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1 max-w-xs">
                  <p className="text-base font-semibold text-slate-900">
                    এখনো কোনো পোস্ট করা হয়নি
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                    ওপরের লাইনে লিখে অথবা ছবির আইকনে চাপ দিয়ে প্রথম পোস্টটি করুন।
                  </p>
                </div>
              </div>
            )
          ) : (
            <div className="flex flex-col gap-5">
              {Array.from({ length: postLoopCycles }, (_, cycleIdx) =>
                posts.map((post) => {
                  const instanceKey = `${post.id}-c${cycleIdx}`;
                  const matchedAuthor = profiles.find(
                    (p) => p.id === post.authorId
                  );
                  const authorName =
                    matchedAuthor && matchedAuthor.name.trim()
                      ? matchedAuthor.name.trim()
                      : post.authorName;
                  const authorRoll =
                    matchedAuthor?.roll?.trim() || post.authorRoll;
                  const authorClass =
                    matchedAuthor?.className || post.authorClass;
                  const authorPhoto =
                    matchedAuthor?.photoDataUrl?.trim() &&
                    !brokenPhotoIds[post.authorId]
                      ? matchedAuthor.photoDataUrl.trim()
                      : '';

                  const isLiked =
                    Boolean(activeUser.id) &&
                    post.likedByUserIds.includes(activeUser.id);
                  const isCommentsOpen = activeCommentPostId === post.id;
                  const isOwnPost =
                    Boolean(activeUser.id) && post.authorId === activeUser.id;
                  const shareToast = shareToastByKey[instanceKey];

                  const metaParts = [
                    authorRoll ? `রোল ${authorRoll}` : '',
                    authorClass || '',
                    formatPostTimeBn(post.createdAt),
                  ].filter(Boolean);

                  return (
                    <article
                      key={instanceKey}
                      className="bg-white border border-slate-200/95 rounded-2xl overflow-hidden shadow-[0_10px_28px_-8px_rgba(15,23,42,0.12),0_4px_10px_-2px_rgba(15,23,42,0.05)]"
                    >
                      {/* Post Author Header */}
                      <div className="px-4 sm:px-5 pt-4 pb-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {authorPhoto ? (
                            <img
                              src={authorPhoto}
                              alt={authorName}
                              onError={() => markBrokenPhoto(post.authorId)}
                              className="w-11 h-11 rounded-full object-cover ring-2 ring-slate-200 shrink-0"
                            />
                          ) : (
                            <span
                              className={`w-11 h-11 rounded-full text-sm font-bold flex items-center justify-center ring-2 ring-slate-200 shrink-0 ${
                                getAvatarColorClass(post.authorId)
                              }`}
                            >
                              {authorName.charAt(0)}
                            </span>
                          )}

                          <div className="min-w-0">
                            <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                              {authorName}
                              {isOwnPost && (
                                <span className="text-indigo-700 font-semibold">
                                  {' '}
                                  (আপনি)
                                </span>
                              )}
                            </p>
                            {metaParts.length > 0 && (
                              <p className="text-xs text-slate-500 tabular-nums truncate">
                                {metaParts.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Download Image + Delete Post (if author) */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          {post.imageDataUrl && (
                            <a
                              href={post.imageDataUrl}
                              download={`photo-post-${post.id}.jpg`}
                              aria-label="ছবি ডাউনলোড করুন"
                              title="ছবি ডাউনলোড করুন"
                              className="w-9 h-9 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
                            >
                              <Download
                                className="w-4 h-4"
                                aria-hidden="true"
                              />
                            </a>
                          )}

                          {isOwnPost &&
                            (confirmDeleteKey === instanceKey ? (
                              <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-xl px-2 py-1">
                                <span className="text-[11px] font-semibold text-red-800">
                                  মুছবেন?
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleConfirmDeletePost(post.id)
                                  }
                                  className="px-2 py-0.5 rounded-lg bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  হ্যাঁ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2 py-0.5 rounded-lg bg-white text-slate-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  না
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(instanceKey)}
                                aria-label="পোস্ট মুছুন"
                                className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2
                                  className="w-4 h-4"
                                  aria-hidden="true"
                                />
                              </button>
                            ))}
                        </div>
                      </div>

                      {/* Caption */}
                      {post.caption && (
                        <p className="px-4 sm:px-5 pb-3 text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-line break-words">
                          {post.caption}
                        </p>
                      )}

                      {/* Uploaded Image */}
                      {post.imageDataUrl && (
                        <div className="w-full bg-slate-100/80 border-y border-slate-100">
                          <img
                            src={post.imageDataUrl}
                            alt={post.caption || `${authorName}-এর পোস্ট`}
                            loading="lazy"
                            className="w-full max-h-[520px] object-contain mx-auto block"
                          />
                        </div>
                      )}

                      {/* Unboxed Counts Row */}
                      {(post.likesCount > 0 ||
                        post.commentsCount > 0 ||
                        post.sharesCount > 0 ||
                        shareToast) && (
                        <div className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums border-b border-slate-100">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>{toBengaliDigits(post.likesCount)} লাইক</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => handleOpenPostComments(post.id)}
                              className="hover:text-slate-800 hover:underline transition-colors cursor-pointer"
                            >
                              {toBengaliDigits(post.commentsCount)} কমেন্ট
                            </button>
                            <span aria-hidden="true">·</span>
                            <span>
                              {toBengaliDigits(post.sharesCount)} শেয়ার
                            </span>
                          </div>

                          {shareToast && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{shareToast}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Like · Comment · Share Actions */}
                      <div className="grid grid-cols-3 divide-x divide-slate-100">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(post.id)}
                          aria-pressed={isLiked}
                          className={`min-h-[46px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isLiked
                              ? 'text-rose-600 bg-rose-50/50 hover:bg-rose-50'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 shrink-0 ${
                              isLiked ? 'fill-rose-600 text-rose-600' : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>লাইক</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenPostComments(post.id)}
                          aria-expanded={isCommentsOpen}
                          aria-haspopup="dialog"
                          className={`min-h-[46px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            isCommentsOpen
                              ? 'text-indigo-700 bg-indigo-50/50 hover:bg-indigo-50'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <MessageCircle
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>কমেন্ট</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void handleSharePost(post, authorName, instanceKey)
                          }
                          className="min-h-[46px] px-3 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Share2
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>শেয়ার</span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}

              {/* Invisible early-trigger sentinel so posts loop before hitting bottom */}
              <div
                ref={postSentinelRef}
                aria-hidden="true"
                className="h-1 w-full pointer-events-none"
              />
            </div>
          )}

          {/* Facebook-style Bottom Sheet Comment Popup with Photo Above */}
          {activeCommentPost && (
            <PhotoCommentsSheet
              post={activeCommentPost}
              activeUser={activeUser}
              profiles={profiles}
              brokenPhotoIds={brokenPhotoIds}
              onMarkBrokenPhoto={markBrokenPhoto}
              onToggleLike={handleToggleLike}
              isLiking={likingItemId === `post-${activeCommentPost.id}`}
              onClose={() => setActiveCommentPostId(null)}
              onError={onError}
            />
          )}
        </>
      ) : (
        /* Full-Screen Scroll-Snap YouTube Video Feed */
        <div className="fixed inset-0 z-50 bg-black text-white flex flex-col overflow-hidden">
          {isOfflineData && videos.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-[55] inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 border border-white/15 px-3 py-1 text-[11px] font-medium text-amber-200 backdrop-blur-xs"
            >
              <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>অফলাইন ডেটা দেখানো হচ্ছে</span>
            </div>
          )}
          {videos.length === 0 ? (
            dataError ? (
              <div className="flex-1 w-full h-[100dvh] flex flex-col items-center justify-center px-6 text-center gap-4 bg-slate-950">
                <div className="w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-300 flex items-center justify-center">
                  <WifiOff className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1.5 max-w-xs">
                  <p className="text-lg font-semibold text-white">
                    ভিডিও লোড করা যায়নি
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    {dataError}
                  </p>
                </div>
                {onRetryLoad && (
                  <button
                    type="button"
                    onClick={onRetryLoad}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    পুনরায় চেষ্টা করুন
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 w-full h-[100dvh] flex flex-col items-center justify-center px-6 text-center gap-4 bg-slate-950">
                <div className="w-16 h-16 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                  <Video className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1.5 max-w-xs">
                  <p className="text-lg font-semibold text-white">
                    এখনো কোনো ভিডিও আপলোড করা হয়নি
                  </p>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                    নিচের আপলোড বাটনে চাপ দিয়ে ভিডিওর লিংক দিন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenUploadModal('video')}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>নতুন ভিডিও যোগ করুন</span>
                </button>
              </div>
            )
          ) : (
            <div
              ref={videoScrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const delta = el.scrollTop - lastVideoScrollTopRef.current;
                if (Math.abs(delta) >= 12) {
                  onFeedScroll?.(delta > 0 ? 'down' : 'up');
                  lastVideoScrollTopRef.current = el.scrollTop;
                }
                if (
                  el.scrollTop + el.clientHeight >=
                  el.scrollHeight - el.clientHeight * 2.5
                ) {
                  setVideoLoopCycles((prev) => prev + 1);
                }
              }}
              className="flex-1 w-full h-full overflow-y-auto snap-y snap-mandatory overscroll-y-contain touch-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
            >
              {Array.from({ length: videoLoopCycles }, (_, cycleIdx) =>
                videos.map((video, videoIdx) => {
                  if (!YOUTUBE_ID_PATTERN.test(video.youtubeVideoId)) {
                    return null;
                  }
                  const flatIndex = cycleIdx * videos.length + videoIdx;
                  const instanceKey = `${video.id}-vc${cycleIdx}`;
                  const isActiveSlide =
                    activeVideoKey === instanceKey ||
                    (!activeVideoKey && flatIndex === 0);
                  const shouldMountIframe =
                    flatIndex >= activeVideoIndex &&
                    flatIndex <= activeVideoIndex + 2;

                  const matchedAuthor = profiles.find(
                    (p) => p.id === video.authorId
                  );
                  const authorName =
                    matchedAuthor && matchedAuthor.name.trim()
                      ? matchedAuthor.name.trim()
                      : video.authorName;
                  const authorRoll =
                    matchedAuthor?.roll?.trim() || video.authorRoll;
                  const authorClass =
                    matchedAuthor?.className || video.authorClass;
                  const authorPhoto =
                    matchedAuthor?.photoDataUrl?.trim() &&
                    !brokenPhotoIds[video.authorId]
                      ? matchedAuthor.photoDataUrl.trim()
                      : '';

                  const isLiked = video.likedByUserIds.includes(activeUser.id);
                  const isOwnVideo = video.authorId === activeUser.id;
                  const shareToast = shareToastByKey[instanceKey];
                  const thumbnailUrl = `https://i.ytimg.com/vi/${video.youtubeVideoId}/hqdefault.jpg`;
                  const embedSrc = `https://www.youtube-nocookie.com/embed/${video.youtubeVideoId}?autoplay=1&mute=1&controls=0&modestbranding=1&iv_load_policy=3&fs=0&disablekb=1&playsinline=1&loop=1&playlist=${video.youtubeVideoId}&rel=0&enablejsapi=1`;

                  const metaParts = [
                    authorRoll ? `রোল ${authorRoll}` : '',
                    authorClass || '',
                    formatPostTimeBn(video.createdAt),
                  ].filter(Boolean);

                  return (
                    <article
                      key={instanceKey}
                      data-slide-key={instanceKey}
                      data-slide-index={flatIndex}
                      className="relative w-full h-[100dvh] shrink-0 snap-start snap-always bg-black flex items-center justify-center overflow-hidden select-none"
                    >
                      {/* Ambient Blurred Backdrop for Full-Screen Depth */}
                      <img
                        src={thumbnailUrl}
                        alt=""
                        aria-hidden="true"
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-30 blur-2xl scale-110 pointer-events-none"
                      />

                      {/* Full-Screen Edge-to-Edge Video Stage (Active + Next 2 Preloaded) */}
                      <div className="relative z-10 w-full h-full flex items-center justify-center overflow-hidden">
                        {shouldMountIframe ? (
                          <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
                            <iframe
                              ref={(el) => {
                                if (el) {
                                  videoIframesRef.current.set(instanceKey, el);
                                } else {
                                  videoIframesRef.current.delete(instanceKey);
                                }
                              }}
                              src={embedSrc}
                              title={video.title || `${authorName}-এর ভিডিও`}
                              onLoad={(e) => {
                                setLoadedVideoKeys((prev) =>
                                  prev[instanceKey]
                                    ? prev
                                    : { ...prev, [instanceKey]: true }
                                );
                                try {
                                  e.currentTarget.contentWindow?.postMessage(
                                    JSON.stringify({
                                      event: 'listening',
                                      id: instanceKey,
                                    }),
                                    '*'
                                  );
                                } catch {
                                  // Ignore cross-origin postMessage setup errors
                                }
                                if (!isActiveSlide) {
                                  sendVideoCommand(e.currentTarget, 'mute');
                                  sendVideoCommand(
                                    e.currentTarget,
                                    'pauseVideo'
                                  );
                                }
                              }}
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              referrerPolicy="strict-origin-when-cross-origin"
                              className={`shrink-0 border-0 block pointer-events-none ${
                                video.isShort
                                  ? 'w-[max(100vw,calc(100dvh*9/16))] h-[calc(max(100dvh,calc(100vw*16/9))+124px)] sm:w-[calc(100dvh*9/16)] sm:h-[calc(100dvh+124px)]'
                                  : 'w-[max(100vw,calc(100dvh*16/9))] h-[calc(max(100dvh,calc(100vw*9/16))+124px)]'
                              }`}
                            />

                            {/* Clean Thumbnail Poster While Loading, Preloaded Below, or Starting Playback */}
                            {(!isActiveSlide ||
                              !loadedVideoKeys[instanceKey] ||
                              !playingVideoKeys[instanceKey]) && (
                              <img
                                src={thumbnailUrl}
                                alt={video.title || `${authorName}-এর ভিডিও`}
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                              />
                            )}

                            {/* Tap-to-Select Only on Preloaded Non-Active Slides (No Center Play Button) */}
                            {!isActiveSlide && (
                              <button
                                type="button"
                                onClick={() => scrollToVideoSlide(flatIndex)}
                                aria-label="ভিডিও দেখুন"
                                className="absolute inset-0 z-10 w-full h-full bg-transparent cursor-pointer"
                              />
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => scrollToVideoSlide(flatIndex)}
                            aria-label="ভিডিও দেখুন"
                            className="relative w-full h-full block cursor-pointer"
                          >
                            <img
                              src={thumbnailUrl}
                              alt={video.title || `${authorName}-এর ভিডিও`}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                      </div>

                      {/* Bottom Contrast Scrim */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 z-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
                      />

                      {/* Bottom-Left Author & Video Title Overlay */}
                      <div className="pointer-events-none absolute bottom-[88px] sm:bottom-[90px] left-4 sm:left-8 right-20 z-20 flex flex-col gap-2 max-w-xl">
                        {shareToast && (
                          <div className="self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600/95 text-white text-xs font-semibold shadow-md">
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{shareToast}</span>
                          </div>
                        )}

                        <div className="flex items-center gap-2.5 min-w-0">
                          {authorPhoto ? (
                            <img
                              src={authorPhoto}
                              alt={authorName}
                              onError={() => markBrokenPhoto(video.authorId)}
                              className="w-10 h-10 rounded-full object-cover ring-2 ring-white/40 shrink-0"
                            />
                          ) : (
                            <span
                              className={`w-10 h-10 rounded-full text-sm font-bold flex items-center justify-center ring-2 ring-white/40 shrink-0 ${
                                getAvatarColorClass(video.authorId)
                              }`}
                            >
                              {authorName.charAt(0)}
                            </span>
                          )}

                          <div className="min-w-0">
                            <p className="text-sm sm:text-base font-bold text-white truncate drop-shadow-xs">
                              {authorName}
                              {isOwnVideo && (
                                <span className="text-sky-300 font-semibold">
                                  {' '}
                                  (আপনি)
                                </span>
                              )}
                            </p>
                            {metaParts.length > 0 && (
                              <p className="text-xs text-white/80 tabular-nums truncate">
                                {metaParts.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        {video.title && (
                          <p className="text-xs sm:text-sm text-white/95 leading-relaxed line-clamp-2 break-words drop-shadow-xs">
                            {video.title}
                          </p>
                        )}
                      </div>

                      {/* Right-Side Thumb-Zone Action Rail */}
                      <div className="absolute bottom-[88px] sm:bottom-[90px] right-3 sm:right-6 z-30 flex flex-col items-center gap-3">
                        {/* Mute / Unmute */}
                        <button
                          type="button"
                          onClick={handleToggleVideoMute}
                          aria-label={isVideoMuted ? 'শব্দ চালু করুন' : 'মিউট করুন'}
                          className="flex flex-col items-center gap-1 cursor-pointer group"
                        >
                          <span className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md group-hover:bg-white/25 text-white flex items-center justify-center transition-colors">
                            {isVideoMuted ? (
                              <VolumeX
                                className="w-5 h-5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Volume2
                                className="w-5 h-5"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className="text-[11px] font-medium text-white/90">
                            {isVideoMuted ? 'মিউট' : 'শব্দ'}
                          </span>
                        </button>

                        {/* Like */}
                        <button
                          type="button"
                          onClick={() => void handleToggleVideoLike(video.id)}
                          aria-pressed={isLiked}
                          aria-label="লাইক"
                          className="flex flex-col items-center gap-1 cursor-pointer group"
                        >
                          <span
                            className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-colors ${
                              isLiked
                                ? 'bg-rose-600 text-white'
                                : 'bg-white/15 group-hover:bg-white/25 text-white'
                            }`}
                          >
                            <Heart
                              className={`w-5 h-5 ${
                                isLiked ? 'fill-white text-white' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-white">
                            {toBengaliDigits(video.likesCount)}
                          </span>
                        </button>

                        {/* Comment */}
                        <button
                          type="button"
                          onClick={() => setActiveCommentVideoId(video.id)}
                          aria-label="মন্তব্য"
                          className="flex flex-col items-center gap-1 cursor-pointer group"
                        >
                          <span className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md group-hover:bg-white/25 text-white flex items-center justify-center transition-colors">
                            <MessageCircle
                              className="w-5 h-5"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-white">
                            {toBengaliDigits(video.commentsCount)}
                          </span>
                        </button>

                        {/* Share */}
                        <button
                          type="button"
                          onClick={() =>
                            void handleShareVideo(
                              video,
                              authorName,
                              instanceKey
                            )
                          }
                          aria-label="শেয়ার"
                          className="flex flex-col items-center gap-1 cursor-pointer group"
                        >
                          <span className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md group-hover:bg-white/25 text-white flex items-center justify-center transition-colors">
                            <Share2 className="w-5 h-5" aria-hidden="true" />
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-white">
                            {toBengaliDigits(video.sharesCount)}
                          </span>
                        </button>

                        {/* Delete (Own Video) */}
                        {isOwnVideo &&
                          (confirmDeleteKey === instanceKey ? (
                            <div className="bg-black/85 backdrop-blur-md border border-red-400/50 rounded-2xl p-2 flex flex-col items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-white">
                                মুছবেন?
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleConfirmDeleteVideo(video.id)
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  হ্যাঁ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white/20 text-white text-xs font-semibold cursor-pointer"
                                >
                                  না
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(instanceKey)}
                              aria-label="ভিডিও মুছুন"
                              className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-5 h-5" aria-hidden="true" />
                            </button>
                          ))}
                      </div>
                    </article>
                  );
                })
              )}

              {/* Early sentinel inside scroll container so next video cycle appends seamlessly */}
              <div
                ref={videoSentinelRef}
                aria-hidden="true"
                className="h-1 w-full shrink-0 pointer-events-none"
              />
            </div>
          )}

          {/* Video Comments Drawer */}
          {activeCommentVideo && (
            <VideoCommentsDrawer
              video={activeCommentVideo}
              activeUser={activeUser}
              profiles={profiles}
              brokenPhotoIds={brokenPhotoIds}
              onMarkBrokenPhoto={markBrokenPhoto}
              onClose={() => setActiveCommentVideoId(null)}
              onError={onError}
            />
          )}
        </div>
      )}

      {/* Unified Upload Modal: লেখা, ছবি এবং ভিডিও সব এক জায়গায় */}
      {isUploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="নতুন পোস্ট আপলোড করুন"
          onClick={() => {
            setIsUploadModalOpen(false);
            setComposerFeedback(null);
            setVideoFeedback(null);
          }}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-comment-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg bg-white text-slate-900 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[90dvh] overflow-y-auto animate-comment-sheet"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  নতুন পোস্ট করুন
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {activeName}
                  {activeUser.roll ? ` · রোল ${activeUser.roll}` : ''}
                  {activeUser.className ? ` · ${activeUser.className}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsUploadModalOpen(false);
                  setComposerFeedback(null);
                  setVideoFeedback(null);
                }}
                aria-label="বন্ধ করুন"
                className="w-10 h-10 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Unified Mode Switcher: লেখা / ছবি  |  ভিডিও */}
            <div
              role="tablist"
              aria-label="পোস্টের ধরন"
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100"
            >
              <button
                type="button"
                role="tab"
                aria-selected={uploadModalMode === 'post'}
                onClick={() => {
                  setUploadModalMode('post');
                  setVideoFeedback(null);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  uploadModalMode === 'post'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>লেখা / ছবি</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={uploadModalMode === 'video'}
                onClick={() => {
                  setUploadModalMode('video');
                  setComposerFeedback(null);
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                  uploadModalMode === 'video'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>ভিডিও</span>
              </button>
            </div>

            {uploadModalMode === 'post' ? (
              <form
                onSubmit={handleSubmitPost}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex flex-col gap-3.5 rounded-2xl transition-colors ${
                  isDragging ? 'bg-rose-50/50 ring-2 ring-rose-300 p-2' : ''
                }`}
              >
                <textarea
                  ref={captionInputRef}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="আপনার মনে কী আছে?"
                  rows={4}
                  maxLength={1000}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 resize-y"
                />

                {isProcessingImage && (
                  <p className="text-xs text-slate-500 text-center py-2">
                    ছবি প্রস্তুত হচ্ছে...
                  </p>
                )}

                {selectedImageDataUrl && (
                  <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={selectedImageDataUrl}
                      alt="নির্বাচিত ছবির প্রিভিউ"
                      className="w-full max-h-64 object-contain mx-auto block"
                    />
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 rounded-lg bg-slate-900/85 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer backdrop-blur-xs whitespace-nowrap"
                      >
                        পরিবর্তন
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedImageDataUrl('')}
                        aria-label="ছবি সরান"
                        className="w-8 h-8 rounded-lg bg-slate-900/85 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}

                {composerFeedback && (
                  <div
                    role="status"
                    className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium ${
                      composerFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    {composerFeedback.message}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      !isProcessingImage && fileInputRef.current?.click()
                    }
                    disabled={isProcessingImage || isPublishing}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <ImagePlus
                      className="w-4 h-4 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>
                      {selectedImageDataUrl ? 'অন্য ছবি' : 'ছবি যুক্ত করুন'}
                    </span>
                  </button>

                  <button
                    type="submit"
                    disabled={
                      (!selectedImageDataUrl && !caption.trim()) ||
                      isPublishing ||
                      isProcessingImage
                    }
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>{isPublishing ? 'পোস্ট হচ্ছে...' : 'পোস্ট করুন'}</span>
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleSubmitVideo}
                className="flex flex-col gap-3.5"
              >
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="youtube-url-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    ভিডিও লিংক
                  </label>
                  <div className="relative flex items-center">
                    <Link2
                      className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="youtube-url-input"
                      ref={videoUrlInputRef}
                      type="url"
                      value={videoUrlInput}
                      onChange={(e) => {
                        setVideoUrlInput(e.target.value);
                        if (videoFeedback) setVideoFeedback(null);
                      }}
                      placeholder="https://... ভিডিও লিংক পেস্ট করুন"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                    />
                  </div>
                  {videoUrlInput.trim() && !parsedVideoPreview && (
                    <p className="text-xs text-red-600 font-medium">
                      সঠিক ভিডিও লিংক দিন।
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="youtube-title-input"
                    className="text-xs font-semibold text-slate-700"
                  >
                    শিরোনাম / ক্যাপশন (ঐচ্ছিক)
                  </label>
                  <input
                    id="youtube-title-input"
                    type="text"
                    value={videoTitleInput}
                    onChange={(e) => setVideoTitleInput(e.target.value)}
                    placeholder="ভিডিও সম্পর্কে কিছু লিখুন..."
                    maxLength={300}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400"
                  />
                </div>

                {parsedVideoPreview && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900">
                    <img
                      src={parsedVideoPreview.thumbnailUrl}
                      alt="ভিডিও প্রিভিউ"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-48 object-cover block"
                    />
                    <div className="px-3 py-2 bg-slate-900 text-white flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium">
                        ভিডিও শনাক্ত হয়েছে
                      </span>
                      <span className="text-emerald-400 font-semibold shrink-0">
                        প্রস্তুত
                      </span>
                    </div>
                  </div>
                )}

                {videoFeedback && (
                  <div
                    role="status"
                    className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium ${
                      videoFeedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    {videoFeedback.message}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUploadModalOpen(false);
                      setVideoFeedback(null);
                    }}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={!parsedVideoPreview || isPublishingVideo}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isPublishingVideo
                        ? 'আপলোড হচ্ছে...'
                        : 'ভিডিও আপলোড করুন'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
